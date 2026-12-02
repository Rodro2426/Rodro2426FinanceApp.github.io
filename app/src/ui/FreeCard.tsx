// How "free to spend" is worked out (lib/free.ts), read top to bottom like a sum: what you have, what still goes out,
// a heavy rule, and the result. In "Just the month" every line is a row you tap to leave it out and try another scenario.
import type { ReactNode } from 'react';
import { toggleFreePart, type FreePart, type FreeView } from '../lib/free';
import { setData, useApp } from '../lib/store';
import { fmt } from '../lib/derive';
import { monthName, shortDate } from '../lib/dates';
import { LINE, RED, ink, tint } from '../lib/constants';
import { AcctBadge } from './bits';
import { IconTile } from './HomeBoxes';
import * as I from './icons';

const PART: Record<Exclude<FreePart['kind'], 'acct'>, [label: string, icon: string]> = {
  owed: ['People owe you', 'pk:people'], cards: ['Your cards', 'pk:card'], bills: ['Bills still to pay', 'pk:receipt'], iowe: ['You owe', 'pk:people']
};
const money = (n: number) => (n > 0 ? '+' : '') + fmt(n);

/** The round tick at the start of a row: filled cobalt when the line counts, an empty ring when it's left out. */
const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? 'var(--band)' : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px var(--color-neutral-300)', color: '#fff', transition: 'background-color .18s, box-shadow .18s' }}>
    {on && <I.Check size={13} />}
  </span>
);

function PartRow({ p, last }: { p: FreePart; last: boolean }) {
  const { data: d } = useApp();
  const a = p.kind === 'acct' ? d.accounts.find(x => 'acct:' + x.id === p.key) : undefined;
  const [label, icon] = p.kind === 'acct' ? [p.name!, ''] : PART[p.kind];
  return (
    <button role="checkbox" aria-checked={p.on} aria-label={`Count ${label}`} onClick={() => setData(x => toggleFreePart(x, p.key))} className="hv-n100"
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', border: 0, borderBottom: last ? 0 : `1px solid ${LINE}`, background: 'transparent', color: 'var(--color-text)', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
      <Tick on={p.on} />
      <span style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, opacity: p.on ? 1 : 0.45, transition: 'opacity .18s' }}>
        {a ? <AcctBadge photo={a.photo} initial={a.name.trim().charAt(0).toUpperCase()} size={34} radius={11} bg={tint(a.hue)} color={ink(a.hue)} fs={14} bank={a.name} /> : <IconTile code={icon} size={34} bg="var(--color-neutral-100)" color="var(--color-neutral-700)" />}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
          {a && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{a.kind}</span>}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textDecoration: p.on ? 'none' : 'line-through' }}>{money(p.amt)}</span>
      </span>
    </button>
  );
}

/** A group's title with what it adds up to (only the lines that count). */
const GroupHead = ({ title, total }: { title: string; total: number }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '14px 0 4px' }}>
    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{title}</span>
    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)', fontVariantNumeric: 'tabular-nums' }}>{money(total)}</span>
  </div>
);

/** The result under the heavy rule: the free amount, big, and what it gives per day. */
const Result = ({ label, v }: { label: string; v: FreeView }) => (
  <div style={{ borderTop: '2px solid var(--color-text)', marginTop: 6, padding: '12px 0 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{label}</span>
      <span style={{ fontSize: 12.5, color: 'var(--color-neutral-700)' }}>{v.left > 0 ? `${fmt(v.today.budget)} a day until ${shortDate(v.to)}` : 'Nothing free until money comes in'}</span>
    </span>
    <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: v.left < 0 ? RED : undefined }}>{fmt(v.left)}</span>
  </div>
);

const Note = ({ children }: { children: ReactNode }) => <span style={{ display: 'block', fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{children}</span>;

export function FreeBreakdown({ v }: { v: FreeView }) {
  const card: React.CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: '4px 16px 16px', display: 'flex', flexDirection: 'column' };
  if (v.kind === 'trip') {
    const plain = (label: string, amt: number, sub: string) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${LINE}` }}>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span><span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span></span>
        <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{money(amt)}</span>
      </div>
    );
    return <div style={card}>
      {plain('Vacation budget', v.income, `${shortDate(v.from)} – ${shortDate(v.to)}`)}
      {plain('Spent', -v.spent, `since ${shortDate(v.from)}`)}
      <Result label="Left for the vacation" v={v} />
    </div>;
  }
  const have = v.parts.filter(p => p.kind === 'acct' || (p.kind === 'owed' && p.amt)), out = v.parts.filter(p => p.kind === 'cards' || p.kind === 'bills' || (p.kind === 'iowe' && p.amt));
  const sum = (ps: FreePart[]) => ps.filter(p => p.on).reduce((a, p) => a + p.amt, 0), anyOff = v.parts.some(p => !p.on);
  return (
    <div style={card}>
      <GroupHead title="What you have" total={sum(have)} />
      {have.map((p, i) => <PartRow key={p.key} p={p} last={i === have.length - 1} />)}
      <GroupHead title="What still goes out" total={sum(out)} />
      {out.map((p, i) => <PartRow key={p.key} p={p} last={i === out.length - 1} />)}
      <Result label={`Free in ${monthName(v.from.slice(0, 7))}`} v={v} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <Note>{anyOff ? 'Lines you untick are left out, here and on Home.' : 'Untick a line to leave it out and see another scenario.'}</Note>
        {v.spent > 0 && <Note>{`You've spent ${fmt(v.spent)} this month; it's already in these balances.`}</Note>}
        {anyOff && <button onClick={() => setData(x => ({ settings: { ...x.settings, freeOff: [] } }))} className="hv-n200" style={{ alignSelf: 'flex-start', height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-text)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>Count everything again</button>}
      </div>
    </div>
  );
}
