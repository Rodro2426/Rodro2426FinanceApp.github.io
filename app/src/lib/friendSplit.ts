// Splitting a purchase with people: you paid it all, each of them owes you their part (a normal debt, linked to
// the expense by `Debt.exp`), and only your part is your spending.
import type { Data, Debt } from './types';
import { fmt, roundAmt } from './derive';
import { leftOf } from './debts';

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
/** The debts made by splitting an expense. */
export const expenseDebts = (d: Pick<Data, 'debts'>, expId: string) => (d.debts ?? []).filter(x => x.exp === expId);
/** "Ana owes you $X", "Ana and Juan owe you $X", or that they paid you back: the line under a shared expense. */
export function owedLine(ds: Debt[]): string | null {
  if (!ds.length) return null;
  // Only the people who still owe are named; once everyone paid, all of them.
  const open = ds.filter(x => leftOf(x) > EPS), names = (open.length ? open : ds).map(x => x.name);
  const many = names.length > 1, list = names.slice(0, -1).join(', '), last = names[names.length - 1];
  // Three or more names make the row too long: just count them. Opening the expense names everyone.
  const who = names.length > 2 ? `${names.length} friends` : many ? `${list} and ${last}` : last;
  if (!open.length) return `${who} paid you back`;
  const left = open.reduce((s, x) => s + leftOf(x), 0);
  return many ? `${who} owe you ${fmt(left)}` : `${who} owes you ${fmt(left)}`;
}
