// The month's money in one place: income, plan, the two gaps, extra income splits and fixing mismatches.
import { goalBoxes, inBoxes } from './boxes';
import type { Data, Income, Move } from './types';
import { addDays, ctxAt, monthKey, weekParts, type Ctx } from './dates';
import { daysOf, incomeMoves, livePockets, isHalf, isMonthly, monthPlanOf, monthStats, moveMonth, noDust, periodAt, pocketCtx, pocketStats, uid, weekdayOf, weeksLeft } from './derive';
import { largestRemainder, unitsFor } from './split';
import { debtOutlook } from './debts';
import { baseIncome } from './salary';

const scale = (d: Data) => unitsFor(d.settings);
const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
/** Rounds to whole units of the currency (pesos, or cents). */
const whole = (d: Data, n: number) => Math.round(n * scale(d)) / scale(d);

/** Income you register yourself (not a scheduled salary, account interest or CDT interest). */
export const isExtraIncome = (t: Income) => !t.ruleId && !t.interest && !t.id.startsWith('cdt:');
/** A balance adjustment (older ones only carry its note; the text is ADJUST_NOTE in lib/adjust.ts). */
export const isAdjustment = (t: Income) => !!t.adj || t.note === 'Balance adjustment';
/**
 * Extra income this month that adds to the typed monthly income. A balance adjustment isn't money that came in, so it's
 * left out, unless it was shared into pockets: then the pockets' plan counts it and the income has to as well.
 */
export const extraIncomes = (d: Data, c: Ctx) => d.incomes.filter(t => isExtraIncome(t) && !t.inBase && monthKey(t.date) === c.month
  && (!isAdjustment(t) || d.moves.some(m => m.from === '_income' && m.income === t.id)));
/** Pocket moves that came from income ("New income") and count for this month. */
export const incomeSplits = (d: Data, c: Ctx) => d.moves.filter(m => m.from === '_income' && moveMonth(m) === c.month);

export interface MonthSummary {
  /** The typed monthly income. */ base: number;
  /** Extra income registered this month. */ extra: number;
  /** base + extra: all the money for the month. */ income: number;
  /** Weekly budgets × weeks + extra income split into pockets. */ plan: number;
  /** income − plan: positive is free money, negative is planned beyond your income. */ planGap: number;
  /** What's still left to spend in all pockets this month. */ toSpend: number;
  /** Debit, savings and cash accounts minus what you owe on cards, plus debts that come back in time, minus debts due this month. */ balance: number;
  /** The debts' part of `balance` (see debtOutlook). */ debts: number;
  /** Money saved in goals (the lines left out of the summary aside): it's set aside, so it can't pay for the pockets. */ goals: number;
  /** toSpend − (balance − goals): how much more your pockets promise than you actually have. > 0 is a real shortfall. */ real: number;
}

/** What's saved in goals whose line counts in the money summary (settings.freeOff can leave one out; money in a box always counts). */
export const goalsSaved = (d: Data) => { const off = new Set(d.settings.freeOff ?? []); // Money in a box that isn't yours is already out of the balance.
  return sum(d.goals.map(g => (off.has('goal:' + g.id) ? inBoxes(d, g.id) : Math.max(0, g.saved)) - sum(goalBoxes(d, g.id).filter(x => x.box.notMine).map(x => x.amt)))); };

export function monthSummary(d: Data, c: Ctx): MonthSummary {
  const base = baseIncome(d, c.month);
  const extra = sum(extraIncomes(d, c).map(t => t.amt));
  const plan = sum(livePockets(d).map(p => monthPlanOf(p, c))) + sum(incomeSplits(d, c).filter(m => !d.pockets.some(p => p.off && p.id === m.to)).map(m => m.amt)) + sum(Object.entries(d.monthIncome?.[c.month]?.adj ?? {}).filter(([k]) => !d.pockets.some(p => p.off && p.id === k)).map(([, v]) => v));
  const toSpend = sum(livePockets(d).map(p => pocketToSpend(d, p.id, c)));
  const debts = debtOutlook(d, c.today).net;
  const balance = sum(d.accounts.filter(a => !a.notMine).map(a => (a.type === 'card' ? -a.bal : a.bal))) + debts;
  const income = base + extra, goals = goalsSaved(d);
  return { base, extra, income, plan, planGap: noDust(income - plan), toSpend, balance, debts, goals, real: noDust(toSpend - balance + goals) };
}

