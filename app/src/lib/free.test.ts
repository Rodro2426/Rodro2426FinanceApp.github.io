import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data, Pocket } from './types';
import { ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { coverView, freeMode, freeView, homeMode, livePockets, monthRoom, overWithoutNext, resetFreeParts, toggleFreePart, type FreeView } from './free';
import { applyOccurrence, undoOccurrence } from './schedule';
import { monthSummary, pocketToSpend, splitAmong } from './plan';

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
  it('pockets while one is on; month when none is on; trip inside the vacation dates', () => {
    expect(freeMode(world({ pockets: [P('a', 1000)] }), c)).toBe('pockets');
    expect(freeMode(world({ pockets: [P('a', 1000, { off: true })] }), c)).toBe('month');
    expect(freeMode(world(), c)).toBe('month');
    const d = world({ pockets: [P('a', 1000)] });
    expect(freeMode({ ...d, settings: { ...d.settings, vacation: { amt: 1, from: '2026-12-05', to: '2026-12-10' } } }, c)).toBe('trip');
    expect(freeMode({ ...d, settings: { ...d.settings, vacation: { amt: 1, from: '2026-12-01', to: '2026-12-09' } } }, c)).toBe('pockets');
  });
});

const acct = (id: string, bal: number, extra: Record<string, unknown> = {}) => ({ id, name: id, kind: 'Checking', type: 'bank' as const, bal, hue: 85, ...extra });

describe('freeView: month', () => {
  it('accounts − what cards owe − bills still to pay; spending is already in those balances, so it is not taken off again', () => {
    const d = world({
      accounts: [acct('bank', 2000000), acct('save', 500000, { kind: 'Savings', type: 'savings' }), acct('mom', 999, { notMine: true }),
        acct('visa', 300000, { kind: 'Card', type: 'card' }), acct('momcard', 50, { kind: 'Card', type: 'card', notMine: true })],
      bills: [bill('luz', 180000, 15), bill('arr', 1000000, 5, { paidMonths: ['2026-12'] }), bill('sal', 4500000, 1, { kind: 'Income' })],
      expenses: [exp('rent', 1020000, '2026-12-05', { ruleId: 'arr', ruleMonth: '2026-12' }), exp('a', 300000, '2026-12-03'), exp('b', 20000, '2026-12-10'), exp('nov', 99, '2026-11-30')]
    });
    const v = freeView(d, c);
    expect([v.cash, v.cards, v.billsLeft, v.spent]).toEqual([2500000, 300000, 180000, 320000]);
    expect(v.bills).toBe(1020000 + 180000);
    // The 4.500.000 income due on the 1st hasn't arrived this month: it's money still to come.
    expect(v.parts.find(p => p.key === 'income:sal')).toMatchObject({ amt: 4500000, on: true, due: '2026-12-01' });
    expect(v.left).toBe(2500000 + 4500000 - 300000 - 180000);
    expect(v.budget).toBe(v.left + 320000);
    expect(v.daysLeft).toBe(22);
    expect(v.today.budget).toBeCloseTo((v.left + 20000) / 22);
    expect(v.today.left).toBeCloseTo(v.today.budget - 20000);
  });
  it('a bill that starts after its due day this month is left out', () => {
    const d = world({ bills: [bill('gym', 90000, 3, { start: '2026-12-20' })] });
    expect(freeView(d, c).bills).toBe(0);
  });
  it('overspent: cards owe more than the accounts have, so today has nothing to spend and shows what went over today', () => {
    const d = world({ accounts: [acct('bank', 100000), acct('visa', 150000, { kind: 'Card', type: 'card' })], expenses: [exp('a', 150000, '2026-12-03'), exp('b', 5000, '2026-12-10')] });
    const v = freeView(d, c);
    expect(v.left).toBe(-50000);
    expect(v.today.budget).toBe(0);
    expect(v.today.left).toBe(-5000);
  });
});

