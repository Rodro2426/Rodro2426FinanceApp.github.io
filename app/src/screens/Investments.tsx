import { useEffect, useState } from 'react';
import { EyeToggle } from '../ui/EyeToggle';
import { useApp, setUI, openSheet, setData, flash } from '../lib/store';
import { LINE, TEXT, ink, tint, lively } from '../lib/constants';
import { curCode, curSymbol, fmt, isCOP, num, fmtIn, plainNum, rateUnit, yearRate } from '../lib/derive';
import { fmtUsd } from '../lib/trm';
import { dailyRate, earnsInterest, monthlyRate, perDay as acctPerDay } from '../lib/interest';
import { earningAccounts } from '../lib/networth';
import { OTHER, PICKABLE, colorOf, finnhubKey, holdings, perUsd, refreshQuotes, refreshUsdRate, type Holding } from '../lib/invest';
import { MoneyInput } from '../ui/MoneyInput';
import { AmountField, padText } from '../ui/AmountPad';
import { cdtView, cdtsOf, type CdtView } from '../lib/cdt';
import { CdtBadge } from '../sheets/CdtSheets';
import { HomeBadge, mortgageLine } from '../sheets/MortgageSheets';
import { mortgagesOf } from '../lib/mortgage';
import { KIND_LABEL, RISK_LABEL, fundView, fundsOf, localValue, type FundView } from '../lib/funds';
import { fmtDay, todayISO } from '../lib/dates';
import { AcctBadge, ListCard, SectionHead } from '../ui/bits';
import { Fit } from '../ui/Fit';
import { SwipeRow } from '../ui/SwipeRow';
import * as I from '../ui/icons';
import { BandNumber, BandStats, OnBand, PageBand } from '../ui/PageBand';
import { ACCT_COLOR, CDT_COLOR, FUND_COLOR, InvestTiles, addInvestment, investBlocks, pctTxt, type InvestKind } from '../ui/InvestTiles';
import type { Account, Mortgage, Trade } from '../lib/types';
import { BandSeg } from '../ui/BandTop';
import { GrowthCurve, Wheel, type Slice } from '../ui/InvestCharts';

const UP = 'var(--money-in)', DOWN = 'var(--color-accent-700)';
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)).replace('−', '');
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export default function Investments() {
  const [view, setView] = useState<'portfolio' | 'sim'>('portfolio');
  return (
    <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 25, background: 'var(--page)' }}>
      <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 30px)', boxSizing: 'border-box' }}>
      <PageBand title="Investments" back={() => setUI({ page: null })} backLabel="Back to accounts" right={<EyeToggle size={44} tone="#fff" />}>
        <BandSeg label="Investments" options={[['portfolio', 'Portfolio'], ['sim', 'Returns simulator']]} value={view} onChange={setView} />
      </PageBand>
      <div style={{ marginTop: 14 }}>{view === 'portfolio' ? <Portfolio /> : <Simulator />}</div>
      </div>
    </div>
  );
}

/* ---------------- Portfolio ---------------- */
async function refreshPrices() {
  await refreshUsdRate();
  const r = await refreshQuotes();
  return r.error === 'nokey' ? 'Add your free Finnhub key to get live prices'
    : r.error === 'key' ? 'Finnhub rejected the key. Check it in Prices.'
    : r.error === 'limit' ? 'Too many price requests. Try again in a minute.'
    : r.failed.length ? `No live price for ${r.failed.join(', ')}. Type it in instead.`
    : r.ok ? 'Prices updated' : '';
}

