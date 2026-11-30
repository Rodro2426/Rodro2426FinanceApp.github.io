// The month change: at the start of a month (or any day, from Budget) you say what comes in this month,
// see last month's recap, see what you owe this month, and set each pocket's amount for the month with sliders.
import type { Data } from './types';
import { addDays, ctxAt, daysInMonth, monthKey, type Ctx } from './dates';
import { monthPlanOf, monthStats, num, periodsInMonth, isMonthly } from './derive';
import { largestRemainder, unitsFor } from './split';
import { baseIncome, setMonthIncome, withIncome } from './salary';
import { cardCycle } from './cards';
import { debtsOf, isOpen, leftOf } from './debts';
import { currentStreak } from './achievements';
import { pocketToSpend } from './plan';

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const whole = (d: Data, n: number) => { const u = unitsFor(d.settings.currency); return Math.round(n * u) / u; };
export const prevMonth = (month: string) => monthKey(addDays(month + '-01', -1));
const lastDay = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;

/** Show it on its own: the month hasn't been done yet, it's early in the month, and the app was already used last month. */
export function needsMonthChange(d: Data, today: string): boolean {
  const month = monthKey(today);
  if (!d.pockets.length || d.settings.monthChange === month || Number(today.slice(8)) > 10) return false;
  return d.expenses.some(e => e.date < month + '-01');
}

export interface Recap { month: string; left: number; streak: number; best: string | null }
/** Last month in three numbers: what was left in the pockets (negative = overspent), the streak, and the pocket that kept the biggest share. */
export function recapOf(d: Data, today: string): Recap {
  const month = prevMonth(monthKey(today)), c = ctxAt(lastDay(month));
  const stats = d.pockets.map(p => ({ p, s: monthStats(d, p.id, c) }));
  const left = whole(d, sum(stats.map(x => x.s.left)));
  const ranked = stats.filter(x => x.s.budget > 0 && x.s.left >= 0).sort((a, b) => b.s.left / b.s.budget - a.s.left / a.s.budget);
  return { month, left, streak: currentStreak(d, today), best: ranked[0]?.p.name ?? null };
}

export interface DueItem { id: string; name: string; amt: number; due: string | null }
/** What you have to pay this month: card statements due by the month's end, and money you owe people (due this month or with no date). */
export function dueThisMonth(d: Data, today: string): DueItem[] {
  const end = lastDay(monthKey(today)), out: DueItem[] = [];
  for (const a of d.accounts) {
    if (a.type !== 'card' || a.notMine) continue;
    const cy = cardCycle(d, a, today);
    if (cy.statement > 0.004 && (!cy.due || cy.due <= end)) out.push({ id: a.id, name: a.name, amt: cy.statement, due: cy.due });
  }
  for (const x of debtsOf(d).filter(isOpen)) if (x.dir === 'owe' && (!x.due || x.due <= end)) out.push({ id: x.id, name: x.name, amt: leftOf(x), due: x.due ?? null });
  return out;
}

/** Each pocket's money for the whole month as it is now. */
export const monthAmounts = (d: Data, c: Ctx) => Object.fromEntries(d.pockets.map(p => [p.id, whole(d, monthPlanOf(p, c))]));

/**
 * A plan that leaves `reserve` out of the pockets (to pay what you owe): if the pockets take more than the income
 * minus the reserve, every pocket gives up part of the difference in proportion to its size.
 */
export function recommend(d: Data, income: number, amounts: Record<string, number>, reserve: number): Record<string, number> {
  const ids = Object.keys(amounts), total = sum(ids.map(k => amounts[k])), cut = whole(d, total - Math.max(0, income - reserve));
  if (cut <= 0 || total <= 0) return { ...amounts };
  const parts = largestRemainder(Math.min(cut, total), ids.map(k => amounts[k]), unitsFor(d.settings.currency));
  return Object.fromEntries(ids.map((k, i) => [k, whole(d, amounts[k] - parts[i])]));
}

