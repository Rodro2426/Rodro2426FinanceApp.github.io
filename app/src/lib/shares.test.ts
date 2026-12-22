import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data, Expense } from './types';
import { addDays, makeCtx, todayISO, ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { saveToGoal, setAsideIn } from './goals';
import { takeFromGoal, undoMove } from './boxes';
import { applyOccurrence, undoOccurrence } from './schedule';
import { removeGoal, stopSaving } from './setAside';
import { removeCat, renameExpenseCat, renameSub } from './categories';
import { advice, isNeed, setNeed, sharesOf, type Shares } from './shares';

const c = makeCtx(4, '2026-11-04');
const exp = (amt: number, cat: string, sub = '', o: Partial<Expense> = {}): Expense => ({ id: 'e' + Math.random(), ts: 1, p: '', a: 'bank', amt, note: '', date: '2026-11-02', tags: [], cat, sub, ...o });
const bill = (o: Partial<Bill>): Bill => ({ id: 'b', name: 'Rent', kind: 'Bill', amt: 300000, dueDay: 20, hue: 1, paidMonths: [], cat: 'Home', sub: 'Rent', ...o } as Bill);
function base(o: Partial<Data> = {}): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '1000000', pockets: [], bills: [], expenses: [], incomes: [], moves: [], payments: [], monthIncome: undefined, debts: [],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 2000000, hue: 85 }],
    goals: [{ id: 'trip', name: 'Trip', saved: 0, target: 5000000, months: 6, hue: 30 }], ...o };
}
const pcts = (s: Shares) => [s.need.pct, s.want.pct, s.save.pct, s.freePct];

describe('percentages of the month', () => {
  it('splits spending into needs and wants, adds goals as savings, and the four add up to 100', () => {
    const d0 = base({ expenses: [exp(333333, 'Groceries'), exp(166667, 'Food & dining', 'Restaurants')] });
    const d = { ...d0, ...saveToGoal(d0, c, 'trip', 100000) }, s = sharesOf(d, c)!;
    expect([s.need.total, s.want.total, s.save.total, s.free]).toEqual([333333, 166667, 100000, 400000]);
    expect(pcts(s).reduce((a, x) => a + x, 0)).toBe(100);
    expect(s.save).toMatchObject({ ok: false, gap: 100000 });
    expect(s.can).toBe(100000);
  });
  it('a bill still to pay is ahead, and paying it moves it to used without changing the total', () => {
    const a = sharesOf(base({ bills: [bill({})] }), c)!;
    const b = sharesOf(base({ bills: [bill({ paidMonths: ['2026-11'] })], expenses: [exp(300000, 'Home', 'Rent', { ruleId: 'b', ruleMonth: '2026-11' })] }), c)!;
    expect(a.need).toMatchObject({ now: 0, left: 300000, total: 300000 });
    expect(b.need).toMatchObject({ now: 300000, left: 0, total: 300000 });
  });
  it('a bill tied to a pocket is not counted twice, and the pocket follows what it usually pays', () => {
    const pockets = [{ id: 'food', name: 'Groceries', weeklyStr: '400000', hue: 1, period: 'month' as const }];
    const s = sharesOf(base({ pockets, bills: [bill({ pocket: 'food', amt: 100000 })] }), c)!;
    expect(s.need.total).toBe(400000);
    const half = sharesOf(base({ pockets, expenses: [exp(50000, 'Groceries', '', { p: 'food' }), exp(50000, 'Shopping', '', { p: 'food' })] }), c)!;
    expect([half.need.left, half.want.left]).toEqual([150000, 150000]);
  });
  it('leaves out card payments, moves between accounts, adjustments and accounts that are not yours', () => {
    const d = base({ expenses: [exp(9, 'Other', 'Balance adjustment'), exp(9, 'Groceries', '', { a: 'mom' })],
      payments: [{ id: 'p', ts: 1, from: 'bank', to: 'card', amt: 50000, date: '2026-11-03' }] });
    d.accounts.push({ id: 'card', name: 'Card', kind: 'Card', type: 'card', bal: 0, hue: 1 }, { id: 'mom', name: 'Mom', kind: 'Checking', type: 'bank', bal: 1, hue: 1, notMine: true });
    expect(pcts(sharesOf(d, c)!)).toEqual([0, 0, 0, 100]);
  });
  it('taking money out of a goal takes it off this month’s savings, never below zero', () => {
    const today = ctxAt(todayISO()), d0 = base({ goals: [{ id: 'trip', name: 'Trip', saved: 500000, target: 5000000, months: 6, hue: 30 }] });
    const d1 = { ...d0, ...saveToGoal(d0, today, 'trip', 200000) }, d2 = { ...d1, ...takeFromGoal(d1, 'trip', 50000) }, d3 = { ...d2, ...takeFromGoal(d2, 'trip', 400000) };
    expect([d1, d2, d3].map(d => sharesOf(d, today)!.save.total)).toEqual([200000, 150000, 0]);
  });
  it('what a goal paid of a bill is not a need again', () => {
    const d = base({ bills: [bill({ paidMonths: ['2026-11'] })], expenses: [exp(300000, 'Home', '', { ruleId: 'b', ruleMonth: '2026-11' })], goals: [{ id: 'g', name: 'Rent', saved: 0, target: 1, months: 1, hue: 1, bill: 'b', used: { '2026-11': 200000 } }] });
    expect(sharesOf(d, c)!.need.total).toBe(100000);
  });
  it('a closed month counts what was not spent as savings, less its adjustments', () => {
    const s = sharesOf(base({ expenses: [exp(600000, 'Home', '', { date: '2026-10-05' }), exp(50000, 'Other', 'Balance adjustment', { date: '2026-10-06' })] }), c, '2026-10')!;
    expect([s.closed, s.need.total, s.save.total, s.free, s.can]).toEqual([true, 600000, 350000, 50000, 0]);
  });
  it('says so when the month goes past the income, and offers nothing to set aside', () => {
    const s = sharesOf(base({ expenses: [exp(1300000, 'Shopping')] }), c)!;
    expect([s.over, s.free, s.can, s.want.pct]).toEqual([300000, 0, 0, 130]);
    expect(advice(s).save).toContain('past your income');
  });
  it('never offers more than the accounts have', () => {
    const d = base(); d.accounts[0].bal = 30000;
    expect(sharesOf(d, c)!.can).toBe(30000);
  });
  it('has nothing to say without an income', () => { expect(sharesOf(base({ incomeStr: '' }), c)).toBeNull(); });
  it('a rent that takes 30% or more is named instead of asking to cut', () => {
    const s = sharesOf(base({ bills: [bill({ amt: 600000 })] }), c)!;
    expect(advice(s).need).toContain('Rent alone is 60%');
  });
});

