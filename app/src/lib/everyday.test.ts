import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { addDays, ctxAt, daysInMonth } from './dates';
import { sampleData } from './seed';
import { allStats, dayStats, monthPlanOf, monthStats, periodAt, weekBase } from './derive';
import { netWorth } from './networth';
import { addExtraIncome, deleteIncome, leftovers, monthSummary, suggestCover } from './plan';
import { cashflow, compareBudgets, expenseCats, incomeCats, netWorthAt } from './reports';
import { catDeltas, catPie, pocketPace, weekdayAverages } from './insights';
import { sharesOf } from './shares';
import { comingUp, yearMonths, yearTable } from './yearPlan';
import { findings } from './checkup';
import { freeView, monthBills } from './free';
import { buildAiSheet } from './aiSheet';
import { runSchedule } from './schedule';

// The whole money engine on many days in a row (two years, one of them a leap year), with weekly, 15-day and monthly pockets:
// nothing may throw or give NaN, and the pieces must add up. It catches the "only breaks on the 31st" kind of bug.

/** Every number inside `x` that isn't a real number, with its path. */
const broken = (x: unknown, at = ''): string[] =>
  typeof x === 'number' ? (isFinite(x) ? [] : [at]) : typeof x === 'string' ? (/NaN|undefined|Invalid/.test(x) ? [`${at} "${x}"`] : [])
    : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => broken(v, `${at}.${k}`)) : [];

const mixed = (day: string): Data => { const d = sampleData(day); return { ...d, pockets: d.pockets.map((p, i) => ({ ...p, period: (['week', 'half', 'month'] as const)[i % 3] })) }; };

const DAYS = Array.from({ length: 731 }, (_, i) => addDays('2027-01-01', i));

describe('every day of two years', () => {
  it('no function throws or gives a broken number', { timeout: 60_000 }, () => {
    const bad = new Set<string>();
    // Every third day, plus the edges of each month.
    for (const day of DAYS.filter((x, i) => i % 3 === 0 || +x.slice(8) <= 2 || +x.slice(8) >= 28 || /-1[56]$/.test(x))) {
      const d = mixed(day), c = ctxAt(day), run = (name: string, f: () => unknown) => { try { broken(f()).slice(0, 2).forEach(b => bad.add(`${name}${b} on ${day}`)); } catch (e) { bad.add(`${name} threw on ${day}: ${(e as Error).message}`); } };
      run('allStats', () => allStats(d, c)); run('dayStats', () => d.pockets.map(p => dayStats(d, p.id, c))); run('monthStats', () => d.pockets.map(p => monthStats(d, p.id, c)));
      run('summary', () => monthSummary(d, c)); run('leftovers', () => leftovers(d, c)); run('cover', () => suggestCover(d, c)); run('free', () => freeView(d, c)); run('bills', () => monthBills(d, c));
      run('pies', () => (['week', 'month', 'year'] as const).map(m => catPie(d, c, m))); run('deltas', () => [catDeltas(d, c), pocketPace(d, c), weekdayAverages(d, c)]); run('shares', () => sharesOf(d, c));
      run('reports', () => [cashflow(d, [c.month]), compareBudgets(d, c, 'week'), compareBudgets(d, c, 'month'), expenseCats(d, c, 'all'), incomeCats(d, c, 'year')]);
      run('year', () => [yearMonths(d, day.slice(0, 4), day), yearTable(d, day.slice(0, 4), day), comingUp(d, day)]); run('checkup', () => findings(d, c)); run('net worth', () => netWorth(d)); run('schedule', () => runSchedule(d));
      if (day.endsWith('-01')) run('AI sheet', () => buildAiSheet(d, [c.month], 'all'));
    }
    expect([...bad].slice(0, 20)).toEqual([]);
  });

  it("a weekly pocket's weeks add up to its month plan", () => {
    const p = { ...sampleData('2027-01-10').pockets[0], weeklyStr: '100000', period: 'week' as const, start: undefined };
    for (let i = 0; i < 24; i++) {
      const m = `${2027 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, last = `${m}-${daysInMonth(m)}`;
      let sum = 0;
      for (let [a, b] = periodAt(p, `${m}-01`); a <= last; [a, b] = periodAt(p, addDays(b, 1))) sum += weekBase(p, a);
      expect([m, Math.abs(sum - monthPlanOf(p, ctxAt(last))) <= 6]).toEqual([m, true]); // 6 weeks, each rounded to the peso
    }
  });

  it('net worth on the screen and in the report agree', () => {
    const day = '2027-05-20', d = { ...sampleData(day), cdts: [] }; // same day, same accounts
    expect(Math.round(netWorthAt(d, day))).toBe(Math.round(netWorth(d).total));
  });

  it('adding an income and deleting it leaves everything as it was', () => {
    const d = mixed('2027-05-20'), c = ctxAt('2027-05-20'), a = d.accounts.find(x => x.type === 'bank')!.id;
    for (const dist of ['budget', 'even'] as const) {
      const y = { ...d, ...addExtraIncome(d, c, { amt: 123457, acct: a, note: 'x', toPockets: 100001, mode: 'week', dist: dist as never }) };
      const z = { ...y, ...deleteIncome(y, y.incomes.find(t => !d.incomes.some(o => o.id === t.id))!.id) };
      expect(z.accounts.map(x => x.bal)).toEqual(d.accounts.map(x => x.bal)); expect(z.moves).toEqual(d.moves); expect(z.incomes.length).toBe(d.incomes.length);
    }
  });

  it("the Excel net worth leaves out accounts that aren't yours", () => {
    const d = sampleData(), total = (x: Data) => buildAiSheet(x, [ctxAt().month], 'all').sections.flatMap(s => s.rows).find(r => String(r[0]).startsWith('Net worth'))![2] as { v: number };
    const card = d.accounts.find(a => a.type === 'card')!;
    expect(total({ ...d, accounts: d.accounts.map(a => (a.id === card.id ? { ...a, notMine: true } : a)) }).v).toBe(total(d).v + card.bal);
  });
});
