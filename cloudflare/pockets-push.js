// Pockets push notifications: a Cloudflare Worker (free plan).
//
// Firebase keeps all the data. This Worker only delivers lock-screen notifications:
//   POST /notify    A signed-in user (confirmed email) tells their friends "I sent a message / added an expense / sent you a
//                   friend request". The Worker checks the user's Firebase sign-in, reads who is in that trip or
//                   conversation from Firestore (as that user, so Firestore's own rules apply), writes the title and link
//                   itself from that document, and delivers to each person's devices (kept here in KV, p:{uid}).
//   POST /subscribe Saves or removes this device's notification address (only the Worker can read it) and the language.
//   POST /forget    Account deleted: removes every device and reminder of this person.
//   POST /schedule  A phone saves its upcoming reminders (bills due tomorrow, monthly backup) so they can arrive even
//                   when Pockets is closed. Needs the KV binding SCHED.
//   cron            Every few minutes: sends the reminders that are due, and the owner's message to everyone, if there is one: the KV
//                   key `news`, written by hand in Cloudflare, { "id": "2027", "es": [title, text], "en": [title, text] }. Once per id.
//   POST /status    What the server has saved for this phone (to check reminders from the app).
//   POST /test      Sends this phone (a device it saved with /subscribe) a test notification right away.
//   POST /ai        POCKETS Plus: one step of the assistant, with Claude. Off until ANTHROPIC_API_KEY exists, and only for people with
//                   Plus (KV plus:{uid}), up to AI_CAP_USD a month each (KV ai:{uid}:{month}). Nothing asked is kept.
//   /q/<key>/...    Quick add from an iPhone Shortcut (no sign-in: the long random key is the lock). The Shortcut reads
//                   the pocket list (GET menu) and drops an expense in the inbox (POST add); the app uploads the list
//                   (POST menu), collects the inbox when it opens (GET items, POST ack) and can turn it off (POST off).
//                   The key can only add expenses and read pocket/account names; it can't read balances or history.
//
// Settings (Worker > Settings > Variables and Secrets):
//   VAPID_JWK         secret: the private key (JSON) given during setup. Never put it in the app or on GitHub.
//   VAPID_SUBJECT     mailto:you@example.com (push services contact this if something goes wrong)
//   FIREBASE_PROJECT  pockets-rodar
//   ANTHROPIC_API_KEY secret, optional: turns /ai on. Never in the app or on GitHub. AI_CAP_USD: a person's month, in dollars.
//   ALLOWED_ORIGIN    https://rodro2426.github.io,capacitor://localhost   (ALLOW_LOCALHOST = 1 only while testing)
// Bindings: KV namespace as SCHED (devices, reminders, quick add); optional Rate limiting as LIMIT.
// Triggers: cron "*/5 * * * *" (reminders arrive within 5 minutes).

export default {
  async fetch(req, env, ctx) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, service: 'pockets-push', key: await publicKey(env) }, 200, cors);
      const q = url.pathname.match(/^\/q\/([a-f0-9]{32})\/(menu|add|items|ack|off)$/);
      if (q) return json(await quick(env, req, q[1], q[2]), 200, cors);
      if (req.method !== 'POST') return json({ error: 'not found' }, 404, cors);
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const claims = await verifyFirebaseToken(token, env.FIREBASE_PROJECT, undefined, true);
      if (!claims) return json({ error: 'sign in first' }, 401, cors);
      const uid = claims.sub;
      if (!ROUTES.has(url.pathname)) return json({ error: 'not found' }, 404, cors);
      if (await limited(env, uid, url.pathname)) return json({ error: 'slow down' }, 429, cors);
      const body = await req.json().catch(() => ({}));
      if (url.pathname === '/notify') return json(await notify(env, token, uid, claims, body), 200, cors);
      if (url.pathname === '/subscribe') return json(await subscribe(env, uid, body), 200, cors);
      if (url.pathname === '/schedule') return json(await schedule(env, uid, body), 200, cors);
      if (url.pathname === '/status') return json(await status(env, uid, body), 200, cors);
      if (url.pathname === '/test') return json(await testPush(env, uid, body), 200, cors);
      if (url.pathname === '/ai') { const a = await askClaude(env, uid, body, p => ctx.waitUntil(p)); return a.stream ? new Response(a.stream, { headers: { ...cors, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } }) : json({ error: a.error }, a.status, cors); }
      return json(await forget(env, uid), 200, cors);
    } catch {
      // Never echo internal error text to the caller.
      return json({ error: 'server error' }, 500, cors);
    }
  },
  async scheduled(_event, env) {
    await sendDueReminders(env);
    await sendNews(env);
  }
};

