// Turns new activity in shared trips (other people's expenses, payments and messages) into Home notifications.
import { checkDmActivity, checkTripActivity, dmKey, loadFriends, loadItems, markRead, myUid, getSocial, type DmActivity, type Friend, type TripActivity } from './social';
import { getState, openSheet, setData, setUI } from './store';
import { fmt, moneyScale } from './derive';
import { sharesOf } from './settle';
import { todayISO } from './dates';
import type { Notif } from './types';

/** The notifications for one batch of activity. Messages are grouped: one notification per trip per day, updated as more arrive. */
export function tripNotifs(acts: TripActivity[], uid: string, today: string, existing: Notif[], now = Date.now()): Notif[] {
  const out: Notif[] = [];
  acts.forEach(({ trip, items, messages, joined }) => {
    const title = `${trip.emoji} ${trip.name}`.trim();
    if (joined) {
      const n = trip.members.length + trip.guests.length;
      out.push({ id: `trip:${trip.id}:joined`, date: today, ts: now, kind: 'trip', title, body: `You were added to this trip · ${n} people. Your share of new expenses shows up here.`, read: false, dismissed: false, bannered: false, link: { trip: trip.id } });
    }
    const who = (id: string) => trip.names[id] ?? trip.guests.find(g => g.id === id)?.name ?? 'Someone';
    items.forEach(it => {
      let body: string;
      if (it.kind === 'payment') body = it.to === uid ? `${who(it.paidBy)} paid you ${fmt(it.amount)}` : `${who(it.paidBy)} paid ${who(it.to ?? '')} ${fmt(it.amount)}`;
      else {
        const mine = sharesOf(it, moneyScale())[uid];
        body = `${who(it.createdBy)} added ${it.desc} · ${fmt(it.amount)}${mine ? ` · your share ${fmt(mine)}` : ''}`;
      }
      out.push({ id: `trip:${trip.id}:item:${it.id}`, date: today, ts: now, kind: 'trip', title, body, read: false, dismissed: false, bannered: false, link: { trip: trip.id, item: it.id } });
    });
    if (messages.length) {
      const id = `trip:${trip.id}:chat:${today}`;
      const before = existing.find(n => n.id === id && !n.dismissed);
      const count = messages.length + (before ? Number(before.body.match(/^(\d+) new messages/)?.[1] ?? 1) : 0);
      const last = messages[messages.length - 1];
      const words = last.text.length > 80 ? last.text.slice(0, 79) + '…' : last.text;
      const text = last.gif || last.img?.gif ? (words ? `GIF · ${words}` : 'GIF') : last.img ? (words ? `📷 ${words}` : '📷 Photo') : words;
      out.push({ id, date: today, ts: now, kind: 'trip', title, body: (count > 1 ? `${count} new messages · ` : '') + `${last.name}: ${text}`, read: false, dismissed: false, bannered: false, link: { trip: trip.id, chat: true } });
    }
  });
  return out;
}

/** One notification per friend per day for direct messages, counting up as more arrive. */
export function dmNotifs(acts: DmActivity[], today: string, existing: Notif[], now = Date.now()): Notif[] {
  return acts.map(({ dm, messages }) => {
    const id = `dm:${dm.other}:${today}`;
    const before = existing.find(n => n.id === id && !n.dismissed);
    const count = messages.length + (before ? Number(before.body.match(/^(\d+) new messages/)?.[1] ?? 1) : 0);
    const last = messages[messages.length - 1];
    const words = last.text.length > 80 ? last.text.slice(0, 79) + '…' : last.text;
    const text = last.gif || last.img?.gif ? (words ? `GIF · ${words}` : 'GIF') : last.img ? (words ? `📷 ${words}` : '📷 Photo') : words;
    return { id, date: today, ts: now, kind: 'dm' as const, title: dm.name, body: (count > 1 ? `${count} new messages · ` : '') + text, read: false, dismissed: false, bannered: false, link: { dm: dm.other } };
  });
}

