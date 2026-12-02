import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { billsMonth, byDay, cardsDue, compareSoFar, lastWeek, paceOf, tagTotals } from './homeBoxes';
import { freeView } from './free';

const exp = (id: string, amt: number, date: string, extra = {}) => ({ id, ts: 1, p: '', a: 'bank', amt, note: id, date, tags: [], cat: 'Other', sub: '', ...extra });
function world(patch: Partial<Data> = {}): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '3100000', pockets: [], expenses: [], incomes: [], moves: [], goals: [], bills: [],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1, hue: 85 }], ...patch };
}
const c = ctxAt('2026-12-10');

describe('paceOf', () => {
  it('daily average so far, carried over the days after today', () => {
    const d = world({ expenses: [exp('a', 300000, '2026-12-02'), exp('b', 200000, '2026-12-10')] });
    const p = paceOf(d, c), v = freeView(d, c);
    expect(p.perDay).toBe(50000);
    expect(p.end).toBe(v.left - 50000 * 21);
  });
});

describe('lastWeek', () => {
  it('7 days ending today, bills left out, and the month budget per day', () => {
    const d = world({ bills: [{ id: 'r', name: 'r', kind: 'Bill', amt: 1, dueDay: 5, hue: 1, paidMonths: [] }],
      expenses: [exp('a', 10000, '2026-12-04'), exp('b', 5000, '2026-12-10'), exp('x', 900000, '2026-12-09', { ruleId: 'r' }), exp('old', 7, '2026-12-03')] });
    const w = lastWeek(d, c);
    expect(w.days.map(x => x.date)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(w.days.map(x => x.spent)).toEqual([10000, 0, 0, 0, 0, 0, 5000]);
    expect(w.perDay).toBeCloseTo(freeView(d, c).budget / 31);
  });
});

describe('byDay', () => {
  it('newest day first, n days, and whether there are more', () => {
    const rows = [{ date: '2026-12-01', ts: 1 }, { date: '2026-12-03', ts: 1 }, { date: '2026-12-03', ts: 5 }, { date: '2026-12-02', ts: 1 }];
    const g = byDay(rows, 2);
    expect(g.days.map(x => x.date)).toEqual(['2026-12-03', '2026-12-02']);
    expect(g.days[0].rows.map(r => r.ts)).toEqual([5, 1]);
    expect(g.more).toBe(true);
    expect(byDay(rows, 3).more).toBe(false);
  });
});

describe('compareSoFar', () => {
  it('this week and month so far against the same days before', () => {
    // Thu Dec 10: week Mon 7–Thu 10 vs Mon Nov 30–Thu Dec 3; month Dec 1–10 vs Nov 1–10.
    const d = world({ expenses: [exp('a', 100, '2026-12-08'), exp('b', 40, '2026-12-03'), exp('c', 7, '2026-12-04'), exp('d', 30, '2026-11-09'), exp('e', 99, '2026-11-11')] });
    const r = compareSoFar(d, c);
    expect(r.week).toEqual({ now: 100, before: 40 });
    expect(r.month).toEqual({ now: 147, before: 30 });
  });
});

describe('cardsDue', () => {
  it('only cards that owe, soonest due first', () => {
    const d = world({ accounts: [
      { id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 5, hue: 1 },
      { id: 'v', name: 'Visa', kind: 'Card', type: 'card', bal: 300, hue: 1, payDay: 25 },
      { id: 'm', name: 'Master', kind: 'Card', type: 'card', bal: 100, hue: 1, payDay: 15 },
      { id: 'z', name: 'Zero', kind: 'Card', type: 'card', bal: 0, hue: 1, payDay: 12 }
    ] });
    const r = cardsDue(d, '2026-12-10');
    expect(r.map(x => x.a.id)).toEqual(['m', 'v']);
    expect(r[0].due).toBe('2026-12-15');
    expect(r[0].statement).toBe(100);
  });
});

describe('billsMonth', () => {
  it('total, paid and the next one to pay', () => {
    const d = world({ bills: [
      { id: 'a', name: 'Luz', kind: 'Bill', amt: 100, dueDay: 20, hue: 1, paidMonths: [] },
      { id: 'b', name: 'Net', kind: 'Subscription', amt: 50, dueDay: 12, hue: 1, paidMonths: [] },
      { id: 'c', name: 'Arriendo', kind: 'Bill', amt: 900, dueDay: 5, hue: 1, paidMonths: ['2026-12'] },
      { id: 's', name: 'Sueldo', kind: 'Income', amt: 9, dueDay: 1, hue: 1, paidMonths: [] }
    ] });
    const r = billsMonth(d, c);
    expect([r.total, r.paid, r.count, r.paidCount]).toEqual([1050, 900, 3, 1]);
    expect(r.next?.id).toBe('b');
    expect(r.nextAmt).toBe(50);
  });
});

describe('tagTotals', () => {
  it("this month's totals per tag, biggest first", () => {
    const d = world({ tags: ['casa', 'amigos', 'nada'], expenses: [exp('a', 10, '2026-12-02', { tags: ['casa'] }), exp('b', 30, '2026-12-03', { tags: ['amigos', 'casa'] }), exp('c', 99, '2026-11-03', { tags: ['nada'] })] });
    expect(tagTotals(d, c)).toEqual([{ t: 'casa', sum: 40 }, { t: 'amigos', sum: 30 }]);
  });
});