describe('what counts as a need', () => {
  const d = base();
  it('goes by the subcategory, then its folder, then the defaults', () => {
    expect([isNeed(d, 'Groceries'), isNeed(d, 'Health', 'Gym'), isNeed(d, 'Food & dining'), isNeed(d, 'Mine')]).toEqual([true, false, false, false]);
    const on = { ...d, ...setNeed(d, 'Health', 'Gym', true) };
    expect(isNeed(on, 'Health', 'Gym')).toBe(true);
    expect(isNeed({ ...on, ...setNeed(on, 'Health', '', false) }, 'Health', 'Gym')).toBe(false);
  });
  it('survives renaming, and a deleted subcategory forgets its choice', () => {
    const r = { ...d, ...renameExpenseCat(d, 'Groceries', 'Mercado') };
    expect([isNeed(r, 'Mercado'), isNeed(r, 'Mercado', 'Liquor store')]).toEqual([true, false]);
    const s = { ...d, ...renameSub(d, 'Health', 'Gym', 'Smartfit') };
    expect([isNeed(s, 'Health', 'Smartfit'), isNeed(s, 'Health', 'Medical')]).toEqual([false, true]);
    const x = { ...s, ...removeCat(s, 'Health', 'Smartfit', ['', '']) };
    expect(x.cats.find(k => k.name === 'Health')!.need).not.toHaveProperty('Smartfit');
  });
});

