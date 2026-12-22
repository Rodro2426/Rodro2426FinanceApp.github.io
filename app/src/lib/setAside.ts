// "Save for this": a scheduled item that falls in some months only (the predial in February, the SOAT in March) gets a
// goal that sets aside a twelfth of its yearly cost every month, so the month it falls in isn't a shock. Setting aside
// works like adding money to a goal by hand (lib/goals.ts): money no pocket uses goes first, then the pockets make room
// for the rest of the month. Paying the item takes from the goal (applyOccurrence in lib/schedule.ts).
import type { Bill, Data, Goal } from './types';
import { ctxAt, monthKey, todayISO } from './dates';
import { saveToGoal } from './goals';
import { unitsFor } from './split';
import { moveMonth, uid } from './derive';
import { yearAmt } from './schedule';
import { isUsd, latestRate } from './trm';

/** In your currency: a dollar item's amounts are in dollars, but a goal saves in your own money. */
const rateOf = (d: Data, b: Bill) => (isUsd(b) ? latestRate(d) : 1);

/** An item worth saving for: it doesn't fall every month. */
export const lumpy = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment' && !b.salary && (!!b.months?.length && b.months.length < 12 || !!b.amts?.some(x => !(x > 0)));
/** A twelfth of what the item costs in a year, in whole units of the currency. */
export const monthlyFor = (d: Data, b: Bill) => { const u = unitsFor(d.settings.currency); return Math.ceil(yearAmt(b) * rateOf(d, b) / 12 * u) / u; };
export const goalFor = (d: Data, id: string) => d.goals.find(g => g.bill === id);

/** Starts saving for item `b` (or updates what's set aside each month if it already is). */
export function startSaving(d: Data, b: Bill): Partial<Data> {
  const g = goalFor(d, b.id), monthly = monthlyFor(d, b), u = unitsFor(d.settings.currency), target = Math.round(Math.max(...(b.amts ?? [b.amt])) * rateOf(d, b) * u) / u;
  if (g) return { goals: d.goals.map(x => (x.id === g.id ? { ...x, name: b.name, monthly, target } : x)) };
  const goal: Goal = { id: uid('g'), name: b.name, saved: 0, target, months: 12, hue: b.hue, bill: b.id, monthly, filled: [] };
  return { goals: [...d.goals, goal] };
}

/** What went into a goal in month `m`, less what was taken out (what it paid of its item isn't taken off, unless `put.out` says so). */
export function putIn(d: Data, g: Goal, m: string): number {
  const theirs = new Set(d.accounts.filter(a => a.notMine).map(a => a.id)), box = (id: string) => d.accounts.some(a => a.id === id && a.box && !a.notMine);
  // What really went into the goal's boxes from your accounts, less what came back out. It also catches money the goal
  // already had (made with some saved, or saved before `put` existed) that was only now moved into a box.
  // Money a box gave to pay a scheduled item isn't taken off: that bill already counts only what the goal didn't cover.
  const boxed = d.payments.filter(p => p.goal === g.id && !p.billPaid && monthKey(p.date) === m && !theirs.has(p.from) && !theirs.has(p.to))
    .reduce((a, p) => a + (box(p.to) && !box(p.from) ? p.amt : box(p.from) && !box(p.to) ? -p.amt : 0), 0);
  // `put` already counts what was saved through the goal (boxes included), so the larger of the two, never both.
  const put = g.put?.m === m ? g.put : undefined;
  return Math.max(put?.amt ?? 0, boxed) + d.moves.filter(x => x.to === g.id && moveMonth(x) === m).reduce((a, x) => a + x.amt, 0) - (put?.out ?? 0);
}
/** What a goal paid of item `id` in month `m`. */
export const goalPaid = (d: Data, id: string, m: string) => (goalFor(d, id)?.used?.[m] ?? 0) + (d.bills.find(b => b.id === id)?.goalPaid?.[m] ?? 0);

/** A goal lets go of its item: the item remembers what the goal paid. What was put in this month and already went out in a
 *  payment (the goal holds less than what was put in) wasn't saved: it counts as paid by you instead. */
function letGo(d: Data, g: Goal): { bills: Bill[]; goal: Goal } {
  const now = monthKey(todayISO()), paid = { ...g.used };
  let through = Math.max(0, putIn(d, g, now) - g.saved), took = 0;
  for (const m of Object.keys(paid)) {
    // A month's payment can be made in another month: what counts is when the money left.
    const e = d.expenses.find(x => x.ruleId === g.bill && x.ruleMonth === m);
    if ((e ? monthKey(e.date) : m) !== now) continue;
    const t = Math.min(through, paid[m]);
    paid[m] -= t; through -= t; took += t;
  }
  return { bills: d.bills.map(b => (b.id === g.bill && g.used ? { ...b, goalPaid: { ...b.goalPaid, ...paid } } : b)), goal: took > 0 ? { ...g, put: { m: now, amt: 0, ...(g.put?.m === now ? g.put : {}), out: (g.put?.m === now ? g.put.out ?? 0 : 0) + took } } : g };
}

/** Deletes a goal. */
export function removeGoal(d: Data, id: string): Partial<Data> {
  const g = d.goals.find(x => x.id === id);
  return g ? { goals: d.goals.filter(x => x !== g), bills: letGo(d, g).bills } : {};
}

/** Stops saving for item `id`. A goal with nothing saved goes away; one with money stays as an ordinary goal. */
export function stopSaving(d: Data, id: string): Partial<Data> {
  const g = goalFor(d, id);
  if (!g) return {};
  if (!(g.saved > 0.004)) return removeGoal(d, g.id);
  const { bills, goal } = letGo(d, g), { bill: _b, monthly: _m, filled: _f, used: _u, ...plain } = goal;
  return { goals: d.goals.map(x => (x === g ? plain : x)), bills };
}

/** Once a month, every goal that saves for an item sets aside its monthly amount, never past a year's cost. */
export function runSetAside(d: Data, today = todayISO()): Partial<Data> | null {
  const m = monthKey(today), c = ctxAt(today);
  let x = d;
  for (const g of d.goals) {
    if (!g.bill || !(g.monthly! > 0) || g.filled?.includes(m)) continue;
    const b = x.bills.find(y => y.id === g.bill);
    if (!b) continue;
    const now = x.goals.find(y => y.id === g.id)!, amt = Math.min(g.monthly!, Math.max(0, yearAmt(b) * rateOf(x, b) - now.saved));
    if (amt > 0) x = { ...x, ...saveToGoal(x, c, g.id, amt) };
    x = { ...x, goals: x.goals.map(y => (y.id === g.id ? { ...y, filled: [...(y.filled ?? []), m].slice(-24) } : y)) };
  }
  if (x === d) return null;
  return Object.fromEntries(Object.keys(x).filter(k => x[k as keyof Data] !== d[k as keyof Data]).map(k => [k, x[k as keyof Data]])) as Partial<Data>;
}
