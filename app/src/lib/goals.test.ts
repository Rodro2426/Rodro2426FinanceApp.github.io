import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { makeCtx } from './dates';
import { emptyData, sampleData } from './seed';
import { coverView, freeView } from './free';
import { monthSummary, pocketToSpend, transferLeftover } from './plan';
import { goalCut, saveToGoal } from './goals';

// November 2026, today Wednesday Nov 4. Two weekly pockets, no bills, a bank account and a goal.
const c = makeCtx(4, '2026-11-04');
const apply = (d: Data, p: Partial<Data>): Data => ({ ...d, ...p });
function base(bal: number, saved = 0): Data {
  const e = emptyData(sampleData());
  return {
    ...e, settings: { ...e.settings, currency: 'COP', weeks: 4 }, incomeStr: '1000000',
    pockets: [{ id: 'food', name: 'Food', weeklyStr: '60000', hue: 60 }, { id: 'fun', name: 'Fun', weeklyStr: '40000', hue: 200 }],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal, hue: 85 }],
    expenses: [], incomes: [], moves: [], bills: [], monthIncome: undefined,
    goals: [{ id: 'trip', name: 'Trip', saved, target: 1000000, months: 6, hue: 30 }]
  };
}
const toSpend = (d: Data) => pocketToSpend(d, 'food', c) + pocketToSpend(d, 'fun', c);

describe('saving to a goal', () => {
  it('goal money stops counting as free to spend, and as money for the pockets', () => {
    const d0 = base(2000000), d1 = base(2000000, 300000);
    expect(freeView(d1, c).left).toBe(freeView(d0, c).left - 300000);
    expect(coverView(d1, c).left).toBe(coverView(d0, c).left - 300000);
    expect(monthSummary(d1, c).real).toBe(monthSummary(d0, c).real + 300000);
  });

  it('pockets fully covered by the accounts: the goal shrinks them for the rest of the month, by exactly the amount', () => {
    const d0 = base(0);
    const d = apply(d0, { accounts: [{ ...d0.accounts[0], bal: toSpend(d0) }] }); // nothing to spare
    expect(coverView(d, c).left).toBe(0);
    const k = goalCut(d, c, 50000);
    expect(k).toMatchObject({ amt: 50000, spare: 0, fromPockets: 50000, short: 0 });
    expect(k.cuts.food + k.cuts.fun).toBe(50000);
    expect(k.cuts.food).toBeGreaterThan(k.cuts.fun); // in proportion to what each still has
    const d1 = apply(d, saveToGoal(d, c, 'trip', 50000));
    expect(d1.goals[0].saved).toBe(50000);
    expect(toSpend(d1)).toBe(toSpend(d) - 50000);
    expect(pocketToSpend(d1, 'food', c)).toBe(pocketToSpend(d, 'food', c) - k.cuts.food);
    // Still balanced: nothing left over, nothing short, and the accounts are untouched.
    expect(coverView(d1, c).left).toBe(0);
    expect(monthSummary(d1, c).real).toBe(monthSummary(d, c).real);
    expect(d1.accounts).toEqual(d.accounts);
    // It isn't the month change.
    expect(saveToGoal(d, c, 'trip', 50000).settings).toBeUndefined();
  });

  it('money no pocket uses pays first; only the rest comes off the pockets', () => {
    const d0 = base(0);
    const d = apply(d0, { accounts: [{ ...d0.accounts[0], bal: toSpend(d0) + 30000 }] });
    expect(goalCut(d, c, 20000)).toMatchObject({ spare: 20000, fromPockets: 0, short: 0 });
    const same = apply(d, saveToGoal(d, c, 'trip', 20000));
    expect(toSpend(same)).toBe(toSpend(d));
    expect(coverView(same, c).left).toBe(10000);
    const k = goalCut(d, c, 50000);
    expect(k).toMatchObject({ spare: 30000, fromPockets: 20000, short: 0 });
    const d1 = apply(d, saveToGoal(d, c, 'trip', 50000));
    expect(toSpend(d1)).toBe(toSpend(d) - 20000);
    expect(coverView(d1, c).left).toBe(0);
  });

  it('more than the pockets have left: they go to zero and the rest shows as short', () => {
    const d0 = base(0);
    const d = apply(d0, { accounts: [{ ...d0.accounts[0], bal: toSpend(d0) }] });
    const all = toSpend(d), k = goalCut(d, c, all + 7000);
    expect(k).toMatchObject({ fromPockets: all, short: 7000 });
    const d1 = apply(d, saveToGoal(d, c, 'trip', all + 7000));
    expect(toSpend(d1)).toBe(0);
    expect(coverView(d1, c).left).toBe(-7000);
  });

  it('no pockets: only the goal changes', () => {
    const d = { ...base(500000), pockets: [] };
    const p = saveToGoal(d, c, 'trip', 100000);
    expect(p).toEqual({ goals: [{ ...d.goals[0], put: { m: '2026-11', amt: 100000 }, saved: 100000 }] });
    expect(freeView(apply(d, p), c).left).toBe(freeView(d, c).left - 100000);
  });

  it('leaving the goal line out of the summary counts it as money again', () => {
    const d = base(2000000, 300000), off = { ...d, settings: { ...d.settings, freeOff: ['goal:trip'] } };
    expect(freeView(off, c).left).toBe(freeView(base(2000000), c).left);
    expect(monthSummary(off, c).goals).toBe(0);
  });
});

