import { useEffect, useMemo, useState } from 'react';
import { EyeToggle } from '../ui/EyeToggle';
import { useApp, setUI, openSheet, setData, flash } from '../lib/store';
import { LINE, TEXT, ink, tint } from '../lib/constants';
import { curCode, curInfo, curSymbol, fmt, isCOP, num } from '../lib/derive';
import { formatNumber } from '../lib/currency';
import { dailyRate, earnsInterest, monthlyRate, perDay as acctPerDay } from '../lib/interest';
import { earningAccounts } from '../lib/networth';
import { OTHER, PICKABLE, colorOf, finnhubKey, holdings, perUsd, refreshQuotes, refreshUsdRate, type Holding } from '../lib/invest';
import { MoneyInput } from '../ui/MoneyInput';
import { AmountField, padText } from '../ui/AmountPad';
import { cdtView, cdtsOf, type CdtView } from '../lib/cdt';
import { CdtBadge } from '../sheets/CdtSheets';
import { HomeBadge, mortgageLine } from '../sheets/MortgageSheets';
import { mortgagesOf } from '../lib/mortgage';
import { STARS, moneyHidden } from '../lib/privacy';
import { KIND_LABEL, RISK_LABEL, fundView, fundsOf, localValue, type FundView } from '../lib/funds';
import { fmtDay, todayISO } from '../lib/dates';
import { AcctBadge, ListCard, Segmented, Toggle } from '../ui/bits';
import { SwipeRow } from '../ui/SwipeRow';
import { fitFont } from '../ui/charts';
import * as I from '../ui/icons';

