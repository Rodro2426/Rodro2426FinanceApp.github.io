import { describe, expect, it } from 'vitest';
import { addPaidByFriend, followPart, otherAmounts, owedAmounts, owedLine, splitShares, typeAmount, type Typed } from './friendSplit';
import type { Debt } from './types';

const debt = (name: string, amt: number, paid = 0): Debt => ({ id: name, ts: 0, dir: 'owed', name, amt, date: '2026-12-08', pays: paid ? [{ id: 'p', ts: 0, amt: paid, date: '2026-12-09' }] : [] });

describe('splitting a purchase with people', () => {
  it('equal parts, rounding stays with you', () => {
    expect(splitShares(120000, [0, 0], true)).toEqual({ mine: 40000, owed: [40000, 40000] });
    expect(splitShares(100000, [0, 0], true)).toEqual({ mine: 33334, owed: [33333, 33333] });
  });
  it('each one their own amount', () => {
    expect(splitShares(120000, [35000, 35000], false)).toEqual({ mine: 50000, owed: [35000, 35000] });
    expect(splitShares(50000, [30000, 30000], false).mine).toBe(-10000);
  });
  it('other amounts: they owe you all of it until you change one', () => {
    const u = undefined;
    expect(owedAmounts(120000, [u])).toEqual([120000]);
    expect(owedAmounts(100000, [u, u, u])).toEqual([33333, 33333, 33334]);
    expect(owedAmounts(120000, [50000])).toEqual([50000]);
    expect(owedAmounts(120000, [40000, u])).toEqual([40000, 60000]);
    expect(owedAmounts(120000, [80000, u])).toEqual([80000, 40000]);
    expect(owedAmounts(120000, [0, u])).toEqual([0, 60000]);
    expect(splitShares(120000, owedAmounts(120000, [u, u]), false).mine).toBe(0);
  });
  it('either amount can be typed and the other completes the total', () => {
    const T = 120000, none = (n: number): Typed => ({ them: Array(n).fill(undefined) });
    const see = (t: Typed, payer: number) => { const x = otherAmounts(T, t, payer); return [x.mine, ...x.owed]; };
    for (const payer of [-1, 0]) {
      expect(see(none(1), payer)).toEqual(payer < 0 ? [0, 120000] : [120000, 0]);
      const mine = typeAmount(T, none(1), payer, -1, 50000), theirs = typeAmount(T, mine, payer, 0, 30000);
      expect(see(mine, payer)).toEqual([50000, 70000]);
      expect(see(theirs, payer)).toEqual([90000, 30000]);
      expect(see(typeAmount(T, theirs, payer, -1, 20000), payer)).toEqual([20000, 100000]);
    }
    // Ana (0) paid, Juan (1) was there too: hers completes mine, mine completes his.
    const a = typeAmount(T, none(2), 0, -1, 50000), b = typeAmount(T, a, 0, 1, 20000);
    expect(see(a, 0)).toEqual([50000, 70000, 0]);
    expect(see(b, 0)).toEqual([30000, 70000, 20000]);
    expect(see(typeAmount(T, b, 0, -1, 40000), 0)).toEqual([40000, 60000, 20000]);
    // I paid for two: they share what isn't mine.
    const c = typeAmount(T, none(2), -1, -1, 20000);
    expect(see(c, -1)).toEqual([20000, 50000, 50000]);
    expect(see(typeAmount(T, c, -1, 0, 60000), -1)).toEqual([10000, 60000, 50000]);
  });
  it('says who owes you, and when they paid', () => {
    expect(owedLine([])).toBeNull();
    expect(owedLine([debt('Ana', 40000)])).toBe('Ana owes you $40.000');
    expect(owedLine([debt('Ana', 40000), debt('Juan', 40000, 10000)])).toBe('2 friends owe you $70.000');
    expect(owedLine([debt('Ana', 1), debt('Juan', 1), debt('Caro', 1)])).toBe('3 friends owe you $3');
    expect(owedLine([debt('Ana', 40000, 40000)])).toBe('Ana paid you back');
    expect(owedLine([debt('maria.fernanda.restrepo', 30000)])).toBe('1 friend owes you $30.000');
    expect(owedLine([debt('Ana', 40000, 40000), debt('Juan', 40000)])).toBe('Juan owes you $40.000');
    expect(owedLine([debt('Ana', 40000, 40000), debt('Juan', 40000, 40000)])).toBe('2 friends paid you back');
  });
});

// Whole flow: 100.000 dinner paid in full, split with Ana and Juan, 33.333 each, mine 33.334.
import { emptyData, sampleData } from './seed';
import { saveDebt, deleteDebt, addDebtPay, debtAcctLines } from './debts';
import { acctTxns, chargeAccount, myExpenses } from './derive';
import { netWorth } from './networth';
import type { Data } from './types';

function base(acct: 'bank' | 'visa'): Data {
  const e = emptyData(sampleData('2026-12-08'));
  const d: Data = { ...e, settings: { ...e.settings, currency: 'COP', owedInNetWorth: true }, pockets: [], expenses: [], incomes: [], moves: [], goals: [], payments: [], bills: [], debts: [],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 500000, hue: 85 }, { id: 'visa', name: 'Visa', kind: 'Credit', type: 'card', bal: 0, limit: 5000000, due: 'Nov 25', hue: 250 }] };
  const sh = splitShares(100000, [0, 0], true);
  let y: Data = { ...d, expenses: [{ id: 'e1', ts: 10, p: '', a: acct, amt: sh.mine, note: 'Dinner', date: '2026-12-08', tags: [], cat: 'Food', sub: 'General' }], accounts: chargeAccount(d.accounts, acct, sh.mine) };
  ['Ana', 'Juan'].forEach((n, i) => { y = { ...y, ...saveDebt(y, { id: n, ts: 11 + i, dir: 'owed', name: n, amt: sh.owed[i], date: '2026-12-08', acct, pays: [], exp: 'e1' }) }; });
  return y;
}
const bal = (d: Data, id: string) => d.accounts.find(a => a.id === id)!.bal;

