import { boxesOf, heldIn, isInnerBox } from '../lib/boxes';
import { ScreenBand } from '../ui/ScreenBand';
import { BandSeg, BandTop } from '../ui/BandTop';
import { useDesk } from '../ui/Desk';
import { debtsOf, isOpen } from '../lib/debts';
import { DebtRow } from './Debts';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useLongPress } from '../ui/longPress';
import { glyph } from '../ui/PocketIcons';
import { useApp, openSheet, setUI } from '../lib/store';
import { EyeIcon, EyeToggle } from '../ui/EyeToggle';
import { SwipeRow } from '../ui/SwipeRow';
import { RollingMoney } from '../ui/RollingMoney';
import { earnsInterest } from '../lib/interest';

const GREEN_TEXT = 'var(--money-in)';
import { LINE, ink, tint } from '../lib/constants';
import { acctTxns, fmt, initialOf, pctOf, plural } from '../lib/derive';
import { AcctBadge, ListCard } from '../ui/bits';
import * as I from '../ui/icons';
import { setData } from '../lib/store';
import { netWorth, investmentsValue, groupValue } from '../lib/networth';
import { Toggle } from '../ui/bits';
import { Blocks, FoldHead, useFolded, type Block } from '../ui/Blocks';
import { CardFace, cardInk } from '../ui/CardFace';
import type { AssetGroup } from '../lib/types';
import { shortDate, todayISO } from '../lib/dates';
import { cardDueLabel } from '../lib/cards';