/** Everything in the portfolio with its totals, in your currency. */
function usePortfolio() {
  const { data: d } = useApp();
  const inv = d.investments, all = holdings(d);
  const cdts = cdtsOf(d).map(c => cdtView(c)).sort((a, b) => (a.status === 'closed' ? 1 : 0) - (b.status === 'closed' ? 1 : 0) || (a.end < b.end ? -1 : 1));
  const open = cdts.filter(v => v.status !== 'closed');
  const cdtValue = open.reduce((a, v) => a + v.value, 0), cdtIn = open.reduce((a, v) => a + v.c.amount, 0), cdtEarned = open.reduce((a, v) => a + v.earned, 0);
  // Dollar funds converted at the dollar rate.
  const funds = fundsOf(d).map(f => fundView(f)).sort((a, b) => (a.f.closed ? 1 : 0) - (b.f.closed ? 1 : 0) || b.value - a.value);
  const openFunds = funds.filter(v => !v.f.closed);
  const L = (v: FundView, n: number) => localValue(d, v.f, n);
  const fundValue = openFunds.reduce((a, v) => a + L(v, v.value), 0), fundIn = openFunds.reduce((a, v) => a + L(v, v.invested), 0);
  const stockTotal = all.reduce((a, h) => a + h.valueLocal, 0), stockIn = all.reduce((a, h) => a + h.investedLocal, 0);
  // Accounts that earn interest are part of the portfolio here; net worth still counts them once, as accounts.
  const accts = earningAccounts(d).sort((a, b) => b.bal - a.bal), acctValue = accts.reduce((a, x) => a + x.bal, 0), acctEarned = accts.reduce((a, x) => a + (x.earned || 0), 0);
  // What you put in: the balance less the interest it earned (never below 0, if you took money out after it earned).
  const acctIn = accts.reduce((a, x) => a + Math.max(0, x.bal - (x.earned || 0)), 0);
  const total = stockTotal + cdtValue + fundValue + acctValue, invested = stockIn + cdtIn + fundIn + acctIn;
  const gain = stockTotal - stockIn + cdtEarned + (fundValue - fundIn) + acctEarned;
  const today = { stocks: all.reduce((a, h) => a + h.dayChangeLocal, 0), cdts: open.reduce((a, v) => a + v.perDay, 0), funds: openFunds.reduce((a, v) => a + L(v, v.perDay), 0), earn: accts.reduce((a, x) => a + acctPerDay(x), 0), homes: 0 };
  const parts = { stocks: { value: stockTotal, in: stockIn, gain: stockTotal - stockIn }, cdts: { value: cdtValue, in: cdtIn, gain: cdtEarned }, funds: { value: fundValue, in: fundIn, gain: fundValue - fundIn }, earn: { value: acctValue, in: acctIn, gain: acctEarned }, homes: { value: 0, in: 0, gain: 0 } };
  // Each slice's colour can be picked (ChartColor): a stock in its own screen, CDTs, funds and accounts on their own page.
  const groupColor = (k: string) => inv.colors?.[k] ?? (k === '_cdt' ? CDT_COLOR : k === '_fund' ? FUND_COLOR : ACCT_COLOR);
  return { d, inv, all, cdts, open, funds, openFunds, L, accts, total, invested, gain, today, parts, groupColor, hid: new Set(inv.hidden ?? []) };
}

const openKind = (k: InvestKind) => setUI({ page: `investments:${k}` });

