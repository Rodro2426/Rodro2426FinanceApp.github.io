import 'fake-indexeddb/auto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Account, Data } from './types';
import { adjustBalance } from './adjust';
import { inCur, syncFx } from './acctCur';
import { cardCycle } from './cards';
import { newBox } from './boxes';
import { acctTxns, chargeAccount, ctxOf, fmtAcct, ownTxns } from './derive';
import { netWorth } from './networth';
import { deleteDebt, saveDebt } from './debts';
import { applyOccurrence, undoOccurrence } from './schedule';
import { sampleData } from './seed';
import { getData, replaceData, setData } from './store';
import { addTransfer, deleteTransfer } from './transfer';

const first = getData();
afterAll(() => replaceData(first));
const acct = (id: string) => getData().accounts.find(a => a.id === id)!;
const rate = (usdRate: number) => setData(x => ({ investments: { ...x.investments, usdRate } }));
/** A purchase, typed in pesos, or in dollars with `usd`. */
const buy = (id: string, a: string, amt: number, usd?: number) => setData(x => ({
  expenses: [{ id, ts: 1, p: '', a, amt, note: id, date: '2026-11-10', tags: [], cat: 'Food', sub: '', ...(usd ? { orig: { amt: usd, cur: 'USD' as const, rate: x.investments.usdRate, official: false }, own: { [a]: usd } } : {}) }, ...x.expenses],
  accounts: chargeAccount(x.accounts, a, amt)
}));
const drop = (id: string) => setData(x => { const e = x.expenses.find(y => y.id === id)!; return { expenses: x.expenses.filter(y => y !== e), accounts: chargeAccount(x.accounts, e.a, -e.amt) }; });

beforeEach(() => {
  const d = sampleData('2026-11-11'), base: Data = { ...d, settings: { ...d.settings, currency: 'COP', cents: true }, investments: { ...d.investments, usdRate: 4000 } };
  const usd = (id: string, type: Account['type'], bal: number, limit?: number) => inCur(base, { id, name: id, kind: '', type, bal: 0, hue: 1 }, 'USD', { bal, ...(limit ? { limit } : {}) });
  replaceData({ ...base, accounts: [...base.accounts, usd('us', 'bank', 100), usd('visa', 'card', 50, 1000)] });
});

