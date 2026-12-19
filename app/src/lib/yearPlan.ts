// The year at a glance (Insights → Year): what really came in and went out in the months that passed, and what the plan
// says for the months ahead. The plan of a month is its pockets' month budgets plus the scheduled bills that fall in it
// outside a pocket (a bill tied to a pocket is already part of that pocket's budget); planned income is the monthly
// income plus scheduled income that isn't the salary (a bonus in June, freelance work).
import type { Bill, Data, Expense, Income } from './types';
import { ctxAt, monthKey } from './dates';
import { catOf, livePockets, monthPlanOf, myExpenses } from './derive';
import { approxLocal, dueDate, notMine, offIn } from './schedule';
import { baseIncome } from './salary';
import { isAdjustment } from './plan';
import { yearAmt } from './schedule';

const pad = (n: number) => String(n).padStart(2, '0');
export const monthsOf = (year: string) => Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);
const spends = (b: Bill) => b.kind === 'Bill' || b.kind === 'Subscription';
/** A bill or subscription of yours that falls in month `m` (and had started by then). */
const fallsIn = (b: Bill, m: string) => spends(b) && !notMine(b) && !offIn(b, m) && (!b.start || dueDate(b, m) >= b.start || b.paidMonths.includes(m));
const isAdjustExp = (e: Expense) => e.sub === 'Balance adjustment';
const realOut = (d: Data, m: string) => myExpenses(d).filter(e => !isAdjustExp(e) && monthKey(e.date) === m);
const realIn = (d: Data, m: string) => d.incomes.filter(t => !isAdjustment(t) && monthKey(t.date) === m);

/** What the plan spends in month `m`: the pockets' budgets plus bills outside a pocket. */
export function planOut(d: Data, m: string) {
  const c = ctxAt(`${m}-15`), live = new Set(livePockets(d).map(p => p.id));
  return livePockets(d).reduce((a, p) => a + monthPlanOf(p, c), 0)
    + d.bills.filter(b => fallsIn(b, m) && !(b.pocket && live.has(b.pocket))).reduce((a, b) => a + approxLocal(d, b, m), 0);
}
/** What the plan expects to come in during month `m`. */
export function planIn(d: Data, m: string) {
  return baseIncome(d, m) + d.bills.filter(b => b.kind === 'Income' && !b.salary && !offIn(b, m) && !d.accounts.some(a => a.id === b.acct && a.notMine)).reduce((a, b) => a + approxLocal(d, b, m), 0);
}

export interface YearMonth { month: string; past: boolean; now: boolean; inReal: number; outReal: number; inPlan: number; outPlan: number }
/** The 12 months of `year`, as of `today`. */
export function yearMonths(d: Data, year: string, today: string): YearMonth[] {
  const cur = monthKey(today);
  return monthsOf(year).map(m => ({
    month: m, past: m < cur, now: m === cur,
    inReal: realIn(d, m).reduce((a, t) => a + t.amt, 0), outReal: realOut(d, m).reduce((a, e) => a + e.amt, 0),
    inPlan: planIn(d, m), outPlan: planOut(d, m)
  }));
}
/** Money left for the year: what came in minus what went out so far, plus the plan for what's still ahead (this month
 *  counts whichever is bigger, what already happened or the plan). */
export function leftForYear(ms: YearMonth[]) {
  return ms.reduce((a, x) => a + (x.past ? x.inReal - x.outReal : x.now ? Math.max(x.inReal, x.inPlan) - Math.max(x.outReal, x.outPlan) : x.inPlan - x.outPlan), 0);
}

export interface Cell { v: number; future: boolean; over: boolean; /** The plan for that month. */ plan: number }
export interface Row { name: string; cells: Cell[]; total: number; setAside?: boolean }
export interface Group { id: string; name: string; hue: number; income?: boolean; rows: Row[]; total?: Row }

/** The year table: income, then each pocket and Fixed & other, a row per category (or saving goal), past months real and
 *  months ahead planned (from scheduled items; a pocket's total row from its budget). */
