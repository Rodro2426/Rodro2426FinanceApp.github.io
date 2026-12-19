// Friends and shared trips, stored in Firestore so every member sees the same thing.
//   profiles/{uid}            name + small photo (readable by signed-in people, by id only; no email, no device addresses)
//   emails/{email}            -> { uid, name }  lets someone find you by exact email (only verified emails)
//   friendships/{a_b}         { users: [a, b], from, status: 'pending' | 'accepted', names }
//   trips/{tripId}            { name, emoji, owner, members: [uid], guests: [{id, name}], names }
//   trips/{tripId}/items/{id} expenses and payments (see settle.ts)
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore/lite';
import { auth, db, getSync } from './cloud';
import { notifyThread, sendBlockList, type Legacy } from './push';
import { getLang } from './i18n';
import { getData, setData, flash } from './store';
import { debtsOf, saveDebt } from './debts';
import { debtFromDoc, planDebtSync, type DebtDoc } from './debtShare';
import { fmtPlain } from './derive';
import { groupWideItems, relinkPerson, withMorePeople, type Member, type TripItem } from './settle';

export interface Friend { uid: string; name: string; email: string; status: 'pending' | 'accepted'; incoming: boolean; id: string }
export interface Trip { id: string; name: string; emoji: string; owner: string; members: string[]; guests: Member[]; names: Record<string, string>; createdAt: number; updatedAt: number; /** When the last chat message was sent (expenses use updatedAt). */ chatAt?: number }

const me = () => auth.currentUser;
/** Your name as friends see it: the name in your Profile, then your account's name, then your email's first part. */
const myName = () => {
  const own = getData().settings.name?.trim();
  return ((own && own.toLowerCase() !== 'there' ? own : '') || me()?.displayName?.trim() || me()?.email?.split('@')[0] || 'Me').slice(0, 60);
};
/** Text from someone else, as text: anything that isn't a string becomes '' (a map in a name would crash the screen). */
export const txt = (v: unknown, n = 60) => (typeof v === 'string' ? v : '').slice(0, n);
const numOr0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/**
 * A picture from someone else, only if it's safe to load: a photo carried inside the message (data:image) or, with
 * `giphy`, a GIPHY address. Anything else (a link to someone's own server, which would log your IP) is dropped.
 */
export const safeImg = (v: unknown, giphy = false): string | null =>
  typeof v === 'string' && (/^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || (giphy && /^https:\/\/(media\d?|i)\.giphy\.com\/[\w\-./?=&%]+$/.test(v))) ? v : null;
/** A chat message as read from Firestore, checked field by field. null when it isn't a message. */
export function cleanMsg(raw: unknown, id: string): Message | null {
  const x = (raw ?? {}) as Record<string, unknown>;
  if (typeof x.uid !== 'string' || typeof x.createdAt !== 'number') return null;
  const m: Message = { id, uid: x.uid, name: txt(x.name) || 'Friend', text: txt(x.text, 2000), createdAt: x.createdAt };
  const img = x.img as Record<string, unknown> | undefined, thumb = img && safeImg(img.thumb);
  if (img && thumb) m.img = { thumb, w: numOr0(img.w), h: numOr0(img.h), ...(typeof img.media === 'string' ? { media: img.media.slice(0, 40) } : {}), ...(img.gif === true ? { gif: true } : {}) };
  const g = x.gif as Record<string, unknown> | undefined, url = g && safeImg(g.url, true), big = g && safeImg(g.big, true);
  if (g && url && !url.startsWith('data:')) m.gif = { url, w: numOr0(g.w), h: numOr0(g.h), ...(big && !big.startsWith('data:') ? { big } : {}) };
  return m;
}
const cleanMsgs = (docs: { id: string; data: () => unknown }[]) => docs.map(d => cleanMsg(d.data(), d.id)).filter((m): m is Message => !!m);
export const pairId = (a: string, b: string) => [a, b].sort().join('_');
const clean = (e: string) => e.trim().toLowerCase();