/* ---------------- Limits ---------------- */
const ROUTES = new Set(['/notify', '/subscribe', '/schedule', '/status', '/test', '/forget', '/ai']);
/** Calls allowed per minute for one person (rate-limiting binding LIMIT when it exists, else per Worker instance). */
const PER_MIN = { '/notify': 20, '/subscribe': 6, '/schedule': 6, '/status': 12, '/test': 3, '/forget': 3, '/ai': 40 };
const hits = new Map();
async function limited(env, uid, path) {
  // The LIMIT binding counts across every Worker instance; the per-route numbers below always apply on top.
  if (env.LIMIT && !(await env.LIMIT.limit({ key: `${uid}:${path}` })).success) return true;
  // shortcut: this part only counts inside one Worker instance, so it's a soft limit without LIMIT (docs/pc-todo.md).
  const k = `${uid}:${path}:${Math.floor(Date.now() / 6e4)}`, n = (hits.get(k) || 0) + 1;
  hits.set(k, n);
  if (hits.size > 5000) hits.clear();
  return n > (PER_MIN[path] || 10);
}

/* ---------------- What a request may contain ---------------- */
// Firebase account ids, Firestore auto ids, a friendship/DM pair (two account ids sorted, joined with _), app debt ids.
export const ID = /^[A-Za-z0-9]{15,40}$/;
export const PAIR = /^[A-Za-z0-9]{15,40}_[A-Za-z0-9]{15,40}$/;
export const DEBT = /^[A-Za-z0-9_-]{1,60}$/;
export const DEVICE = /^[a-z0-9]{4,16}$/;
export const LINK = /^#(dm|trip|tripchat|tripstats):[A-Za-z0-9_]{1,90}$|^#friends$/;
/** Push services a subscription may point to (Apple, Google, Mozilla, Microsoft). */
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** Which document a notification thread names, or null when it isn't one of ours. */
export function parseThread(thread) {
  const t = String(thread || '');
  const kind = t.startsWith('dm:') ? 'dm' : t.startsWith('fr:') ? 'fr' : t.startsWith('debt:') ? 'debt' : 'trip';
  const id = kind === 'trip' ? t : t.slice(kind === 'debt' ? 5 : 3);
  const ok = kind === 'trip' ? ID.test(id) : kind === 'debt' ? DEBT.test(id) : PAIR.test(id);
  return ok ? { kind, id, path: `${{ dm: 'dms', fr: 'friendships', debt: 'debts', trip: 'trips' }[kind]}/${id}` } : null;
}

/** A push subscription we're willing to send to: https on a known push service, with its two keys. null otherwise. */
export function cleanSub(sub) {
  if (!sub || typeof sub !== 'object' || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000) return null;
  let u; try { u = new URL(sub.endpoint); } catch { return null; }
  const k = sub.keys || {};
  if (u.protocol !== 'https:' || !PUSH_HOSTS.test(u.hostname)) return null;
  if (typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 100) return null;
  return { endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}

/* ---------------- POCKETS Plus: Claude ---------------- */
/** Two sizes: `quick` looks things up, `deep` is for what needs judgement. The app says which; the prices are per token, `read` is what its memory costs next to new text. */
const DEEP = { model: 'claude-sonnet-5-6', effort: 'low', IN: 2 / 1e6, OUT: 10 / 1e6, read: 0.05 }, QUICK = { model: 'claude-haiku-5-5', effort: 'medium', IN: 0.1 / 1e6, OUT: 0.5 / 1e6, read: 0.1 }, /* an answer; a statement's page is longer */ MOST = 4000, LONGEST = 200000;
/** What a call cost in dollars, from the API's own count. What's read from its memory costs much less; saving it there, a quarter more. */
export const costOf = (u, m = DEEP) => ((u?.input_tokens || 0) + (u?.cache_creation_input_tokens || 0) * 1.25 + (u?.cache_read_input_tokens || 0) * m.read) * m.IN + (u?.output_tokens || 0) * m.OUT;
/**
 * One step of the assistant: the conversation and the app's tools go in, Claude's answer comes out as it's written. When it asks
 * for a tool, the app runs it and calls again. Returns the stream, or why not. `later` keeps the Worker alive to count the cost.
 */
export async function askClaude(env, uid, body, later = p => p, call = fetch) {
  if (!env.ANTHROPIC_API_KEY || !(+env.AI_CAP_USD > 0)) return { error: 'off', status: 404 };
  if (!(await env.SCHED.get(`plus:${uid}`))) return { error: 'plus only', status: 403 };
  const { system, about = '', messages, tools } = body, m = body.quick === true ? QUICK : DEEP;
  // Photos of receipts: at most four, and counted apart from the text (a picture costs by its size on screen, at most about 5,000 tokens).
  let pics = 0, heavy = false; const size = JSON.stringify([system, about, messages, tools], (_, v) => { if (v?.type !== 'image') return v; pics++; heavy ||= v.source?.type !== 'base64' || String(v.source.data).length > 3e6; return 0; }).length;
  if (typeof system !== 'string' || !system || typeof about !== 'string' || !Array.isArray(messages) || !messages.length || !Array.isArray(tools) || tools.length > 20 || tools.some(t => !t || t.type || typeof t.name !== 'string')) return { error: 'empty', status: 400 };
  if (size > LONGEST || pics > 4 || heavy) return { error: 'too long', status: 413 };
  // The most it could cost is set aside before asking, and corrected after: a failed answer never lets someone pass the limit.
  // shortcut: KV isn't a lock, so two questions at the same instant can both fit under the cap; move to a Durable Object when Plus is charged for.
  const key = `ai:${uid}:${new Date().toISOString().slice(0, 7)}`, spent = +(await env.SCHED.get(key)) || 0, most = tools[0]?.name === 'found' ? 10000 : MOST, hold = (size / 2 + pics * 5000) * m.IN * 1.25 + most * m.OUT;
  if (spent + hold > +env.AI_CAP_USD) return { error: 'month used up', status: 402 };
  const save = v => env.SCHED.put(key, String(v), { expirationTtl: 70 * 86400 });
  await save(spent + hold);
  const r = await call('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', ...(m === DEEP ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
    body: JSON.stringify({ model: m.model, max_tokens: most, stream: true, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }, ...(about ? [{ type: 'text', text: about }] : [])], messages, tools, cache_control: { type: 'ephemeral' }, thinking: { type: 'adaptive' }, ...(m === DEEP ? { fallbacks: 'default' } : {}), output_config: { effort: m.effort } })
  });
  if (!r.ok || !r.body) { await save(spent).catch(() => {}); return { error: 'ai', status: 502 }; }
  // One copy for the phone, one to read what it cost. If the count never comes, what was set aside stays.
  const [out, mine] = r.body.tee();
  later(new Response(mine).text().then(t => {
    const seen = t.split('\n').filter(l => l.startsWith('data:')).map(l => { try { return JSON.parse(l.slice(5)); } catch { return {}; } });
    const u = { ...seen.find(e => e.type === 'message_start')?.message?.usage }, end = seen.filter(e => e.type === 'message_delta').pop()?.usage;
    if (end) return save(spent + costOf({ ...u, ...end }, m));
  }).catch(() => {}));
  return { stream: out };
}