const UP = 'var(--money-in)', DOWN = 'var(--color-accent-700)';
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)).replace('−', '');
/** Short form for small tiles: $23,1 M instead of $23.054.398 once numbers get long. */
const compact = (s: string) => {
  const m = /^([+−]?)(\D*)([\d.,]+)$/.exec(s);
  if (!m || s.length <= 9) return s;
  const i = curInfo(), n = Number(m[3].split(i.group).join('').replace(i.dec, '.'));
  const [v, u] = n >= 1e9 ? [n / 1e9, ' mil M'] : n >= 1e6 ? [n / 1e6, ' M'] : [n / 1e3, ' mil'];
  return `${m[1]}${m[2]}${formatNumber(v, i, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1)}${u}`;
};
const pctTxt = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p * 100).toFixed(2).replace('.', curInfo().dec)}%`;
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export default function Investments() {
  const { data: d } = useApp();
  const [view, setView] = useState<'portfolio' | 'sim'>('portfolio');
  return (
    <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 25, background: 'var(--page)' }}>
      <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 30px)', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0 0' }}>
        <button onClick={() => setUI({ page: null })} aria-label="Back to accounts" data-back className="hv-n200" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.ChevronLeft size={20} /></button>
        <span style={{ flex: 1, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>Investments</span>
        <EyeToggle size={40} />
        <button onClick={() => openSheet({ name: 'priceSettings' })} aria-label="Price settings" className="hv-n200" style={{ height: 40, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{finnhubKey(d) ? 'Prices' : 'Connect'}</button>
      </div>
      <Segmented items={[['portfolio', 'Portfolio'], ['sim', 'Returns simulator']]} value={view} onPick={setView} />
      <div style={{ marginTop: 14 }}>{view === 'portfolio' ? <Portfolio /> : <Simulator />}</div>
      </div>
    </div>
  );
}

/* ---------------- Portfolio ---------------- */
function Portfolio() {
  const { data: d } = useApp();
  const inv = d.investments;
  const all = holdings(d);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);

  const refresh = async (quiet = false) => {
    setBusy(true);
    await refreshUsdRate();
    const r = await refreshQuotes();
    setBusy(false);
    if (quiet) return;
    if (r.error === 'nokey') flash('Add your free Finnhub key to get live prices');
    else if (r.error === 'key') flash('Finnhub rejected the key. Check it in Prices.');
    else if (r.error === 'limit') flash('Too many price requests. Try again in a minute.');
    else if (r.failed.length) flash(`No live price for ${r.failed.join(', ')}. Type it in instead.`);
    else if (r.ok) flash('Prices updated');
  };
  useEffect(() => { refresh(true); }, []);

  const cdts = cdtsOf(d).map(c => cdtView(c)).sort((a, b) => (a.status === 'closed' ? 1 : 0) - (b.status === 'closed' ? 1 : 0) || (a.end < b.end ? -1 : 1));
  const open = cdts.filter(v => v.status !== 'closed');
  const cdtValue = open.reduce((a, v) => a + v.value, 0), cdtIn = open.reduce((a, v) => a + v.c.amount, 0), cdtEarned = open.reduce((a, v) => a + v.earned, 0);
  // Investment funds, in your currency (dollar funds converted at the dollar rate).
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
  const gain = stockTotal - stockIn + cdtEarned + (fundValue - fundIn) + acctEarned, day = all.reduce((a, h) => a + h.dayChangeLocal, 0) + open.reduce((a, v) => a + v.perDay, 0) + openFunds.reduce((a, v) => a + L(v, v.perDay), 0) + accts.reduce((a, x) => a + acctPerDay(x), 0);
  const lastAt = Math.max(0, ...all.map(h => (h.quote && !h.quote.manual ? h.quote.at : 0)));
  const focused = focus === '_cdt' ? { ticker: 'CDTs', valueLocal: cdtValue, gain: cdtEarned, gainPct: cdtIn ? cdtEarned / cdtIn : 0 }
    : focus === '_fund' ? { ticker: 'Funds', valueLocal: fundValue, gain: fundValue - fundIn, gainPct: fundIn ? (fundValue - fundIn) / fundIn : 0 }
    : focus === '_acct' ? { ticker: 'Accounts', valueLocal: acctValue, gain: acctEarned, gainPct: acctIn > 0 ? acctEarned / acctIn : 0 } : all.find(h => h.ticker === focus);
  const sorted = [...all].sort((a, b) => b.valueLocal - a.valueLocal);
  // Each slice's colour can be picked (ChartColor): a stock in its own screen, CDTs, funds and accounts under their lists here.
  const groupColor = (k: string) => inv.colors?.[k] ?? (k === '_cdt' ? CDT_COLOR : k === '_fund' ? FUND_COLOR : ACCT_COLOR);
  // Swipe a row left and tap the eye to hide that investment from the chart (`investments.hidden`); the lists and the
  // numbers under the chart still count it.
  const hid = new Set(inv.hidden ?? []);
  const toggleHide = (k: string) => { setFocus(null); setData(x => { const h = x.investments.hidden ?? []; return { investments: { ...x.investments, hidden: h.includes(k) ? h.filter(y => y !== k) : [...h, k] } }; }); };
  const swipe = (k: string, row: React.ReactNode) => <SwipeRow key={k} hide={{ hidden: hid.has(k), toggle: () => toggleHide(k) }}><div style={{ opacity: hid.has(k) ? 0.45 : 1, transition: 'opacity .2s' }}>{row}</div></SwipeRow>;
  const cdtShown = open.filter(v => !hid.has('cdt:' + v.c.id)).reduce((a, v) => a + v.value, 0), fundShown = openFunds.filter(v => !hid.has('fund:' + v.f.id)).reduce((a, v) => a + L(v, v.value), 0);
  const acctShown = accts.filter(a => !hid.has('acct:' + a.id)).reduce((a, x) => a + x.bal, 0);
  const shownTotal = all.filter(h => !hid.has(h.ticker)).reduce((a, h) => a + h.valueLocal, 0) + cdtShown + fundShown + acctShown;
  const hiddenCount = all.filter(h => hid.has(h.ticker)).length + open.filter(v => hid.has('cdt:' + v.c.id)).length + openFunds.filter(v => hid.has('fund:' + v.f.id)).length + accts.filter(a => hid.has('acct:' + a.id)).length;
  const trades = [...inv.trades].sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : b.ts - a.ts)).slice(0, 8);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '20px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <Donut all={all} hide={hid} total={shownTotal} extra={[...(cdtShown > 0 ? [{ key: '_cdt', v: cdtShown, color: groupColor('_cdt') }] : []), ...(fundShown > 0 ? [{ key: '_fund', v: fundShown, color: groupColor('_fund') }] : []), ...(acctShown > 0 ? [{ key: '_acct', v: acctShown, color: groupColor('_acct') }] : [])]} focus={focus} onFocus={setFocus}>
          {focused ? (
            <>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{focused.ticker}</span>
              <span style={{ fontSize: fitFont(fmt(focused.valueLocal), 154, 28), fontWeight: 700, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>{fmt(focused.valueLocal)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{total ? Math.round(focused.valueLocal / total * 100) : 0}% of portfolio</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: focused.gain >= 0 ? UP : DOWN }}>{pctTxt(focused.gainPct)}</span>
            </>
          ) : (
            <>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{hiddenCount ? 'Shown in the chart' : 'Portfolio value'}</span>
              <span style={{ fontSize: fitFont(fmt(shownTotal), 154, 28), fontWeight: 700, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>{fmt(shownTotal)}</span>
              {hiddenCount ? <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{hiddenCount === 1 ? `1 hidden · ${fmt(total - shownTotal)}` : `${hiddenCount} hidden · ${fmt(total - shownTotal)}`}</span>
                : <span style={{ fontSize: 13, fontWeight: 700, color: gain >= 0 ? UP : DOWN }}>{signed(gain)} · {pctTxt(invested > 0 ? gain / invested : 0)}</span>}
            </>
          )}
        </Donut>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, width: '100%' }}>
          {[['Invested', compact(fmt(invested)), TEXT], ['Total return', compact(signed(gain)), gain >= 0 ? UP : DOWN], ['Today', compact(signed(day)), day >= 0 ? UP : DOWN]].map(([l, v, col]) => (
            <div key={l} className="inv-stat" style={{ background: 'var(--color-neutral-100)', borderRadius: 14, padding: '10px 10px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 11, color: 'var(--color-neutral-700)' }}>{l}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: col, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', fontSize: 12, color: 'var(--color-neutral-600)', gap: 8 }}>
          <span>{isCOP() ? `1 USD = ${fmt(inv.usdRate)}${inv.usdManual ? ' (typed in)' : ''}` : curCode() !== 'USD' ? `1 USD = ${fmt(perUsd(inv, d.settings.currency))}` : ''}{lastAt ? ` · prices ${ago(lastAt)}` : ''}</span>
          <button onClick={() => refresh()} disabled={busy} aria-label="Refresh prices" className="d-ink" style={{ border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, opacity: busy ? 0.5 : 1 }}><I.Refresh size={13} />{busy ? 'Updating…' : 'Refresh'}</button>
        </div>
      </div>

      {!finnhubKey(d) && (
        <div onClick={() => openSheet({ name: 'priceSettings' })} style={{ background: 'oklch(0.94 0.04 250)', borderRadius: 24, padding: 16, display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }}>
          <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--surface)', color: 'oklch(0.42 0.1 250)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.TrendUp size={18} /></div>
          <span style={{ flex: 1, fontSize: 15, lineHeight: 1.35, color: 'oklch(0.32 0.08 250)' }}>Connect live prices with a free Finnhub key. Until then, you can type prices in yourself.</span>
          <I.Chevron size={16} color="oklch(0.42 0.1 250)" />
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 4px 0' }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Holdings</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{all.length === 1 ? '1 stock' : `${all.length} stocks`}</span>
      </div>
      <ListCard>
        {sorted.map((h, i) => swipe(h.ticker, <HoldingRow h={h} color={colorOf(all, h.ticker)} last={i === sorted.length - 1} total={total} />))}
        {all.length === 0 && <div style={{ padding: '16px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>No stocks yet. Add your first buy, for example AAPL or VOO, or a Colombian stock from Trii.</div>}
      </ListCard>
      <button onClick={() => openSheet({ name: 'trade', side: 'buy' })} className="hv-acc600 inv-add" style={{ height: 54, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} sw={2.5} />Add buy or sell
      </button>

      <div data-tour="cdts" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 4px 0' }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>CDTs</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{open.length ? `${fmt(cdtValue)} · ${open.length === 1 ? '1 active' : `${open.length} active`}` : 'Fixed-term deposits'}</span>
      </div>
      <ListCard>
        {cdts.map((v, i) => swipe('cdt:' + v.c.id, <CdtRow v={v} last={i === cdts.length - 1} />))}
        {cdts.length === 0 && <div style={{ padding: '16px 0', fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>No CDTs yet. Add one you already have, or compare popular CDTs from Colombian banks and see what you'd earn.</div>}
      </ListCard>
      {open.length > 0 && <ChartColor k="_cdt" color={groupColor('_cdt')} />}
      <button onClick={() => openSheet({ name: 'cdt', id: null })} className="hv-n200" style={{ height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} sw={2.5} />Add CDT
      </button>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 4px 0' }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Investment funds</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{openFunds.length ? `${fmt(fundValue)} · ${openFunds.length === 1 ? '1 fund' : `${openFunds.length} funds`}` : 'FICs, pension and more'}</span>
      </div>
      <ListCard>
        {funds.map((v, i) => swipe('fund:' + v.f.id, <FundRow v={v} local={n => L(v, n)} last={i === funds.length - 1} />))}
        {funds.length === 0 && <div style={{ padding: '16px 0', fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>No funds yet. Add a collective investment fund (like a Fiducuenta), a voluntary pension or your cesantías to see them with the rest of your money.</div>}
      </ListCard>
      {openFunds.length > 0 && <ChartColor k="_fund" color={groupColor('_fund')} />}
      <button onClick={() => openSheet({ name: 'fund', id: null })} className="hv-n200" style={{ height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} sw={2.5} />Add investment fund
      </button>

      <HomeLoans />

      {accts.length > 0 && <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '6px 4px 0' }}>
          <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Boxes and accounts that earn</span>
          <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{fmt(acctValue)}</span>
        </div>
        <span style={{ margin: '-6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>They're also in Accounts. Your net worth counts them once.</span>
        <ListCard>
          {accts.map((a, i) => swipe('acct:' + a.id, (
            <div key={a.id} onClick={() => openSheet({ name: 'acct', id: a.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === accts.length - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
              <AcctBadge photo={a.photo} initial={a.name.trim().charAt(0).toUpperCase()} size={40} radius={12} bg={tint(a.hue)} color={ink(a.hue)} fs={16} bank={a.name} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${String(a.rate).replace('.', ',')}% E.A. · ${fmt(acctPerDay(a))} a day`}</span>
                {a.box && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>{`Box in ${d.accounts.find(x => x.id === a.box)?.name ?? 'an account'}`}</span>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(a.bal)}</span>
                {(a.earned ?? 0) > 0.5 && <span style={{ fontSize: 12, fontWeight: 700, color: UP, whiteSpace: 'nowrap' }}>{`+${fmt(a.earned!)}`}</span>}
              </div>
            </div>
          )))}
        </ListCard>
        <ChartColor k="_acct" color={groupColor('_acct')} note="Only in the Investments chart. Each account keeps its own color in Accounts." />
      </>}

      {trades.length > 0 && <>
        <div style={{ padding: '6px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Activity</div>
        <ListCard>
          {trades.map((t, i) => (
            <div key={t.id} onClick={() => openSheet({ name: 'holding', ticker: t.ticker })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === trades.length - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: t.side === 'buy' ? 'oklch(0.95 0.045 155)' : 'var(--color-accent-100)', color: t.side === 'buy' ? 'oklch(0.42 0.09 155)' : 'var(--color-accent-700)', flex: 'none', textTransform: 'uppercase' }}>{t.side === 'buy' ? 'Buy' : 'Sell'}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{t.ticker}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{fmtQty(t.qty)} × {fmtNative(t.price, t.currency)} · {t.date}</span>
              </div>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtNative(t.qty * t.price + (t.side === 'buy' ? t.fee : -t.fee), t.currency)}</span>
            </div>
          ))}
        </ListCard>
      </>}
    </div>
  );
}

