import { getLang, tr } from './i18n';
import { codeOf, formatNumber, infoFor, infoOf, unitsOf } from './currency';
import type { Account, Data, Expense, FxOrig, Income, Move } from './types';
import { debtAcctLines } from './debts';
import { transferEffect } from './transfer';
import { POCKET_CAT } from './constants';
import { addDays, ctxAt, daysBetween, fmtDay, inRange, iso as isoOf, lastOfMonth, monthKey, parse, weekPart, weekParts, weekStart, type Ctx } from './dates';
import { getData } from './store';
import { ownCur } from './acctCur';
import { STARS, moneyHidden } from './privacy';
import { largestRemainder, unitsFor } from './split';

export const num = (s: unknown) => { const n = parseFloat(String(s ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
/** The app's currency: its code and how its amounts look. */
export const curCode = () => codeOf(getData().settings.currency);
export const curInfo = () => infoFor(getData().settings);
export const isCOP = () => curCode() === 'COP';
export const curSymbol = () => curInfo().symbol;
/** A plain number (a rate, a quantity) with your currency's separators, without zeros at the end: 9,25 with pesos, 9.25 with dollars. */
export const plainNum = (n: number, max = 0) => { const i = curInfo(), s = formatNumber(n, i, max); return (n < 0 && /[1-9]/.test(s) ? '-' : '') + (max ? s.replace(new RegExp(`\\${i.dec}?0+$`), '') : s); };
/** What a yearly rate is called: Colombia's "E.A." (efectivo anual), or just "a year" in the other currencies. */
export const rateUnit = () => (isCOP() ? '% E.A.' : '% a year');
export const yearRate = (n: number | undefined) => plainNum(n ?? 0, 2) + rateUnit();
/** Units per currency unit for splitting money: 1 without cents, 100 with them. */
export const moneyScale = () => unitsFor(getData().settings);
/** The same for shared trips: always the currency's own, never your Cents setting, so everyone in the trip sees the same shares. */
export const tripScale = () => unitsOf(getData().settings.currency);
const money = (n: number) => { const i = curInfo(); return i.symbol + (i.space ? ' ' : '') + formatNumber(n, i); };
/** Under half a cent (or half a peso) is nothing: no "−$0,00". */
const seen = (n: number) => (Math.abs(n) * moneyScale() < 0.5 ? 0 : n);
/** Takes off what adding cents leaves behind (−0,0000000001), so nothing at zero counts as over budget. */
export const noDust = (n: number) => Math.round(n * 1e4) / 1e4 + 0;
/** Like `fmt`, but never hidden by the eye (for notifications sent to friends). */
export function fmtPlain(n: number) {
  n = seen(n);
  const s = money(n);
  return n < 0 ? '−' + s : s;
}
export function fmt(n: number, sign?: boolean) {
  n = seen(n);
  if (moneyHidden()) return (n < 0 ? '−' : sign && n > 0 ? '+' : '') + curSymbol() + STARS;
  const s = money(n);
  return n < 0 ? '−' + s : sign && n > 0 ? '+' + s : s;
}
/** For tight spots that only compare (an arrow on a folder, the year table): the currency's own look, without the extra cents. */
export const fmtRound = (n: number) => (moneyHidden() || curInfo().decimals === infoOf(getData().settings.currency).decimals ? fmt(n) : fmt(Math.round(n)).slice(0, -3));
/** A "$" that isn't yours says which: "US$250", "$1.500 MXN". */
export const symbolIn = (code: string) => (code === 'USD' && curCode() !== 'USD' ? 'US$' : infoOf(code).symbol);
/** An amount in another currency: "€820", "US$250", "$1.500 MXN". Whole for a trip abroad; with `exact`, its cents too. */
export function fmtIn(n: number, code: string, exact = false) {
  const mine = curInfo(), i = { ...infoOf(code), group: mine.group, dec: mine.dec }, other$ = i.symbol === '$' && code !== curCode();
  const sym = symbolIn(code), dec = exact ? i.decimals : 0, tail = other$ && code !== 'USD' ? ' ' + code : '';
  if (moneyHidden()) return sym + STARS + tail;
  return (n < 0 && Number(Math.abs(n).toFixed(dec)) ? '−' : '') + sym + (i.space ? ' ' : '') + formatNumber(dec ? n : Math.round(n), i, dec) + tail;
}
/** An account's money in its own currency. `n` is in the app's, like `bal`; without it, the balance. */
export function fmtAcct(a: Account, n?: number) {
  const cur = ownCur(getData(), a);
  return !cur ? fmt(n ?? a.bal) : fmtIn(n === undefined || n === a.bal ? a.fx!.bal : n === a.limit ? a.fx!.limit ?? n / a.fx!.rate : n / a.fx!.rate, cur, true);
}
/** Every money slider moves 500 at a time in pesos (currencies without cents), 0.50 in dollars, euros and the like. */
// shortcut: CLP and PYG (also without cents) step by 500 too; give each its own step if one asks for it.
export const sliderStep = (code?: string) => (infoOf(code ?? getData().settings.currency).decimals ? 0.5 : 500);
export const roundAmt = (n: number) => { const u = moneyScale(); return Math.round(n * u) / u; };
/** New account balance after editing it: the old exact balance if the box still shows it (interest adds tiny fractions), else what was typed. */
export const editedBalance = (typed: number, old: number) => (typed === roundAmt(old) ? old : roundAmt(typed));
export const pctOf = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0).toFixed(1) + '%';
export const uid = (p: string) => p + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

/** "US$20,00 at TRM $4.123" for converted dollar amounts. */
export const fxText = (o?: FxOrig) => (o ? moneyHidden() ? fmtIn(o.amt, o.cur) : `${o.cur === 'USD' ? `US$${formatNumber(o.amt, curInfo(), 2)}` : fmtIn(o.amt, o.cur, true)} at ${o.official ? 'TRM ' : '≈'}${fmt(o.rate)}` : undefined);
export const ctxOf = (_d?: Data) => ctxAt();
/** An expense's folder and subcategory ('' = the folder itself). Very old expenses without one get their pocket's. */
export const catOf = (e: Expense): [string, string] => {
  // A balance adjustment keeps its marker in `sub` (adjust.ts), so editing it doesn't turn it into spending.
  if (e.sub === 'Balance adjustment') return [e.cat || 'Other', e.sub];
  return e.cat ? [e.cat, e.sub && e.sub !== 'General' ? e.sub : ''] : POCKET_CAT[e.p] || ['Other', ''];
};
/** How an expense's category reads: its subcategory, or its folder when there is none. */
export const catName = (e: Expense) => { const [c, s] = catOf(e); return s && s !== 'Balance adjustment' ? s : c; };
export const byDateDesc = (x: { date: string; ts: number }, y: { date: string; ts: number }) => (y.date > x.date ? 1 : y.date < x.date ? -1 : y.ts - x.ts);
export const sortedExpenses = (d: Data) => [...d.expenses].sort(byDateDesc);
/** Your own accounts and cards (not ones marked "This isn't mine"). */
/** Pockets that are on. Turned-off ones keep their history but are left out of budgets and splits. */
export const livePockets = (d: Data) => d.pockets.filter(p => !p.off);
export const myAccounts = (d: Data) => d.accounts.filter(a => !a.notMine);
/** Expenses that count as your spending: not the ones paid with someone else's account or card. */
export function myExpenses(d: Data) {
  const off = new Set(d.accounts.filter(a => a.notMine).map(a => a.id));
  return off.size ? d.expenses.filter(e => !off.has(e.a)) : d.expenses;
}
export const weekExpenses = (d: Data, c: Ctx) => myExpenses(d).filter(e => inRange(e.date, c.weekStart, c.weekEnd));
export const monthExpenses = (d: Data, c: Ctx) => myExpenses(d).filter(e => monthKey(e.date) === c.month);

export interface PocketStats {
  id: string; name: string; hue: number; weekly: number; mIn: number; mOut: number; spent: number; budget: number; left: number;
  /** What came in from the previous periods (0 when carry over is off); already part of `budget`. */
  carry: number;
  initial: string; photoBg: string; emoji: string; photo: string | null;
  /** 'week', 'half' (every 15 days) or 'month', and the first and last day of the current period. */
  period: 'week' | 'half' | 'month'; from: string; to: string;
}

/* ---------------- Periods: a week, or half a month ---------------- */
type PocketLike = { period?: 'week' | 'half' | 'month'; payDays?: number[]; weeklyStr?: string; days?: number[]; start?: { from: string; amt: number; until?: string } } | undefined;
export const isHalf = (p: PocketLike) => p?.period === 'half';
/** A pocket that only has a monthly budget: it starts over on the 1st. */
export const isMonthly = (p: PocketLike) => p?.period === 'month';
/** Pockets whose period is a stretch of the calendar (a quincena or the whole month) instead of a Mon–Sun week. */
export const isSpan = (p: PocketLike) => isHalf(p) || isMonthly(p);
/** The calendar month a day is in: the 1st to its last day. */
export function monthOf(iso: string): [string, string] {
  const m = iso.slice(0, 7);
  return [m + '-01', `${m}-${String(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()).padStart(2, '0')}`];
}
/** The quincena or month (for a span pocket) that contains `iso`. */
export const spanOf = (p: PocketLike, iso: string): [string, string] => (isMonthly(p) ? monthOf(iso) : halfOf(iso, p?.payDays));
/** The two days a quincena pocket fills up (its paydays); the 1st and the 16th unless chosen. */
export const DEFAULT_PAYDAYS = [1, 16];
/**
 * Where a quincena pocket's periods start inside a month: the 1st and its paydays. A payday from the 28th on counts as
 * the 1st (it pays for the month after). A quincena that crosses the end of the month is cut there, like a week:
 * paid 5 and 20, a month has 1–4, 5–19 and 20–end.
 */
export function halfCuts(days: number[] | undefined, month: string): number[] {
  const last = Number(lastOfMonth(month + '-01').slice(8));
  const cuts = [...new Set([1, ...(days ?? DEFAULT_PAYDAYS).map(x => (x >= 28 ? 1 : Math.max(1, Math.min(last, Math.round(x)))))])].sort((a, b) => a - b);
  return cuts.length >= 2 ? cuts.slice(0, 3) : DEFAULT_PAYDAYS;
}
/** The quincena (or the piece of one, cut by the end of the month) a day is in. */
export function halfOf(iso: string, days?: number[]): [string, string] {
  const m = iso.slice(0, 7), day = Number(iso.slice(8, 10)), cuts = halfCuts(days, m);
  const i = cuts.filter(x => x <= day).length - 1;
  const p2 = (n: number) => String(n).padStart(2, '0');
  return [`${m}-${p2(cuts[i])}`, i + 1 < cuts.length ? `${m}-${p2(cuts[i + 1] - 1)}` : lastOfMonth(m + '-01')];
}
/** How much of a quincena's amount the piece starting on `from` gets: 1 for a whole quincena. The two pieces of one
 *  cut by the end of the month share it by their days, so every month still holds exactly two quincenas. */
export function halfShare(days: number[] | undefined, from: string): number {
  const m = from.slice(0, 7), cuts = halfCuts(days, m);
  if (cuts.length < 3) return 1;
  const head = cuts[1] - 1, tail = Number(lastOfMonth(m + '-01').slice(8)) - cuts[2] + 1;
  const day = Number(from.slice(8, 10));
  return day === 1 ? head / (head + tail) : day === cuts[2] ? tail / (head + tail) : 1;
}
/** A quincena pocket's own amount for the piece starting on `from` (whole units; the two pieces of a cut one add up to `amt`). */
export function halfBase(days: number[] | undefined, amt: number, from: string): number {
  const f = halfShare(days, from);
  if (f === 1) return amt;
  const head = roundAmt(amt * halfShare(days, from.slice(0, 8) + '01'));
  return Number(from.slice(8, 10)) === 1 ? head : amt - head;
}
/** The context for one pocket: for a 15-day or monthly pocket "the week" becomes its current quincena or month. */
export function pocketCtx(p: PocketLike, c: Ctx): Ctx {
  if (!isSpan(p)) return c;
  const [a, b] = spanOf(p, c.today);
  return { ...c, weekStart: a, weekEnd: b, daysLeft: daysBetween(c.today, b) };
}
/** First and last day of the period that contains `iso` (a week is cut where the month ends: see weekPart). */
export const periodAt = (p: PocketLike, iso: string): [string, string] => (isSpan(p) ? spanOf(p, iso) : weekPart(iso));
/** How much of a full week the days from `a` to `b` (inside one Mon–Sun week) are: the pocket's spending days among them ÷ the week's. */
export function weekFraction(p: PocketLike, a: string, b: string): number {
  const on = daysOf(p), mon = weekStart(a);
  let k = 0;
  for (let x = a; x <= b; x = addDays(x, 1)) if (on.includes(weekdayOf(x))) k++;
  return mon === a && daysBetween(a, b) === 6 ? 1 : k / on.length;
}
/** Weeks' worth of budget a weekly pocket gets from `a` to `b` (whole week pieces): 30 days with every day on ≈ 4.29. */
export function weeksWorth(p: PocketLike, a: string, b: string): number {
  let w = 0;
  for (let s = a; s <= b; s = addDays(weekPart(s)[1], 1)) { const [x, y] = weekPart(s); w += weekFraction(p, x, y > b ? b : y); }
  return w;
}
/** "4,29": a number of weeks, with up to 2 decimals. */
export const weeksText = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString(getLang() === 'es' ? 'es-CO' : 'en-US', { maximumFractionDigits: 2 }));
/** Periods in a month: 1 for a monthly pocket, 2 quincenas, or the weeks' worth of its days (30 days ≈ 4.29 weeks). */
export const periodsInMonth = (p: PocketLike, month: string) => (isMonthly(p) ? 1 : isHalf(p) ? 2 : weeksWorth(p, month + '-01', lastOfMonth(month + '-01')));
/**
 * A weekly pocket's own budget for the week piece starting on `ws`. A whole week gets its weekly amount; a week cut by
 * the end of a month gets its days' share, and its two pieces add up to exactly the weekly amount (each month pays its days).
 */
export function weekBase(p: PocketLike, ws: string): number {
  const amount = num(p?.weeklyStr), st = p?.start;
  // Created partway through this period: the amount for the days that were left, as typed.
  if (st && !st.until && st.from === ws) return st.amt;
  const rate = !st?.until ? amount : ws < st.from ? (monthKey(ws) === monthKey(st.from) ? 0 : amount) : ws <= st.until ? st.amt : amount;
  const [a, b] = weekPart(ws), mon = weekStart(a);
  if (mon === a && daysBetween(a, b) === 6) return rate;
  // The piece that starts on Monday is rounded; the other piece gets the rest, so the week still adds up exactly.
  const first = roundAmt(rate * weekFraction(p, mon, lastOfMonth(mon)));
  return mon === a ? first : rate - first;
}
/** The budget a pocket plans for a whole month: its weeks (or quincenas) added up; a smaller first period counts too. */
export function monthPlanOf(p: PocketLike, c: Ctx): number {
  const amt = num(p?.weeklyStr);
  const st = p?.start;
  if (!isSpan(p)) return weekParts(c.month).reduce((t, [a]) => t + weekBase(p, a), 0);
  // A pocket started partway: its first period got `st.amt` instead of that period's full amount.
  const cut = st && monthKey(st.from) === c.month ? (isHalf(p) ? halfBase(p?.payDays, amt, st.from) : amt) - st.amt : 0;
  return amt * periodsInMonth(p, c.month) - cut;
}
/** The pocket set to a month amount of `v` ("Normally, each month" in the pocket window): its amount, and what its first
 *  period started with if it began partway, scale by the same factor, so this month comes to `v` (give or take rounding)
 *  and later months keep the same proportion. */
export function withMonthPlan<P extends { weeklyStr: string; period?: 'week' | 'half' | 'month'; days?: number[]; start?: { from: string; amt: number; until?: string } }>(p: P, v: number, c: Ctx): P {
  const now = monthPlanOf(p, c);
  if (now > 0.004) { const k = v / now; return { ...p, weeklyStr: String(roundAmt(num(p.weeklyStr) * k)), ...(p.start ? { start: { ...p.start, amt: roundAmt(p.start.amt * k) } } : {}) }; }
  return { ...p, weeklyStr: String(roundAmt(p.period === 'month' ? v : v / periodsInMonth(p, c.month))) };
}
/** Whether a move was made in the period that starts on `start` (a week's first day, or a quincena's). */
function moveAtStart(m: Move, p: PocketLike, start: string): boolean {
  if (m.month) return false;
  const [a, b] = periodAt(p, start);
  // Moves keep the day they were made; old ones only the week's Monday (a weekly one) or nothing more (end of its week).
  return inRange(m.day ?? (isSpan(p) ? addDays(m.week, 6) : m.week), a, b);
}
/** Whether a pocket-to-pocket move counts in this pocket's current period. */
export function moveInPeriod(m: Move, p: PocketLike, c: Ctx): boolean {
  return moveAtStart(m, p, isSpan(p) ? spanOf(p, c.today)[0] : c.weekStart);
}
const prevStart = (p: PocketLike, s: string) => periodAt(p, addDays(s, -1))[0];
const nextStart = (p: PocketLike, s: string) => addDays(periodAt(p, s)[1], 1);
/** Days in the period starting on `s`. */
const periodDays = (p: PocketLike, s: string) => { const [a, b] = periodAt(p, s); return daysBetween(a, b) + 1; };

/**
 * A month that came in different changes each pocket by `adj` for that month: split evenly (exactly, in whole units)
 * over the pocket's periods of the month from the one with the day it was set. `start` is a period's first day.
 */
export function monthAdjShare(d: Data, p: Data['pockets'][number], start: string): number {
  const own = (s: string) => monthKey(s); // every period is inside one month
  const e = d.monthIncome?.[own(start)], adj = e?.adj[p.id];
  if (!e || !adj) return 0;
  const starts: string[] = [];
  let s = periodAt(p, e.from)[0];
  for (let k = 0; own(s) > own(start) && k < 6; k++) s = prevStart(p, s);
  for (let k = 0; own(s) < own(start) && k < 6; k++) s = nextStart(p, s);
  for (; own(s) === own(start) && starts.length < 7; s = nextStart(p, s)) starts.push(s);
  const i = starts.indexOf(start);
  // Weeks share it by their days (a 1-day week gets a day's worth); quincenas evenly.
  const shares = largestRemainder(Math.abs(adj), starts.map(s => (isSpan(p) ? 1 : periodDays(p, s))), unitsFor(d.settings));
  return i < 0 ? 0 : Math.sign(adj) * shares[i];
}

/** A period's budget without any carry, and what was spent in it (moves in/out, spread income, and "next" moves arriving from the period before). */
function periodParts(d: Data, p: Data['pockets'][number], c: Ctx) {
  const pc = pocketCtx(p, c), id = p.id;
  const amount = num(p.weeklyStr);
  const st = p.start, ws = pc.weekStart;
  const base = !isSpan(p) ? weekBase(p, ws) : st && st.from === ws ? st.amt : isHalf(p) ? halfBase(p.payDays, amount, ws) : amount;
  const weekly = base + monthAdjShare(d, p, ws);
  const moves = d.moves.filter(m => moveInPeriod(m, p, c));
  const before = prevStart(p, pc.weekStart);
  const arriving = d.moves.filter(m => m.next && m.to === id && moveAtStart(m, p, before)).reduce((a, m) => a + m.amt, 0);
  const mIn = moves.filter(m => m.to === id && !m.next).reduce((a, m) => a + m.amt, 0) + arriving + spreadThisPeriod(d, id, pc);
  // Borrowed from this period by the one before it ("cover from next week").
  const repaid = d.moves.filter(m => m.borrow && m.from === id && moveAtStart(m, p, before)).reduce((a, m) => a + m.amt, 0);
  const mOut = moves.filter(m => m.from === id && !m.borrow).reduce((a, m) => a + m.amt, 0) + repaid;
  const spent = weekExpenses(d, pc).filter(e => e.p === id).reduce((a, e) => a + e.amt, 0);
  return { pc, weekly, mIn, mOut, spent };
}

const carryMemo = new WeakMap<Data, Map<string, number>>();
/** What carries into the period starting on `start`: the running balance (budget without carry − spent) of every period since carry over was turned on. */
function carryInto(d: Data, p: Data['pockets'][number], start: string): number {
  if (!p.carry) return 0;
  const first = periodAt(p, p.carry)[0];
  if (start <= first) return 0;
  let memo = carryMemo.get(d);
  if (!memo) carryMemo.set(d, (memo = new Map()));
  const key = (s: string) => `${p.id}|${p.carry}|${s}`;
  const todo: string[] = [];
  let q = start, guard = 0;
  while (q > first && !memo.has(key(q)) && guard++ < 5000) { todo.push(q); q = prevStart(p, q); }
  if (q <= first) memo.set(key(first), 0);
  let acc = memo.get(key(q)) ?? 0;
  while (todo.length) {
    // q is the earlier period; add its balance to get the carry into the next one.
    const s = periodParts(d, p, ctxAt(periodAt(p, q)[1]));
    acc += s.weekly + s.mIn - s.mOut - s.spent;
    q = nextStart(p, q); todo.pop();
    memo.set(key(q), acc);
  }
  return acc;
}

export function pocketStats(d: Data, id: string, c: Ctx = ctxOf(d)): PocketStats | null {
  const p = d.pockets.find(x => x.id === id);
  if (!p) return null;
  const { pc, weekly, mIn, mOut, spent } = periodParts(d, p, c);
  const carry = carryInto(d, p, pc.weekStart);
  const budget = noDust(weekly + mIn + carry - mOut);
  return {
    id, name: p.name, hue: p.hue, weekly, mIn, mOut, spent, budget, left: noDust(budget - spent), carry,
    initial: p.photo ? '' : p.emoji || p.name.trim().charAt(0).toUpperCase() || '·',
    photoBg: p.photo ? `url(${p.photo})` : 'none', emoji: p.emoji || '', photo: p.photo || null,
    period: p.period ?? 'week', from: pc.weekStart, to: pc.weekEnd
  };
}
export const allStats = (d: Data, c: Ctx = ctxOf(d)) => d.pockets.map(p => pocketStats(d, p.id, c)!);
/** Like allStats, for the pockets that are on. */
export const liveStats = (d: Data, c: Ctx = ctxOf(d)) => livePockets(d).map(p => pocketStats(d, p.id, c)!);
/** A pocket's share of the current Mon–Sun week. Weekly pockets: their week. 15-day pockets: only this week's spending days inside the current quincena. */
export function weekShare(d: Data, id: string, c: Ctx = ctxOf(d), s: PocketStats | null = pocketStats(d, id, c)): { budget: number; spent: number; left: number } {
  const p = d.pockets.find(x => x.id === id);
  if (!p || !s) return { budget: 0, spent: 0, left: 0 };
  if (!isSpan(p)) return { budget: s.budget, spent: s.spent, left: s.left };
  const [qa, qb] = spanOf(p, c.today), weekEnd = c.weekEnd;
  const from = c.weekStart > qa ? c.weekStart : qa, to = weekEnd < qb ? weekEnd : qb;
  const ds = dayStats(d, id, c, s);
  const n = ds.week.filter(x => x.date > c.today && x.date <= to && x.active).length;
  // dayStats' futureShare already has today's overspend taken out, so today's part never goes below 0.
  const planned = Math.max(0, ds.left) + ds.futureShare * n;
  const left = s.left <= 0 ? s.left : Math.min(s.left, planned);
  const spent = myExpenses(d).filter(e => e.p === id && inRange(e.date, from, c.today)).reduce((a, e) => a + e.amt, 0);
  return { budget: spent + left, spent, left };
}

/**
 * This period's share of income split for the month: each monthly move is spread over its `spread` weeks by their
 * days (a 1-day week gets a day's worth). A 15-day pocket gets the weeks that start in its quincena, so the month total stays the same.
 */
function spreadThisPeriod(d: Data, id: string, pc: Ctx) {
  return d.moves.filter(m => m.month && m.to === id).reduce((a, m) => {
    const n = Math.max(1, m.spread ?? 1);
    // The weeks it's spread over, from the one with the day the income was split (so "this week" money lands in the current quincena).
    const weeks: [string, string][] = [];
    for (let s = m.day ?? m.week; weeks.length < n; s = addDays(weeks[weeks.length - 1][1], 1)) weeks.push(weekPart(s));
    const shares = n === 1 ? [m.amt] : largestRemainder(m.amt, weeks.map(([x, y]) => daysBetween(x, y) + 1), unitsFor(d.settings));
    const at = (i: number) => (i === 0 && m.day ? m.day : weeks[i][0]);
    return a + shares.reduce((t, x, i) => (inRange(at(i), pc.weekStart, pc.weekEnd) ? t + x : t), 0);
  }, 0);
}

/** The month a move counts for: the month of the day it was made (older moves: of their week's Monday). */
export const moveMonth = (m: { week: string; day?: string; month?: string }) => m.month ?? monthKey(m.day ?? m.week);

export interface MonthStats { id: string; budget: number; spent: number; left: number; extra: number }
/** A pocket for the whole month: its budget × periods, plus money moved in this month, minus what was spent. */
export function monthStats(d: Data, id: string, c: Ctx = ctxOf(d)): MonthStats {
  const p = d.pockets.find(x => x.id === id);
  const moves = d.moves.filter(m => moveMonth(m) === c.month);
  // A "next" move leaves in its own month and arrives in the month the following period belongs to.
  const arrives = (m: Move) => monthKey(nextStart(p, periodAt(p, m.day ?? (isSpan(p) ? addDays(m.week, 6) : m.week))[0]));
  const nextIn = d.moves.filter(m => m.next && m.to === id && arrives(m) === c.month).reduce((a, m) => a + m.amt, 0);
  // A "next" move out of a 15-day pocket leaves in the quincena it was made in, which can be in the month before moveMonth.
  const halfNext = (m: Move) => !!m.next && isSpan(p);
  const leaveMonth = (m: Move) => monthKey(periodAt(p, m.day ?? addDays(m.week, 6))[0]);
  const outNow = moves.filter(m => m.from === id && !halfNext(m) && !m.borrow).reduce((a, m) => a + m.amt, 0);
  const outHalfNext = d.moves.filter(m => m.from === id && halfNext(m) && leaveMonth(m) === c.month).reduce((a, m) => a + m.amt, 0);
  // "Cover from next week": in the month of the period it was made, out of the month of the period after it.
  const borrowIn = d.moves.filter(m => m.borrow && m.to === id && (isSpan(p) ? leaveMonth(m) : moveMonth(m)) === c.month).reduce((a, m) => a + m.amt, 0);
  const borrowOut = d.moves.filter(m => m.borrow && m.from === id && arrives(m) === c.month).reduce((a, m) => a + m.amt, 0);
  const extra = moves.filter(m => m.to === id && !m.next && !m.borrow).reduce((a, m) => a + m.amt, 0) - outNow - outHalfNext + nextIn + borrowIn - borrowOut;
  const spent = monthExpenses(d, c).filter(e => e.p === id).reduce((a, e) => a + e.amt, 0);
  let carry = 0;
  // Every pocket's first period of the month starts on the 1st.
  if (p?.carry) carry = carryInto(d, p, c.month + '-01');
  const budget = monthPlanOf(p, c) + extra + carry + (d.monthIncome?.[c.month]?.adj[id] ?? 0);
  return { id, budget: noDust(budget), spent, left: noDust(budget - spent), extra };
}
/**
 * "This month" seen from today: what this period still has plus the full budgets of the periods still to start
 * this month (a week belongs to the month of its Monday). `saved` is what the month's finished periods left over;
 * it's gone once they close (with carry over on, it already moved into this period, so it's 0).
 */
export function monthAhead(d: Data, id: string, c: Ctx = ctxOf(d)) {
  const p = d.pockets.find(x => x.id === id), s = pocketStats(d, id, c);
  if (!p || !s) return { budget: 0, spent: 0, left: 0, saved: 0 };
  let budget = s.budget, left = s.left, saved = 0;
  // Future periods: carry into them is this period's balance, already counted in `left`.
  for (let q = nextStart(p, s.from), k = 0; monthKey(q) === c.month && k < 7; q = nextStart(p, q), k++) {
    const f = pocketStats(d, id, ctxAt(q))!;
    budget += f.budget - f.carry; left += f.left - f.carry;
  }
  // shortcut: a pocket's creation day is read from its id (uid = prefix + Date.now in base 36); older ids are skipped.
  const born = Number.parseInt(p.id.slice(1, 9), 36), bornDay = born > 1.6e12 && born < 4e12 ? isoOf(new Date(born)) : '';
  const from = p.start?.from && p.start.from > bornDay ? p.start.from : bornDay;
  if (!p.carry) for (let q = prevStart(p, s.from), k = 0; monthKey(q) === c.month && k < 7; q = prevStart(p, q), k++) {
    const end = periodAt(p, q)[1];
    if (end < from) break;
    saved += pocketStats(d, id, ctxAt(end))!.left;
  }
  return { budget, spent: s.spent, left, saved };
}
/* ---------------- Days ---------------- */
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DAY_LETTERS = getLang() === 'es' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** 0 = Monday … 6 = Sunday. */
export const weekdayOf = (iso: string) => (parse(iso).getDay() + 6) % 7;
export const daysOf = (p?: { days?: number[] }) => (p?.days && p.days.length ? p.days : ALL_DAYS);

export interface DayPlan { date: string; wd: number; active: boolean; past: boolean; today: boolean; spent: number; amount: number }
export interface DayStats {
  /** Today is one of the pocket's spending days. */
  active: boolean;
  /** What today gets: the week's money left this morning, shared by today and the spending days still to come. */
  allowance: number; spentToday: number; left: number;
  /** Each spending day after today gets this (what's left after today, shared evenly). */
  futureShare: number;
  next?: DayPlan; week: DayPlan[];
}
/**
 * One pocket for today. The week's budget is shared by its spending days: today's allowance is fixed for the
 * whole day (what was left this morning ÷ spending days left, including today), so today + the days to come
 * always add up to what's left in the week.
 */
export function dayStats(d: Data, id: string, c: Ctx = ctxOf(d), s: PocketStats | null = pocketStats(d, id, c)): DayStats {
  const p = d.pockets.find(x => x.id === id), on = new Set(daysOf(p));
  c = pocketCtx(p, c);
  const exp = weekExpenses(d, c).filter(e => e.p === id);
  const spentOn = (iso: string) => exp.filter(e => e.date === iso).reduce((a, e) => a + e.amt, 0);
  const budget = s?.budget ?? 0;
  const spentBefore = exp.filter(e => e.date < c.today).reduce((a, e) => a + e.amt, 0);
  const spentToday = spentOn(c.today);
  const dates = Array.from({ length: daysBetween(c.weekStart, c.weekEnd) + 1 }, (_, i) => addDays(c.weekStart, i));
  const active = on.has(weekdayOf(c.today));
  const future = dates.filter(x => x > c.today && on.has(weekdayOf(x)));
  const leftBefore = budget - spentBefore;
  const allowance = active ? Math.max(0, leftBefore / (future.length + 1)) : 0;
  const left = allowance - spentToday;
  const weekLeftNow = leftBefore - spentToday;
  const futureShare = future.length ? Math.max(0, weekLeftNow - Math.max(0, left)) / future.length : 0;
  const week: DayPlan[] = dates.map(x => {
    const wd = weekdayOf(x), act = on.has(wd), past = x < c.today, today = x === c.today;
    return { date: x, wd, active: act, past, today, spent: spentOn(x), amount: today ? allowance : past || !act ? 0 : futureShare };
  });
  return { active, allowance, spentToday, left, futureShare, next: week.find(x => x.date > c.today && x.active), week };
}
export const dayLabel = (iso: string, c: Ctx) => (iso === addDays(c.today, 1) ? 'Tomorrow' : fmtDay(iso, { weekday: 'long' }));

/* ---------------- Income split into pockets ---------------- */
/**
 * Pocket moves that came from an income. Older splits had no link, so they're matched by the time they
 * were saved together (both ids start with the same timestamp).
 */
export function incomeMoves(moves: Move[], inc: Income): Move[] {
  const stamp = inc.id.startsWith('in') ? inc.id.slice(2, 10) : '';
  return moves.filter(m => m.from === '_income' && (m.income ? m.income === inc.id : !!stamp && m.id.slice(1, 9) === stamp));
}

/* ---------------- Fixing moves ---------------- */
/** When a move was made (its id starts with the time it was saved). */
export const moveTime = (m: Move) => { const t = parseInt(m.id.slice(1, 9), 36); return t > 1.5e12 && t < 4e12 ? t : 0; };

/** Undo a move: the money goes back where it came from (a goal gets its savings reduced). */
export function undoMove(d: Data, id: string): Partial<Data> {
  const m = d.moves.find(x => x.id === id);
  if (!m) return {};
  return {
    moves: d.moves.filter(x => x.id !== id),
    goals: d.goals.map(g => (g.id === m.to ? { ...g, saved: Math.max(0, g.saved - m.amt) } : g))
  };
}

/** Change how much a move moved; goals follow the difference. */
export function editMove(d: Data, id: string, amt: number): Partial<Data> {
  const m = d.moves.find(x => x.id === id);
  if (!m) return {};
  if (!(amt > 0)) return undoMove(d, id);
  const diff = amt - m.amt;
  return {
    moves: d.moves.map(x => (x.id === id ? { ...x, amt } : x)),
    goals: d.goals.map(g => (g.id === m.to ? { ...g, saved: Math.max(0, g.saved + diff) } : g))
  };
}

/** The most a move can be changed to: an income split can't exceed the income; a pocket can't give more than it has left. */
export function moveMax(d: Data, m: Move, c: Ctx = ctxOf(d)): number {
  if (m.from === '_income') {
    const inc = d.incomes.find(t => incomeMoves([m], t).length);
    return inc ? inc.amt - incomeMoves(d.moves, inc).filter(x => x.id !== m.id).reduce((a, x) => a + x.amt, 0) : Infinity;
  }
  const srcPocket = d.pockets.find(p => p.id === m.from);
  // A "next" move edited from its arrival side (made in an earlier period): it can only be lowered or undone.
  if (m.next && !moveInPeriod(m, srcPocket, c)) return m.amt;
  // Borrowed from next week: it can only be lowered or undone.
  if (m.borrow) return m.amt;
  const src = pocketStats(d, m.from, c);
  return src && moveInPeriod(m, srcPocket, c) ? Math.max(0, src.left) + m.amt : Infinity;
}

/** Weeks left in the month, counting this one. */
export const weeksLeft = (c: Ctx) => Math.max(1, c.weeks - c.weekNo + 1);

export interface Txn {
  kind: 'expense' | 'payment' | 'income'; id: string; icon: string | null; photoBg: string; ts: number; date: string; note: string; pocket: string;
  hue: number; tags: string[]; category: string; show: number; effect: number; after: number; fx?: string; /** Expense cashback, already taken off `show`. */ cb?: number; /** Expense split with people: their parts (debts on this account), not in `show`. */ lent?: number;
  /** Lending, borrowing or paying back: the debt it belongs to. */ debt?: string;
}
/** An account's history in its own currency: each movement at what it was there, not at today's rate. */
export function ownTxns(d: Data, a: Account, list: Txn[]): Txn[] {
  if (!ownCur(d, a)) return list;
  const { bal: b0, rate } = a.fx!, own = new Map<string, number | undefined>([...d.expenses, ...d.incomes, ...d.payments].map(t => [t.id, t.own?.[a.id]]));
  for (const [id, n] of Object.entries(a.fx!.own ?? {})) own.set(id, Math.abs(n));
  let bal = b0;
  return list.map(t => {
    const o = own.get(t.id), k = o !== undefined && t.show ? o / Math.abs(t.show) : 1 / rate;
    const x = { ...t, show: t.show * k, effect: t.effect * k, after: bal, cb: t.cb && t.cb * k, lent: t.lent && t.lent * k };
    bal -= x.effect;
    return x;
  });
}
/** Every movement on an account, newest first, with the running balance after each one. */
export function acctTxns(d: Data, id: string): { list: Txn[]; opening: number; card: boolean } {
  const a = d.accounts.find(x => x.id === id);
  if (!a) return { list: [], opening: 0, card: false };
  const card = a.type === 'card';
  const items: Txn[] = [
    ...d.expenses.filter(e => e.a === id).map(e => {
      const p = d.pockets.find(x => x.id === e.p);
      const lent = (d.debts ?? []).reduce((s, x) => s + (x.exp === e.id && x.acct === id ? x.amt : 0), 0);
      return {
        kind: 'expense' as const, id: e.id, icon: p ? (p.photo ? '' : p.emoji || p.name.charAt(0).toUpperCase()) : null,
        photoBg: p && p.photo ? `url(${p.photo})` : 'none', ts: e.ts, date: e.date, note: e.note, pocket: p ? p.name : '',
        hue: p ? p.hue : a.hue, tags: e.tags || [], category: catOf(e)[0], show: -e.amt, effect: card ? e.amt + lent : -e.amt - lent, after: 0, fx: fxText(e.orig), cb: e.cb, lent
      };
    }),
    ...(d.incomes || []).filter(t => t.a === id).map(t => ({
      kind: 'income' as const, id: t.id, icon: 'pk:money', photoBg: 'none', ts: t.ts, date: t.date, note: t.note, pocket: 'Income',
      hue: 150, tags: [], category: 'Income', show: t.amt, effect: card ? -t.amt : t.amt, after: 0, fx: fxText(t.orig)
    })),
    ...d.payments.filter(p => p.from === id || p.to === id).map(p => {
      const out = p.from === id, other = d.accounts.find(x => x.id === (out ? p.to : p.from));
      if (p.cdt) {
        const bank = d.investments.cdts?.find(c => c.id === p.cdt)?.bank ?? '';
        return {
          kind: 'payment' as const, id: p.id, icon: null, photoBg: 'none', ts: p.ts, date: p.date,
          note: out ? `Opened CDT · ${bank}` : `CDT returned · ${bank}`, pocket: 'CDT', hue: 175, tags: [], category: 'CDT',
          show: out ? -p.amt : p.amt, effect: (out ? -p.amt : p.amt) * (card ? -1 : 1), after: 0
        };
      }
      if (p.fund) {
        const name = d.investments.funds?.find(f => f.id === p.fund)?.name ?? 'fund';
        return {
          kind: 'payment' as const, id: p.id, icon: null, photoBg: 'none', ts: p.ts, date: p.date,
          note: out ? `Added to ${name}` : `Withdrawn from ${name}`, pocket: 'Investment fund', hue: 230, tags: [], category: 'Investment fund',
          show: out ? -p.amt : p.amt, effect: (out ? -p.amt : p.amt) * (card ? -1 : 1), after: 0
        };
      }
      // Into a card it's a card payment; anything else is a move between your accounts (lib/transfer.ts).
      const toCard = d.accounts.find(x => x.id === p.to)?.type === 'card' && !(card && out);
      const name = other ? other.name : 'account';
      return {
        kind: 'payment' as const, id: p.id, icon: null, photoBg: 'none', ts: p.ts, date: p.date,
        note: toCard ? (out ? `Payment to ${name}` : `Payment from ${name}`) : out ? `Moved to ${name}` : `Moved from ${name}`,
        pocket: toCard ? 'Card payment' : 'Transfer', hue: 150, tags: [], category: toCard ? 'Card payment' : 'Transfer',
        show: out ? -p.amt : p.amt, effect: a ? transferEffect(a, p) : 0, after: 0
      };
    }),
    ...debtAcctLines(d, id).map(x => ({
      kind: 'payment' as const, id: x.id, icon: 'pk:people', photoBg: 'none', ts: x.ts, date: x.date, note: x.note, pocket: 'Debt',
      hue: 60, tags: [], category: 'Debt', show: x.show, effect: x.effect, after: 0, debt: x.debt
    }))
  ].sort(byDateDesc);
  let bal = a.bal;
  items.forEach(t => { t.after = bal; bal -= t.effect; });
  return { list: items, opening: bal, card };
}

/** Apply an expense's effect on the paying account (cards owe more, others hold less). */
export const chargeAccount = (accts: Account[], acctId: string, amt: number) =>
  accts.map(a => (a.id === acctId ? { ...a, bal: a.type === 'card' ? a.bal + amt : a.bal - amt } : a));

/** First letter of a name as the person sees it (translated), so "Food" shows C in Spanish. */
export const initialOf = (s: string) => tr(s.trim()).charAt(0).toUpperCase() || '·';
export const photoBg = (p?: string | null) => (p ? `url(${p})` : 'none');
export const plural = (n: number, one: string, many = one + 's') => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Colour of the safe-to-spend card from the share of the budget still left: more than 30% green, 30% down to
 *  nothing left yellow, red only once you've spent past the limit. */
export const safeLevel = (left: number): 'green' | 'yellow' | 'red' => (left > 0.3 ? 'green' : left >= -0.00001 ? 'yellow' : 'red');
