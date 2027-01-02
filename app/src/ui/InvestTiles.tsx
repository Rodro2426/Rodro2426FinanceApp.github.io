// The kinds of investment as blocks: what each is worth and how it's doing, or "Add" when there's none yet.
// The Investments page opens one on tap; the first-time setup uses the same blocks to add the first ones.
import { useApp, openSheet } from '../lib/store';
import type { Data } from '../lib/types';
import { fmt, isCOP, plainNum } from '../lib/derive';
import { investmentsValue } from '../lib/networth';
import { cdtView, cdtsOf } from '../lib/cdt';
import { fundView, fundsOf, localValue } from '../lib/funds';
import { mortgageView, mortgagesOf } from '../lib/mortgage';
import { Fit } from './Fit';
import { glyph } from './PocketIcons';
import { Plus } from './icons';

export type InvestKind = 'stocks' | 'cdts' | 'funds' | 'earn' | 'homes';
export const CDT_COLOR = '#6250d6', FUND_COLOR = '#178a7a', ACCT_COLOR = '#eda100';
export const pctTxt = (p: number, decimals = 1) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${plainNum(Math.abs(p * 100), decimals)}%`;

export interface InvestBlock { k: InvestKind; name: string; icon: string; color: string; n: number; value: number; gain: number; /** None now, but sold or closed ones to look back at. */ past?: boolean; /** Part of the home that is already theirs, 0 to 1. */ owned?: number }
/** One per kind. Accounts that earn interest only show when there are some: they're made in Accounts. */
export function investBlocks(d: Data): InvestBlock[] {
  const v = investmentsValue(d), colors = d.investments.colors ?? {};
  const cdts = cdtsOf(d).map(c => cdtView(c)).filter(x => x.status !== 'closed'), funds = fundsOf(d).map(f => fundView(f)).filter(x => !x.f.closed);
  const homes = mortgagesOf(d).map(m => mortgageView(m)), worth = homes.reduce((a, h) => a + (h.m.homeValue || 0), 0), equity = homes.reduce((a, h) => a + h.equity, 0);
  return [
    { k: 'stocks', name: 'Stocks', icon: 'pk:chart', color: '#2a78d6', n: v.stocksCount, value: v.stocks, gain: v.stocksGain, past: d.investments.trades.length > 0 },
    { k: 'cdts', name: isCOP() ? 'CDTs' : 'Term deposits', icon: 'pk:bank', color: colors._cdt ?? CDT_COLOR, n: cdts.length, value: v.cdts, gain: cdts.reduce((a, x) => a + x.earned, 0), past: cdtsOf(d).length > 0 },
    { k: 'funds', name: 'Investment funds', icon: 'pk:bars', color: colors._fund ?? FUND_COLOR, n: funds.length, value: v.funds, gain: funds.reduce((a, x) => a + localValue(d, x.f, x.gain), 0), past: fundsOf(d).length > 0 },
    ...(v.earningCount ? [{ k: 'earn' as const, name: 'Accounts that earn', icon: 'pk:sprout', color: colors._acct ?? ACCT_COLOR, n: v.earningCount, value: v.earning, gain: v.earningGain }] : []),
    { k: 'homes', name: 'Home loans', icon: 'pk:home', color: '#2f9bb3', n: homes.length, value: worth ? equity : homes.reduce((a, h) => a + h.balance, 0), gain: 0, owned: worth ? equity / worth : undefined }
  ];
}

const ADD = { stocks: { name: 'trade', side: 'buy' }, cdts: { name: 'cdt', id: null }, funds: { name: 'fund', id: null }, homes: { name: 'mortgage', id: null } } as const;
export const addInvestment = (k: InvestKind) => { if (k !== 'earn') openSheet(ADD[k]); };

export function InvestTiles({ onOpen, only }: { /** Tapping one that has something, or had; an empty one always adds. */ onOpen: (k: InvestKind) => void; only?: InvestKind[] }) {
  const { data: d } = useApp();
  return (
    <div className="inv-tiles">
      {investBlocks(d).filter(b => !only || only.includes(b.k)).map(b => (
        <button key={b.k} className="pr97" data-empty={!b.n || undefined} onClick={() => (b.n || b.past ? onOpen(b.k) : addInvestment(b.k))} style={{ background: 'var(--surface)' }}>
          <span className="top"><span className="ic" aria-hidden="true" style={{ background: b.color }}>{glyph(b.icon)}</span>{b.n > 0 && <small>{b.n}</small>}</span>
          <span className="nm">{b.name}</span>
          {b.n ? <>
            <b><Fit t={fmt(b.value)} /></b>
            {b.k === 'homes' ? <small>{b.owned == null ? 'you owe' : `${Math.round(b.owned * 100)}% yours`}</small>
              : <small style={{ fontWeight: 700, color: b.gain < 0 ? 'var(--color-accent-700)' : 'var(--money-in)' }}>{`${b.gain < 0 ? '−' : '+'}${fmt(Math.abs(b.gain))}`}</small>}
          </> : b.past ? <small>See past ones</small> : <span className="add"><Plus size={14} sw={2.8} />Add</span>}
        </button>
      ))}
    </div>
  );
}
