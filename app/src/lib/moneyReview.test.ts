import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { emptyData, sampleData } from './seed';
import { ctxAt, todayISO } from './dates';
import { addFund, fundsOf } from './funds';
import { netWorth } from './networth';
import { cashflow, catOverTime, netWorthAt, incomeCats } from './reports';
import { adjustBalance } from './adjust';
import { monthSummary } from './plan';
import { applyOccurrence, undoOccurrence } from './schedule';

const TODAY = '2026-11-14';
const world = (): Data => {
  const e = emptyData(sampleData(TODAY));
  return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '4000000',
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 5_000_000, hue: 85 }] };
};
const apply = (d: Data, p: Partial<Data> | null): Data => ({ ...d, ...(p ?? {}) });
const fundInfo = { name: 'Fiducuenta', manager: 'Fiduciaria Bancolombia', kind: 'vista' as const, risk: 'low' as const, currency: 'COP' as const, hue: 195, rate: 0, fee: 0, liquidity: 'vista' as const, start: '2026-11-01' };

describe('net worth over time agrees with net worth today', () => {
  it('putting money into an investment fund does not make it vanish from the net worth chart', () => {
    // 5,000,000 in the bank; 1,000,000 goes to a fund (0% return, so it is still worth 1,000,000).
    const d = apply(world(), addFund(world(), fundInfo, { amt: 1_000_000, date: '2026-11-05', acct: 'bank' }, null));
    expect(d.accounts[0].bal).toBe(4_000_000);
    expect(fundsOf(d)).toHaveLength(1);
    expect(netWorth(d).total).toBe(5_000_000);
    expect(netWorthAt(d, TODAY)).toBe(netWorth(d).total);
  });
  it('a home loan that counts in net worth is in the chart too, and a fund closed before a date is not', () => {
    const m = { id: 'h', ts: 1, name: 'Home', bank: 'B', hue: 1, mode: 'pesos' as const, system: 'fixed' as const, amount: 100_000_000, rate: 12, months: 120, start: '2026-06-01', homeValue: 150_000_000, extras: [], inNetWorth: true };
    const w = world(), d = { ...w, investments: { ...w.investments, mortgages: [m] } };
    expect(netWorthAt(d, todayISO())).toBe(netWorth(d).total);
    expect(netWorth(d).total).toBeGreaterThan(5_000_000 + 40_000_000);
    const f = apply(world(), addFund(world(), fundInfo, { amt: 1_000_000, date: '2026-11-05', acct: 'bank' }, null));
    const closed = { ...f, investments: { ...f.investments, funds: fundsOf(f).map(x => ({ ...x, closed: '2026-11-10' })) } };
    expect(netWorthAt(closed, '2026-11-08')).toBe(4_000_000 + 1_000_000); // still in the fund on the 8th
    expect(netWorthAt(closed, '2026-11-12')).toBe(4_000_000); // closed on the 10th (money not returned to an account in this fixture)
  });
});

describe('balance adjustments in the reports', () => {
  it('an adjustment that adds money is not income anywhere: not in Budget, not in Insights or Reports', () => {
    const d = world(), c = ctxAt(TODAY);
    const adj = apply(d, adjustBalance(d, c, 'bank', 5_100_000));
    expect(monthSummary(adj, c).extra).toBe(0);
    expect(cashflow(adj, ['2026-11'])[0].income).toBe(cashflow(d, ['2026-11'])[0].income);
    expect(incomeCats(adj, c, 'month').find(x => x.name === 'Other income')).toBeUndefined();
    expect(catOverTime(adj, ['2026-11'], 'income', null)[0]).toBe(catOverTime(d, ['2026-11'], 'income', null)[0]);
    // the account itself still holds the money
    expect(adj.accounts.find(a => a.id === 'bank')!.bal).toBe(5_100_000);
  });
  it("income you didn't log, from the check-up, is real income in the reports", () => {
    const d = world(), c = ctxAt(TODAY);
    const got = apply(d, adjustBalance(d, c, 'bank', 5_100_000, { income: true, note: "Income I didn't log" }));
    expect(cashflow(got, ['2026-11'])[0].income - cashflow(d, ['2026-11'])[0].income).toBe(100_000);
  });
});

describe('scheduled items that ask', () => {
  const bill = { id: 'net', name: 'Netflix', kind: 'Subscription' as const, amt: 44900, dueDay: 8, hue: 1, paidMonths: [] as string[], acct: 'bank', ask: true };
  it('yes then undo returns the account to where it was, and a typed amount above what a card owes is capped', () => {
    const d = { ...world(), bills: [bill] };
    const paid = apply(d, applyOccurrence(d, d.bills[0], '2026-11', '2026-11-08', 50_000));
    expect(paid.accounts[0].bal).toBe(4_950_000);
    const undone = apply(paid, undoOccurrence(paid, paid.bills[0], '2026-11'));
    expect(undone.accounts[0].bal).toBe(5_000_000);
    expect(undone.expenses).toHaveLength(0);
  });
});
