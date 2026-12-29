import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data, Expense } from './types';
import { makeCtx } from './dates';
import { sampleData } from './seed';
import { monthSummary, shortfallNow } from './plan';
import { applyCut, findings, markOk, restOfMonthCut } from './checkup';
import { catDeltas, catPie, spendBars, offUsual, topStores, weekdayAverages } from './insights';

const TODAY = '2026-11-11', c = makeCtx(4, TODAY);
const base = (): Data => ({ ...sampleData(TODAY), moves: [] });
// All the money in one account (cards owe nothing), so the balance is exactly `bal`.
const withBank = (d: Data, bal: number): Data => ({ ...d, accounts: d.accounts.map((a, i) => ({ ...a, notMine: false, bal: i === 0 ? bal : 0, ...(i === 0 && a.type === 'card' ? { type: 'bank' as const } : {}) })) });
const exp = (o: Partial<Expense>): Expense => ({ id: 'x' + Math.random(), ts: Date.parse(TODAY), p: '', a: 'bank', amt: 10000, note: 'Test', date: TODAY, tags: [], cat: 'Food', sub: '', ...o });

describe('check-up: start clean from today', () => {
  it('lowers the rest of the month just enough that the pockets promise what the accounts hold', () => {
    const d0 = withBank(base(), 0), s0 = monthSummary(d0, c);
    const d = withBank(d0, s0.balance + s0.real - 150000); // the pockets promise 150.000 more than the accounts hold
    const need = shortfallNow(d, c);
    expect(need).toBeGreaterThan(0);
    const cut = restOfMonthCut(d, c)!;
    expect(cut.cut).toBe(need);
    expect(Object.values(cut.before).reduce((a, x) => a + x, 0) - Object.values(cut.after).reduce((a, x) => a + x, 0)).toBe(need);
    Object.keys(cut.before).forEach(id => expect(cut.after[id]).toBeLessThanOrEqual(cut.before[id]));
    const d1 = { ...d, ...applyCut(d, c)! };
    expect(shortfallNow(d1, c)).toBe(0);
    // Accounts and income don't change: only what the pockets promise.
    expect(monthSummary(d1, c).balance).toBe(monthSummary(d, c).balance);
    expect(monthSummary(d1, c).income).toBe(monthSummary(d, c).income);
  });
  it('does nothing when nothing is short', () => {
    const d = withBank(base(), 99000000);
    expect(restOfMonthCut(d, c)).toBeNull();
    expect(applyCut(d, c)).toBeNull();
  });
});

describe('check-up: findings', () => {
  it('flags the same purchase saved twice in a few minutes, and stays quiet once marked fine', () => {
    const t = Date.parse(TODAY);
    const d = { ...withBank(base(), 99000000), expenses: [exp({ id: 'a', ts: t, note: 'Rappi', amt: 42000 }), exp({ id: 'b', ts: t + 60000, note: 'rappi ', amt: 42000 })] };
    const f = findings(d, c).filter(x => x.kind === 'dup');
    expect(f).toHaveLength(1);
    expect(f[0].ids).toEqual(['a', 'b']);
    expect(findings({ ...d, ...markOk(d, f[0].id) }, c).some(x => x.kind === 'dup')).toBe(false);
  });
  it('two equal purchases hours apart are not duplicates', () => {
    const t = Date.parse(TODAY);
    const d = { ...withBank(base(), 99000000), expenses: [exp({ id: 'a', ts: t }), exp({ id: 'b', ts: t + 3 * 3600000 })] };
    expect(findings(d, c).some(x => x.kind === 'dup')).toBe(false);
  });
  it('flags dates in the future and a pocket that no longer exists', () => {
    const d = { ...withBank(base(), 99000000), expenses: [exp({ id: 'f', date: '2026-11-20' }), exp({ id: 'g', p: 'gone' })] };
    const kinds = findings(d, c).map(x => x.kind);
    expect(kinds).toContain('future');
    expect(kinds).toContain('noPocket');
  });
  it('flags an amount far bigger than usual for its category', () => {
    const usual = Array.from({ length: 6 }, (_, i) => exp({ id: 'u' + i, date: `2026-10-0${i + 1}`, amt: 20000, cat: 'Taxi', note: 'Taxi ' + i }));
    const d = { ...withBank(base(), 99000000), expenses: [...usual, exp({ id: 'big', amt: 200000, cat: 'Taxi', note: 'Taxi' })] };
    expect(findings(d, c).filter(x => x.kind === 'big').map(x => x.ids[0])).toEqual(['big']);
  });
  it('reports the shortfall', () => {
    const d = withBank(base(), 0);
    expect(findings(d, c).find(x => x.kind === 'short')?.amt).toBe(shortfallNow(d, c));
  });
});