export function yearTable(d: Data, year: string, today: string): Group[] {
  const months = monthsOf(year), cur = monthKey(today), live = livePockets(d);
  const future = (m: string) => m > cur;
  const row = (name: string, real: (m: string) => number, plan: (m: string) => number, overCheck = false): Row => {
    const cells = months.map(m => {
      const f = future(m), r = real(m), p = plan(m), v = f ? p : r;
      return { v, plan: p, future: f, over: !f && overCheck && p > 0 && r > p * 1.05 + 0.5 };
    });
    return { name, cells, total: cells.reduce((a, c) => a + c.v, 0) };
  };
  const exps = myExpenses(d).filter(e => !isAdjustExp(e) && monthKey(e.date).startsWith(year));
  const groups: Group[] = [];

  // Income: the monthly income, each scheduled income, and other money that came in.
  const incs = d.incomes.filter(t => !isAdjustment(t) && monthKey(t.date).startsWith(year));
  const incName = (t: Income) => (t.ruleId ? d.bills.find(b => b.id === t.ruleId) : undefined);
  const salaryIds = new Set(d.bills.filter(b => b.salary).map(b => b.id));
  const sumIn = (m: string, f: (t: Income) => boolean) => incs.filter(t => monthKey(t.date) === m && f(t)).reduce((a, t) => a + t.amt, 0);
  const incomeRows: Row[] = [row('Monthly income', m => sumIn(m, t => !!t.ruleId && salaryIds.has(t.ruleId)), m => baseIncome(d, m))];
  for (const b of d.bills.filter(x => x.kind === 'Income' && !x.salary)) incomeRows.push(row(b.name, m => sumIn(m, t => t.ruleId === b.id), m => (offIn(b, m) ? 0 : approxLocal(d, b, m))));
  const other = row('Other income', m => sumIn(m, t => !incName(t)), () => 0);
  if (other.total > 0) incomeRows.push(other);
  const inRows = incomeRows.filter(r => r.total > 0);
  if (inRows.length) groups.push({ id: '_in', name: 'Income', hue: 150, income: true, rows: inRows });

  // Spending, by pocket and category; bills plan their category's months ahead.
  const pocketIds = new Set(live.map(p => p.id));
  const homeOf = (e: Expense) => (pocketIds.has(e.p) ? e.p : '');
  const billHome = (b: Bill) => (b.pocket && pocketIds.has(b.pocket) ? b.pocket : '');
  for (const g of [...live.map(p => ({ id: p.id, name: p.name, hue: p.hue })), { id: '', name: 'Fixed & other', hue: 260 }]) {
    const mine = exps.filter(e => homeOf(e) === g.id), bills = d.bills.filter(b => spends(b) && !notMine(b) && billHome(b) === g.id);
    const cats = [...new Set([...mine.map(e => catOf(e)[0]), ...bills.map(b => b.cat || 'Other')])];
    const planCat = (cat: string, m: string) => bills.filter(b => (b.cat || 'Other') === cat && fallsIn(b, m)).reduce((a, b) => a + approxLocal(d, b, m), 0);
    const rows = cats.map(cat => row(cat, m => mine.filter(e => catOf(e)[0] === cat && monthKey(e.date) === m).reduce((a, e) => a + e.amt, 0), m => planCat(cat, m), true)).filter(r => r.total > 0);
    // Money set aside for a bill of this group ("Save for this"), as its own green row.
    for (const goal of d.goals.filter(x => x.bill && bills.some(b => b.id === x.bill) && x.monthly)) {
      const r = row(`Saving for ${goal.name}`, m => ((goal.filled ?? []).includes(m) ? goal.monthly! : 0), m => goal.monthly!);
      if (r.total > 0) rows.push({ ...r, setAside: true });
    }
    if (!rows.length) continue;
    const pocket = live.find(p => p.id === g.id);
    const plan = (m: string) => (pocket ? monthPlanOf(pocket, ctxAt(`${m}-15`)) : bills.filter(b => fallsIn(b, m)).reduce((a, b) => a + approxLocal(d, b, m), 0));
    const total = row('Total', m => mine.filter(e => monthKey(e.date) === m).reduce((a, e) => a + e.amt, 0), plan, true);
    groups.push({ id: g.id || '_fixed', name: g.name, hue: g.hue, rows: rows.sort((a, b) => Number(!!a.setAside) - Number(!!b.setAside) || b.total - a.total), total });
  }
  return groups;
}

/** Bills that fall in some months only, in the next 12 months: when, how much, and what a goal already saved for each. */
export function comingUp(d: Data, today: string) {
  const out: { b: Bill; month: string; amt: number; saved: number }[] = [];
  const start = monthKey(today);
  for (let i = 0; i < 12; i++) {
    const [y, mo] = start.split('-').map(Number), t = mo - 1 + i, m = `${y + Math.floor(t / 12)}-${pad(t % 12 + 1)}`;
    for (const b of d.bills.filter(x => spends(x) && !notMine(x) && (x.months?.length || x.amts) && yearAmt(x) > 0)) {
      if (!fallsIn(b, m) || b.paidMonths.includes(m) || (m === start && dueDate(b, m) < today && b.paidMonths.includes(m))) continue;
      if (out.some(o => o.b.id === b.id)) continue;
      out.push({ b, month: m, amt: approxLocal(d, b, m), saved: Math.max(0, d.goals.find(g => g.bill === b.id)?.saved ?? 0) });
    }
  }
  return out;
}

/**
 * The plan against what really happened, up to today: the months that passed count whole, this month's plan only up to
 * `frac` (the share of the month gone by), so a month just started isn't "under plan". `expected` is the year if the
 * months ahead go by the plan (this month: whichever is bigger, real or plan).
 */
export function planVsReal(ms: YearMonth[], kind: 'out' | 'in', frac: number) {
  const real = (m: YearMonth) => (kind === 'out' ? m.outReal : m.inReal), plan = (m: YearMonth) => (kind === 'out' ? m.outPlan : m.inPlan);
  const done = ms.filter(m => m.past || m.now);
  const realToDate = done.reduce((a, m) => a + real(m), 0);
  const planToDate = done.reduce((a, m) => a + (m.now ? plan(m) * Math.max(0, Math.min(1, frac)) : plan(m)), 0);
  const yearPlan = ms.reduce((a, m) => a + plan(m), 0);
  const expected = ms.reduce((a, m) => a + (m.past ? real(m) : m.now ? Math.max(real(m), plan(m)) : plan(m)), 0);
  return { realToDate, planToDate, diff: realToDate - planToDate, yearPlan, expected };
}
