import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { emptyData, sampleData } from './seed';
import { earningAccounts, investmentsValue, netWorth } from './networth';

function data(): Data {
  const e = emptyData(sampleData());
  return {
    ...e,
    accounts: [
      { id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1000000, hue: 85 },
      { id: 'nu', name: 'Nu', kind: 'Savings', type: 'savings', bal: 3000000, hue: 290, rate: 9.25, earned: 120000 },
      { id: 'card', name: 'Visa', kind: 'Credit', type: 'card', bal: 200000, hue: 250, rate: 30 },
      { id: 'mom', name: "Mom's", kind: 'Savings', type: 'savings', bal: 5000000, hue: 20, rate: 10, notMine: true }
    ]
  };
}

describe('accounts that earn interest, shown with the investments', () => {
  it('are your own non-card accounts with a rate', () => {
    expect(earningAccounts(data()).map(a => a.id)).toEqual(['nu']);
  });
  it('show beside the investments but are not added to their total', () => {
    const v = investmentsValue(data());
    expect(v.earning).toBe(3000000);
    expect(v.earningGain).toBe(120000);
    expect(v.total).toBe(0);
  });
  it('count once in net worth, as accounts', () => {
    const nw = netWorth(data());
    expect(nw.accounts).toBe(4000000);
    expect(nw.investments).toBe(0);
    expect(nw.total).toBe(4000000 - 200000);
  });
  it('"You have" is only the accounts: no cards, investments, groups or money lent', () => {
    const d = { ...data(), groups: [{ id: 'g', name: 'Car', emoji: '', hue: 1, inNetWorth: true, items: [{ id: 'c', name: 'Car', value: 900, updated: '' }] }] }, nw = netWorth(d);
    expect(nw.accounts).toBe(4000000); expect(nw.others).toBe(900); expect(nw.total).toBe(nw.accounts + nw.others - nw.debts);
    const more = netWorth({ ...d, accounts: d.accounts.map(a => (a.type === 'card' ? { ...a, bal: 9e6, limit: 2e7 } : a)) }); expect(more.accounts).toBe(4000000);
  });
  it('excludeInvestments does not drop them from net worth (they are accounts)', () => {
    const d = data();
    expect(netWorth({ ...d, settings: { ...d.settings, excludeInvestments: true } }).total).toBe(4000000 - 200000);
  });
});