/** The last day of each period of this month's plan that has already ended. */
function pastPeriodEnds(p: Data['pockets'][number], c: Ctx): string[] {
  if (isMonthly(p)) return [];
  if (isHalf(p)) {
    const out: string[] = [];
    for (let s = c.month + '-01'; s <= c.today;) { const b = periodAt(p, s)[1]; if (b < c.today) out.push(b); s = addDays(b, 1); }
    return out;
  }
  // This month's weeks that ended before this one.
  return weekParts(c.month).filter(([, b]) => b < c.weekStart).map(([, b]) => b);
}
/** What a pocket still promises this month. Without carry over, a finished period's leftover is not promised any more
 *  (it stays in your accounts) and its overspend doesn't shrink later periods, so each finished period's result is taken out.
 *  With carry over, only periods that ended before it was turned on are taken out; later ones rolled into this period. */
export function pocketToSpend(d: Data, id: string, c: Ctx): number {
  const p = d.pockets.find(x => x.id === id);
  if (!p) return 0;
  const from = p.carry ? periodAt(p, p.carry)[0] : null;
  const done = sum(pastPeriodEnds(p, c).filter(day => !from || day < from).map(day => pocketStats(d, id, ctxAt(day))?.left ?? 0));
  return Math.max(0, monthStats(d, id, c).left - done);
}

/* ---------------- Registering extra income ---------------- */
export type SplitMode = 'week' | 'month';
export type SplitDist = 'budget' | 'even' | 'manual';

/** How `A` is shared between pockets: whole units that add up to exactly `A`. */
export function splitAmong(d: Data, A: number, dist: SplitDist, manual: Record<string, number> = {}, c: Ctx = ctxAt()): Record<string, number> {
  const ps = livePockets(d);
  if (dist === 'manual') return Object.fromEntries(ps.map(p => [p.id, whole(d, manual[p.id] || 0)]));
  const parts = largestRemainder(A, ps.map(p => (dist === 'budget' ? monthPlanOf(p, c) : 1)), scale(d));
  return Object.fromEntries(ps.map((p, i) => [p.id, parts[i]]));
}

/** Saving all of it first, up to the real shortfall; the rest goes to pockets. Returns what goes to pockets. */
export function coverFirst(d: Data, c: Ctx, X: number) {
  const keep = Math.min(X, Math.max(0, monthSummary(d, c).real));
  return whole(d, X - keep);
}

export interface ExtraIncome { amt: number; acct: string; note: string; toPockets: number; mode: SplitMode; dist: SplitDist; manual?: Record<string, number>; id?: string; ts?: number; cat?: string; /** Already part of the typed monthly income: saved to the account, not added again, not split. */ inBase?: boolean; /** A balance adjustment (see Income.adj). */ adj?: boolean }

/**
 * Registers income X: the account goes up by X, and A of it is split into pockets for this week or the
 * rest of the month. The split is always tagged with this month, so it counts in this month's plan once.
 */
export function addExtraIncome(d: Data, c: Ctx, x: ExtraIncome): Partial<Data> {
  const X = whole(d, x.amt), A = x.inBase ? 0 : Math.min(X, Math.max(0, whole(d, x.toPockets)));
  const id = x.id ?? uid('in');
  const parts = A > 0 ? splitAmong(d, A, x.dist, x.manual, c) : {};
  const spread = x.mode === 'month' ? weeksLeft(c) : 1;
  const moves: Move[] = Object.entries(parts).filter(([, v]) => v > 0)
    .map(([to, amt]) => ({ id: uid('m'), week: c.weekStart, day: c.today, from: '_income', to, amt, income: id, month: c.month, spread }));
  return {
    incomes: [{ id, ts: x.ts ?? Date.now(), a: x.acct, amt: X, note: x.note.trim() || x.cat || 'Income', date: c.today, ...(x.cat ? { cat: x.cat } : {}), ...(x.inBase ? { inBase: true } : {}), ...(x.adj ? { adj: true } : {}) }, ...d.incomes],
    accounts: d.accounts.map(y => (y.id === x.acct ? { ...y, bal: y.type === 'card' ? y.bal - X : y.bal + X } : y)),
    moves: [...d.moves, ...moves]
  };
}

