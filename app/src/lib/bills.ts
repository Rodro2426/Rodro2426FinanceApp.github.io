import type { Bill, Data } from './types';
import { RED } from './constants';
import { roundAmt } from './derive';
import { daysBetween, shortDate, type Ctx } from './dates';
import { approxLocal, dueDate, isAuto, notMine, offIn, saidNo } from './schedule';

export interface BillRow extends Bill { due: string; inDays: number; paid: boolean; auto: boolean; acctName: string; dueLabel: string; dueColor: string; others: boolean }

/** Bills and subscriptions this month (income is shown on the calendar instead). */
/** `withCards` adds scheduled credit-card payments (Home's "Coming up" shows them). */
export function billRows(d: Data, c: Ctx, withIncome = false, withCards = false): BillRow[] {
  return d.bills.filter(b => !saidNo(b, c.month) && (!offIn(b, c.month) || b.paidMonths.includes(c.month)) && (withCards || b.kind !== 'CardPayment') && (withIncome || b.kind !== 'Income')).map(b => {
    const due = dueDate(b, c.month);
    const inDays = daysBetween(c.today, due), paid = b.paidMonths.includes(c.month);
    const auto = isAuto(b, d), acctName = d.accounts.find(a => a.id === b.acct)?.name || '';
    // Short, one line: the date and the account or card it uses.
    const others = notMine(b);
    if (others) return { ...b, due, inDays, paid: false, auto: false, acctName, dueLabel: shortDate(due), dueColor: 'var(--color-neutral-600)', others };
    const when = paid ? 'Paid' : inDays < 0 ? `Overdue ${shortDate(due)}` : inDays === 0 ? 'Today' : inDays === 1 ? 'Tomorrow' : shortDate(due);
    const dueLabel = [when, acctName].filter(Boolean).join(' · ');
    return { ...b, due, inDays, paid, auto, acctName, dueLabel, dueColor: !paid && inDays < 0 ? RED : !paid && inDays <= 2 ? 'var(--warn-ink)' : 'var(--color-neutral-700)', others };
  });
}

/** Started by its day this month (or already paid): a salary added on the 3rd that is due on the 1st starts next month. */
export const startedBy = (r: BillRow) => r.paid || !r.start || r.due >= r.start;

/** Calendar's "Every month": this month's items grouped by kind (bills, subscriptions, card payments, income), each with
 *  its total, plus what comes in and what fixed costs take. Someone else's bills and items not started yet show but don't
 *  count. Card payments count what was actually paid this month (every payment), otherwise what they would pay now. */
export function monthFixed(d: Data, c: Ctx) {
  const rows = billRows(d, c, true, true).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  const amt = (r: BillRow) => {
    const paid = r.kind === 'CardPayment' ? d.payments.filter(p => p.ruleId === r.id && p.ruleMonth === c.month) : [];
    return paid.length ? paid.reduce((a, p) => a + p.amt, 0) : roundAmt(approxLocal(d, r, c.month));
  };
  const groups = (['Bill', 'Subscription', 'CardPayment', 'Income'] as const).map(kind => {
    const rs = rows.filter(r => r.kind === kind);
    return { kind, rows: rs, total: rs.filter(r => !r.others && startedBy(r)).reduce((a, r) => a + amt(r), 0) };
  }).filter(g => g.rows.length);
  const income = groups.find(g => g.kind === 'Income')?.total ?? 0;
  /** What you still have to pay this month, soonest first (overdue ones lead): yours, started, and not paid yet. */
  const due = rows.filter(r => r.kind !== 'Income' && !r.others && !r.paid && startedBy(r));
  const left = due.reduce((a, r) => a + roundAmt(approxLocal(d, r, c.month)), 0);
  return { groups, income, due, left, fixed: groups.filter(g => g.kind !== 'Income').reduce((a, g) => a + g.total, 0) };
}