/* ---------------- State shared with the screens ---------------- */
export interface Message {
  id: string; uid: string; name: string; text: string; createdAt: number;
  /** A photo: the small preview is here; the full photo is in trips/{id}/media/{media}. */
  img?: { thumb: string; w: number; h: number; media?: string; gif?: boolean };
  /** A GIF from GIPHY. */
  gif?: { url: string; w: number; h: number; big?: string };
}
interface SocialState { /** Debts friends sent you, waiting for Accept or Decline. */ debtRequests: DebtDoc[]; /** Direct-message conversations, newest first. */ dms: Dm[]; /** Friends' profile pictures (small), by account id; null = no picture. */ photos: Record<string, string | null>; friends: Friend[]; trips: Trip[]; items: Record<string, TripItem[]>; messages: Record<string, Message[]>; latest: Record<string, number>; loading: boolean; error: string | null; loadedAt: number }
let state: SocialState = { debtRequests: [], dms: [], photos: {}, friends: [], trips: [], items: {}, messages: {}, latest: {}, loading: false, error: null, loadedAt: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
export const getSocial = () => state;
export const subscribeSocial = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const setS = (p: Partial<SocialState>) => { state = { ...state, ...p }; emit(); };
const fail = (e: unknown) => {
  const msg = (e as { code?: string }).code === 'permission-denied' ? 'Firebase refused this. Check that the new security rules were published.' : (e as Error).message;
  setS({ loading: false, error: msg });
  return msg;
};

/* ---------------- Profile ---------------- */
/** Keeps your public profile up to date; your email becomes findable once it's confirmed. The profile no longer
 *  holds your email (older versions wrote it there, so it's removed on every write). */
export async function ensureProfile(name?: string) {
  const u = me(); if (!u) return;
  const n = (name?.trim() || myName()).slice(0, 60);
  await setDoc(doc(db, 'profiles', u.uid), { name: n, email: deleteField(), updatedAt: Date.now() }, { merge: true });
  if (u.emailVerified && u.email) await setDoc(doc(db, 'emails', clean(u.email)), { uid: u.uid, name: n });
}

/* ---------------- Notification addresses (old way) ---------------- */
// Addresses now live on the Worker (push.ts register). These write or remove the old copy in the public profile,
// used only while the Worker doesn't know /subscribe yet.
export const pushLegacy: Legacy = {
  async save(device, sub) {
    const u = me(); if (!u) throw new Error('Sign in first.');
    await setDoc(doc(db, 'profiles', u.uid), { push: { [device]: sub }, email: deleteField(), updatedAt: Date.now() }, { merge: true });
  },
  // Removes every address from the profile (not just this phone's): other updated phones register on the Worker
  // again on their next open (movePushAddress), so nothing stays public.
  async remove() {
    const u = me(); if (!u) return;
    await updateDoc(doc(db, 'profiles', u.uid), { push: deleteField(), email: deleteField() });
  }
};

/* ---------------- Profile pictures ---------------- */
// Your picture is copied to your public profile as a small 160px image (about 10 KB) so friends can see it.
// Friends' pictures are fetched once per visit and kept in memory.
export async function publishPhoto(photo: string | null) {
  const u = me(); if (!u) return;
  let small: string | null = null;
  if (photo) {
    const { shrink } = await import('./chatMedia');
    const blob = await (await fetch(photo)).blob();
    small = (await shrink(blob, 160, 30_000)).data;
  }
  await setDoc(doc(db, 'profiles', u.uid), { photo: small, email: deleteField(), updatedAt: Date.now() }, { merge: true });
  setS({ photos: { ...state.photos, [u.uid]: small } });
}
const asked = new Set<string>();
/** Loads the pictures of these people (once per visit each). */
export async function loadPhotos(uids: string[]) {
  const want = [...new Set(uids)].filter(id => id && !id.startsWith('g:') && !asked.has(id));
  if (!want.length) return;
  want.forEach(id => asked.add(id));
  // A failed fetch (offline) keeps what's already here and is tried again next time.
  const got = await Promise.all(want.map(id => getDoc(doc(db, 'profiles', id)).then(d => [id, (d.exists() && safeImg(d.data().photo)) || null] as const).catch(() => { asked.delete(id); return null; })));
  const ok = got.filter((x): x is readonly [string, string | null] => !!x);
  if (ok.length) setS({ photos: { ...state.photos, ...Object.fromEntries(ok) } });
}

/* ---------------- Friends ---------------- */
export async function loadFriends() {
  const u = me(); if (!u) return;
  const snap = await getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', u.uid)));
  // Only real friendships: two different people, and the id is their two ids in order (a fake one made before the
  // rules checked this is ignored, so it can't unlock debts or messages here).
  const real = snap.docs.filter(d => { const us = (d.data() as { users?: unknown }).users; return Array.isArray(us) && us.length === 2 && us[0] !== us[1] && d.id === [...us].sort().join('_'); });
  const friends: Friend[] = real.map(d => {
    const f = d.data() as { users: string[]; from: string; status: 'pending' | 'accepted'; names: Record<string, string>; emails?: Record<string, string> };
    const other = f.users.find(x => x !== u.uid) ?? '';
    return { id: d.id, uid: other, name: txt(f.names?.[other]) || 'Friend', email: txt(f.emails?.[other], 254), status: f.status === 'accepted' ? 'accepted' as const : 'pending' as const, incoming: f.from !== u.uid };
  }).sort((a, b) => a.name.localeCompare(b.name));
  setS({ friends });
}

/** Sends a friend request to whoever confirmed this email. */
export async function addFriendByEmail(email: string): Promise<string | null> {
  const u = me(); if (!u) return 'Sign in first.';
  const e = clean(email);
  if (!e.includes('@')) return 'That email doesn\'t look right.';
  if (e === clean(u.email ?? '')) return 'That\'s your own email.';
  try {
    const found = await getDoc(doc(db, 'emails', e));
    if (!found.exists()) return 'Nobody with that email uses Pockets yet (or they haven\'t confirmed their email). Ask them to create an account and tap the link in their confirmation email.';
    const raw = found.data() as { uid?: unknown; name?: unknown }, uid = txt(raw.uid, 40), name = txt(raw.name) || 'Friend';
    if (!uid) return 'Nobody with that email uses Pockets yet.';
    const id = pairId(u.uid, uid), ref = doc(db, 'friendships', id);
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) {
      const f = existing.data() as { status: string; from: string };
      if (f.status === 'accepted') return `${name} is already your friend.`;
      if (f.from === u.uid) return `You already sent ${name} a request.`;
      await updateDoc(ref, { status: 'accepted' }); acceptedPush(id); await loadFriends(); return null; // they had asked you: accept
    }
    if (blocked().includes(uid)) return `You blocked ${name}. Unblock them in Friends & trips first.`;
    await setDoc(ref, { users: [u.uid, uid], from: u.uid, status: 'pending', names: { [u.uid]: myName(), [uid]: name }, emails: { [u.uid]: clean(u.email ?? ''), [uid]: e }, createdAt: Date.now() });
    // A lock-screen notification for them (the Worker checks they're in this friendship). The app also tells them when it opens.
    notifyThread(`fr:${id}`, getLang() === 'es' ? { title: 'Nueva solicitud de amistad', body: `${myName()} quiere ser tu amigo en Pockets. Toca para aceptar.`, url: '#friends', tag: `fr:${id}` } : { title: 'New friend request', body: `${myName()} wants to be your friend on Pockets. Tap to accept.`, url: '#friends', tag: `fr:${id}` });
    await loadFriends();
    return null;
  } catch (err) { return fail(err); }
}
/** Tells the person who sent the request that it was accepted. */
const acceptedPush = (id: string) => notifyThread(`fr:${id}`, getLang() === 'es' ? { title: `${myName()} aceptó tu solicitud`, body: 'Ya son amigos: compartan viajes, deudas y mensajes.', url: '#friends', tag: `fr:${id}` } : { title: `${myName()} accepted your request`, body: 'You are friends now: share trips, debts and messages.', url: '#friends', tag: `fr:${id}` });
export async function acceptFriend(id: string) { try { await updateDoc(doc(db, 'friendships', id), { status: 'accepted' }); acceptedPush(id); await loadFriends(); return null; } catch (e) { return fail(e); } }
export async function removeFriend(id: string) { try { await deleteDoc(doc(db, 'friendships', id)); await loadFriends(); return null; } catch (e) { return fail(e); } }

