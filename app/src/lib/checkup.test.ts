import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data, Expense } from './types';
import { makeCtx } from './dates';
import { sampleData } from './seed';
import { monthSummary, shortfallNow } from './plan';
import { applyCut, findings, markOk, restOfMonthCut } from './checkup';
import { catDeltas, monthPace, topStores, weekView, weekdayAverages } from './insights';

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
  it('month pace adds up the month day by day and compares with last month at the same day', () => {
    const d = { ...base(), expenses: [exp({ date: '2026-11-02', amt: 1000 }), exp({ date: '2026-11-10', amt: 2000 }), exp({ date: '2026-10-05', amt: 500 }), exp({ date: '2026-10-25', amt: 9000 })] };
    const p = monthPace(d, c);
    expect(p.today).toBe(11);
    expect(p.cum).toHaveLength(11);
    expect(p.spent).toBe(3000);
    expect(p.lastSame).toBe(500);
    expect(p.last[p.last.length - 1]).toBe(9500);
    expect(p.projected).toBe(Math.round(3000 / 11 * 30));
  });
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
  it('the week counts only pocket spending, day by day', () => {
    const d0 = base(), p = d0.pockets[0].id;
    const d = { ...d0, expenses: [exp({ p, date: '2026-11-09', amt: 1000 }), exp({ p, amt: 2000 }), exp({ p: '', amt: 99999 })] };
    const w = weekView(d, c);
    expect(w.days[0]).toBe('2026-11-09');
    expect(w.spent.slice(0, 3)).toEqual([1000, 0, 2000]);
    expect(w.total).toBe(3000);
    expect(w.budget).toBeGreaterThan(0);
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

describe('insights: weeks cut by the month end', () => {
  it('Tue 1 Dec: the chart starts on Monday 30 Nov, the budget is only the 6 days of December', () => {
    const cc = makeCtx(4, '2026-12-01'), d = { ...base(), expenses: [exp({ p: base().pockets[0].id, date: '2026-11-30', amt: 5000 }), exp({ p: base().pockets[0].id, date: '2026-12-01', amt: 2000 })] };
    const w = weekView(d, cc);
    expect(w.days[0]).toBe('2026-11-30');
    expect(w.days[6]).toBe('2026-12-06');
    expect(w.todayIdx).toBe(1);
    expect(w.total).toBe(2000); // 30 Nov belongs to November's week
    expect(w.daysLeft).toBe(6);
    expect(w.perDay).toBeCloseTo(w.budget / 6, 6);
  });
  it('Mon 30 Nov is a 1-day week: all its budget is that day', () => {
    const cc = makeCtx(4, '2026-11-30'), w = weekView(base(), cc);
    expect(w.todayIdx).toBe(0);
    expect(w.daysLeft).toBe(1);
    expect(w.perDay).toBeCloseTo(w.budget, 6);
  });
  it('balance adjustments and other people\'s accounts are not spending', () => {
    const d0 = base(), mine = d0.accounts.find(a => !a.notMine)!.id;
    const d = { ...d0, accounts: [...d0.accounts.map(a => ({ ...a })), { ...d0.accounts[0], id: 'theirs', notMine: true }], expenses: [exp({ a: mine, amt: 1000 }), exp({ a: mine, amt: 7777, sub: 'Balance adjustment' }), exp({ a: 'theirs', amt: 5555 })] };
    expect(monthPace(d, c).spent).toBe(1000);
  });
});
