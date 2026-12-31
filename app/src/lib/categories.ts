// Organizing categories: rename (or merge into an existing one) and move transactions between categories.
// A category name lives in several places, and all of them change together:
// - expenses (`cat`; old expenses without one get theirs from the pocket, see catOf),
// - scheduled bills and subscriptions (`cat`; missing = 'Home' for bills, 'Entertainment' otherwise),
// - the category list (`cats`), and for incomes: `incomes[].cat` and the income list (`incCats`).
import type { Bill, Category, Data } from './types';
import { CATS } from './constants';
import { catOf } from './derive';
import { ADJUST, UNCAT } from './folders';
import { keepNeeds } from './shares';
import { incCatOf, incomeCatList } from './reports';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const billCat = (b: Bill) => b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment');
const isSpend = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment';

/** The existing expense category a new name would collide with (another one with the same name), if any. */
export const expenseCatClash = (d: Data, from: string, to: string) => d.cats.find(k => k.name !== from && same(k.name, to))?.name ?? null;
export const incomeCatClash = (d: Data, from: string, to: string) => incomeCatList(d).find(k => k !== from && same(k, to)) ?? null;

/**
 * Renames a folder. If another folder already has that name, the two merge: every transaction and subcategory moves
 * over. Returns null when there's nothing to do.
 */
export function renameExpenseCat(d: Data, from: string, toRaw: string): Partial<Data> | null {
  const to0 = toRaw.trim();
  const src = d.cats.find(k => k.name === from);
  if (!to0 || to0 === from || !src) return null;
  const into = expenseCatClash(d, from, to0), to = into ?? to0;
  const cats: Category[] = into
    ? d.cats.filter(k => k.name !== from).map(k => (k.name === into ? { ...k, subs: [...k.subs, ...src.subs.filter(s => !k.subs.some(x => same(x, s)))],
      // What the merged folder counts as (need or want) wins only when it had an opinion: yours, or a built-in one.
      need: { ...keepNeeds(src), ...(k.need || CATS.some(x => x.name === k.name) ? keepNeeds(k) : {}) } } : k))
    : d.cats.map(k => (k.name === from ? { ...k, name: to, need: keepNeeds(k) } : k));
  const expenses = d.expenses.map(e => (catOf(e)[0] === from ? { ...e, cat: to } : e));
  const bills = d.bills.map(b => (isSpend(b) && billCat(b) === from ? { ...b, cat: to } : b));
  return { cats, expenses, bills };
}

/** The subcategory of `folder` a new name would collide with, if any. */
export const subClash = (d: Data, folder: string, from: string, to: string) => d.cats.find(k => k.name === folder)?.subs.find(s => s !== from && same(s, to)) ?? null;

/** Renames a subcategory (merging into one of the same name in that folder). Returns null when there's nothing to do. */
export function renameSub(d: Data, folder: string, from: string, toRaw: string): Partial<Data> | null {
  const to0 = toRaw.trim();
  if (!to0 || to0 === from || !d.cats.some(k => k.name === folder && k.subs.includes(from))) return null;
  const to = subClash(d, folder, from, to0) ?? to0;
  const cats = d.cats.map(k => (k.name === folder ? { ...k, subs: k.subs.includes(to) ? k.subs.filter(s => s !== from) : k.subs.map(s => (s === from ? to : s)), need: Object.fromEntries(Object.entries(keepNeeds(k)).map(([s, v]) => [s === from && !k.subs.includes(to) ? to : s, v])), ...(k.pins?.includes(from) ? { pins: [...new Set(k.pins.map(s => (s === from ? to : s)))] } : {}) } : k));
  const expenses = d.expenses.map(e => (e.cat === folder && e.sub === from ? { ...e, sub: to } : e));
  const bills = d.bills.map(b => (isSpend(b) && billCat(b) === folder && b.sub === from ? { ...b, sub: to } : b));
  return { cats, expenses, bills };
}

/** What's filed in a folder (or, with `sub`, in that subcategory). Balance adjustments aren't spending: they stay as they are. */
export function catItems(d: Data, folder: string, sub?: string) {
  const here = (c: string, s: string) => c === folder && (sub === undefined || s === sub);
  return {
    expenses: d.expenses.filter(e => { const [c, s] = catOf(e); return s !== ADJUST && here(c, s); }),
    bills: d.bills.filter(b => isSpend(b) && here(billCat(b), b.sub ?? ''))
  };
}

