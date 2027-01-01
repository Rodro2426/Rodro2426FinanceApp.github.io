// Lock-screen notifications. Firebase keeps the data; a small Cloudflare Worker (cloudflare/pockets-push.js)
// delivers the notifications. Each phone that turns them on gets a "notification address" from Apple (or Google,
// Mozilla), saved on the Worker (/subscribe), where only the Worker can read it.
import { auth } from './cloud';
import { getLang, tr } from './i18n';
import { phone, phoneFacts } from './native';
import type { Data } from './types';
import { upcomingReminders } from './reminders';
import { getData } from './store';

/** The Worker's address (set once it's deployed). Empty = lock-screen notifications aren't available yet. */
export const PUSH_URL: string = 'https://pockets-push.santi-health.workers.dev';
/** Public half of the notification signing key; the private half is a secret in the Worker. */
export const VAPID_PUBLIC = 'BOnlN8on5VmeBKs8p-PcRBYxolX2PY79zaTJyVK979ram_9HJZFDwyLXnlmCdQxdffONf0jv8pEuJRweJck9Tw4';

const ON = 'pockets-push', DEVICE = 'pockets-device', SCHED = 'pockets-push-sched', SAVED = 'pockets-push-kv';
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not saved */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* none */ } } };
export const deviceId = () => { let id = ls.get(DEVICE); if (!id) { id = Math.random().toString(36).slice(2, 12); ls.set(DEVICE, id); } return id; };

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
/** ok: can turn on. install: on iPhone, only from the home-screen app. old: this browser/iOS can't. off: not set up yet. */
export function pushSupport(): 'ok' | 'install' | 'old' | 'off' {
  if (phoneFacts) return 'ok';
  if (!PUSH_URL) return 'off';
  if (isIOS() && !standalone()) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'old';
  return 'ok';
}
export const pushOn = () => ls.get(ON) === '1' && (!!phoneFacts || typeof Notification !== 'undefined' && Notification.permission === 'granted');

/**
 * In the iPhone app the phone keeps the reminders itself: no server and no account. Friends' messages can't ring there
 * yet (that needs Apple's own push, which needs the paid developer account).
 */
async function keepOnPhone(d: Data) {
  const items = upcomingReminders(d), saved = await phone<number>('remind', { items });
  if (saved < 0) ls.del(ON); // turned off in the iPhone's Settings
  return saved;
}

/** Registers the background script that shows notifications (harmless if notifications stay off). */
export function registerSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

const b64u = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function subscription(create: boolean) {
  const reg = await navigator.serviceWorker.ready;
  const have = await reg.pushManager.getSubscription();
  if (have || !create) return have;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
}

/**
 * Saves this device's address on the Worker. `legacy` is the old way (the public profile), used only while the Worker
 * doesn't know /subscribe yet; once it does, the old copy in the profile is removed.
 */
async function register(sub: PushSubscription, legacy?: Legacy) {
  const r = await post('/subscribe', { device: deviceId(), sub: sub.toJSON(), lang: getLang(), blocked: getData().settings.blocked ?? [] }).catch(() => null);
  if (r?.saved) { ls.set(SAVED, '1'); await legacy?.remove(deviceId()).catch(() => {}); return; }
  if (!legacy) throw new Error('Couldn\'t reach the notification server.');
  await legacy.save(deviceId(), JSON.stringify(sub.toJSON()));
}
export interface Legacy { save: (device: string, sub: string) => Promise<void>; remove: (device: string) => Promise<void> }

/** Asks permission (must come from a tap), subscribes this phone and saves its address. null = done, else a message. */
export async function enablePush(legacy: Legacy, d: Data): Promise<string | null> {
  if (phoneFacts) {
    if (!(await phone<boolean>('allow'))) return 'Notifications are blocked. Turn them on in Settings > Notifications > Pockets.';
    ls.set(ON, '1'); await keepOnPhone(d);
    return null;
  }
  const s = pushSupport();
  if (s === 'off') return 'Lock-screen notifications aren\'t set up yet.';
  if (s === 'install') return 'On iPhone, open Pockets from its home-screen icon to turn on notifications.';
  if (s === 'old') return 'This browser can\'t show notifications. On iPhone you need iOS 16.4 or newer.';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'Notifications are blocked. Turn them on in Settings > Notifications > Pockets.' : 'Notifications were not allowed.';
  try {
    const sub = await subscription(true);
    if (!sub) return 'Couldn\'t turn on notifications.';
    await register(sub, legacy);
    ls.set(ON, '1'); ls.del(SCHED);
    await syncReminders(d, true);
    return null;
  } catch (e) { return (e as Error).message || 'Couldn\'t turn on notifications.'; }
}

/** Phones that turned notifications on with an older version: move the address from the public profile to the Worker. */
export async function movePushAddress(legacy: Legacy) {
  if (phoneFacts || !pushOn() || ls.get(SAVED) === '1' || !auth.currentUser) return;
  const sub = await subscription(false).catch(() => null);
  if (sub) await register(sub, legacy).catch(() => {});
}