/* ---------------- Notify friends ---------------- */
const clip = (s, n) => String(s || '').slice(0, n);
const str = v => (v && typeof v.stringValue === 'string' ? v.stringValue : '');
const nameIn = (f, uid) => clip(str(f.names && f.names.mapValue && f.names.mapValue.fields && f.names.mapValue.fields[uid]), 60);

/** The words of a notification, in the language of the person receiving it. The sender only gives the body. */
const WORDS = {
  es: { frNew: 'Nueva solicitud de amistad', frNewBody: n => `${n} quiere ser tu amigo en Pockets. Toca para aceptar.`, frOk: n => `${n} aceptó tu solicitud`, frOkBody: 'Ya son amigos: compartan viajes, deudas y mensajes.', debt: { new: 'Nueva deuda', paid: 'Pago de una deuda', accepted: 'Deuda aceptada', off: 'Deuda cerrada', back: 'Deuda abierta otra vez' }, trip: 'Viaje', test: 'Las notificaciones funcionan ✓' },
  en: { frNew: 'New friend request', frNewBody: n => `${n} wants to be your friend on Pockets. Tap to accept.`, frOk: n => `${n} accepted your request`, frOkBody: 'You are friends now: share trips, debts and messages.', debt: { new: 'New debt', paid: 'Debt payment', accepted: 'Debt accepted', off: 'Debt closed', back: 'Debt open again' }, trip: 'Trip', test: 'Notifications are working ✓' }
};

/**
 * Builds one notification from the document the sender is in, read with the sender's own sign-in (so Firestore's
 * rules decide). Titles, links and tags come from that document, never from the sender, so nobody can make a
 * notification look like it came from a bank or from Pockets.
 */
export function buildNotice(t, doc, uid, body, lang) {
  const w = WORDS[lang] || WORDS.es, f = doc.fields || {}, me = nameIn(f, uid) || 'Pockets';
  const text = clip(String(body.body || '').replace(/\s+/g, ' '), 140);
  if (t.kind === 'fr') {
    return str(f.status) === 'accepted' ? { title: w.frOk(me), body: w.frOkBody, url: '#friends', tag: `fr:${t.id}` } : { title: w.frNew, body: w.frNewBody(me), url: '#friends', tag: `fr:${t.id}` };
  }
  if (t.kind === 'debt') return { title: w.debt[body.what] || w.debt[body.kind] || w.debt.new, body: text, url: '#friends', tag: `debt:${t.id}` };
  if (t.kind === 'dm') return { title: me, body: text, url: `#dm:${uid}`, tag: `dm:${t.id}` };
  const trip = `${clip(str(f.emoji), 16)} ${clip(str(f.name), 60)}`.trim() || w.trip;
  const url = LINK.test(String(body.url || '')) && String(body.url).endsWith(`:${t.id}`) ? String(body.url) : `#trip:${t.id}`;
  return { title: trip, body: text, url, tag: `${url.startsWith('#tripchat') ? 'chat' : 'item'}:${t.id}` };
}

