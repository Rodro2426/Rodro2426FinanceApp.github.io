// The arrows on Insights: one period at a time, whole, without skipping or repeating days.
import { describe, expect, it } from 'vitest';
import { addDays, ctxAt } from './dates';
import { catPie, periodStart, stepPeriod } from './insights';
import { sampleData } from './seed';

describe('moving between periods', () => {
  for (const mode of ['week', 'month', 'year'] as const) it(`${mode}: goes back with no gaps and comes back the same way`, () => {
    let c = ctxAt('2027-01-01'); const ends: string[] = [];
    for (let i = 0; i < 30; i++) { const to = stepPeriod(c, mode, -1); expect(to).toBe(addDays(periodStart(c, mode), -1)); ends.push(to); c = ctxAt(to); }
    for (let i = ends.length - 2; i >= 0; i--) { const to = stepPeriod(c, mode, 1); expect(to).toBe(ends[i]); c = ctxAt(to); }
  });
  it('a past month counts whole, and the months add up to the year', () => {
    const d = sampleData('2027-01-20'); let months = 0;
    for (let c = ctxAt('2026-12-31'); c.month >= '2026-01'; c = ctxAt(stepPeriod(c, 'month', -1))) months += catPie(d, c, 'month').total;
    const year = catPie(d, ctxAt('2026-12-31'), 'year').total; expect(year).toBeGreaterThan(0); expect(months).toBeCloseTo(year, 0);
  });
});