/**
 * Friend requests sent to you, and your requests that were accepted: one notification each, once.
 * `seen` lists what was already handled ("in:<id>" for a request to you, "ok:<id>" for an accepted friendship);
 * null the first time, when friendships accepted before don't need a notification (requests waiting for you still do).
 */
export function friendNotifs(friends: Friend[], seen: string[] | null, today: string, now = Date.now()): { notifs: Notif[]; seen: string[] } {
  const had = new Set(seen ?? []), out: Notif[] = [], next = new Set(had);
  friends.forEach(f => {
    if (f.status === 'pending' && f.incoming) {
      if (!had.has(`in:${f.id}`)) out.push({ id: `fr:${f.id}`, date: today, ts: now, kind: 'trip', title: 'New friend request', body: `${f.name} wants to be your friend on Pockets. Tap to accept.`, read: false, dismissed: false, bannered: false, link: { friends: true } });
      next.add(`in:${f.id}`);
    }
    if (f.status === 'accepted') {
      if (seen && !had.has(`ok:${f.id}`) && !f.incoming) out.push({ id: `fra:${f.id}`, date: today, ts: now, kind: 'trip', title: `${f.name} accepted your request`, body: 'You are friends now: share trips, debts and messages.', read: false, dismissed: false, bannered: false, link: { friends: true } });
      next.add(`ok:${f.id}`);
    }
  });
  return { notifs: out, seen: [...next].slice(-400) };
}
const FR_SEEN = 'pockets-fr-seen';
async function checkFriends(): Promise<Notif[]> {
  await loadFriends();
  let seen: string[] | null = null;
  try { const raw = localStorage.getItem(`${FR_SEEN}:${myUid()}`); seen = raw ? JSON.parse(raw) : null; } catch { /* none */ }
  const r = friendNotifs(getSocial().friends, seen, todayISO());
  try { localStorage.setItem(`${FR_SEEN}:${myUid()}`, JSON.stringify(r.seen)); } catch { /* not saved */ }
  return r.notifs;
}

let busy = false;
/** Checks the trips once and adds what's new to the notifications. Skipped during the tour (practice data). */
export async function pollTrips() {
  if (busy) return;
  busy = true;
  try {
    const [acts, dmActs, frs] = await Promise.all([checkTripActivity(), checkDmActivity().catch(() => [] as DmActivity[]), checkFriends().catch(() => [] as Notif[])]);
    const page = getState().ui.page;
    // A conversation you're looking at right now doesn't need a notification.
    const dms = dmActs.filter(a => page !== `dm:${a.dm.other}`);
    // Messages in a chat you're looking at right now don't need a notification.
    const shown = acts.map(a => (page === `tripchat:${a.trip.id}` ? { ...a, messages: [] } : a)).filter(a => a.items.length || a.messages.length || a.joined);
    if (!shown.length && !dms.length && !frs.length) return;
    setData(x => {
      const fresh = [...frs, ...tripNotifs(shown, myUid(), todayISO(), x.notifications), ...dmNotifs(dms, todayISO(), x.notifications)];
      const ids = new Set(fresh.map(n => n.id));
      return { notifications: [...fresh, ...x.notifications.filter(n => !ids.has(n.id))] };
    });
  } catch { /* offline or signed out: try again next time */ } finally { busy = false; }
}

/** Opens what a trip notification is about: the chat, or the trip with that expense open. */
export async function openTripLink(link: NonNullable<Notif['link']>) {
  if (link.friends) { setUI({ sheet: null, page: null, tab: 'social' }); return; }
  if (link.dm) { setUI({ sheet: null, page: `dm:${link.dm}` }); markRead(dmKey(link.dm)); return; }
  if (!link.trip) return;
  if (link.chat) { setUI({ sheet: null, page: `tripchat:${link.trip}` }); markRead(link.trip); return; }
  setUI({ sheet: null, page: `trip:${link.trip}` });
  if (link.item) { const trip = link.trip; await loadItems(trip).catch(() => {}); openSheet({ name: 'tripItem', trip, id: link.item }); }
}
