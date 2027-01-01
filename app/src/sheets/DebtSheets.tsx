// Debts between you and one person: add or edit one, see it, and record payments back.
import { ask } from '../ui/Ask';
import { payable } from '../lib/boxes';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useApp, setData, closeSheet, openSheet, flash } from '../lib/store';
import { LINE, RED, TEXT, ink, lively, tint } from '../lib/constants';
import { catOf, fmt, num, roundAmt, uid } from '../lib/derive';
import { ctxAt, shortDate, todayISO } from '../lib/dates';
import { tr } from '../lib/i18n';
import { UNCAT } from '../lib/folders';
import { addDebtPay, debtTiming, deleteDebt, deleteDebtPay, isOpen, leftOf, paidOf, saveDebt, takeOnDebt } from '../lib/debts';
import { DebtCard } from '../ui/DebtCard';
import { CategoryPicker } from '../ui/CategoryPicker';
import { Fit } from '../ui/Fit';
import type { Account, Data, Debt, DebtPay } from '../lib/types';
import { BigAmount, FieldLabel, PrimaryBtn, Segmented, Toggle, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';
import { MoneyInput } from '../ui/MoneyInput';
import { Avatar, hueOf, useSocial } from '../ui/Friend';
import { FitText, PocketSquares } from '../ui/PickSquares';
import { haptic } from '../ui/haptic';
import { Check, Plus } from '../ui/icons';
import { myUid, unshareDebt } from '../lib/social';

export const GREEN = 'var(--money-in)';
const OK_BG = 'var(--ok-bg)', OK_INK = 'var(--ok-ink)', WARN_BG = 'var(--warn-bg)', WARN_INK = 'var(--warn-ink)';

/** Whether a debt changes your pockets, as a small colored note. */
export function TimingNote({ d, x, today }: { d: Data; x: Debt; today: string }) {
  const t = debtTiming(d, x, today);
  if (t.tone === 'none') return null;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: t.tone === 'ok' ? OK_BG : WARN_BG, color: t.tone === 'ok' ? OK_INK : WARN_INK, borderRadius: 14, padding: '10px 12px', fontSize: 13, lineHeight: 1.4 }}>
      <span aria-hidden="true">{t.tone === 'ok' ? '✓' : '!'}</span><span>{t.text}</span>
    </div>
  );
}