/** The colour an investment (or a group) has in the Investments chart, and only there: a row that opens the colours,
 *  the last one the system palette (the iOS colour picker on iPhone) for any colour. */
/** Home loans: what part of each home is yours already, and the next payment. */
function HomeLoans() {
  const { data: d } = useApp();
  const list = mortgagesOf(d).map(m => ({ m, ...mortgageLine(m) }));
  const equity = list.reduce((a, x) => a + x.v.equity, 0), owed = list.reduce((a, x) => a + x.v.balance, 0);
  const on = list.length > 0 || !!d.settings.homeLoans;
  const turn = (v: boolean) => setData(x => ({ ...x, settings: { ...x.settings, homeLoans: v } }));
  if (!on) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 20, background: 'var(--surface)' }}>
      <HomeBadge hue={210} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>Home loans</span>
        <span style={{ fontSize: 12, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>Paying a mortgage or leasing? Turn this on to follow it here.</span>
      </div>
      <Toggle on={false} onChange={turn} label="Home loans" />
    </div>
  );
  return <>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '6px 4px 0' }}>
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Home loans</span>
      {list.length ? <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{`You owe ${fmt(Math.round(owed))}`}</span>
        : <button onClick={() => turn(false)} style={{ border: 0, background: 'none', padding: '6px 0', fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)', cursor: 'pointer', fontFamily: 'inherit' }}>Turn off</button>}
    </div>
    <ListCard>
      {list.map(({ m, v, sub }, i) => (
        <div key={m.id} onClick={() => openSheet({ name: 'mortgageInfo', id: m.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === list.length - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
          <HomeBadge hue={m.hue} />
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
            {m.homeValue > 0 && <div style={{ marginTop: 6, height: 4, borderRadius: 99, background: 'var(--color-neutral-200)', overflow: 'hidden' }}><div style={{ width: `${Math.round(v.owned * 100)}%`, height: '100%', background: ink(m.hue) }} /></div>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(Math.round(m.homeValue > 0 ? v.equity : v.balance))}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{m.homeValue > 0 ? `${Math.round(v.owned * 100)}% yours` : 'owed'}</span>
          </div>
        </div>
      ))}
      {list.length === 0 && <div style={{ padding: '16px 0', fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Paying a home? Add your mortgage or housing leasing, in pesos or UVR, to see what part of the home is already yours, where each payment goes and what an extra payment would save.</div>}
    </ListCard>
    {list.length > 1 && <span style={{ margin: '-4px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Yours already: ${fmt(Math.round(equity))}`}</span>}
    <button onClick={() => openSheet({ name: 'mortgage', id: null })} className="hv-n200" style={{ height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <I.Plus size={18} sw={2.5} />Add home loan
    </button>
  </>;
}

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
          style={{ width: 30, height: 30, borderRadius: 999, border: 0, padding: 0, background: c, cursor: 'pointer', boxShadow: color === c ? `0 0 0 2px var(--surface), 0 0 0 4px ${c}` : 'none', transition: 'box-shadow .15s' }} />)}
        <label title="Pick any color" style={{ position: 'relative', width: 30, height: 30, borderRadius: 999, cursor: 'pointer', background: own ? color : 'conic-gradient(#f44, #fd4, #4d6, #4cf, #64f, #f4c, #f44)', boxShadow: own ? `0 0 0 2px var(--surface), 0 0 0 4px ${color}` : 'none' }}>
          <input type="color" value={color} onChange={e => pick(e.target.value)} aria-label="Chart color: pick any color" style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', border: 0, padding: 0 }} />
        </label>
      </div>}
    </div>
  );
}

export const fmtQty = (q: number) => q.toLocaleString('es-CO', { maximumFractionDigits: 6 });
export const fmtNative = (n: number, cur: 'USD' | 'COP') => moneyHidden() ? (cur === 'USD' ? 'US$' : '$') + STARS : cur === 'USD'
  ? 'US$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  : '$' + Math.round(n).toLocaleString('es-CO');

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

const CDT_COLOR = '#6250d6';
const FUND_COLOR = '#178a7a';
const ACCT_COLOR = '#eda100';
/** One investment fund: its value today (estimated between statements) and the return so far. */
function FundRow({ v, local, last }: { v: FundView; local: (n: number) => number; last: boolean }) {
  const f = v.f, closed = !!f.closed;
  const sub = closed ? 'Closed' : [KIND_LABEL[f.kind], RISK_LABEL[f.risk], f.rate ? `${pctCdt(f.rate)} E.A.` : '', f.liquidity === 'lock' && v.freeFrom && v.freeFrom > todayISO() ? `locked until ${fmtDay(v.freeFrom, { month: 'short', day: 'numeric' })}` : ''].filter(Boolean).join(' · ');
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
    : v.status === 'matured' ? 'Matured · tap to cash out or renew' : `${pctCdt(c.rate)} E.A. · ${v.daysLeft} days left`;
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
const pctCdt = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 }) + '%';

function HoldingRow({ h, color, last, total }: { h: Holding; color: string; last: boolean; total: number }) {
  return (
    <div onClick={() => openSheet({ name: 'holding', ticker: h.ticker })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: 'pointer' }}>
      <TickerLogo h={h} color={color} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{h.ticker}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name !== h.ticker ? h.name + ' · ' : ''}{fmtQty(h.qty)} sh · {total ? Math.round(h.valueLocal / total * 100) : 0}%</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(h.valueLocal)}</span>
        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: h.gain >= 0 ? UP : DOWN }}>{pctTxt(h.gainPct)}</span>
      </div>
    </div>
  );
}