async function notify(env, token, uid, claims, body) {
  if (claims.email_verified !== true) return { sent: 0, error: 'confirm your email first' };
  const t = parseThread(body.thread);
  if (!t) return { sent: 0, error: 'bad thread' };
  const d = await firestoreGet(env, token, t.path);
  if (!d) return { sent: 0, error: 'not in this chat' };
  const people = arr(t.kind === 'trip' ? d.fields.members : d.fields.users);
  // Only people in that trip or conversation, never the sender; Firestore refuses the read if the sender isn't in it.
  if (!people.includes(uid)) return { sent: 0, error: 'not in this chat' };
  if ((t.kind === 'dm' || t.kind === 'fr') && t.id !== [...people].sort().join('_')) return { sent: 0, error: 'bad thread' };
  // A conversation stays after unfriending or blocking: only friends get its notifications.
  if (t.kind === 'dm') {
    const f = await firestoreGet(env, token, `friendships/${t.id}`);
    if (!f || str(f.fields.status) !== 'accepted') return { sent: 0, error: 'not friends' };
  }
  const to = people.filter(p => p !== uid && ID.test(p)).slice(0, 30);
  let sent = 0;
  await Promise.all(to.map(async r => {
    const { lang, subs, blocked } = await subsOf(env, token, r);
    if (blocked.includes(uid)) return; // this person blocked the sender
    const payload = buildNotice(t, d, uid, body, lang);
    for (const [device, s] of Object.entries(subs)) {
      const res = await sendPush(env, s, payload);
      if (res.ok) sent++;
      else if (res.gone && !device.startsWith('_profile')) await dropSub(env, r, device);
    }
  }));
  return { sent };
}

const arr = v => (v && v.arrayValue && v.arrayValue.values || []).map(x => x.stringValue);

/** Where to deliver to a person: their devices saved here (p:{uid}); people on an older app still have them in their profile. */
async function subsOf(env, token, uid) {
  const v = env.SCHED ? JSON.parse((await env.SCHED.get(`p:${uid}`)) || 'null') : null;
  const blocked = (v && Array.isArray(v.blocked)) ? v.blocked : [];
  if (v && Object.keys(v.subs || {}).length) return { lang: v.lang || 'es', subs: v.subs, blocked };
  // shortcut: older apps kept the address in the public profile; drop this fallback once every phone has updated (see docs/pc-todo.md).
  const prof = await firestoreGet(env, token, `profiles/${uid}`).catch(() => null);
  const raw = prof && prof.fields.push && prof.fields.push.mapValue ? Object.values(prof.fields.push.mapValue.fields || {}) : [];
  const subs = {};
  raw.slice(0, 10).forEach((x, i) => { try { const s = cleanSub(JSON.parse(x.stringValue || 'null')); if (s) subs[`_profile${i ? i : ''}`] = s; } catch { /* skip */ } });
  return { lang: (v && v.lang) || 'es', subs, blocked };
}
async function dropSub(env, uid, device) {
  if (!env.SCHED) return;
  const v = JSON.parse((await env.SCHED.get(`p:${uid}`)) || 'null');
  if (!v || !v.subs || !v.subs[device]) return;
  delete v.subs[device];
  if (Object.keys(v.subs).length) await env.SCHED.put(`p:${uid}`, JSON.stringify(v), { expirationTtl: 400 * 86400 });
  else await env.SCHED.delete(`p:${uid}`);
}

/** Reads one Firestore document as the signed-in user (their security rules apply). null if missing or not allowed. */
async function firestoreGet(env, token, path) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json();
}

/* ---------------- This person's devices ---------------- */
/**
 * Saves (or, with no sub, removes) one device's notification address. Only the Worker can read these, unlike the
 * public profile where older versions kept them. Also keeps the person's language for the notifications' words.
 */
async function subscribe(env, uid, body) {
  if (!env.SCHED) return { saved: false, error: 'not set up' };
  const device = String(body.device || '');
  if (!DEVICE.test(device)) return { saved: false, error: 'bad device' };
  const key = `p:${uid}`, before = (await env.SCHED.get(key)) || 'null', v = JSON.parse(before) || { subs: {} };
  if (body.lang === 'es' || body.lang === 'en') v.lang = body.lang;
  // The people this person blocked: their messages never ring on this person's phones.
  if (Array.isArray(body.blocked)) v.blocked = body.blocked.filter(x => typeof x === 'string' && ID.test(x)).slice(0, 200);
  if ('sub' in body) {
    if (body.sub) {
      let raw = body.sub; // older apps sent it as JSON text
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = null; } }
      const s = cleanSub(raw);
      if (!s) return { saved: false, error: 'bad subscription' };
      delete v.subs[device]; v.subs[device] = s;
      const ids = Object.keys(v.subs);
      while (ids.length > 10) delete v.subs[ids.shift()];
    } else delete v.subs[device];
  }
  const after = JSON.stringify(v);
  if (after === before) return { saved: true }; // nothing changed: no write (KV allows 1,000 a day on the free plan)
  if (Object.keys(v.subs).length || (v.blocked && v.blocked.length)) await env.SCHED.put(key, after, { expirationTtl: 400 * 86400 });
  else await env.SCHED.delete(key);
  return { saved: true };
}
const ownSub = async (env, uid, device) => {
  if (!env.SCHED || !DEVICE.test(String(device || ''))) return null;
  const v = JSON.parse((await env.SCHED.get(`p:${uid}`)) || 'null');
  return (v && v.subs && v.subs[device]) || null;
};

