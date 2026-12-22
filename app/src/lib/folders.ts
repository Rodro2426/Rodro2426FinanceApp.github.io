// Categories are folders (Groceries, Home…) with subcategories inside (Supermarket, Bakery…). An expense has a pocket
// (where the money comes out of) and, apart from that, a folder and maybe a subcategory (what it was): `cat` is the
// folder, `sub` the subcategory or '' for the folder itself.
//
// From 2026-12-18 to 2026-12-19 categories lived inside pockets, with no subcategories. nestCats (run by store.ts
// normalize on every load; it does nothing once settings.catFolders is set) puts each of those categories back in its
// folder: the built-in ones where they came from, your own ones in Other. Every expense keeps its pocket and amount.
import type { Bill, Category, Data, Expense } from './types';
import { CATS, POCKET_CAT } from './constants';

/** An expense saved without picking a category; it isn't in the category list, so it can be sorted later. */
export const UNCAT = 'Uncategorized';
/** Your expenses still waiting for a category (Home shows how many). */
export const uncategorized = (d: Pick<Data, 'expenses'>) => d.expenses.filter(e => e.cat === UNCAT);

/** What an expense with no pocket is listed under in reports. */
export const NO_POCKET = 'No pocket';

/** How a category reads on its own: the subcategory, or the folder when there is none. */
export const catLabel = ([c, s]: [string, string]) => s || c;

// Balance adjustments keep their marker in `sub` (adjust.ts ADJUST_NOTE; not imported: adjust → derive → here).
export const ADJUST = 'Balance adjustment';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const spends = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment';

/** The folder and subcategory a name is, if it's in your list (a folder name gives [folder, '']). */
export function findCat(d: Pick<Data, 'cats'>, name: string): [string, string] | null {
  const n = name.trim();
  if (!n) return null;
  const f = d.cats.find(k => same(k.name, n));
  if (f) return [f.name, ''];
  for (const k of d.cats) { const s = k.subs.find(x => same(x, n)); if (s) return [k.name, s]; }
  return null;
}

/** Puts every category back in a folder. Data that already has folders comes back unchanged (same object). */
export function nestCats(d: Data): Data {
  if (d.settings.catFolders) return d;
  // Folders already in the data (a backup from before the change, or new data) stay as they are.
  const folders: Category[] = d.cats.filter(k => k.subs.length).map(k => ({ name: k.name, subs: [...k.subs] }));
  const folder = (n: string) => {
    const has = folders.find(f => same(f.name, n));
    if (has) return has;
    const f = { name: CATS.find(x => same(x.name, n))?.name ?? n.trim(), subs: [] as string[] };
    folders.push(f);
    return f;
  };
  const isFolder = (n: string) => folders.some(f => same(f.name, n)) || CATS.some(f => same(f.name, n));
  const withSub = (f: Category, s: string): [string, string] => {
    const has = f.subs.find(x => same(x, s));
    if (has) return [f.name, has];
    f.subs.push(s.trim());
    return [f.name, s.trim()];
  };
  /** A category with no folder: a folder name stays a folder; a subcategory goes where it was, else in Other. */
  const place = (n: string): [string, string] => {
    if (!n.trim() || n === UNCAT) return [UNCAT, ''];
    if (isFolder(n)) return [folder(n).name, ''];
    const mine = folders.find(f => f.subs.some(x => same(x, n)));
    if (mine) return withSub(mine, n);
    return withSub(folder(CATS.find(f => f.subs.some(x => same(x, n)))?.name ?? 'Other'), n);
  };
  const pair = (c: string, s: string): [string, string] => (s && s !== 'General' && c !== UNCAT ? withSub(folder(c), s) : place(c));

  d.cats.filter(k => !k.subs.length).forEach(k => place(k.name));
  const fix = <T extends { cat: string; sub: string }>(x: T, [c, s]: [string, string]): T => (x.cat === c && x.sub === s ? x : { ...x, cat: c, sub: s });
  const expenses = d.expenses.map((e: Expense) => (e.sub === ADJUST ? e : fix(e, e.cat ? pair(e.cat, e.sub || '') : pair(...(POCKET_CAT[e.p] ?? ['Other', ''])))));
  const bills = d.bills.map(b => (spends(b) ? fix({ ...b, cat: b.cat ?? '', sub: b.sub ?? '' }, pair(b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment'), b.sub || '')) : b));
  const pinned = d.settings.autofill?.pinned;
  const autofill = pinned ? { ...d.settings.autofill, pinned: Object.fromEntries(Object.entries(pinned).map(([k, v]) => [k, v.cat === UNCAT ? v : fix(v, pair(v.cat, v.sub))])) } : d.settings.autofill;
  const qa = d.settings.quickAdd;
  const quickAdd = qa?.pins ? { ...qa, pins: [...new Set(qa.pins.map(n => catLabel(place(n))))] } : qa;

  // Built-in folders in their usual order, then your own, Other last.
  const rank = (f: Category) => { const i = CATS.findIndex(x => same(x.name, f.name)); return f.name === 'Other' ? 1e9 : i < 0 ? 1e6 : i; };
  const cats = folders.map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i).map(x => x.f);
  return { ...d, cats, expenses, bills, settings: { ...d.settings, autofill, quickAdd, catFolders: true } };
}

/** Every folder and every subcategory, as [folder, sub] pairs, in list order. */
export const allCats = (d: Pick<Data, 'cats'>): [string, string][] => d.cats.flatMap(k => [[k.name, ''] as [string, string], ...k.subs.map(s => [k.name, s] as [string, string])]);

/** Folders and subcategories whose name (or its translation) contains `q`; subcategories also match by their folder. */
export function searchCats(d: Pick<Data, 'cats'>, q: string, tr: (s: string) => string = s => s, n = 12): [string, string][] {
  const qs = q.trim().toLowerCase();
  if (!qs) return [];
  const has = (s: string) => s.toLowerCase().includes(qs) || tr(s).toLowerCase().includes(qs);
  const direct = allCats(d).filter(v => has(catLabel(v)));
  const byFolder = allCats(d).filter(v => v[1] && has(v[0]) && !direct.includes(v));
  return [...direct, ...byFolder].slice(0, n);
}
