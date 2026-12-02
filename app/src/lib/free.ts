import type { Data } from './types';
import { daysBetween, lastOfMonth, weekPart, type Ctx } from './dates';
import { livePockets, myAccounts, myExpenses } from './derive';
import { approxLocal, dueDate, notMine } from './schedule';
import { debtsOf, isOpen, leftOf } from './debts';
import { cardCycle } from './cards';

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

/**
 * One line of the month's free-money summary: an account, a person who owes you, a card, a bill still to pay, or a person
 * you owe. `amt` is signed (+ you have it, − it will leave), `due` is when (card pay-by day, bill due day, debt due date).
 * Off lines (settings.freeOff, by `key`) are shown but don't count.
 */
export interface FreePart { key: string; kind: 'acct' | 'owed' | 'card' | 'bill' | 'iowe'; ref: string; name: string; amt: number; due?: string; on: boolean }

export interface FreeView {
  kind: 'month' | 'trip'; from: string; to: string;
  /** Trip: the vacation budget. Month: 0 (a month starts from what you have, not from income). */
  income: number;
  /** Month: what's in your own bank, savings and cash accounts today, and what your own cards owe today. Trip: 0. */
  cash: number; cards: number;
  /** Month: each line of the summary, signed (+ money you have, − money that will leave), and whether it counts. Trip: none. */
  parts: FreePart[];
  /** Month: bills and subscriptions due this month (paid or not), and the part still to pay. Trip: 0. */
  bills: number; billsLeft: number;
  budget: number; spent: number; left: number; daysLeft: number;
  today: { budget: number; spent: number; left: number };
  /** This week (Mon–Sun, cut at the month's or the vacation's edges). */
  week: { budget: number; spent: number; left: number; from: string; to: string; daysLeft: number };
}

/**
 * What's free to spend. Month: what's in your accounts today − what your cards owe − this month's bills still to pay
 * − what you owe people + what people owe you; any of those lines can be switched off (settings.freeOff).
 * Spending is already in those balances (out of an account, or onto a card), so it isn't taken off again; `spent` is
 * shown, and `budget` (free + spent) is what you had for the month. Trip: the vacation budget − what you spent during it.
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
  const accts = v ? [] : myAccounts(d);
  const cash = accts.filter(a => a.type !== 'card').reduce((x, a) => x + a.bal, 0);
  const cards = accts.filter(a => a.type === 'card').reduce((x, a) => x + Math.max(0, a.bal), 0);
  const income = v ? v.amt : 0;
  let bills = 0, billsLeft = 0;
  const unpaid: { id: string; name: string; amt: number; due: string }[] = [];
  if (!v) for (const b of d.bills) {
    if (b.kind === 'Income' || b.kind === 'CardPayment' || notMine(b)) continue;
    const due = dueDate(b, c.month), paid = b.paidMonths.includes(c.month);
    if (b.start && due < b.start && !paid) continue;
    // A paid bill counts what was really charged (a dollar bill's TRM may differ from today's).
    const charged = myExpenses(d).filter(e => e.ruleId === b.id && e.ruleMonth === c.month);
    const amt = paid && charged.length ? charged.reduce((a, e) => a + e.amt, 0) : approxLocal(d, b);
    bills += amt;
    if (!paid) { billsLeft += amt; unpaid.push({ id: b.id, name: b.name, amt, due }); }
  }
  const off = new Set(d.settings.freeOff ?? []), open = debtsOf(d).filter(isOpen);
  const debt = (dir: 'owed' | 'owe') => open.filter(x => x.dir === dir).map(x => ({ key: 'debt:' + x.id, kind: dir === 'owed' ? 'owed' as const : 'iowe' as const, ref: x.id, name: x.name, amt: dir === 'owed' ? leftOf(x) : -leftOf(x), due: x.due }));
  const parts: FreePart[] = v ? [] : [
    ...accts.filter(a => a.type !== 'card').map(a => ({ key: 'acct:' + a.id, kind: 'acct' as const, ref: a.id, name: a.name, amt: a.bal })),
    ...debt('owed'),
    ...accts.filter(a => a.type === 'card' && a.bal > 0.004).map(a => ({ key: 'acct:' + a.id, kind: 'card' as const, ref: a.id, name: a.name, amt: -a.bal, due: cardCycle(d, a, c.today).due ?? undefined })),
    ...unpaid.sort((a, b) => (a.due < b.due ? -1 : 1)).map(b => ({ key: 'bill:' + b.id, kind: 'bill' as const, ref: b.id, name: b.name, amt: -b.amt, due: b.due })),
    ...debt('owe')
  ].map(x => ({ ...x, on: !off.has(x.key) }));
  const left = v ? income - spent : parts.filter(x => x.on).reduce((a, x) => a + x.amt, 0), budget = left + spent;
  const daysLeft = Math.max(1, daysBetween(c.today, to) + 1);
  const todayBudget = Math.max(0, (left + spentToday) / daysLeft);
  const [w0, w1] = weekPart(c.today), wFrom = w0 < from ? from : w0, wTo = w1 > to ? to : w1;
  const spentBefore = mine.filter(e => e.date < wFrom).reduce((a, e) => a + e.amt, 0);
  const spentWeek = mine.filter(e => e.date >= wFrom && e.date <= wTo).reduce((a, e) => a + e.amt, 0);
  const weekBudget = Math.max(0, budget - spentBefore) * (daysBetween(wFrom, wTo) + 1) / (daysBetween(wFrom, to) + 1);
  return { kind: v ? 'trip' : 'month', from, to, income, cash, cards, parts, bills, billsLeft, budget, spent, left, daysLeft,
    today: { budget: todayBudget, spent: spentToday, left: todayBudget - spentToday },
    week: { budget: weekBudget, spent: spentWeek, left: weekBudget - spentWeek, from: wFrom, to: wTo, daysLeft: daysBetween(c.today, wTo) + 1 } };
}

/** Switches one line of the month's summary on or off. */
export const toggleFreePart = (d: Data, key: string): Partial<Data> => {
  const off = d.settings.freeOff ?? [];
  return { settings: { ...d.settings, freeOff: off.includes(key) ? off.filter(k => k !== key) : [...off, key] } };
};