function Portfolio() {
  const { all, open, openFunds, L, accts, total, invested, gain, today, groupColor, hid } = usePortfolio();
  useEffect(() => { refreshPrices(); }, []);

  const cdtShown = open.filter(v => !hid.has('cdt:' + v.c.id)).reduce((a, v) => a + v.value, 0), fundShown = openFunds.filter(v => !hid.has('fund:' + v.f.id)).reduce((a, v) => a + L(v, v.value), 0);
  const acctShown = accts.filter(a => !hid.has('acct:' + a.id)).reduce((a, x) => a + x.bal, 0);
  const shownTotal = all.filter(h => !hid.has(h.ticker)).reduce((a, h) => a + h.valueLocal, 0) + cdtShown + fundShown + acctShown;
  const hiddenCount = all.filter(h => hid.has(h.ticker)).length + open.filter(v => hid.has('cdt:' + v.c.id)).length + openFunds.filter(v => hid.has('fund:' + v.f.id)).length + accts.filter(a => hid.has('acct:' + a.id)).length;
  // One slice per stock and one per group; the stocks past the seventh colour go together. The biggest first.
  // A group's gain is that of the ones in the wheel, like its amount.
  const pct = (xs: [put: number, gain: number][]) => { const put = xs.reduce((a, x) => a + x[0], 0); return put > 0 ? xs.reduce((a, x) => a + x[1], 0) / put : 0; };
  const stocks = all.filter(h => !hid.has(h.ticker)), rest = stocks.filter(h => colorOf(all, h.ticker) === OTHER);
  const slices: Slice[] = [
    ...stocks.filter(h => !rest.includes(h)).map(h => ({ key: h.ticker, name: h.ticker, v: h.valueLocal, color: colorOf(all, h.ticker), gain: h.gainPct, open: () => openSheet({ name: 'holding', ticker: h.ticker }) })),
    ...(rest.length ? [{ key: '_other', name: 'Others', v: rest.reduce((a, h) => a + h.valueLocal, 0), color: OTHER, open: () => openKind('stocks') }] : []),
    { key: '_cdt', name: isCOP() ? 'CDTs' : 'Deposits', v: cdtShown, color: groupColor('_cdt'), gain: pct(open.filter(v => !hid.has('cdt:' + v.c.id)).map(v => [v.c.amount, v.earned])), open: () => openKind('cdts') },
    { key: '_fund', name: 'Funds', v: fundShown, color: groupColor('_fund'), gain: pct(openFunds.filter(v => !hid.has('fund:' + v.f.id)).map(v => [L(v, v.invested), L(v, v.value - v.invested)])), open: () => openKind('funds') },
    { key: '_acct', name: 'Accounts', v: acctShown, color: groupColor('_acct'), gain: pct(accts.filter(a => !hid.has('acct:' + a.id)).map(a => [Math.max(0, a.bal - (a.earned || 0)), a.earned || 0])), open: () => openKind('earn') }
  ].filter(s => s.v > 0).sort((a, b) => b.v - a.v);
  const count = all.length + open.length + openFunds.length + accts.length, day = today.stocks + today.cdts + today.funds + today.earn;

  return <>
    <OnBand>
      <BandNumber label="Portfolio value" value={fmt(total)} sub={count ? `${signed(gain)} · ${pctTxt(invested > 0 ? gain / invested : 0, 2)}` : 'Tap a block to add your first one'} />
      {slices.length > 0 && <div className="wheel-room" />}
    </OnBand>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {slices.length > 0 && <Wheel slices={slices} />}
      {hiddenCount > 0 && <span style={{ textAlign: 'center', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${hiddenCount} hidden · ${fmt(total - shownTotal)}`}</span>}
      {count > 0 && <div className="two-nums" style={{ background: 'var(--surface)', borderRadius: 22 }}>
        <span><small>Invested</small><b><Fit t={fmt(invested)} /></b></span><span><small>Today</small><b style={{ color: day > 0 ? UP : day < 0 ? DOWN : undefined }}><Fit t={signed(day)} /></b></span>
      </div>}
      <InvestTiles onOpen={openKind} />
    </div>
  </>;
}

/** The dollar rate, how old the prices are, and the button that updates them. */
function PriceRow() {
  const { data: d } = useApp(), inv = d.investments;
  const [busy, setBusy] = useState(false);
  const refresh = async () => { setBusy(true); const say = await refreshPrices(); setBusy(false); if (say) flash(say); };
  const lastAt = Math.max(0, ...holdings(d).map(h => (h.quote && !h.quote.manual ? h.quote.at : 0)));
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', fontSize: 12, color: 'var(--color-neutral-700)', gap: 8 }}>
      <span>{isCOP() ? `1 USD = ${fmt(inv.usdRate)}${inv.usdManual ? ' (typed in)' : ''}` : curCode() !== 'USD' ? `1 USD = ${fmt(perUsd(inv, d.settings.currency))}` : ''}{lastAt ? ` · prices ${ago(lastAt)}` : ''}</span>
      <button onClick={() => openSheet({ name: 'priceSettings' })} aria-label="Price settings" className="hit d-ink" style={{ marginLeft: 'auto', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Prices</button>
      <button onClick={refresh} disabled={busy} aria-label="Refresh prices" className="hit d-ink" style={{ border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, opacity: busy ? 0.5 : 1 }}><I.Refresh size={13} />{busy ? 'Updating…' : 'Refresh'}</button>
    </div>
  );
}

/* ---------------- One kind of investment ---------------- */
const ADD_LABEL = () => ({ stocks: 'Add buy or sell', cdts: isCOP() ? 'Add CDT' : 'Add term deposit', funds: 'Add investment fund', homes: 'Add home loan', earn: '' });
const EMPTY = () => ({
  stocks: isCOP() ? 'No stocks yet. Add your first buy, for example AAPL or VOO, or a Colombian stock from Trii.' : 'No stocks yet. Add your first buy, for example AAPL or VOO.',
  cdts: isCOP() ? "No CDTs yet. Add one you already have, or compare popular CDTs from Colombian banks and see what you'd earn." : 'Money you leave at a bank for a set time, at a rate you know from the start. Add yours to see what it earns.',
  funds: isCOP() ? 'No funds yet. Add a collective investment fund (like a Fiducuenta), a voluntary pension or your cesantías to see them with the rest of your money.' : 'No funds yet. Add an investment fund or your pension to see it with the rest of your money.',
  homes: isCOP() ? 'Paying a home? Add your mortgage or housing leasing, in pesos or UVR, to see what part of the home is already yours, where each payment goes and what an extra payment would save.' : 'Paying a home? Add your mortgage to see what part of the home is already yours, where each payment goes and what an extra payment would save.',
  earn: 'No account earns interest yet.'
});

export function InvestKindPage({ kind }: { kind: InvestKind }) {
  const { d, inv, all, cdts, open, funds, openFunds, L, accts, total, parts, today, groupColor, hid } = usePortfolio();
  const toggleHide = (k: string) => setData(x => { const h = x.investments.hidden ?? []; return { investments: { ...x.investments, hidden: h.includes(k) ? h.filter(y => y !== k) : [...h, k] } }; });
  // Swipe a row left and tap the eye to hide that investment from the chart (`investments.hidden`); the lists and the
  // totals still count it.
  const swipe = (k: string, row: React.ReactNode) => <SwipeRow key={k} hide={{ hidden: hid.has(k), toggle: () => toggleHide(k) }}><div style={{ opacity: hid.has(k) ? 0.45 : 1, transition: 'opacity .2s' }}>{row}</div></SwipeRow>;
  const name = investBlocks(d).find(b => b.k === kind)?.name ?? 'Accounts that earn';
  const sorted = [...all].sort((a, b) => b.valueLocal - a.valueLocal);
  const homes = mortgagesOf(d).map(m => ({ m, ...mortgageLine(m) })), equity = homes.reduce((a, x) => a + x.v.equity, 0), owed = homes.reduce((a, x) => a + x.v.balance, 0);
  const trades = [...inv.trades].sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : b.ts - a.ts)).slice(0, 8);
  const p = parts[kind], rows = kind === 'stocks' ? sorted.map((h, i) => swipe(h.ticker, <HoldingRow h={h} color={colorOf(all, h.ticker)} last={i === sorted.length - 1} total={total} />))
    : kind === 'cdts' ? cdts.map((v, i) => swipe('cdt:' + v.c.id, <CdtRow v={v} last={i === cdts.length - 1} />))
    : kind === 'funds' ? funds.map((v, i) => swipe('fund:' + v.f.id, <FundRow v={v} local={n => L(v, n)} last={i === funds.length - 1} />))
    : kind === 'homes' ? homes.map((x, i) => <HomeRow key={x.m.id} {...x} last={i === homes.length - 1} />)
    : accts.map((a, i) => swipe('acct:' + a.id, <AcctRow a={a} last={i === accts.length - 1} />));
  const color = kind === 'cdts' && open.length ? '_cdt' : kind === 'funds' && openFunds.length ? '_fund' : kind === 'earn' && accts.length ? '_acct' : null;
  return (
    <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 26, background: 'var(--page)' }}>
      <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 30px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <PageBand title={name} back={() => setUI({ page: 'investments' })} backLabel="Back to investments" right={<EyeToggle size={44} tone="#fff" />}>
          {kind === 'homes' ? <BandNumber label={equity ? 'Yours already' : 'You owe'} value={fmt(equity || owed)} sub={equity ? `You owe ${fmt(owed)}` : undefined} />
            : <BandNumber label="Value today" value={fmt(p.value)} sub={`${signed(p.gain)} · ${pctTxt(p.in > 0 ? p.gain / p.in : 0, 2)}`} />}
          {kind !== 'homes' && rows.length > 0 && <BandStats items={[['Invested', fmt(p.in)], ['Today', signed(today[kind])]]} />}
        </PageBand>
        <ListCard>{rows.length ? rows : <div style={{ padding: '16px 0', fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{EMPTY()[kind]}</div>}</ListCard>
        {kind !== 'earn' && <button onClick={() => addInvestment(kind)} className="hv-acc600 inv-add" style={{ height: 54, flex: 'none', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Plus size={18} sw={2.5} />{ADD_LABEL()[kind]}
        </button>}
        {(kind === 'stocks' || kind === 'funds' && curCode() !== 'USD' && openFunds.some(v => v.f.currency === 'USD')) && <PriceRow />}
        {kind === 'stocks' && !finnhubKey(d) && (
          <button onClick={() => openSheet({ name: 'priceSettings' })} className="glow" style={{ ...lively(250), color: TEXT, border: 0, font: 'inherit', textAlign: 'left', borderRadius: 24, padding: 16, display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }}>
            <span style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--surface)', color: ink(250), display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.TrendUp size={18} /></span>
            <span style={{ flex: 1, fontSize: 15, lineHeight: 1.35, fontWeight: 600 }}>Connect live prices with a free Finnhub key. Until then, you can type prices in yourself.</span>
            <I.Chevron size={16} color={ink(250)} />
          </button>
        )}
        {kind === 'earn' && <span style={{ margin: '0 4px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>They're also in Accounts. Your net worth counts them once.</span>}
        {color && <ChartColor k={color} color={groupColor(color)} note={color === '_acct' ? 'Only in the Investments chart. Each account keeps its own color in Accounts.' : undefined} />}
        {kind === 'stocks' && trades.length > 0 && <>
          <SectionHead title="Activity" />
          <ListCard>{trades.map((t, i) => <TradeRow key={t.id} t={t} last={i === trades.length - 1} />)}</ListCard>
        </>}
      </div>
    </div>
  );
}

function AcctRow({ a, last }: { a: Account; last: boolean }) {
  const { data: d } = useApp();
  return (
    <div onClick={() => openSheet({ name: 'acct', id: a.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer' }}>
      <AcctBadge photo={a.photo} initial={a.name.trim().charAt(0).toUpperCase()} size={40} radius={12} bg={tint(a.hue)} color={ink(a.hue)} fs={16} bank={a.name} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${yearRate(a.rate)} · ${fmt(acctPerDay(a))} a day`}</span>
        {a.box && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>{`Box in ${d.accounts.find(x => x.id === a.box)?.name ?? 'an account'}`}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(a.bal)}</span>
        {(a.earned ?? 0) > 0.5 && <span style={{ fontSize: 12, fontWeight: 700, color: UP, whiteSpace: 'nowrap' }}>{`+${fmt(a.earned!)}`}</span>}
      </div>
    </div>
  );
}

function TradeRow({ t, last }: { t: Trade; last: boolean }) {
  return (
    <div onClick={() => openSheet({ name: 'holding', ticker: t.ticker })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer' }}>
      <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: t.side === 'buy' ? 'oklch(0.95 0.045 155)' : 'var(--color-accent-100)', color: t.side === 'buy' ? 'oklch(0.42 0.09 155)' : 'var(--color-accent-700)', flex: 'none', textTransform: 'uppercase' }}>{t.side === 'buy' ? 'Buy' : 'Sell'}</span>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.ticker}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fmtQty(t.qty)} × {fmtNative(t.price, t.currency)}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtNative(t.qty * t.price + (t.side === 'buy' ? t.fee : -t.fee), t.currency)}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{fmtDay(t.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
      </div>
    </div>
  );
}

