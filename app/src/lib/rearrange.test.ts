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