/* ---------------- Block and report ---------------- */
// Block: ends the friendship and writes blocks/{me}_{them}, so the rules refuse their new requests; this phone hides
// their messages and notifications. Report: writes reports/{id}, which only the app's owner can read (Firebase console).
const blocked = () => getData().settings.blocked ?? [];
export const isBlocked = (uid: string) => blocked().includes(uid);
export async function blockUser(uid: string): Promise<string | null> {
  const u = me(); if (!u) return 'Sign in first.';
  try {
    await setDoc(doc(db, 'blocks', `${u.uid}_${uid}`), { by: u.uid, who: uid, at: Date.now() });
    await deleteDoc(doc(db, 'friendships', pairId(u.uid, uid))).catch(() => {});
    setData(x => ({ settings: { ...x.settings, blocked: [...new Set([...(x.settings.blocked ?? []), uid])] } }));
    sendBlockList(blocked());
    await loadFriends(); await loadDms().catch(() => {});
    return null;
  } catch (e) { return fail(e); }
}
export async function unblockUser(uid: string): Promise<string | null> {
  const u = me(); if (!u) return 'Sign in first.';
  try {
    await deleteDoc(doc(db, 'blocks', `${u.uid}_${uid}`));
    setData(x => ({ settings: { ...x.settings, blocked: (x.settings.blocked ?? []).filter(b => b !== uid) } }));
    sendBlockList(blocked());
    return null;
  } catch (e) { return fail(e); }
}
/** Sends a report about someone (and the message, photo or trip it's about) to the app's owner. */
export async function reportUser(about: string, where: string, reason: string): Promise<string | null> {
  const u = me(); if (!u) return 'Sign in first.';
  try {
    await addDoc(collection(db, 'reports'), { by: u.uid, about: about.slice(0, 40), path: where.slice(0, 200), reason: reason.trim().slice(0, 500), at: Date.now() });
    return null;
  } catch (e) { return fail(e); }
}

/* ---------------- Trips ---------------- */
export async function loadTrips() {
  const u = me(); if (!u) return;
  const snap = await getDocs(query(collection(db, 'trips'), where('members', 'array-contains', u.uid)));
  const trips = snap.docs.map(d => cleanTrip(d.id, d.data())).sort((a, b) => b.updatedAt - a.updatedAt);
  setS({ trips });
  // A trip from before the size limits (name over 60, emoji over 16) would have every later change refused: cut it once.
  snap.docs.forEach(d => { const x = d.data(), t = cleanTrip(d.id, x); if (x.name !== t.name || x.emoji !== t.emoji) updateDoc(d.ref, { name: t.name, emoji: t.emoji }).catch(() => {}); });
}
/** A trip as read from Firestore, checked field by field (other members wrote it). */
export function cleanTrip(id: string, raw: unknown): Trip {
  const x = (raw ?? {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((y): y is string => typeof y === 'string').slice(0, 30);
  const names = Object.fromEntries(Object.entries((x.names ?? {}) as Record<string, unknown>).slice(0, 60).map(([k, v]) => [k, txt(v) || 'Friend']));
  const guests = (Array.isArray(x.guests) ? x.guests : []).slice(0, 30).map(g => ({ id: txt((g as Member)?.id, 40), name: txt((g as Member)?.name) || 'Guest' })).filter(g => g.id);
  return { id, name: txt(x.name) || 'Trip', emoji: txt(x.emoji, 16), owner: txt(x.owner, 40), members: list(x.members), guests, names, createdAt: numOr0(x.createdAt), updatedAt: numOr0(x.updatedAt), ...(typeof x.chatAt === 'number' ? { chatAt: x.chatAt } : {}) };
}
/** A trip expense as read from Firestore: the text fields as text, so a bad one can't break the screen. */
const cleanItem = (id: string, raw: unknown): TripItem => { const x = raw as TripItem; return { ...x, id, desc: txt(x.desc, 120), amount: numOr0(x.amount), date: txt(x.date, 10), paidBy: txt(x.paidBy, 40), createdBy: txt(x.createdBy, 40), ...(x.to !== undefined ? { to: txt(x.to, 40) } : {}), ...(x.cat !== undefined ? { cat: txt(x.cat) } : {}) }; };
const ITEMS_KEY = 'pockets-trip-items';
/** Expenses of each trip as last read, with the trip's updatedAt at that moment (kept on this phone between opens). */
let itemsAt: Record<string, { at: number; items: TripItem[] }> = (() => { try { return JSON.parse(localStorage.getItem(ITEMS_KEY) || '{}'); } catch { return {}; } })();
/** A trip's expenses. Skipped (0 reads) when the trip hasn't changed since the last read, unless `force`. */
export async function loadItems(tripId: string, force = false) {
  const at = state.trips.find(t => t.id === tripId)?.updatedAt ?? 0, kept = itemsAt[tripId];
  if (!force && at && kept && kept.at === at) { if (state.items[tripId] !== kept.items) setS({ items: { ...state.items, [tripId]: kept.items } }); return; }
  const snap = await getDocs(collection(db, 'trips', tripId, 'items'));
  const items = snap.docs.map(d => cleanItem(d.id, d.data())).sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : b.createdAt - a.createdAt));
  itemsAt = { ...itemsAt, [tripId]: { at, items } };
  try { localStorage.setItem(ITEMS_KEY, JSON.stringify(itemsAt)); } catch { /* full: read again next time */ }
  setS({ items: { ...state.items, [tripId]: items } });
}
/** Friends, trips and every trip's items. */
export async function refreshSocial() {
  if (!me()) return;
  setS({ loading: true, error: null });
  try {
    await ensureProfile().catch(() => {});
    await Promise.all([loadFriends(), loadTrips()]);
    await loadDms().catch(() => {});
    await Promise.all(state.trips.map(t => Promise.all([loadItems(t.id), loadLatest(t.id).catch(() => {})])));
    setS({ loading: false, loadedAt: Date.now() });
    syncDebts().catch(() => {});
    loadPhotos([...state.friends.map(f => f.uid), ...state.trips.flatMap(t => t.members), ...state.dms.map(t => t.other)]).catch(() => {});
  } catch (e) { fail(e); }
}