export interface MonthChange { income: number; /** The income from now on, not only this month. */ normal: boolean; /** New month amounts per pocket; missing = pockets stay as they are. */ amounts?: Record<string, number> }
/** Saves the month: this month's income, each pocket's amount (from this month on), and that the month change was done. */
export function applyMonthChange(d: Data, c: Ctx, x: MonthChange): Partial<Data> {
  const income = whole(d, x.income);
  let cur: Data = d;
  if (x.normal) cur = { ...cur, ...withIncome(cur, String(income)) };
  // Keep what was already set for the month (the day it came in, "came in different" adjustments); only the amount changes.
  // A pocket given a new amount drops its adjustment: the chosen amount is already the whole month (it would count twice).
  const old = cur.monthIncome?.[c.month];
  const adj = Object.fromEntries(Object.entries(old?.adj ?? {}).filter(([k]) => x.amounts?.[k] === undefined));
  const keep = Object.keys(adj).length > 0;
  cur = { ...cur, ...setMonthIncome(cur, c.month, income === num(cur.incomeStr) && !keep ? undefined : income, adj, old?.from) };
  const pockets = !x.amounts ? cur.pockets : cur.pockets.map(p => {
    const v = x.amounts![p.id];
    if (v === undefined || v === whole(d, monthPlanOf(p, c))) return p;
    // A first-period amount from this month would be subtracted again from the new amount: the chosen amount is the whole month.
    const np = p.start && monthKey(p.start.from) === c.month && !p.start.until ? { ...p, start: undefined } : p;
    if (isMonthly(p)) return { ...np, weeklyStr: String(whole(d, v)) };
    // Stored per period, like a pocket whose amount is typed per month; a weekly one tries nearby amounts so the month lands closest to the choice.
    const n = periodsInMonth(p, c.month), base = Math.round(v / n);
    let best = base;
    for (let w = base - 3; w <= base + 3; w++) if (w >= 0 && Math.abs(monthPlanOf({ ...np, weeklyStr: String(w) }, c) - v) < Math.abs(monthPlanOf({ ...np, weeklyStr: String(best) }, c) - v)) best = w;
    return { ...np, weeklyStr: String(unitsFor(d.settings.currency) === 1 ? best : whole(d, v / n)), perMonth: true };
  });
  return { incomeStr: cur.incomeStr, bills: cur.bills, monthIncome: cur.monthIncome, incomes: cur.incomes, accounts: cur.accounts, pockets, settings: { ...cur.settings, monthChange: c.month } };
}

/** What a month amount means per day and per week, to help pick it. */
export function perDayWeek(d: Data, amt: number, month: string, days = daysInMonth(month)) {
  const day = amt / Math.max(1, days);
  return { day: whole(d, day), week: whole(d, day * 7) };
}

/** A slider step that suits the income: 10.000 for a few millions of pesos, 10 for a few thousand dollars. */
export const sliderStep = (income: number) => Math.max(1, 10 ** Math.floor(Math.log10(Math.max(1, income) / 200)));

/** This month's income to start from: what was set for the month, or the normal income. */
export const startIncome = (d: Data, month: string) => baseIncome(d, month);

/* ---------------- Any day of the month (opened from Budget) ---------------- */

/** All the money you have today: bank, savings and cash accounts that are yours (cards are debts, listed apart). */
export const moneyToDate = (d: Data) => whole(d, sum(d.accounts.filter(a => a.type !== 'card' && !a.notMine).map(a => a.bal)));

export interface Owed extends DueItem { card: boolean; /** Cards: what has to be paid by `due` (the statement); the rest goes on the next one. */ statement?: number }
/** Everything you owe today, soonest first: each card's whole balance (with its next payment) and money owed to people. */
export function allDebts(d: Data, today: string): Owed[] {
  const out: Owed[] = [];
  for (const a of d.accounts) {
    if (a.type !== 'card' || a.notMine || !(a.bal > 0.004)) continue;
    const cy = cardCycle(d, a, today);
    out.push({ id: a.id, name: a.name, amt: whole(d, a.bal), due: cy.due, card: true, statement: cy.statement });
  }
  for (const x of debtsOf(d).filter(isOpen)) if (x.dir === 'owe') out.push({ id: x.id, name: x.name, amt: leftOf(x), due: x.due ?? null, card: false });
  return out.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}

/** What each pocket still has to spend this month (from today to the month's end). */
export const remainingAmounts = (d: Data, c: Ctx) => Object.fromEntries(d.pockets.map(p => [p.id, whole(d, pocketToSpend(d, p.id, c))]));

/**
 * Changes what's left in each pocket for the rest of this month only: the difference goes into the month's
 * adjustments from today's period on (like "This month was different"), so next month is back to normal.
 * `left` is the new amount left per pocket, `before` what it was.
 */
export function applyRestOfMonth(d: Data, c: Ctx, left: Record<string, number>, before: Record<string, number>): Partial<Data> {
  const old = d.monthIncome?.[c.month];
  const adj = { ...(old?.adj ?? {}) };
  for (const [id, v] of Object.entries(left)) { const dv = whole(d, v - (before[id] ?? 0)); if (dv) adj[id] = whole(d, (adj[id] ?? 0) + dv); if (adj[id] === 0) delete adj[id]; }
  // shortcut: an older adjustment this month is spread again from today with the new one, so its past weeks shift a little; fine while a month has one change, revisit if people adjust several times a month.
  const base = baseIncome(d, c.month), keep = Object.keys(adj).length > 0 || base !== num(d.incomeStr);
  const p = setMonthIncome(d, c.month, keep ? base : undefined, adj, c.today);
  return { ...p, settings: { ...d.settings, monthChange: c.month } };
}

/** Days from today to the end of the month, today included. */
export const daysLeft = (today: string) => daysInMonth(monthKey(today)) - Number(today.slice(8)) + 1;
