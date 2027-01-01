// Log out: back up the last changes, stop this device's notifications, sign out and clear this device, so the next
// person (or your other account) starts clean. Your data stays safe in your account and comes back when you sign in.
// Delete account: the same clearing, after removing the account and everything of yours in the cloud for good.
import { del, delMany } from 'idb-keyval';
import { collection, deleteDoc, deleteField, doc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore/lite';
import { db, deleteAccount, flushNow, logOut } from './cloud';
import { disablePush, forgetPush } from './push';
import { cleanTrip, pushLegacy } from './social';
import { relinkPerson, type TripItem } from './settle';
import { getData } from './store';
import { quickAddOff } from './quickaddSync';

/** Clears everything Pockets keeps on this device and starts the app again. */
async function clearDevice(search = '') {
  await delMany(['pockets-data-v1', 'pockets-sync-v1', 'pockets-chats-v1']).catch(() => del('pockets-data-v1').catch(() => {}));
  try {
    // Everything Pockets keeps on this device (read markers, sync state, theme, background…), except "install guide skipped".
    Object.keys(localStorage).filter(k => k.startsWith('pockets-') && k !== 'pockets-install-skipped').forEach(k => localStorage.removeItem(k));
  } catch { /* nothing stored */ }
  try { sessionStorage.clear(); } catch { /* none */ }
  location.replace(location.pathname + search);
}

/** 'unsynced' when some changes couldn't be backed up (nothing is done unless `anyway`). */
export async function logOutAndClear(anyway = false): Promise<'unsynced' | 'done'> {
  const safe = await flushNow().catch(() => false);
  if (!safe && !anyway) return 'unsynced';
  // Runs even if notifications were turned off in the phone's Settings meanwhile, so nothing is left on the server.
  await disablePush(pushLegacy).catch(() => {});
  await logOut().catch(() => {});
  await clearDevice();
  return 'done';
}

/** Every document of a chat (messages or photos) that you wrote. */
const mine = (path: string[], uid: string) => getDocs(query(collection(db, path[0], ...path.slice(1)), where('uid', '==', uid)));
const deleteAll = async (docs: { ref: Parameters<typeof deleteDoc>[0] }[]) => { for (let i = 0; i < docs.length; i += 400) { const b = writeBatch(db); docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); } };

/**
 * Everything of yours in the cloud:
 * - your synced copy, friendships, friend-search email, profile, shared debts;
 * - your messages and photos in every chat (a direct-message conversation stays for your friend, under "Deleted user");
 * - in trips with other people, your expenses stay under "Deleted user" so their balances still add up; a trip you
 *   own goes to another member; a trip with only you is deleted;
 * - the notification server's copies (every device and reminder) and the Apple Pay inbox.
 * Each step goes on if another one fails, so one refused step doesn't leave the rest behind.
 */
async function wipeCloud(uid: string, email: string) {
  const step = (f: () => Promise<unknown>) => f().catch(() => {});
  await step(() => disablePush(pushLegacy)); // stop this phone's notifications while the account still exists
  await step(() => forgetPush()); // and every other phone's
  const qa = getData().settings.quickAdd?.key;
  if (qa) await step(() => quickAddOff(qa));

  // Direct messages: your messages and photos, then the conversation itself.
  const dms = await getDocs(query(collection(db, 'dms'), where('users', 'array-contains', uid))).catch(() => null);
  for (const d of dms?.docs ?? []) {
    await step(async () => deleteAll((await mine(['dms', d.id, 'messages'], uid)).docs));
    await step(async () => deleteAll((await mine(['dms', d.id, 'media'], uid)).docs));
    // The conversation stays for the friend (their own messages): only your name in it changes.
    const last = (d.data() as { last?: { uid?: string } }).last;
    await step(() => updateDoc(d.ref, { [`names.${uid}`]: 'Deleted user', ...(last?.uid === uid ? { last: deleteField() } : {}) }));
  }

  // Trips: your messages and photos go; your expenses stay under a "Deleted user" guest.
  const trips = await getDocs(query(collection(db, 'trips'), where('members', 'array-contains', uid))).catch(() => null);
  for (const d of trips?.docs ?? []) {
    const t = cleanTrip(d.id, d.data()), others = t.members.filter(m => m !== uid);
    await step(async () => deleteAll((await mine(['trips', t.id, 'messages'], uid)).docs));
    await step(async () => deleteAll((await mine(['trips', t.id, 'media'], uid)).docs));
    if (!others.length) {
      await step(async () => deleteAll((await getDocs(collection(db, 'trips', t.id, 'items'))).docs));
      await step(() => deleteDoc(d.ref));
      continue;
    }
    const gone = `g:gone-${Date.now().toString(36)}`;
    await step(async () => {
      const its = await getDocs(collection(db, 'trips', t.id, 'items'));
      const b = writeBatch(db);
      its.docs.forEach(x => {
        const it = { ...(x.data() as TripItem), id: x.id }, moved = { ...relinkPerson(it, uid, gone), createdBy: it.createdBy, desc: String(it.desc ?? '').slice(0, 120) };
        if (JSON.stringify(moved) !== JSON.stringify(it)) { const { id: _id, ...rest } = moved; b.set(x.ref, rest); }
      });
      await b.commit();
    });
    // The rules let only the owner hand the trip over, and only a non-owner leave: hand it over first.
    if (t.owner === uid) await step(() => updateDoc(d.ref, { owner: others[0], name: t.name, emoji: t.emoji, updatedAt: Date.now() }));
    const names = Object.fromEntries(Object.entries(t.names).filter(([k]) => k !== uid));
    await step(() => updateDoc(d.ref, { members: others, names, guests: [...t.guests, { id: gone, name: 'Deleted user' }], updatedAt: Date.now() }));
  }

  // Shared debts and friendships.
  const debts = await getDocs(query(collection(db, 'debts'), where('users', 'array-contains', uid))).catch(() => null);
  await step(() => deleteAll(debts?.docs ?? []));
  const fr = await getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', uid))).catch(() => null);
  await step(() => deleteAll(fr?.docs ?? []));
  if (email) await step(() => deleteDoc(doc(db, 'emails', email.trim().toLowerCase()))); // only there once the email was confirmed
  for (const who of getData().settings.blocked ?? []) await step(() => deleteDoc(doc(db, 'blocks', `${uid}_${who}`)));

  // Your synced copy.
  await step(async () => {
    const chunks = await getDocs(collection(db, 'users', uid, 'chunks'));
    const b = writeBatch(db);
    chunks.docs.forEach(x => b.delete(x.ref));
    b.delete(doc(db, 'users', uid, 'meta', 'state'));
    await b.commit();
  });
  // The profile: deleted; under the older rules (no delete) it's replaced by an empty one.
  await deleteDoc(doc(db, 'profiles', uid)).catch(() => setDoc(doc(db, 'profiles', uid), { name: 'Deleted account', deleted: true, updatedAt: Date.now() }).catch(() => {}));
}

/** Deletes the account and everything of yours in the cloud, then opens the app's welcome. Null password = Google. */
export async function deleteAccountAndClear(password: string | null): Promise<string | null> {
  const err = await deleteAccount(password, wipeCloud);
  if (err) return err;
  await clearDevice('?app'); // ?app: the app's own welcome, not the website
  return null;
}
