import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data, Pocket } from './types';
import { ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { freeMode, freeView, livePockets } from './free';
import { monthSummary, splitAmong } from './plan';

const exp = (id: string, amt: number, date: string, extra = {}) => ({ id, ts: 1, p: '', a: 'bank', amt, note: id, date, tags: [], cat: 'Other', sub: '', ...extra });
const bill = (id: string, amt: number, dueDay: number, extra: Partial<Bill> = {}): Bill => ({ id, name: id, kind: 'Bill', amt, dueDay, hue: 1, paidMonths: [], ...extra });
const P = (id: string, w: number, extra: Partial<Pocket> = {}): Pocket => ({ id, name: id, weeklyStr: String(w), hue: 60, ...extra });
function world(patch: Partial<Data> = {}): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '4500000', pockets: [], expenses: [], incomes: [], moves: [], goals: [], bills: [],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1_000_000, hue: 85 }], ...patch };
}
const c = ctxAt('2026-12-10');

describe('freeMode', () => {
  it('pockets while one is on; month when none is on or "Just the month"; trip inside the vacation dates', () => {
    expect(freeMode(world({ pockets: [P('a', 1000)] }), c)).toBe('pockets');
    expect(freeMode(world({ pockets: [P('a', 1000, { off: true })] }), c)).toBe('month');
    expect(freeMode(world(), c)).toBe('month');
    const d = world({ pockets: [P('a', 1000)] });
    expect(freeMode({ ...d, settings: { ...d.settings, noPockets: true } }, c)).toBe('month');
    expect(freeMode({ ...d, settings: { ...d.settings, vacation: { amt: 1, from: '2026-12-05', to: '2026-12-10' } } }, c)).toBe('trip');
    expect(freeMode({ ...d, settings: { ...d.settings, vacation: { amt: 1, from: '2026-12-01', to: '2026-12-09' } } }, c)).toBe('pockets');
  });
});

describe('freeView: month', () => {
  it('income − bills (paid at what was charged, unpaid at their amount) − spending without bills; today = left ÷ days left', () => {
    const d = world({
      bills: [bill('luz', 180000, 15), bill('arr', 1000000, 5, { paidMonths: ['2026-12'] }), bill('sal', 4500000, 1, { kind: 'Income' })],
      expenses: [exp('rent', 1020000, '2026-12-05', { ruleId: 'arr', ruleMonth: '2026-12' }), exp('a', 300000, '2026-12-03'), exp('b', 20000, '2026-12-10'), exp('nov', 99, '2026-11-30')]
    });
    const v = freeView(d, c);
    expect(v.income).toBe(monthSummary(d, c).income);
    expect(v.bills).toBe(1020000 + 180000);
    expect(v.billsLeft).toBe(180000);
    expect(v.spent).toBe(320000);
    expect(v.left).toBe(v.income - 1200000 - 320000);
    expect(v.daysLeft).toBe(22);
    expect(v.today.budget).toBeCloseTo((v.left + 20000) / 22);
    expect(v.today.left).toBeCloseTo(v.today.budget - 20000);
  });
  it('a bill that starts after its due day this month is left out', () => {
    const d = world({ bills: [bill('gym', 90000, 3, { start: '2026-12-20' })] });
    expect(freeView(d, c).bills).toBe(0);
  });
  it('overspent: today has nothing to spend and shows what went over today', () => {
    const d = world({ incomeStr: '100000', expenses: [exp('a', 150000, '2026-12-03'), exp('b', 5000, '2026-12-10')] });
    const v = freeView(d, c);
    expect(v.today.budget).toBe(0);
    expect(v.today.left).toBe(-5000);
  });
});

describe('freeView: trip', () => {
  it('vacation budget − spending inside its dates; days left run to its last day', () => {
    const d0 = world({ expenses: [exp('before', 50000, '2026-12-04'), exp('a', 200000, '2026-12-06'), exp('b', 30000, '2026-12-10')] });
    const d = { ...d0, settings: { ...d0.settings, vacation: { amt: 2000000, from: '2026-12-05', to: '2026-12-20' } } };
    const v = freeView(d, c);
    expect(v.kind).toBe('trip');
    expect(v.spent).toBe(230000);
    expect(v.left).toBe(1770000);
    expect(v.daysLeft).toBe(11);
  });
});