describe('freeView: money moving', () => {
  it('paying a bill, paying a card or moving between own accounts leaves free money and budget unchanged; an overpaid card is not a credit', () => {
    const before = world({ accounts: [acct('bank', 1000000), acct('save', 0, { type: 'savings' }), acct('visa', 200000, { type: 'card' })],
      bills: [bill('luz', 100000, 15), bill('pay', 200000, 12, { kind: 'CardPayment' })], expenses: [exp('a', 50000, '2026-12-03', { a: 'visa' })] });
    // luz paid (bank -100000, expense with ruleId), visa paid 200000 from bank, 300000 bank -> savings
    const after = world({ accounts: [acct('bank', 400000), acct('save', 300000, { type: 'savings' }), acct('visa', 0, { type: 'card' })],
      bills: [bill('luz', 100000, 15, { paidMonths: ['2026-12'] }), bill('pay', 200000, 12, { kind: 'CardPayment', paidMonths: ['2026-12'] })],
      expenses: [exp('a', 50000, '2026-12-03', { a: 'visa' }), exp('l', 100000, '2026-12-05', { ruleId: 'luz', ruleMonth: '2026-12' })] });
    const x = freeView(before, c), y = freeView(after, c);
    expect([x.left, x.budget]).toEqual([700000, 750000]);
    expect([y.left, y.budget]).toEqual([700000, 750000]);
    const over = freeView(world({ accounts: [acct('bank', 100), acct('visa', -5000, { type: 'card' })] }), c);
    expect([over.cards, over.left]).toEqual([0, 100]);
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
  it('paused: pockets are back; resumed: what was spent on the paused days is not taken from the vacation', () => {
    const d0 = world({ expenses: [exp('a', 200000, '2026-12-06'), exp('home', 80000, '2026-12-08'), exp('b', 30000, '2026-12-10')] });
    const vac = { amt: 2000000, from: '2026-12-05', to: '2026-12-20' };
    expect(freeMode({ ...d0, settings: { ...d0.settings, vacation: { ...vac, paused: '2026-12-07' } } }, c)).not.toBe('trip');
    const v = freeView({ ...d0, settings: { ...d0.settings, vacation: { ...vac, pauses: [['2026-12-07', '2026-12-09']] } } }, c);
    expect(v.spent).toBe(230000);
    expect(v.left).toBe(1770000);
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
    // Each expense also came out of the account: 3.100.000 at the start of the month.
    const lean = freeView(world({ accounts: [acct('bank', 3000000)], expenses: [exp('a', 100000, '2026-12-02')] }), c);
    const big = freeView(world({ accounts: [acct('bank', 2500000)], expenses: [exp('a', 600000, '2026-12-02')] }), c);
    expect(lean.week.budget - big.week.budget).toBeCloseTo(500000 * 7 / 25);
    const now = freeView(world({ accounts: [acct('bank', 2950000)], expenses: [exp('a', 100000, '2026-12-02'), exp('b', 50000, '2026-12-08')] }), c);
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

describe('freeView: what you owe people, what they owe you, and lines switched off', () => {
  const debt = (id: string, dir: 'owed' | 'owe', amt: number, paid = 0) => ({ id, ts: 1, dir, name: id, amt, date: '2026-12-01', pays: paid ? [{ id: id + 'p', ts: 1, amt: paid, date: '2026-12-02' }] : [] });
  const base = () => world({
    accounts: [acct('bank', 1000000), acct('save', 600000, { type: 'savings' }), acct('visa', 200000, { kind: 'Card', type: 'card' })],
    bills: [bill('luz', 100000, 20)],
    debts: [debt('ana', 'owed', 80000), debt('leo', 'owe', 50000, 20000), debt('old', 'owe', 9, 9)]
  });
  it('each account, person, card, bill and debt is its own line: + what you have, − what will leave', () => {
    const v = freeView(base(), c);
    expect(v.parts.map(p => [p.key, p.kind, p.amt, p.on])).toEqual([
      ['acct:bank', 'acct', 1000000, true], ['acct:save', 'acct', 600000, true], ['debt:ana', 'owed', 80000, true],
      ['acct:visa', 'card', -200000, true], ['bill:luz', 'bill', -100000, true], ['debt:leo', 'iowe', -30000, true]]);
    expect(v.parts.find(p => p.key === 'bill:luz')?.due).toBe('2026-12-20');
    expect(v.left).toBe(1000000 + 600000 - 200000 - 100000 - 30000 + 80000);
  });
  it('a switched-off line stays in the list but no longer counts, and switches back on', () => {
    let d = base();
    d = { ...d, ...toggleFreePart(d, 'acct:save') };
    d = { ...d, ...toggleFreePart(d, 'debt:ana') };
    const v = freeView(d, c);
    expect(v.parts.find(p => p.key === 'acct:save')).toMatchObject({ amt: 600000, on: false });
    expect(v.left).toBe(1000000 - 200000 - 100000 - 30000);
    d = { ...d, ...toggleFreePart(d, 'debt:ana') };
    expect(freeView(d, c).left).toBe(1000000 - 200000 - 100000 - 30000 + 80000);
    expect(d.settings.freeOff).toEqual(['acct:save']);
  });
});

describe('coverView: with pockets, what is left at the end of the month', () => {
  const d0 = () => world({
    accounts: [acct('bank', 2000000), acct('visa', 300000, { kind: 'Card', type: 'card' })],
    pockets: [P('food', 100000), P('fun', 50000), P('rest', 40000, { off: true })],
    bills: [bill('luz', 120000, 20), bill('gym', 90000, 25, { pocket: 'fun' }), bill('old', 70000, 3, { paidMonths: ['2026-12'] })],
    debts: [{ id: 'leo', ts: 1, dir: 'owe', name: 'Leo', amt: 50000, date: '2026-12-01', pays: [] }]
  });
  it('accounts − cards − bills − debts − what each pocket that is on still has to spend; a bill tied to a pocket is not taken twice', () => {
    const d = d0(), v = coverView(d, c);
    const toSpend = (id: string) => pocketToSpend(d, id, c);
    expect(v.parts.map(p => p.key)).toEqual(['acct:bank', 'acct:visa', 'bill:luz', 'debt:leo', 'pocket:food', 'pocket:fun']);
    expect(v.parts.find(p => p.key === 'pocket:food')!.amt).toBeCloseTo(-toSpend('food'));
    expect(v.left).toBeCloseTo(2000000 - 300000 - 120000 - 50000 - toSpend('food') - toSpend('fun'));
    expect(v.to).toBe('2026-12-31');
  });
  it('a pocket left out of the summary stops counting', () => {
    let d = d0();
    const before = coverView(d, c).left, food = pocketToSpend(d, 'food', c);
    d = { ...d, ...toggleFreePart(d, 'pocket:food') };
    expect(coverView(d, c).left).toBeCloseTo(before + food);
  });
  it('without pockets (month mode) the gym bill is a bill again', () => {
    const d = d0();
    expect(freeView({ ...d, pockets: d.pockets.map(p => ({ ...p, off: true })) }, c).parts.some(p => p.key === 'bill:gym')).toBe(true);
  });
  it('a bill tied to a pocket bigger than what that pocket has left still counts in full', () => {
    // food has 100000 and nothing spent; the 500000 bill is paid from it, so 500000 will leave, not 100000.
    const d = world({ pockets: [P('food', 100000)], bills: [bill('rent', 500000, 20, { pocket: 'food' })] });
    expect(coverView(d, c).left).toBe(1000000 - Math.max(pocketToSpend(d, 'food', c), 500000));
    expect(coverView(d, c).left).toBe(500000);
  });
  it('a bill tied to a pocket that is off or deleted is a bill line; the off pocket adds no line', () => {
    const d = world({ pockets: [P('a', 100000), P('off', 100000, { off: true })], expenses: [exp('x', 900000, '2026-12-03', { p: 'a' })],
      bills: [bill('b1', 30000, 20, { pocket: 'off' }), bill('b2', 40000, 21, { pocket: 'gone' })] });
    const v = coverView(d, c);
        expect(v.parts.map(p => p.key)).toEqual(['acct:bank', 'bill:b1', 'bill:b2', 'pocket:a']);
    expect(v.left).toBeCloseTo(1000000 - 70000 - pocketToSpend(d, 'a', c));
  });
  it('matches monthSummary.real when there are no bills, debts or cards', () => {
    const d = world({ pockets: [P('a', 100000), P('b', 50000, { period: 'half' })], expenses: [exp('x', 20000, '2026-12-03', { p: 'a' })] });
    expect(coverView(d, c).left).toBeCloseTo(-monthSummary(d, c).real);
  });
});

describe('income still to come, the next one, and cards by statement', () => {
  const inc = (id: string, amt: number, dueDay: number, extra: Partial<Bill> = {}) => bill(id, amt, dueDay, { kind: 'Income', ...extra });
  it('income not arrived yet counts; income already here shows the next month, off until switched on', () => {
    let d = world({ accounts: [acct('bank', 1000000)], bills: [inc('q1', 2000000, 1, { paidMonths: ['2026-12'] }), inc('q2', 2000000, 16)] });
    let v = freeView(d, c);
    expect(v.parts.filter(p => p.kind === 'income' || p.kind === 'next').map(p => [p.key, p.due, p.on])).toEqual([['next:q1', '2027-01-01', false], ['income:q2', '2026-12-16', true]]);
    expect(v.left).toBe(3000000);
    d = { ...d, ...toggleFreePart(d, 'next:q1') };
    v = freeView(d, c);
    expect(v.left).toBe(5000000);
    expect(d.settings.freeOn).toEqual(['next:q1']);
    d = { ...d, ...toggleFreePart(d, 'income:q2') };
    expect(freeView(d, c).left).toBe(3000000);
    d = { ...d, ...resetFreeParts(d) };
    expect(freeView(d, c).left).toBe(3000000);
  });
  it('an income that starts later this month waits for next month', () => {
    const d = world({ accounts: [acct('bank', 0)], bills: [inc('new', 900000, 1, { start: '2026-12-10' })] });
    expect(freeView(d, c).parts.map(p => [p.key, p.due, p.on])).toEqual([['acct:bank', undefined, true], ['next:new', '2027-01-01', false]]);
  });
  it('a card with cutoff and pay-by days: this statement and the next one, each with its dates', () => {
    // Cutoff on the 25th, pay by the 10th. Today Dec 10: the Nov 25 statement is due today; what was bought after it goes on the Dec 25 one, due Jan 10.
    const d = world({ accounts: [acct('bank', 1000000), acct('visa', 500000, { kind: 'Card', type: 'card', cutDay: 25, payDay: 10 })],
      expenses: [exp('late', 200000, '2026-11-30', { a: 'visa' })] });
    const cards = freeView(d, c).parts.filter(p => p.kind === 'card');
    expect(cards.map(p => [p.key, p.amt, p.stage, p.cut, p.due])).toEqual([
      ['acct:visa', -300000, 'statement', '2026-11-25', '2026-12-10'], ['later:visa', -200000, 'later', '2026-12-25', '2027-01-10']]);
    expect(freeView(d, c).left).toBe(1000000 - 500000);
  });
  it('income arriving on its own: pending before, next month after, never both; skipped, not-mine account, quincena, day 31, USD', () => {
    const q = (id: string, day: number) => inc(id, 2000000, day, { auto: true, acct: 'bank' });
    let d = world({ accounts: [acct('bank', 0)], bills: [q('q1', 1), q('q2', 31)] });
    const on = (x: Data) => freeView(x, c).parts.filter(p => p.kind === 'income' || p.kind === 'next').map(p => p.key);
    expect(on(d)).toEqual(['income:q1', 'income:q2']);
    // q1 lands: the account rises by exactly the line that disappears (total unchanged).
    const before = freeView(d, c).left;
    d = { ...d, ...applyOccurrence(d, d.bills[0], '2026-12', '2026-12-01') };
    expect(on(d)).toEqual(['next:q1', 'income:q2']);
    expect(freeView(d, c).left).toBe(before);
    // q2 is on day 31 in a 30-day month: it is due on the 30th.
    expect(freeView(d, ctxAt('2026-11-10')).parts.find(p => p.key === 'income:q2')?.due).toBe('2026-11-30');
    // Undone (skipped): nothing is pending any more, the next one shows instead.
    d = { ...d, ...undoOccurrence(d, d.bills[0], '2026-12') };
    expect(on(d)).toEqual(['next:q1', 'income:q2']);
    // Paid into an account that isn't mine: no line.
    expect(on({ ...d, accounts: [acct('bank', 0, { notMine: true })] })).toEqual([]);
  });
  it('salary lines follow "this month came in different"; USD income is counted in pesos', () => {
    const d = world({ accounts: [acct('bank', 0)], incomeStr: '4000000', monthIncome: { '2026-12': { amt: 5000000, from: '2026-12-01', adj: {} } },
      bills: [inc('s1', 0, 1, { salary: true }), inc('s2', 0, 16, { salary: true })] });
    expect(freeView(d, c).parts.filter(p => p.kind === 'income').map(p => p.amt)).toEqual([2500000, 2500000]);
    const u = world({ accounts: [acct('bank', 0)], bills: [inc('usd', 100, 20, { currency: 'USD' } as Partial<Bill>)] });
    expect(freeView(u, c).parts.find(p => p.key === 'income:usd')!.amt).toBeGreaterThan(100);
  });
  it('card lines always add up to the balance; none for a paid card; one line with only a cutoff or only a pay-by day', () => {
    const v = (extra: Record<string, unknown>, bal: number, ex: ReturnType<typeof exp>[] = []) =>
      freeView(world({ accounts: [acct('bank', 0), acct('visa', bal, { kind: 'Card', type: 'card', ...extra })], expenses: ex }), c).parts.filter(p => p.kind === 'card');
    const sum = (l: { amt: number }[]) => l.reduce((a, p) => a + p.amt, 0);
    // Statement already paid in full, only post-cutoff purchases owed: just the later line.
    const later = v({ cutDay: 25, payDay: 10 }, 100000, [exp('x', 100000, '2026-12-01', { a: 'visa' })]);
    expect(later.map(p => p.key)).toEqual(['later:visa']);
    expect(sum(later)).toBe(-100000);
    // Overdue statement (pay-by day 5 passed on Dec 5): still a line, due in the past, balance intact.
    const od = v({ cutDay: 25, payDay: 5 }, 250000, [exp('x', 50000, '2026-12-02', { a: 'visa' })]);
    expect(od.map(p => [p.key, p.due])).toEqual([['acct:visa', '2026-12-05'], ['later:visa', '2027-01-05']]);
    expect(sum(od)).toBe(-250000);
    expect(v({ cutDay: 25 }, 70000).map(p => [p.key, p.amt])).toEqual([['acct:visa', -70000]]);
    expect(v({ payDay: 25 }, 70000).map(p => [p.key, p.amt])).toEqual([['acct:visa', -70000]]);
    expect(v({ cutDay: 25, payDay: 10 }, 0)).toEqual([]);
    expect(v({ cutDay: 25, payDay: 10 }, -5000)).toEqual([]);
  });
});


describe('homeMode: the P button on Home', () => {
  it('off counts all your money while pockets stay on; on, no pockets and a vacation are as freeMode says', () => {
    const d = world({ pockets: [P('a', 1000)] });
    const all = { ...d, settings: { ...d.settings, homeAll: true } };
    expect(homeMode(d, c)).toBe('pockets');
    expect(homeMode(all, c)).toBe('month');
    expect(freeMode(all, c)).toBe('pockets');
    const none = { ...all, pockets: [P('a', 1000, { off: true })] };
    expect(homeMode(none, c)).toBe('month');
    expect(homeMode({ ...all, settings: { ...all.settings, vacation: { amt: 1, from: '2026-12-05', to: '2026-12-10' } } }, c)).toBe('trip');
  });
});

describe('homeMode P off: freeView with pockets live', () => {
  it('equals the no-pocket numbers: a pocket-tied bill and its spending are counted once', () => {
    const base = { accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank' as const, bal: 1_000_000, hue: 85 }], bills: [bill('rent', 300000, 20, { pocket: 'a' })], expenses: [exp('e1', 50000, '2026-12-03')] };
    const withP = world({ ...base, pockets: [P('a', 100000)] }), without = world({ ...base, pockets: [P('a', 100000, { off: true })] });
    const a = freeView(withP, c), b = freeView(without, c);
    // by hand: 1,000,000 - unpaid rent 300,000 = 700,000 left; spent 50,000; budget 750,000
    expect(a.left).toBe(700000); expect(a.spent).toBe(50000); expect(a.budget).toBe(750000);
    expect(a.left).toBe(b.left); expect(a.today).toEqual(b.today); expect(a.week).toEqual(b.week);
  });
  it('a vacation wins over P off', () => {
    const d = world({ pockets: [P('a', 1000)] });
    const v = { ...d, settings: { ...d.settings, homeAll: true, vacation: { amt: 500000, from: '2026-12-05', to: '2026-12-12' } } };
    expect(homeMode(v, c)).toBe('trip'); expect(freeView(v, c).kind).toBe('trip');
  });
});

describe('normalize: the old "Just the month" switch (settings.noPockets)', () => {
  it('turns every pocket off, drops the flag and keeps the data; running twice changes nothing; mode stays month', async () => {
    const { normalize } = await import('./store');
    const old = world({ pockets: [P('a', 1000), P('b', 500, { off: true })] });
    const d = normalize({ ...old, settings: { ...old.settings, noPockets: true } });
    expect('noPockets' in d.settings).toBe(false);
    expect(d.pockets.map(p => p.off)).toEqual([true, true]);
    expect(d.pockets.map(p => p.weeklyStr)).toEqual(['1000', '500']);
    expect(freeMode(d, c)).toBe('month');
    expect(normalize(d)).toEqual(d);
    const on = normalize(old);
    expect(on.pockets.map(p => p.off)).toEqual([undefined, true]);
    expect(freeMode(on, c)).toBe('pockets');
  });
  it('cover: a switched-off account comes out of what you have and out of the result', () => {
    const d = world({ accounts: [acct('bank', 1000000), acct('save', 500000, { kind: 'Savings', type: 'savings' })], pockets: [P('food', 100000)] });
    const have = (x: Data) => coverView(x, c).parts.reduce((a, p) => a + (p.on && p.amt > 0 ? p.amt : 0), 0);
    expect(have(d)).toBe(1500000);
    const off = { ...d, ...toggleFreePart(d, 'acct:save') };
    expect(have(off)).toBe(1000000);
    expect(coverView(off, c).left).toBeCloseTo(coverView(d, c).left - 500000);
  });
});

describe('monthRoom: what a new pocket has room for this month, counting debts', () => {
  it('what you have minus what you owe, each other pocket with what it still has, and switched-off lines left out', () => {
    const d = world({ accounts: [acct('bank', 1000000), acct('visa', 300000, { type: 'card' })], pockets: [P('food', 100000), P('fun', 50000)] });
    const r = monthRoom(d, c);
    expect(r.have).toBe(1000000);
    expect(r.owe).toBe(300000);
    // Pay still to come counts as room, but it isn't money you have.
    const pay = monthRoom({ ...d, bills: [{ id: 'pay', name: 'Pay', kind: 'Income', amt: 500, dueDay: 31, hue: 1, paidMonths: [] }] } as Data, c);
    expect([pay.have, pay.coming, pay.available]).toEqual([1000000, 500, 700500]);
    expect(r.available).toBe(700000);
    expect(r.pockets.map(p => p.id).sort()).toEqual(['food', 'fun']);
    expect(r.pockets.find(p => p.id === 'food')!.left).toBe(-coverView(d, c).parts.find(p => p.key === 'pocket:food')!.amt);
    expect(monthRoom(d, c, 'food').pockets.map(p => p.id)).toEqual(['fun']);
    const off = { ...d, ...toggleFreePart(d, 'acct:visa') };
    expect(monthRoom(off, c).available).toBe(1000000);
  });

  it('a bill tied to a pocket bigger than what the pocket has: the pocket line is the bill (the bigger), and the bill is not counted twice', () => {
    const d = world({ accounts: [acct('bank', 1000000)], pockets: [P('food', 10000)], bills: [bill('gym', 500000, 20, { pocket: 'food' })] });
    const r = monthRoom(d, c);
    expect(r.owe).toBe(0);
    expect(r.pockets).toEqual([{ id: 'food', left: Math.max(pocketToSpend(d, 'food', c), 500000) }]);
    expect(r.pockets[0].left).toBeGreaterThanOrEqual(500000);
    expect(monthRoom(d, c, 'food').pockets).toEqual([]);
  });
  it('a switched-off pocket has no line, and a switched-off pocket line is left out of the room but still listed', () => {
    const d = world({ pockets: [P('food', 100000), P('old', 70000, { off: true })] });
    expect(monthRoom(d, c).pockets.map(p => p.id)).toEqual(['food']);
    const offLine = { ...d, ...toggleFreePart(d, 'pocket:food') };
    expect(monthRoom(offLine, c).pockets).toEqual([]);
  });
  it('negative available when you owe more than you have', () => {
    const d = world({ accounts: [acct('bank', 100000), acct('visa', 400000, { type: 'card' })] });
    const r = monthRoom(d, c);
    expect(r.available).toBe(-300000);
  });
});

describe('carrying over reaches the month: one switch for all pockets', () => {
  it("a week's leftover stays in the pocket with carry over on, so the month's leftover is smaller by it; off, it's savings", () => {
    // 100.000 a week; 30.000 spent in the first week of December; today is Thursday Dec 10.
    const off = world({ accounts: [acct('bank', 1000000)], pockets: [P('food', 100000)], expenses: [exp('a', 30000, '2026-12-03', { p: 'food' })] });
    const on = { ...off, pockets: off.pockets.map(p => ({ ...p, carry: '2026-12-01' })) };
    const left = (x: Data) => -coverView(x, c).parts.find(p => p.key === 'pocket:food')!.amt;
    // The first week is Dec 1–6 (6 of 7 days: 85.714), so 55.714 was left. With carry over it's still the pocket's;
    // without it, it's free money.
    expect(left(on) - left(off)).toBe(55714);
    expect(coverView(off, c).left - coverView(on, c).left).toBe(55714);
    expect(monthRoom(on, c).pockets[0].left - monthRoom(off, c).pockets[0].left).toBe(55714);
  });
});

describe('overWithoutNext: next month\'s pay switched on', () => {
  const view = (left: number, next: number, on = true) => ({ left, parts: [{ key: 'next:pay', kind: 'next', ref: 'pay', name: 'Pay', amt: next, on }] }) as unknown as FreeView;
  it('is what this month went over when the number only stays up thanks to next month', () => {
    expect(overWithoutNext(view(300000, 1100000))).toBe(800000);
  });
  it('is 0 when this month alone is still fine, or next pay is off', () => {
    expect(overWithoutNext(view(1300000, 1100000))).toBe(0);
    expect(overWithoutNext(view(-200000, 1100000, false))).toBe(0);
  });
});

describe('overWithoutNext on a real freeView', () => {
  const inc = (id: string, amt: number, dueDay: number, extra: Partial<Bill> = {}) => bill(id, amt, dueDay, { kind: 'Income', ...extra });
  it('bank 300k + next pay 1.1M switched on: over by 800k; exactly 0 left alone is not "over"; boundary -0.5', () => {
    let d = world({ accounts: [acct('bank', 300000)], bills: [inc('q1', 1100000, 1, { paidMonths: ['2026-12'] })] });
    d = { ...d, ...toggleFreePart(d, 'next:q1') };
    let v = freeView(d, c);
    expect(v.left).toBe(1400000);
    expect(overWithoutNext(v)).toBe(0); // 300k is still positive without next month
    d = world({ accounts: [acct('bank', -800000)], bills: [inc('q1', 1100000, 1, { paidMonths: ['2026-12'] })] });
    expect(overWithoutNext(freeView(d, c))).toBe(0); // next pay off
    d = { ...d, ...toggleFreePart(d, 'next:q1') };
    v = freeView(d, c);
    expect(v.left).toBe(300000);
    expect(overWithoutNext(v)).toBe(800000);
    expect(overWithoutNext({ ...v, left: 1099999.6 })).toBe(0); // -0.4 rounds to nothing
  });
});