/** A new trip starts with at most this many friends (the rules check each one); more can be added afterwards. */
export const TRIP_START_FRIENDS = 8;
/** Friends added to a trip at once (the rules check each one). */
export const TRIP_ADD_AT_ONCE = 5;
export async function createTrip(name: string, emoji: string, friendUids: string[], guestNames: string[]): Promise<string | null> {
  const u = me(); if (!u) return null;
  if (friendUids.length > TRIP_START_FRIENDS) { fail(new Error(`Start the trip with up to ${TRIP_START_FRIENDS} friends, then add the rest.`)); return null; }
  const names: Record<string, string> = { [u.uid]: myName() };
  friendUids.forEach(id => { names[id] = state.friends.find(f => f.uid === id)?.name ?? 'Friend'; });
  const guests = guestNames.map(n => n.trim().slice(0, 60)).filter(Boolean).slice(0, 30).map((n, i) => ({ id: `g:${Date.now().toString(36)}${i}`, name: n }));
  try {
    const ref = await addDoc(collection(db, 'trips'), { name: name.trim().slice(0, 60) || 'Trip', emoji: emoji.slice(0, 16), owner: u.uid, members: [u.uid, ...friendUids], guests, names, createdAt: Date.now(), updatedAt: Date.now() });
    await loadTrips(); setS({ items: { ...state.items, [ref.id]: [] } });
    return ref.id;
  } catch (e) { fail(e); return null; }
}
export async function updateTrip(id: string, patch: Partial<Pick<Trip, 'name' | 'emoji' | 'guests' | 'names'>>) {
  const p = { ...patch, ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 60) || 'Trip' } : {}), ...(patch.emoji !== undefined ? { emoji: patch.emoji.slice(0, 16) } : {}) };
  try { await updateDoc(doc(db, 'trips', id), { ...p, updatedAt: Date.now() }); await loadTrips(); return null; } catch (e) { return fail(e); }
}
/** Leave a trip you don't own: only your own id comes out of the members (the rules allow nothing else). */
export async function leaveTrip(t: Trip) {
  const u = me(); if (!u) return 'Sign in first.';
  try {
    const now = await getDoc(doc(db, 'trips', t.id));
    const live = cleanTrip(t.id, now.data()), members = live.members.filter(m => m !== u.uid);
    // name and emoji as cleanTrip cut them: an older trip with a longer name would otherwise be refused.
    await updateDoc(doc(db, 'trips', t.id), { members, name: live.name, emoji: live.emoji, updatedAt: Date.now() });
    await loadTrips(); return null;
  } catch (e) { return fail(e); }
}
/**
 * Adds friends and guests to a trip that already exists, and links guests to the friend's account when they join.
 * splitPast: the trip's whole-group equal expenses are split with the new people too.
 */