describe('an account in its own currency', () => {
  it('counts in the totals in the app currency, and keeps its dollars when the rate moves', () => {
    expect(acct('us').bal).toBe(400000);
    const before = netWorth(getData()).accounts;
    rate(4200);
    expect(acct('us')).toMatchObject({ bal: 420000, fx: { bal: 100, rate: 4200 } });
    expect(netWorth(getData()).accounts - before).toBe(20000);
    expect(acct('visa')).toMatchObject({ bal: 210000, limit: 4200000, fx: { bal: 50, limit: 1000 } });
    expect(fmtAcct(acct('us'))).toBe('US$100,00');
  });
  it('a purchase takes dollars out, and deleting it later gives the same dollars back', () => {
    buy('buy1', 'us', 80000, 20); buy('buy2', 'us', 40000); buy('buy3', 'visa', 80000, 20);
    expect([acct('us').fx!.bal, acct('visa').fx!.bal]).toEqual([70, 70]);
    rate(5000);
    expect(ownTxns(getData(), acct('us'), acctTxns(getData(), 'us').list).map(t => t.show).sort()).toEqual([-10, -20]);
    drop('buy1'); drop('buy2'); drop('buy3');
    expect([acct('us').fx!.bal, acct('us').bal, acct('visa').fx!.bal]).toEqual([100, 500000, 50]);
  });
  it('editing an amount keeps the rate it was bought at; moving it to another account gives the dollars back', () => {
    buy('buy1', 'us', 80000, 20); rate(5000);
    const edit = (a: string, amt: number) => setData(x => { const e = x.expenses.find(y => y.id === 'buy1')!; return { accounts: chargeAccount(chargeAccount(x.accounts, e.a, -e.amt), a, amt), expenses: x.expenses.map(y => (y.id === 'buy1' ? { ...y, a, amt } : y)) }; });
    edit('us', 40000); expect(acct('us').fx!.bal).toBe(90);
    const cash = acct('a3').bal;
    edit('a3', 40000); expect([acct('us').fx!.bal, acct('a3').bal]).toEqual([100, cash - 40000]);
  });
  it('moving money in and out, and undoing it, ends where it started', () => {
    const cash = acct('a1').bal;
    setData(x => addTransfer(x, { id: 'p1', ts: 1, from: 'a1', to: 'us', amt: 400000, date: '2026-11-10' }));
    expect(acct('us').fx!.bal).toBe(200);
    rate(4100); setData(x => deleteTransfer(x, 'p1'));
    expect([acct('us').fx!.bal, acct('a1').bal]).toEqual([100, cash]);
    setData(x => addTransfer(x, { id: 'p2', ts: 1, from: 'us', to: 'a1', amt: acct('us').bal, date: '2026-11-10' }));
    expect([acct('us').fx!.bal, acct('us').bal]).toEqual([0, 0]);
  });
  it('adjusting leaves exactly what was typed, and a box takes the currency of its account', () => {
    rate(4123.45);
    setData(x => { const p = adjustBalance(x, ctxOf(x), 'us', Math.round(95.5 * 412345) / 100)!; return { ...p, accounts: p.accounts!.map(y => (y.id === 'us' ? inCur(x, y, 'USD', { bal: 95.5 }) : y)) }; });
    expect(acct('us').fx!.bal).toBeCloseTo(95.5, 4);
    setData(x => newBox(x, acct('us'), { name: 'Trip', rate: 0, amt: 41234.5, hue: 1 }));
    expect(getData().accounts.find(a => a.box === 'us')!.fx).toMatchObject({ cur: 'USD', bal: 10 });
    expect(acct('us').fx!.bal).toBeCloseTo(85.5, 4);
  });
  it('a dollar app with an account in pesos keeps the pesos to the peso', () => {
    const d = getData();
    replaceData({ ...d, settings: { ...d.settings, currency: 'USD' }, investments: { ...d.investments, usdRate: 4123 }, accounts: [inCur({ ...d, settings: { ...d.settings, currency: 'USD' }, investments: { ...d.investments, usdRate: 4123 } }, { id: 'co', name: 'co', kind: '', type: 'bank', bal: 0, hue: 1 }, 'COP', { bal: 1000000 })] });
    for (const i of [1, 2, 3]) setData(x => ({ expenses: [{ id: 'k' + i, ts: 1, p: '', a: 'co', amt: 12.13, own: { co: 50000 }, note: '', date: '2026-11-10', tags: [], cat: 'Food', sub: '' }, ...x.expenses], accounts: chargeAccount(x.accounts, 'co', 12.13) }));
    expect(acct('co').fx!.bal).toBe(850000);
    for (const i of [1, 2, 3]) drop('k' + i);
    expect(acct('co').fx!.bal).toBe(1000000);
  });
  it('data saved by an older version, which only moved the pesos, catches up when it loads', () => {
    const d = getData(), old = { ...d, accounts: d.accounts.map(a => (a.id === 'us' ? { ...a, bal: 360000 } : a)) };
    expect(syncFx(old).accounts.find(a => a.id === 'us')!.fx!.bal).toBe(90);
    expect(syncFx(syncFx(old))).toEqual(syncFx(old));
  });
  it('leaves everyone else alone', () => {
    const d = sampleData('2026-11-11');
    expect(syncFx(d)).toBe(d);
  });
});