/** Changing an income's amount: the account follows, and its pocket split shrinks to fit if it's now bigger than the income. */
export function editIncomeAmount(d: Data, incId: string, amt: number, acct?: string, extra: Partial<Income> = {}): Partial<Data> {
  const inc = d.incomes.find(t => t.id === incId);
  if (!inc) return {};
  const val = whole(d, amt), to = acct ?? inc.a;
  const linked = incomeMoves(d.moves, inc), split = sum(linked.map(m => m.amt));
  let moves = d.moves;
  if (split > val && linked.length) {
    const parts = largestRemainder(val, linked.map(m => m.amt), scale(d));
    const by = new Map(linked.map((m, i) => [m.id, parts[i]]));
    moves = d.moves.map(m => (by.has(m.id) ? { ...m, amt: by.get(m.id)!, income: inc.id } : m)).filter(m => m.amt > 0);
  }
  const credit = (accts: Data['accounts'], id: string, n: number) => accts.map(a => (a.id === id ? { ...a, bal: a.type === 'card' ? a.bal - n : a.bal + n } : a));
  return {
    accounts: credit(credit(d.accounts, inc.a, -inc.amt), to, val),
    incomes: d.incomes.map(t => (t.id === inc.id ? { ...t, ...extra, amt: val, a: to, orig: val === t.amt ? t.orig : undefined } : t)),
    moves
  };
}

/** Deleting an income takes its money out of the account and its split out of the pockets. */
export function deleteIncome(d: Data, incId: string): Partial<Data> {
  const inc = d.incomes.find(t => t.id === incId);
  if (!inc) return {};
  const ids = new Set(incomeMoves(d.moves, inc).map(m => m.id));
  return {
    accounts: d.accounts.map(a => (a.id === inc.a ? { ...a, bal: a.type === 'card' ? a.bal + inc.amt : a.bal - inc.amt } : a)),
    incomes: d.incomes.filter(t => t.id !== inc.id),
    moves: d.moves.filter(m => !ids.has(m.id))
  };
}

/* ---------------- Mismatches ---------------- */
export const backingIncome = (d: Data, m: Move) => d.incomes.find(t => incomeMoves([m], t).length > 0);
export interface Mismatches {
  /** "New income" moves with no income behind them (e.g. the income was deleted before splits were linked). */
  orphan: Move[];
  /** Splits of income that's already counted in the typed monthly income. */
  included: Move[];
}
export function findMismatches(d: Data, c: Ctx): Mismatches {
  const orphan: Move[] = [], included: Move[] = [];
  incomeSplits(d, c).forEach(m => { const t = backingIncome(d, m); if (!t) orphan.push(m); else if (t.inBase) included.push(m); });
  return { orphan, included };
}
export const undoMoves = (d: Data, ids: string[]): Partial<Data> => { const s = new Set(ids); return { moves: d.moves.filter(m => !s.has(m.id)) }; };

/**
 * The typed monthly income already includes these extra incomes: stop adding them on top, and take their
 * pocket splits back out, except for the incomes listed in `keepSplits`.
 */
export function markIncluded(d: Data, incomeIds: string[], keepSplits: string[] = []): Partial<Data> {
  const ids = new Set(incomeIds), keep = new Set(keepSplits);
  const drop = new Set(d.incomes.filter(t => ids.has(t.id) && !keep.has(t.id)).flatMap(t => incomeMoves(d.moves, t).map(m => m.id)));
  return { incomes: d.incomes.map(t => (ids.has(t.id) ? { ...t, inBase: true } : t)), moves: d.moves.filter(m => !drop.has(m.id)) };
}
export const markNotIncluded = (d: Data, incomeId: string): Partial<Data> => ({ incomes: d.incomes.map(t => (t.id === incomeId ? { ...t, inBase: undefined } : t)) });

