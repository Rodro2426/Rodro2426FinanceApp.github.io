// Splitting a purchase with people: you paid it all, each of them owes you their part (a normal debt, linked to
// the expense by `Debt.exp`), and only your part is your spending. When one of them paid instead, it's the other way
// around: the expense is your part, on no account (yours didn't move), and you owe it to whoever paid.
import type { Data, Debt, Expense } from './types';
import { chargeAccount, fmt, roundAmt, uid } from './derive';
import { followLost, leftOf, lostOf, paidOf, saveDebt } from './debts';

const EPS = 0.004;
/**
 * A purchase you paid in full, shared with people: what each of them owes and what's left as your part.
 * Equal: everyone pays the same, and the rounding stays in your part. Otherwise each one's typed amount.
 */
export function splitShares(total: number, typed: number[], equal: boolean): { mine: number; owed: number[] } {
  const n = typed.length, share = equal ? roundAmt(total / (n + 1)) : 0;
  const owed = equal ? typed.map(() => share) : typed.map(roundAmt);
  return { mine: roundAmt(total - owed.reduce((s, x) => s + x, 0)), owed };
}
/**
 * Other amounts, when you paid: they owe you all of it until you type someone's amount (undefined = not typed).
 * Whoever has none shares the rest, never more than an equal cut of the total, so lowering one amount leaves that money as your part.
 */
export function owedAmounts(total: number, typed: (number | undefined)[]): number[] {
  const open = typed.filter(x => x === undefined).length, rest = Math.max(0, total - typed.reduce<number>((s, x) => s + (x ?? 0), 0));
  const pool = Math.min(rest, open === typed.length ? total : roundAmt(total / typed.length) * open), each = open ? roundAmt(pool / open) : 0;
  let k = 0;
  // The last one takes the rounding, so together they are exactly the total.
  return typed.map(x => (x !== undefined ? roundAmt(x) : ++k === open ? roundAmt(pool - each * (open - 1)) : each));
}
/** Other amounts as typed: `me` and one per friend; undefined = not typed, so it completes the total. */
export interface Typed { me?: number; them: (number | undefined)[] }
/**
 * Everyone's amount. `payer`: a place in `them`, or -1 for you. With nothing typed, whoever didn't pay owes it all:
 * they owe you (you paid) or you owe the friend who paid.
 */
export function otherAmounts(total: number, t: Typed, payer: number): { mine: number; owed: number[] } {
  if (payer < 0) {
    const owed = t.me === undefined ? owedAmounts(total, t.them) : owedAmounts(Math.max(0, roundAmt(total - t.me)), t.them.map(() => undefined));
    return { mine: t.me === undefined ? splitShares(total, owed, false).mine : roundAmt(t.me), owed };
  }
  const owed = t.them.map(x => roundAmt(x ?? 0)), sum = owed.reduce((s, x) => s + x, 0);
  if (t.me === undefined) return { mine: roundAmt(total - sum), owed };
  // Your part was typed: whoever paid covers the rest.
  return { mine: roundAmt(t.me), owed: owed.map((x, i) => (i === payer ? roundAmt(total - t.me! - (sum - x)) : x)) };
}
/** Changes one amount (`who`: a place in `them`, or -1 for you); someone else's completes the total, and the rest stay as they are. */
export function typeAmount(total: number, t: Typed, payer: number, who: number, v: number): Typed {
  const now = otherAmounts(total, t, payer).owed;
  if (who < 0) return { me: v, them: payer < 0 ? t.them.map(() => undefined) : now.map((x, i) => (i === payer ? undefined : x)) };
  // Your part completes it. Amounts already settled around it don't move.
  const keep = payer >= 0 || t.me !== undefined;
  return { them: t.them.map((x, i) => (i === who ? v : keep ? now[i] : x)) };
}
/** The debts made by splitting an expense. */
export const expenseDebts = (d: Pick<Data, 'debts'>, expId: string) => (d.debts ?? []).filter(x => x.exp === expId);
/** The debt to the friend who paid for this expense, if one did. */
export const paidByFriend = (d: Pick<Data, 'debts'>, expId: string) => expenseDebts(d, expId).find(x => x.dir === 'owe');
/** Saves a purchase a friend paid: your part as an expense on no account, and the debt to them. */
export function addPaidByFriend(d: Data, e: Omit<Expense, 'a'>, who: { name: string; friend?: string }, debtId: string): Data {
  const y: Data = { ...d, expenses: [{ ...e, a: '' }, ...d.expenses] };
  return { ...y, ...saveDebt(y, { id: debtId, ts: e.ts, dir: 'owe', name: who.name, friend: who.friend, amt: e.amt, date: e.date, note: e.note, pays: [], exp: e.id }) };
}
/** Saves a purchase you paid: your part as the expense, and what each one owes you (`owed`, in the same order as `who`). */
export function addYouPaid(d: Data, e: Expense, who: { name: string; friend?: string }[], owed: number[]): Data {
  let y: Data = { ...d, expenses: [e, ...d.expenses], accounts: chargeAccount(d.accounts, e.a, e.amt) };
  who.forEach((q, i) => { y = { ...y, ...saveDebt(y, { id: uid('debt'), ts: e.ts + i, dir: 'owed', name: q.name, friend: q.friend, amt: owed[i], date: e.date, acct: e.a, note: e.note, pays: [], exp: e.id }) }; });
  return y;
}
/** After editing your part or the day of an expense a friend paid, what you owe them follows (never below what you already paid back). So does a debt you took on. */
export function followPart(d0: Data, before: Expense): Data {
  const d = followLost(d0, before.id);
  const x = paidByFriend(d, before.id), e = d.expenses.find(y => y.id === before.id);
  if (!x || !e || (e.amt === before.amt && e.date === before.date)) return d;
  return { ...d, ...saveDebt(d, { ...x, amt: e.amt === before.amt ? x.amt : Math.max(e.amt, paidOf(x)), date: e.date === before.date ? x.date : e.date }) };
}
/** "Ana owes you $X", "Ana and Juan owe you $X", or that they paid you back: the line under a shared expense. */
export function owedLine(ds: Debt[]): string | null {
  if (!ds.length) return null;
  if (ds[0].dir === 'owe') {
    // No amount: the row already shows your part.
    const to = ds[0].name.length > 14 ? '1 friend' : ds[0].name;
    return leftOf(ds[0]) > EPS ? `Owed to ${to}` : `You paid ${to} back`;
  }
  // Only the people who still owe are named; once everyone paid, all of them.
  const open = ds.filter(x => leftOf(x) > EPS), names = (open.length ? open : ds).map(x => x.name);
  const many = names.length > 1, last = names[names.length - 1];
  // Two or more names, or one long one, make the row too long: just count them. Opening the expense names everyone.
  const who = many ? `${names.length} friends` : last.length > 14 ? '1 friend' : last;
  if (!open.length) return ds.some(x => lostOf(x) > EPS) ? 'Nobody owes you this anymore' : `${who} paid you back`;
  const left = open.reduce((s, x) => s + leftOf(x), 0);
  return many ? `${who} owe you ${fmt(left)}` : `${who} owes you ${fmt(left)}`;
}
