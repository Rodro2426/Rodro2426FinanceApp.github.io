// Opens every screen and sheet and looks for bugs a person would notice: crashes, broken numbers (NaN, undefined…),
// text that runs out of its box or off the screen, and buttons a screen reader can't name. Then it taps around at random.
//   node scripts/sweep.cjs                        everything (about 1 minute)
//   node scripts/sweep.cjs --only=phone-es        one setup (see SETUPS)
//   node scripts/sweep.cjs --places=tab:home,sheet:add --taps=0
// Prints each problem once with where it was seen. Exit code 1 if anything was found. Needs the dev server (see lib.cjs).
const { args, openApp, go, englishLeft } = require('./lib.cjs');

/** Simple mode's own screens (settings.simple). */
const SIMPLE = ['tab:home', 'tab:insights', 'setup:name', 'setup:mode', 'setup:limit', 'setup:done', 'sheet:add', 'sheet:say', 'sheet:scan', 'sheet:limit', 'page:settings', 'page:settings:me', 'page:settings:mode', 'page:settings:alerts', 'page:settings:lock', 'page:settings:backup', 'page:settings:money', 'sheet:search', 'txn'];
/** Each setup is one way of using the app; together they cover size, theme, language, data and the calendar's edges. */
const SETUPS = {
  'phone-en': {},
  'phone-es': { lang: 'es', theme: 'dark' },
  'desktop-es': { size: 'desktop', lang: 'es' },
  'small-big-numbers': { lang: 'es', width: 320, data: 'big' },
  'empty': { lang: 'es', data: 'empty' },
  'over': { lang: 'es', theme: 'dark', width: 320, data: 'over', places: ['tab:home', 'tab:budget'] },
  'over-desktop': { size: 'desktop', data: 'over', places: ['tab:home', 'tab:budget'] },
  'simple': { lang: 'es', data: 'simple', places: SIMPLE },
  'simple-small': { lang: 'es', theme: 'dark', width: 320, data: 'simpleBig', places: SIMPLE },
  'simple-empty': { size: 'desktop', lang: 'es', data: 'simpleEmpty', places: SIMPLE },
  'month-end': { date: '2026-12-31' },
  'month-start': { date: '2027-03-01', lang: 'es' },
  // Accounts kept in their own currency: dollars in the bank, euros on a card, on a small phone with big amounts.
  'foreign': { lang: 'es', width: 320, data: 'foreign', places: ['tab:home', 'tab:accounts', 'page:investments', ...['acct', 'editAcct', 'acctActions', 'adjust', 'newBox', 'transfer', 'add'].map(name => ({ name, id: 'a1', acct: 'a1', from: 'a1' })), ...['acct', 'editAcct', 'adjust', 'pay'].map(name => ({ name, id: 'c1' }))] },
  // Other currencies, with amounts of a normal size for each: every price in its own format, and nothing that only exists in Colombia.
  'euros-es': { lang: 'es', cur: 'EUR', by: 1 / 4500, format: ['€', '.', ','] },
  'dollars-en': { cur: 'USD', by: 1 / 4000, format: ['$', ',', '.'], theme: 'dark' }
};
/** A made-up trip with friends, so its pages have something to show (`by` makes the amounts bigger or smaller). */
const TRIP = by => {
  const U = 'me'.repeat(10), A = 'ana'.repeat(7), J = 'juan'.repeat(5), among = [U, A, J];
  const it = (id, desc, n, paidBy, date, more = { split: { mode: 'equal', among } }) => ({ id, kind: 'expense', desc, amount: Math.round(n * by), paidBy, date, createdBy: paidBy, createdAt: 1, ...more });
  window.__social.set({ loadedAt: Date.now(), trips: [{ id: 't1', name: 'Cartagena', emoji: '🏖️', owner: U, members: among, guests: [{ id: 'g:1', name: 'Mateo' }], names: { [U]: 'Sofía', [A]: 'Ana', [J]: 'Juan' }, createdAt: 1, updatedAt: 1 }],
    items: { t1: [it('a', 'Hotel', 1840000, U, '2026-10-29'), it('b', 'Cena', 412000, A, '2026-11-02'), it('c', '', 150000, J, '2026-11-03', { kind: 'payment', to: U }), it('d', '', 20000, J, '2026-11-03', { kind: 'payment', to: A })] } }, U);
};
/** Allowed with another currency: the lists of currencies and stocks priced in Colombian pesos. */
const PESOS_OK = /^\W*[A-Z]{3} · |^(Colombian pesos|Pesos colombianos|COP)$/;
const TABS = ['home', 'accounts', 'budget', 'calendar', 'insights', 'social'].map(t => 'tab:' + t);
/** The assistant only exists in the iPhone app; here it runs with an AI that has nothing to say. */
const ASK = ['ask:', 'ask:Si invierto 10 millones al 10% efectivo anual en un año', 'ask:Un préstamo de 20 millones al 24% a 36 cuotas', 'ask:30 mil de almuerzo con Ana, mitad y mitad, y 12 mil de taxi', 'ask:¿Cuánto me queda hoy?', 'ask:¿Cómo fue mi semana?', 'ask:¿Qué me falta por pagar?', 'ask:¿Cómo ahorro más?', 'ask:Quiero ahorrar 6 millones para un viaje en junio', 'ask:Gráfica de mis gastos por mes', 'ask:Gráfica de torta de mis gastos por categoría', 'ask:Dibuja mi patrimonio', 'ask:Gráfica de mis gastos los próximos 3 meses', 'ask:Gráfica de lo que gano y lo que gasto'];
const PAGES = ['plus', 'settings', 'settings:me', 'settings:mode', 'settings:alerts', 'settings:lock', 'settings:backup', 'settings:money', 'settings:autofill', 'investments', ...['stocks', 'cdts', 'funds', 'earn', 'homes'].map(k => 'investments:' + k), 'categories', 'folder:week:Groceries', 'folder:month:Groceries', 'tags', 'reports', 'report:cat-exp', 'report:cattime-exp', 'report:cashflow', 'report:networth', 'fixed', 'trophies', 'streak', 'checkup', 'blocks:home', 'blocks:accounts', 'blocks:budget', 'blocks:insights', 'blocks:home:insights:where', 'blocks:insights:accounts:cards', 'person:n:juan', 'person:n:mamá'].map(t => 'page:' + t);
/** The first-time setup, on top of the data that is loaded. */
const SETUP = ['name', 'mode', 'currency', 'account', 'income', 'pockets', 'done', 'card', 'bills', 'split', 'cats', 'touches', 'invest'].map(t => 'setup:' + t);
/** What the help of each setup screen says. */
const HELPS = ['name', 'mode', 'currency', 'account', 'income', 'card', 'bills', 'pockets', 'limit', 'done', 'split', 'cats', 'touches', 'invest'].map(step => ({ name: 'setupHelp', step }));
const PLAIN = ['search', 'tags', 'sort', 'add', 'say', 'scan', 'cover', 'moneyCheck', 'fund', 'editPocket', 'addAcct', 'debt', 'friendNew', 'friendAdd', 'transfer', 'setAside', 'needs', 'newGoal', 'vacation', 'reminder', 'quickAdd', 'shortcut', 'shortcutAdd', 'wallet', 'privacy', 'incomeMonth', 'schedule', 'notifications', 'trade', 'cdt', 'mortgage', 'reconcile', 'cloud', 'tripNew', 'group', 'priceSettings'];

