// Small pieces about friends that other screens use too (Home, the computer's side panel), apart from the big friends screen.
import { useSyncExternalStore } from 'react';
import { useApp } from '../lib/store';
import { RED, ink, tint } from '../lib/constants';
import { fmt, moneyScale } from '../lib/derive';
import { balances } from '../lib/settle';
import { getSocial, myUid, subscribeSocial, tripMembers, type Trip } from '../lib/social';
import { Fill } from './bits';

export const useSocial = () => useSyncExternalStore(subscribeSocial, getSocial);
const GREEN = 'var(--money-in)';
export const hueOf = (s: string) => [20, 60, 150, 220, 280, 320, 100, 190][[...s].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 8];
/** A person's round picture: their profile photo if they shared one, otherwise their initial on a color. */
export function Avatar({ name, size = 34, uid }: { name: string; size?: number; uid?: string }) {
  const so = useSocial();
  const { data: d } = useApp();
  const photo = uid ? (uid === myUid() ? d.settings.profilePhoto : so.photos[uid]) : null;
  const h = hueOf(name);
  if (photo) return <span role="img" aria-label={name} style={{ display: 'inline-block', width: size, height: size, borderRadius: 999, flex: 'none', backgroundColor: tint(h), position: 'relative', overflow: 'hidden' }}><Fill src={photo} /></span>;
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 999, background: tint(h), color: ink(h), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.42, flex: 'none' }}>{name.trim().charAt(0).toUpperCase() || '?'}</span>;
}

/** Your balance in a trip, in words. */
export function myBalance(t: Trip, items = getSocial().items[t.id] ?? []) {
  const b = balances(tripMembers(t), items, moneyScale())[myUid()] ?? 0;
  return { value: b, text: b > 0.004 ? `You're owed ${fmt(b)}` : b < -0.004 ? `You owe ${fmt(-b)}` : 'You\'re even', color: b > 0.004 ? GREEN : b < -0.004 ? RED : 'var(--color-neutral-700)' };
}
