// Money on a later day: everything scheduled, in and out, once each.
import { describe, expect, it } from 'vitest';
import { ahead, nextMonthEnd } from './ahead';
import { emptyData, sampleData } from './seed';
import { newDesk, useTool } from './tools';
import type { Account, Bill, Data } from './types';

const today = '2027-01-10';
const acc = (x: Partial<Account>) => ({ id: 'bank', name: 'Bank', type: 'bank', bal: 1000, hue: 1, ...x }) as Account;
const bill = (x: Partial<Bill>) => ({ id: x.name, kind: 'Bill', amt: 100, dueDay: 20, hue: 1, paidMonths: [], acct: 'bank', auto: true, start: '2027-01-01', ...x }) as Bill;
const data = (accounts: Account[], bills: Bill[], more: Partial<Data> = {}) => ({ ...emptyData(sampleData(today)), accounts, bills, ...more }) as Data;
const card = (x: Partial<Account> = {}) => acc({ id: 'visa', name: 'Visa', type: 'card', bal: 0, cutDay: 15, payDay: 2, ...x });
const salary = bill({ name: 'Salary', kind: 'Income', amt: 3000, dueDay: 30 });

describe('what is ahead', () => {
  it('starts February with the salary in and the card paid', () => {
    // 2.000 on the card, closing on the 15th and paid on February 2: more than what's in the bank today.
    const a = ahead(data([acc({}), card({ bal: 2000, fixes: [{ date: today, amt: 2000 }] })], [salary, bill({ name: 'Rent', amt: 500, dueDay: 25 })]), today, '2027-02-05');
    expect(a.items.map(i => [i.date, i.name, i.cash, i.after])).toEqual([['2027-01-25', 'Rent', -500, 500], ['2027-01-30', 'Salary', 3000, 3500], ['2027-02-02', 'Visa', -2000, 1500]]);
    expect(a.end).toBe(1500); expect(a.low).toEqual({ date: '2027-01-25', bal: 500 }); expect(a.cards).toEqual([]);
  });
  it('a card is paid once, whether its payment is scheduled or not', () => {
    const pay = bill({ name: 'Pay Visa', kind: 'CardPayment', toCard: 'visa', dueDay: 2, payMode: 'full' });
    const a = ahead(data([acc({}), card({ bal: 800 })], [pay]), today, '2027-03-31'); expect(a.items).toHaveLength(1); expect(a.end).toBe(200);
    const b = ahead(data([acc({}), card({ bal: 800 })], [{ ...pay, payMode: 'fixed', amt: 300 }]), today, '2027-04-30'); expect(b.items.map(i => i.amt)).toEqual([300, 300, 200]);
    const part = ahead(data([acc({}), card({ bal: 800 })], [{ ...pay, payMode: 'fixed', amt: 300 }]), today, '2027-02-10'); expect(part.cards).toEqual([{ name: 'Visa', owed: 500 }]);
  });
  it('what a card pays for goes out with the card, on the statement it falls in', () => {
    const a = ahead(data([acc({}), card()], [bill({ name: 'Netflix', amt: 40, dueDay: 20, acct: 'visa' })]), today, '2027-03-05');
    expect(a.items.map(i => [i.date, i.name, i.cash])).toEqual([['2027-01-20', 'Netflix', 0], ['2027-02-20', 'Netflix', 0], ['2027-03-02', 'Visa', -40]]);
    expect(a.end).toBe(960); expect(a.cards).toEqual([{ name: 'Visa', owed: 40 }]);
  });
  it('leaves out what was paid, skipped, is someone else\'s or has not started', () => {
    const a = ahead(data([acc({}), acc({ id: 'mom', notMine: true, bal: 9e6 })], [bill({ name: 'a', paidMonths: ['2027-01'] }), bill({ name: 'b', skipMonths: ['2027-01'] }), bill({ name: 'c', notMine: true }), bill({ name: 'd', start: '2027-02-01' }), bill({ name: 'e', acct: 'mom' }), bill({ name: 'f', months: [6] })]), today, '2027-01-31');
    expect(a.items).toEqual([]); expect(a.start).toBe(1000);
  });
  it('counts today what is still waiting for an answer, and not an income that may have arrived', () => {
    const ask = { auto: false, ask: true, dueDay: 5 }, a = ahead(data([acc({})], [bill({ name: 'Pay', kind: 'Income', amt: 700, ...ask }), bill({ name: 'Gym', ...ask }), bill({ name: 'Extra', kind: 'Income', auto: false, dueDay: 3 })]), today, '2027-01-31');
    expect(a.items.map(i => [i.name, i.date, i.late])).toEqual([['Pay', today, true], ['Gym', today, true]]); expect(a.end).toBe(1600); expect(a.unsure).toHaveLength(1);
  });
  it('the assistant always sees it, and says when the income has no date', () => {
    expect(nextMonthEnd('2026-12-31')).toBe('2027-01-31'); expect(nextMonthEnd('2027-01-31')).toBe('2027-02-28');
    const d = data([acc({}), card({ bal: 2000, fixes: [{ date: today, amt: 2000 }] })], [salary]), run = (x: Data, name: string, input: unknown) => JSON.parse(useTool(newDesk(x, today, [], []), name, input).text);
    const o = run(d, 'overview', {}).scheduled; expect(o.in_order[0]).toBe('2027-01-30 +3000 Salary => 4000'); expect(o.income_not_scheduled).toBeUndefined();
    expect(run({ ...d, bills: [], settings: { ...d.settings, income: 5000 } } as Data, 'scheduled', { to: '2027-02-05' }).in_order).toHaveLength(1);
    expect(useTool(newDesk(d, today, [], []), 'scheduled', { to: '2026-01-01' }).bad).toBe(true);
  });
});