describe('edge cases', () => {
  const box = { id: 'box', name: 'Box', kind: 'Box', type: 'savings' as const, bal: 0, hue: 1, box: 'bank' };
  const pay = (from: string, to: string, amt: number, o = {}) => ({ id: from + to, ts: 1, from, to, amt, date: '2026-11-03', ...o });

  it('undoing money set aside in a box takes it off this month’s savings', () => {
    const today = ctxAt(todayISO()), d0 = base(); d0.accounts.push(box);
    const d1 = { ...d0, ...setAsideIn(d0, today, { goal: 'trip', amt: 200000, acct: 'bank', box: { id: 'box' } }) };
    expect(sharesOf(d1, today)!.save.total).toBe(200000);
    expect(sharesOf({ ...d1, ...undoMove(d1, d1.payments[0].id) }, today)!.save.total).toBe(0);
  });
  it('goal money moved into its box this month counts once, even when the goal already had it', () => {
    const today = ctxAt(todayISO()), d0 = base({ goals: [{ id: 'trip', name: 'Trip', saved: 300000, target: 5000000, months: 6, hue: 30 }] }); d0.accounts.push(box);
    // Created with 300.000 already saved, then put in its box: the money left the account this month.
    const d1 = { ...d0, ...setAsideIn(d0, today, { goal: 'trip', amt: 300000, acct: 'bank', box: { id: 'box' }, kept: true }) };
    expect(sharesOf(d1, today)!.save.total).toBe(300000);
    // Saved through the goal into the box: `put` and the box move are the same money.
    const d2 = { ...d1, ...setAsideIn(d1, today, { goal: 'trip', amt: 100000, acct: 'bank', box: { id: 'box' } }) };
    expect(sharesOf(d2, today)!.save.total).toBe(400000);
    // Put in a box before the goal noted `put` (older data).
    const d3 = { ...d0, accounts: [...d0.accounts.map(a => a.id === 'box' ? { ...a, bal: 250000 } : a)], goals: [{ ...d0.goals[0], at: { box: 250000 } }], payments: [pay('bank', 'box', 250000, { goal: 'trip', date: today.today })] };
    expect(sharesOf(d3, today)!.save.total).toBe(250000);
  });
  it('what was put in a goal last month is not this month’s savings (end of February)', () => {
    const d = base({ goals: [{ id: 'trip', name: 'Trip', saved: 500000, target: 5000000, months: 6, hue: 30, put: { m: '2027-02', amt: 500000 } }] });
    expect(sharesOf(d, makeCtx(4, '2027-02-28'))!.save.total).toBe(500000);
    expect(sharesOf(d, makeCtx(4, '2027-03-01'))!.save.total).toBe(0);
  });
  it('a bill its goal paid in full neither adds a need nor lowers this month’s savings', () => {
    const d0 = base({ bills: [bill({ auto: true, acct: 'bank' })], goals: [{ id: 'g', name: 'Rent', saved: 300000, target: 300000, months: 1, hue: 1, bill: 'b' }] });
    const s = sharesOf({ ...d0, ...applyOccurrence(d0, d0.bills[0], '2026-11', '2026-11-04') }, c)!;
    expect([s.need.total, s.save.total]).toEqual([0, 0]);
  });
  it('a bill marked paid by hand (no automatic expense) is still a need', () => {
    const s = sharesOf(base({ bills: [bill({ paidMonths: ['2026-11'] })] }), c)!;
    expect(s.need.total).toBe(300000);
  });
  it('moving a box’s money into a CDT is not saving it twice', () => {
    // 200.000 goes into the box, then from the box into a CDT: 200.000 saved, not 400.000.
    const d = base({ payments: [pay('bank', 'box', 200000), pay('box', 'cdt:x', 200000, { cdt: 'x' })] }); d.accounts.push(box);
    expect(sharesOf(d, c)!.save.total).toBe(200000);
  });
  it('a closed month keeps the typed salary when only another scheduled income was recorded', () => {
    const rent = { id: 'i', ts: 1, a: 'bank', amt: 200000, note: 'Room', date: '2026-10-05', ruleId: 'r' };
    const room = bill({ id: rent.ruleId, kind: 'Income', name: 'Room', amt: 200000, paidMonths: ['2026-10'], acct: 'bank' }), pay = bill({ id: 'pay', kind: 'Income', name: 'Salary', amt: 1000000, salary: true, acct: 'bank' });
    expect(sharesOf(base({ incomes: [rent], bills: [room, pay] }), c, '2026-10')!.income).toBe(1200000);
    // This month it hasn't arrived yet, and still counts. With no salary item, the typed income may already include it.
    expect(sharesOf(base({ incomes: [rent], bills: [room, pay] }), c)!.income).toBe(1200000);
    expect(sharesOf(base({ incomes: [rent], bills: [room] }), c, '2026-10')!.income).toBe(1000000);
  });
  it('merging a folder into one with another name keeps what was a need', () => {
    const d0 = base(), d1 = { ...d0, cats: [...d0.cats, { name: 'Mercado', subs: [] }] };
    expect(isNeed({ ...d1, ...renameExpenseCat(d1, 'Groceries', 'Mercado') }, 'Mercado')).toBe(true);
  });
  it('a pocket’s need share ignores what was paid with an account that is not yours', () => {
    const pockets = [{ id: 'food', name: 'Food', weeklyStr: '400000', hue: 1, period: 'month' as const }];
    const d = base({ pockets, expenses: [exp(100000, 'Groceries', '', { p: 'food' }), exp(300000, 'Shopping', '', { p: 'food', a: 'mom' })] });
    d.accounts.push({ id: 'mom', name: 'Mom', kind: 'Checking', type: 'bank', bal: 1, hue: 1, notMine: true });
    expect(sharesOf(d, c)!.want.left).toBe(0);
  });
  it('borrowing this month does not erase what you paid back on an older debt', () => {
    const debts = [
      { id: 'old', ts: 1, dir: 'owe' as const, name: 'Ana', amt: 500000, date: '2026-09-01', pays: [{ id: 'p', ts: 1, amt: 200000, date: '2026-11-02' }] },
      { id: 'new', ts: 1, dir: 'owe' as const, name: 'Luis', amt: 1000000, date: '2026-11-01', acct: 'bank', pays: [] }
    ];
    expect(sharesOf(base({ debts }), c)!.need.total).toBe(200000);
  });
});