/** Account deleted: forget every device and every reminder of this person. */
async function forget(env, uid) {
  if (!env.SCHED) return { done: true };
  await env.SCHED.delete(`p:${uid}`);
  let cursor;
  do {
    const page = await env.SCHED.list({ prefix: `s:${uid}:`, cursor });
    await Promise.all(page.keys.map(k => env.SCHED.delete(k.name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { done: true };
}

/* ---------------- Scheduled reminders ---------------- */
async function schedule(env, uid, body) {
  if (!env.SCHED) return { saved: false, error: 'reminders are not set up (KV binding SCHED)' };
  const device = String(body.device || '');
  if (!DEVICE.test(device)) return { saved: false, error: 'missing device' };
  const key = `s:${uid}:${device}`;
  const now = Date.now();
  const items = (Array.isArray(body.items) ? body.items : []).filter(i => i && i.at > now - 36e5 && i.at < now + 40 * 864e5).slice(0, 60)
    .map(i => ({ at: Math.round(i.at), title: clip(i.title, 80), body: clip(i.body, 200), url: /^#[a-z]{1,20}(:[A-Za-z0-9_]{1,90})?$/.test(String(i.url || '')) ? i.url : '', tag: clip(i.tag, 80) }));
  if (!items.length) { await env.SCHED.delete(key); return { saved: true, items: 0 }; }
  // Reminders only go to an address this person saved for this device. An app from before /subscribe sends its
  // address along: it's saved as this person's own device first (same checks as /subscribe).
  let sub = await ownSub(env, uid, device);
  if (!sub && body.sub && (await subscribe(env, uid, { device, sub: body.sub })).saved) sub = await ownSub(env, uid, device);
  if (!sub) return { saved: false, error: 'register this device first' };
  const old = await env.SCHED.get(key);
  if (old) { const o = JSON.parse(old); if (JSON.stringify(o.sub) === JSON.stringify(sub) && JSON.stringify(o.items) === JSON.stringify(items)) return { saved: true, items: items.length }; }
  await env.SCHED.put(key, JSON.stringify({ sub, items, sent: [] }), { expirationTtl: 45 * 86400, metadata: { next: nextAt(items, []) } });
  return { saved: true, items: items.length };
}

/** When this phone's next reminder is due (ms), or -1 when nothing is left. Kept on the entry's tag so the
 *  check every few minutes only opens entries that actually have something to send. */
function nextAt(items, sent) {
  const left = items.filter(i => !sent.includes(i.tag + i.at)).map(i => i.at);
  return left.length ? Math.min(...left) : -1;
}

/** What the server has for this phone: how many reminders, the next one, and any that should have gone out already. */
async function status(env, uid, body) {
  if (!env.SCHED) return { kv: false };
  const device = String(body.device || '');
  if (!DEVICE.test(device)) return { kv: true, saved: false };
  const v = JSON.parse((await env.SCHED.get(`s:${uid}:${device}`)) || 'null');
  if (!v) return { kv: true, saved: false };
  const now = Date.now();
  const left = v.items.filter(i => !v.sent.includes(i.tag + i.at));
  // A reminder more than 10 minutes late means the cron trigger isn't running.
  const overdue = left.filter(i => i.at < now - 10 * 60e3).length;
  return { kv: true, saved: true, items: left.length, next: nextAt(v.items, v.sent), sent: v.sent.length, overdue };
}

/** Sends a notification to this phone right now, to check the whole delivery chain. Only to this person's own device. */
async function testPush(env, uid, body) {
  if (!(await ownSub(env, uid, body.device)) && body.sub) await subscribe(env, uid, { device: String(body.device || ''), sub: body.sub });
  const sub = await ownSub(env, uid, body.device);
  if (!sub) return { ok: false, error: 'register this device first' };
  const v = JSON.parse((await env.SCHED.get(`p:${uid}`)) || 'null');
  const r = await sendPush(env, sub, { title: 'Pockets', body: (WORDS[v && v.lang] || WORDS.es).test, url: '', tag: 'test' });
  return { ok: r.ok, status: r.status, gone: r.gone };
}

async function sendDueReminders(env) {
  if (!env.SCHED) return;
  const now = Date.now();
  let cursor;
  do {
    const page = await env.SCHED.list({ prefix: 's:', cursor });
    for (const k of page.keys) {
      // Entries saved before tags existed have no metadata: open those the old way.
      const next = k.metadata && typeof k.metadata.next === 'number' ? k.metadata.next : null;
      if (next !== null && (next < 0 || next > now)) continue;
      const v = JSON.parse((await env.SCHED.get(k.name)) || 'null');
      if (!v) continue;
      const due = v.items.filter(i => i.at <= now && i.at > now - 6 * 36e5 && !v.sent.includes(i.tag + i.at));
      let gone = false;
      for (const i of due) {
        const r = await sendPush(env, v.sub, i);
        if (r.gone) { gone = true; break; }
        v.sent.push(i.tag + i.at);
      }
      if (gone) { await env.SCHED.delete(k.name); continue; }
      v.items = v.items.filter(i => i.at > now - 6 * 36e5);
      v.sent = v.sent.slice(-100);
      // Rewrite only when something was sent or the tag was missing or out of date.
      const tag = nextAt(v.items, v.sent);
      if (due.length || next === null || tag !== next) await env.SCHED.put(k.name, JSON.stringify(v), { expirationTtl: 45 * 86400, metadata: { next: tag } });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

/* ---------------- The owner's message to everyone ---------------- */
/** Sends `news` to every device with notifications on, a few people each time (a free Worker can't call out more than 50 times
 *  a run). Where it got to is written down before sending: if something fails, somebody misses it, but nobody gets it twice.
 *  First the registered people (p:), then the phones of anyone who hasn't opened the app since /subscribe exists: their
 *  address is only in their reminders (s:). shortcut: those have no language saved and get Spanish, until they open the app. */
export async function sendNews(env, push = sendPush, most = 30) {
  if (!env.SCHED) return;
  let n; try { n = JSON.parse((await env.SCHED.get('news')) || 'null'); } catch { return; }
  const two = x => Array.isArray(x) && x.length === 2 && x.every(t => typeof t === 'string' && t.trim());
  if (!n || typeof n.id !== 'string' || !n.id || !two(n.es) || !two(n.en)) return;
  const at = JSON.parse((await env.SCHED.get('news:at')) || 'null'), from = at && at.id === n.id ? at.after : '';
  if (from === null) return; // everyone has it
  const people = []; let devices = 0, cursor, more = false;
  const read = async key => JSON.parse((await env.SCHED.get(key)) || 'null'), subsOf = v => Object.values((v && v.subs) || {});
  for (const prefix of ['p:', 's:']) do {
    if (more) break;
    const page = await env.SCHED.list({ prefix, cursor });
    for (const k of page.keys) {
      if (k.name <= from) continue;
      const old = prefix === 's:';
      if (old && subsOf(await read(`p:${k.name.split(':')[1]}`)).length) continue; // already got it above
      const v = await read(k.name), subs = old ? (v && v.sub ? [v.sub] : []) : subsOf(v);
      if (people.length && devices + subs.length > most) { more = true; break; }
      people.push({ name: k.name, lang: v && v.lang, subs }); devices += subs.length;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await env.SCHED.put('news:at', JSON.stringify({ id: n.id, after: more ? people[people.length - 1].name : null }));
  for (const p of people) {
    const [title, body] = p.lang === 'en' ? n.en : n.es;
    await Promise.all(p.subs.map(s => push(env, s, { title: clip(title, 80), body: clip(body, 200), url: '', tag: clip('news:' + n.id, 80) })));
  }
}

/* ---------------- Firebase sign-in check ---------------- */
let jwks = null, jwksAt = 0;
async function googleKeys(fresh = false) {
  // Google rotates its keys: a token signed with a key we don't have yet makes us fetch again (at most once a minute).
  if (jwks && Date.now() - jwksAt < (fresh ? 6e4 : 36e5)) return jwks;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  jwks = (await r.json()).keys; jwksAt = Date.now();
  return jwks;
}
/**
 * The user's id if this is a valid, current Firebase ID token for our project; otherwise null.
 * With `full`, the token's claims instead (to read email_verified).
 */
export async function verifyFirebaseToken(token, project, keys, full = false) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  let head, claims;
  try { head = JSON.parse(txt(b64d(h))); claims = JSON.parse(txt(b64d(p))); } catch { return null; }
  if (head.alg !== 'RS256') return null;
  let jwk = (keys || await googleKeys()).find(k => k.kid === head.kid);
  if (!jwk && !keys) jwk = (await googleKeys(true)).find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64d(s), enc(`${h}.${p}`));
  const now = Math.floor(Date.now() / 1000);
  if (!ok || claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}` || !(claims.exp > now) || !(claims.iat <= now + 300)
    || !(typeof claims.auth_time === 'number' && claims.auth_time <= now + 300) || typeof claims.sub !== 'string' || !claims.sub) return null;
  return full ? claims : claims.sub;
}

/* ---------------- Web Push (RFC 8291 encryption, RFC 8292 VAPID) ---------------- */
async function vapidKeys(env) {
  const jwk = typeof env.VAPID_JWK === 'string' ? JSON.parse(env.VAPID_JWK) : env.VAPID_JWK;
  const priv = await crypto.subtle.importKey('jwk', { ...jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const pub = b64e(cat(new Uint8Array([4]), b64d(jwk.x), b64d(jwk.y)));
  return { priv, pub };
}
async function publicKey(env) { try { return (await vapidKeys(env)).pub; } catch { return null; } }

/** Sends one notification. ok: delivered to the push service; gone: that phone turned notifications off. */
export async function sendPush(env, sub, data) {
  try {
    const { priv, pub } = await vapidKeys(env);
    const endpoint = new URL(sub.endpoint);
    const jwt = await signJwt(priv, { aud: endpoint.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:pockets@example.com' });
    const bodyBytes = await encrypt(sub, enc(JSON.stringify(data)));
    const r = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { Authorization: `vapid t=${jwt}, k=${pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
      body: bodyBytes
    });
    return { ok: r.status >= 200 && r.status < 300, gone: r.status === 404 || r.status === 410, status: r.status };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

async function signJwt(priv, claims) {
  const h = b64e(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), p = b64e(enc(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc(`${h}.${p}`)));
  return `${h}.${p}.${b64e(sig)}`;
}

/** aes128gcm content encoding for one push message (RFC 8291). */
export async function encrypt(sub, plaintext, fixed) {
  const uaPublic = b64d(sub.keys.p256dh), authSecret = b64d(sub.keys.auth);
  const as = fixed?.keys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const salt = fixed?.salt || crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdf(authSecret, shared, cat(enc('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(plaintext, new Uint8Array([2]))));
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0); new DataView(header.buffer).setUint32(16, 4096); header[20] = asPublic.length; header.set(asPublic, 21);
  return cat(header, ct);
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

/* ---------------- Quick add (iPhone Shortcut inbox) ---------------- */
// Free-plan friendly: one KV value per person for the list (qm:) and one for the waiting expenses (qi:), so no KV
// "list" calls. A key only works after the signed-in app created it (POST menu with a Firebase token); any other key
// is answered with a read and nothing else, so made-up keys can't use up the daily KV writes.
const QMAX = 30, QDAY = 60;
/** "25000", "25.000", "25,000.50", "25.000,50" → a number (a separator followed by exactly 3 digits is thousands). */
function parseAmount(raw) {
  if (typeof raw === 'number') return raw;
  const s = String(raw ?? '').replace(/[^\d.,]/g, '');
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last < 0) return Number(s);
  const sep = s[last], both = s.includes('.') && s.includes(',');
  const tail = s.slice(last + 1), head = s.slice(0, last).replace(/[.,]/g, '');
  // Both kinds: the last one is the decimal point. One kind used twice or more: thousands. Once: thousands only before 3 digits.
  const thousands = !both && (s.indexOf(sep) !== last || tail.length === 3);
  return thousands ? Number(head + tail) : Number(head + '.' + tail);
}
/**
 * What the Shortcut sent, however Shortcuts sends it: a JSON body, a Form body, or ?amount=… in the link.
 * Spanish field names work too (monto, bolsillo, nota, cuenta, categoria).
 */
async function readBody(req, url) {
  const type = req.headers.get('Content-Type') || '';
  let b = {};
  try {
    if (type.includes('json')) b = await req.json();
    else if (type.includes('form')) b = Object.fromEntries((await req.formData()).entries());
    else { const t = await req.text(); b = t.trim().startsWith('{') ? JSON.parse(t) : Object.fromEntries(new URLSearchParams(t)); }
  } catch { b = {}; }
  const all = { ...Object.fromEntries(url.searchParams), ...(b && typeof b === 'object' ? b : {}) };
  const pick = (...names) => { for (const n of names) for (const k of Object.keys(all)) if (k.trim().toLowerCase() === n) return all[k]; return undefined; };
  return {
    amount: pick('amount', 'monto', 'valor', 'cantidad'), pocket: pick('pocket', 'bolsillo'), note: pick('note', 'nota'),
    account: pick('account', 'cuenta'), category: pick('category', 'categoria', 'categoría'), ids: all.ids,
    card: pick('card', 'tarjeta', 'card or pass', 'tarjeta o pase'), merchant: pick('merchant', 'comercio', 'tienda', 'store')
  };
}
/** True for an amount in another currency: a currency sign other than $, or letters other than COP ("US$", "USD", "EUR"). */
function isForeign(raw) {
  return typeof raw === 'string' && (/[€£¥₹]/.test(raw) || /[a-z]/i.test(raw.replace(/cop/ig, '')));
}
async function quick(env, req, key, action) {
  const post = req.method === 'POST';
  const mk = `qm:${key}`, ik = `qi:${key}`;
  const m = JSON.parse((await env.SCHED.get(mk)) || 'null');
  const es = m ? m.lang === 'es' : false;
  const list = v => (Array.isArray(v) ? v : []).slice(0, 80).map(x => clip(x, 60)).filter(Boolean);
  if (action === 'menu' && post) {
    const uid = await verifyFirebaseToken((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), env.FIREBASE_PROJECT);
    if (!uid) return { error: 'sign in first' };
    if (m && m.uid !== uid) return { error: 'not yours' };
    const body = await req.json().catch(() => ({}));
    const next = { uid, pockets: list(body.pockets), accounts: list(body.accounts), cats: list(body.cats), lang: body.lang === 'es' ? 'es' : 'en' };
    if (!next.pockets.length) next.pockets = [next.lang === 'es' ? 'Sin bolsillo' : 'No pocket'];
    await env.SCHED.put(mk, JSON.stringify(next), { expirationTtl: 400 * 86400 });
    return { saved: true };
  }
  if (!m) return { ok: false, text: 'Agregar rápido está desactivado: actívalo en Pockets → Ajustes. / Quick add is off: turn it on in Pockets → Settings.' };
  // askPocket / askCat are the list titles, so one shared Shortcut speaks each person's language.
  if (action === 'menu') return { pockets: m.pockets, accounts: m.accounts, cats: m.cats, lang: m.lang, askPocket: es ? 'Bolsillo para' : 'Pocket for', askCat: es ? 'Categoría' : 'Category' };
  const box = JSON.parse((await env.SCHED.get(ik)) || 'null') || { items: [], day: '', adds: 0 };
  const save = () => env.SCHED.put(ik, JSON.stringify(box), { expirationTtl: 30 * 86400 });
  if (action === 'items') return { items: box.items };
  if (!post) return { ok: false, text: es ? 'En la última acción "Obtener contenido de URL", cambia el Método a POST.' : 'In the last "Get Contents of URL" action, set Method to POST.' };
  const body = await readBody(req, new URL(req.url));
  if (action === 'add') {
    // Apple Pay sends the amount as text with its currency ("$25.000,00", "COP 25.000", "US$12.50"). Pockets is in pesos,
    // so another currency is refused with a message instead of being saved as 12 pesos.
    if (isForeign(body.amount)) return { ok: false, text: es ? `Pockets solo agrega pesos: agrega ${clip(body.amount, 20)} a mano.` : `Pockets only adds pesos: add ${clip(body.amount, 20)} by hand.` };
    const amt = parseAmount(body.amount);
    if (!(amt > 0 && amt < 1e10)) return { ok: false, text: es ? 'Escribe un monto mayor que 0.' : 'Type an amount above 0.' };
    const today = new Date().toISOString().slice(0, 10);
    if (box.day !== today) { box.day = today; box.adds = 0; }
    if (box.items.length >= QMAX) return { ok: false, text: es ? 'Abre Pockets para guardar primero los gastos pendientes.' : 'Open Pockets to save the waiting expenses first.' };
    if (box.adds >= QDAY) return { ok: false, text: es ? 'Llegaste al límite de hoy. Agrégalo desde Pockets.' : 'That is the limit for today. Add it from Pockets.' };
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const item = { id, amt: Math.round(amt * 100) / 100, pocket: clip(body.pocket, 60), note: clip(body.note || body.merchant, 80), account: clip(body.account, 60), card: clip(body.card, 60), category: clip(body.category, 60), ts: Date.now() };
    box.items.push(item); box.adds++;
    await save();
    const n = new Intl.NumberFormat(es ? 'es-CO' : 'en-US', { maximumFractionDigits: 2 }).format(item.amt);
    const where = item.pocket || (es ? 'sin bolsillo' : 'no pocket');
    const at = item.note ? (es ? ` de ${item.note}` : ` at ${item.note}`) : '';
    const kind = item.category ? ` · ${item.category}` : '';
    return { ok: true, text: es ? `Guardado: $${n}${at} en ${where}${kind}` : `Saved $${n}${at} to ${where}${kind}` };
  }
  if (action === 'ack') {
    const ids = new Set((Array.isArray(body.ids) ? body.ids : []).map(String));
    const left = box.items.filter(i => !ids.has(i.id));
    if (left.length !== box.items.length) { box.items = left; await save(); }
    return { left: left.length };
  }
  if (action === 'off') {
    await Promise.all([env.SCHED.delete(mk), env.SCHED.delete(ik)]);
    return { off: true };
  }
  return { error: 'not found' };
}

/* ---------------- Small helpers ---------------- */
function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGIN || 'https://rodro2426.github.io,capacitor://localhost').split(',').map(s => s.trim());
  // localhost only while testing: set ALLOW_LOCALHOST = 1 in the Worker's variables to allow it.
  const ok = allowed.includes(origin) || (env.ALLOW_LOCALHOST === '1' && /^http:\/\/localhost(:\d+)?$/.test(origin));
  return { 'Access-Control-Allow-Origin': ok ? origin : allowed[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const json = (o, status, headers) => new Response(JSON.stringify(o), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
const enc = s => new TextEncoder().encode(s);
const txt = b => new TextDecoder().decode(b);
const cat = (...xs) => { const out = new Uint8Array(xs.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of xs) { out.set(x, o); o += x.length; } return out; };
const b64e = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64d = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
