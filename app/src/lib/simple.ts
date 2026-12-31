// Simple mode: the same expenses as always, with only what someone needs to write down what they spend.
// `settings.simple` turns it on (missing = detailed) and `settings.limit` is the month's limit, the same every month.
import type { Bill, Data, Expense } from './types';
import { addMonthsISO, monthKey, prevMonthKey } from './dates';
import { infoOf } from './currency';
import { catOf, chargeAccount, myExpenses, uid } from './derive';
import { isUsd } from './trm';

/** The folders offered first, in this order (the ones you still have). */
export const SIMPLE_CATS = ['Food & dining', 'Groceries', 'Transport', 'Home', 'Health', 'Shopping', 'Entertainment', 'Other'];
const SHORT: Record<string, string> = { 'Food & dining': 'Food', Entertainment: 'Fun' };
/** A folder's name in one word, so it fits its square. */
export const shortCat = (name: string) => SHORT[name] ?? name;

/** `first`: the squares always on screen; `more`: the rest of your folders, behind "More". */
export function simpleCats(d: Pick<Data, 'cats'>): { first: string[]; more: string[] } {
  const have = d.cats.map(k => k.name), base = SIMPLE_CATS.filter(n => have.includes(n));
  const all = [...base, ...have.filter(n => !base.includes(n))];
  return all.length <= 6 ? { first: all, more: [] } : { first: all.slice(0, 5), more: all.slice(5) };
}

const sum = (list: Expense[]) => list.reduce((a, e) => a + e.amt, 0);
export const spentIn = (d: Data, month: string) => sum(myExpenses(d).filter(e => monthKey(e.date) === month));
export const spentBetween = (d: Data, from: string, to: string) => sum(myExpenses(d).filter(e => e.date >= from && e.date <= to));

/** Against the month before: this month up to today with the same days of last month; a past month, whole with whole. Null when that month has nothing. */
export function versusBefore(d: Data, month: string, today: string): number | null {
  const prev = prevMonthKey(month), now = month === monthKey(today);
  if (!spentIn(d, prev)) return null;
  return now ? spentBetween(d, month + '-01', today) - spentBetween(d, prev + '-01', addMonthsISO(today, -1)) : spentIn(d, month) - spentIn(d, prev);
}

export function limitState(spent: number, limit: number) {
  const used = spent / limit;
  return { left: limit - spent, over: spent > limit, used: Math.min(1, Math.max(0, used)), tone: used > 1 ? 'red' as const : used >= 0.8 ? 'yellow' as const : 'blue' as const };
}
/** Three round amounts to start from, in this currency. */
export const limitIdeas = (code: string | undefined) => { const q = infoOf(code).quick[2]; return [q * 4, q * 6, q * 8]; };

/** What was spent on each folder in a month, most first. */
export function byFolder(d: Data, month: string): { name: string; amt: number }[] {
  const by = new Map<string, number>();
  for (const e of myExpenses(d)) if (monthKey(e.date) === month) by.set(catOf(e)[0], (by.get(catOf(e)[0]) ?? 0) + e.amt);
  return [...by].map(([name, amt]) => ({ name, amt })).filter(x => x.amt > 0).sort((a, b) => b.amt - a.amt);
}

export interface SimpleDraft { amt: number; date: string; note: string; cat: string; acct: string; every: boolean; /** The day it's written down: months gone by since `date` are not filled in. */ today?: string }

/** The pocket a folder pays from, if you had one and it's still on. */
const pocketOf = (d: Data, cat: string) => { const id = d.cats.find(k => k.name === cat)?.pocket; return id && d.pockets.some(p => p.id === id && !p.off) ? id : ''; };
/** Repeats every month on that day. Without accounts nothing is moved: only the expense is written down. */
const ruleFor = (d: Data, x: SimpleDraft, pocket: string): Bill => {
  // This first one is already written down (paidMonths); the schedule writes the next ones on their day.
  const acct = d.accounts.some(a => a.id === x.acct) ? x.acct : undefined;
  const paidMonths = [monthKey(x.date)], until = x.today ?? x.date;
  for (let i = 1, day = addMonthsISO(x.date, 1); day <= until; day = addMonthsISO(x.date, ++i)) paidMonths.push(monthKey(day));
  return { id: uid('b'), name: x.note || x.cat, kind: 'Bill', amt: x.amt, dueDay: Number(x.date.slice(8)), hue: 255, paidMonths, acct, simple: true, auto: true, start: x.date, ...(pocket ? { pocket } : {}), cat: x.cat, sub: '' };
};

