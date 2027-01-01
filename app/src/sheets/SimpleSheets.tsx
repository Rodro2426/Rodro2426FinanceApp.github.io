// Simple mode's two sheets: write down (or change) an expense, and the month's limit. Both with the keypad already open.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { closeSheet, flash, getData, setData, setUI, useApp } from '../lib/store';
import { catOf, ctxOf, curSymbol, fmt, roundAmt } from '../lib/derive';
import { addDays, fmtDay } from '../lib/dates';
import { addSimple, dropSimple, editSimple, limitIdeas, putBack, ruleOf, shortCat, simpleCats } from '../lib/simple';
import { expenseDebts, followPart, paidByFriend } from '../lib/friendSplit';
import { lostDebt, lostRoom } from '../lib/debts';
import { isInnerBox } from '../lib/boxes';
import { tr } from '../lib/i18n';
import type { Sheet } from '../lib/types';
import { SheetFrame } from './Sheet';
import { SayButton } from './SaySheet';
import { deleteTxn } from './EditTxn';
import { PadKeys, padFor, padText, typeKey } from '../ui/AmountPad';
import { CatTile } from '../ui/CategoryPicker';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';

const n = (s: string) => roundAmt(Number(s) || 0);
const asTyped = (v: number) => String(roundAmt(v));
const close = (back?: Sheet) => (back ? setUI({ sheet: back }) : closeSheet());