describe('vacation', () => {
  const pockets = [{ id: 'food', name: 'Groceries', weeklyStr: '270000', hue: 1, period: 'month' as const }];
  const on = (vacation: Data['settings']['vacation'], o: Partial<Data> = {}) => { const d = base({ pockets, ...o }); return { ...d, settings: { ...d.settings, vacation } }; };
  const left = (d: Data) => { const s = sharesOf(d, c)!; return [s.need.left, s.want.left].map(Math.round); };
  // Nov 4: 27 days left in the month, today included.
  it('its budget takes the place of the pockets on its days, and only there', () => {
    expect(left(on(undefined))).toEqual([270000, 0]);
    expect(left(on({ amt: 180000, from: '2026-11-04', to: '2026-11-12' }))).toEqual([180000, 180000]);
    expect(left(on({ amt: 180000, from: '2026-11-22', to: '2026-11-30' }))).toEqual([180000, 180000]);
    expect(left(on({ amt: 180000, from: '2026-11-04', to: '2026-11-12' }, { expenses: [exp(80000, 'Food & dining', '', { date: '2026-11-04' })] }))).toEqual([180000, 100000]);
  });
  it('one that goes into next month only counts this month’s days', () => {
    expect(left(on({ amt: 540000, from: '2026-11-04', to: '2026-12-27' }))).toEqual([0, 270000]);
  });
  it('on the month’s last day, a trip starting today rests the pockets and counts one day of three', () => {
    // 300.000 from Nov 30 to Dec 2: 100.000 is November's.
    const s = sharesOf(on({ amt: 300000, from: '2026-11-30', to: '2026-12-02' }), makeCtx(0, '2026-11-30'))!;
    expect([s.need.left, s.want.left]).toEqual([0, 100000]);
  });
  it('paused, over or next month: the pockets count as always', () => {
    for (const v of [{ amt: 180000, from: '2026-11-01', to: '2026-11-12', paused: '2026-11-03' }, { amt: 180000, from: '2026-11-01', to: '2026-11-03' }, { amt: 180000, from: '2026-12-01', to: '2026-12-05' }]) expect(left(on(v))).toEqual([270000, 0]);
  });
  it('never offers to set aside money the vacation needs', () => {
    const accounts = [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank' as const, bal: 300000, hue: 85 }];
    // 300.000 in the bank: 180.000 for the trip and 180.000 for the pocket's other days.
    expect(sharesOf(on(undefined, { accounts }), c)!.can).toBe(30000);
    expect(sharesOf(on({ amt: 180000, from: '2026-11-04', to: '2026-11-12' }, { accounts }), c)!.can).toBe(0);
  });
});

describe('a goal that stops saving for its bill', () => {
  const today = ctxAt(todayISO()), m = today.month;
  // 200.000 saved before and 50.000 this month; the bill of 250.000 takes `saved` of it.
  const paid = (saved: number) => {
    const b = bill({ amt: 250000, auto: true, acct: 'bank', dueDay: 1, months: [Number(m.slice(5))] });
    const d0 = base({ bills: [b], goals: [{ id: 'g', name: 'Rent', saved, target: 250000, months: 1, hue: 1, bill: 'b', monthly: 1 }] });
    const d1 = { ...d0, ...saveToGoal(d0, today, 'g', 50000) };
    return { ...d1, ...applyOccurrence(d1, b, m, today.today) };
  };
  const now = (d: Data) => { const s = sharesOf(d, today)!; return [s.need.total, s.save.total]; };
  it('with money left, what it paid still isn’t a need again', () => {
    const d = paid(300000), after = { ...d, ...stopSaving(d, 'b') };
    expect(after.goals[0]).toMatchObject({ saved: 100000 });
    expect(after.goals[0].bill).toBeUndefined();
    expect([now(d), now(after)]).toEqual([[0, 50000], [0, 50000]]);
  });
  it('emptied and gone, what was put in and spent this month is a need, and nothing is lost', () => {
    const d = paid(200000), after = { ...d, ...stopSaving(d, 'b') };
    expect(after.goals).toHaveLength(0);
    expect([now(d), now(after)]).toEqual([[0, 50000], [50000, 0]]);
    expect(now({ ...d, ...removeGoal(d, 'g') })).toEqual([50000, 0]);
  });
  it('counts only what went through it this month, also when stopping first and deleting later', () => {
    // 220.000 + 50.000 - 250.000 leaves 20.000: of this month's 50.000, 30.000 went to the bill.
    const d = paid(220000), stop = { ...d, ...stopSaving(d, 'b') };
    expect(now(stop)).toEqual([30000, 20000]);
    expect(now({ ...stop, ...removeGoal(stop, 'g') })).toEqual([30000, 0]);
    expect(now({ ...d, ...removeGoal(d, 'g') })).toEqual([30000, 0]);
    // It still held more than was put in: deleting only frees that money.
    const more = paid(300000);
    expect(now({ ...more, ...removeGoal(more, 'g') })).toEqual([0, 0]);
    // The same through a box: 220.000 there before and 50.000 more this month.
    const b = bill({ amt: 250000, auto: true, acct: 'bank' }), e0 = base({ bills: [b], goals: [{ id: 'g', name: 'Rent', saved: 220000, target: 250000, months: 1, hue: 1, bill: 'b', at: { bx: 220000 } }] });
    e0.accounts.push({ id: 'bx', name: 'Box', kind: 'Box', type: 'savings', bal: 220000, hue: 1, box: 'bank' });
    const e1 = { ...e0, ...setAsideIn(e0, today, { goal: 'g', amt: 50000, acct: 'bank', box: { id: 'bx' } }) }, e2 = { ...e1, ...applyOccurrence(e1, b, m, today.today) };
    expect([now(e2), now({ ...e2, ...stopSaving(e2, 'b') })]).toEqual([[0, 50000], [30000, 20000]]);
  });
  it('goes by the day it was paid when another month’s bill is paid this month', () => {
    const last = ctxAt(addDays(m + '-01', -1)).month, b = bill({ amt: 250000, auto: true, acct: 'bank' });
    const d0 = base({ bills: [b], goals: [{ id: 'g', name: 'Rent', saved: 200000, target: 1, months: 1, hue: 1, bill: 'b' }] });
    const d1 = { ...d0, ...saveToGoal(d0, today, 'g', 50000) }, d2 = { ...d1, ...applyOccurrence(d1, b, last, today.today) };
    const after = { ...d2, ...removeGoal(d2, 'g') };
    expect(after.bills[0].goalPaid).toEqual({ [last]: 200000 });
  });
  it('undoing the payment afterwards forgets what the goal had paid', () => {
    const d = paid(300000), d1 = { ...d, ...stopSaving(d, 'b') }, d2 = { ...d1, ...undoOccurrence(d1, d1.bills[0], m) };
    expect(d2.bills[0].goalPaid).toEqual({});
    expect(now({ ...d2, ...applyOccurrence(d2, d2.bills[0], m, today.today) })[0]).toBe(250000);
  });
});
