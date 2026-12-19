// Adding money to a savings goal by hand. The money stays in your accounts but is set aside, so it stops counting as
// money to spend (see the 'goal' lines in free.ts and `goals` in monthSummary), and the pockets shrink to make room.
import type { Data } from './types';
import type { Ctx } from './dates';
import { coverView, tiedBills } from './free';
import { applyRestOfMonth, remainingAmounts } from './monthChange';
import { largestRemainder, unitsFor } from './split';

export interface GoalCut {
  /** The amount, in whole units. */ amt: number;
  /** The part paid by money no pocket uses this month (what "Left over in {month}" shows). */ spare: number;
  /** What each pocket gives up for the rest of the month. */ cuts: Record<string, number>;
  /** Their total. */ fromPockets: number;
  /** What neither covers: after saving it, your pockets promise this much more than you have. */ short: number;
}

/**
 * How `amt` put into a goal is paid for: first money that's left over this month after every pocket, bill and card,
 * then what the pockets still have this month, each in proportion to it. A pocket never gives up what its unpaid
 * bills need.
 */
export function goalCut(d: Data, c: Ctx, amt: number): GoalCut {
  const u = unitsFor(d.settings.currency), whole = (n: number) => Math.round(n * u) / u, floor = (n: number) => Math.floor(n * u + 1e-9) / u;
  const X = Math.max(0, whole(amt));
  const spare = Math.min(X, Math.max(0, floor(coverView(d, c).left)));
  const room = Object.entries(remainingAmounts(d, c)).map(([id, left]) => [id, Math.max(0, floor(left - tiedBills(d, c, id)))] as const).filter(([, v]) => v > 0);
  const total = room.reduce((a, [, v]) => a + v, 0), take = Math.min(X - spare, total);
  const parts = take > 0 ? largestRemainder(take, room.map(([, v]) => v), u) : [];
  const cuts = Object.fromEntries(room.map(([id], i) => [id, parts[i] ?? 0]).filter(([, v]) => (v as number) > 0));
  return { amt: X, spare, cuts, fromPockets: whole(take), short: whole(X - spare - take) };
}

/** Puts `amt` into goal `id` and takes it out of the pockets for the rest of this month, as goalCut says. */
export function saveToGoal(d: Data, c: Ctx, id: string, amt: number): Partial<Data> {
  const k = goalCut(d, c, amt), u = unitsFor(d.settings.currency);
  const goals = d.goals.map(g => (g.id === id ? { ...g, saved: Math.round((g.saved + k.amt) * u) / u } : g));
  if (!k.fromPockets) return { goals };
  const before = remainingAmounts(d, c), want = Object.fromEntries(Object.keys(before).map(p => [p, before[p] - (k.cuts[p] ?? 0)]));
  // An earlier adjustment this month is spread again from today (applyRestOfMonth), which shifts what each pocket has
  // left; so measure the result and correct the targets until every pocket ends exactly where it should.
  let ask = { ...want }, patch = applyRestOfMonth(d, c, ask, before);
  for (let i = 0; i < 4; i++) {
    const got = remainingAmounts({ ...d, ...patch }, c), off = Object.keys(want).filter(p => got[p] !== want[p]);
    if (!off.length) break;
    ask = Object.fromEntries(Object.keys(want).map(p => [p, ask[p] + want[p] - got[p]]));
    patch = applyRestOfMonth(d, c, ask, before);
  }
  // Only the pockets change; saving to a goal doesn't count as doing the month change.
  const { settings: _settings, ...rest } = patch;
  return { ...rest, goals };
}
