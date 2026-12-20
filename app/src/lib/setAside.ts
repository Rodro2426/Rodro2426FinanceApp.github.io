// "Save for this": a scheduled item that falls in some months only (the predial in February, the SOAT in March) gets a
// goal that sets aside a twelfth of its yearly cost every month, so the month it falls in isn't a shock. Setting aside
// works like adding money to a goal by hand (lib/goals.ts): money no pocket uses goes first, then the pockets make room
// for the rest of the month. Paying the item takes from the goal (applyOccurrence in lib/schedule.ts).
import type { Bill, Data, Goal } from './types';
import { ctxAt, monthKey, todayISO } from './dates';
import { saveToGoal } from './goals';
import { unitsFor } from './split';
import { uid } from './derive';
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
  const g = goalFor(d, b.id), monthly = monthlyFor(d, b), target = Math.round(Math.max(...(b.amts ?? [b.amt])) * rateOf(d, b));
  if (g) return { goals: d.goals.map(x => (x.id === g.id ? { ...x, name: b.name, monthly, target } : x)) };
  const goal: Goal = { id: uid('g'), name: b.name, saved: 0, target, months: 12, hue: b.hue, bill: b.id, monthly, filled: [] };
  return { goals: [...d.goals, goal] };
}

/** Stops saving for item `id`. A goal with nothing saved goes away; one with money stays as an ordinary goal. */
export function stopSaving(d: Data, id: string): Partial<Data> {
  const g = goalFor(d, id);
  if (!g) return {};
  if (!(g.saved > 0.004)) return { goals: d.goals.filter(x => x !== g) };
  const { bill: _b, monthly: _m, filled: _f, used: _u, ...plain } = g;
  return { goals: d.goals.map(x => (x === g ? plain : x)) };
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