describe('turned-off pockets', () => {
  it('are left out of the month plan and of new income splits', () => {
    const on = P('a', 70000), off = P('b', 70000, { off: true });
    const d = world({ pockets: [on, off] });
    expect(livePockets(d).map(p => p.id)).toEqual(['a']);
    const both = world({ pockets: [on, { ...off, off: false }] });
    expect(monthSummary(d, c).plan).toBeCloseTo(monthSummary(both, c).plan / 2);
    expect(splitAmong(d, 100000, 'even', {}, c)).toEqual({ a: 100000 });
  });
});

describe('turned-off pockets: splits and adjustments', () => {
  it('income split and "came in different" adjustment into an off pocket are not in the plan', () => {
    // a on (70000/week), b off. Split of 50000 into a and 30000 into b; adj +20000 on b. Plan must only add a's 50000.
    const mv = (id: string, to: string, amt: number) => ({ id, week: '2026-12-07', day: '2026-12-10', from: '_income', to, amt, month: '2026-12', spread: 3, income: 'i1' });
    const base = world({ pockets: [P('a', 70000), P('b', 70000, { off: true })] });
    const d = { ...base, moves: [mv('m1', 'a', 50000), mv('m2', 'b', 30000)], monthIncome: { '2026-12': { amt: 4500000, adj: { b: 20000 } } } } as unknown as Data;
    const none = { ...d, moves: [], monthIncome: undefined } as unknown as Data;
    expect(monthSummary(d, c).plan - monthSummary(none, c).plan).toBe(50000);
  });
  it('a bill paid from a card of someone else is not in "spent" twice and notMine bills are skipped', () => {
    const d = world({ bills: [bill('x', 50000, 5, { notMine: true }), bill('card', 300000, 5, { kind: 'CardPayment' })] });
    expect(freeView(d, c).bills).toBe(0);
  });
});

describe('freeView: edge cases', () => {
  it('spending from a deleted bill still counts as spent', () => {
    const d = world({ expenses: [exp('gone', 40000, '2026-12-02', { ruleId: 'deleted', ruleMonth: '2026-12' })] });
    expect(freeView(d, c).spent).toBe(40000);
  });
  it("a bill paid from an account that isn't mine counts its amount, not that charge", () => {
    const d = world({
      accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1, hue: 85 }, { id: 'mom', name: 'Mom', kind: 'Checking', type: 'bank', bal: 1, hue: 85, notMine: true }],
      bills: [bill('net', 100000, 3, { paidMonths: ['2026-12'] })],
      expenses: [exp('x', 130000, '2026-12-03', { a: 'mom', ruleId: 'net', ruleMonth: '2026-12' })]
    });
    expect(freeView(d, c).bills).toBe(100000);
  });
});

describe('freeView: week', () => {
  // December 2026: Tue 1–Sun 6 is week 1 (6 days), Mon 7–Sun 13 week 2. Today Thu Dec 10.
  it('the month split by days: this week gets 7 of the 25 days left from Monday', () => {
    const d = world({ incomeStr: '3100000' });
    const v = freeView(d, c);
    expect(v.week.from).toBe('2026-12-07');
    expect(v.week.to).toBe('2026-12-13');
    expect(v.week.budget).toBeCloseTo(v.budget * 7 / 25);
    expect(v.week.daysLeft).toBe(4);
  });
  it('spending less in week 1 makes this week bigger; spending this week lowers only its left', () => {
    const lean = freeView(world({ incomeStr: '3100000', expenses: [exp('a', 100000, '2026-12-02')] }), c);
    const big = freeView(world({ incomeStr: '3100000', expenses: [exp('a', 600000, '2026-12-02')] }), c);
    expect(lean.week.budget - big.week.budget).toBeCloseTo(500000 * 7 / 25);
    const now = freeView(world({ incomeStr: '3100000', expenses: [exp('a', 100000, '2026-12-02'), exp('b', 50000, '2026-12-08')] }), c);
    expect(now.week.budget).toBeCloseTo(lean.week.budget);
    expect(now.week.left).toBeCloseTo(lean.week.budget - 50000);
  });
  it('a vacation cuts the week at its first and last day', () => {
    const d0 = world();
    const d = { ...d0, settings: { ...d0.settings, vacation: { amt: 900000, from: '2026-12-09', to: '2026-12-11' } } };
    const v = freeView(d, c);
    expect([v.week.from, v.week.to]).toEqual(['2026-12-09', '2026-12-11']);
    expect(v.week.budget).toBeCloseTo(900000);
  });
});