describe('insights numbers', () => {
  it('categories compare with last month up to the same day', () => {
    const d = { ...base(), expenses: [exp({ cat: 'Food', amt: 3000 }), exp({ cat: 'Food', date: '2026-10-03', amt: 2000 }), exp({ cat: 'Food', date: '2026-10-28', amt: 50000 }), exp({ cat: 'Taxi', amt: 100 })] };
    const rows = catDeltas(d, c);
    expect(rows[0]).toEqual({ name: 'Food', sum: 3000, prev: 2000, pct: 0.5 });
    expect(rows[1].pct).toBeNull();
  });
  it('top stores group by name, ignoring case', () => {
    const d = { ...base(), expenses: [exp({ note: 'Éxito', amt: 100 }), exp({ note: 'éxito', amt: 200, ts: 5 }), exp({ note: 'Uber', amt: 50 })] };
    expect(topStores(d, c)).toEqual([{ name: 'Éxito', n: 2, sum: 300 }, { name: 'Uber', n: 1, sum: 50 }]);
  });
  it('weekday averages divide by how many of each weekday there were', () => {
    // 2026-11-11 is a Wednesday. One expense on it, the first expense ever: one Wednesday in range.
    const d = { ...base(), expenses: [exp({ amt: 7000 })] };
    const w = weekdayAverages(d, c);
    expect(w.avg[2]).toBe(7000);
    expect(w.avg.filter((x, i) => i !== 2).every(x => x === 0)).toBe(true);
  });
});

describe('check-up: cut edge cases', () => {
  const short = (d0: Data, day: string, by: number) => {
    const cc = makeCtx(4, day), d = withBank(d0, 0), s = monthSummary(d, cc);
    return { cc, d: withBank(d, s.balance + s.real - by) };
  };
  const setup = (day: string, mut: (d: Data) => Data, by = 150000) => { const x = short(mut(base()), day, by); return x; };
  const days = ['2026-11-02', '2026-11-16', '2026-11-30', '2026-12-01', '2027-02-28'];
  it('brings the shortfall to zero for half-month, monthly, off and carry-over pockets, on period boundaries', () => {
    const muts: ((d: Data) => Data)[] = [
      d => d,
      d => ({ ...d, pockets: d.pockets.map((p, i) => (i % 2 ? { ...p, period: 'half' as const } : p)) }),
      d => ({ ...d, pockets: d.pockets.map((p, i) => (i === 0 ? { ...p, period: 'month' as const } : i === 1 ? { ...p, off: true } : p)) }),
      d => ({ ...d, pockets: d.pockets.map(p => ({ ...p, carry: '2026-11-01' })) }),
    ];
    for (const day of days) for (const m of muts) {
      const { cc, d } = setup(day, m);
      const need = shortfallNow(d, cc), patch = applyCut(d, cc);
      if (need <= 0) { expect(patch).toBeNull(); continue; }
      const d1 = { ...d, ...patch! };
      expect(shortfallNow(d1, cc)).toBe(0);
      expect(monthSummary(d1, cc).balance).toBe(monthSummary(d, cc).balance);
      expect(monthSummary(d1, cc).income).toBe(monthSummary(d, cc).income);
      expect(applyCut(d1, cc)).toBeNull(); // a second press does nothing
    }
  });
  it('still reaches zero when the month already has adjustments (they are spread again from today)', () => {
    for (const day of ['2026-11-02', '2026-11-11', '2026-11-16', '2027-02-28']) {
      const { cc, d } = setup(day, d0 => ({ ...d0, monthIncome: { [day.slice(0, 7)]: { amt: 4000000, from: day.slice(0, 7) + '-01', adj: { [d0.pockets[0].id]: -37333, [d0.pockets[2].id]: 51111 } } } }));
      const d1 = { ...d, ...applyCut(d, cc)! };
      expect(shortfallNow(d1, cc)).toBe(0);
      expect(applyCut(d1, cc)).toBeNull();
    }
  });
  it('cuts only what the pockets have: with less than the shortfall nothing goes negative', () => {
    const { cc, d } = setup('2026-11-30', d0 => d0, 99000000);
    const x = restOfMonthCut(d, cc)!;
    Object.values(x.after).forEach(v => expect(v).toBeGreaterThanOrEqual(0));
    expect(x.cut).toBeLessThanOrEqual(shortfallNow(d, cc));
  });
});

