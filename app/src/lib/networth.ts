// Net worth in one place: accounts, cards, investments (stocks + CDTs) and custom groups.
import { fundsOf, fundsTotal } from './funds';
import type { AssetGroup, Data } from './types';
import { holdings } from './invest';
import { cdtTotal, cdtsOf } from './cdt';
import { debtTotals } from './debts';
import { earnsInterest } from './interest';
import { mortgageTotals } from './mortgage';

export const groupValue = (g: AssetGroup) => g.items.reduce((a, x) => a + (x.debt ? -x.value : x.value), 0);
export const groupAssets = (g: AssetGroup) => g.items.filter(x => !x.debt).reduce((a, x) => a + x.value, 0);
export const groupDebts = (g: AssetGroup) => g.items.filter(x => x.debt).reduce((a, x) => a + x.value, 0);

/** Your accounts that earn interest (% E.A.). Investments shows them with the portfolio, but they are accounts: net worth
 *  counts them once, as accounts, never again as investments. */
export const earningAccounts = (d: Data) => d.accounts.filter(a => !a.notMine && earnsInterest(a));

export function investmentsValue(d: Data) {
  const hs = holdings(d);
  const stocks = hs.reduce((a, h) => a + h.valueLocal, 0), stocksIn = hs.reduce((a, h) => a + h.investedLocal, 0);
  const cdts = cdtTotal(d), openCdts = cdtsOf(d).filter(c => !c.closed).length;
  const funds = fundsTotal(d), fundCount = fundsOf(d).filter(f => !f.closed).length;
  const ea = earningAccounts(d), earning = ea.reduce((a, x) => a + x.bal, 0), earningGain = ea.reduce((a, x) => a + (x.earned || 0), 0);
  // `earning` is shown beside the investments but left out of `total`: it's already in net worth's accounts.
  return { stocks, stocksGain: stocks - stocksIn, stocksCount: hs.length, cdts, cdtCount: openCdts, funds, fundCount, earning, earningGain, earningCount: ea.length, total: stocks + cdts + funds };
}

export interface NetWorth {
  accounts: number; cards: number; investments: number; includeInvestments: boolean;
  groups: { g: AssetGroup; value: number; counted: boolean }[];
  /** Open debts: people owe you (counted only with the switch on), and you owe (always counted). */
  owedToMe: number; includeOwed: boolean; iOwe: number;
  /** Homes with a loan (counted ones): what they're worth, and what's still owed on them. */
  homes: number; homeLoans: number;
  /** Everything that counts for and against net worth. "You have" on the screens is only `accounts`; `others` is the rest of
   *  `assets`: investments, groups, homes and what people owe you. */
  others: number; assets: number; debts: number; total: number;
}
export function netWorth(d: Data): NetWorth {
  const mine = d.accounts.filter(a => !a.notMine);
  const accounts = mine.filter(a => a.type !== 'card').reduce((x, a) => x + a.bal, 0);
  const cards = mine.filter(a => a.type === 'card').reduce((x, a) => x + a.bal, 0);
  const inv = investmentsValue(d).total, includeInvestments = !d.settings.excludeInvestments;
  const groups = (d.groups ?? []).map(g => ({ g, value: groupValue(g), counted: g.inNetWorth }));
  const counted = groups.filter(x => x.counted);
  const { owedToMe, iOwe } = debtTotals(d), includeOwed = !!d.settings.owedInNetWorth;
  const { homes, owed: homeLoans } = mortgageTotals(d);
  const assets = accounts + (includeInvestments ? inv : 0) + counted.reduce((a, x) => a + groupAssets(x.g), 0) + (includeOwed ? owedToMe : 0) + homes;
  const debts = cards + counted.reduce((a, x) => a + groupDebts(x.g), 0) + iOwe + homeLoans;
  return { accounts, cards, investments: inv, includeInvestments, groups, owedToMe, includeOwed, iOwe, homes, homeLoans, others: assets - accounts, assets, debts, total: assets - debts };
}
