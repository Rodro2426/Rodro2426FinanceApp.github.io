// Numbers for the Insights screen: how the month is going against last month and the plan, categories against last
// month at the same point, which weekdays cost most, top stores, pockets against the month's time, and the week day by day.
import type { Data, Expense } from './types';
import { addDays, daysBetween, daysInMonth, monthKey, prevMonthKey, weekStart, type Ctx } from './dates';
import { catOf, livePockets, monthStats, myExpenses, weekShare, weekdayOf } from './derive';
import { monthSummary } from './plan';
import { monthFixed } from './bills';
import { ADJUST_NOTE } from './adjust';

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const counted = (e: Expense) => e.amt > 0 && e.sub !== ADJUST_NOTE;

/** What was spent on each day of a month (index 0 is the 1st). */
export function spendByDay(d: Data, month: string): number[] {
  const out = new Array(daysInMonth(month)).fill(0);
  for (const e of myExpenses(d)) if (monthKey(e.date) === month && counted(e)) out[dayOf(e.date) - 1] += e.amt;
  return out;
}
const running = (xs: number[]) => { let a = 0; return xs.map(x => (a += x)); };

export interface MonthPace {
  days: number; today: number;
  /** Spent so far, added up day by day (up to today). */ cum: number[];
  /** Last month, added up day by day (all of it). */ last: number[];
  /** What the month is planned to cost: pockets plus fixed bills and subscriptions. */ plan: number;
  spent: number; lastSame: number; planToday: number;
  /** At this pace, the month ends near this (null in the first days, too early to say). */ projected: number | null;
  hasLast: boolean;
}

export function monthPace(d: Data, c: Ctx): MonthPace {
  const days = daysInMonth(c.month), today = dayOf(c.today);
  const cum = running(spendByDay(d, c.month)).slice(0, today);
  const prev = prevMonthKey(c.month), last = running(spendByDay(d, prev));
  const fixed = monthFixed(d, c).groups.filter(g => g.kind === 'Bill' || g.kind === 'Subscription').reduce((a, g) => a + g.total, 0);
  const plan = Math.max(0, monthSummary(d, c).plan) + fixed;
  const spent = cum[today - 1] ?? 0;
  const lastSame = last[Math.min(today, last.length) - 1] ?? 0;
  return { days, today, cum, last, plan, spent, lastSame, planToday: plan * today / days, projected: today >= 5 ? Math.round(spent / today * days) : null, hasLast: (last[last.length - 1] ?? 0) > 0 };
}

export interface CatDelta { name: string; sum: number; prev: number; /** Change against last month at the same day, null when last month had none. */ pct: number | null }
/** This month's categories, biggest first, each against last month up to the same day. */
export function catDeltas(d: Data, c: Ctx): CatDelta[] {
  const prev = prevMonthKey(c.month), cut = Math.min(dayOf(c.today), daysInMonth(prev));
  const now = new Map<string, number>(), before = new Map<string, number>();
  for (const e of myExpenses(d)) {
    if (!counted(e)) continue;
    const k = catOf(e)[0];
    if (monthKey(e.date) === c.month && e.date <= c.today) now.set(k, (now.get(k) ?? 0) + e.amt);
    else if (monthKey(e.date) === prev && dayOf(e.date) <= cut) before.set(k, (before.get(k) ?? 0) + e.amt);
  }
  return [...now.entries()].map(([name, s]) => { const p = before.get(name) ?? 0; return { name, sum: s, prev: p, pct: p > 0 ? (s - p) / p : null }; })
    .sort((a, b) => b.sum - a.sum);
}

/** Average spent on each weekday (Monday first) over the last 12 weeks, or since your first expense if that's later. */
export function weekdayAverages(d: Data, c: Ctx): { avg: number[]; weeks: number } {
  const mine = myExpenses(d).filter(counted);
  const first = mine.reduce((m, e) => (e.date < m ? e.date : m), c.today);
  let from = addDays(c.today, -83); if (first > from) from = first;
  const total = new Array(7).fill(0), n = new Array(7).fill(0);
  for (let x = from; x <= c.today; x = addDays(x, 1)) n[weekdayOf(x)]++;
  for (const e of mine) if (e.date >= from && e.date <= c.today) total[weekdayOf(e.date)] += e.amt;
  return { avg: total.map((t, i) => (n[i] ? t / n[i] : 0)), weeks: Math.floor(sum(n) / 7) };
}

/** Where the month's money went by store (the expense's name), biggest first. */
export function topStores(d: Data, c: Ctx, n = 3): { name: string; n: number; sum: number }[] {
  const m = new Map<string, { name: string; n: number; sum: number; ts: number }>();
  for (const e of myExpenses(d)) {
    if (monthKey(e.date) !== c.month || !counted(e)) continue;
    const name = (e.note || '').trim(); if (!name) continue;
    const k = name.toLowerCase(), x = m.get(k) ?? { name, n: 0, sum: 0, ts: 0 };
    x.n++; x.sum += e.amt; if (e.ts > x.ts) { x.ts = e.ts; x.name = name; }
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.sum - a.sum).slice(0, n).map(({ name, n, sum }) => ({ name, n, sum }));
}

export interface PocketPace { id: string; name: string; hue: number; budget: number; spent: number; /** spent / budget */ used: number; state: 'fast' | 'ok' | 'slow' }
/** Each pocket's month: how much of it is used against how much of the month has gone (`time`). */
export function pocketPace(d: Data, c: Ctx): { time: number; rows: PocketPace[] } {
  const time = dayOf(c.today) / daysInMonth(c.month);
  const rows = livePockets(d).map(p => {
    const s = monthStats(d, p.id, c), used = s.budget > 0 ? s.spent / s.budget : 0;
    return { id: p.id, name: p.name, hue: p.hue, budget: s.budget, spent: s.spent, used, state: (used > time + 0.15 ? 'fast' : used < time - 0.15 ? 'slow' : 'ok') as PocketPace['state'] };
  }).filter(r => r.budget > 0);
  return { time, rows };
}

export interface WeekView { days: string[]; spent: number[]; budget: number; perDay: number; total: number; lastSame: number; todayIdx: number; /** Days of this week's budget still ahead, today included (a week cut by a month's end is shorter than 7). */ daysLeft: number }
/** This week (Monday to Sunday) day by day, counting what the pockets spent, against their budget for the week.
 *  A week cut by the month's end only has its own days' budget: Mon Nov 30 is a 1-day week, Tue Dec 1 starts a 6-day one. */
export function weekView(d: Data, c: Ctx): WeekView {
  const live = new Set(livePockets(d).map(p => p.id));
  const mon = weekStart(c.today), days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const mine = myExpenses(d).filter(e => live.has(e.p) && counted(e));
  const inPart = (x: string) => x >= c.weekStart && x <= c.weekEnd;
  const spent = days.map(x => sum(mine.filter(e => e.date === x).map(e => e.amt)));
  const budget = sum(livePockets(d).map(p => weekShare(d, p.id, c).budget));
  const todayIdx = Math.max(0, days.indexOf(c.today)), partDays = daysBetween(c.weekStart, c.weekEnd) + 1;
  const lastFrom = addDays(mon, -7), lastTo = addDays(lastFrom, todayIdx);
  const lastSame = sum(mine.filter(e => e.date >= lastFrom && e.date <= lastTo).map(e => e.amt));
  return { days, spent, budget, perDay: budget / partDays, total: sum(spent.filter((_, i) => inPart(days[i]) && i <= todayIdx)), lastSame, todayIdx, daysLeft: daysBetween(c.today, c.weekEnd) + 1 };
}