/* ---------------- Moving a pocket's leftover ---------------- */
/** Destination key for "send to the pocket's next period": a move from the pocket to itself, flagged `next`. */
export const NEXT = '_next';
/**
 * Moves money left in pocket `from` this week to other pockets and goals, `parts` per destination.
 * Pocket to pocket is only a transfer for this week: it never touches the month income or the month plan,
 * and the total of all pockets stays the same. Money sent to a goal leaves the pockets and is saved there.
 * Returns null if the parts are invalid (negative, unknown destination, or more than the pocket has left).
 */
export function transferLeftover(d: Data, c: Ctx, from: string, parts: Record<string, number>): Partial<Data> | null {
  const src = pocketStats(d, from, c);
  if (!src) return null;
  const entries = Object.entries(parts).map(([to, v]) => [to, whole(d, v)] as const).filter(([, v]) => v > 0);
  const known = (id: string) => id === NEXT || id !== from && (id === COVER || d.pockets.some(p => p.id === id) || d.goals.some(g => g.id === id));
  const total = sum(entries.map(([, v]) => v));
  if (!entries.length || entries.some(([to, v]) => !known(to) || v < 0) || total > Math.max(0, src.left) + 1e-9) return null;
  // A goal only gets money that's really in your accounts: while the pockets promise more than you have, leftovers cover that first.
  const toGoals = sum(entries.filter(([to]) => d.goals.some(g => g.id === to)).map(([, v]) => v));
  if (toGoals > goalRoom(d, c, from, parts) + 1e-9) return null;
  const moves: Move[] = entries.map(([to, amt]) => (to === NEXT ? { id: uid('m'), week: c.weekStart, day: c.today, from, to: from, amt, next: true } : { id: uid('m'), week: c.weekStart, day: c.today, from, to, amt }));
  const toGoal = new Map(entries.filter(([to]) => d.goals.some(g => g.id === to)));
  return {
    moves: [...d.moves, ...moves],
    goals: toGoal.size ? d.goals.map(g => (toGoal.has(g.id) ? { ...g, saved: g.saved + toGoal.get(g.id)! } : g)) : d.goals
  };
}

/** How much more your pockets still promise this month than your accounts have (0 when everything is covered). */
export const shortfallNow = (d: Data, c: Ctx) => Math.max(0, whole(d, monthSummary(d, c).real));
const floorTo = (d: Data, n: number) => Math.floor(n * scale(d) + 1e-9) / scale(d);

/**
 * The most of pocket `from`'s leftover that can go to savings goals in one move, next to the other `parts` of that move.
 * A goal is money set aside for real, so it can't take the part of the leftover that isn't in your accounts: while there
 * is a shortfall, the first part of any leftover covers it (whatever goes to "cover the shortfall" counts toward that).
 */
export function goalRoom(d: Data, c: Ctx, from: string, parts: Record<string, number> = {}): number {
  const src = pocketStats(d, from, c);
  if (!src) return 0;
  const isGoal = (k: string) => d.goals.some(g => g.id === k);
  const others = sum(Object.entries(parts).filter(([k]) => !isGoal(k) && k !== COVER).map(([, v]) => Math.max(0, v || 0)));
  const cover = Math.max(0, parts[COVER] || 0);
  return Math.max(0, floorTo(d, Math.max(0, src.left) - others - Math.max(cover, shortfallNow(d, c))));
}

/** Sending `amt` of a pocket's leftover to a goal, the honest way: the part the shortfall needs covers it, the rest goes to the goal. */
export function goalParts(d: Data, c: Ctx, from: string, goal: string, amt: number): Record<string, number> {
  const cover = Math.min(amt, shortfallNow(d, c)), rest = whole(d, amt - cover);
  return { ...(cover > 0 ? { [COVER]: cover } : {}), ...(rest > 0 ? { [goal]: rest } : {}) };
}

/**
 * What a pocket has really saved so far this period: its leftover beyond the share planned for its spending days still
 * ahead (today included). Taking only this part never leaves the coming days short. On the period's last day it's all
 * that's left. Mid-week, "left" still holds the money for the rest of the week, so it isn't savings yet.
 */