/** Ring of holdings by value; up to 7 named slices, the rest folded into "Other". Tap a slice to see it. */
function Donut({ all, hide, total, extra = [], focus, onFocus, children }: { all: Holding[]; hide: Set<string>; total: number; extra?: { key: string; v: number; color: string }[]; focus: string | null; onFocus: (t: string | null) => void; children: React.ReactNode }) {
  const S = 230, R = 96, W = 20, C = 2 * Math.PI * R, GAP = all.length + extra.length > 1 ? 3 : 0;
  const slices = useMemo(() => {
    const named = all.filter(h => colorOf(all, h.ticker) !== OTHER && !hide.has(h.ticker)).sort((a, b) => a.firstTs - b.firstTs);
    const rest = all.filter(h => colorOf(all, h.ticker) === OTHER && !hide.has(h.ticker));
    const s = named.map(h => ({ key: h.ticker, v: h.valueLocal, color: colorOf(all, h.ticker) }));
    if (rest.length) s.push({ key: '_other', v: rest.reduce((a, h) => a + h.valueLocal, 0), color: OTHER });
    s.push(...extra);
    let at = 0;
    return s.filter(x => x.v > 0).map(x => { const len = total ? (x.v / total) * C : 0, o = { ...x, off: at, len }; at += len; return o; });
  }, [all, total, extra.map(e => e.v + e.color).join(), [...hide].join()]);
  return (
    <div style={{ position: 'relative', width: S, height: S }}>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ transform: 'rotate(-90deg)' }} role="img" aria-label="Portfolio by holding">
        <circle cx={S / 2} cy={S / 2} r={R} style={{ fill: 'none', stroke: 'var(--color-neutral-200)', strokeWidth: W }} />
        {slices.map(sl => (
          <circle key={sl.key} cx={S / 2} cy={S / 2} r={R} onClick={() => sl.key !== '_other' && onFocus(focus === sl.key ? null : sl.key)}
            style={{ fill: 'none', stroke: sl.color, strokeWidth: focus === sl.key ? W + 8 : W, strokeDasharray: `${Math.max(0, sl.len - GAP)} ${C}`, strokeDashoffset: -sl.off, cursor: 'pointer', opacity: focus && focus !== sl.key ? 0.35 : 1, transition: 'stroke-width .2s, opacity .2s' }} />
        ))}
      </svg>
      <div onClick={() => onFocus(null)} style={{ position: 'absolute', inset: W + 18, borderRadius: 999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 2 }}>{children}</div>
    </div>
  );
}

