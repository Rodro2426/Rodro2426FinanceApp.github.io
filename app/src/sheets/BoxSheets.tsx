// Savings boxes ("cajitas") inside an account: the list on the account's page, and the form to make one (lib/boxes.ts).
import { useState } from 'react';
import { useApp, setData, openSheet, flash } from '../lib/store';
import { HUES, LINE, TEXT, ink, tint } from '../lib/constants';
import { fmt, isCOP, num, plural } from '../lib/derive';
import { todayISO } from '../lib/dates';
import { dayGain, perDay } from '../lib/interest';
import { boxesOf, newBox } from '../lib/boxes';
import type { Account } from '../lib/types';
import { AcctBadge, FieldLabel, PrimaryBtn, textInput } from '../ui/bits';
import { MoneyInput } from '../ui/MoneyInput';
import { SheetFrame } from './Sheet';
import * as I from '../ui/icons';

const GREEN_TEXT = 'var(--money-in)';
const rateText = (r?: number) => `${String(r ?? 0).replace('.', ',')}% E.A.`;

/** On a bank or savings account's page: its boxes, and "New box". */
export function BoxesSection({ a }: { a: Account }) {
  const { data: d } = useApp();
  const boxes = boxesOf(d, a.id), total = boxes.reduce((t, b) => t + b.bal, 0);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '18px 4px 8px' }}>
        <span style={{ fontSize: 17, fontWeight: 700 }}>Boxes</span>
        {boxes.length > 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{`${plural(boxes.length, 'box', 'boxes')} · ${fmt(total)}`}</span>}
      </div>
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
        {boxes.length > 0 && <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${LINE}` }}>
          <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 12, background: tint(a.hue), color: ink(a.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Wallet size={18} /></span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Available</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>What you can spend</span>
          </span>
          <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(a.bal)}</span>
        </div>}
        {boxes.map(b => (
          <button key={b.id} onClick={() => openSheet({ name: 'acct', id: b.id })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', border: 0, borderBottom: `1px solid ${LINE}`, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
            <AcctBadge photo={b.photo} initial={b.name.trim().charAt(0).toUpperCase()} size={38} radius={12} bg={tint(b.hue)} color={ink(b.hue)} fs={15} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{b.rate ? `${rateText(b.rate)} · +${fmt(perDay(b))} a day` : 'No interest'}</span>
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(b.bal)}</span>
              {(b.earned ?? 0) > 0.5 && <span style={{ fontSize: 12, fontWeight: 700, color: GREEN_TEXT, whiteSpace: 'nowrap' }}>{`+${fmt(b.earned!)}`}</span>}
            </span>
          </button>
        ))}
        <button onClick={() => openSheet({ name: 'newBox', acct: a.id })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', border: 0, background: 'transparent', color: 'var(--brand)', cursor: 'pointer', font: 'inherit', fontSize: 15, fontWeight: 700 }}>
          <span style={{ width: 38, height: 38, borderRadius: 12, border: '2px dashed var(--color-neutral-300)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={16} /></span>
          New box
        </button>
      </div>
      {boxes.length === 0 && <span style={{ margin: '8px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Like Nu's cajitas: set money apart inside this account, each box with its own interest. They also show in Investments.</span>}
    </>
  );
}

/** On a box's page: put money in from its account, or take it back out. */
export function BoxActions({ box }: { box: Account }) {
  const btn = { flex: 1, height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' } as const;
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
      <button onClick={() => openSheet({ name: 'transfer', from: box.box, to: box.id })} className="hv-n200" style={btn}>Add money</button>
      <button onClick={() => openSheet({ name: 'transfer', from: box.id, to: box.box })} className="hv-n200" style={btn}>Take out</button>
    </div>
  );
}

/** A new box's name and interest: the same questions here and when a goal makes its own box. */
export function BoxFields({ name, setName, rate, setRate, autoFocus }: { name: string; setName: (v: string) => void; rate: string; setRate: (v: string) => void; autoFocus?: boolean }) {
  return (
    <>
      <FieldLabel m="12px 4px 6px">Name</FieldLabel>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Trip, Emergencies" aria-label="Name" autoFocus={autoFocus} style={textInput} />
      <FieldLabel m="14px 4px 6px">Annual return (% E.A.)</FieldLabel>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface)', borderRadius: 14, padding: '13px 18px' }}>
        <input type="text" inputMode="decimal" placeholder="0" value={rate} onChange={e => setRate(e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Annual return"
          style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
        <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-400)' }}>% E.A.</span>
      </div>
    </>
  );
}

export function NewBoxSheet({ acct }: { acct: string }) {
  const { data: d } = useApp();
  const a = d.accounts.find(x => x.id === acct);
  const [name, setName] = useState(''), [rate, setRate] = useState(''), [amt, setAmt] = useState('');
  if (!a) return null;
  const v = num(amt), tooMuch = v > a.bal + 0.004, ok = !!name.trim() && !tooMuch;
  return (
    <SheetFrame title="New box">
      <span style={{ margin: '0 4px 4px', fontSize: 13.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{`A box inside ${a.name}, with its own interest. The money is still yours and counts in your net worth once.`}</span>
      <BoxFields name={name} setName={setName} rate={rate} setRate={setRate} autoFocus />
      <FieldLabel m="14px 4px 6px">Move into it now</FieldLabel>
      <MoneyInput value={amt} onChange={setAmt} ariaLabel="Move into it now" style={{ ...textInput, fontWeight: 600 }} />
      <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: tooMuch ? 'var(--color-accent-800)' : 'var(--color-neutral-700)' }}>
        {tooMuch ? `${a.name} has ${fmt(a.bal)}.` : num(rate) > 0 && v > 0 ? `About ${fmt(dayGain(v, num(rate), todayISO(), isCOP()))} a day. It comes out of ${a.name}.` : `It comes out of ${a.name}. You can leave it at 0 and add money later.`}
      </span>
      <PrimaryBtn disabled={!ok} onClick={() => {
        setData(x => newBox(x, a, { name, rate: num(rate), amt: v, hue: HUES[x.accounts.length % HUES.length] }));
        openSheet({ name: 'acct', id: acct }); flash(`${name.trim()} created`);
      }}>Create box</PrimaryBtn>
    </SheetFrame>
  );
}
