// Adding money to a savings goal by hand. The money stays in your accounts but is set aside, so it stops counting as
// money to spend (see the 'goal' lines in free.ts and `goals` in monthSummary), and the pockets shrink to make room.
import type { Data } from './types';
import type { Ctx } from './dates';
import { coverView, tiedBills } from './free';
import { applyRestOfMonth, remainingAmounts } from './monthChange';
import { largestRemainder, unitsFor } from './split';
import { canHoldBoxes, logPut, newBox, putInBox } from './boxes';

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
  const k = goalCut(d, c, amt);
  const goals = d.goals.map(g => (g.id === id ? { ...logPut(g, k.amt, c.month), saved: Math.round((g.saved + k.amt) * 1e6) / 1e6 } : g));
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

/** Where the money of a goal goes: a box that's already there, or a new one in the account. */
export type BoxPick = { id: string } | { name: string; rate: number };

/** Moves `amt` from account `acct` into a box for goal `id`. `kept`: the goal already had it saved, so only where it is changes. */
export function setAsideIn(d: Data, c: Ctx, f: { goal: string; amt: number; acct: string; box: BoxPick; kept?: boolean }): Partial<Data> {
  const parent = d.accounts.find(a => a.id === f.acct), g = d.goals.find(x => x.id === f.goal);
  if (!parent || !g || !(f.amt > 0)) return {};
  let patch: Partial<Data> = {}, box = 'id' in f.box ? f.box.id : '';
  if (!('id' in f.box)) { patch = newBox(d, parent, { ...f.box, amt: 0, hue: g.hue }); box = patch.accounts![patch.accounts!.length - 1].id; }
  patch = { ...patch, ...putInBox({ ...d, ...patch }, g.id, parent.id, box, f.amt, f.kept) };
  return f.kept ? patch : { ...patch, ...saveToGoal({ ...d, ...patch }, c, g.id, f.amt) };
}

/** Accounts a goal's money can come from: yours, and able to hold boxes. */
export const boxAccounts = (d: Data) => d.accounts.filter(a => canHoldBoxes(a) && !a.notMine);
/** After income `id` arrives: remember to ask if some goes to a goal, when there's a goal to fill and somewhere to keep it. */
export const offerGoal = (d: Data, id: string): Partial<Data> => {
  const inc = d.incomes.find(x => x.id === id);
  return inc && !d.accounts.find(a => a.id === inc.a)?.notMine && boxAccounts(d).length && d.goals.some(g => g.saved < g.target) ? { settings: { ...d.settings, goalOffer: id } } : {};
};