/* ---------------- Returns simulator (like Nu's Cajitas) ---------------- */
function Simulator() {
  const { data: d } = useApp();
  const sim = d.investments.sim || { amt: '10000000', rate: '9.25', months: '12', deposit: '0' };
  // Typing the amount yourself forgets what it was ticked from.
  const set = (k: 'amt' | 'rate' | 'months' | 'deposit') => (v: string) => setData(x => ({ investments: { ...x.investments, sim: { ...sim, [k]: v, ...(k === 'amt' ? { from: undefined } : {}) } } }));
  const [tip, setTip] = useState<number | null>(null);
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
  const final = rows[rows.length - 1], max = Math.max(1, ...rows.map(r => r.bal)) * 1.04; // headroom for the 2px gap
  const field = { background: 'var(--surface)', borderRadius: 14, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } as const;
  const inp = { border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none', minWidth: 0, width: '100%' } as const;
  const MONEY = '#2a78d6', INTEREST = '#1baf7a';
  // Long runs draw one bar per year.
  const byYear = years || months > 120, bars = byYear ? rows.filter(r => r.m % 12 === 0 || r.m === months) : rows;
  const sel = tip != null ? bars[tip] ?? null : null;
  const when = (m: number) => (byYear ? `Year ${Math.ceil(m / 12)}` : `Month ${m}`);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
                {x.rate ? <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${String(x.rate).replace('.', ',')}% E.A.`}</span> : null}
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
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><AmountField value={sim.rate.replace(',', '.')} onChange={set('rate')} title="Annual return" ariaLabel="Annual return" symbol="" unit={{ steps: [0.25, 0.5, 1], decimals: true, suffix: '% E.A.' }} style={inp}>{padText(sim.rate.replace(',', '.'), undefined, false)}</AmountField><span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>% E.A.</span></div></label>
        <label style={field}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Time</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><AmountField value={years ? String(yrs) : sim.months} onChange={v => set('months')(years ? String(Math.round(num(v) * 12)) : v)} title="Time" ariaLabel={years ? 'Time in years' : 'Time in months'} symbol="" unit={years ? { steps: [1, 5, 10], decimals: false, suffix: 'years' } : { steps: [1, 6, 12], decimals: false, suffix: 'months' }} style={inp}>{padText(years ? String(yrs) : sim.months, undefined, false)}</AmountField>
            {/* Months or years: two quiet words where the unit was, the one in use darker. */}
            <span role="radiogroup" aria-label="Count time in" style={{ display: 'flex', gap: 8, flex: 'none' }}>
              {([[false, 'months'], [true, 'years']] as const).map(([y, w]) => <button key={w} type="button" role="radio" aria-checked={years === y} onClick={() => setUnit(y)} style={{ border: 0, padding: '6px 0', margin: '-6px 0', background: 'transparent', font: 'inherit', fontSize: 14, fontWeight: 700, color: years === y ? 'var(--color-neutral-700)' : 'var(--color-neutral-300)', cursor: 'pointer', transition: 'color .15s' }}>{w}</button>)}
            </span></div></label>
        <label style={{ ...field, gridColumn: '1 / -1' }}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Monthly deposit (optional)</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'baseline' }}><span style={{ ...inp, width: 'auto', color: 'var(--color-neutral-600)' }}>{curSymbol()}</span><MoneyInput value={sim.deposit} onChange={set('deposit')} ariaLabel="Monthly deposit" style={inp} /></div></label>
      </div>

      <div style={{ background: 'oklch(0.95 0.045 155)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 15, fontWeight: 600, color: 'oklch(0.42 0.09 155)' }}>You'd have after {years ? (yrs === 1 ? '1 year' : `${yrs} years`) : months === 1 ? '1 month' : `${months} months`}</span>
        <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05, color: 'oklch(0.3 0.07 155)' }}>{fmt(final.bal)}</span>
        <span style={{ fontSize: 13, color: 'oklch(0.42 0.09 155)' }}>{fmt(final.money)} of your money + <b>{fmt(final.interest)}</b> in interest</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        {[['Per day', compact(fmt(amt * rd))], ['Per month', compact(fmt(amt * rm))], ['Total interest', compact(fmt(final.interest))]].map(([l, v]) => (
          <div key={l} style={{ background: 'var(--surface)', borderRadius: 14, padding: '10px 10px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 11, color: 'var(--color-neutral-700)' }}>{l}</span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v}</span>
          </div>
        ))}
      </div>
      <span style={{ margin: '0 4px', fontSize: 12, color: 'var(--color-neutral-700)' }}>"Per day" and "Per month" are what the starting amount earns at first. Interest is compounded daily, which equals {(rm * 100).toFixed(3).replace('.', ',')}% a month. No tax withholding is included.</span>

      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '16px 14px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{byYear ? 'Balance by year' : 'Balance by month'}</span>
          <span style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-700)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: MONEY }} />Your money</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: INTEREST }} />Interest</span>
          </span>
        </div>
        <div style={{ minHeight: 34, fontSize: 12, color: 'var(--color-neutral-700)' }}>
          {sel ? <>{when(sel.m)}: <b style={{ color: TEXT }}>{fmt(sel.bal)}</b> · {fmt(sel.money)} yours + {fmt(sel.interest)} interest</> : byYear ? 'Tap a bar to see that year.' : 'Tap a bar to see that month.'}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: bars.length > 36 ? 1 : 2, height: 150 }}>
          {bars.map((r, i) => (
            <button key={r.m} onClick={() => setTip(tip === i ? null : i)} aria-label={`${when(r.m)}: ${fmt(r.bal)}`}
              style={{ flex: 1, minWidth: 0, height: '100%', border: 0, padding: 0, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2, opacity: tip != null && tip !== i ? 0.45 : 1 }}>
              <span style={{ display: 'block', height: `${(r.interest / max) * 100}%`, background: INTEREST, borderRadius: '4px 4px 0 0', minHeight: r.interest > 0 ? 2 : 0, flexShrink: 0 }} />
              <span style={{ display: 'block', height: `${(r.money / max) * 100}%`, background: MONEY, borderRadius: r.interest > 0 ? 0 : '4px 4px 0 0', flexShrink: 0 }} />
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-neutral-600)' }}><span>{when(byYear ? 12 : 1)}</span><span>{when(months)}</span></div>
      </div>
      <button onClick={() => setData(x => ({ investments: { ...x.investments, sim: { amt: '10000000', rate: '9.25', months: '12', deposit: '0' } } }))} style={{ alignSelf: 'center', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Reset to example</button>
    </div>
  );
}