/** Stops notifications on this device. Runs even if the permission was turned off in Settings meanwhile (logout). */
export async function disablePush(legacy: Legacy) {
  const was = ls.get(ON) === '1';
  ls.del(ON);
  if (!was) return;
  if (phoneFacts) { await phone('remind', { items: [] }); return; }
  try { await post('/schedule', { device: deviceId(), items: [] }); } catch { /* fine */ }
  try { await post('/subscribe', { device: deviceId(), sub: null }); } catch { /* fine */ }
  try { const sub = await subscription(false); await sub?.unsubscribe(); } catch { /* fine */ }
  await legacy.remove(deviceId()).catch(() => {});
  ls.del(SCHED); ls.del(SAVED);
}

/**
 * While the Worker may still be the old one (it needs the address in each request), send it along until this phone
 * is registered on the new one. The new Worker ignores it.
 * shortcut: remove once the new Worker has been live for a while (every phone then has SAVED).
 */
async function oldSub() {
  if (ls.get(SAVED) === '1') return {};
  const sub = await subscription(false).catch(() => null);
  return sub ? { sub: sub.toJSON() } : {};
}

/** The people you blocked, so the Worker never rings your phones for them (trips you still share included). */
export const sendBlockList = (blocked: string[]) => post('/subscribe', { device: deviceId(), blocked }).catch(() => null);

/** Account deleted: the Worker forgets every device and reminder of this account. */
export const forgetPush = () => post('/forget', {}).catch(() => null);

async function post(path: string, body: unknown) {
  const token = await auth.currentUser?.getIdToken();
  if (!PUSH_URL || !token) return null;
  const r = await fetch(PUSH_URL.replace(/\/$/, '') + path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.ok ? r.json() : null;
}

/** Tells the other people in a trip or conversation (only those with notifications on get anything). */
export function notifyThread(thread: string, n: { title: string; body: string; url: string; tag: string; kind?: 'new' | 'paid' | 'accepted'; /** More exact than `kind`, for the Worker that knows it (the older one uses `kind`). */ what?: 'off' | 'back' }) {
  if (!PUSH_URL) return;
  post('/notify', { thread, ...n }).catch(() => { /* in-app notifications still cover it */ });
}

/** Sends this phone's upcoming reminders to the server when they change. */
export async function syncReminders(d: Data, force = false) {
  if (phoneFacts) { if (pushOn()) await keepOnPhone(d); return; }
  if (!PUSH_URL || !pushOn() || !auth.currentUser) return;
  const items = upcomingReminders(d);
  const sig = JSON.stringify(items.map(i => [i.at, i.tag, i.body]));
  if (!force && ls.get(SCHED) === sig) return;
  const r = await post('/schedule', { device: deviceId(), items, ...(await oldSub()) }).catch(() => null);
  if (r?.saved) ls.set(SCHED, sig);
}

/* ---------------- Check panel (Profile) ---------------- */
export interface PushStatus { kv?: boolean; saved?: boolean; items?: number; next?: number; sent?: number; overdue?: number; error?: string }
/** What the server has saved for this phone. null = couldn't reach it. */
export async function pushStatus(): Promise<PushStatus | null> {
  if (phoneFacts) return { saved: true, ...(await phone<{ items: number; next: number }>('waiting')) };
  return post('/status', { device: deviceId() }).catch(() => null);
}
/** Sends this phone a test notification right away (checks the whole chain: server, Apple, the phone). */
export async function sendTestPush(): Promise<{ ok: boolean; status?: number; gone?: boolean; error?: string } | null> {
  if (phoneFacts) return { ok: await phone<boolean>('test', { text: tr('Your reminders arrive like this.') }) };
  const sub = await subscription(false).catch(() => null);
  if (!sub) return { ok: false, error: 'This phone has no notification address. Turn the switch off and on again.' };
  return post('/test', { device: deviceId(), ...(await oldSub()) }).catch(() => null);
}
/** Sends the reminders now, even if nothing changed. Returns how many the server saved. */
export async function syncRemindersNow(d: Data): Promise<{ saved: boolean; items: number; error?: string }> {
  if (!PUSH_URL || !pushOn() || !auth.currentUser) return { saved: false, items: 0, error: 'Notifications are off on this phone.' };
  const sub = await subscription(false).catch(() => null);
  if (!sub) return { saved: false, items: 0, error: 'This phone has no notification address. Turn the switch off and on again.' };
  const items = upcomingReminders(d);
  const r = await post('/schedule', { device: deviceId(), items, ...(await oldSub()) }).catch(() => null);
  if (r?.saved) ls.set(SCHED, JSON.stringify(items.map(i => [i.at, i.tag, i.body])));
  return r ? { saved: !!r.saved, items: r.items ?? items.length, error: r.error } : { saved: false, items: 0, error: 'Couldn\'t reach the notification server.' };
}