describe('split purchase: balances and history agree', () => {
  for (const acct of ['bank', 'visa'] as const) {
    it(`${acct}: account moves by the full price, history opening is unchanged, one row`, () => {
      const d = base(acct);
      expect(bal(d, acct)).toBe(acct === 'bank' ? 400000 : 100000);
      const { list, opening } = acctTxns(d, acct);
      expect(list).toHaveLength(1);
      expect(list[0].lent).toBe(66666);
      expect(list[0].show).toBe(-33334);
      expect(opening).toBe(acct === 'bank' ? 500000 : 0);
      expect(debtAcctLines(d, acct)).toHaveLength(0);
    });
  }
  it('spending counts only my part; net worth keeps the money people owe', () => {
    const d = base('bank');
    expect(myExpenses(d).reduce((s, e) => s + e.amt, 0)).toBe(33334);
    expect(netWorth(d).total).toBe(500000 - 33334);
  });
  it('a payback adds its own line and the history still closes', () => {
    let d = base('bank');
    d = { ...d, ...addDebtPay(d, 'Ana', { id: 'p1', ts: 20, amt: 33333, date: '2026-12-09', acct: 'bank' })! };
    const { list, opening } = acctTxns(d, 'bank');
    expect(list).toHaveLength(2);
    expect(opening).toBe(500000);
  });
  it('debt moved to another account: the loan line shows there, both histories close', () => {
    let d = base('bank');
    d = { ...d, ...saveDebt(d, { ...d.debts![0], acct: 'visa' }) };
    expect(acctTxns(d, 'bank').opening).toBe(500000);
    expect(acctTxns(d, 'visa').opening).toBe(0);
    expect(acctTxns(d, 'visa').list).toHaveLength(1);
  });
  it('deleting the debts and the expense restores every balance', () => {
    let d = base('visa');
    d = { ...d, ...addDebtPay(d, 'Ana', { id: 'p1', ts: 20, amt: 10000, date: '2026-12-09', acct: 'bank' })! };
    for (const id of ['Ana', 'Juan']) d = { ...d, ...deleteDebt(d, id) };
    d = { ...d, accounts: chargeAccount(d.accounts, 'visa', -33334), expenses: [] };
    expect(bal(d, 'visa')).toBe(0);
    expect(bal(d, 'bank')).toBe(500000);
  });
});

// The other way around: Ana paid the 100.000 dinner, my part is 33.334.
describe('a friend paid', () => {
  const start = (): Data => { const d = base('bank'); return { ...d, expenses: [], debts: [], accounts: d.accounts.map(a => (a.id === 'bank' ? { ...a, bal: 500000 } : a)) }; };
  const paid = () => addPaidByFriend(start(), { id: 'e1', ts: 10, p: '', amt: 33334, note: 'Dinner', date: '2026-12-08', tags: [], cat: 'Food', sub: 'General' }, { name: 'Ana', friend: 'u1' }, 'd1');
  it('my part is spending, no account moves, and I owe it', () => {
    const d = paid();
    expect(bal(d, 'bank')).toBe(500000);
    expect(bal(d, 'visa')).toBe(0);
    expect(myExpenses(d).reduce((s, e) => s + e.amt, 0)).toBe(33334);
    expect(d.debts).toMatchObject([{ id: 'd1', dir: 'owe', name: 'Ana', friend: 'u1', amt: 33334, exp: 'e1' }]);
    expect(d.debts![0].acct).toBeUndefined();
    expect(netWorth(d).total).toBe(500000 - 33334);
    expect(owedLine(d.debts!)).toBe('Owed to Ana');
  });
  it('paying her back takes it from the account without counting it as spending again', () => {
    const d0 = paid(), d = { ...d0, ...addDebtPay(d0, 'd1', { id: 'p1', ts: 20, amt: 33334, date: '2026-12-09', acct: 'bank' })! };
    expect(bal(d, 'bank')).toBe(500000 - 33334);
    expect(myExpenses(d).reduce((s, e) => s + e.amt, 0)).toBe(33334);
    expect(netWorth(d).total).toBe(500000 - 33334);
    expect(acctTxns(d, 'bank').opening).toBe(500000);
    expect(owedLine(d.debts!)).toBe('You paid Ana back');
  });
  it('the debt follows my part when I edit it, never below what I already paid', () => {
    const d = paid(), e = d.expenses[0], to = (y: Data, amt: number) => followPart({ ...y, expenses: [{ ...e, amt }] }, e).debts![0].amt;
    expect(to(d, 40000)).toBe(40000);
    const part = { ...d, ...addDebtPay(d, 'd1', { id: 'p1', ts: 20, amt: 20000, date: '2026-12-09', acct: 'bank' })! };
    expect(to(part, 10000)).toBe(20000);
    // Only the note changed: a debt adjusted by hand stays as it was.
    const byHand = { ...d, debts: [{ ...d.debts![0], amt: 50000 }] };
    expect(to(byHand, e.amt)).toBe(50000);
  });
});