/** Every place worth opening with the data that is loaded: each kind of account, pocket, bill, goal… gets its own sheets. */
const placesOf = d => {
  const one = (list, key) => { const seen = new Set(); return (list ?? []).filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };
  const out = [...TABS, ...ASK, ...PAGES, ...SETUP, ...PLAIN.map(n => ({ name: n, id: null })), ...HELPS, 'page:trip:t1', 'page:tripstats:t1'];
  const add = (names, id, more = {}) => names.forEach(name => out.push({ name, id, ...more }));
  one(d.pockets, p => `${p.period}${p.kind ?? ''}${!!p.start}`).forEach(p => { add(['pocket', 'editPocket', 'move', 'refill'], p.id); out.push(`page:pockets:${p.id}`); });
  one(d.accounts, a => `${a.type}${!!a.notMine}`).forEach(a => { add(['acct', 'editAcct', 'acctActions', 'adjust', 'pay'], a.id); out.push({ name: 'export', acct: a.id }, { name: 'newBox', acct: a.id }, { name: 'cardLink', card: a.name }); });
  (d.cats ?? []).slice(0, 1).forEach(k => out.push({ name: 'editCat', folder: k.name }));
  one(d.goals, g => !!g.date).forEach(g => add(['goal', 'saved'], g.id));
  one(d.debts, x => x.dir).forEach(x => add(['debt', 'debtPay', ...(x.dir === 'owed' ? ['debtLost'] : [])], x.id));
  one(d.bills, r => r.kind).forEach(r => add(['schedule', 'billAsk'], r.id));
  one(d.expenses, e => `${!!e.split}${!!e.ruleId}`).forEach(e => { add(['txn'], e.id, { kind: 'expense' }); add(['splitBuy'], e.id); });
  one(d.incomes, i => !!i.ruleId).forEach(i => { add(['txn'], i.id, { kind: 'income' }); out.push({ name: 'setAside', income: i.id }); });
  (d.investments?.funds ?? []).slice(0, 2).forEach(f => { add(['fund', 'fundInfo'], f.id); add(['fundMove'], f.id, { kind: 'in' }); });
  (d.investments?.cdts ?? d.cdts ?? []).slice(0, 1).forEach(c => add(['cdt', 'cdtInfo'], c.id));
  one(d.investments?.trades, t => t.ticker).slice(0, 2).forEach(t => out.push({ name: 'holding', ticker: t.ticker }));
  const month = new Date().toISOString().slice(0, 7);
  ['need', 'want', 'save'].forEach(part => out.push({ name: 'share', part, month }));
  return out;
};
const label = p => (typeof p === 'string' ? p : `sheet:${Object.values(p).filter(v => v != null).join(':')}`);

