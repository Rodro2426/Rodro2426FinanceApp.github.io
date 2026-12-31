import { Fit } from '../ui/Fit';
import { ask, askText } from '../ui/Ask';
import { useEffect, useRef, useState } from 'react';
import { refreshUsdRate } from '../lib/invest';
import { CURRENCIES, CURRENCY_LIST, codeOf, infoOf } from '../lib/currency';
import { takeScrollBack } from '../lib/restart';
import { glyph } from '../ui/PocketIcons';
import { cardCycle, fixBalance, payDayOf } from '../lib/cards';
import { linkCard } from '../lib/quickadd';
import { getLang, setLang, type Lang } from '../lib/i18n';
import { dateLocale } from '../lib/i18n';
import { LockSetting } from '../ui/LockSetting';
import { StartOverButton } from '../screens/Setup';
import { isInstalled } from '../screens/InstallGuide';
import { deleteAccountAndClear, logOutAndClear } from '../lib/session';
import { googleOnly } from '../lib/cloud';
import { PushToggle } from '../ui/PushToggle';
import { CardFace } from '../ui/CardFace';
import { requestCrop } from '../ui/Cropper';
import { HuePicker } from '../ui/HuePicker';
import { useApp, getData, setData, openSheet, closeSheet, flash, setUI } from '../lib/store';
import { POLICY_URL, syncLabel, useSync } from './CloudSheet';
import { ACCT_KIND, ACCT_TYPE_LABEL, HUES, LINE, RED, TEXT, glassOn, ink, tint, vivid, lively } from '../lib/constants';
import { acctTxns, editedBalance, fmt, initialOf, isCOP, num, pctOf, plural, roundAmt, uid, rateUnit, yearRate } from '../lib/derive';
import { allMonths, downloadCSV, exportData } from '../lib/exportData';
import { monthLabel, shortDate, todayISO } from '../lib/dates';
import { pickPhoto } from '../lib/photo';
import { findLogo, siteHost } from '../lib/logo';
import { makeBackup, pickBackupFile, readBackup, restoreBackup } from '../lib/backup';
import { dayGain, earnsInterest, perDay } from '../lib/interest';
import { expenseDebts, owedLine } from '../lib/friendSplit';
import type { Account, AcctType, Currency } from '../lib/types';
import type { CSSProperties, ReactNode } from 'react';
import { addTransfer, isTransfer } from '../lib/transfer';
import { AcctBadge, Fill, Bar, BigAmount, FieldLabel, GhostDanger, PrimaryBtn, Segmented, SmallAmount, Toggle, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import { BoxActions, BoxesSection } from './BoxSheets';
import { canHoldBoxes, canUndoMove, deleteAccount, heldIn, payable, undoMove } from '../lib/boxes';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import { CARD_ART, isCardArt } from '../ui/cardArt';
import { MoneyInput } from '../ui/MoneyInput';
import { phoneFacts } from '../lib/native';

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
  const { list, card } = acctTxns(d, id);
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
          <span style={{ marginTop: 10, fontSize: 'min(34px, 9.5vw)', fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05, color: k }}><Fit t={fmt(a.bal)} /></span>
          {earnsInterest(a) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: GREEN_TEXT, background: glassOn(a.hue), padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>+{fmt(a.earned || 0)} earned</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: k, background: glassOn(a.hue), padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>{yearRate(a.rate)} · +{fmt(perDay(a))} a day</span>
            </div>
          )}
          {card && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
              <Bar pct={pctOf(a.bal, lim)} track={glassOn(a.hue)} fill={k} ease="0s" />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 8px', fontSize: 12, color: k }}><span style={{ whiteSpace: 'nowrap' }}>Limit {fmt(lim)}</span><span style={{ whiteSpace: 'nowrap' }}>{fmt(lim - a.bal)} available</span></div>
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
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>Spent {fmt(mTotals[mk] || 0)}</span>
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
                    <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: t.show > 0 ? GREEN_TEXT : TEXT }}>{(t.show > 0 ? '+' : '−') + fmt(Math.abs(t.show) + (t.cb || 0) + (t.lent || 0))}</span>
                    {!!t.lent && <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>{owedLine(expenseDebts(d, t.id))}</span>}
                    {!!t.cb && <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>{'+ ' + fmt(t.cb)}</span>}
                    <span style={{ fontSize: 12, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>{(card ? 'Owed ' : 'Bal. ') + fmt(t.after)}</span>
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
  initial: { box?: string; name: string; type: AcctType; bal: string; limit: string; due: string; cutDay?: string; payDay?: string; photo: string | null; hue: number; rate: string; cardImg?: string | null; cardText?: 'light' | 'dark'; notMine?: boolean; cashback?: { pct: string; all: boolean } };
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
      <SmallAmount value={f.bal} onChange={set('bal')} />
      {isCard && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, gridColumn: '1 / -1' }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Credit limit</span>
            <MoneyInput value={f.limit} onChange={set('limit')} style={{ ...textInput, fontWeight: 600 }} />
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
          <CardFace a={{ name: f.name || namePh, hue: f.hue, photo: f.photo, cardImg: f.cardImg, cardText: f.cardText, bal: num(f.bal), limit: num(f.limit), due: f.due }} />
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
            {num(f.rate) > 0 ? `${isCOP() ? 'Like a Cajita: interest' : 'Interest'} is added every day. ${fmt(dayGain(num(f.bal), num(f.rate), todayISO(), isCOP()))} a day on this balance.` : 'Leave at 0 if this account earns no interest.'}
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
        initial={{ box: a.box, name: a.name, type: a.type, bal: String(roundAmt(a.bal)), limit: String(a.limit || ''), due: a.due || '', cutDay: a.cutDay ? String(a.cutDay) : '', payDay: payDayOf(a) ? String(payDayOf(a)) : '', photo: a.photo || null, hue: a.hue, rate: a.rate ? String(a.rate) : '', cardImg: a.cardImg ?? null, cardText: a.cardText, notMine: a.notMine, cashback: a.cashback?.pct ? { pct: String(a.cashback.pct), all: a.cashback.all } : undefined }}
        onSave={f => {
          const card = f.type === 'card';
          setData(x => ({ accounts: x.accounts.map(y => (y.id === id ? { ...fixBalance(y, editedBalance(num(f.bal), y.bal), todayISO()), name: f.name.trim(), type: f.type, kind: ACCT_KIND[f.type], limit: card ? num(f.limit) : undefined, ...(card ? cycleFields(f) : { cutDay: undefined, payDay: undefined, minPay: undefined, due: undefined }), photo: f.photo, hue: f.hue, cardImg: card ? f.cardImg : undefined, cardText: card && f.cardImg ? f.cardText : undefined, notMine: f.notMine || undefined, ...(card ? cashbackFields(f) : { cashback: undefined }), ...rateFields(y, f) } : y)) }));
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
      <AcctForm title="New account" isNew initial={{ name: name0 ?? '', type: type0 ?? 'bank', bal: '', limit: '', due: '', photo: null, hue: HUES[d.accounts.length % HUES.length], rate: '' }}
        onSave={f => {
          const card = f.type === 'card';
          const a = { id: uid('x'), name: f.name.trim(), kind: ACCT_KIND[f.type], type: f.type, bal: roundAmt(num(f.bal)), hue: f.hue, photo: f.photo, ...(card && f.cardImg ? { cardImg: f.cardImg, cardText: f.cardText } : {}), ...(card ? { limit: num(f.limit), ...cycleFields(f) } : {}), ...(f.notMine ? { notMine: true } : {}), ...(card ? cashbackFields(f) : {}), ...rateFields(null, f) };
          setData(x => ({ accounts: [...x.accounts, a] }));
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

/* ---------------- Profile and settings ---------------- */
/** Log out of your account on this device, so another account can sign in. */
function LogOutBlock({ email }: { email: string }) {
  const [step, setStep] = useState<'idle' | 'ask' | 'busy' | 'unsynced'>('idle');
  const go = async (anyway = false) => { setStep('busy'); const r = await logOutAndClear(anyway); if (r === 'unsynced') setStep('unsynced'); };
  return (
    <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {step === 'ask' && <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Your data stays safe in your account and comes back when you sign in again. This {'ontouchstart' in window ? 'phone' : 'device'} will be cleared so you can sign in with another account.</span>}
      {step === 'unsynced' && <span role="alert" style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-accent-700)' }}>Some changes on this device haven't been backed up yet (no internet, or a conflict to choose in Cloud backup). If you log out now, they'll be lost.</span>}
      <button onClick={() => (step === 'idle' ? setStep('ask') : step === 'ask' ? go() : step === 'unsynced' ? go(true) : undefined)} disabled={step === 'busy'} className="hv-acc100"
        style={{ height: 50, borderRadius: 999, border: 0, background: step === 'idle' ? 'var(--surface)' : 'var(--color-accent)', color: step === 'idle' ? 'var(--color-accent-700)' : '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
        {step === 'busy' ? 'Logging out…' : step === 'ask' ? 'Tap again to log out' : step === 'unsynced' ? 'Log out anyway' : 'Log out'}
      </button>
      {step !== 'idle' && step !== 'busy' && <button onClick={() => setStep('idle')} style={{ height: 40, border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>}
      <span style={{ textAlign: 'center', fontSize: 12, color: 'var(--color-neutral-600)' }}>Signed in as {email}</span>
    </div>
  );
}

/** Delete the account for good. Asks for the password again (or Google), then the email is free for a new account. */
function DeleteAccountBlock() {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const google = googleOnly();
  const go = async () => { setBusy(true); setErr(null); const e = await deleteAccountAndClear(google ? null : pw); if (e) { setErr(e); setBusy(false); } };
  if (!open) return <button onClick={() => setOpen(true)} className="hv-n200" style={{ marginTop: 12, height: 46, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-accent-700)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Delete account</button>;
  return (
    <div role="alertdialog" aria-label="Delete account" style={{ marginTop: 12, background: 'var(--color-accent-100)', borderRadius: 24, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-accent-900)' }}>This deletes your account, your cloud copy, your friends list, your messages and photos, your shared debts and your notifications, and clears this phone. It can't be undone. Your email can then be used for a new account. In shared trips, your expenses stay as "Deleted user" so your friends' balances still add up.</span>
      {google
        ? <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-accent-900)' }}>To be sure it's you, Google will ask you to sign in once more.</span>
        : <input type="password" autoComplete="current-password" placeholder="Your Pockets password" aria-label="Your Pockets password" value={pw} onChange={e => setPw(e.target.value)} style={{ ...textInput, background: 'var(--surface)' }} />}
      {err && <span role="alert" style={{ fontSize: 13, color: 'var(--color-accent-700)', fontWeight: 600 }}>{err}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={go} disabled={busy || (!google && !pw)} style={{ flex: 1, height: 44, borderRadius: 999, border: 0, background: 'var(--color-accent-700)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: busy || (!google && !pw) ? 0.5 : 1 }}>{busy ? 'Deleting…' : 'Delete for good'}</button>
        <button onClick={() => { setOpen(false); setPw(''); setErr(null); }} disabled={busy} style={{ flex: 'none', padding: '0 18px', height: 44, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
      </div>
    </div>
  );
}

/** One tappable row in a settings list: icon, title, a short line under it, and an arrow. */
function NavRow({ icon, title, sub, subColor, onClick }: { icon: ReactNode; title: string; sub?: string; subColor?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="hv-n200" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--surface)', borderRadius: 24, padding: '14px 16px', border: 0, cursor: 'pointer', textAlign: 'left', color: TEXT }}>
      <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 14, background: 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 700, overflowWrap: 'anywhere' }}>{title}</span>
        {sub && <span style={{ fontSize: 12, color: subColor ?? 'var(--color-neutral-700)' }}>{sub}</span>}
      </span>
      <span aria-hidden="true" style={{ color: 'var(--color-neutral-500)', fontSize: 17 }}>›</span>
    </button>
  );
}

/** Profile: who you are and how the app looks. Everything else lives in Settings (the gear on top). */
/** Simple ↔ detailed. The data is the same; someone who never told us their accounts and budget is asked for them on the way in. */
function setMode(simple: boolean) {
  const d = getData(), ask = !simple && !d.accounts.length && !d.pockets.length;
  haptic();
  setData(x => ({ settings: { ...x.settings, simple: simple || undefined, ...(ask ? { setupStep: 'account' } : {}) } }));
  setUI({ sheet: null, page: null, tab: 'home', ...(ask ? { setup: true } : {}) });
}

export function SettingsSheet() {
  const { data: d } = useApp();
  const st = d.settings;
  useEffect(() => {
    const y = takeScrollBack();
    // Set a few times while the sheet slides in and its content finishes laying out.
    if (y) [0, 120, 300, 500].forEach(ms => setTimeout(() => { const p = document.querySelector('.sheet-panel'); if (p) p.scrollTop = y; }, ms));
  }, []);
  const sync = useSync();
  const setS = (patch: Partial<typeof st>) => setData(x => ({ settings: { ...x.settings, ...patch } }));
  const gear = (
    <button onClick={() => openSheet({ name: 'appSettings' })} aria-label="Settings" title="Settings" className="hit hv-n300" style={{ width: 34, height: 34, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 'var(--color-neutral-200)', color: 'var(--color-text)', cursor: 'pointer', padding: 0, flex: 'none' }}>
      <I.Gear size={18} />
    </button>
  );
  return (
    <SheetFrame title="Profile" tool={gear}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'var(--surface)', borderRadius: 24, padding: 14 }}>
          <AcctBadge photo={st.profilePhoto} initial={initialOf(st.name)} size={64} radius={999} bg="var(--color-accent-200)" color="var(--color-accent-800)" fs={24} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
            <button onClick={() => pickPhoto().then(p => p && setS({ profilePhoto: p }))} style={{ height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{st.profilePhoto ? 'Change photo' : 'Add photo'}</button>
            {st.profilePhoto && <button onClick={() => setS({ profilePhoto: null })} style={{ padding: '0 4px', border: 0, background: 'transparent', color: 'var(--color-accent-700)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Remove photo</button>}
          </div>
        </div>
        <FieldLabel m="14px 4px 6px">Your name</FieldLabel>
        <input aria-label="Your name" value={st.name} onChange={e => setS({ name: e.target.value })} style={textInput} />
        <FieldLabel m="18px 4px 0">How you use POCKETS</FieldLabel>
        <Segmented items={[['simple', 'Simple'], ['detailed', 'Detailed']]} value={st.simple ? 'simple' : 'detailed'} onPick={v => { if ((v === 'simple') !== !!st.simple) setMode(v === 'simple'); }} mt={8} />
        <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{st.simple ? 'You only write down what you spend. Detailed adds accounts, pockets, bills and more.' : 'Simple leaves only what you spend and what it went on. Nothing you have is erased.'}</span>
        <FieldLabel m="18px 4px 0">Appearance</FieldLabel>
        <Segmented items={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} value={st.theme ?? 'system'} onPick={v => setS({ theme: v as 'system' | 'light' | 'dark' })} mt={8} />
        <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>System follows your iPhone's light or dark mode.</span>
        <a href={POLICY_URL} target="_blank" rel="noreferrer" style={{ marginTop: 4, padding: '12px 0', textAlign: 'center', fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>Privacy policy</a>
        {!st.simple && <button onClick={() => setUI({ sheet: null, guide: true })} className="hv-n200" style={{ marginTop: 22, height: 46, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>App tutorial</button>}
        {sync.uid && <LogOutBlock email={sync.email ?? ''} />}
      </div>
    </SheetFrame>
  );
}

/** Settings: money, language, notifications, privacy, backups. Opened from the gear in Profile. */
export function AppSettingsSheet() {
  const { data: d } = useApp();
  const st = d.settings;
  const [restore, setRestore] = useState<Awaited<ReturnType<typeof readBackup>> | null>(null);
  const [lockBk, setLockBk] = useState(false), [bkPass, setBkPass] = useState('');
  const sync = useSync();
  const setS = (patch: Partial<typeof st>) => setData(x => ({ settings: { ...x.settings, ...patch } }));
  return (
    <SheetFrame title="Settings">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <FieldLabel m="6px 4px 0">Currency</FieldLabel>
        <select aria-label="Currency" value={codeOf(st.currency)} onChange={async e => { const c = e.target.value as Currency; if (c === codeOf(st.currency)) return; if ((d.accounts.length || d.expenses.length) && !await ask('Change the currency?', 'Change', { calm: true, detail: 'Your saved amounts keep their numbers, they are not converted. For example, 1.000.000 stays 1.000.000 in the new currency.' })) return; setS({ currency: c }); refreshUsdRate(); }}
          style={{ marginTop: 6, height: 50, borderRadius: 14, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 600, padding: '0 14px' }}>
          {CURRENCY_LIST.map(k => <option key={k} value={k}>{`${CURRENCIES[k].flag} ${k} · ${CURRENCIES[k].country}`}</option>)}
        </select>
        <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Changing it changes how amounts look, not the numbers you saved.</span>
        {!infoOf(st.currency).decimals && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14, background: 'var(--surface)', borderRadius: 18, padding: '12px 14px' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontWeight: 600 }}>Show cents</span>
              <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{st.cents ? 'Amounts show 2 decimals and you can type them.' : 'Amounts are rounded to whole numbers. Nothing you saved changes.'}</span>
            </div>
            <Toggle on={!!st.cents} onChange={v => setS({ cents: v })} label="Show cents" />
          </div>
        )}
        <FieldLabel m="18px 4px 0">Language</FieldLabel>
        <Segmented items={[['en', 'English'], ['es', 'Español']]} value={getLang()} onPick={v => { if (v !== getLang()) setLang(v as Lang); }} mt={8} />
        <PushToggle />
        <FieldLabel m="18px 4px 8px">Adding expenses</FieldLabel>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {!st.simple && <><NavRow icon={<I.Sparkle size={18} />} title="Autofill" sub="Names you've used fill in the rest" onClick={() => setUI({ sheet: null, page: 'autofill' })} />
        <NavRow icon={<I.Check size={18} />} title="Account check-up" sub="If your pockets don't add up, find and fix it" onClick={() => setUI({ sheet: null, page: 'checkup' })} /></>}
        {phoneFacts && <NavRow icon={<I.Plus size={19} />} title="Shortcut to add expenses" sub="Write them down without opening the app" onClick={() => openSheet({ name: 'shortcut' })} />}
        <NavRow icon={<I.Card size={19} />} title="Apple Pay purchases" sub={st.quickAdd?.key ? 'On · added when you pay with your iPhone' : 'Add them on their own when you pay'} onClick={() => openSheet({ name: phoneFacts ? 'wallet' : 'quickAdd' })} />
        </div>
        <FieldLabel m="18px 4px 0">Privacy</FieldLabel>
        <LockSetting />
        <div style={{ marginTop: 8 }}><NavRow icon={<I.Shield size={18} />} title="Your privacy" sub="What Pockets keeps and where" onClick={() => openSheet({ name: 'privacy' })} /></div>
        <FieldLabel m="18px 4px 8px">Cloud backup</FieldLabel>
        <NavRow icon={<span style={{ fontSize: 20, color: 'var(--brand)', display: 'inline-flex' }}>{glyph('pk:cloud')}</span>} title={sync.uid ? sync.email ?? '' : 'Turn on cloud backup'}
          sub={sync.uid ? syncLabel(sync) : 'Sign in so your data is never lost'} subColor={sync.uid ? undefined : 'var(--color-accent-700)'} onClick={() => openSheet({ name: 'cloud' })} />
        <FieldLabel m="18px 4px 0">Backup file</FieldLabel>
        <div style={{ marginTop: 6, background: 'var(--surface)', borderRadius: 24, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>
            {sync.uid ? 'An extra copy of everything, saved as a file in iCloud Drive or Files.' : 'Your data lives only on this phone. Save a backup file to iCloud Drive so you can get everything back if the app is deleted.'}
            {st.lastBackup ? <> Last backup: <b style={{ color: TEXT }}>{shortDate(st.lastBackup)}</b>.</> : <> <b style={{ color: 'var(--color-accent-700)' }}>No backup yet.</b></>}
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
            <button onClick={async () => { if (lockBk && bkPass.length < 6) { flash('Use at least 6 characters for the backup password.'); return; } const r = await makeBackup(lockBk ? bkPass : ''); if (r === 'shared') flash('Backup saved'); else if (r === 'downloaded') flash('Backup downloaded to Files'); }} className="hv-acc600" style={{ height: 48, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Download size={16} />Back up</button>
            <button onClick={async () => {
              const f = await pickBackupFile(); if (!f) return;
              try { const r = await readBackup(f, () => askText('This backup has a password. Type it to open it:', 'Open', 'password')); setRestore(r); } catch (e) { flash((e as Error).message); }
            }} className="hv-n200" style={{ height: 48, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Restore</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>Protect with a password</span>
            <Toggle on={lockBk} onChange={setLockBk} label="Protect with a password" />
          </div>
          {lockBk && <>
            <input type="password" autoComplete="new-password" value={bkPass} onChange={e => setBkPass(e.target.value)} placeholder="Backup password" aria-label="Backup password" style={textInput} />
            <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Anyone with the file and this password can see all your money data. Pockets can't recover a forgotten password.</span>
          </>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 10, borderTop: '1px solid var(--color-neutral-200)' }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Monthly reminder</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>A one-tap "Back up now" on the day you pick</span>
            </div>
            {st.backupReminder !== false && (
              <select aria-label="Reminder day" value={st.backupDay || 1} onChange={e => setS({ backupDay: Number(e.target.value) })}
                style={{ height: 36, borderRadius: 14, border: 0, background: 'var(--color-neutral-100)', fontWeight: 700, padding: '0 8px', color: TEXT }}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map(n => <option key={n} value={n}>Day {n}</option>)}
              </select>
            )}
            <Toggle on={st.backupReminder !== false} onChange={v => setS({ backupReminder: v })} label="Monthly backup reminder" />
          </div>
          {restore && (
            <div style={{ background: 'var(--color-accent-100)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-accent-900)' }}>
                Backup{restore.summary.exportedAt ? ` from ${new Date(restore.summary.exportedAt).toLocaleDateString(dateLocale(), { month: 'short', day: 'numeric', year: 'numeric' })}` : ''} for {restore.summary.name}: {restore.summary.accounts} accounts, {restore.summary.expenses} expenses, {restore.summary.pockets} pockets, {restore.summary.scheduled} scheduled, {restore.summary.trades} trades. <b>Restoring replaces everything on this phone.</b>
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => { restoreBackup(restore.data); setRestore(null); closeSheet(); flash('Backup restored'); }} style={{ flex: 1, height: 42, borderRadius: 999, border: 0, background: 'var(--color-accent)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Restore it</button>
                <button onClick={() => setRestore(null)} style={{ flex: 1, height: 42, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          )}
        </div>
        {!isInstalled() && <div style={{ marginTop: 18 }}><NavRow icon={<I.Download size={18} />} title="How to install Pockets on iPhone" sub="Add it to your home screen like an app" onClick={() => setUI({ sheet: null, install: 'profile' })} /></div>}
        {sync.uid ? <DeleteAccountBlock /> : <StartOverButton />}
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
  const fa = accts.find(a => a.id === from), ta = accts.find(a => a.id === to), v = roundAmt(num(amt));
  if (old) {
    return (
      <SheetFrame title="Moved between accounts">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(old.amt)}</span>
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
  const tooMuch = !!fa && fa.type !== 'card' && v > fa.bal - held + 0.004;
  const ok = !!fa && !!ta && from !== to && v > 0 && !tooMuch;
  const save = () => {
    if (!ok) return;
    setData(x => addTransfer(x, { id: uid('pay'), ts: Date.now(), from, to, amt: v, date: todayISO() }));
    closeSheet(); flash(`Moved ${fmt(v)} to ${ta!.name}`);
  };
  const owe = (a: Account, b: number) => (a.type === 'card' ? `you'll owe ${fmt(b)}` : `${fmt(b)} left`);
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
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{a.type === 'card' ? `${fmt(a.bal)} owed` : fmt(a.bal)}</span>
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
          <BigAmount value={amt} onChange={setAmt} autoFocus />
          {picker('From', from, f => { setFrom(f); if (f === to) setTo(accts.find(a => a.id !== f)?.id ?? ''); }, '')}
          {picker('To', to, setTo, from)}
          <div style={{ margin: '16px 4px 0', fontSize: 13, lineHeight: 1.45, color: tooMuch ? RED : 'var(--color-neutral-700)' }}>
            {tooMuch && held > 0.004 ? `${fmt(held)} in ${fa!.name} is set aside for a goal. To use it, take it out from the goal, in Budget.` : tooMuch ? `${fa!.name} only has ${fmt(fa!.bal)}.`
              : v > 0 && fa && ta ? `${fa.name}: ${owe(fa, fromAfter)}. ${ta.name}: ${owe(ta, toAfter)}.`
              : ta?.type === 'card' ? 'Money into a card pays it off.' : fa?.type === 'card' ? 'Money out of a card is a cash advance: you owe more.' : "It isn't income or spending, so your pockets don't change."}
          </div>
          <PrimaryBtn haptic onClick={save} disabled={!ok}>{v > 0 ? `Move ${fmt(v)}` : 'Move'}</PrimaryBtn>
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
      <span style={{ margin: '-2px 0 8px', fontSize: 15, color: 'var(--color-neutral-700)' }}>{card ? `${fmt(a.bal)} owed` : fmt(a.bal)}</span>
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