export async function addPeople(t: Trip, add: { friends: string[]; guests: string[]; links: Record<string, string>; splitPast: boolean }): Promise<string | null> {
  const fname = (id: string) => state.friends.find(f => f.uid === id)?.name ?? 'Friend';
  const linkTo = Object.entries(add.links).filter(([g, f]) => f && t.guests.some(x => x.id === g) && !t.members.includes(f));
  const friends = add.friends.filter(f => !t.members.includes(f) && !linkTo.some(([, x]) => x === f));
  const newGuests = add.guests.map(n => n.trim()).filter(Boolean).map((n, i) => ({ id: `g:${Date.now().toString(36)}${i}`, name: n }));
  const names = { ...t.names };
  [...friends, ...linkTo.map(([, f]) => f)].forEach(f => { names[f] = fname(f); });
  const before = tripMembers(t).map(m => m.id);
  if (friends.length + linkTo.length > TRIP_ADD_AT_ONCE) return `Add up to ${TRIP_ADD_AT_ONCE} friends at a time.`;
  try {
    // New members go at the end of the list as it is on the server now (the rules refuse anything else).
    const live = cleanTrip(t.id, (await getDoc(doc(db, 'trips', t.id))).data());
    const its = await getDocs(collection(db, 'trips', t.id, 'items'));
    let items = its.docs.map(d => ({ ...(d.data() as TripItem), id: d.id }));
    // Only what the rules accept for a guest: short names.
    newGuests.forEach(g => { g.name = g.name.slice(0, 60); });
    const orig = new Map(items.map(i => [i.id, JSON.stringify(i)]));
    linkTo.forEach(([g, f]) => { items = items.map(i => relinkPerson(i, g, f)); });
    const people = before.map(id => linkTo.find(([g]) => g === id)?.[1] ?? id);
    const joining = [...friends, ...newGuests.map(g => g.id)];
    if (add.splitPast && joining.length) { const wide = new Set(groupWideItems(items, people).map(i => i.id)); items = items.map(i => (wide.has(i.id) ? withMorePeople(i, joining) : i)); }
    const batch = writeBatch(db);
    batch.update(doc(db, 'trips', t.id), {
      name: live.name, emoji: live.emoji, // trips from before the size limits: cut to what the rules accept
      members: [...live.members, ...[...friends, ...linkTo.map(([, f]) => f)].filter(f => !live.members.includes(f))], names,
      guests: [...t.guests.filter(g => !linkTo.some(([x]) => x === g.id)), ...newGuests], updatedAt: Date.now()
    });
    items.filter(i => orig.get(i.id) !== JSON.stringify(i)).forEach(({ id, ...rest }) => batch.set(doc(db, 'trips', t.id, 'items', id), { ...rest, desc: String(rest.desc ?? '').slice(0, 120) }));
    await batch.commit();
    await loadTrips(); await loadItems(t.id, true);
    return null;
  } catch (e) { return fail(e); }
}
export async function deleteTrip(id: string) {
  try {
    const its = await getDocs(collection(db, 'trips', id, 'items'));
    await Promise.all(its.docs.map(d => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'trips', id)); await loadTrips(); return null;
  } catch (e) { return fail(e); }
}
export async function saveItem(tripId: string, item: Omit<TripItem, 'id'> & { id?: string }) {
  try {
    const { id, ...rest } = item;
    const body = JSON.parse(JSON.stringify({ ...rest, desc: String(rest.desc ?? '').slice(0, 120) })); // Firestore rejects undefined fields
    if (id) await setDoc(doc(db, 'trips', tripId, 'items', id), body);
    else await addDoc(collection(db, 'trips', tripId, 'items'), body);
    await updateDoc(doc(db, 'trips', tripId), { updatedAt: Date.now() });
    await loadTrips(); await loadItems(tripId, true);
    if (!id) {
      const t = state.trips.find(x => x.id === tripId), who = (x?: string) => (t ? tripMembers(t).find(m => m.id === x)?.name : undefined) ?? 'someone';
      const amt = fmtPlain(item.amount);
      notifyThread(tripId, { title: `${t?.emoji ?? ''} ${t?.name ?? 'Trip'}`.trim(), body: item.kind === 'payment' ? `${myName()} paid ${who(item.to)} ${amt}` : `${myName()} added ${item.desc} · ${amt}`, url: `#trip:${tripId}`, tag: `item:${tripId}` });
    }
    return null;
  } catch (e) { return fail(e); }
}
export async function deleteItem(tripId: string, id: string) {
  try {
    await deleteDoc(doc(db, 'trips', tripId, 'items', id));
    // Stamp the trip so everyone's phone knows to read its expenses again.
    await updateDoc(doc(db, 'trips', tripId), { updatedAt: Date.now() });
    await loadTrips(); await loadItems(tripId, true); return null;
  } catch (e) { return fail(e); }
}

/** Everyone in a trip: members with accounts, then guests. */
export const tripMembers = (t: Trip): Member[] => [...t.members.map(id => ({ id, name: t.names[id] ?? 'Friend' })), ...t.guests];
let testUid = '';
export const myUid = () => testUid || me()?.uid || '';
// Development builds only: lets screenshots fill in a sample trip without Firebase. Not in the live app.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __social: unknown }).__social = { set: (p: Partial<SocialState>, uid?: string) => { if (uid) testUid = uid; setS(p); } };

