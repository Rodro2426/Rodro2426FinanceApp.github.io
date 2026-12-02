// The numbers behind Home's optional boxes (ui/HomeBoxes.tsx). Spending here leaves out bills, like lib/free.ts.
import type { Data } from './types';
import { addDays, daysBetween, daysInMonth, prevMonthKey, weekStart, type Ctx } from './dates';
import { monthExpenses, myAccounts, myExpenses } from './derive';
import { freeView } from './free';
import { cardCycle } from './cards';
import { billRows } from './bills';
import { approxLocal } from './schedule';

/** "At this pace": what's free at the end of the month (or vacation) if you keep spending today's daily average. */
export function paceOf(d: Data, c: Ctx) {
  const v = freeView(d, c);
  const daysGone = daysBetween(v.from, c.today) + 1;
  const perDay = v.spent / Math.max(1, daysGone);
  return { perDay, end: v.left - perDay * (v.daysLeft - 1), kind: v.kind, to: v.to };
}

/** Spending on each of the last 7 days (oldest first) and the daily share of the month's (or vacation's) free money. */
export function lastWeek(d: Data, c: Ctx) {
  const v = freeView(d, c), bills = new Set(d.bills.map(b => b.id));
  const mine = myExpenses(d).filter(e => !(e.ruleId && bills.has(e.ruleId)));
  const days = Array.from({ length: 7 }, (_, i) => addDays(c.today, i - 6)).map(date => ({ date, spent: mine.filter(e => e.date === date).reduce((a, e) => a + e.amt, 0) }));
  return { days, perDay: Math.max(0, v.budget) / (daysBetween(v.from, v.to) + 1) };
}

/** Transactions grouped by day, newest day first: the latest `n` days that have any. */
export function byDay<T extends { date: string; ts: number }>(rows: T[], n: number): { days: { date: string; rows: T[] }[]; more: boolean } {
  const sorted = [...rows].sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : b.ts - a.ts));
  const dates = [...new Set(sorted.map(r => r.date))];
  return { days: dates.slice(0, n).map(date => ({ date, rows: sorted.filter(r => r.date === date) })), more: dates.length > n };
}

const spentIn = (d: Data, a: string, b: string) => myExpenses(d).filter(e => e.date >= a && e.date <= b).reduce((x, e) => x + e.amt, 0);

/** This week and this month so far, each against the same days of the one before (Mon–today vs last Mon–same weekday). */
export function compareSoFar(d: Data, c: Ctx) {
  const ws = weekStart(c.today), n = daysBetween(ws, c.today);
  const prev = prevMonthKey(c.month), day = Math.min(Number(c.today.slice(8)), daysInMonth(prev));
  return {
    week: { now: spentIn(d, ws, c.today), before: spentIn(d, addDays(ws, -7), addDays(ws, n - 7)) },
    month: { now: spentIn(d, c.month + '-01', c.today), before: spentIn(d, prev + '-01', `${prev}-${String(day).padStart(2, '0')}`) }
  };
}

/** Your credit cards that owe something: what to pay and by when, soonest first. */
export function cardsDue(d: Data, today: string) {
  return myAccounts(d).filter(a => a.type === 'card' && a.bal > 0.004)
    .map(a => { const cy = cardCycle(d, a, today); return { a, ...cy, overdue: cy.overdue || (cy.statement > 0.004 && !!cy.due && cy.due < today) }; })
    .sort((x, y) => (x.due ?? '9999') < (y.due ?? '9999') ? -1 : 1);
}

/** This month's bills and subscriptions (your own): how much in all, how much is paid, and the next one to pay. */
export function billsMonth(d: Data, c: Ctx) {
  const rows = billRows(d, c).filter(b => !b.others);
  const amt = (b: (typeof rows)[number]) => approxLocal(d, b);
  const paid = rows.filter(b => b.paid), open = rows.filter(b => !b.paid).sort((a, b) => a.inDays - b.inDays);
  return { total: rows.reduce((a, b) => a + amt(b), 0), paid: paid.reduce((a, b) => a + amt(b), 0), count: rows.length, paidCount: paid.length, next: open[0] ?? null, nextAmt: open[0] ? amt(open[0]) : 0 };
}

/** This month's spending per tag, biggest first. */
export function tagTotals(d: Data, c: Ctx) {
  const es = monthExpenses(d, c);
  return d.tags.map(t => ({ t, sum: es.filter(e => (e.tags || []).includes(t)).reduce((a, e) => a + e.amt, 0) })).filter(x => x.sum > 0).sort((a, b) => b.sum - a.sum);
}