export function spareSoFar(d: Data, c: Ctx, id: string): number {
  const p = d.pockets.find(x => x.id === id), s = pocketStats(d, id, c);
  if (!p || !s || s.left <= 0) return 0;
  const pc = pocketCtx(p, c), on = new Set(daysOf(p)), days: string[] = [];
  for (let x = pc.weekStart; x <= pc.weekEnd; x = addDays(x, 1)) if (on.has(weekdayOf(x))) days.push(x);
  const ahead = days.filter(x => x >= c.today).length;
  const keep = !days.length || c.today >= pc.weekEnd ? 0 : Math.max(0, s.budget) * ahead / days.length;
  return Math.max(0, floorTo(d, s.left - keep));
}

/**
 * Covers a pocket's overspend with its own next period ("cover from next week"): the money arrives now and the
 * next period starts with that much less. Never more than the pocket is over. Null if there's nothing to cover.
 */
export function borrowNext(d: Data, c: Ctx, id: string, amt: number): Partial<Data> | null {
  const v = Math.min(whole(d, amt), overBy(d, c, id));
  if (!d.pockets.some(p => p.id === id) || !(v > 0)) return null;
  return { moves: [...d.moves, { id: uid('m'), week: c.weekStart, day: c.today, from: id, to: id, amt: v, borrow: true }] };
}

/* ---------------- Covering the shortfall with leftovers ---------------- */
/** Destination for leftover that is given up to cover the shortfall: it leaves the pockets and isn't spent. */
export const COVER = '_cover';

/** This week's leftover in each pocket (what could be given up), biggest first. */
export function leftovers(d: Data, c: Ctx) {
  return livePockets(d).map(p => ({ id: p.id, left: whole(d, Math.max(0, pocketStats(d, p.id, c)?.left ?? 0)) })).filter(x => x.left > 0).sort((a, b) => b.left - a.left);
}

/** A suggestion: take from the biggest leftovers first until the real shortfall is covered (or the leftovers run out). */
export function suggestCover(d: Data, c: Ctx): Record<string, number> {
  let need = whole(d, Math.max(0, monthSummary(d, c).real));
  const out: Record<string, number> = {};
  for (const x of leftovers(d, c)) { if (need <= 0) break; const take = Math.min(x.left, need); out[x.id] = take; need = whole(d, need - take); }
  return out;
}

/* ---------------- Refilling an over-budget pocket from the others ---------------- */
/** How far over budget a pocket is this period (0 if it isn't). */
export const overBy = (d: Data, c: Ctx, id: string) => whole(d, Math.max(0, -(pocketStats(d, id, c)?.left ?? 0)));

/** A suggestion: take from the other pockets with the most left until the overspend is covered (or they run out). */
export function suggestRefill(d: Data, c: Ctx, id: string): Record<string, number> {
  let need = overBy(d, c, id);
  const out: Record<string, number> = {};
  for (const x of leftovers(d, c)) { if (need <= 0) break; if (x.id === id) continue; const take = Math.min(x.left, need); out[x.id] = take; need = whole(d, need - take); }
  return out;
}

/** Moves leftover from several pockets into pocket `id` (per pocket, never more than it has left). Only this period changes. */
export function refillFrom(d: Data, c: Ctx, id: string, parts: Record<string, number>): Partial<Data> | null {
  if (!d.pockets.some(p => p.id === id)) return null;
  let cur = d; let any = false;
  for (const [from, v] of Object.entries(parts)) {
    if (!(v > 0)) continue;
    const p = from === id ? null : transferLeftover(cur, c, from, { [id]: v });
    if (!p) return null;
    cur = { ...cur, ...p }; any = true;
  }
  return any ? { moves: cur.moves } : null;
}

/** Gives up leftover from several pockets at once (per pocket, never more than it has left this week). */
export function coverWith(d: Data, c: Ctx, parts: Record<string, number>): Partial<Data> | null {
  let cur = d; let any = false;
  for (const [pid, v] of Object.entries(parts)) {
    if (!(v > 0)) continue;
    const p = transferLeftover(cur, c, pid, { [COVER]: v });
    if (!p) return null;
    cur = { ...cur, ...p }; any = true;
  }
  return any ? { moves: cur.moves } : null;
}