/** Account choices as pills, plus "No account". */
function AcctPills({ accts, value, onPick, none }: { accts: Account[]; value: string; onPick: (id: string) => void; none: string }) {
  const pill = (key: string, on: boolean, hue: number | null, label: ReactNode, sub: string) => (
    <button key={key} onClick={() => onPick(key)} aria-pressed={on} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${on ? (hue == null ? TEXT : ink(hue)) : 'var(--surface)'}`, background: on ? (hue == null ? 'var(--color-neutral-100)' : tint(hue)) : 'var(--surface)', color: on && hue != null ? ink(hue) : TEXT, cursor: 'pointer', textAlign: 'left' }}>
      <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ fontSize: 12, color: 'inherit', opacity: 0.75, whiteSpace: 'nowrap' }}>{sub}</span>
    </button>
  );
  return (
    <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
      {accts.map(a => pill(a.id, value === a.id, a.hue, a.name, a.type === 'card' ? 'Credit card' : fmt(a.bal)))}
      {pill('', value === '', null, none, 'No balance changes')}
    </div>
  );
}

const dateInput = (value: string, onChange: (v: string) => void, label: string) => (
  <input type="date" value={value} onChange={e => onChange(e.target.value)} aria-label={label} style={{ ...textInput, width: '100%', minWidth: 0, boxSizing: 'border-box', fontWeight: 600, minHeight: 52, padding: '14px 12px', WebkitAppearance: 'none', appearance: 'none' }} />
);

/* ---------------- Add, edit or see a debt ---------------- */
export function DebtSheet({ id, dir: dir0, friend, name, edit }: { edit?: boolean; id: string | null; dir?: 'owed' | 'owe'; friend?: { uid: string; name: string }; name?: string }) {
  const { data: d, ui } = useApp();
  const old = id ? (d.debts ?? []).find(x => x.id === id) : undefined;
  const [editing, setEditing] = useState(!old || !!edit);
  if (id && !old) return <SheetFrame title="Debt"><span style={{ fontSize: 15 }}>This debt was deleted.</span></SheetFrame>;
  if (old && !editing) return <DebtView x={old} onEdit={() => setEditing(true)} />;
  return <DebtForm old={old} dir0={dir0} friend={friend} name0={name} lastAcct={ui.lastAdd?.acct} onDone={x => { if (edit) closeSheet(); else if (old) setEditing(false); else openSheet({ name: 'debt', id: x.id }); }} />;
}

function DebtForm({ old, dir0, friend, name0, lastAcct, onDone }: { old?: Debt; dir0?: 'owed' | 'owe'; friend?: { uid: string; name: string }; name0?: string; lastAcct?: string; onDone: (x: Debt) => void }) {
  const { data: d } = useApp();
  const so = useSocial();
  const today = todayISO();
  const friends = so.friends.filter(f => f.status === 'accepted' && f.uid && f.uid !== myUid());
  const [dir, setDir] = useState<'owed' | 'owe'>(old?.dir ?? dir0 ?? 'owed');
  const [name, setName] = useState(old?.name ?? friend?.name ?? name0 ?? '');
  const [fr, setFr] = useState<string | undefined>(old?.friend ?? friend?.uid);
  const [amt, setAmt] = useState(old ? String(old.amt) : '');
  const [note, setNote] = useState(old?.note ?? '');
  const [acct, setAcct] = useState(old ? old.acct ?? '' : d.accounts.some(a => a.id === lastAcct) ? lastAcct! : d.accounts[0]?.id ?? '');
  const [date, setDate] = useState(old?.date ?? today);
  const [due, setDue] = useState(old?.due ?? '');
  const v = roundAmt(num(amt)), a = d.accounts.find(x => x.id === acct);
  const paid = old ? paidOf(old) : 0;
  // Keep the old debt's share/sync marks: without `sync`, the next sync thinks the cloud copy is newer and undoes the edit.
  const draft: Debt = { ...old, id: old?.id ?? uid('debt'), ts: old?.ts ?? Date.now(), dir, name: name.trim(), friend: fr, amt: v, date: date || today, due: due || undefined, acct: acct || undefined, note: note.trim() || undefined, pays: old?.pays ?? [] };
  const bad = !name.trim() || !(v > 0) || v < paid - 0.004 || (!!due && due < draft.date);
  const save = () => {
    if (bad) return;
    setData(x => saveDebt(x, draft));
    flash(old ? 'Debt updated' : dir === 'owed' ? `${draft.name} owes you ${fmt(v)}` : `Saved: you owe ${fmt(v)} to ${draft.name}`);
    onDone(draft);
  };
  const owed = dir === 'owed';
  const effect = a && !(v > 0) ? '' : !a ? (owed ? 'Only tracks the debt. Use this if the money already left an account you registered before.' : 'Only tracks the debt. No account balance changes.')
    : owed ? (a.type === 'card' ? `${a.name} will owe ${fmt(v)} more. It isn't counted as your spending.` : `${a.name} goes down ${fmt(v)}. It isn't counted as your spending.`)
      : (a.type === 'card' ? `${a.name} will owe ${fmt(v)} less. It isn't counted as income.` : `${a.name} goes up ${fmt(v)}. It isn't counted as income.`);
  return (
    <SheetFrame title={old ? 'Edit debt' : owed ? 'Someone owes me' : 'I owe someone'} action={{ label: old ? 'Save' : 'Add', onClick: save, disabled: bad }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {old?.share ? <span style={{ margin: '0 4px', fontSize: 13, color: 'var(--color-neutral-700)' }}>{`Shared with ${old.name}: who owes whom can't change. Delete it and make a new one if it's the other way around.`}</span>
          : !old?.pays.some(p => p.lost) && <Segmented items={[['owed', 'They owe me'], ['owe', 'I owe them']]} value={dir} onPick={setDir} mt={0} />}
        <FieldLabel>{owed ? 'Who owes you' : 'Who you owe'}</FieldLabel>
        {friends.length > 0 && (
          <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px 8px', padding: '0 20px' }}>
            {friends.map(f => {
              const on = fr === f.uid;
              return (
                <button key={f.uid} onClick={() => { setFr(on ? undefined : f.uid); setName(on ? '' : f.name); }} aria-pressed={on} style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 14px 0 6px', borderRadius: 999, border: `2px solid ${on ? TEXT : 'var(--surface)'}`, background: on ? 'var(--color-neutral-100)' : 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
                  <Avatar name={f.name} uid={f.uid} size={30} />{f.name}
                </button>
              );
            })}
          </div>
        )}
        {fr && !old?.share && <span style={{ margin: '0 4px 8px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`${name} gets a request to accept it, with the amount, dates and note. Then you both see changes and payments.`}</span>}
        <input value={name} onChange={e => { setName(e.target.value); if (fr) setFr(undefined); }} placeholder={friends.length ? 'Or type any name, like Juan' : 'Name, like Juan'} aria-label="Name" style={textInput} />
        <BigAmount value={amt} onChange={setAmt} mt={12} />
        {old && paid > 0 && v < paid - 0.004 && <span style={{ margin: '6px 4px 0', fontSize: 12, color: RED }}>{`It can't be less than the ${fmt(paid)} already paid back.`}</span>}
        <FieldLabel>What for (optional)</FieldLabel>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder={owed ? 'Concert tickets' : 'Rent help'} aria-label="What for" style={textInput} />
        <FieldLabel>{owed ? 'Paid with' : 'Money went into'}</FieldLabel>
        <AcctPills accts={payable(d, acct)} value={acct} onPick={setAcct} none="No account" />
        {effect && <span style={{ margin: '8px 6px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{effect}</span>}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10, width: '100%' }}>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><FieldLabel>When</FieldLabel>{dateInput(date, setDate, 'When')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><FieldLabel>{owed ? 'Pays you back by' : 'You pay back by'}</FieldLabel>{dateInput(due, setDue, owed ? 'Pays you back by' : 'You pay back by')}</div>
        </div>
        {!!due && due < draft.date && <span style={{ margin: '6px 4px 0', fontSize: 12, color: RED }}>The pay-back date is before the debt started.</span>}
        {name.trim() && v > 0 && <div style={{ marginTop: 12 }}><TimingNote d={d} x={draft} today={today} /></div>}
        {old && <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column' }}><DeleteDebt x={old} /></div>}
      </div>
    </SheetFrame>
  );
}

/** Deletes the debt and everything it did, after asking. */
function DeleteDebt({ x }: { x: Debt }) {
  const del = async () => {
    if (!await ask(x.pays.some(p => p.lost) ? `Delete this debt with ${x.name}? Any account changes it made are undone, and the expense you took on is deleted.` : `Delete this debt with ${x.name}? Any account changes it made are undone.`, 'Delete')) return;
    setData(y => deleteDebt(y, x.id)); closeSheet(); flash('Debt deleted');
    if (x.friend && x.share && x.share !== 'gone') unshareDebt(x.id);
  };
  return <button onClick={del} className="hv-acc100" style={{ alignSelf: 'center', height: 44, padding: '0 18px', borderRadius: 999, border: 0, background: 'transparent', color: RED, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Delete debt</button>;
}

function DebtView({ x, onEdit }: { x: Debt; onEdit: () => void }) {
  const { data: d } = useApp();
  const owed = x.dir === 'owed', lost = x.pays.find(p => p.lost);
  const acctName = (id?: string) => d.accounts.find(a => a.id === id)?.name;
  // A closed debt someone took on says it in its card already.
  const pays = x.pays.filter(p => !(p.lost || p.off) || isOpen(x)).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
  const undo = async (p: DebtPay) => {
    if (!await ask(p.lost ? (x.friend && x.share === 'accepted' ? `Does ${x.name} owe you again? The expense you took on is deleted, and they get a notice.` : `Does ${x.name} owe you again? The expense you took on is deleted.`) : 'Remove this payment? Its account change is undone.', p.lost ? 'Yes' : 'Remove')) return;
    setData(y => deleteDebtPay(y, x.id, p.id));
    if (p.lost) flash(`${x.name} owes you again`);
  };
  return (
    <SheetFrame title={!isOpen(x) ? `Debt with ${x.name}` : owed ? `${x.name} owes you` : `Your debt to ${x.name}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <DebtCard x={x} today={todayISO()} onEdit={onEdit} big />
        {pays.length > 0 && (
          <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '6px 16px' }}>
            {pays.map((p, i) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{p.lost ? 'You took it on' : p.off ? `${x.name} took it on` : owed ? 'Paid you back' : 'You paid back'}</span>
                  <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}><span>{shortDate(p.date)}</span>{p.acct ? <span translate="no">{` · ${acctName(p.acct) ?? ''}`}</span> : null}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{fmt(p.amt)}</span>
                {!p.lost && !p.off && <button onClick={() => undo(p)} aria-label="Remove payment" className="hit" style={{ width: 30, height: 30, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)', cursor: 'pointer', fontSize: 15 }}>×</button>}
              </div>
            ))}
          </div>
        )}
        {lost && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
          <button onClick={() => openSheet({ name: 'txn', kind: 'expense', id: lost.lost! })} className="hv-n200" style={{ minHeight: 48, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>See the expense</button>
          <button onClick={() => undo(lost)} className="hv-n200" style={{ minHeight: 48, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>They owe me again</button>
        </div>}
        <DeleteDebt x={x} />
      </div>
    </SheetFrame>
  );
}

/* ---------------- They won't pay it ---------------- */
/** What's left of a debt becomes your own expense, and the debt closes (lib/debts.ts takeOnDebt). */
export function DebtLostSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const x = (d.debts ?? []).find(y => y.id === id);
  // Split from a purchase: the same category and pocket it had.
  const from = x?.exp ? d.expenses.find(e => e.id === x.exp) : undefined;
  const [[cat, sub], setCat] = useState<[string, string]>(from && catOf(from)[0] !== UNCAT ? catOf(from) : ['', '']);
  const [pocket, setPocket] = useState(from && d.pockets.some(p => p.id === from.p && !p.off) ? from.p : '');
  const [date, setDate] = useState(todayISO());
  if (!x) return <SheetFrame title="Debt"><span style={{ fontSize: 15 }}>This debt was deleted.</span></SheetFrame>;
  const left = leftOf(x), acct = d.accounts.find(a => a.id === x.acct), pockets = !d.settings.simple && d.pockets.some(p => !p.off);
  const save = () => {
    const payId = uid('dp'), note = x.note ? `${x.note} · ${x.name}` : `${tr('Unpaid debt')} · ${x.name}`;
    const e = { id: uid('e'), ts: Date.now(), p: pocket, note, date: date || todayISO(), tags: [], cat: cat && (sub || d.settings.simple) ? cat : UNCAT, sub };
    if (!takeOnDebt(d, id, e, payId)) return;
    setData(y => takeOnDebt(y, id, e, payId) ?? {});
    closeSheet();
    flash(`${fmt(left)} is now your expense`, () => setData(y => deleteDebtPay(y, id, payId)));
  };
  return (
    <SheetFrame title={`${x.name} won't pay me back`} action={{ label: 'Save', onClick: save, disabled: !(left > 0.004) }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Becomes your expense</span>
          <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}><Fit t={fmt(left)} /></span>
          <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{acct ? `The debt closes. Your accounts don't change: the money already left ${acct.name}.` : 'The debt closes. Your accounts don\'t change. If you already saved this as an expense before, delete the debt instead, so it isn\'t counted twice.'}</span>
          {x.friend && x.share === 'accepted' && <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{`${x.name} gets a notice that you took it on, and doesn't owe you this anymore.`}</span>}
        </div>
        <FieldLabel>Category</FieldLabel>
        <CategoryPicker needSub={!d.settings.simple} value={[cat, sub]} onChange={setCat} />
        {pockets && <>
          <FieldLabel>Comes out of</FieldLabel>
          <PocketSquares d={d} at={ctxAt(date || todayISO())} value={pocket} onChange={setPocket} />
        </>}
        <FieldLabel>When</FieldLabel>
        {dateInput(date, setDate, 'When')}
      </div>
    </SheetFrame>
  );
}

/* ---------------- Paying back ---------------- */
export function DebtPaySheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const x = (d.debts ?? []).find(y => y.id === id);
  const left = x ? leftOf(x) : 0;
  const [amt, setAmt] = useState(String(left));
  // Someone paying you back usually sends it to a bank or cash, even if you lent it with a card.
  const lentWith = d.accounts.find(a => a.id === x?.acct);
  const [acct, setAcct] = useState(x?.dir === 'owed' && lentWith?.type === 'card' ? d.accounts.find(a => a.type !== 'card')?.id ?? lentWith.id : x?.acct ?? d.accounts[0]?.id ?? '');
  const [date, setDate] = useState(todayISO());
  if (!x) return <SheetFrame title="Pay back"><span style={{ fontSize: 15 }}>This debt was deleted.</span></SheetFrame>;
  const owed = x.dir === 'owed', v = roundAmt(num(amt)), a = d.accounts.find(y => y.id === acct);
  const bad = !(v > 0) || v > left + 0.004;
  const save = () => {
    const pay = { id: uid('dp'), ts: Date.now(), amt: v, date: date || todayISO(), acct: acct || undefined };
    if (!addDebtPay(d, x.id, pay)) return;
    setData(y => addDebtPay(y, x.id, pay) ?? {});
    const rest = left - v;
    openSheet({ name: 'debt', id: x.id });
    flash(rest > 0.004 ? `${fmt(rest)} still owed` : owed ? `${x.name} paid you back in full 🎉` : `You paid ${x.name} back in full 🎉`);
  };
  return (
    <SheetFrame title={owed ? `${x.name} paid me back` : `I paid ${x.name} back`}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px', fontSize: 13, color: 'var(--color-neutral-700)' }}>{`${fmt(left)} still owed`}</span>
        <BigAmount value={amt} onChange={setAmt} mt={8} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={() => setAmt(String(left))} style={{ height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{`All of it · ${fmt(left)}`}</button>
          <button onClick={() => setAmt(String(roundAmt(left / 2)))} style={{ height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Half</button>
        </div>
        {v > left + 0.004 && <span style={{ margin: '6px 4px 0', fontSize: 12, color: RED }}>{`That's more than the ${fmt(left)} still owed.`}</span>}
        <FieldLabel>{owed ? 'Money went into' : 'Paid from'}</FieldLabel>
        <AcctPills accts={payable(d, acct)} value={acct} onPick={setAcct} none="No account" />
        <span style={{ margin: '8px 6px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>
          {!a || !(v > 0) ? 'Only marks it as paid. No account balance changes.'
            : owed ? (a.type === 'card' ? `${a.name} will owe ${fmt(v)} less. It isn't counted as income.` : `${a.name} goes up ${fmt(v)}. It isn't counted as income.`)
              : (a.type === 'card' ? `${a.name} will owe ${fmt(v)} more. It isn't counted as spending.` : `${a.name} goes down ${fmt(v)}. It isn't counted as spending.`)}
        </span>
        <FieldLabel>When</FieldLabel>
        {dateInput(date, setDate, 'When')}
        <PrimaryBtn haptic onClick={save} disabled={bad}>{`Save ${v > 0 ? fmt(v) : 'payment'}`}</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Splitting a new expense with people ---------------- */
/** `amt`: their amount, once it's typed or settled around another one. */
export interface SplitPerson { name: string; friend?: string; amt?: string }
/**
 * In the expense form: a purchase shared with people. Picks who (friends, people from earlier debts, or any name),
 * who paid (you, or one of them) and how it's split (equal parts, or other amounts that start as all of it). The form saves the expense and the debts.
 */
export function FriendSplitBox({ on, onToggle, people, setPeople, payer, setPayer, equal, setEqual, mine, resetMine, setAmount, owed, price }: {
  on: boolean; onToggle: (v: boolean) => void; people: SplitPerson[]; setPeople: (p: SplitPerson[]) => void;
  /** Who paid: a place in `people`, or -1 for you. */ payer: number; setPayer: (i: number) => void;
  equal: boolean; setEqual: (v: boolean) => void; mine: number; resetMine: () => void; /** Other amount: types one (a place in `people`, -1 = yours) and another completes the total. */ setAmount: (who: number, v: string) => void; owed: number[]; price: number;
}) {
  const { data: d } = useApp();
  const so = useSocial();
  const [newName, setNewName] = useState<string | null>(null);
  const friends = so.friends.filter(f => f.status === 'accepted' && f.uid && f.uid !== myUid()).map(f => ({ name: f.name, friend: f.uid }));
  const earlier = [...new Set((d.debts ?? []).filter(x => !x.friend).map(x => x.name))].map(name => ({ name, friend: undefined as string | undefined }));
  const is = (x: { name: string; friend?: string }, y: { name: string; friend?: string }) => (x.friend ? y.friend === x.friend : !y.friend && y.name === x.name);
  const known = [...friends, ...earlier], options = [...known, ...people.filter(y => !known.some(x => is(x, y)))].slice(0, 12);
  const pick = (x: { name: string; friend?: string }) => {
    haptic();
    const i = people.findIndex(y => is(x, y));
    if (i < 0) return setPeople([...people, { name: x.name, friend: x.friend }]);
    setPeople(people.filter((_, j) => j !== i));
    // Taking out whoever paid leaves it to the first one left; the others keep their place.
    if (i === payer) { setPayer(0); resetMine(); } else if (i < payer) setPayer(payer - 1);
  };
  const add = () => { const name = (newName ?? '').trim(); if (name && !people.some(y => is({ name }, y))) setPeople([...people, { name }]); setNewName(null); };
  // Someone else paid: the amounts typed for the other way around don't apply, so they start over.
  const paidBy = (i: number) => { haptic(); if (i === payer) return; setPayer(i); resetMine(); setPeople(people.map(({ name, friend }) => ({ name, friend }))); };
  const others = owed.reduce((s, x) => s + x, 0), who = people[payer];
  const amtBox: CSSProperties = { width: 120, height: 40, borderRadius: 12, background: 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 12px', fontSize: 15, fontWeight: 700, flex: 'none' };
  const amtInput = (v: number, i: number, name: string) => (
    <div style={amtBox}><MoneyInput value={v ? String(v) : ''} onChange={x => setAmount(i, x)} ariaLabel={name} style={{ width: '100%', border: 0, background: 'transparent', fontSize: 15, fontWeight: 700, color: v < 0 ? RED : TEXT, padding: 0, textAlign: 'right' }} /></div>
  );
  const label: CSSProperties = { margin: '4px 4px -2px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' };
  const paidTile = (i: number, face: ReactNode, name: string, hue: number, text: string, sub: string) => (
    <button key={i} type="button" onClick={() => paidBy(i)} aria-pressed={payer === i} data-on={payer === i || undefined} className="cat-tile pr97" style={payer === i ? lively(hue) : undefined}>
      <span aria-hidden="true" className="mk">{face}</span>
      <FitText key={name} className="nm" text={text} />
      <FitText className="sm" max={12} text={sub} />
    </button>
  );
  const me = d.settings.name || 'You';
  return (
    <div style={{ marginTop: 14, background: 'var(--surface)', borderRadius: 20, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>Split it with friends?</span>
          <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>You paid, or one of them did</span>
        </div>
        <Toggle on={on} onChange={onToggle} label="Split it with friends?" />
      </div>
      {on && <>
        <div className="faces">
          {options.map(x => {
            const sel = people.some(y => is(x, y));
            return (
              <button key={(x.friend ?? '') + x.name} type="button" onClick={() => pick(x)} aria-pressed={sel} className="face pr97">
                <span className="ring"><Avatar name={x.name} uid={x.friend} size={48} />{sel && <span aria-hidden="true" className="tick"><Check size={11} sw={3.4} /></span>}</span>
                <span translate="no" className="who">{x.name}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => setNewName('')} className="face pr97">
            <span className="ring"><span className="plus"><Plus size={20} sw={2.4} /></span></span>
            <span className="who">Another</span>
          </button>
        </div>
        {newName !== null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} enterKeyHint="done" placeholder="Name" aria-label="Name" style={{ ...textInput, flex: 1, minWidth: 0, width: 'auto', background: 'var(--color-neutral-100)' }} />
            <button type="button" onClick={add} style={{ flex: 'none', height: 44, padding: '0 16px', borderRadius: 14, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add</button>
          </div>
        )}
        <span style={label}>Who paid?</span>
        <div role="group" aria-label="Who paid?" className="cat-grid pk-grid paid-grid" data-two={people.length < 2 || undefined}>
          {paidTile(-1, <Avatar name={me} uid={myUid() || undefined} size={32} />, me, hueOf(me), 'I did', 'They owe you')}
          {people.length ? people.map((x, i) => paidTile(i, <Avatar name={x.name} uid={x.friend} size={32} />, x.name, hueOf(x.name), `${x.name} did`, 'You owe them'))
            : paidTile(0, <span className="plus sm-plus">?</span>, '', 280, 'My friend did', 'You owe them')}
        </div>
        {people.length > 0 && <>
          <Segmented items={[['equal', 'Equal parts'], ['own', 'Other amount']]} value={equal ? 'equal' : 'own'} onPick={v => setEqual(v === 'equal')} mt={0} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar name={me} uid={myUid() || undefined} size={28} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{who && !equal ? `What you owe ${who.name}` : 'Your part'}</span>
            {!equal ? amtInput(mine, -1, who ? `What you owe ${who.name}` : 'Your part')
              : <span style={{ ...amtBox, background: 'transparent', color: mine < 0 ? RED : TEXT }}>{fmt(mine)}</span>}
          </div>
          {people.map((x, i) => {
            const text = who ? `${x.name}'s part` : `${x.name} owes you`;
            return (
              <div key={(x.friend ?? '') + x.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={x.name} uid={x.friend} size={28} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{text}</span>
                {equal ? <span style={{ ...amtBox, background: 'transparent' }}>{fmt(owed[i] ?? 0)}</span>
                  : amtInput(owed[i] ?? 0, i, text)}
              </div>
            );
          })}
          {price > 0 && (mine < 0
            ? <span style={{ margin: '0 4px', fontSize: 12, color: RED }}>{`Their parts add up to ${fmt(-mine)} more than the total.`}</span>
            : <span style={{ borderRadius: 14, padding: '10px 12px', background: `color-mix(in srgb, var(${who ? '--brand' : '--money-in'}) 14%, transparent)`, fontSize: 13, lineHeight: 1.4 }}>{who
              ? `${who.name} paid the whole ${fmt(price)}, so your accounts don't change. Your part (${fmt(mine)}) counts as your spending, and you owe it to them in Debts.`
              : `The whole ${fmt(price)} is saved on the account, but only your part (${fmt(mine)}) counts in your pockets. They owe you ${fmt(others)} in Debts.`}</span>)}
        </>}
      </>}
    </div>
  );
}