/* ---------------- Chats: trips and direct messages ---------------- */
// A chat is named by a key: a trip's id, or "dm:" + the pair id of two friends (the same id as their friendship).
//   trips/{tripId}/messages, trips/{tripId}/media     dms/{pairId} (users, names, last), dms/{pairId}/messages, /media
export const dmKey = (friendUid: string) => `dm:${pairId(myUid(), friendUid)}`;
const threadPath = (key: string): [string, string] => (key.startsWith('dm:') ? ['dms', key.slice(3)] : ['trips', key]);
//   trips/{tripId}/messages/{id}  { uid, name, text, createdAt }
const MAX_LOAD = 150;
/** When the newest message in a trip was sent (for the "new messages" dot). */
export async function loadLatest(tripId: string) {
  const snap = await getDocs(query(collection(db, ...threadPath(tripId), 'messages'), orderBy('createdAt', 'desc'), limit(1)));
  const at = snap.docs[0]?.data().createdAt as number | undefined;
  setS({ latest: { ...state.latest, [tripId]: at ?? 0 } });
}
/** Loads the last messages, or only the ones newer than what's already here. Cheap to call every few seconds. */
export async function loadMessages(tripId: string) {
  const have = state.messages[tripId] ?? [];
  const after = have.length ? have[have.length - 1].createdAt : 0;
  const q = after
    ? query(collection(db, ...threadPath(tripId), 'messages'), where('createdAt', '>', after), orderBy('createdAt'))
    : query(collection(db, ...threadPath(tripId), 'messages'), orderBy('createdAt', 'desc'), limit(MAX_LOAD));
  const snap = await getDocs(q);
  if (!snap.size && after) return;
  const got = cleanMsgs(snap.docs).filter(m => !blocked().includes(m.uid));
  const all = [...have, ...got].filter((m, i, arr) => arr.findIndex(x => x.id === m.id) === i).sort((a, b) => a.createdAt - b.createdAt);
  setS({ messages: { ...state.messages, [tripId]: all }, latest: { ...state.latest, [tripId]: all.length ? all[all.length - 1].createdAt : 0 } });
}
export interface Attachment { img?: { thumb: string; w: number; h: number; gif?: boolean }; full?: string; gif?: Message['gif'] }
/** Sends a message, optionally with a photo (the full photo is saved first, then the message points to it) or a GIF. */
export async function sendMessage(tripId: string, text: string, att?: Attachment): Promise<string | null> {
  const u = me(); const t = text.trim();
  if (!u || (!t && !att)) return null;
  try {
    const msg: Omit<Message, 'id'> = { uid: u.uid, name: myName(), text: t.slice(0, 2000), createdAt: Date.now() };
    if (tripId.startsWith('dm:')) {
      const other = tripId.slice(3).split('_').find(x => x !== u.uid) ?? '';
      const f = state.friends.find(x => x.uid === other);
      const preview = att?.gif || att?.img?.gif ? 'GIF' : att?.img ? (msg.text ? `📷 ${msg.text}` : '📷 Photo') : msg.text;
      await setDoc(doc(db, 'dms', tripId.slice(3)), { users: [u.uid, other].sort(), names: { [u.uid]: myName(), [other]: f?.name ?? 'Friend' }, updatedAt: msg.createdAt, last: { uid: u.uid, name: msg.name, text: preview.slice(0, 120), at: msg.createdAt } }, { merge: true });
    }
    if (att?.img) {
      msg.img = { ...att.img };
      if (att.full) { const m = await addDoc(collection(db, ...threadPath(tripId), 'media'), { uid: u.uid, data: att.full, createdAt: Date.now() }); msg.img.media = m.id; media.set(m.id, att.full); }
      if (!msg.img.gif) delete msg.img.gif;
    }
    if (att?.gif) msg.gif = att.gif;
    await addDoc(collection(db, ...threadPath(tripId), 'messages'), msg);
    if (!tripId.startsWith('dm:')) await updateDoc(doc(db, 'trips', tripId), { chatAt: msg.createdAt }).catch(() => {});
    await loadMessages(tripId); markRead(tripId);
    const shown = msg.gif || msg.img?.gif ? (msg.text ? `GIF · ${msg.text}` : 'GIF') : msg.img ? (msg.text ? `📷 ${msg.text}` : '📷 Photo') : msg.text;
    if (tripId.startsWith('dm:')) notifyThread(tripId, { title: msg.name, body: shown, url: `#dm:${u.uid}`, tag: tripId });
    else { const t = state.trips.find(x => x.id === tripId); notifyThread(tripId, { title: `${t?.emoji ?? ''} ${t?.name ?? 'Trip'}`.trim(), body: `${msg.name}: ${shown}`, url: `#tripchat:${tripId}`, tag: `chat:${tripId}` }); }
    return null;
  } catch (e) { return fail(e); }
}
/** Full-size photos already downloaded during this visit. */
const media = new Map<string, string>();
export async function loadMedia(tripId: string, id: string): Promise<string | null> {
  if (media.has(id)) return media.get(id)!;
  const snap = await getDoc(doc(db, ...threadPath(tripId), 'media', id));
  const data = snap.exists() ? safeImg(snap.data().data) : null;
  if (data) media.set(id, data);
  return data;
}
export async function deleteMessage(tripId: string, id: string) {
  try {
    const m = (state.messages[tripId] ?? []).find(x => x.id === id);
    await deleteDoc(doc(db, ...threadPath(tripId), 'messages', id));
    if (m?.img?.media) await deleteDoc(doc(db, ...threadPath(tripId), 'media', m.img.media)).catch(() => {});
    setS({ messages: { ...state.messages, [tripId]: (state.messages[tripId] ?? []).filter(x => x.id !== id) } });
    return null;
  } catch (e) { return fail(e); }
}
/** Read markers live on this phone only. */
const readKey = (tripId: string) => `pockets-read-${tripId}`;
export function markRead(tripId: string) { try { localStorage.setItem(readKey(tripId), String(Date.now())); } catch { /* not saved */ } emit(); }
export function hasUnread(tripId: string) {
  const at = state.latest[tripId] ?? 0;
  let read = 0; try { read = Number(localStorage.getItem(readKey(tripId)) || 0); } catch { /* none */ }
  const mine = (state.messages[tripId] ?? []).filter(m => m.createdAt === at).every(m => m.uid === myUid());
  return at > read && !(mine && (state.messages[tripId] ?? []).length > 0);
}

/* ---------------- Direct messages ---------------- */
export interface Dm { key: string; other: string; name: string; updatedAt: number; last?: { uid: string; name: string; text: string; at: number } }
/** Your conversations with friends (one read for all of them). */
export async function loadDms() {
  const u = me(); if (!u) return;
  const snap = await getDocs(query(collection(db, 'dms'), where('users', 'array-contains', u.uid)));
  const dms: Dm[] = snap.docs.map(d => {
    const x = d.data() as { users: string[]; names?: Record<string, unknown>; updatedAt: unknown; last?: Record<string, unknown> };
    const other = (Array.isArray(x.users) ? x.users : []).find(v => v !== u.uid) ?? '';
    const last = x.last && typeof x.last.uid === 'string' ? { uid: x.last.uid, name: txt(x.last.name), text: txt(x.last.text, 120), at: numOr0(x.last.at) } : undefined;
    return { key: `dm:${d.id}`, other, name: state.friends.find(f => f.uid === other)?.name ?? (txt(x.names?.[other]) || 'Friend'), updatedAt: numOr0(x.updatedAt), last };
  }).filter(t => !blocked().includes(t.other)).sort((a, b) => b.updatedAt - a.updatedAt);
  setS({ dms, latest: { ...state.latest, ...Object.fromEntries(dms.map(t => [t.key, t.last && t.last.uid !== u.uid ? t.last.at : 0])) } });
}