/** Runs inside the page: what looks wrong on the screen right now. */
function look() {
  const out = [], W = innerWidth;
  const nm = el => (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
  const sheet = document.querySelector('.chat,.sheet-panel'), page = [...document.querySelectorAll('.page')].pop();
  const root = sheet ?? page ?? document.querySelector('.shell') ?? document.body;
  if (/Something went wrong|Algo salió mal/.test(document.body.innerText)) out.push('CRASH: "Something went wrong"');
  const rgb = v => { const m = v.match(/[\d.]+/g).map(Number), f = /^color\(srgb/.test(v) ? 255 : 1; return [m[0] * f, m[1] * f, m[2] * f, m[3] ?? 1]; };
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  // The page, and a sheet where the light behind its glass is strongest: the worst spot for text.
  const LIT = (() => { const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'), v = getComputedStyle(document.documentElement); return ['--page', '--lit-a'].map(k => { c.fillStyle = v.getPropertyValue(k).trim(); c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3), 1]; }); })();
  /** Text against the solid colours (under 1.3 the real background is a picture or a band this can't see) behind it; null when there is a picture, a gradient or something unusual. */
  const contrast = (el, cs) => {
    const layers = []; let op = 1;
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p); op *= +s.opacity;
      if (p.querySelector(':scope > img,:scope > svg[aria-hidden]') && p !== el.parentElement && p !== el) return null;
      if (p.matches('.shell,.page,.scroll-body,.sheet-panel,.chat')) { layers.push(p.matches('.sheet-panel,.chat') ? LIT[1] : LIT[0]); break; }
      const bg = s.backgroundColor; if (!/^(rgb|color\(srgb)/.test(bg)) return null;
      const c = rgb(bg); if (c[3] > 0) layers.push(c);
      if (s.backgroundImage !== 'none' && !/tex\//.test(s.backgroundImage)) return null;
      if (c[3] === 1) break;
      if (p.matches('.hero-seg .on')) { layers.push([255, 255, 255, 1]); break; } // its white mark, drawn by a sibling
      if (p.matches('.on-band,.page-band,.has-band > :nth-child(3)')) { layers.push([47, 79, 224, 1]); break; } // the cobalt band, drawn by a sibling
      if (/absolute|fixed/.test(s.position) && !layers.length) return null;
    }
    if (!layers.length || layers[layers.length - 1][3] < 1 || op < 1 || !/^(rgb|color\(srgb)/.test(cs.color)) return null;
    const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
    let bg = layers.pop(); while (layers.length) bg = [...over(layers.pop(), bg), 1];
    const a = lum(over(rgb(cs.color), bg)), b = lum(bg.slice(0, 3)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  /** The pill (a box with fully round ends you can see) that holds this text, if any. */
  const pillOf = el => {
    for (let p = el, i = 0; p && i < 4; p = p.parentElement, i++) {
      const s = getComputedStyle(p), q = p.getBoundingClientRect();
      if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && !parseFloat(s.borderTopWidth)) continue;
      return q.height > 14 && q.height < 110 && q.width > q.height * 1.3 && parseFloat(s.borderTopLeftRadius) >= q.height / 2 - 1 ? p : null;
    }
    return null;
  };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim(), el = n.parentElement; if (!t || !el || el.closest('script,style,select,svg,details:not([open]) > :not(summary)')) continue;
    if (/\bNaN\b|\bundefined\b|\bInfinity\b|Invalid Date|\[object |\bnull\b|\$\{|\{0\}/.test(t)) out.push(`BROKEN TEXT: ${t.slice(0, 80)}`);
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
    // Climb to the box that holds the text: is the text wider than a box with an edge you can see, or than the screen?
    let scrolls = false, cut = false;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p), q = p.getBoundingClientRect();
      if (p.closest('[aria-hidden=true]')) { scrolls = true; break; }
      if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 && (q.height < 260 || p.querySelector(':scope > table'))) { scrolls = true; break; }
      if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) { cut = true; if (t.length < 24 && /\d[.,]\d{2,3}/.test(t) && p.scrollWidth > p.clientWidth + 1) out.push(`AMOUNT CUT SHORT WITH "…": ${t}`); break; }
      if (s.position === 'fixed' || q.width < 3) { scrolls = q.width < 3; break; }
      const edge = parseFloat(s.borderRadius) > 0 && (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || parseFloat(s.borderWidth) > 0);
      if (edge && q.width > 20 && (b.right > q.right + 1.5 || b.left < q.left - 1.5)) { out.push(`TEXT OUT OF ITS BOX by ${Math.round(Math.max(b.right - q.right, q.left - b.left))}px: ${t.slice(0, 60)}`); cut = true; break; }
    }
    // In a pill, letters stay clear of the round ends, and text that takes two lines sits in the middle (a notice with an icon reads from the left).
    const pill = !scrolls && !cut && pillOf(el);
    if (pill) {
      const q = pill.getBoundingClientRect(), R = Math.min(parseFloat(getComputedStyle(pill).borderTopLeftRadius), q.height / 2, q.width / 2), fs = parseFloat(cs.fontSize);
      const lines = [...r.getClientRects()].filter(l => l.width > 1);
      const gap = Math.min(...lines.map(l => { const mid = (l.top + l.bottom) / 2, dy = Math.max(0, Math.min(mid - fs * 0.36 - q.top, q.bottom - mid - fs * 0.36)); const curve = dy < R ? R - Math.sqrt(R * R - (R - dy) ** 2) : 0; return Math.min(l.left - q.left, q.right - l.right) - curve; }));
      if (gap < 4) out.push(`TEXT TOO CLOSE TO THE EDGE (${gap.toFixed(1)}px): ${t.slice(0, 60)}`);
      if (new Set(lines.map(l => Math.round(l.top / 4))).size > 1 && cs.textAlign !== 'center' && !pill.querySelector('svg')) out.push(`TWO LINES OFF CENTRE IN A PILL: ${t.slice(0, 60)}`);
    }
    // Text cut in half by its own box, with no "…" to say so.
    if (!scrolls && !cut && /hidden|clip/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 3) out.push(`TEXT CUT OFF: ${t.slice(0, 60)}`);
    if (!scrolls && !el.closest('[disabled],[aria-disabled=true]')) { const c = contrast(el, cs); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700); if (!/^(0|[$€£]|US\$)$/.test(t) && c && (c > 1.3 || (el.closest('button') && /^(rgb\(|color\(srgb [^/]*\)$)/.test(getComputedStyle(el.closest('button')).backgroundColor))) && c < (big ? 3 : 4.5) - 0.05) out.push(`HARD TO READ (${c.toFixed(1)}:1, ${cs.color} ${cs.fontSize}): ${t.slice(0, 40)}`); }
    if (!scrolls && !cut && (b.right > W + 1.5 || b.left < -1.5)) out.push(`TEXT OFF THE SCREEN: ${t.slice(0, 60)}`);
  }
  // An icon drawn in nearly the same colour as its own circle (a canvas turns oklch into rgb).
  const px = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  root.querySelectorAll('svg[stroke=currentColor]').forEach(v => {
    const el = v.parentElement, cs = getComputedStyle(el), r = el.getBoundingClientRect(); if (!r.width || cs.visibility === 'hidden' || !/^rgb\(/.test(cs.backgroundColor)) return; // a see-through circle: what is behind it can't be read here
    px.clearRect(0, 0, 1, 1); px.fillStyle = getComputedStyle(v).color; px.fillRect(0, 0, 1, 1); const [R, G, B, A] = px.getImageData(0, 0, 1, 1).data;
    const c = A === 255 ? contrast(el, { color: `rgb(${R}, ${G}, ${B})` }) : null; if (c && c < 1.6) out.push(`ICON HARD TO SEE (${c.toFixed(1)}): ${el.outerHTML.slice(0, 110)}`);
  });
  // The big rolling amounts are hidden from screen readers, so the walk above skips them: they need room on both sides too.
  root.querySelectorAll('.roll').forEach(el => {
    const r = el.getBoundingClientRect(), box = el.closest('.band-glass,.pk-tile,button') ?? document.body, q = box.getBoundingClientRect();
    if (!r.width || el.closest('[inert]') || (r.left + r.right) / 2 < 0 || (r.left + r.right) / 2 > W) return; // the next face of the swipe row
    if (r.height < 10 || r.left < q.left + 8 || r.right > q.right - 8) out.push(`AMOUNT WITH NO ROOM (${Math.round(r.left - q.left)}/${Math.round(q.right - r.right)}px, ${Math.round(r.height)}px tall): ${el.closest('.fit-num').nextElementSibling?.textContent}`);
  });
  root.querySelectorAll('button,a[href],[role=button]').forEach(el => {
    const r = el.getBoundingClientRect(); if (!r.width || el.closest('[aria-hidden=true]') || getComputedStyle(el).visibility === 'hidden') return;
    if (!(el.innerText.trim() || el.getAttribute('aria-label') || el.title || el.closest('details:not([open])') || el.querySelector('img[alt]:not([alt=""]),[aria-label],svg title'))) out.push(`BUTTON WITH NO NAME: ${el.outerHTML.slice(0, 110)}`);
  });
  root.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(el => {
    if (!el.getBoundingClientRect().width || el.type === 'file' || el.closest('[aria-hidden=true],details:not([open])')) return;
    if (!(el.getAttribute('aria-label') || el.placeholder || el.labels?.length || el.title || el.getAttribute('aria-labelledby'))) out.push(`FIELD WITH NO NAME: ${el.outerHTML.slice(0, 110)}`);
  });
  return [...new Set(out)];
}

/** Long names and huge amounts, or a person who just started. */
const DATA = {
  big: x => ({
    // Half of what's scheduled asks, with months waiting for an answer: Home's question card.
    bills: x.bills.map((b, i) => (i % 2 ? b : { ...b, auto: false, ask: true, start: '2026-01-01', paidMonths: [], dueDay: 1, name: `${b.name} del apartamento de la familia Rodríguez` })),
    accounts: x.accounts.map((a, i) => ({ ...a, bal: (a.bal || 1) * 100, name: i % 2 ? a.name : `${a.name} de la familia Rodríguez Santamaría` })),
    pockets: x.pockets.map((p, i) => ({ ...p, weeklyStr: String((parseInt(p.weeklyStr) || 1) * 10), name: i % 2 ? p.name : `${p.name} y otras cosas del apartamento` })),
    cats: x.cats.map((k, i) => (i % 2 || k.name === 'Other' ? k : { ...k, name: `${k.name} y gastos de toda la familia` })), tags: x.tags.map(t => `${t}-con-la-familia-en-diciembre`),
    expenses: x.expenses.map(e => ({ ...e, amt: e.amt * 10, tags: (e.tags ?? []).map(t => `${t}-con-la-familia-en-diciembre`), cat: e.cat !== 'Other' && x.cats.findIndex(k => k.name === e.cat) % 2 === 0 ? `${e.cat} y gastos de toda la familia` : e.cat })), incomes: x.incomes.map(e => ({ ...e, amt: e.amt * 10 }))
  }),
  /** This month is over what there was, and next month's pay is switched on to try it. */
  over: x => ({
    pockets: x.pockets.map(p => ({ ...p, off: true })),
    settings: { ...x.settings, homeAll: true, tipsSeen: ['home', 'budget', 'accounts'], layouts: { ...x.settings.layouts, budget: { order: ['free'], hidden: [] } }, freeOn: x.bills.filter(b => b.kind === 'Income').map(b => 'next:' + b.id) },
    bills: x.bills.map(b => (b.kind === 'Income' ? { ...b, paidMonths: [...b.paidMonths, new Date().toISOString().slice(0, 7)] } : b)),
    accounts: x.accounts.map(a => (a.type === 'card' ? { ...a, bal: 900000000 } : a))
  }),
  foreign: x => ({ accounts: x.accounts.map(a => (a.id === 'a1' ? { ...a, bal: 493826000, fx: { cur: 'USD', bal: 123456.5, rate: 4000 } } : a.id === 'c1' ? { ...a, bal: 400000, limit: 50000000, fx: { cur: 'EUR', bal: 100, limit: 12500, rate: 4000 } } : a)) }),
  simple: x => ({ settings: { ...x.settings, simple: true } }),
  /** Nothing fits easily: huge amounts, over the limit, and expenses in every folder. */
  simpleBig: x => ({ settings: { ...x.settings, simple: true, limit: 90000000 }, expenses: [...x.cats.map((k, i) => ({ id: 'z' + i, ts: i, p: '', a: '', amt: 98765432 - i * 7000000, note: i % 2 ? k.name : 'Arriendo del apartamento de la familia Rodríguez', date: new Date().toISOString().slice(0, 10), tags: [], cat: k.name, sub: '' })), ...x.expenses] }),
  simpleEmpty: x => ({ settings: { ...x.settings, simple: true }, accounts: [], pockets: [], expenses: [], bills: [] }),
  empty: () => ({ accounts: [], pockets: [], expenses: [], incomes: [], moves: [], goals: [], debts: [], bills: [], notifications: [] })
};

/** Runs inside the page: the sample data in another currency, its amounts brought down to a normal size for it. */
function inCurrency([cur, by]) {
  const own = /^(trades|fx|fxPerUsd|quotes|ts|id|date)$/;
  const go = (v, k) => {
    if (own.test(k)) return v;
    if (Array.isArray(v)) return v.map(x => go(x, k));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, go(b, a)]));
    if (typeof v === 'number' && Math.abs(v) >= 1000 && Math.abs(v) < 1e11) return Math.round(v * by * 100) / 100;
    return typeof v === 'string' && /Str$/.test(k) && +v >= 1000 ? String(Math.round(v * by)) : v;
  };
  // Notifications keep the words they were sent with, so the sample's own (in pesos) go.
  window.__setData(x => { const y = go(JSON.parse(JSON.stringify(x)), ''); return { ...y, notifications: [], settings: { ...y.settings, currency: cur, country: undefined } }; });
}
/** Runs inside the page: amounts written with another currency's symbol or separators, and words only Colombia uses. */
function wrongMoney([sym, group, dec]) {
  const text = (document.querySelector('.chat,.sheet-panel') ?? [...document.querySelectorAll('.page')].pop() ?? document.querySelector('.shell') ?? document.body).innerText.replace(/\u00a0/g, ' ');
  const e = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ok = new RegExp(`^(US)?${e(sym)}(\\d{1,3}(${e(group)}\\d{3})+|\\d+)(${e(dec)}\\d{1,2})?$`), usd = new RegExp(`^US\\$(\\d{1,3}(${e(group)}\\d{3})+|\\d+)(${e(dec)}\\d{1,2})?$`);
  const money = [...text.matchAll(/(US)?[$€] ?\d[\d.,]*/g)].map(m => m[0].replace(/[.,]$/, '')).filter(v => !ok.test(v) && !usd.test(v));
  const words = (text.match(/[^\n]*(\bCOP\b|\bpesos?\b|\bcolombian[oa]?s?\b|4x1000|\bTRM\b|\bUVR\b|FRECH|E\.A\.|cesant[ií]as|fiduc|chapinero)[^\n]*/gi) ?? []).map(x => x.trim());
  return [...new Set([...money, ...words])];
}

(async () => {
  const a = args({ only: Object.keys(SETUPS).join(','), places: '', taps: '120', url: 'http://localhost:5199/', seed: '7', atonce: '9' });
  const found = new Map();
  const note = (what, where) => { if (!found.has(what)) found.set(what, new Set()); found.get(what).add(where); };
  const run = async name => {
    const s = SETUPS[name]; if (!s) throw new Error('Unknown setup: ' + name);
    const { browser, page, errors } = await openApp({ url: a.url, ...s });
    try {
      page.on('dialog', d => d.dismiss().catch(() => {}));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|ERR_FAILED|FirebaseError|blocked by CORS/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
      await page.evaluate(() => { window.__ai = { ready: async () => true, fill: async () => { throw new Error('nothing'); }, write: async () => '' }; localStorage.setItem('pockets-claude-files', 'yes');
        const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), m = (n, name, amount, way, sort, folder) => ({ date: day(n), name, amount, way, sort, folder, currency: 'COP' });
        window.__scan = { bank: 'Bancolombia', credit_card: false, closing: 1234567890, movements: [m(2, 'Rappi', 45900, 'out', 'normal', 'Food & dining > Delivery'), m(3, 'Supermercado La Vereda de la Esquina', 1234567, 'out', 'normal', ''), m(4, 'Julián', 150000, 'in', 'normal', ''), m(5, 'Nequi', 90000, 'out', 'own', '')] }; window.__setUI({}); });
      if (s.width) await page.setViewportSize({ width: s.width, height: 640 });
      // The small phone also gets slightly wider letters, as some systems draw them: a row that only just fits is a bug waiting.
      if (s.width) await page.addStyleTag({ content: 'body *{letter-spacing:0.3px!important}' });
      if (s.data) { await page.evaluate(`window.__setData(${DATA[s.data]})`); await page.waitForTimeout(400); }
      await page.evaluate(TRIP, (s.data === 'big' ? 400 : 1) * (s.by ?? 1));
      if (s.cur) { await page.evaluate(inCurrency, [s.cur, s.by]); await page.waitForTimeout(400); }
      const d = await page.evaluate(() => { let y; window.__setData(x => { y = x; return {}; }); return JSON.parse(JSON.stringify(y)); });
      const places = (a.places ? a.places.split(',') : s.places ?? placesOf(d)).flatMap(p => (p !== 'txn' ? [p] : d.expenses.length ? [{ name: 'txn', kind: 'expense', id: d.expenses[0].id }] : []));
      const flushErrors = where => { errors.splice(0).forEach(e => note('ERROR: ' + e.split('\n')[0].slice(0, 220), `${name} ${where}`)); };
      flushErrors('opening');
      const open = async p => (typeof p === 'string' ? go(page, p, p.startsWith('setup:') ? 560 : 380) : (await page.evaluate(x => window.__setUI({ sheet: x }), p), page.waitForTimeout(380)));
      for (const p of places) {
        if (typeof p !== 'string') await page.evaluate(() => window.__setUI({ sheet: null, page: null, tab: 'home', ask: undefined }));
        await open(p);
        const check = async at => {
          (await page.evaluate(look)).forEach(x => note(x, `${name} ${at}`));
          if (s.cur) (await page.evaluate(wrongMoney, s.format)).filter(x => !PESOS_OK.test(x)).forEach(x => note('OTHER CURRENCY: ' + x.slice(0, 130), `${name} ${at}`));
          if (s.lang === 'es') (await englishLeft(page)).forEach(x => note('STILL IN ENGLISH: ' + x.slice(0, 110), `${name} ${at}`));
          flushErrors(at);
        };
        await check(label(p));
        // Insights has three views.
        if (p === 'tab:insights') for (const w of [/^(Week|Semana)$/, /^(Year|Año)$/, /^(Month|Mes)$/]) { await page.getByText(w).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); await check(`${label(p)} ${w.source.slice(2, 6)}`); }
      }
      // Tap around: the same random path every time for a given seed, so a crash can be repeated.
      let r = +a.seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      let trail = [];
      for (let i = 0; i < +a.taps; i++) {
        if (i % 12 === 0) { const p = places[Math.floor(rnd() * places.length)]; await page.evaluate(() => window.__setUI({ sheet: null, page: null, ask: undefined })); await open(p); trail = [label(p)]; }
        const hit = await page.evaluate(x => {
          const top = document.querySelector('.chat,.sheet-panel') ?? [...document.querySelectorAll('.page')].pop() ?? document;
          const all = [...top.querySelectorAll('button:not([disabled]),[role=button],[role=switch]')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.top >= 0 && b.bottom <= innerHeight && !/log out|cerrar sesión|google|language|idioma|español|english|file|archivo/i.test(e.innerText + (e.getAttribute('aria-label') ?? '')); });
          const e = all[Math.floor(x * all.length)]; if (!e) return null; const n = (e.innerText || e.getAttribute('aria-label') || '?').trim().slice(0, 30); e.click(); return n;
        }, rnd());
        trail.push(hit ?? '-');
        await page.waitForTimeout(120);
        if (errors.length) flushErrors('tapping ' + trail.join(' > '));
        const bad = await page.evaluate(look); bad.filter(x => /^(CRASH|BROKEN)/.test(x)).forEach(x => note(x, `${name} tapping ${trail.join(' > ')}`));
      }
      console.log(`${name}: ${places.length} places, ${a.taps} taps`);
    } catch (e) { note('SWEEP STOPPED: ' + e.message.split('\n')[0], name); }
    await browser.close();
  };
  const queue = a.only.split(',');
  await Promise.all(Array.from({ length: +a.atonce }, async () => { for (let n = queue.shift(); n; n = queue.shift()) await run(n).catch(e => note('SWEEP STOPPED: ' + e.message.split('\n')[0], n)); }));
  for (const [what, where] of [...found].sort()) { const w = [...where]; console.log(`${what}\n    ${w.slice(0, 3).join(' | ')}${w.length > 3 ? ` (+${w.length - 3})` : ''}`); }
  console.log(`\n${found.size} problem(s).`);
  process.exit(found.size ? 1 : 0);
})();
