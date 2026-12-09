// Autofill: typing an expense's name fills its pocket, category, account and tags from the expenses you already logged
// with that name, once the same name was saved the same way twice. Nothing is saved per name: your history is the memory. Only what you pin or ask to forget is kept
// (settings.autofill), so the list never fills up with every word you type.
import type { Data, Expense } from './types';
import { storeKey } from './quickadd';

/** What a past expense fills in. */
export interface Fill { p: string; a: string; cat: string; sub: string; tags: string[] }
export interface Option extends Fill { count: number }
export interface Learned { key: string; name: string; count: number; lastAmt: number; options: Option[]; pinned: boolean }

export const nameKey = (s: string) => storeKey(s);
// Two expenses count as the same when name, category, subcategory and tags match; pocket and account come from the latest.
const combo = (f: Fill) => `${f.cat}|${f.sub}|${[...f.tags].sort().join(',')}`;

/** Every name you've used, most used first, with what it was filed under (most used first). Forgotten names are left out. */
export function learnedNames(d: Data): Learned[] {
  const st = d.settings.autofill, forgot = new Set(st?.forgot ?? []);
  const by = new Map<string, Expense[]>();
  // Newest first, so each name's display and each option's tags come from the latest use.
  for (const e of [...d.expenses].sort((x, y) => (y.date > x.date ? 1 : y.date < x.date ? -1 : y.ts - x.ts))) {
    if (e.split || !e.note?.trim() || !e.cat) continue;
    const k = nameKey(e.note);
    if (!k || forgot.has(k)) continue;
    (by.get(k) ?? by.set(k, []).get(k)!).push(e);
  }
  return [...by].flatMap(([key, es]) => {
    const opts = new Map<string, Option>();
    for (const e of es) {
      const f: Fill = { p: e.p, a: e.a, cat: e.cat, sub: e.sub || '', tags: e.tags ?? [] };
      const o = opts.get(combo(f));
      if (o) o.count++; else opts.set(combo(f), { ...f, count: 1 });
    }
    const pin = st?.pinned?.[key];
    // Only what you saved the same way (category, subcategory, tags) at least twice is learned.
    const options = [...opts.values()].filter(o => o.count >= 2).sort((x, y) => y.count - x.count);
    if (!pin && !options.length) return [];
    const count = pin ? es.length : options.reduce((n, o) => n + o.count, 0);
    // Shown in the spelling you use most ("Uber", not the one-off "uber"); a tie goes to the latest.
    const spell = new Map<string, number>(); es.forEach(e => spell.set(e.note.trim(), (spell.get(e.note.trim()) ?? 0) + 1));
    const name = [...spell].reduce((b, x) => (x[1] > b[1] ? x : b))[0];
    return [{ key, name: st?.pinned?.[key]?.name ?? name, count, lastAmt: es[0].amt + (es[0].cb ?? 0), options: pin ? [{ ...pin, count }] : options, pinned: !!pin }];
  }).concat(Object.entries(st?.pinned ?? {}).filter(([k]) => !by.has(k) && !forgot.has(k)).map(([key, pin]) => (
    // Made by hand in the autofill page, with no expense yet.
    { key, name: pin.name ?? key, count: 0, lastAmt: 0, options: [{ ...pin, count: 0 }], pinned: true }
  ))).sort((x, y) => y.count - x.count);
}

/** Make or change an autofill by hand: the name always fills this. */
export const saveOwn = (d: Data, name: string, f: Fill, oldKey?: string) => withAutofill(d, a => {
  const key = nameKey(name), pinned = { ...(a.pinned ?? {}) };
  if (oldKey && oldKey !== key) delete pinned[oldKey];
  pinned[key] = { p: f.p, a: f.a, cat: f.cat, sub: f.sub, tags: f.tags, name: name.trim() };
  return { ...a, pinned, forgot: (a.forgot ?? []).filter(k => k !== key) };
});

/** Names that start with what's typed (any word of it), for the list under the name field. */
export function suggest(d: Data, typed: string, max = 3): Learned[] {
  const k = nameKey(typed);
  if (k.length < 2) return [];
  return learnedNames(d).filter(l => l.key.startsWith(k) || l.key.split(' ').some(w => w.startsWith(k))).sort((x, y) => Number(y.key === k) - Number(x.key === k) || Number(y.key.startsWith(k)) - Number(x.key.startsWith(k)) || y.count - x.count).slice(0, max);
}

/** For a full name: fill it on its own when it was always filed the same way (twice or more, or pinned); else offer the choices. */
export function matchName(d: Data, name: string): { sure?: Learned; choices?: Learned } {
  const k = nameKey(name), l = k ? learnedNames(d).find(x => x.key === k) : undefined;
  if (!l) return {};
  return l.pinned || (l.options.length === 1 && l.count >= 2) ? { sure: l } : { choices: l };
}

/** A fill checked against today's data: a pocket, account, category or tag that no longer exists is left as it is. */
export function usable(d: Data, f: Fill, now: Fill): Fill {
  const cat = d.cats.find(c => c.name === f.cat);
  return {
    p: f.p === '' || d.pockets.some(x => x.id === f.p && !x.off) ? f.p : now.p,
    a: d.accounts.some(x => x.id === f.a) ? f.a : now.a,
    cat: cat ? f.cat : now.cat,
    sub: cat ? f.sub : now.sub,
    tags: f.tags.filter(t => d.tags.includes(t))
  };
}

const withAutofill = (d: Data, fn: (a: NonNullable<Data['settings']['autofill']>) => NonNullable<Data['settings']['autofill']>) =>
  ({ settings: { ...d.settings, autofill: fn(d.settings.autofill ?? {}) } });
/** Pin a name to its current fill (it always fills this, even if you file it differently later), or unpin it. */
export const setPinned = (d: Data, l: Learned, on: boolean) => withAutofill(d, a => {
  const pinned = { ...(a.pinned ?? {}) };
  if (on) { const { count: _c, ...f } = l.options[0]; pinned[l.key] = f; } else delete pinned[l.key];
  return { ...a, pinned };
});
/** Forget a name (it never suggests anything), or remember it again. */
export const setForgot = (d: Data, key: string, on: boolean) => withAutofill(d, a => {
  const forgot = (a.forgot ?? []).filter(k => k !== key);
  const pinned = { ...(a.pinned ?? {}) }; if (on) delete pinned[key];
  return { ...a, pinned, forgot: on ? [...forgot, key] : forgot };
});