/** The number on top and the keypad (a computer's keyboard works too, unless you're typing a note). */
function usePad(start: string) {
  const [amt, setAmt] = useState(start), [fresh, setFresh] = useState(true);
  const { cents, thousands } = padFor();
  const press = (k: string) => { haptic(); setAmt(typeKey(fresh && k !== '⌫' ? '' : amt, k)); setFresh(false); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input,select,textarea') || e.metaKey || e.ctrlKey) return;
      const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? '⌫' : (e.key === ',' || e.key === '.') && cents ? '.' : '';
      if (k) { press(k); e.preventDefault(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return { amt, set: (v: string) => { setAmt(v); setFresh(true); }, keys: <PadKeys cents={cents} thousands={thousands} onKey={press} style={{ gap: 7 }} /> };
}
const Amount = ({ amt, shake }: { amt: string; shake?: number }) => {
  const text = curSymbol() + padText(amt, undefined, false);
  return <div key={shake} aria-live="polite" translate="no" className={'simple-amt' + (shake ? ' shake' : '')} data-zero={!n(amt) || undefined} data-long={text.length > 11 || undefined}>{text}</div>;
};
const chip = (on?: boolean): CSSProperties => ({ position: 'relative', height: 44, minWidth: 0, borderRadius: 999, border: 0, padding: '0 15px', background: on ? 'var(--action)' : 'var(--surface)', color: on ? 'var(--action-ink)' : 'var(--color-text)', font: 'inherit', fontSize: 14, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', overflow: 'hidden' });
/** Covers its chip with the phone's own picker, unseen: the tap opens it. */
const over: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 0, margin: 0, padding: 0, fontSize: 16, cursor: 'pointer' };
const main: CSSProperties = { flex: 'none', height: 54, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 16, fontWeight: 700, cursor: 'pointer' };
const plain: CSSProperties = { flex: 'none', height: 46, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 600, cursor: 'pointer' };

/** `id`: changes that expense instead of adding one. When adding, touching what it was for saves it. */
export function SimpleExpenseSheet({ id, back, date: day0, start }: { id?: string; back?: Sheet; date?: string; start?: { amt: number; acct?: string; note: string } }) {
  const { data: d, ui } = useApp();
  const today = ctxOf(d).today;
  // What it was when the sheet opened: the list behind may already have it gone while this one slides away.
  const [old] = useState(() => (id ? getData().expenses.find(e => e.id === id) : undefined));
  const accts = d.accounts.filter(a => !isInnerBox(d, a) || a.id === old?.a);
  const usual = [start?.acct, ui.lastAdd.acct].find(x => accts.some(a => a.id === x && !a.notMine)) ?? (accts.find(a => !a.notMine) ?? accts[0])?.id ?? '';
  const pad = usePad(old ? asTyped(old.amt) : start ? asTyped(start.amt) : '');
  const [date, setDate] = useState(old?.date ?? day0 ?? today);
  const [note, setNote] = useState(old ? (old.note === catOf(old)[0] ? '' : old.note) : start?.note ?? '');
  const [writing, setWriting] = useState(false);
  const [every, setEvery] = useState(!!ruleOf(d, old));
  const [acct, setAcct] = useState(old ? old.a : usual);
  const [cat, setCat] = useState(old ? catOf(old)[0] : '');
  const { first, more } = simpleCats(d);
  const [all, setAll] = useState(!!cat && more.includes(cat));
  const [shake, setShake] = useState(0);
  const saved = useRef(false);
  const amt = n(pad.amt), took = old && lostDebt(d, old.id);

  if (id && !old) return <SheetFrame title="Expense"><span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>This transaction no longer exists.</span></SheetFrame>;

  const save = (to: string) => {
    if (saved.current) return;
    if (!(amt > 0)) { haptic(); setShake(x => x + 1); return; }
    if (took && amt > lostRoom(took, old!.id) + 0.004) { haptic(); setShake(x => x + 1); flash(`It can't be more than the ${fmt(lostRoom(took, old!.id))} they owed you.`); return; }
    saved.current = true;
    const x = { amt, date: date > today ? today : date, note: note.trim(), cat: to, acct, every, today };
    haptic('success');
    if (old) { setData(y => followPart({ ...y, ...editSimple(y, old.id, x) }, old)); close(back); flash('Changes saved'); return; }
    let made = '';
    setData(y => { const r = addSimple(y, x); made = r.id; return r.patch; });
    setUI(u => ({ lastAdd: { ...u.lastAdd, acct } }));
    closeSheet();
    flash(`${fmt(amt)} in ${shortCat(to)}`, () => setData(y => dropSimple(y, made).patch));
  };
  const drop = () => {
    if (!old || saved.current) return;
    saved.current = true;
    // Money friends owe you for it goes with it, which only the full delete knows how to do.
    if (expenseDebts(getData(), old.id).length || lostDebt(getData(), old.id)) { deleteTxn('expense', old.id); close(back); return; }
    haptic();
    const r = dropSimple(getData(), old.id), was = getData().expenses.find(e => e.id === old.id);
    setData(r.patch); close(back);
    flash(r.stopped ? 'Deleted, and it won’t repeat' : 'Expense deleted', () => { if (was) setData(y => putBack(y, was, r.stopped)); });
  };
  const when = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : fmtDay(date, { month: 'short', day: 'numeric' });
  const tile = (name: string) => <CatTile key={name} name={name} label={shortCat(name)} on={old ? cat === name : undefined} onClick={() => (old ? (haptic(), setCat(name)) : save(name))} />;

  return (
    <SheetFrame title={old ? 'Edit expense' : 'How much did you spend?'} action={old && { label: 'Save', onClick: () => save(cat) }}>
      {!old && !start && <SayButton />}
      <Amount amt={pad.amt} shake={shake} />
      <div className="simple-chips">
        {writing ? <>
          <input autoFocus value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') setWriting(false); }} maxLength={60} placeholder="What was it?" aria-label="Note" enterKeyHint="done"
            style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', font: 'inherit', fontSize: 16, fontWeight: 600, padding: '0 16px', outline: 'none' }} />
          <button onClick={() => setWriting(false)} style={chip(true)}>Done</button>
        </> : <>
          <label style={chip()}><I.Calendar size={16} /><span>{when}</span>
            <input type="date" aria-label="Date" value={date} max={today} onChange={e => setDate(e.target.value || today)} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* opens on its own */ } }} style={over} /></label>
          <button onClick={() => setWriting(true)} style={chip()}>{note.trim() ? <span translate="no" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{note.trim()}</span> : <span>Note</span>}</button>
          {!took && <button onClick={() => { haptic(); setEvery(!every); }} aria-pressed={every} style={chip(every)}><I.Repeat size={15} /><span>Every month</span></button>}
          {accts.length > 0 && !(old && (paidByFriend(d, old.id) || took)) && <label style={chip()}><I.Wallet size={16} /><span translate="no" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 110 }}>{accts.find(a => a.id === acct)?.name ?? tr('Account')}</span>
            <select aria-label="Account" value={acct} onChange={e => setAcct(e.target.value)} style={over}>{!accts.some(a => a.id === acct) && <option value={acct}>{tr('No account')}</option>}{accts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        </>}
      </div>
      <div className="cat-grid" data-wait={(!old && !(amt > 0)) || undefined}>
        {first.map(tile)}
        {more.length > 0 && !all && <button type="button" onClick={() => setAll(true)} className="cat-tile more pr97"><span aria-hidden="true" className="mk"><I.Plus size={20} /></span><span className="nm">More</span></button>}
        {all && more.map(tile)}
      </div>
      {!old && <span className="simple-hint">{amt > 0 ? 'Tap what it was for and it’s saved' : 'Type the amount'}</span>}
      {old && <span style={{ height: 14, flex: 'none' }} />}
      {pad.keys}
      {old && <button onClick={drop} style={{ ...plain, flex: 'none', marginTop: 8, color: 'var(--color-accent-700)' }}>Delete</button>}
    </SheetFrame>
  );
}

export function LimitSheet() {
  const { data: d } = useApp();
  const now = d.settings.limit, pad = usePad(now ? asTyped(now) : ''), v = n(pad.amt);
  const put = (limit?: number) => { haptic('success'); setData(x => ({ settings: { ...x.settings, limit } })); closeSheet(); };
  return (
    <SheetFrame title="What’s your limit this month?">
      <Amount amt={pad.amt} />
      <Ideas value={v} onPick={x => pad.set(asTyped(x))}>{(on, label, pick) => <button key={label} onClick={() => { haptic(); pick(); }} aria-pressed={on} style={{ ...chip(on), flex: '1 0 auto', padding: '0 12px', justifyContent: 'center' }}>{label}</button>}</Ideas>
      <span className="simple-hint">It repeats every month and you change it whenever you want</span>
      {pad.keys}
      <button onClick={() => put(v)} disabled={!(v > 0)} className="pr97" style={{ ...main, marginTop: 14, opacity: v > 0 ? 1 : 0.45 }}>Set limit</button>
      <button onClick={() => (now ? put(undefined) : closeSheet())} style={{ ...plain, marginTop: 4 }}>{now ? 'Remove the limit' : 'Go on without a limit'}</button>
    </SheetFrame>
  );
}
function Ideas({ value, onPick, children }: { value: number; onPick: (v: number) => void; children: (on: boolean, label: string, pick: () => void) => ReactNode }) {
  const { data: d } = useApp();
  return <div className="simple-chips">{limitIdeas(d.settings.currency).map(x => children(x === value, curSymbol() + padText(String(x), undefined, false), () => onPick(x)))}</div>;
}