/* ---------------- Activity for notifications ---------------- */
export interface DmActivity { dm: Dm; messages: Message[] }
export interface TripActivity { trip: Trip; items: TripItem[]; messages: Message[]; /** Someone added you to this trip since the last check. */ joined?: boolean }
const seenKey = (tripId: string) => `pockets-seen-${tripId}`;
/**
 * What other people added to your trips since this phone last checked: expenses, payments and messages.
 * A trip seen for the first time starts from now, so old history doesn't flood the notifications.
 * Costs about one read per trip per kind when nothing is new.
 */
/** New messages from friends in direct messages since this phone last checked (one read when nothing is new). */
export async function checkDmActivity(): Promise<DmActivity[]> {
  const u = me(); if (!u) return [];
  await loadDms();
  const out: DmActivity[] = [];
  await Promise.all(state.dms.map(async dm => {
    let since = 0; try { since = Number(localStorage.getItem(seenKey(dm.key)) || 0); } catch { /* none */ }
    if (!since) { try { localStorage.setItem(seenKey(dm.key), String(dm.last?.at ?? Date.now())); } catch { /* not saved */ } if (!dm.last || dm.last.uid === u.uid || dm.last.at < Date.now() - 864e5) return; since = dm.last.at - 1; }
    if (!dm.last || dm.last.at <= since) return;
    const ms = await getDocs(query(collection(db, 'dms', dm.key.slice(3), 'messages'), where('createdAt', '>', since), orderBy('createdAt')));
    const messages = cleanMsgs(ms.docs).filter(m => m.uid !== u.uid);
    const newest = Math.max(since, ...ms.docs.map(d => numOr0(d.data().createdAt)));
    try { localStorage.setItem(seenKey(dm.key), String(newest)); } catch { /* not saved */ }
    if (messages.length) out.push({ dm, messages });
  }));
  return out;
}

/** What to read in a trip since `since`: expenses when updatedAt moved, chat when chatAt did. A trip from before
 *  chatAt existed has its chat read only when the trip itself changed. Nothing new = no reads at all. */
export function tripNeeds(trip: Pick<Trip, 'updatedAt' | 'chatAt'>, since: number) {
  const itemsNew = (trip.updatedAt ?? Infinity) > since;
  return { itemsNew, chatNew: (trip.chatAt ?? (itemsNew ? Infinity : 0)) > since };
}

export async function checkTripActivity(): Promise<TripActivity[]> {
  const u = me(); if (!u) return [];
  await loadTrips();
  const out: TripActivity[] = [];
  // The very first check on this phone only takes note of the trips you're in; after that, a new trip means you were added.
  let first = false; try { first = !localStorage.getItem('pockets-seen-init'); localStorage.setItem('pockets-seen-init', '1'); } catch { /* none */ }
  await Promise.all(state.trips.map(async trip => {
    let since = 0; try { since = Number(localStorage.getItem(seenKey(trip.id)) || 0); } catch { /* none */ }
    const now = Date.now();
    if (!since) {
      try { localStorage.setItem(seenKey(trip.id), String(now)); } catch { /* not saved */ }
      if (!first && trip.owner !== u.uid) out.push({ trip, items: [], messages: [], joined: true });
      return;
    }
    // Look inside only what changed since the last check: expenses when updatedAt moved, chat when chatAt did.
    // (Trips from before chatAt existed: their chat is checked when the trip itself changed.)
    const { itemsNew, chatNew } = tripNeeds(trip, since);
    if (!itemsNew && !chatNew) return;
    const none = { docs: [] as { data: () => Record<string, unknown>; id: string }[] };
    const [it, ms] = await Promise.all([
      itemsNew ? getDocs(query(collection(db, 'trips', trip.id, 'items'), where('createdAt', '>', since))) : none,
      chatNew ? getDocs(query(collection(db, 'trips', trip.id, 'messages'), where('createdAt', '>', since), orderBy('createdAt'))) : none
    ]);
    const items = it.docs.map(d => cleanItem(d.id, d.data())).filter(x => x.createdBy !== u.uid);
    const messages = cleanMsgs(ms.docs).filter(m => m.uid !== u.uid && !blocked().includes(m.uid));
    const newest = Math.max(since, ...it.docs.map(d => numOr0(d.data().createdAt)), ...ms.docs.map(d => numOr0(d.data().createdAt)));
    try { localStorage.setItem(seenKey(trip.id), String(newest)); } catch { /* not saved */ }
    if (messages.length) setS({ latest: { ...state.latest, [trip.id]: Math.max(state.latest[trip.id] ?? 0, messages[messages.length - 1].createdAt) } });
    if (items.length || messages.length) out.push({ trip, items, messages });
  }));
  return out;
}

/* ---------------- Shared debts (lib/debtShare.ts decides; this reads and writes Firestore) ---------------- */
let debtSyncing = false;
/**
 * Sends new debts with friends as requests, sends your changes, takes your friends' changes, and lists the
 * requests waiting for you. Runs when the app opens, after you change a shared debt, and on Friends & trips.
 */
const DEBT_SYNC_KEY = 'pockets-debt-sync';
/**
 * `maxAge`: skip if the last full sync is newer than this (app opened again, came back to the app). Without it
 * (you changed a shared debt, opened Friends & trips), it always runs.
 */
/**
 * Lock-screen news about a shared debt, for the other person: a new one, a payment, or that they accepted it.
 * Thread `debt:<id>`: the Worker reads debts/<id> as the sender and only pushes to its two people.
 */