describe('insights: the pie against what is usual', () => {
  const run = (day: string, mode: 'week' | 'month' | 'year', xs: [string, number, string?][]) =>
    catPie({ ...base(), expenses: xs.map(([date, amt, cat]) => exp({ date, amt, cat: cat ?? 'Food' })) }, makeCtx(4, day), mode);
  it('month: the average of the last 3 months up to the same day', () => {
    const p = run('2026-11-11', 'month', [['2026-08-01', 300], ['2026-09-05', 600], ['2026-10-11', 900], ['2026-10-12', 99999], ['2026-11-02', 1000], ['2026-11-11', 500], ['2026-11-12', 7777]]);
    expect(p).toMatchObject({ from: '2026-11-01', to: '2026-11-11', total: 1500, usual: 600, periods: 3 });
    expect(p.rows).toEqual([{ name: 'Food', sum: 1500, n: 2, usual: 600, usualN: 1 }]);
    expect(offUsual(p.rows[0])).toBe(900);
  });
  it('month: on its last day the others count whole', () => {
    expect(run('2026-11-30', 'month', [['2026-10-01', 100], ['2026-10-31', 400], ['2026-11-01', 1]]).usual).toBe(500);
  });
  it('months before you started, or with nothing noted, are left out of the usual', () => {
    expect(run('2026-11-11', 'month', [['2026-09-20', 5000], ['2026-10-05', 800], ['2026-11-01', 1]])).toMatchObject({ usual: 800, periods: 1 });
    expect(run('2026-11-11', 'month', [['2026-08-01', 400], ['2026-10-05', 800], ['2026-11-01', 1]])).toMatchObject({ usual: 600, periods: 2 });
    expect(run('2026-11-11', 'month', [['2026-11-01', 1]])).toMatchObject({ usual: null, periods: 0 });
  });
  it('the usual counts what you buy normally and have not bought yet', () => {
    const p = run('2026-11-11', 'month', [['2026-10-01', 700, 'Taxi'], ['2026-10-02', 300], ['2026-11-01', 300]]);
    expect(p.usual).toBe(1000);
    expect(p.rows.map(r => r.name)).toEqual(['Food']);
    expect(p.missing).toMatchObject({ name: 'Taxi', usual: 700 });
    expect(offUsual(p.rows[0])).toBeNull();
  });
  it('week: the same weekdays of the last 4 weeks, also when a month ends mid-week', () => {
    // Wed 11 Nov: Monday to Wednesday of each week.
    expect(run('2026-11-11', 'week', [['2026-10-26', 100], ['2026-10-29', 999], ['2026-11-04', 300], ['2026-11-09', 50]])).toMatchObject({ from: '2026-11-09', total: 50, usual: 200, periods: 2 });
    // Tue 1 Dec starts a week cut by the month: only Tuesdays compare.
    expect(run('2026-12-01', 'week', [['2026-11-23', 100], ['2026-11-24', 40], ['2026-11-30', 999], ['2026-12-01', 60]])).toMatchObject({ from: '2026-12-01', total: 60, usual: 40, periods: 1 });
  });
  it('year: last year up to the same day', () => {
    expect(run('2026-11-11', 'year', [['2025-01-15', 100], ['2025-11-11', 200], ['2025-11-12', 999], ['2026-03-01', 500]])).toMatchObject({ total: 500, usual: 300, periods: 1 });
    expect(run('2026-11-11', 'year', [['2025-06-01', 100], ['2026-03-01', 500]]).usual).toBeNull();
  });
  it('month: February counts whole on its last day, and 31 March compares with all of it', () => {
    // 28 Feb 2027: January whole (100 on the 31st) = 100. 31 March: February whole (28th: 40) and January 100 → 70.
    expect(run('2027-02-28', 'month', [['2027-01-01', 0.5], ['2027-01-31', 99.5], ['2027-02-01', 1]]).usual).toBe(100);
    expect(run('2027-03-31', 'month', [['2027-01-01', 100], ['2027-02-28', 40], ['2027-03-01', 1]])).toMatchObject({ usual: 70, periods: 2 });
  });
  it('year: nothing noted by this day last year is not a usual of 0', () => {
    // First note 20 Jan 2026; on 10 Jan 2027 there is no 1-10 Jan 2026 to compare with.
    expect(run('2027-01-10', 'year', [['2026-01-20', 900], ['2027-01-05', 100]]).usual).toBeNull();
  });
  it('balance adjustments and other people\'s accounts are not spending', () => {
    const d0 = base(), mine = d0.accounts.find(a => !a.notMine)!.id;
    const d = { ...d0, accounts: [...d0.accounts.map(a => ({ ...a })), { ...d0.accounts[0], id: 'theirs', notMine: true }], expenses: [exp({ a: mine, amt: 1000 }), exp({ a: mine, amt: 7777, sub: 'Balance adjustment' }), exp({ a: 'theirs', amt: 5555 })] };
    expect(catPie(d, c, 'month').total).toBe(1000);
  });
  it('the bars over time add up to the total, one per day or month, with nothing after today', () => {
    const d = { ...base(), expenses: [exp({ amt: 300 }), exp({ amt: 700, date: '2026-11-02' }), exp({ amt: 50, date: '2026-03-31' }), exp({ amt: 9, date: '2026-11-12' }), exp({ amt: 80, sub: 'Balance adjustment' })] };
    for (const m of ['week', 'month', 'year'] as const) expect(spendBars(d, c, m).reduce((a, b) => a + b.sum, 0)).toBe(catPie(d, c, m).total);
    const month = spendBars(d, c, 'month');
    expect([month.length, month[1].sum, month[10], month[11].sum]).toEqual([30, 700, { key: TODAY, sum: 300, n: 1, now: true, future: false }, 0]);
    expect(spendBars(d, c, 'year').map(b => b.sum)).toEqual([0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 1000, 0]);
  });
});