/** A home loan: what part of the home is yours already, and the next payment. */
function HomeRow({ m, v, sub, last }: { m: Mortgage; last: boolean } & ReturnType<typeof mortgageLine>) {
  return (
    <div onClick={() => openSheet({ name: 'mortgageInfo', id: m.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer' }}>
      <HomeBadge hue={m.hue} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
        {m.homeValue > 0 && <div style={{ marginTop: 6, height: 4, borderRadius: 99, background: 'var(--color-neutral-200)', overflow: 'hidden' }}><div style={{ width: `${Math.round(v.owned * 100)}%`, height: '100%', background: ink(m.hue) }} /></div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(m.homeValue > 0 ? v.equity : v.balance)}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{m.homeValue > 0 ? `${Math.round(v.owned * 100)}% yours` : 'owed'}</span>
      </div>
    </div>
  );
}

/** The colour an investment (or a group) has in the Investments chart, and only there: a row that opens the colours,
 *  the last one the system palette (the iOS colour picker on iPhone) for any colour. */
export function ChartColor({ k, color, note = 'Only its color in the Investments chart' }: { k: string; color: string; note?: string }) {
  const [open, setOpen] = useState(false);
  const pick = (c: string) => setData(x => ({ investments: { ...x.investments, colors: { ...x.investments.colors, [k]: c } } }));
  const own = !PICKABLE.some(([c]) => c === color);
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 18 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="hv-n200" style={{ width: '100%', border: 0, borderRadius: 18, padding: '12px 16px', background: 'transparent', color: TEXT, font: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 999, flex: 'none', background: color }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <b style={{ fontSize: 15 }}>Chart color</b>
          <span style={{ fontSize: 12, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>{note}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ flex: 'none', color: 'var(--color-neutral-600)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}><path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div role="radiogroup" aria-label="Chart color" style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 30px)', gap: 8, justifyContent: 'center', padding: '4px 16px 16px' }}>
        {PICKABLE.map(([c, name]) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={name} onClick={() => pick(c)}
          style={{ width: 30, height: 30, borderRadius: 999, border: 0, padding: 0, background: c, cursor: 'pointer', boxShadow: color === c ? `0 0 0 2px var(--surface-solid), 0 0 0 4px ${c}` : 'none', transition: 'box-shadow .15s' }} />)}
        <label title="Pick any color" style={{ position: 'relative', width: 30, height: 30, borderRadius: 999, cursor: 'pointer', background: own ? color : 'conic-gradient(#f44, #fd4, #4d6, #4cf, #64f, #f4c, #f44)', boxShadow: own ? `0 0 0 2px var(--surface-solid), 0 0 0 4px ${color}` : 'none' }}>
          <input type="color" value={color} onChange={e => pick(e.target.value)} aria-label="Chart color: pick any color" style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', border: 0, padding: 0 }} />
        </label>
      </div>}
    </div>
  );
}

export const fmtQty = (q: number) => plainNum(q, 6);
/** What a stock is priced in: dollars, or Colombian pesos (they say COP when the app runs in another currency). */
export const fmtNative = (n: number, cur: 'USD' | 'COP') => cur === 'USD' ? fmtUsd(n) : isCOP() ? fmt(n) : fmtIn(n, 'COP');

export function TickerLogo({ h, size = 40, color }: { h: { ticker: string; quote?: { logo?: string } }; size?: number; color: string }) {
  const [bad, setBad] = useState(false);
  const logo = h.quote?.logo;
  return (
    <span style={{ position: 'relative', width: size, height: size, borderRadius: 999, background: 'var(--surface)', boxShadow: 'inset 0 0 0 1px var(--color-neutral-200)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flex: 'none', fontSize: size * 0.3, fontWeight: 700, color: TEXT }}>
      {logo && !bad ? <img src={logo} alt="" onError={() => setBad(true)} style={{ width: '70%', height: '70%', objectFit: 'contain' }} /> : h.ticker.replace(/\..*/, '').slice(0, 4)}
      <span style={{ position: 'absolute', right: 0, bottom: 0, width: size * 0.3, height: size * 0.3, borderRadius: 999, background: color, boxShadow: '0 0 0 2px #fff' }} />
    </span>
  );
}

/** One investment fund: its value today (estimated between statements) and the return so far. */
function FundRow({ v, local, last }: { v: FundView; local: (n: number) => number; last: boolean }) {
  const f = v.f, closed = !!f.closed;
  const sub = closed ? 'Closed' : [KIND_LABEL[f.kind], RISK_LABEL[f.risk], f.rate ? yearRate(f.rate) : '', f.liquidity === 'lock' && v.freeFrom && v.freeFrom > todayISO() ? `locked until ${fmtDay(v.freeFrom, { month: 'short', day: 'numeric' })}` : ''].filter(Boolean).join(' · ');
  return (
    <div onClick={() => openSheet({ name: 'fundInfo', id: f.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer', opacity: closed ? 0.55 : 1 }}>
      <span style={{ width: 42, height: 42, borderRadius: 14, background: tint(f.hue), color: ink(f.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 800, flex: 'none' }}>{f.name.trim().charAt(0).toUpperCase() || 'F'}</span>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.manager ? `${f.manager} · ` : ''}{sub}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{closed ? '—' : `${v.estimated ? '≈ ' : ''}${fmt(local(v.value))}`}</span>
        {!closed && <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: v.gain >= 0 ? UP : DOWN }}>{v.gain >= 0 ? '+' : '−'}{fmt(Math.abs(local(v.gain)))}</span>}
      </div>
    </div>
  );
}
function CdtRow({ v, last }: { v: CdtView; last: boolean }) {
  const c = v.c, closed = v.status === 'closed';
  const sub = closed ? `${c.closed!.how === 'renew' ? 'Renewed' : 'Cashed out'} ${fmtDay(c.closed!.date, { month: 'short', day: 'numeric' })}`
    : v.status === 'matured' ? 'Matured · tap to cash out or renew' : `${yearRate(c.rate)} · ${v.daysLeft} days left`;
  return (
    <div onClick={() => openSheet({ name: 'cdtInfo', id: c.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer', opacity: closed ? 0.55 : 1 }}>
      <CdtBadge bank={c.bank} hue={c.hue} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.bank}</span>
        <span style={{ fontSize: 12, fontWeight: v.status === 'matured' ? 700 : 400, color: v.status === 'matured' ? 'oklch(0.45 0.11 150)' : 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
        {!closed && <div style={{ marginTop: 6, height: 4, borderRadius: 99, background: 'var(--color-neutral-200)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, v.progress * 100)}%`, height: '100%', background: CDT_COLOR }} /></div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(closed ? c.closed!.amt : v.value)}</span>
        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: UP }}>+{fmt(v.earned)}</span>
      </div>
    </div>
  );
}

function HoldingRow({ h, color, last, total }: { h: Holding; color: string; last: boolean; total: number }) {
  return (
    <div onClick={() => openSheet({ name: 'holding', ticker: h.ticker })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer' }}>
      <TickerLogo h={h} color={color} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.ticker}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name !== h.ticker ? h.name + ' · ' : ''}{fmtQty(h.qty)} sh · {total ? Math.round(h.valueLocal / total * 100) : 0}%</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(h.valueLocal)}</span>
        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: h.gain >= 0 ? UP : DOWN }}>{pctTxt(h.gainPct, 2)}</span>
      </div>
    </div>
  );
}

/* ---------------- Returns simulator (like Nu's Cajitas) ---------------- */
const SPANS: [string, string][] = [['6', '6M'], ['12', '1Y'], ['36', '3Y'], ['60', '5Y'], ['120', '10Y']];
function Simulator() {
  const { data: d } = useApp();
  const sim = d.investments.sim || { amt: '10000000', rate: '9.25', months: '12', deposit: '0' };
  // Typing the amount yourself forgets what it was ticked from.
  const set = (k: 'amt' | 'rate' | 'months' | 'deposit') => (v: string) => setData(x => ({ investments: { ...x.investments, sim: { ...sim, [k]: v, ...(k === 'amt' ? { from: undefined } : {}) } } }));
  // "Use which accounts": tick any of your accounts or investments to start from; the amount is what they add up to, at
  // their average yearly rate (money without a rate, like stocks, counts as 0%). Or type your own amount.
  const [pickOpen, setPickOpen] = useState(false);
  type Src = { id: string; name: string; value: number; rate?: number; group: string };
  const srcs: Src[] = [
    ...d.accounts.filter(a => !a.notMine && a.type !== 'card' && a.bal > 0).map(a => ({ id: 'a:' + a.id, name: a.name, value: a.bal, rate: earnsInterest(a) ? a.rate : undefined, group: 'Accounts' })),
    ...holdings(d).filter(h => h.valueLocal > 0).map(h => ({ id: 's:' + h.ticker, name: h.ticker, value: h.valueLocal, group: 'Stocks' })),
    ...cdtsOf(d).map(c => cdtView(c)).filter(v => v.status !== 'closed').map(v => ({ id: 'c:' + v.c.id, name: `CDT ${v.c.bank}`, value: v.value, rate: v.c.rate, group: 'CDTs' })),
    ...fundsOf(d).map(f => fundView(f)).filter(v => !v.f.closed && v.value > 0).map(v => ({ id: 'f:' + v.f.id, name: v.f.name, value: localValue(d, v.f, v.value), rate: v.f.rate, group: 'Investment funds' }))];
  const from = (sim.from ?? []).filter(id => srcs.some(x => x.id === id)), picked = srcs.filter(x => from.includes(x.id)), pickedSum = picked.reduce((t, x) => t + x.value, 0);
  const toggle = (id: string) => {
    const next = from.includes(id) ? from.filter(x => x !== id) : [...from, id], ps = srcs.filter(x => next.includes(x.id));
    const total = ps.reduce((t, x) => t + x.value, 0), rated = ps.filter(x => x.rate);
    const rate = rated.length && total > 0 ? Math.round(rated.reduce((t, x) => t + x.value * x.rate!, 0) / total * 100) / 100 : null;
    setData(x => ({ investments: { ...x.investments, sim: { ...sim, from: next.length ? next : undefined, ...(next.length ? { amt: String(Math.round(total)), ...(rate ? { rate: String(rate) } : {}) } : {}) } } }));
  };

  const amt = num(sim.amt), ea = num(sim.rate), months = Math.max(1, Math.min(600, Math.round(num(sim.months)) || 1)), dep = num(sim.deposit);
  // Time in months or in years (up to 50); `months` stays the number kept. Switching to years rounds to whole years.
  const years = !!sim.years, yrs = Math.round(months / 12);
  const setUnit = (y: boolean) => setData(x => ({ investments: { ...x.investments, sim: { ...sim, years: y || undefined, ...(y ? { months: String(Math.max(1, yrs) * 12) } : {}) } } }));
  const rm = monthlyRate(ea), rd = dailyRate(ea);
  const rows: { m: number; money: number; interest: number; bal: number }[] = [];
  let bal = amt, money = amt;
  for (let m = 1; m <= months; m++) { bal = bal * (1 + rm) + dep; money += dep; rows.push({ m, money, interest: bal - money, bal }); }
  const field = { background: 'var(--surface)', borderRadius: 14, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } as const;
  const inp = { border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none', minWidth: 0, width: '100%' } as const;
  const byYear = years || months > 120;
  const when = (m: number) => { const y = Math.floor(m / 12), left = m % 12; return !m ? 'Today' : !byYear ? `Month ${m}` : left ? `Year ${y + 1}, month ${left}` : `Year ${y}`; };
  // The curve starts today; `tip` is the month under the finger, and the numbers on the band follow it.
  const [tip, setTip] = useState<number | null>(null);
  const path = [{ m: 0, money: amt, interest: 0, bal: amt }, ...rows], shown = path[Math.min(tip ?? months, months)];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <OnBand>
        <BandNumber label={tip == null || tip >= months ? `You'd have after ${years ? (yrs === 1 ? '1 year' : `${yrs} years`) : months === 1 ? '1 month' : `${months} months`}` : when(shown.m)} value={fmt(shown.bal)} />
        <div className="curve-key"><span><small><i className="own" />Your money</small><b>{fmt(shown.money)}</b></span><span><small><i />Interest</small><b>{fmt(shown.interest)}</b></span></div>
        <GrowthCurve rows={path} tip={tip} onTip={setTip} when={when} />
        <BandSeg label="Time" options={SPANS} value={String(months)} onChange={v => { setTip(null); setData(x => ({ investments: { ...x.investments, sim: { ...sim, months: v, years: Number(v) > 12 || undefined } } })); }} />
      </OnBand>
      <div style={{ background: 'var(--surface)', borderRadius: 18 }}>
        <button onClick={() => setPickOpen(o => !o)} aria-expanded={pickOpen} className="hv-n200" style={{ width: '100%', border: 0, borderRadius: 18, padding: '12px 16px', background: 'transparent', color: TEXT, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', font: 'inherit' }}>
          <span style={{ width: 36, height: 36, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'oklch(0.95 0.045 155)', color: 'oklch(0.42 0.09 155)' }}><I.TrendUp size={18} /></span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <b style={{ fontSize: 15, color: 'var(--brand)' }}>Use which accounts</b>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{picked.length ? `${fmt(pickedSum)} · ${picked.map(x => x.name).join(', ')}` : 'Start from your accounts or investments'}</span>
          </span>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ flex: 'none', color: 'var(--color-neutral-600)', transform: pickOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}><path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {pickOpen && <div style={{ padding: '0 16px 6px' }}>
          {srcs.map((x, i) => <div key={x.id}>
            {(i === 0 || srcs[i - 1].group !== x.group) && <span style={{ display: 'block', margin: '10px 0 2px', fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{x.group}</span>}
            <button role="checkbox" aria-checked={from.includes(x.id)} onClick={() => toggle(x.id)} style={{ width: '100%', border: 0, borderTop: `1px solid ${LINE}`, padding: '10px 0', background: 'transparent', color: TEXT, font: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: from.includes(x.id) ? 'var(--action)' : 'transparent', boxShadow: from.includes(x.id) ? 'none' : 'inset 0 0 0 2px var(--color-neutral-400)', color: 'var(--action-ink)', transition: 'background .15s' }}>{from.includes(x.id) && <I.Check size={14} sw={3} />}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                {x.rate ? <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{yearRate(x.rate)}</span> : null}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(x.value)}</span>
            </button>
          </div>)}
          {/* Last: your own amount, on the keypad (it forgets the ticks). */}
          <AmountField value={sim.amt} onChange={v => setData(x => ({ investments: { ...x.investments, sim: { ...sim, amt: v, from: undefined } } }))} title="Amount to save" ariaLabel="Or type your own amount" symbol={curSymbol()}
            style={{ width: '100%', borderTop: `1px solid ${LINE}`, padding: '12px 0', display: 'flex', alignItems: 'center', gap: 12, color: 'var(--brand)', fontSize: 15, fontWeight: 700 }}>
            <span aria-hidden="true" style={{ width: 24, height: 24, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I.Plus size={16} sw={2.5} /></span>Or type your own amount
          </AmountField>
        </div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
        <label style={{ ...field, gridColumn: '1 / -1' }}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Amount to save</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><span style={{ ...inp, width: 'auto', color: 'var(--color-neutral-600)' }}>{curSymbol()}</span><MoneyInput value={sim.amt} onChange={set('amt')} ariaLabel="Amount to save" style={inp} /></div></label>
        <label style={field}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Annual return</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><AmountField value={sim.rate.replace(',', '.')} onChange={set('rate')} title="Annual return" ariaLabel="Annual return" symbol="" unit={{ steps: [0.25, 0.5, 1], decimals: true, suffix: rateUnit() }} style={inp}>{padText(sim.rate.replace(',', '.'), undefined, false)}</AmountField><span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>{rateUnit()}</span></div></label>
        <label style={field}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Time</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><AmountField value={years ? String(yrs) : sim.months} onChange={v => set('months')(years ? String(Math.round(num(v) * 12)) : v)} title="Time" ariaLabel={years ? 'Time in years' : 'Time in months'} symbol="" unit={years ? { steps: [1, 5, 10], decimals: false, suffix: 'years' } : { steps: [1, 6, 12], decimals: false, suffix: 'months' }} style={inp}>{padText(years ? String(yrs) : sim.months, undefined, false)}</AmountField>
            {/* Months or years: two quiet words where the unit was, the one in use darker. */}
            <span role="radiogroup" aria-label="Count time in" style={{ display: 'flex', gap: 8, flex: 'none' }}>
              {([[false, 'months'], [true, 'years']] as const).map(([y, w]) => <button key={w} type="button" role="radio" aria-checked={years === y} onClick={() => setUnit(y)} style={{ border: 0, padding: '6px 0', margin: '-6px 0', background: 'transparent', font: 'inherit', fontSize: 14, fontWeight: 700, color: years === y ? 'var(--color-neutral-700)' : 'var(--color-neutral-300)', cursor: 'pointer', transition: 'color .15s' }}>{w}</button>)}
            </span></div></label>
        <label style={{ ...field, gridColumn: '1 / -1' }}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Monthly deposit (optional)</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><span style={{ ...inp, width: 'auto', color: 'var(--color-neutral-600)' }}>{curSymbol()}</span><MoneyInput value={sim.deposit} onChange={set('deposit')} ariaLabel="Monthly deposit" style={inp} /></div></label>
      </div>

      <span style={{ margin: '0 4px', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`At first it earns ${fmt(amt * rd)} a day and ${fmt(amt * rm)} a month. No tax withholding is included.`}</span>

      <button onClick={() => setData(x => ({ investments: { ...x.investments, sim: { amt: '10000000', rate: '9.25', months: '12', deposit: '0' } } }))} style={{ alignSelf: 'center', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Reset to example</button>
    </div>
  );
}
