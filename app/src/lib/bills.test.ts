import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data } from './types';
import { ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { monthFixed } from './bills';

const bill = (id: string, kind: Bill['kind'], amt: number, dueDay: number, extra: Partial<Bill> = {}): Bill => ({ id, name: id, kind, amt, dueDay, hue: 1, paidMonths: [], ...extra });
function world(bills: Bill[], patch: Partial<Data> = {}): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, pockets: [], expenses: [], incomes: [], moves: [], goals: [], payments: [], bills,
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1, hue: 85 }], ...patch };
}
const c = ctxAt('2026-12-10');

describe('monthFixed', () => {
  it('groups by kind in a fixed order, sorted by day, with each total', () => {
    const f = monthFixed(world([bill('rent', 'Bill', 1400000, 30), bill('net', 'Subscription', 44900, 8), bill('spot', 'Subscription', 16900, 12), bill('sal', 'Income', 4800000, 1), bill('web', 'Bill', 95000, 18)]), c);
    expect(f.groups.map(g => g.kind)).toEqual(['Bill', 'Subscription', 'Income']);
    expect(f.groups[0].rows.map(r => r.id)).toEqual(['web', 'rent']);
    expect(f.groups.map(g => g.total)).toEqual([1495000, 61800, 4800000]);
    expect(f.income).toBe(4800000);
    expect(f.fixed).toBe(1556800);
  });

  it("shows someone else's bill but leaves it out of the totals", () => {
    const f = monthFixed(world([bill('mine', 'Bill', 100, 5), bill('theirs', 'Bill', 900, 6, { notMine: true })]), c);
    expect(f.groups[0].rows).toHaveLength(2);
    expect(f.fixed).toBe(100);
  });

  it("an item that starts after its day this month doesn't count until next month, unless it was already paid", () => {
    const late = bill('sal', 'Income', 4800000, 1, { start: '2026-12-03' });
    expect(monthFixed(world([late]), c).income).toBe(0);
    expect(monthFixed(world([{ ...late, paidMonths: ['2026-12'] }]), c).income).toBe(4800000);
    expect(monthFixed(world([bill('gym', 'Bill', 80000, 20, { start: '2026-12-15' })]), c).fixed).toBe(80000);
  });

  it("left to pay: only yours, started and not paid yet, without income", () => {
    const f = monthFixed(world([bill('rent', 'Bill', 1400000, 30), bill('net', 'Subscription', 44900, 8, { paidMonths: ['2026-12'] }), bill('late', 'Bill', 95000, 3), bill('sal', 'Income', 4800000, 1),
      bill('theirs', 'Bill', 900, 6, { notMine: true }), bill('gym', 'Bill', 80000, 1, { start: '2026-12-15' })]), c);
    expect(f.left).toBe(1495000);
    expect(f.due.map(r => r.id)).toEqual(['late', 'rent']); // overdue first, then by day
  });

  it('a card payment counts what was actually paid this month', () => {
    const d = world([bill('visa', 'CardPayment', 0, 15, { acct: 'bank', toCard: 'card', payMode: 'fixed', amt: 200000 })], {
      payments: [{ id: 'p', ts: 1, from: 'bank', to: 'card', amt: 350000, date: '2026-12-09', ruleId: 'visa', ruleMonth: '2026-12' }] as Data['payments'] });
    expect(monthFixed(d, c).fixed).toBe(350000);
  });

  it('a USD bill counts at the latest rate (approxLocal)', () => {
    const d = world([bill('saas', 'Subscription', 10, 5, { currency: 'USD' })]);
    d.fx = { trm: { '2026-12-01': 4000 }, tried: {} };
    expect(monthFixed(d, c).fixed).toBe(40000); // 10 USD x 4000
  });

  it('a card payment with no payment record counts what it would pay now (fixed 200000, card owes 150000 -> 150000)', () => {
    const d = world([bill('visa', 'CardPayment', 200000, 15, { acct: 'bank', toCard: 'card', payMode: 'fixed' })], {
      accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1000000, hue: 85 }, { id: 'card', name: 'Visa', kind: 'Credit', type: 'card', bal: 150000, hue: 1 }] as Data['accounts'] });
    expect(monthFixed(d, c).fixed).toBe(150000);
  });

  it('income never counts as fixed, and fixed does not shrink because of it', () => {
    const f = monthFixed(world([bill('sal', 'Income', 5000000, 1), bill('r', 'Bill', 1000, 2)]), c);
    expect([f.income, f.fixed]).toEqual([5000000, 1000]);
  });

  it('a card payment paid twice in the month counts both payments', () => {
    const d = world([bill('visa2', 'CardPayment', 0, 15, { acct: 'bank', toCard: 'card', payMode: 'fixed', amt: 200000 })], {
      payments: [{ id: 'p1', ts: 1, from: 'bank', to: 'card', amt: 100000, date: '2026-12-02', ruleId: 'visa2', ruleMonth: '2026-12' },
        { id: 'p2', ts: 2, from: 'bank', to: 'card', amt: 50000, date: '2026-12-09', ruleId: 'visa2', ruleMonth: '2026-12' }] as Data['payments'] });
    expect(monthFixed(d, c).fixed).toBe(150000);
  });
});
