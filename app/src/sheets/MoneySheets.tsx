import { Fit } from '../ui/Fit';
import { useEffect, useRef, useState } from 'react';
import { glyph } from '../ui/PocketIcons';
import { cardCycle, fixBalance, payDayOf } from '../lib/cards';
import { linkCard } from '../lib/quickadd';
import { CardFace } from '../ui/CardFace';
import { requestCrop } from '../ui/Cropper';
import { HuePicker } from '../ui/HuePicker';
import { useApp, setData, openSheet, closeSheet, flash, setUI } from '../lib/store';
import { ACCT_KIND, ACCT_TYPE_LABEL, HUES, LINE, RED, TEXT, glassOn, ink, tint, vivid, lively } from '../lib/constants';
import { inCur, ownCur, rateOf } from '../lib/acctCur';
import { CURRENCIES, CURRENCY_LIST, codeOf, type CurrencyCode } from '../lib/currency';
import { refreshUsdRate } from '../lib/invest';
import { acctTxns, curCode, editedBalance, fmt, fmtAcct, fmtIn, ownTxns, symbolIn, initialOf, isCOP, num, pctOf, plural, roundAmt, uid, rateUnit, yearRate } from '../lib/derive';
import { allMonths, downloadCSV, exportData } from '../lib/exportData';
import { monthLabel, shortDate, todayISO } from '../lib/dates';
import { pickPhoto } from '../lib/photo';
import { findLogo, siteHost } from '../lib/logo';
import { dayGain, earnsInterest, perDay } from '../lib/interest';
import { expenseDebts, owedLine } from '../lib/friendSplit';
import type { Account, AcctType } from '../lib/types';
import type { CSSProperties, ReactNode } from 'react';
import { addTransfer, isTransfer } from '../lib/transfer';
import { AcctBadge, Fill, Bar, BigAmount, FieldLabel, GhostDanger, PrimaryBtn, Segmented, SmallAmount, Toggle, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import { BoxActions, BoxesSection } from './BoxSheets';
import { canHoldBoxes, canUndoMove, deleteAccount, heldIn, payable, undoMove } from '../lib/boxes';
import * as I from '../ui/icons';
import { CARD_ART, isCardArt } from '../ui/cardArt';
import { MoneyInput } from '../ui/MoneyInput';

const TYPES = Object.entries(ACCT_TYPE_LABEL) as [AcctType, string][];
const GREEN_TEXT = 'var(--money-in)';

/* ---------------- Excel export ---------------- */
export function ExportSheet({ acct }: { acct: string }) {
  const { data: d } = useApp();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [acctId, setAcctId] = useState(acct);
  const [busy, setBusy] = useState(false);
  const x = exportData(d, month, acctId);
  const byCat: Record<string, number> = {};
  x.details.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + r.amount; });
  const tot = x.details.reduce((a, r) => a + r.amount, 0);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const sheets = ['For AI', 'Summary', 'Details', 'Card payments'].concat(x.statement ? ['Statement'] : []);
  const chip = (on: boolean) => ({ background: on ? TEXT : 'var(--surface)', color: on ? 'var(--on-text)' : TEXT });

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const mod = await import('../lib/xlsx');
      mod.downloadWorkbook(x);
      flash('Excel downloaded · ' + monthLabel(month));
    } catch (err) {
      console.warn('Excel export failed, falling back to CSV', err);
      downloadCSV(x);
      flash('Downloaded as CSV (opens in Excel)');
    }
    setBusy(false); closeSheet();
  };

  return (
    <SheetFrame title="Download Excel">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <FieldLabel m="6px 4px 8px">Month</FieldLabel>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[...allMonths(d).reverse(), 'all'].map(m => (
            <button key={m} onClick={() => setMonth(m)} style={{ height: 38, padding: '0 15px', borderRadius: 999, border: 0, ...chip(m === month), fontSize: 15, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease' }}>{monthLabel(m)}</button>
          ))}
        </div>
        <FieldLabel>Accounts</FieldLabel>
        <div className="noscroll" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {[{ id: 'all', name: 'All accounts' }, ...d.accounts].map(a => (
            <button key={a.id} onClick={() => setAcctId(a.id)} style={{ flex: 'none', height: 36, padding: '0 14px', borderRadius: 999, border: 0, ...chip(a.id === acctId), fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease' }}>{a.name}</button>
          ))}
        </div>
        <div style={{ marginTop: 16, background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 15, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{plural(x.details.length, 'expense')}</span>
            <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{fmt(tot)}</span>
          </div>
          {cats.map(([n, v]) => (
            <div key={n} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 8 }}><span className="chip1">{n}</span><span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(v)}</span></div>
              <Bar h={6} pct={pctOf(v, tot)} track="var(--color-neutral-200)" fill="oklch(0.68 0.12 150)" ease="0s" />
            </div>
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 10, borderTop: '1px solid var(--color-neutral-200)', fontSize: 12, color: 'var(--color-neutral-700)' }}>
            <span>{plural(x.payments.length, 'card payment')} on a separate sheet</span>
            <span>Sheets: {sheets.join(' · ')}</span>
          </div>
        </div>
        <PrimaryBtn onClick={download} mt={16} bg="oklch(0.5 0.12 150)" hover="hv-green">
          <I.Download size={18} />{busy ? 'Preparing file…' : 'Download Excel'}
        </PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/** A card's billing cycle in plain words: what's due and by when, the minimum, and what waits for the next statement. */
function CardCycleBox({ a }: { a: Account }) {
  const { data: d } = useApp();
  const today = todayISO(), cy = cardCycle(d, a, today);
  if (!cy.due) return (
    <button onClick={() => openSheet({ name: 'editAcct', id: a.id })} className="hv-n100" style={{ marginTop: 12, border: 0, background: 'var(--surface)', borderRadius: 24, padding: '12px 16px', color: 'var(--color-neutral-700)', fontSize: 13, lineHeight: 1.45, textAlign: 'left', cursor: 'pointer' }}>Add the card's cutoff day and pay-by day to see what's due each month.</button>
  );
  const line = (label: string, value: string, sub?: string, color?: string) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '9px 0' }}>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
        {sub && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span>}
      </span>
      <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color }}>{value}</span>
    </div>
  );
  const nothing = cy.cycle && cy.statement <= 0.004;
  return (
    <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
      {nothing
        ? line('Nothing to pay this cycle', fmt(0), cy.due ? `Next payment by ${shortDate(cy.due)}` : undefined, 'var(--money-in)')
        : line(cy.overdue ? 'Minimum payment, overdue' : 'Minimum payment', fmt(cy.statement), cy.due ? (cy.overdue ? `It was due ${shortDate(cy.due)}` : `Pay by ${shortDate(cy.due)}`) : undefined, cy.overdue ? RED : undefined)}
      {cy.cycle && !nothing && cy.lastCut && <span style={{ display: 'block', padding: '0 0 9px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`What you bought up to the cutoff on ${shortDate(cy.lastCut)}, minus what you've paid since.`}</span>}
      {cy.cycle && <div style={{ borderTop: `1px solid ${LINE}` }}>{line('After the cutoff', fmt(cy.later), cy.nextCut ? `Goes on the next statement · cutoff ${shortDate(cy.nextCut)}` : undefined)}</div>}
    </div>
  );
}

/* ---------------- Account detail + history ---------------- */
export function AcctSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const a = d.accounts.find(x => x.id === id);
  if (!a) return null;
  const { list: raw, card } = acctTxns(d, id), list = ownTxns(d, a, raw), own = ownCur(d, a), money = (n: number) => (own ? fmtIn(n, own, true) : fmt(n));
  const k = ink(a.hue), lim = a.limit || 0;
  const mTotals: Record<string, number> = {};
  list.forEach(t => { if (t.kind === 'expense') mTotals[t.date.slice(0, 7)] = (mTotals[t.date.slice(0, 7)] || 0) + Math.abs(t.show); });
  const setPhoto = (p: string) => setData(x => ({ accounts: x.accounts.map(y => (y.id === id ? { ...y, photo: p } : y)) }));
  const shown = list.slice(0, 300);

  return (
    <SheetFrame title={a.name}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="glow" style={{ ...lively(a.hue), borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={() => pickPhoto().then(p => p && setPhoto(p))} aria-label="Change photo" style={{ border: 0, padding: 0, cursor: 'pointer', background: 'transparent', borderRadius: 14 }}>
              <AcctBadge photo={a.photo} initial={initialOf(a.name)} size={56} radius={18} bg={glassOn(a.hue)} color={k} fs={20} />
            </button>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: k }}>{a.kind}</span>
              <span style={{ fontSize: 13, color: k, whiteSpace: 'nowrap' }}>{card ? 'Balance owed' : 'Current balance'}</span>
            </div>
          </div>
          <span style={{ marginTop: 10, fontSize: 'min(34px, 9.5vw)', fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05, color: k }}><Fit t={fmtAcct(a)} /></span>
          {own && <span style={{ fontSize: 13, color: k }}>{`≈ ${fmt(a.bal)} · 1 ${own} = ${fmt(a.fx!.rate)}`}</span>}
          {earnsInterest(a) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: GREEN_TEXT, background: glassOn(a.hue), padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>+{fmtAcct(a, a.earned || 0)} earned</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: k, background: glassOn(a.hue), padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>{yearRate(a.rate)} · +{fmtAcct(a, perDay(a))} a day</span>
            </div>
          )}
          {card && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
              <Bar pct={pctOf(a.bal, lim)} track={glassOn(a.hue)} fill={k} ease="0s" />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 8px', fontSize: 12, color: k }}><span style={{ whiteSpace: 'nowrap' }}>Limit {fmtAcct(a, lim)}</span><span style={{ whiteSpace: 'nowrap' }}>{fmtAcct(a, lim - a.bal)} available</span></div>
            </div>
          )}
        </div>
        {card && <CardCycleBox a={a} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, marginTop: 12 }}>
          <button onClick={() => openSheet({ name: 'editAcct', id })} className="hv-n200" style={{ height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <I.Pencil size={16} />Edit
          </button>
          <button onClick={() => openSheet({ name: 'export', acct: id })} className="hv-green2" style={{ height: 50, borderRadius: 999, border: 0, background: 'oklch(0.94 0.05 150)', color: 'oklch(0.38 0.1 150)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <I.Download size={16} />Excel
          </button>
        </div>
        <button onClick={() => openSheet({ name: 'adjust', id })} className="hv-n200" style={{ marginTop: 8, height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><I.Swap size={16} />Adjust balance</button>
        {card && <PrimaryBtn onClick={() => openSheet({ name: 'pay', id })} mt={8} h={50} fs={15}>Pay card</PrimaryBtn>}
        {a.box && <BoxActions box={a} />}
        {canHoldBoxes(a) && <BoxesSection a={a} />}
        {!a.box && d.accounts.length > 1 && <button onClick={() => openSheet({ name: 'transfer', from: id })} className="hv-n200" style={{ marginTop: 8, height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Move money</button>}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '18px 4px 8px' }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>History</span>
          <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{plural(list.length, 'transaction')}</span>
        </div>
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
          {shown.map((t, i) => {
            const mk = t.date.slice(0, 7), header = i === 0 || shown[i - 1].date.slice(0, 7) !== mk;
            return (
              <div key={t.kind + t.ts + i}>
                {header && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 8px', alignItems: 'baseline', padding: '14px 0 6px', borderBottom: '1px solid var(--color-neutral-200)' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{monthLabel(mk)}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>Spent {money(mTotals[mk] || 0)}</span>
                  </div>
                )}
                {(() => {
                  const row = (
                <div onClick={() => { if (t.debt) openSheet({ name: 'debt', id: t.debt }); else if (t.kind !== 'payment') openSheet({ name: 'txn', kind: t.kind, id: t.id, back: { name: 'acct', id } }); else if (d.payments.some(p => p.id === t.id && isTransfer(p))) openSheet({ name: 'transfer', id: t.id }); }} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === shown.length - 1 ? 'transparent' : LINE}`, cursor: t.kind === 'payment' ? 'default' : 'pointer' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: tint(t.hue), position: 'relative', overflow: 'hidden', color: ink(t.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 15, flex: 'none' }}>{t.icon != null ? glyph(t.icon) : (t.pocket || t.note).charAt(0).toUpperCase()}<Fill src={t.photoBg} /></div>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{t.note}</span>
                    <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[shortDate(t.date), t.pocket, t.fx].filter(Boolean).join(' · ')}</span>
                    {t.tags.length > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent-700)' }}>{t.tags.map(x => '#' + x).join('  ')}</span>}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: t.show > 0 ? GREEN_TEXT : TEXT }}>{(t.show > 0 ? '+' : '−') + money(Math.abs(t.show) + (t.cb || 0) + (t.lent || 0))}</span>
                    {!!t.lent && <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>{owedLine(expenseDebts(d, t.id))}</span>}
                    {!!t.cb && <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>{'+ ' + money(t.cb)}</span>}
                    <span style={{ fontSize: 12, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>{(card ? 'Owed ' : 'Bal. ') + money(t.after)}</span>
                  </div>
                </div>
                  );
                  // Expenses and incomes (not card payments, debts or interest) can be swiped for Edit / Delete.
                  return !t.debt && (t.kind === 'expense' || (t.kind === 'income' && !d.incomes.find(x => x.id === t.id)?.interest))
                    ? <SwipeRow kind={t.kind} id={t.id} back={{ name: 'acct', id }}>{row}</SwipeRow> : row;
                })()}
              </div>
            );
          })}
          {list.length === 0 && <div style={{ padding: '16px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>No transactions on this account yet.</div>}
          {list.length > shown.length && <div style={{ padding: '14px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>Showing the latest {shown.length}. Download Excel for the full history.</div>}
        </div>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Account form (edit + add) ---------------- */
/** Interest settings from the form; turning a rate on starts counting from today. */
function rateFields(prev: { rate?: number; accruedTo?: string; earned?: number } | null, f: { type: AcctType; rate: string }) {
  const r = f.type === 'bank' || f.type === 'savings' ? num(f.rate) : 0;
  if (!(r > 0)) return { rate: undefined, accruedTo: undefined };
  return { rate: r, accruedTo: prev?.rate ? prev.accruedTo : todayISO(), earned: prev?.earned ?? 0 };
}

/** A day of the month typed by hand: digits only, 1 to 31. */
const dayText = (v: string) => { const n = Number(v.replace(/\D/g, '').slice(0, 2)); return n ? String(Math.min(31, n)) : ''; };
/** The card's cycle fields from the form: days of the month (empty ones are left out). */
const cycleFields = (f: { cutDay?: string; payDay?: string; due: string }) => ({
  cutDay: num(f.cutDay) || undefined, payDay: num(f.payDay) || undefined, minPay: undefined,
  // The old free-text date is only kept while no pay-by day has been typed.
  due: num(f.payDay) ? undefined : f.due.trim() || undefined
});
/** A card's cashback from the form: 0% means none. */
const cashbackFields = (f: { cashback?: { pct: string; all: boolean } }) =>
  ({ cashback: f.cashback && num(f.cashback.pct) > 0 ? { pct: num(f.cashback.pct), all: f.cashback.all } : undefined });

function AcctForm({ title, initial, isNew, onSave, onDelete }: {
  title: string;
  initial: { cur: CurrencyCode; box?: string; name: string; type: AcctType; bal: string; limit: string; due: string; cutDay?: string; payDay?: string; photo: string | null; hue: number; rate: string; cardImg?: string | null; cardText?: 'light' | 'dark'; notMine?: boolean; cashback?: { pct: string; all: boolean } };
  isNew: boolean; onSave: (v: typeof initial) => void; onDelete?: () => void;
}) {
  const [f, setF] = useState(initial);
  const [confirmDel, setConfirmDel] = useState(false);
  // The bank's website: its logo becomes the account's photo.
  const [site, setSite] = useState('');
  const [logo, setLogo] = useState<'idle' | 'busy' | 'none'>('idle');
  const getLogo = () => {
    if (!siteHost(site) || logo === 'busy') return;
    setLogo('busy');
    findLogo(site).then(u => { if (u) { setF(x => ({ ...x, photo: u })); setSite(''); } setLogo(u ? 'idle' : 'none'); });
  };
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const { data: d } = useApp(), app = codeOf(d.settings.currency), code = f.cur === app ? undefined : f.cur, rate = rateOf(d, f.cur);
  useEffect(() => { if (code) void refreshUsdRate(false, code); }, [code]);
  // Another currency: a new account keeps the number typed; one that already has money is converted, so your total stays the same.
  const setCur = (cur: CurrencyCode) => setF(x => {
    const k = isNew ? 1 : rateOf(d, x.cur) / rateOf(d, cur), to = (v: string) => (v && k !== 1 ? String(Math.round(num(v) * k * 100) / 100) : v);
    return cur === initial.cur ? { ...x, cur, ...(isNew ? {} : { bal: initial.bal, limit: initial.limit }) } : { ...x, cur, bal: to(x.bal), limit: to(x.limit) };
  });
  const isCard = f.type === 'card';
  const cant = !f.name.trim() || (isCard && !(num(f.limit) > 0));
  const namePh = { bank: 'Davivienda', savings: 'Emergency savings', cash: 'Wallet', card: 'Visa Platinum' }[f.type];
  return (
    <SheetFrame title={title} action={{ label: isNew ? 'Add' : 'Save', onClick: () => onSave(f), disabled: cant }}>
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <FieldLabel m={isNew ? '10px 4px 6px' : '0 4px 6px'}>Name</FieldLabel>
      <input value={f.name} placeholder={namePh} onChange={e => set('name')(e.target.value)} style={textInput} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'var(--surface)', borderRadius: 24, padding: 14, marginTop: 14 }}>
        <AcctBadge photo={f.photo} initial={initialOf(f.name)} size={64} radius={20} bg={tint(f.hue)} color={ink(f.hue)} fs={24} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
          <button onClick={() => pickPhoto().then(p => p && setF(x => ({ ...x, photo: p })))} style={{ height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{f.photo ? 'Change photo' : 'Add photo'}</button>
          {f.photo && <button onClick={() => setF(x => ({ ...x, photo: null }))} style={{ padding: '0 4px', border: 0, background: 'transparent', color: 'var(--color-accent-700)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Remove photo</button>}
        </div>
      </div>
      <FieldLabel m="12px 4px 6px">Or use the logo from the bank's website</FieldLabel>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={site} placeholder="davivienda.com" aria-label="Bank website" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
          onChange={e => { setSite(e.target.value); setLogo('idle'); }} onKeyDown={e => { if (e.key === 'Enter') getLogo(); }} style={{ ...textInput, flex: 1, fontSize: 15 }} />
        <button onClick={getLogo} disabled={!siteHost(site) || logo === 'busy'} className="pr97" style={{ flex: 'none', padding: '0 16px', borderRadius: 14, border: 0, background: siteHost(site) ? TEXT : 'var(--color-neutral-200)', color: siteHost(site) ? 'var(--on-text)' : 'var(--color-neutral-500)', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: logo === 'busy' ? 0.6 : 1 }}>
          {logo === 'busy' ? 'Looking…' : 'Get logo'}
        </button>
      </div>
      {logo === 'none' && <span role="status" style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>No logo found for that website. Check the address, or add a photo instead.</span>}
      <Segmented items={TYPES} value={f.type} onPick={t => setF(x => ({ ...x, type: t }))} h={isNew ? 40 : 38} />
      <FieldLabel m="14px 4px 6px">{isCard ? 'Balance owed' : 'Current balance'}</FieldLabel>
      <SmallAmount code={code} value={f.bal} onChange={set('bal')} />
      {!initial.box && <>
        <FieldLabel m="14px 4px 6px">Currency</FieldLabel>
        <select aria-label="Currency of this account" value={f.cur} onChange={e => setCur(e.target.value as CurrencyCode)} style={{ ...textInput, height: 52, padding: '0 18px', fontWeight: 600 }}>
          {[app, ...CURRENCY_LIST.filter(k => k !== app)].map(k => <option key={k} value={k}>{`${CURRENCIES[k].flag} ${k} · ${CURRENCIES[k].name}`}</option>)}
        </select>
        {code && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{`In your totals: ≈ ${fmt(num(f.bal) * rate)} (1 ${code} = ${fmt(rate)}).`}</span>}
      </>}
      {isCard && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, gridColumn: '1 / -1' }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Credit limit</span>
            <MoneyInput code={code} value={f.limit} onChange={set('limit')} style={{ ...textInput, fontWeight: 600 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Cutoff day</span>
            <input type="text" inputMode="numeric" placeholder="25" aria-label="Cutoff day" value={f.cutDay ?? ''} onChange={e => set('cutDay')(dayText(e.target.value))} style={{ ...textInput, fontWeight: 600 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Pay-by day</span>
            <input type="text" inputMode="numeric" placeholder="10" aria-label="Pay-by day" value={f.payDay ?? ''} onChange={e => set('payDay')(dayText(e.target.value))} style={{ ...textInput, fontWeight: 600 }} />
          </div>
          <span style={{ gridColumn: '1 / -1', margin: '0 4px', fontSize: 12, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>
            {num(f.cutDay) && num(f.payDay) ? `Your billing cycle ends on day ${num(f.cutDay)} of each month (fecha de corte) and you pay by day ${num(f.payDay)}. Your minimum payment is worked out from what you buy up to the cutoff; what you buy after it is paid the month after.` : 'The cutoff day is when your billing cycle ends (fecha de corte); the pay-by day is your payment deadline. Both are days of the month, like 25 and 10.'}
          </span>
        </div>
      )}
      {isCard && (
        <>
          <FieldLabel m="16px 4px 6px">Card design</FieldLabel>
          <CardFace a={{ name: f.name || namePh, hue: f.hue, photo: f.photo, cardImg: f.cardImg, cardText: f.cardText, ...(code ? { fx: { cur: code, bal: num(f.bal), limit: num(f.limit), rate } } : {}), bal: num(f.bal) * rate, limit: num(f.limit) * rate, due: f.due }} />
          <div className="card-art" role="group" aria-label="Card design">
            {CARD_ART.map(([name, img, text]) => <button key={name} aria-pressed={f.cardImg === img} onClick={() => setF(x => ({ ...x, cardImg: img, cardText: text ?? 'light' }))}><img src={img} alt="" /><span>{name}</span></button>)}
            <button aria-pressed={!!f.cardImg && !isCardArt(f.cardImg)} onClick={() => pickPhoto({ card: true }).then(p => p && setF(x => ({ ...x, cardImg: p })))}>{f.cardImg && !isCardArt(f.cardImg) ? <img src={f.cardImg} alt="" /> : <i><I.Image size={18} /></i>}<span>Your photo</span></button>
            <button aria-pressed={!f.cardImg} onClick={() => setF(x => ({ ...x, cardImg: null }))}><i className="glow" style={{ backgroundColor: vivid(f.hue) }} /><span>Just color</span></button>
          </div>
          {f.cardImg && !isCardArt(f.cardImg) && <button onClick={() => requestCrop(f.cardImg!, { card: true }).then(p => p && setF(x => ({ ...x, cardImg: p })))} className="hv-n300" style={{ alignSelf: 'flex-start', marginTop: 10, height: 40, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Adjust the photo</button>}
          {f.cardImg ? <>
            <span style={{ margin: '12px 4px 6px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Text on the card</span>
            <Segmented items={[['light', 'White'], ['dark', 'Dark']]} value={f.cardText ?? 'light'} onPick={v => setF(x => ({ ...x, cardText: v as 'light' | 'dark' }))} mt={0} />
          </> : null}
        </>
      )}
      {/* Interest lives in boxes now; a box, or an account that already earned before, keeps the field. */}
      {(f.type === 'bank' || f.type === 'savings') && (initial.box || num(initial.rate) > 0) && (
        <>
          <FieldLabel m="14px 4px 6px">{isCOP() ? 'Annual return (% E.A.)' : 'Annual return'}</FieldLabel>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface)', borderRadius: 14, padding: '13px 18px' }}>
            <input type="text" inputMode="decimal" placeholder="0" value={f.rate} onChange={e => set('rate')(e.target.value.replace(/[^\d.,]/g, ''))}
              style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{rateUnit()}</span>
          </div>
          <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>
            {num(f.rate) > 0 ? `${isCOP() ? 'Like a Cajita: interest' : 'Interest'} is added every day. ${(code ? (n: number) => fmtIn(n, code, true) : fmt)(dayGain(num(f.bal), num(f.rate), todayISO(), isCOP()))} a day on this balance.` : 'Leave at 0 if this account earns no interest.'}
          </span>
        </>
      )}
      {isCard && (
        <div style={{ marginTop: 14, background: 'var(--surface)', borderRadius: 24, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>This card gives cashback</span>
              <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>It gives back a % of what you buy.</span>
            </div>
            <Toggle on={!!f.cashback} onChange={v => setF(x => ({ ...x, cashback: v ? { pct: '', all: true } : undefined }))} label="This card gives cashback" />
          </div>
          {f.cashback && <>
            <Segmented items={[['all', 'Every purchase'], ['some', 'Some purchases']]} value={f.cashback.all ? 'all' : 'some'} onPick={v => setF(x => ({ ...x, cashback: { ...x.cashback!, all: v === 'all' } }))} mt={0} />
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '11px 16px' }}>
              <input type="text" inputMode="decimal" placeholder="1" aria-label="Cashback %" value={f.cashback.pct} onChange={e => setF(x => ({ ...x, cashback: { ...x.cashback!, pct: e.target.value.replace(/[^\d.,]/g, '') } }))}
                style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
              <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>% back</span>
            </div>
            <span style={{ margin: '0 4px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{f.cashback.all ? 'Taken off every expense you add with this card.' : 'When you add an expense with this card, we ask if it had cashback.'} The cashback is taken off the purchase price.</span>
          </>}
        </div>
      )}
      <div style={{ marginTop: 14, background: 'var(--surface)', borderRadius: 24, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{isCard ? "This card isn't mine" : "This account isn't mine"}</span>
          <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{isCard ? "For a card you use but someone else owns. What you owe on it isn't in your net worth, and what you pay with it isn't counted as your spending or taken from your pockets." : "For an account you use but someone else owns. Its balance isn't in your net worth, and what you pay with it isn't counted as your spending or taken from your pockets."}</span>
        </div>
        <Toggle on={!!f.notMine} onChange={v => setF(x => ({ ...x, notMine: v || undefined }))} label={isCard ? "This card isn't mine" : "This account isn't mine"} />
      </div>
      <FieldLabel m="14px 4px 6px">Color</FieldLabel>
      <HuePicker value={f.hue} onChange={h => setF(x => ({ ...x, hue: h }))} label="Account color" />
      {onDelete && <GhostDanger onClick={() => (confirmDel ? onDelete() : setConfirmDel(true))}>{confirmDel ? 'Tap again to delete' : 'Delete account'}</GhostDanger>}
    </div>
    </SheetFrame>
  );
}

export function EditAcctSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const a = d.accounts.find(x => x.id === id);
  if (!a) return null;
  return (
    <>
      <AcctForm title="Edit account" isNew={false}
        initial={{ cur: a.fx?.cur ?? curCode(), box: a.box, name: a.name, type: a.type, bal: String(a.fx ? Math.round(a.fx.bal * 100) / 100 : roundAmt(a.bal)), limit: String((a.fx ? a.fx.limit : a.limit) || ''), due: a.due || '', cutDay: a.cutDay ? String(a.cutDay) : '', payDay: payDayOf(a) ? String(payDayOf(a)) : '', photo: a.photo || null, hue: a.hue, rate: a.rate ? String(a.rate) : '', cardImg: a.cardImg ?? null, cardText: a.cardText, notMine: a.notMine, cashback: a.cashback?.pct ? { pct: String(a.cashback.pct), all: a.cashback.all } : undefined }}
        onSave={f => {
          const card = f.type === 'card';
          // In its own currency, what's typed is what it really has; its boxes follow it to the new currency with the same money.
          const other = f.cur !== curCode(), lim = card ? num(f.limit) : undefined;
          const typed = (x: typeof d, y: Account): Account => {
            if (!other) return { ...fixBalance(y, editedBalance(num(f.bal), y.bal), todayISO()), fx: undefined, limit: lim };
            const had = y.fx?.cur === f.cur ? y.fx.bal : undefined, now = inCur(x, y, f.cur, { bal: had !== undefined && Math.round(had * 100) / 100 === num(f.bal) ? had : num(f.bal), limit: lim });
            return { ...fixBalance(y, now.bal, todayISO()), fx: now.fx, limit: now.limit };
          };
          const boxTo = (x: typeof d, y: Account) => (y.box !== id || (y.fx?.cur ?? curCode()) === f.cur ? y : inCur(x, y, f.cur, { bal: other ? y.bal / rateOf(x, f.cur) : y.bal }));
          setData(x => ({ accounts: x.accounts.map(y => (y.id === id ? { ...typed(x, y), name: f.name.trim(), type: f.type, kind: ACCT_KIND[f.type], ...(card ? cycleFields(f) : { cutDay: undefined, payDay: undefined, minPay: undefined, due: undefined }), photo: f.photo, hue: f.hue, cardImg: card ? f.cardImg : undefined, cardText: card && f.cardImg ? f.cardText : undefined, notMine: f.notMine || undefined, ...(card ? cashbackFields(f) : { cashback: undefined }), ...rateFields(y, f) } : boxTo(x, y))) }));
          openSheet({ name: 'acct', id }); flash('Account updated');
        }}
        onDelete={() => {
          setData(x => deleteAccount(x, id));
          setUI(u => ({ sheet: null, lastAdd: { ...u.lastAdd, acct: u.lastAdd.acct === id ? '' : u.lastAdd.acct } }));
          flash(`${a.name} deleted`);
        }} />
    </>
  );
}

/** New account. From an Apple Pay card nobody knew yet: starts with the card's name, and the card is linked to it on save. */
export function AddAcctSheet({ name0, type0, linkCard: wallet }: { name0?: string; type0?: AcctType; linkCard?: string } = {}) {
  const { data: d } = useApp();
  return (
    <>
      <AcctForm title="New account" isNew initial={{ cur: curCode(), name: name0 ?? '', type: type0 ?? 'bank', bal: '', limit: '', due: '', photo: null, hue: HUES[d.accounts.length % HUES.length], rate: '' }}
        onSave={f => {
          const card = f.type === 'card';
          const a = { id: uid('x'), name: f.name.trim(), kind: ACCT_KIND[f.type], type: f.type, bal: roundAmt(num(f.bal)), hue: f.hue, photo: f.photo, ...(card && f.cardImg ? { cardImg: f.cardImg, cardText: f.cardText } : {}), ...(card ? { limit: num(f.limit), ...cycleFields(f) } : {}), ...(f.notMine ? { notMine: true } : {}), ...(card ? cashbackFields(f) : {}), ...rateFields(null, f) };
          setData(x => ({ accounts: [...x.accounts, f.cur === curCode() ? a : inCur(x, a, f.cur, { bal: num(f.bal), ...(card ? { limit: num(f.limit) } : {}) })] }));
          if (wallet) { setData(x => linkCard(x, wallet, a.id)); setUI({ sheet: null }); flash(`${a.name} added · ${wallet} purchases go here`); return; }
          setUI({ sheet: null, tab: 'accounts' }); flash(`${a.name} added`);
        }} />
    </>
  );
}

/* ---------------- Pay card ---------------- */
const payChip: CSSProperties = { flex: 'none', height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' };
export function PaySheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const pc = d.accounts.find(x => x.id === id);
  const sources = payable(d).filter(a => a.type !== 'card');
  const today = todayISO(), cy = pc ? cardCycle(d, pc, today) : null;
  // Starts with what's due; if nothing is due this cycle, with everything owed.
  const [amt, setAmt] = useState(String(cy ? (cy.statement > 0.004 ? cy.statement : pc!.bal) : ''));
  const [from, setFrom] = useState(sources[0]?.id);
  if (!pc) return null;
  const pFrom = d.accounts.find(x => x.id === from), v = num(amt);
  const bad = !pFrom || v <= 0 || v > pc.bal + 0.004 || v > pFrom.bal + 0.004;
  const hint = v > pc.bal + 0.004 ? `That's more than the ${fmt(pc.bal)} you owe.`
    : pFrom && v > pFrom.bal + 0.004 ? `${pFrom.name} only has ${fmt(pFrom.bal)}.`
    : pFrom && v > 0 ? `${pFrom.name} goes to ${fmt(pFrom.bal - v)}. You'll owe ${fmt(pc.bal - v)}.`
    : !sources.length ? 'Add a bank or cash account to pay from.' : '';
  const confirm = () => {
    if (bad) return;
    const val = roundAmt(v);
    setData(x => ({ accounts: x.accounts.map(a => (a.id === pc.id || a.id === pFrom!.id ? { ...a, bal: a.bal - val } : a)), payments: [...x.payments, { id: uid('pay'), ts: Date.now(), from: pFrom!.id, to: pc.id, amt: val, date: todayISO() }] }));
    closeSheet(); flash(`Paid ${fmt(val)} to ${pc.name}`);
  };
  return (
    <SheetFrame title={`Pay ${pc.name}`}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px', fontSize: 13, color: 'var(--color-neutral-700)' }}>{cy?.cycle && cy.statement <= 0.004 ? `Nothing is due this cycle. You owe ${fmt(pc.bal)} in total.` : cy?.due ? `${fmt(cy.statement)} to pay by ${shortDate(cy.due)}` : `${fmt(pc.bal)} owed`}</span>
        <BigAmount value={amt} onChange={setAmt} />
        <div className="noscroll" style={{ display: 'flex', gap: 6, marginTop: 8, overflowX: 'auto' }}>
          {cy && cy.cycle && cy.statement > 0.004 && <button onClick={() => setAmt(String(cy.statement))} style={payChip}>{`Minimum payment · ${fmt(cy.statement)}`}</button>}
          <button onClick={() => setAmt(String(roundAmt(pc.bal)))} style={payChip}>{`Everything · ${fmt(pc.bal)}`}</button>
        </div>
        <FieldLabel m="18px 4px 8px">Pay from</FieldLabel>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sources.map(a => (
            <button key={a.id} onClick={() => setFrom(a.id)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px 10px 10px', borderRadius: 24, border: `2px solid ${a.id === from ? ink(a.hue) : 'var(--surface)'}`, background: 'var(--surface)', cursor: 'pointer', textAlign: 'left', color: TEXT }}>
              <AcctBadge bank={a.name} photo={a.photo} initial={initialOf(a.name)} size={36} radius={12} bg={tint(a.hue)} color={ink(a.hue)} fs={15} />
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 15, fontWeight: 600 }}>{a.name}</span>
              <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>{fmt(a.bal)}</span>
            </button>
          ))}
        </div>
        <div style={{ margin: '14px 4px 0', fontSize: 13, color: bad && v > 0 ? RED : 'var(--color-neutral-700)' }}>{hint}</div>
        <PrimaryBtn haptic onClick={confirm} disabled={bad}>Pay {fmt(v)}</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/* ---------------- New savings goal ---------------- */
export function NewGoalSheet() {
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [months, setMonths] = useState('6');
  const [saved, setSaved] = useState('');
  const t = num(target), m = Math.max(1, Math.round(num(months)) || 1), s0 = num(saved);
  const cant = !name.trim() || !(t > 0);
  const save = () => {
    if (cant) return;
    setData(x => ({ goals: [...x.goals, { id: uid('g'), name: name.trim(), saved: roundAmt(Math.max(0, s0)), target: roundAmt(t), months: m, hue: HUES[(x.goals.length + 3) % HUES.length] }] }));
    closeSheet(); flash(`${name.trim()} created`);
  };
  return (
    <SheetFrame title="New savings goal" action={{ label: 'Create', onClick: save, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <FieldLabel m="6px 4px 6px">Name</FieldLabel>
        <input value={name} placeholder="Trip to Cartagena" onChange={e => setName(e.target.value)} autoFocus style={textInput} />
        <FieldLabel m="14px 4px 6px">Target amount</FieldLabel>
        <SmallAmount value={target} onChange={setTarget} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Months to reach it</span>
            <input type="number" aria-label="Months to reach it" inputMode="numeric" value={months} onChange={e => setMonths(e.target.value)} style={{ ...textInput, fontWeight: 600 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Already saved</span>
            <MoneyInput value={saved} onChange={setSaved} style={{ ...textInput, fontWeight: 600 }} />
          </div>
        </div>
        <span style={{ margin: '10px 4px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>
          {t > 0 ? `Save ${fmt(Math.max(0, t - s0) / m)} a month to reach it in ${m === 1 ? '1 month' : m + ' months'}.` : 'How much do you want to save?'}
        </span>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Move money between accounts ---------------- */
/** New move (`from` picked) or an existing one (`id`): shows it and lets you undo it. */
export function TransferSheet({ from: from0, to: to0, id }: { from?: string; to?: string; id?: string }) {
  const { data: d } = useApp();
  const old = id ? d.payments.find(p => p.id === id) : undefined;
  const accts = d.accounts;
  const [from, setFrom] = useState(old?.from ?? from0 ?? accts.find(a => a.type !== 'card')?.id ?? '');
  const [to, setTo] = useState(old?.to ?? to0 ?? accts.find(a => a.id !== (old?.from ?? from0) && a.type !== 'card')?.id ?? accts.find(a => a.id !== (old?.from ?? from0))?.id ?? '');
  const [amt, setAmt] = useState(old ? String(old.amt) : '');
  const [sure, setSure] = useState(false);
  // Bring the picked accounts into view in their rows (a card is often off to the right).
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => { rows.current?.querySelectorAll<HTMLElement>('[aria-pressed="true"]').forEach(el => el.scrollIntoView({ block: 'nearest', inline: 'nearest' })); }, [from, to]);
  const fa = accts.find(a => a.id === from), ta = accts.find(a => a.id === to), cur = ownCur(d, fa), v = roundAmt(num(amt) * (cur ? fa!.fx!.rate : 1));
  if (old) {
    return (
      <SheetFrame title="Moved between accounts">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fa && ownCur(d, fa) && old.own?.[fa.id] ? fmtIn(old.own[fa.id], fa.fx!.cur, true) : fmt(old.amt)}</span>
            <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>{`From ${fa?.name ?? 'an account'} to ${ta?.name ?? 'an account'} · ${shortDate(old.date)}`}</span>
          </div>
          <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Moving money between your accounts isn't income or spending, so it doesn't touch your pockets.</span>
          {old.goal && <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{old.billPaid ? 'A goal paid for a scheduled item with this. To undo it, undo the payment in the Calendar.' : "It's money of a goal, so undoing it changes the goal too. If your pockets got smaller to save it, they stay that way."}</span>}
          {isTransfer(old) && !canUndoMove(d, old) && <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>This can't be undone anymore: some of that money was already moved or used.</span>}
          {isTransfer(old) && canUndoMove(d, old) && <GhostDanger onClick={() => {
            if (!sure) { setSure(true); return; }
            setData(x => undoMove(x, old.id)); closeSheet(); flash('Move undone');
          }}>{sure ? 'Tap again to undo it' : 'Undo this move'}</GhostDanger>}
        </div>
      </SheetFrame>
    );
  }
  const effect = (a: Account | undefined, side: -1 | 1) => (a ? side * v * (a.type === 'card' ? -1 : 1) : 0);
  const fromAfter = fa ? fa.bal + effect(fa, -1) : 0, toAfter = ta ? ta.bal + effect(ta, 1) : 0;
  // Goal money in a box only comes out through its goal.
  const held = fa?.box ? heldIn(d, fa.id) : 0;
  const tooMuch = !!fa && fa.type !== 'card' && (cur ? num(amt) > Math.round((fa.fx!.bal - held / fa.fx!.rate) * 100) / 100 + 0.004 : v > fa.bal - held + 0.004);
  const ok = !!fa && !!ta && from !== to && v > 0 && !tooMuch;
  const save = () => {
    if (!ok) return;
    setData(x => addTransfer(x, { id: uid('pay'), ts: Date.now(), from, to, amt: v, date: todayISO(), ...(cur ? { own: { [from]: num(amt), ...(ta!.fx?.cur === cur ? { [to]: num(amt) } : {}) } } : {}) }));
    closeSheet(); flash(`Moved ${shown} to ${ta!.name}`);
  };
  const shown = cur ? fmtIn(num(amt), cur, true) : fmt(v);
  const owe = (a: Account, b: number) => (a.type === 'card' ? `you'll owe ${fmtAcct(a, b)}` : `${fmtAcct(a, b)} left`);
  const picker = (label: string, value: string, set: (v: string) => void, other: string) => (
    <>
      <FieldLabel m="16px 4px 8px">{label}</FieldLabel>
      <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px 2px' }}>
        {accts.filter(a => a.id !== other).map(a => {
          const on = a.id === value;
          return (
            <button key={a.id} onClick={() => set(a.id)} aria-pressed={on} style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px 8px 8px', borderRadius: 999, border: `2px solid ${on ? ink(a.hue) : 'transparent'}`, background: 'var(--surface)', color: TEXT, cursor: 'pointer' }}>
              <AcctBadge bank={a.name} photo={a.photo} initial={initialOf(a.name)} size={30} radius={999} bg={tint(a.hue)} color={ink(a.hue)} fs={13} />
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{a.name}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{a.type === 'card' ? `${fmtAcct(a)} owed` : fmtAcct(a)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
  return (
    <SheetFrame title="Move money" action={{ label: 'Move', onClick: save, disabled: !ok }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {accts.length < 2 ? <span style={{ margin: '4px', fontSize: 15, color: 'var(--color-neutral-700)' }}>Add a second account to move money between them.</span> : <div ref={rows} style={{ display: 'flex', flexDirection: 'column' }}>
          <BigAmount value={amt} onChange={setAmt} autoFocus {...(cur ? { code: cur, symbol: symbolIn(cur) } : {})} />
          {picker('From', from, f => { setFrom(f); if (f === to) setTo(accts.find(a => a.id !== f)?.id ?? ''); }, '')}
          {picker('To', to, setTo, from)}
          <div style={{ margin: '16px 4px 0', fontSize: 13, lineHeight: 1.45, color: tooMuch ? RED : 'var(--color-neutral-700)' }}>
            {tooMuch && held > 0.004 ? `${fmt(held)} in ${fa!.name} is set aside for a goal. To use it, take it out from the goal, in Budget.` : tooMuch ? `${fa!.name} only has ${fmtAcct(fa!)}.`
              : v > 0 && fa && ta ? `${fa.name}: ${owe(fa, fromAfter)}. ${ta.name}: ${owe(ta, toAfter)}.`
              : ta?.type === 'card' ? 'Money into a card pays it off.' : fa?.type === 'card' ? 'Money out of a card is a cash advance: you owe more.' : "It isn't income or spending, so your pockets don't change."}
          </div>
          <PrimaryBtn haptic onClick={save} disabled={!ok}>{v > 0 ? `Move ${shown}` : 'Move'}</PrimaryBtn>
        </div>}
      </div>
    </SheetFrame>
  );
}

/* ---------------- Long-press menu on an account ---------------- */
export function AcctActionsSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const a = d.accounts.find(x => x.id === id);
  if (!a) return null;
  const card = a.type === 'card';
  const row = (icon: ReactNode, label: string, sub: string, go: () => void) => (
    <button onClick={go} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 10px', margin: '0 -10px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
      <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 14, background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--brand)', flex: 'none' }}>{icon}</span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{label}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span>
      </span>
    </button>
  );
  const svg = (p: ReactNode) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">{p}</svg>;
  return (
    <SheetFrame title={a.name}>
      <span style={{ margin: '-2px 0 8px', fontSize: 15, color: 'var(--color-neutral-700)' }}>{card ? `${fmtAcct(a)} owed` : fmtAcct(a)}</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {row(svg(<path d="M4 8h13l-3-3M20 16H7l3 3" />), 'Move money', card ? 'To or from another account' : 'To another account or a card', () => openSheet({ name: 'transfer', from: id }))}
        {card && row(svg(<><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10h18" /></>), 'Pay card', 'From a bank or cash account', () => openSheet({ name: 'pay', id }))}
        {row(svg(<path d="M12 5v14M5 12h14" />), 'Add an expense', card ? 'Paid with this card' : 'Paid from this account', () => setUI(u => ({ lastAdd: { ...u.lastAdd, acct: id }, sheet: { name: 'add' } })))}
        {row(svg(<path d="M4 12h4l3-7 3 14 3-7h3" />), 'Adjust balance', 'Match what your bank shows', () => openSheet({ name: 'adjust', id }))}
        {row(svg(<><path d="M4 6h16M4 12h10M4 18h7" /></>), 'See history', 'Every movement on this account', () => openSheet({ name: 'acct', id }))}
        {row(svg(<path d="M4 20h4L19 9l-4-4L4 16z" />), 'Edit', 'Name, colour, photo and more', () => openSheet({ name: 'editAcct', id }))}
      </div>
    </SheetFrame>
  );
}