describe('saving to a goal: edge cases', () => {
  const bal0 = (d: Data) => apply(d, { accounts: [{ ...d.accounts[0], bal: toSpend(d) }] });
  it('a quincena and a monthly pocket give up exactly the amount, on the 16th and in February', () => {
    for (const [today, amt] of [['2026-11-16', 70001], ['2026-02-27', 30001], ['2026-11-30', 50000]] as const) {
      const cc = makeCtx(4, today), e = base(0);
      const d0: Data = { ...e, pockets: [...e.pockets, { id: 'half', name: 'Half', weeklyStr: '150000', hue: 1, period: 'half' }, { id: 'mon', name: 'Mon', weeklyStr: '200000', hue: 2, period: 'month' }] };
      const ts = (x: Data) => ['food', 'fun', 'half', 'mon'].reduce((a, i) => a + pocketToSpend(x, i, cc), 0);
      const d = apply(d0, { accounts: [{ ...d0.accounts[0], bal: ts(d0) }] });
      const d1 = apply(d, saveToGoal(d, cc, 'trip', amt));
      expect(ts(d1)).toBe(ts(d) - amt);
      expect(coverView(d1, cc).left).toBe(0);
    }
  });
  it('transferring a pocket leftover to the goal leaves the shortfall alone; covering reduces it', () => {
    const d = bal0(base(0));
    expect(monthSummary(apply(d, transferLeftover(d, c, 'food', { trip: 10000 })!), c).real).toBe(monthSummary(d, c).real);
  });
  // BUG (applyRestOfMonth shortcut): with an adjustment already set this month, its `from` is moved to today, so it is
  // re-spread and the pockets give up a different amount than goalCut says. Here food was +40.000 from the 1st.
  it('with an earlier adjustment in the same month, the pockets still give up exactly the amount', () => {
    const cc = makeCtx(4, '2026-11-18'), e = base(0);
    const d0: Data = { ...e, pockets: [e.pockets[0], { id: 'half', name: 'Half', weeklyStr: '150000', hue: 1, period: 'half' }], monthIncome: { '2026-11': { amt: 1000000, from: '2026-11-01', adj: { food: 40000 } } } };
    const ts = (x: Data) => pocketToSpend(x, 'food', cc) + pocketToSpend(x, 'half', cc);
    const d = apply(d0, { accounts: [{ ...d0.accounts[0], bal: ts(d0) }] });
    const d1 = apply(d, saveToGoal(d, cc, 'trip', 50000));
    expect(ts(d1)).toBe(ts(d) - 50000);
    expect(coverView(d1, cc).left).toBe(0);
  });
});
