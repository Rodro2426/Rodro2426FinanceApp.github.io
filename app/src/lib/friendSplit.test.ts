import { describe, expect, it } from 'vitest';
import { owedLine, splitShares } from './friendSplit';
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
