import type { Data } from './types';
import { daysBetween, lastOfMonth, weekPart, type Ctx } from './dates';
import { livePockets, myExpenses } from './derive';
import { monthSummary } from './plan';
import { approxLocal, dueDate, notMine } from './schedule';

export { livePockets };

/** The vacation, if today falls inside it. */
export const vacationNow = (d: Data, today: string) => {
  const v = d.settings.vacation;
  return v && today >= v.from && today <= v.to ? v : undefined;
};

/** How Home counts: by pockets, by the whole month (no pockets on, or "Just the month"), or by the vacation. */
export function freeMode(d: Data, c: Ctx): 'pockets' | 'month' | 'trip' {
  if (vacationNow(d, c.today)) return 'trip';
  return d.settings.noPockets || !livePockets(d).length ? 'month' : 'pockets';
}

export interface FreeView {
  kind: 'month' | 'trip'; from: string; to: string;
  /** Month: income. Trip: the vacation budget. */
  income: number;
  /** Month: bills and subscriptions due this month (paid or not). Trip: 0. */
  bills: number; billsLeft: number;
  budget: number; spent: number; left: number; daysLeft: number;
  today: { budget: number; spent: number; left: number };
  /** This week (Mon–Sun, cut at the month's or the vacation's edges). */
  week: { budget: number; spent: number; left: number; from: string; to: string; daysLeft: number };
}

/**
 * What's free to spend. Month: income − this month's bills − what you spent (bills you paid are left out of spent,
 * they're already in bills). Trip: the vacation budget − what you spent during it.
 * "Today" spreads what's left evenly over the days left, today included. "Week" does the same at the start of the week:
 * what was left then, times the week's share of the days left. Spending less one week leaves more for the next ones.
 */
export function freeView(d: Data, c: Ctx): FreeView {
  const v = vacationNow(d, c.today);
  const from = v ? v.from : c.month + '-01', to = v ? v.to : lastOfMonth(c.today);
  // Expenses created by a scheduled bill carry its ruleId; they're counted in `bills` instead (unless that bill was deleted).
  const billIds = new Set(d.bills.map(b => b.id));
  const mine = myExpenses(d).filter(e => !(e.ruleId && billIds.has(e.ruleId)) && e.date >= from && e.date <= to);
  const spent = mine.reduce((a, e) => a + e.amt, 0);
  const spentToday = mine.filter(e => e.date === c.today).reduce((a, e) => a + e.amt, 0);
  let income = v ? v.amt : monthSummary(d, c).income, bills = 0, billsLeft = 0;
  if (!v) for (const b of d.bills) {
    if (b.kind === 'Income' || b.kind === 'CardPayment' || notMine(b)) continue;
    const due = dueDate(b, c.month), paid = b.paidMonths.includes(c.month);
    if (b.start && due < b.start && !paid) continue;
    // A paid bill counts what was really charged (a dollar bill's TRM may differ from today's).
    const charged = myExpenses(d).filter(e => e.ruleId === b.id && e.ruleMonth === c.month);
    const amt = paid && charged.length ? charged.reduce((a, e) => a + e.amt, 0) : approxLocal(d, b);
    bills += amt;
    if (!paid) billsLeft += amt;
  }
  const budget = income - bills, left = budget - spent;
  const daysLeft = Math.max(1, daysBetween(c.today, to) + 1);
  const todayBudget = Math.max(0, (left + spentToday) / daysLeft);
  const [w0, w1] = weekPart(c.today), wFrom = w0 < from ? from : w0, wTo = w1 > to ? to : w1;
  const spentBefore = mine.filter(e => e.date < wFrom).reduce((a, e) => a + e.amt, 0);
  const spentWeek = mine.filter(e => e.date >= wFrom && e.date <= wTo).reduce((a, e) => a + e.amt, 0);
  const weekBudget = Math.max(0, budget - spentBefore) * (daysBetween(wFrom, wTo) + 1) / (daysBetween(wFrom, to) + 1);
  return { kind: v ? 'trip' : 'month', from, to, income, bills, billsLeft, budget, spent, left, daysLeft,
    today: { budget: todayBudget, spent: spentToday, left: todayBudget - spentToday },
    week: { budget: weekBudget, spent: spentWeek, left: weekBudget - spentWeek, from: wFrom, to: wTo, daysLeft: daysBetween(c.today, wTo) + 1 } };
}