export default function Accounts({ only }: { only?: string }) {
  const { data: d, ui } = useApp(), desk = useDesk();
  const [view, setView] = useState<'all' | 'cash' | 'cards' | 'owe'>('all');
  const nw = netWorth(d), inv = investmentsValue(d);
  const assets = nw.assets, debt = nw.debts;
  const parts = [
    { label: 'Accounts', value: nw.accounts },
    ...(nw.includeInvestments && nw.investments ? [{ label: 'Investments', value: nw.investments }] : []),
    ...nw.groups.filter(x => x.counted && x.value).map(x => ({ label: x.g.name, value: x.value })),
    ...(nw.includeOwed && nw.owedToMe ? [{ label: 'Owed to you', value: nw.owedToMe }] : []),
    ...(nw.homes ? [{ label: 'Your home', value: nw.homes }] : []),
    ...(nw.homeLoans ? [{ label: 'Home loan', value: -nw.homeLoans }] : []),
    ...(nw.cards ? [{ label: 'Cards', value: -nw.cards }] : []),
    ...(nw.iOwe ? [{ label: 'Debts', value: -nw.iOwe }] : [])
  ];
  // Boxes show inside their account (its page), not here; their money still counts in the totals.
  const cash = d.accounts.filter(a => a.type !== 'card' && !isInnerBox(d, a));
  // A box hidden with the eye (swipe it) stays out of its account's total, and so does goal money: it isn't to spend.
  const boxTotal = (id: string) => boxesOf(d, id).reduce((t, b) => t + (b.offSum ? 0 : b.bal - heldIn(d, b.id)), 0);
  const goalTotal = (id: string) => boxesOf(d, id).reduce((t, b) => t + heldIn(d, b.id), 0);
  const cards = d.accounts.filter(a => a.type === 'card');
  const { isFolded, toggle } = useFolded();
  // The "what counts" switches stay folded away until you tap the net worth box.
  const [nwOpen, setNwOpen] = useState(false);
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const hasOpts = inv.total > 0 || inv.stocksCount > 0 || inv.cdtCount > 0 || inv.fundCount > 0 || nw.owedToMe > 0.004 || nw.includeOwed;
  const pos = 'oklch(0.62 0.12 160)', neg = 'oklch(0.9 0.05 25)';

  const chips = parts.map(x => <span key={x.label} style={{ fontSize: 12, fontWeight: 600, padding: '5px 10px', borderRadius: 999, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-800)', whiteSpace: 'nowrap' }}>{x.label} {fmt(x.value)}</span>);
  // The switches for what counts in net worth.
  const opts = <>
        {(inv.total > 0 || inv.stocksCount > 0 || inv.cdtCount > 0 || inv.fundCount > 0) && (
          <div style={{ marginTop: 8, paddingTop: 12, borderTop: `1px solid ${LINE}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Include investments</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{nw.includeInvestments ? `Stocks, CDTs and funds (${fmt(inv.total)}) count in your net worth` : `Left out: net worth shows only accounts${nw.groups.some(x => x.counted) ? ' and your groups' : ''}`}</span>
            </span>
            <Toggle on={nw.includeInvestments} onChange={v => setData(x => ({ settings: { ...x.settings, excludeInvestments: !v || undefined } }))} label="Include investments in net worth" />
          </div>
        )}
        {(nw.owedToMe > 0.004 || nw.includeOwed) && (
          <div style={{ marginTop: 8, paddingTop: 12, borderTop: `1px solid ${LINE}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Include what people owe you</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{nw.includeOwed ? `The ${fmt(nw.owedToMe)} people owe you counts, as if they had already paid` : `Left out: the ${fmt(nw.owedToMe)} people owe you only counts once they pay`}</span>
            </span>
            <Toggle on={nw.includeOwed} onChange={v => setData(x => ({ settings: { ...x.settings, owedInNetWorth: v || undefined } }))} label="Include what people owe you in net worth" />
          </div>
        )}
  </>;

  const blocks: Block[] = [
        { id: 'networth', name: 'Net worth', desc: 'Total you have and owe', node: <>
      <div onClick={hasOpts ? () => setNwOpen(o => !o) : undefined} style={{ background: 'var(--surface)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 6, cursor: hasOpts ? 'pointer' : 'default' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>Net worth</span>
          {hasOpts && <button onClick={e => { e.stopPropagation(); setNwOpen(o => !o); }} aria-expanded={nwOpen} aria-label="What counts in net worth" style={{ display: 'flex', alignItems: 'center', gap: 4, border: 0, background: 'transparent', color: 'var(--color-neutral-600)', fontSize: 12, fontWeight: 600, padding: '4px 0 4px 10px', cursor: 'pointer' }}>
            What counts<span style={{ display: 'flex', transform: nwOpen ? 'rotate(90deg)' : 'none', transition: 'transform .25s cubic-bezier(.2,.8,.2,1)' }}><I.Chevron size={13} color="var(--color-neutral-500)" /></span>
          </button>}
        </div>
        <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05 }}><RollingMoney value={assets - debt} chip={false} /></span>
        <div style={{ marginTop: 12, height: 10, borderRadius: 999, background: neg, overflow: 'hidden' }}>
          <div style={{ height: 10, borderRadius: 999, width: pctOf(assets, assets + debt), background: pos }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 4, gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: pos }} />You have {fmt(assets)}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: neg }} />You owe {fmt(debt)}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {chips}
        </div>
        {hasOpts && <div className={nwOpen ? 'fold open' : 'fold'} onClick={e => e.stopPropagation()}><div>
        {opts}
        </div></div>}
      </div>
      </> },
        { id: 'cash', name: 'Debit and Cash', desc: 'Bank, savings and cash accounts', node: <>
      <FoldHead title="Debit and Cash" open={!isFolded('cash')} onToggle={() => toggle('cash')} summary={`${plural(cash.length, 'account')} · ${fmt(cash.filter(x => !x.notMine).reduce((a, x) => a + x.bal + boxTotal(x.id), 0))}`} />
      {!isFolded('cash') && <ListCard>
        {cash.map((a, i) => {
          // An account with boxes unfolds them under it on tap, and its big number is the account plus its boxes.
          const boxes = boxesOf(d, a.id), open = unfolded === a.id;
          const sub: CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', border: 0, background: 'transparent', color: 'var(--color-text)', cursor: 'pointer', textAlign: 'left', font: 'inherit' };
          return (
          <div key={a.id} style={{ borderBottom: `1px solid ${i === cash.length - 1 ? 'transparent' : LINE}` }}>
          <HoldRow id={a.id} onClick={() => (boxes.length ? setUnfolded(open ? null : a.id) : openSheet({ name: 'acct', id: a.id }))} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 0', cursor: 'pointer' }}>
            <AcctBadge bank={a.name} photo={a.photo} initial={initialOf(a.name)} size={42} radius={14} bg={tint(a.hue)} color={ink(a.hue)} fs={16} />
            {/* Name and balance on the first line; the second line runs under both, so "Checking · 22 transactions" fits on one line. */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{a.name}</span>
                <span style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(a.bal + boxTotal(a.id))}</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ minWidth: 0, fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${a.notMine ? 'Not yours' : a.kind} · ${plural(acctTxns(d, a.id).list.length, 'transaction')}`}</span>
                {earnsInterest(a) && <span style={{ fontSize: 11, fontWeight: 700, color: GREEN_TEXT, whiteSpace: 'nowrap' }}>{`+${fmt(a.earned || 0)} · ${String(a.rate).replace('.', ',')}%`}</span>}
              </span>
              {boxTotal(a.id) > 0.004 && <span style={{ fontSize: 12, fontWeight: 700, color: GREEN_TEXT }}>{`${fmt(boxTotal(a.id))} in ${plural(boxes.filter(b => !b.offSum && b.bal - heldIn(d, b.id) > 0.004).length, 'box', 'boxes')}`}</span>}
              {goalTotal(a.id) > 0.004 && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)' }}>{`${fmt(goalTotal(a.id))} apart for your goals`}</span>}
            </div>
            <span style={{ display: 'flex', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .25s cubic-bezier(.2,.8,.2,1)' }}><I.Chevron size={16} color="var(--color-neutral-400)" /></span>
          </HoldRow>
          {boxes.length > 0 && <div className={open ? 'fold open' : 'fold'}><div>
            <div style={{ margin: '0 0 12px 20px', paddingLeft: 12, borderLeft: `2px solid ${tint(a.hue)}`, display: 'flex', flexDirection: 'column' }}>
              <button onClick={() => openSheet({ name: 'acct', id: a.id })} style={sub}>
                <AcctBadge bank={a.name} photo={a.photo} initial={initialOf(a.name)} size={30} radius={10} bg={tint(a.hue)} color={ink(a.hue)} fs={13} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Available</span>
                  <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>What you can spend</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(a.bal)}</span>
                <I.Chevron size={14} color="var(--color-neutral-400)" />
              </button>
              {boxes.map(b => (
                <SwipeRow key={b.id} hide={{ hidden: !!b.offSum, toggle: () => setData(x => ({ accounts: x.accounts.map(y => (y.id === b.id ? { ...y, offSum: !y.offSum || undefined } : y)) })) }}>
                <button onClick={() => openSheet({ name: 'acct', id: b.id })} style={{ ...sub, borderTop: `1px solid ${LINE}`, opacity: b.offSum ? 0.5 : 1 }}>
                  <AcctBadge photo={b.photo} initial={initialOf(b.name)} size={30} radius={10} bg={tint(b.hue)} color={ink(b.hue)} fs={13} />
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
                    <span style={{ fontSize: 12, color: b.rate && !b.offSum ? GREEN_TEXT : 'var(--color-neutral-700)', fontWeight: b.rate && !b.offSum ? 700 : 400 }}>{b.offSum ? 'Not in the total' : heldIn(d, b.id) > 0.004 ? `${fmt(heldIn(d, b.id))} apart for your goals` : b.rate ? ((b.earned ?? 0) > 0.5 ? `${String(b.rate).replace('.', ',')}% E.A. · +${fmt(b.earned!)}` : `${String(b.rate).replace('.', ',')}% E.A.`) : 'No interest'}</span>
                  </span>
                  {b.offSum && <EyeIcon off size={15} />}
                  <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(b.bal)}</span>
                  <I.Chevron size={14} color="var(--color-neutral-400)" />
                </button>
                </SwipeRow>
              ))}
              <button onClick={() => openSheet({ name: 'newBox', acct: a.id })} style={{ ...sub, borderTop: `1px solid ${LINE}`, color: 'var(--brand)', fontSize: 14, fontWeight: 700 }}>
                <span style={{ width: 30, height: 30, borderRadius: 10, border: '2px dashed var(--color-neutral-300)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={14} /></span>
                New box
              </button>
            </div>
          </div></div>}
          </div>
          );
        })}
        {cash.length === 0 && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>No bank, savings or cash accounts yet.</div>}
      </ListCard>}
      </> },
        { id: 'cards', name: 'Credit cards', desc: 'Card balances and payments', node: <>
      <FoldHead title="Credit cards" open={!isFolded('cards')} onToggle={() => toggle('cards')} summary={`${plural(cards.length, 'card')} · ${fmt(cards.filter(x => !x.notMine).reduce((a, x) => a + x.bal, 0))} owed`} />
      {!isFolded('cards') && <WalletStack ids={cards.map(a => a.id)} render={(id, back) => {
        const a = cards.find(x => x.id === id)!, { btnBg, btnInk } = cardInk(a);
        return <HoldRow key={a.id} id={a.id}><CardFace a={{ ...a, due: cardDueLabel(d, a, todayISO()) }} onClick={back ?? (() => openSheet({ name: 'acct', id: a.id }))}
          action={<button onClick={e => { e.stopPropagation(); openSheet({ name: 'pay', id: a.id }); }} className="pr97" style={{ height: 36, padding: '0 16px', borderRadius: 999, border: 0, background: btnBg, color: btnInk, fontSize: 15, fontWeight: 700, cursor: 'pointer', textShadow: 'none' }}>Pay</button>} /></HoldRow>;
      }} />}
      </> },
        { id: 'investments', name: 'Investments', desc: 'Stocks and CDTs', node: <>
      <FoldHead title="Investments" open={!isFolded('investments')} onToggle={() => toggle('investments')} summary={fmt(inv.total)}
        right={<span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{nw.includeInvestments ? 'In net worth' : 'Not in net worth'}</span>} />
      {!isFolded('investments') && <InvestmentsCard inv={inv} />}
      </> },
        ...(d.groups ?? []).map(g => ({ id: `group:${g.id}`, name: `${g.emoji} ${g.name}`, desc: 'Your custom group', node: <GroupCard g={g} /> })),
      ];
  // Another screen shows just this one block (added from the block store).
  if (only) return <>{blocks.find(b => b.id === only)?.node}</>;

  // On the phone the net worth lives on the band, with a switch to look at just one part.
  const nwBlocks = desk ? blocks : blocks.filter(b => b.id !== 'networth'), v = desk || ui.editLayout === 'accounts' ? 'all' : view;
  const mine = cash.filter(a => !a.notMine).length, myCards = cards.filter(a => !a.notMine).length, owing = debtsOf(d).filter(x => x.dir === 'owe' && isOpen(x)), owe = nw.iOwe + nw.homeLoans;
  const top = { all: { l: 'Net worth', a: assets - debt, w: 'net worth' }, cash: { l: 'You have', a: nw.accounts, w: 'in accounts' }, cards: { l: 'You owe on cards', a: nw.cards, w: 'on cards' }, owe: { l: 'You owe in debts', a: owe, w: 'in debts' } }[v];
  const only1 = (id: string) => blocks.find(b => b.id === id)?.node;

  return (
    <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ScreenBand tab="accounts" meter={{ f: assets + debt > 0 ? assets / (assets + debt) : 0 }} pill={{ value: fmt(top.a), word: top.w }} />
      <div style={{ padding: '4px 4px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span className="band-title"><small>What you have and what you owe</small>Accounts</span>
        <div style={{ display: 'flex', gap: 8 }}>
        <EyeToggle size={38} />
        <button data-tour="invest" onClick={() => setUI({ page: 'investments' })} aria-label="Investments" className="hv-n200" style={{ width: 38, height: 38, borderRadius: 999, border: 0, background: 'var(--surface)', color: GREEN_TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
          <I.TrendUp size={17} />
        </button>
        <button data-tour="excel" onClick={() => openSheet({ name: 'export', acct: 'all' })} className="hv-n200" style={{ height: 38, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
          {/* It sits on the cobalt band, so a light mint green (a darker green disappears on the blue). */}
          <I.Download size={15} color="oklch(0.88 0.15 155)" />
          Excel
        </button>
        </div>
      </div>
      {!desk && <BandTop label={top.l} amount={<RollingMoney value={top.a} chip={false} />}
        nav={<BandSeg label="What to show" value={v} onChange={setView} options={[['all', 'All'], ['cash', 'Accounts'], ['cards', 'Cards'], ['owe', 'Debts']]} />}
        sub={v === 'all' ? <button onClick={() => setNwOpen(o => !o)} aria-expanded={nwOpen}>What counts<I.Chevron size={12} style={{ transform: nwOpen ? 'rotate(90deg)' : undefined, transition: 'transform .25s var(--ease-out)' }} /></button>
          : v === 'cash' ? `in ${plural(mine, 'account')}` : v === 'cards' ? `on ${plural(myCards, 'card')}` : owing.length === 1 ? `to ${owing[0].name}` : `in ${plural(owing.length, 'debt')}`}
        tiles={[{ label: 'You have', value: fmt(assets), onClick: () => setView('cash') }, { label: 'You owe', value: fmt(debt), onClick: () => setView(nw.cards >= owe ? 'cards' : 'owe') }]} />}
      {!desk && v === 'all' && nwOpen && <div className="nw-counts"><div>{chips}</div>{opts}</div>}
      {v !== 'all' ? <>
        {v === 'owe' ? owing.length ? <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px', display: 'flex', flexDirection: 'column' }}>{owing.map((x, i) => <DebtRow key={x.id} x={x} d={d} last={i === owing.length - 1} today={todayISO()} />)}</div> : <ListCard><div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>You don't owe anyone. Debts you add in Friends show up here.</div></ListCard>
          : only1(v)}
      </> : <Blocks page="accounts" title="Accounts" footer={<>
      <button data-tour="add-account" onClick={() => openSheet({ name: 'addAcct' })} className="hv-white" style={{ height: 54, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Add account or card
      </button>
      <button onClick={() => openSheet({ name: 'group', id: null })} className="hv-white" style={{ height: 54, marginTop: -4, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Create a group (home, car, other assets)
      </button>
      </>} blocks={nwBlocks} />}
    </div>
  );
}

/** Investments at a glance: stocks and CDTs. Tap to open the Investments page. */
function InvestmentsCard({ inv }: { inv: ReturnType<typeof investmentsValue> }) {
  const gainPct = inv.stocks - inv.stocksGain > 0 ? inv.stocksGain / (inv.stocks - inv.stocksGain) : 0;
  const row = (icon: string, title: string, sub: string, value: string, extra?: string, extraColor?: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' }}>
      <span style={{ width: 38, height: 38, borderRadius: 14, background: 'rgba(255,255,255,.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: 'none' }}>{glyph(icon)}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
        <span style={{ fontSize: 12, opacity: 0.75 }}>{sub}</span>
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap' }}>{value}</span>
        {extra && <span style={{ fontSize: 11, fontWeight: 700, color: extraColor, whiteSpace: 'nowrap' }}>{extra}</span>}
      </span>
    </div>
  );
  return (
    <div onClick={() => setUI({ page: 'investments' })} className="pr98" role="button" aria-label="Open investments"
      style={{ background: 'linear-gradient(135deg, #2c3a8f 0%, #1d2766 100%)', color: '#fff', borderRadius: 24, padding: '18px 20px 10px', cursor: 'pointer', transition: 'transform .15s', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, opacity: 0.8 }}>Total invested value</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700, opacity: 0.9 }}>Open <I.Chevron size={14} color="#fff" /></span>
      </div>
      <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', margin: '2px 0 6px' }}>{fmt(inv.total)}</span>
      <div style={{ borderTop: '1px solid rgba(255,255,255,.15)' }}>
        {row('pk:chart', 'Stocks & ETFs', inv.stocksCount ? plural(inv.stocksCount, 'holding') : 'Add your first buy', fmt(inv.stocks), inv.stocksCount ? `${inv.stocksGain >= 0 ? '+' : '−'}${fmt(Math.abs(inv.stocksGain))} · ${(gainPct * 100).toFixed(1).replace('.', ',')}%` : undefined, inv.stocksGain >= 0 ? '#9ff0c4' : '#ffb4b4')}
        <div style={{ height: 1, background: 'rgba(255,255,255,.12)' }} />
        {row('pk:bank', 'CDTs', inv.cdtCount ? plural(inv.cdtCount, 'active CDT') : 'Add a CDT', fmt(inv.cdts))}
        {row('pk:bars', 'Investment funds', inv.fundCount ? plural(inv.fundCount, 'fund') : 'Add a fund', fmt(inv.funds))}
      </div>
    </div>
  );
}

/** A custom group (Real estate, Vehicles…) with its items valued by hand. */
function GroupCard({ g }: { g: AssetGroup }) {
  const total = groupValue(g);
  const { isFolded, toggle } = useFolded(), key = `group:${g.id}`, open = !isFolded(key);
  return (
    <>
      <FoldHead title={`${g.emoji} ${g.name}`} open={open} onToggle={() => toggle(key)} summary={fmt(total)}
        right={<button onClick={() => openSheet({ name: 'group', id: g.id })} aria-label={`Edit ${g.name}`} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: 0, whiteSpace: 'nowrap' }}>
          {g.inNetWorth ? '' : 'Not in net worth · '}Edit
        </button>} />
      {open && (
      <div style={{ background: tint(g.hue), borderRadius: 24, padding: '16px 18px 6px', display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 13, color: ink(g.hue) }}>Total value</span>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: total < 0 ? 'var(--color-accent-700)' : ink(g.hue), marginBottom: 8 }}>{fmt(total)}</span>
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '2px 14px', marginBottom: 10 }}>
          {g.items.map((x, i) => (
            <div key={x.id} onClick={() => openSheet({ name: 'groupItem', group: g.id, id: x.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === g.items.length - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
              <span style={{ width: 36, height: 36, borderRadius: 14, background: x.debt ? 'var(--color-accent-100)' : tint(g.hue), color: x.debt ? 'var(--color-accent-700)' : ink(g.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 15, flex: 'none' }}>{x.debt ? '−' : initialOf(x.name)}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[x.note || (x.debt ? 'Debt' : 'Asset'), shortDate(x.updated)].join(' · ')}</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: x.debt ? 'var(--color-accent-700)' : 'var(--color-text)' }}>{x.debt ? '−' : ''}{fmt(x.value)}</span>
            </div>
          ))}
          <button onClick={() => openSheet({ name: 'groupItem', group: g.id, id: null })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', border: 0, borderTop: g.items.length ? `1px solid ${LINE}` : 0, background: 'transparent', cursor: 'pointer', color: ink(g.hue), fontSize: 15, fontWeight: 700, textAlign: 'left' }}>
            <span style={{ width: 36, height: 36, borderRadius: 14, border: `2px dashed ${ink(g.hue)}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', opacity: 0.7 }}><I.Plus size={16} /></span>
            Add {g.items.length ? 'another' : 'an'} item
          </button>
        </div>
      </div>
      )}
    </>
  );
}

/**
 * Credit cards stacked like Apple Wallet: the cards behind show only their top strip, the front one shows whole.
 * A tap on the strips spreads every card out; a tap on one then brings it to the front and closes the stack.
 * Closed, a tap on the front card opens it.
 */
const PEEK = 66, SPREAD = 150, EASE = 'cubic-bezier(.32,.72,0,1)';
function WalletStack({ ids, render }: { ids: string[]; render: (id: string, tap?: () => void) => ReactNode }) {
  const { data: d } = useApp();
  const [open, setOpen] = useState(false);
  // While a card changes place the heights jump to their end and each card glides there instead (see bring).
  const [glide, setGlide] = useState(false);
  const refs = useRef(new Map<string, HTMLDivElement>());
  const saved = d.settings.walletFront, front = saved && ids.includes(saved) ? saved : ids[0];
  if (ids.length < 2) return <>{ids.map(id => render(id))}</>;
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keep = (id: string) => setData(x => ({ settings: { ...x.settings, walletFront: id } }));
  // Like Wallet: note where every card is, put them in their new places at once, then slide each from where it was.
  const bring = (id: string) => {
    if (still()) { keep(id); setOpen(false); return; }
    const before = new Map([...refs.current].map(([k, el]) => [k, el.getBoundingClientRect().top]));
    flushSync(() => { setGlide(true); keep(id); setOpen(false); });
    refs.current.forEach((el, k) => {
      const dy = (before.get(k) ?? 0) - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 560, easing: EASE });
    });
    requestAnimationFrame(() => setGlide(false));
  };
  return <div style={{ display: 'flex', flexDirection: 'column' }}>
    {[...ids.filter(id => id !== front), front].map((id, i, all) => {
      const back = i < all.length - 1;
      return <div key={id} ref={el => { if (el) refs.current.set(id, el); else refs.current.delete(id); }} style={{ position: 'relative', height: back ? (open ? SPREAD : PEEK) : undefined, transition: still() || glide ? undefined : `height .5s ${EASE}`, zIndex: i, borderRadius: 18, boxShadow: i ? '0 -4px 14px rgba(10,14,30,.14)' : undefined } as CSSProperties}>
        {render(id, back ? (open ? () => bring(id) : () => setOpen(true)) : open ? () => setOpen(false) : undefined)}
      </div>;
    })}
  </div>;
}

/** An account you can tap to open, or press and hold (right-click on a computer) for quick actions. */
function HoldRow({ id, onClick, style, children }: { id: string; onClick?: () => void; style?: CSSProperties; children: ReactNode }) {
  const { style: noSelect, ...press } = useLongPress(() => openSheet({ name: 'acctActions', id }));
  return <div {...press} onClick={onClick} style={{ ...noSelect, ...style }}>{children}</div>;
}