function debtPush(o: { id: string; owedBy: string; owedTo: string }, kind: 'new' | 'paid' | 'accepted', amt: number) {
  const u = me(); if (!u) return;
  const n = myName(), a = fmtPlain(amt), iOwe = o.owedBy === u.uid, es = getLang() === 'es';
  const body = kind === 'new'
    ? (es ? (iOwe ? `${n} dice que te debe ${a}. Toca para aceptar.` : `${n} dice que le debes ${a}. Toca para aceptar.`) : (iOwe ? `${n} says they owe you ${a}. Tap to accept.` : `${n} says you owe them ${a}. Tap to accept.`))
    : kind === 'paid'
      ? (es ? (iOwe ? `${n} te pagó ${a}.` : `${n} anotó que le pagaste ${a}.`) : (iOwe ? `${n} paid you ${a}.` : `${n} marked ${a} as paid to them.`))
      : (es ? `${n} aceptó la deuda de ${a}.` : `${n} accepted the debt of ${a}.`);
  const title = kind === 'new' ? (es ? 'Nueva deuda' : 'New debt') : kind === 'paid' ? (es ? 'Pago de una deuda' : 'Debt payment') : (es ? 'Deuda aceptada' : 'Debt accepted');
  notifyThread(`debt:${o.id}`, { title, body, url: '#friends', tag: `debt:${o.id}`, kind });
}

export async function syncDebts(opts: { maxAge?: number } = {}): Promise<void> {
  const u = me();
  if (!u || debtSyncing) return;
  // Not before your own data has come down from the cloud: an empty phone would otherwise unshare every debt.
  const sync = getSync();
  if (!sync.syncedAt || sync.status === 'conflict' || sync.status === 'syncing') return;
  let last = 0; try { last = Number(localStorage.getItem(DEBT_SYNC_KEY) || 0); } catch { /* none */ }
  if (opts.maxAge && Date.now() - last < opts.maxAge) return;
  debtSyncing = true;
  try {
    if (!state.loadedAt && !state.friends.length) await loadFriends().catch(() => {});
    const snap = await getDocs(query(collection(db, 'debts'), where('users', 'array-contains', u.uid)));
    const docs = snap.docs.map(x => ({ ...(x.data() as Partial<DebtDoc>), id: x.id }));
    const friends = state.friends.filter(f => f.status === 'accepted').map(f => ({ uid: f.uid, name: f.name }));
    const now = Date.now();
    const plan = planDebtSync(debtsOf(getData()), docs, u.uid, myName(), friends, now);
    const failed = new Set<string>();
    const run = async (id: string, job: () => Promise<unknown>) => { try { await job(); } catch (e) { failed.add(id); fail(e); } };
    for (const o of plan.creates) { const { id, ...body } = o; await run(id, () => setDoc(doc(db, 'debts', id), body)); if (!failed.has(id)) debtPush(o, 'new', o.amt); }
    for (const up of plan.updates) {
      await run(up.id, () => updateDoc(doc(db, 'debts', up.id), { ...up.fields, updatedAt: now }));
      // A payment this phone added (not one that came from the friend) tells the friend.
      const before = docs.find(x => x.id === up.id), had = new Set((before?.pays ?? []).map(p => p.id));
      const paid = up.fields.pays.filter(p => !had.has(p.id)).reduce((s, p) => s + p.amt, 0);
      if (!failed.has(up.id) && paid > 0 && before?.status === 'accepted') debtPush({ id: up.id, owedBy: up.fields.owedBy, owedTo: up.fields.owedTo }, 'paid', paid);
    }
    // Only mark as shared what Firestore really saved, so a failed send is tried again next time.
    const local = plan.local.filter(x => !failed.has(x.id));
    // Replaced as they are: a friend's change never moves your account balances (see lib/debtShare.ts).
    if (local.length) setData(x => { const by = new Map(local.map(y => [y.id, y])); return { debts: debtsOf(x).map(y => by.get(y.id) ?? y) }; });
    setS({ debtRequests: plan.requests });
    try { localStorage.setItem(DEBT_SYNC_KEY, String(Date.now())); } catch { /* not saved */ }
  } catch (e) { fail(e); } finally { debtSyncing = false; }
}

/** Accept a debt a friend sent you: it appears in your Debts, from your side, without moving your accounts. */
export async function acceptDebt(o: DebtDoc): Promise<string | null> {
  const u = me(); if (!u) return 'Sign in first';
  const now = Date.now();
  try {
    await updateDoc(doc(db, 'debts', o.id), { status: 'accepted', updatedAt: now });
    debtPush(o, 'accepted', o.amt);
    setData(x => saveDebt(x, debtFromDoc({ ...o, status: 'accepted', updatedAt: now }, u.uid, now)));
    setS({ debtRequests: state.debtRequests.filter(r => r.id !== o.id) });
    return null;
  } catch (e) { return fail(e); }
}

/** You deleted a shared debt: remove the shared copy (your friend keeps theirs, marked as no longer shared). */
export async function unshareDebt(id: string) {
  if (!me()) return;
  try { await deleteDoc(doc(db, 'debts', id)); } catch { /* already gone, or offline: nothing else to undo */ }
}

/** Decline a debt a friend sent you: they see that you declined, and it never reaches your Debts. */
export async function declineDebt(o: DebtDoc): Promise<string | null> {
  try {
    await updateDoc(doc(db, 'debts', o.id), { status: 'declined', updatedAt: Date.now() });
    setS({ debtRequests: state.debtRequests.filter(r => r.id !== o.id) });
    flash('Request declined');
    return null;
  } catch (e) { return fail(e); }
}