export function addSimple(d: Data, x: SimpleDraft): { patch: Partial<Data>; id: string } {
  const p = pocketOf(d, x.cat), rule = x.every ? ruleFor(d, x, p) : null, id = uid('e');
  const e: Expense = { id, ts: Date.now(), p, a: x.acct, amt: x.amt, note: x.note || x.cat, date: x.date, tags: [], cat: x.cat, sub: '', ...(rule ? { ruleId: rule.id, ruleMonth: monthKey(x.date) } : {}) };
  return { id, patch: { expenses: [e, ...d.expenses], accounts: chargeAccount(d.accounts, x.acct, x.amt), ...(rule ? { bills: [...d.bills, rule] } : {}) } };
}

/** The rule behind a repeating expense, while it still repeats. */
export const ruleOf = (d: Pick<Data, 'bills'>, e: Expense | undefined) => (e?.ruleId ? d.bills.find(b => b.id === e.ruleId && b.auto) : undefined);

const latest = (d: Data, rule: Bill, e: Expense) => !d.expenses.some(x => x.ruleId === rule.id && x.id !== e.id && x.date > e.date);
/** Saves the changes. The account follows and, on the latest one of an expense that repeats, so do the next ones. */
export function editSimple(d: Data, id: string, x: SimpleDraft): Partial<Data> {
  const old = d.expenses.find(e => e.id === id); if (!old) return {};
  const same = catOf(old)[0] === x.cat, p = same ? old.p : pocketOf(d, x.cat), was = ruleOf(d, old);
  const rule = x.every && !was ? ruleFor(d, x, p) : null;
  const named = old.note && old.note !== catOf(old)[0] ? old.note : '';
  const e: Expense = { ...old, amt: x.amt, date: x.date, a: x.acct, p, note: x.note === named ? (named || (same ? old.note : x.cat)) : x.note || x.cat, ...(same ? {} : { cat: x.cat, sub: '' }), ...(x.amt === old.amt ? {} : { cb: undefined, orig: undefined }), ...(rule ? { ruleId: rule.id, ruleMonth: monthKey(x.date) } : {}) };
  const bills = rule ? [...d.bills, rule] : was && !x.every ? (was.simple ? d.bills.filter(b => b.id !== was.id) : d.bills.map(b => (b.id !== was.id ? b : { ...b, auto: false }))) // a bill of Detailed mode stays, it just stops paying itself
   
    : was && latest(d, was, old) ? d.bills.map(b => (b.id !== was.id ? b : { ...b, ...(x.amt === old.amt || isUsd(b) || b.amts ? {} : { amt: x.amt }), ...(x.date === old.date ? {} : { dueDay: Number(x.date.slice(8)) }), ...(same ? {} : { cat: x.cat, sub: '' }), ...(x.note === named ? {} : { name: x.note || x.cat }) })) : d.bills;
  return { expenses: d.expenses.map(y => (y.id === id ? e : y)), accounts: chargeAccount(chargeAccount(d.accounts, old.a, -old.amt), x.acct, x.amt), bills };
}

/** Takes an expense out. If it was the latest of one set to repeat here, it stops repeating too: this mode has no other list to stop it from. */
export function dropSimple(d: Data, id: string): { patch: Partial<Data>; stopped?: Bill } {
  const e = d.expenses.find(x => x.id === id); if (!e) return { patch: {} };
  const rule = ruleOf(d, e), last = !!rule?.simple && latest(d, rule, e);
  return { stopped: last ? rule : undefined, patch: { expenses: d.expenses.filter(x => x.id !== id), accounts: chargeAccount(d.accounts, e.a, -e.amt), ...(last ? { bills: d.bills.filter(b => b.id !== rule!.id) } : {}) } };
}
/** Undo of the above. */
export const putBack = (d: Data, e: Expense, rule?: Bill): Partial<Data> => (d.expenses.some(x => x.id === e.id) ? {} : { expenses: [e, ...d.expenses], accounts: chargeAccount(d.accounts, e.a, e.amt), ...(rule ? { bills: [...d.bills, rule] } : {}) });
