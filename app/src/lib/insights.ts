// Numbers for the Insights screen: the week, month or year by category against what's usual, categories against last
// month at the same point, which weekdays cost most, top stores, and pockets against the month's time.
import type { Data, Expense } from './types';
import { addDays, ctxAt, daysInMonth, fmtDay, monthKey, prevMonthKey, type Ctx } from './dates';
import { catOf, livePockets, monthStats, myExpenses, weekdayOf } from './derive';
import { ADJUST_NOTE } from './adjust';

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const dayOf = (iso: string) => Number(iso.slice(8, 10));
/** Real spending: not a refund, and not a balance adjustment. */
export const counted = (e: Expense) => e.amt > 0 && e.sub !== ADJUST_NOTE;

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

export type PieMode = 'week' | 'month' | 'year';
/** The last day of the period next to the one `c` is in, for the arrows: a past one is seen whole, from its last day. */
export function stepPeriod(c: Ctx, mode: PieMode, by: -1 | 1): string {
  if (mode === 'week') { const d = addDays(by < 0 ? c.weekStart : c.weekEnd, by); return by < 0 ? d : ctxAt(d).weekEnd; }
  if (mode === 'year') return `${Number(c.today.slice(0, 4)) + by}-12-31`;
  const m = by < 0 ? prevMonthKey(c.month) : monthKey(addDays(`${c.month}-28`, 5)); return `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
}
/** Where a period starts, and how it's called when it isn't the current one: "Nov 23 – 29", "November", "2025". */
export const periodStart = (c: Ctx, mode: PieMode) => (mode === 'week' ? c.weekStart : mode === 'month' ? `${c.month}-01` : `${c.today.slice(0, 4)}-01-01`);
export const weekName = (c: Ctx) => `${fmtDay(c.weekStart, { day: 'numeric', month: 'short' })} – ${fmtDay(c.weekEnd, { day: 'numeric', month: 'short' })}`;
/** `usual` and `usualN`: money and purchases by this point in a normal period (null with nothing to compare). */
export interface PieRow { name: string; sum: number; n: number; usual: number | null; usualN: number | null }
export interface CatPie { from: string; to: string; rows: PieRow[]; /** The category you'd normally have spent the most on by now, with nothing yet. */ missing: PieRow | null; total: number; usual: number | null; /** How many earlier periods the usual comes from. */ periods: number }

/**
 * What the week, month or year has cost so far, by category, against what's usual by the same day: the average of the
 * last 4 weeks or 3 months, or last year. An earlier period counts only if you were already using Pockets when it
 * started (give or take a few days in a month, a month in a year) and spent something in it, so time without notes
 * doesn't make "usual" look cheap.
 */
export function catPie(d: Data, c: Ctx, mode: PieMode): CatPie {
  const mine = myExpenses(d).filter(counted), to = c.today, y = Number(to.slice(0, 4));
  const from = mode === 'week' ? c.weekStart : mode === 'month' ? c.month + '-01' : `${y}-01-01`;
  // Each earlier period: where it starts, the same point as today, and its end.
  const past: { from: string; to: string; end: string }[] = [];
  if (mode === 'week') for (let k = 1; k <= 4; k++) past.push({ from: addDays(from, -7 * k), to: addDays(to, -7 * k), end: addDays(c.weekEnd, -7 * k) });
  else if (mode === 'month') {
    // On the month's last day the others count whole: a bill paid on the 31st isn't lost in a 30-day month.
    const day = dayOf(to), last = day === daysInMonth(c.month);
    for (let k = 0, m = prevMonthKey(c.month); k < 3; k++, m = prevMonthKey(m)) {
      const len = daysInMonth(m), at = (n: number) => `${m}-${String(n).padStart(2, '0')}`;
      past.push({ from: at(1), to: at(last ? len : Math.min(day, len)), end: at(len) });
    }
  } else past.push({ from: `${y - 1}-01-01`, to: `${y - 1}${to.slice(4)}`, end: `${y - 1}-12-31` });

  const first = mine.reduce((m, e) => (e.date < m ? e.date : m), to);
  const grace = { week: 0, month: 3, year: 31 }[mode];
  const used = past.filter(p => first <= addDays(p.from, grace) && first <= p.to && mine.some(e => e.date >= p.from && e.date <= p.end));
  const now = new Map<string, { sum: number; n: number }>(), before = new Map<string, { sum: number; n: number }>();
  const add = (m: typeof now, e: Expense) => { const k = catOf(e)[0], t = m.get(k) ?? { sum: 0, n: 0 }; t.sum += e.amt; t.n++; m.set(k, t); };
  for (const e of mine) {
    if (e.date >= from && e.date <= to) add(now, e);
    else if (used.some(p => e.date >= p.from && e.date <= p.to)) add(before, e);
  }
  const k = used.length, rows = [...now].map(([name, t]) => ({ name, ...t, usual: k ? (before.get(name)?.sum ?? 0) / k : null, usualN: k ? (before.get(name)?.n ?? 0) / k : null }));
  const missing = [...before].filter(([name, t]) => !now.has(name) && Math.round(t.n / k) >= 1).sort((a, b) => b[1].sum - a[1].sum)[0];
  return { from, to, missing: missing ? { name: missing[0], sum: 0, n: 0, usual: missing[1].sum / k, usualN: missing[1].n / k } : null, rows: rows.sort((a, b) => b.sum - a.sum), total: sum(rows.map(r => r.sum)), usual: k ? sum([...before.values()].map(t => t.sum)) / k : null, periods: k };
}

export interface SpendBar { /** The day, or the month in a year. */ key: string; sum: number; n: number; now: boolean; future: boolean }
/** The pie's money over time: a bar per day of the week or month, or per month of the year. Adds up to the pie's total. */
export function spendBars(d: Data, c: Ctx, mode: PieMode): SpendBar[] {
  const y = c.month.slice(0, 4), two = (n: number) => String(n).padStart(2, '0'), keys: string[] = [];
  if (mode === 'week') for (let k = c.weekStart; k <= c.weekEnd; k = addDays(k, 1)) keys.push(k);
  else for (let i = 1, n = mode === 'month' ? daysInMonth(c.month) : 12; i <= n; i++) keys.push(mode === 'month' ? `${c.month}-${two(i)}` : `${y}-${two(i)}`);
  const at = mode === 'year' ? c.month : c.today, m = new Map(keys.map(k => [k, { sum: 0, n: 0 }]));
  for (const e of myExpenses(d)) {
    const t = counted(e) && e.date <= c.today ? m.get(mode === 'year' ? monthKey(e.date) : e.date) : undefined;
    if (t) { t.sum += e.amt; t.n++; }
  }
  return keys.map(key => ({ key, ...m.get(key)!, now: key === at, future: key > at }));
}

/** More or less than usual, or null when it's about the same (under 5%) or there's nothing to compare. */
export const offUsual = (r: { sum: number; usual: number | null }) => (r.usual == null || Math.abs(r.sum - r.usual) < Math.max(1, r.usual * 0.05) ? null : r.sum - r.usual);