/** Deletes a folder (or, with `sub`, a subcategory). Its expenses, scheduled items and saved fills go to `to`. */
export function removeCat(d: Data, folder: string, sub: string | undefined, [cat, s]: [string, string]): Partial<Data> {
  const it = catItems(d, folder, sub), exp = new Set(it.expenses), bill = new Set(it.bills), pinned = d.settings.autofill?.pinned;
  const cats = sub === undefined ? d.cats.filter(k => k.name !== folder)
    : d.cats.map(k => (k.name === folder ? { ...k, subs: k.subs.filter(x => x !== sub), pins: k.pins?.filter(x => x !== sub), ...(k.need ? { need: Object.fromEntries(Object.entries(k.need).filter(([s]) => s !== sub)) } : {}) } : k));
  if ((exp.size || bill.size) && !cat) return {};
  return {
    cats,
    expenses: d.expenses.map(e => (exp.has(e) ? { ...e, cat, sub: s } : e)),
    bills: d.bills.map(b => (bill.has(b) ? { ...b, cat, sub: s } : b)),
    ...(pinned ? { settings: { ...d.settings, autofill: { ...d.settings.autofill, pinned: Object.fromEntries(Object.entries(pinned).map(([k, v]) => [k, v.cat === folder && (sub === undefined || v.sub === sub) ? { ...v, cat: cat || UNCAT, sub: s } : v])) } } } : {})
  };
}

/** Keeps a subcategory at the top of its folder, or lets it go back to its place. */
export const togglePin = (d: Pick<Data, 'cats'>, folder: string, sub: string): Pick<Data, 'cats'> => ({
  cats: d.cats.map(k => (k.name !== folder ? k : { ...k, pins: k.pins?.includes(sub) ? k.pins.filter(x => x !== sub) : [...(k.pins ?? []), sub] }))
});

/** Adds a subcategory to a folder (or a folder, with `sub` empty). */
export function addCat(d: Pick<Data, 'cats'>, folder: string, sub = ''): Pick<Data, 'cats'> {
  const f = folder.trim(), s = sub.trim();
  if (!f) return { cats: d.cats };
  const has = d.cats.find(k => same(k.name, f));
  if (!has) return { cats: [...d.cats.filter(k => k.name !== 'Other'), { name: f, subs: s ? [s] : [] }, ...d.cats.filter(k => k.name === 'Other')] };
  if (!s || has.subs.some(x => same(x, s))) return { cats: d.cats };
  return { cats: d.cats.map(k => (k === has ? { ...k, subs: [...k.subs, s] } : k)) };
}

/** The app's own folders nobody has touched: same as they come and with nothing in them. "Other" isn't one: something always needs a place. */
export const unusedIdeas = (d: Data) => d.cats.filter(k => {
  const base = CATS.find(x => x.name === k.name), it = catItems(d, k.name);
  return !!base && k.name !== 'Other' && JSON.stringify(k) === JSON.stringify(base) && !it.expenses.length && !it.bills.length;
}).map(k => k.name);

/** Renames an income category (merging if that name already exists). Incomes that got it automatically keep it. */
export function renameIncomeCat(d: Data, from: string, toRaw: string): Partial<Data> | null {
  const to0 = toRaw.trim(), list = incomeCatList(d);
  if (!to0 || to0 === from || !list.includes(from)) return null;
  const into = incomeCatClash(d, from, to0), to = into ?? to0;
  const incCats = into ? list.filter(k => k !== from) : list.map(k => (k === from ? to : k));
  const incomes = d.incomes.map(t => (incCatOf(d, t) === from ? { ...t, cat: to } : t));
  return { incCats, incomes };
}

/** Moves expenses to another folder and subcategory. Their pocket doesn't change. */
export function moveExpenses(d: Data, ids: string[], [cat, sub]: [string, string]): Partial<Data> {
  const set = new Set(ids);
  return { expenses: d.expenses.map(e => (set.has(e.id) ? { ...e, cat, sub } : e)) };
}

/** Moves incomes to another income category. */
export function moveIncomes(d: Data, ids: string[], cat: string): Partial<Data> {
  const set = new Set(ids);
  return { incomes: d.incomes.map(t => (set.has(t.id) ? { ...t, cat } : t)) };
}

/** The parts of one purchase split across categories, biggest first. */
export const splitParts = (d: Pick<Data, 'expenses'>, group: string) => d.expenses.filter(e => e.split === group).sort((a, b) => b.amt - a.amt || a.ts - b.ts);

/** Joins a split purchase back into one expense: the biggest part keeps its category and pocket and gets the whole amount. */
export function joinSplit(d: Data, group: string): Partial<Data> | null {
  const parts = splitParts(d, group);
  if (parts.length < 2) return null;
  const [top] = parts, drop = new Set(parts.slice(1).map(e => e.id));
  const amt = parts.reduce((a, e) => a + e.amt, 0), cb = parts.reduce((a, e) => a + (e.cb ?? 0), 0);
  const { split: _s, ...rest } = top; // eslint-disable-line @typescript-eslint/no-unused-vars
  const one = { ...rest, amt: Math.round(amt * 100) / 100, ...(cb > 0 ? { cb: Math.round(cb * 100) / 100 } : { cb: undefined }) };
  return { expenses: d.expenses.filter(e => !drop.has(e.id)).map(e => (e.id === top.id ? one : e)) };
}
