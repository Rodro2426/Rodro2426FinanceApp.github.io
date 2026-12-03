import { describe, expect, it } from 'vitest';
import { makeCtx } from './dates';
import { monthPlanOf, withMonthPlan } from './derive';

// The pocket window's "Rearrange my pockets": a pocket set to a new month amount.
const c = makeCtx(4, '2026-11-20'), next = makeCtx(4, '2026-12-20');

describe('withMonthPlan: rearranging another pocket from the pocket window', () => {
  it('a half pocket lands on the new month amount, this month and the next', () => {
    const p = { id: 'a', name: 'A', weeklyStr: '100000', hue: 1, period: 'half' as const };
    const q = withMonthPlan(p, 150000, c);
    expect(monthPlanOf(q, c)).toBe(150000);
    expect(monthPlanOf(q, next)).toBe(150000);
  });
  it('a half pocket created mid-month keeps its shape: this month is v, later months scale by the same factor', () => {
    const p = { id: 'a', name: 'A', weeklyStr: '100000', hue: 1, period: 'half' as const, start: { from: '2026-11-16', amt: 40000 } };
    expect(monthPlanOf(p, c)).toBe(140000);
    const q = withMonthPlan(p, 100000, c);
    expect(Math.abs(monthPlanOf(q, c) - 100000)).toBeLessThan(5);
    // It was 200000 a month once the first quincena's cut is gone; lowered by 100/140, that's about 142857.
    expect(Math.abs(monthPlanOf(q, next) - 200000 * 100000 / 140000)).toBeLessThan(5);
  });
  it('a weekly pocket with custom days, and one that was at zero', () => {
    const p = { id: 'w', name: 'W', weeklyStr: '80000', hue: 1, days: [0, 1, 2, 3, 4] };
    expect(Math.abs(monthPlanOf(withMonthPlan(p, 300000, c), c) - 300000)).toBeLessThan(5);
    const z = { id: 'z', name: 'Z', weeklyStr: '0', hue: 1 };
    expect(Math.abs(monthPlanOf(withMonthPlan(z, 200000, c), c) - 200000)).toBeLessThan(5);
  });
});

// The Save order of the pocket window: withMonthPlan on the stored pockets, then applyRestOfMonth with `before` read from
// the data that already had those changes. The leftover that "before" promised must be what the store then shows.
import 'fake-indexeddb/auto';
import { emptyData, sampleData } from './seed';
import { makeAccount, makeIncome } from './setup';
import { monthRoom } from './free';
import { applyRestOfMonth } from './monthChange';
import type { Data } from './types';

describe('withMonthPlan then applyRestOfMonth', () => {
  it('rest-of-month change lands on top of the new regular amount', () => {
    const e = emptyData(sampleData());
    const acct = makeAccount(e, 'Bank', 0);
    const made = makeIncome(4_000_000, 'month', 30, acct.id, '2026-11-01');
    const d: Data = { ...e, settings: { ...e.settings, currency: 'COP' }, accounts: [acct], incomeStr: made.incomeStr, bills: made.bills,
      pockets: [{ id: 'f', name: 'F', weeklyStr: '400000', hue: 1, period: 'half' }, { id: 'b', name: 'B', weeklyStr: '300000', hue: 2, period: 'month' }], expenses: [] };
    const cc = makeCtx(4, '2026-11-10');
    const dReg: Data = { ...d, pockets: d.pockets.map(o => (o.id === 'f' ? withMonthPlan(o, 600_000, cc) : o)) };
    expect(monthPlanOf(dReg.pockets[0], cc)).toBe(600_000);
    const before = Object.fromEntries(monthRoom(dReg, cc, 'x').pockets.map(o => [o.id, o.left]));
    const target = before.f - 50_000;
    const out = { ...dReg, ...applyRestOfMonth(dReg, cc, { f: target }, before) };
    const after = Object.fromEntries(monthRoom(out, cc, 'x').pockets.map(o => [o.id, o.left]));
    expect(Math.abs(after.f - target)).toBeLessThan(5);
    expect(after.b).toBe(before.b);
  });
});

describe('start amt 0 for a half pocket created in the first quincena', () => {
  it('only the first quincena is 0; the month plan is one full quincena', () => {
    const p = { id: 'a', name: 'A', weeklyStr: '100000', hue: 1, period: 'half' as const, start: { from: '2026-11-01', amt: 0 } };
    expect(monthPlanOf(p, makeCtx(4, '2026-11-20'))).toBe(100000);
    expect(monthPlanOf(p, makeCtx(4, '2026-12-20'))).toBe(200000); // start.from is November: December untouched
  });
});