describe('more ways money moves in an account with its own currency', () => {
  const patch = (p: Partial<Data> | null) => setData(() => p!);
  const pay = (id: string, from: string, to: string, amt: number) => setData(x => ({
    payments: [...x.payments, { id, ts: 1, from, to, amt, date: '2026-11-10' }],
    accounts: x.accounts.map(a => (a.id === from || a.id === to ? { ...a, bal: a.bal - amt } : a))
  }));
  it('paying a dollar card from pesos, and a peso card from dollars', () => {
    const cash = acct('a1').bal, card = getData().accounts.find(a => a.type === 'card' && !a.fx)!, owed = card.bal;
    pay('p1', 'a1', 'visa', 80000);
    expect([acct('visa').fx!.bal, acct('a1').bal]).toEqual([30, cash - 80000]);
    pay('p2', 'us', card.id, 100000);
    expect([acct('us').fx!.bal, acct(card.id).bal]).toEqual([75, owed - 100000]);
  });
  it('one save with a new rate and two movements at once', () => {
    // 100 US at 4000. Two purchases of 40.000 pesos (10 US each) and the rate goes to 5000 in the same save: 80 US.
    setData(x => ({
      investments: { ...x.investments, usdRate: 5000 },
      expenses: [1, 2].map(i => ({ id: 'm' + i, ts: i, p: '', a: 'us', amt: 40000, note: '', date: '2026-11-10', tags: [], cat: 'Food', sub: '' })).concat(x.expenses as never),
      accounts: chargeAccount(x.accounts, 'us', 80000)
    }));
    expect(acct('us')).toMatchObject({ bal: 400000, fx: { bal: 80 } });
  });
  it('a split purchase and a cashback purchase give back the same dollars', () => {
    setData(x => ({ expenses: [30000, 50000].map((amt, i) => ({ id: 's' + i, ts: i, p: '', a: 'us', amt, note: '', date: '2026-11-10', tags: [], cat: 'Food', sub: '', split: 'g' })).concat(x.expenses as never), accounts: chargeAccount(x.accounts, 'us', 80000) }));
    // US$20 with 1% cashback: 79.200 pesos = US$19,80.
    setData(x => ({ expenses: [{ id: 'cb', ts: 3, p: '', a: 'visa', amt: 79200, cb: 800, note: '', date: '2026-11-10', tags: [], cat: 'Food', sub: '', orig: { amt: 20, cur: 'USD' as const, rate: 4000, official: false }, own: { visa: 19.8 } }, ...x.expenses], accounts: chargeAccount(x.accounts, 'visa', 79200) }));
    expect([acct('us').fx!.bal, acct('visa').fx!.bal]).toEqual([80, 69.8]);
    rate(5000); drop('s0'); drop('s1'); drop('cb');
    expect([acct('us').fx!.bal, acct('visa').fx!.bal]).toEqual([100, 50]);
  });
  it('a dollar subscription that runs on its own takes the exact dollars, and undoing it returns them', () => {
    const b = { id: 'sub', name: 'Music', kind: 'Subscription' as const, amt: 10, currency: 'USD' as const, dueDay: 5, acct: 'us', auto: true, paidMonths: [], hue: 1 };
    setData(x => ({ bills: [...x.bills, b as never], fx: { trm: { '2026-11-05': 4100 }, tried: {} } }));
    patch(applyOccurrence(getData(), b as never, '2026-11', '2026-11-05'));
    expect(acct('us').fx!.bal).toBe(90);
    rate(4500); patch(undoOccurrence(getData(), getData().bills.find(x => x.id === 'sub')!, '2026-11'));
    expect(acct('us').fx!.bal).toBe(100);
  });
  it('changing the app currency keeps what the account really has, and deleting the account is clean', () => {
    setData(x => ({ settings: { ...x.settings, currency: 'EUR' } }));
    expect(acct('us').fx!.bal).toBe(100);
    expect(acct('us').bal).toBeCloseTo(100 * acct('us').fx!.rate, 2);
    setData(x => ({ accounts: x.accounts.filter(a => a.id !== 'us') }));
    expect(getData().accounts.find(a => a.id === 'us')).toBeUndefined();
    expect(acct('visa').fx!.bal).toBe(50);
  });

  it('interest of a later day is turned into dollars at that day\'s rate, not the first day\'s', () => {
    // Day 1: 4.000 pesos of interest at 4000 = US$1. Day 2: rate 5000, 5.000 pesos = US$1. Total US$102.
    const interest = (amt: number, add: number) => setData(x => ({
      incomes: [{ id: 'int:us:2026-11', ts: 1, a: 'us', amt, note: 'Interest', date: '2026-11-10', interest: true }, ...x.incomes.filter(t => t.id !== 'int:us:2026-11')],
      accounts: x.accounts.map(a => (a.id === 'us' ? { ...a, bal: a.bal + add } : a))
    }));
    interest(4000, 4000); rate(5000); interest(9000, 5000);
    expect(acct('us').fx!.bal).toBeCloseTo(102, 6);
  });
  it('after the account changes currency, deleting an old purchase gives back its value, not the old number of dollars', () => {
    // US$100 - US$20 = US$80 = 320.000 pesos. To euros (1 EUR = 4000/0.8 = 5000): EUR 64. Giving back 80.000 pesos = EUR 16 -> 80.
    setData(x => ({ investments: { ...x.investments, fxPerUsd: { EUR: 0.8 } } }));
    buy('buy1', 'us', 80000, 20);
    setData(x => ({ accounts: x.accounts.map(a => (a.id === 'us' ? inCur(x, a, 'EUR', { bal: 64 }) : a)) }));
    drop('buy1');
    expect(acct('us').fx!.bal).toBeCloseTo(80, 6);
  });
  it('lending from a dollar account and deleting the debt later gives the same dollars back', () => {
    // 80.000 pesos lent at 4000 = US$20. Rate 5000. Delete it: 100 dollars again.
    patch(saveDebt(getData(), { id: 'd1', ts: 1, dir: 'owed', name: 'Ana', amt: 80000, date: '2026-11-10', acct: 'us', pays: [] } as never));
    expect(acct('us').fx!.bal).toBe(80);
    rate(5000); patch(deleteDebt(getData(), 'd1'));
    expect(acct('us').fx!.bal).toBe(100);
  });
  it('a friend changing a shared debt moves no money', () => {
    patch(saveDebt(getData(), { id: 'd1', ts: 1, dir: 'owed', name: 'Ana', amt: 80000, date: '2026-11-10', acct: 'us', pays: [] } as never));
    rate(5000);
    setData(x => ({ debts: x.debts!.map(y => (y.id === 'd1' ? { ...y, amt: 90000 } : y)) }));
    expect(acct('us').fx!.bal).toBe(80);
  });
  it('a debt paid back at another rate, then deleted, leaves the dollars as they were', () => {
    const debt = { id: 'd1', ts: 1, dir: 'owed', name: 'Ana', amt: 80000, date: '2026-11-10', acct: 'us', pays: [] };
    patch(saveDebt(getData(), debt as never)); rate(5000);
    patch(saveDebt(getData(), { ...debt, pays: [{ id: 'q1', ts: 2, amt: 50000, date: '2026-11-10', acct: 'us' }] } as never));
    expect(acct('us').fx!.bal).toBe(90);
    rate(3900); patch(deleteDebt(getData(), 'd1'));
    expect(acct('us').fx).toMatchObject({ bal: 100 });
    expect(acct('us').fx!.own).toBeUndefined();
  });
  it('a dollar card keeps its statement in dollars when the rate moves', () => {
    setData(x => ({ accounts: x.accounts.map(a => (a.id === 'visa' ? { ...a, cutDay: 5, payDay: 20 } : a)) }));
    buy('after', 'visa', 80000, 20);
    for (const r of [4200, 3800]) { rate(r); expect(cardCycle(getData(), acct('visa'), '2026-11-11')).toMatchObject({ statement: 50 * r, later: 20 * r }); }
  });
});
