// Organizing categories: rename (or merge into an existing one) and move transactions between categories.
// A category name lives in several places, and all of them change together:
// - expenses (`cat`; old expenses without one get theirs from the pocket, see catOf),
// - scheduled bills and subscriptions (`cat`; missing = 'Home' for bills, 'Entertainment' otherwise),
// - the category list (`cats`), and for incomes: `incomes[].cat` and the income list (`incCats`).
import type { Bill, Category, Data } from './types';
import { catOf } from './derive';
import { incCatOf, incomeCatList } from './reports';
import { pocketOfCat } from './pocketCats';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const billCat = (b: Bill) => b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment');
const isSpend = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment';

/** The existing expense category a new name would collide with (another one with the same name), if any. */
export const expenseCatClash = (d: Data, from: string, to: string) => d.cats.find(k => k.name !== from && same(k.name, to))?.name ?? null;
export const incomeCatClash = (d: Data, from: string, to: string) => incomeCatList(d).find(k => k !== from && same(k, to)) ?? null;

/**
 * Renames an expense category. If another category already has that name, the two merge: every transaction moves
 * over and the one renamed keeps the other's pocket. Returns null when there's nothing to do.
 */
export function renameExpenseCat(d: Data, from: string, toRaw: string): Partial<Data> | null {
  const to0 = toRaw.trim();
  if (!to0 || to0 === from || !d.cats.some(k => k.name === from)) return null;
  const into = expenseCatClash(d, from, to0), to = into ?? to0;
  const cats: Category[] = into ? d.cats.filter(k => k.name !== from) : d.cats.map(k => (k.name === from ? { ...k, name: to } : k));
  const expenses = d.expenses.map(e => (catOf(e)[0] === from ? { ...e, cat: to, sub: '' } : e));
  const bills = d.bills.map(b => (isSpend(b) && billCat(b) === from ? { ...b, cat: to, sub: '' } : b));
  return { cats, expenses, bills };
}

/** Renames an income category (merging if that name already exists). Incomes that got it automatically keep it. */
export function renameIncomeCat(d: Data, from: string, toRaw: string): Partial<Data> | null {
  const to0 = toRaw.trim(), list = incomeCatList(d);
  if (!to0 || to0 === from || !list.includes(from)) return null;
  const into = incomeCatClash(d, from, to0), to = into ?? to0;
  const incCats = into ? list.filter(k => k !== from) : list.map(k => (k === from ? to : k));
  const incomes = d.incomes.map(t => (incCatOf(d, t) === from ? { ...t, cat: to } : t));
  return { incCats, incomes };
}

/** Moves expenses to another category; they move to that category's pocket too (a correction of what they were). */
export function moveExpenses(d: Data, ids: string[], cat: string): Partial<Data> {
  const set = new Set(ids), p = pocketOfCat(d, cat);
  return { expenses: d.expenses.map(e => (set.has(e.id) ? { ...e, cat, sub: '', p } : e)) };
}

/** Moves incomes to another income category. */
export function moveIncomes(d: Data, ids: string[], cat: string): Partial<Data> {
  const set = new Set(ids);
  return { incomes: d.incomes.map(t => (set.has(t.id) ? { ...t, cat } : t)) };
}
