import { pastPayouts, payouts, runCdts } from '../lib/cdt';
import type { Cdt } from '../lib/types';
import { describe, expect, it } from 'vitest';
import { sampleData } from '../lib/seed';
import { investmentsValue, netWorth } from '../lib/networth';
import { investBlocks } from './InvestTiles';

describe('investBlocks', () => {
  it('adds up to what Investments says, counts only open ones and hides accounts that earn when there are none', () => {
    const d = sampleData();
    d.accounts = d.accounts.map(a => ({ ...a, rate: undefined }));
    d.investments = { ...d.investments, cdts: [
      { id: 'a', ts: 1, bank: 'B', amount: 1000000, rate: 10, days: 360, start: '2020-01-01', payout: 'end', withholding: false, hue: 1, closed: { date: '2021-01-01', how: 'cashout', amt: 1100000 } },
      { id: 'b', ts: 2, bank: 'B', amount: 2000000, rate: 10, days: 3600, start: '2026-01-01', payout: 'end', withholding: false, hue: 1 }] };
    const bs = investBlocks(d), cdts = bs.find(b => b.k === 'cdts')!;
    expect(bs.map(b => b.k)).toEqual(['stocks', 'cdts', 'funds', 'homes']);
    expect(cdts.n).toBe(1);
    expect(cdts.gain).toBeCloseTo(cdts.value - 2000000, 2);
    expect(bs.filter(b => b.k !== 'homes').reduce((a, b) => a + b.value, 0)).toBeCloseTo(investmentsValue(d).total, 2);
  });

  it('converts dollars, leaves out closed and "not mine", keeps accounts that earn and the home apart', () => {
    const d = sampleData();
    const mine = { ...d.accounts[0], type: 'savings' as const, fx: undefined, notMine: false, rate: 10, bal: 5000000, earned: 50000 };
    d.accounts = [mine, { ...mine, id: 'theirs', notMine: true, bal: 9000000 }];
    d.settings = { ...d.settings, currency: 'COP', homeLoans: false } as typeof d.settings; // the switch old data still carries
    const fund = { ts: 1, name: 'F', manager: 'M', kind: 'vista' as const, risk: 'low' as const, currency: 'USD' as const, liquidity: 'vista' as const, start: '2026-01-01', hue: 1 };
    d.investments = { ...d.investments, usdRate: 4000, cdts: [],
      trades: [{ id: 't', ts: 1, ticker: 'AAPL', name: 'Apple', currency: 'USD', side: 'buy', qty: 2, price: 100, fee: 0, date: '2026-01-05' }],
      quotes: { AAPL: { price: 150, change: 0, changePct: 0, at: 0, manual: true } },
      funds: [
        { ...fund, id: 'open', moves: [{ id: 'm1', date: '2026-01-01', kind: 'in', amt: 1000 }, { id: 'm2', date: '2026-02-28', kind: 'value', amt: 1100 }] },
        { ...fund, id: 'closed', closed: '2026-03-01', moves: [{ id: 'm3', date: '2026-01-01', kind: 'in', amt: 500 }] }],
      mortgages: [{ id: 'h', ts: 1, name: 'Home', bank: 'B', hue: 1, mode: 'pesos', system: 'fixed', amount: 120000000, rate: 12, months: 120, start: '2099-01-01', homeValue: 200000000, inNetWorth: true } as NonNullable<typeof d.investments.mortgages>[number]] };
    const by = Object.fromEntries(investBlocks(d).map(b => [b.k, b]));
    // Stock: 2 x US$150 x 4,000 = 1,200,000 (cost 800,000). Fund: US$1,100 x 4,000 = 4,400,000 (put in 4,000,000).
    expect([by.stocks.value, by.stocks.gain, by.funds.n, by.funds.value, by.funds.gain]).toEqual([1200000, 400000, 1, 4400000, 400000]);
    expect([by.earn.n, by.earn.value, by.earn.gain]).toEqual([1, 5000000, 50000]);
    expect(investmentsValue(d).total).toBe(5600000);
    // Home: 200M - 120M still owed = 80M yours (40%).
    expect([by.homes.value, by.homes.owned]).toEqual([80000000, 0.4]);
    expect(netWorth(d).homeLoans).toBe(120000000);
  });
});

describe('a CDT they already had, added in the setup', () => {
  it('pays only the interest still to come into the account', () => {
    const d = sampleData(), a = d.accounts[0];
    const c: Cdt = { id: 'x', ts: 1, bank: 'B', amount: 10000000, rate: 10, days: 360, start: '2026-06-15', payout: 'monthly', withholding: true, hue: 1, acct: a.id };
    const d1 = { ...d, investments: { ...d.investments, cdts: [{ ...c, paid: pastPayouts(c, '2026-09-20') }] } };
    expect(pastPayouts(c, '2026-09-20')).toBe(3);
    expect(runCdts(d1, '2026-09-20')?.accounts?.find(x => x.id === a.id)?.bal ?? a.bal).toBe(a.bal);
    expect(runCdts(d1, '2026-10-20')!.accounts!.find(x => x.id === a.id)!.bal).toBeCloseTo(a.bal + payouts(c)[3].net, 2);
  });
});
it('a block with only closed ones still opens them', () => {
  const d = sampleData(); d.investments = { ...d.investments, trades: [], cdts: [{ id: 'a', ts: 1, bank: 'B', amount: 1, rate: 10, days: 360, start: '2020-01-01', payout: 'end', withholding: false, hue: 1, closed: { date: '2021-01-01', how: 'cashout', amt: 1 } }] };
  const b = (k: string) => investBlocks(d).find(x => x.k === k)!;
  expect([b('cdts').n, b('cdts').past, b('stocks').past]).toEqual([0, true, false]);
});
