// How "free to spend" is worked out (lib/free.ts), read top to bottom like a sum: what you have, what still goes out,
// a heavy rule, and the result. In "Just the month" both groups start folded (a big total with an arrow); open one to
// see every account, person, card, bill and debt on its own line, and tap a line to leave it out and try a scenario.
import { useState, type ReactNode } from 'react';
import { toggleFreePart, type FreePart, type FreeView } from '../lib/free';
import { setData, useApp } from '../lib/store';
import { fmt, plural } from '../lib/derive';
import { monthName, shortDate, todayISO } from '../lib/dates';
import { LINE, RED, ink, tint } from '../lib/constants';
import { AcctBadge, BillBadge } from './bits';
import * as I from './icons';

const money = (n: number) => (n > 0 ? '+' : '') + fmt(n);

/** The round tick at the start of a row: filled cobalt when the line counts, an empty ring when it's left out. */
const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? 'var(--band)' : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px var(--color-neutral-300)', color: '#fff', transition: 'background-color .18s, box-shadow .18s' }}>
    {on && <I.Check size={13} />}
  </span>
);

/** What a line is, in words: the account type, the card's pay-by day, the bill's due day, who owes whom. */
function useLine(p: FreePart, today: string): { badge: ReactNode; sub: string; late: boolean } {
  const { data: d } = useApp();
  const late = !!p.due && p.due < today;
  if (p.kind === 'acct' || p.kind === 'card') {
    const a = d.accounts.find(x => x.id === p.ref);
    const badge = <AcctBadge photo={a?.photo} initial={p.name.trim().charAt(0).toUpperCase()} size={34} radius={11} bg={tint(a?.hue ?? 250)} color={ink(a?.hue ?? 250)} fs={14} bank={p.name} />;
    if (p.kind === 'acct') return { badge, sub: a?.kind ?? '', late: false };
    return { badge, sub: p.due ? (late ? `Overdue since ${shortDate(p.due)}` : `Pay by ${shortDate(p.due)}`) : 'Credit card', late };
  }
  if (p.kind === 'bill') {
    const b = d.bills.find(x => x.id === p.ref);
    return { badge: b ? <BillBadge b={b} size={34} radius={11} /> : null, sub: late ? `Overdue since ${shortDate(p.due!)}` : `Due ${shortDate(p.due!)}`, late };
  }
  const badge = <AcctBadge initial={p.name.trim().charAt(0).toUpperCase()} size={34} radius={999} bg="var(--color-neutral-100)" color="var(--color-neutral-700)" fs={14} />;
  const sub = p.kind === 'owed' ? (p.due ? `Owes you, by ${shortDate(p.due)}` : 'Owes you') : (p.due ? `You owe them, by ${shortDate(p.due)}` : 'You owe them');
  return { badge, sub, late };
}

function PartRow({ p, last, today }: { p: FreePart; last: boolean; today: string }) {
  const { badge, sub, late } = useLine(p, today);
  return (
    <button role="checkbox" aria-checked={p.on} aria-label={`Count ${p.name}`} onClick={() => setData(x => toggleFreePart(x, p.key))} className="hv-n100"
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', border: 0, borderBottom: last ? 0 : `1px solid ${LINE}`, background: 'transparent', color: 'var(--color-text)', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
      <Tick on={p.on} />
      <span style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, opacity: p.on ? 1 : 0.45, transition: 'opacity .18s' }}>
        {badge}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
          {sub && <span style={{ fontSize: 12, fontWeight: late ? 700 : 500, color: late ? RED : 'var(--color-neutral-700)' }}>{sub}</span>}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textDecoration: p.on ? 'none' : 'line-through' }}>{money(p.amt)}</span>
      </span>
    </button>
  );
}

/** A folded group: its name, what's in it in plain words, its total (only lines that count) and an arrow. Open, every line. */
function Group({ title, parts, counts, today, line }: { title: string; parts: FreePart[]; counts: string[]; today: string; line?: boolean }) {
  const [open, setOpen] = useState(false);
  const total = parts.filter(p => p.on).reduce((a, p) => a + p.amt, 0), off = parts.filter(p => !p.on).length;
  return (
    <div style={{ borderBottom: line ? `1px solid ${LINE}` : 0 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="hv-n100"
        style={{ width: '100%', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 0', border: 0, background: 'transparent', color: 'var(--color-text)', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{title}</span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{money(total)}</span>
          {/* What's inside, in plain words; each piece is its own text so it translates whole, the dot after it. */}
          <span style={{ display: 'flex', flexWrap: 'wrap', columnGap: 6, fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-neutral-700)' }}>
            {[...counts, ...(off > 0 ? [plural(off, 'line left out', 'lines left out')] : [])].map((c, i, all) => (
              <span key={c} style={{ whiteSpace: 'nowrap', fontWeight: off > 0 && i === all.length - 1 ? 700 : 500 }}><span>{c}</span>{i < all.length - 1 ? ' ·' : ''}</span>
            ))}
          </span>
        </span>
        <span aria-hidden="true" style={{ width: 32, height: 32, marginTop: 2, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)', color: 'var(--color-text)', transform: `rotate(${open ? 180 : 0}deg)`, transition: 'transform .25s cubic-bezier(.23, 1, .32, 1)' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </button>
      {/* Grows from 0 to its own height (grid rows 0fr → 1fr), so opening slides the lines in. */}
      <div style={{ display: 'grid', gridTemplateRows: open ? '1fr' : '0fr', transition: 'grid-template-rows .28s cubic-bezier(.32, .72, 0, 1)' }}>
        <div inert={!open} style={{ overflow: 'hidden', minHeight: 0 }}>
          <div style={{ paddingBottom: 6 }}>
            {parts.length ? parts.map((p, i) => <PartRow key={p.key} p={p} last={i === parts.length - 1} today={today} />) : <span style={{ display: 'block', padding: '4px 0 10px', fontSize: 13, color: 'var(--color-neutral-700)' }}>Nothing here.</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The result under the heavy rule: the free amount, big, and what it gives per day. */
const Result = ({ label, v }: { label: string; v: FreeView }) => (
  <div style={{ borderTop: '2px solid var(--color-text)', marginTop: 10, padding: '12px 0 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{label}</span>
      <span style={{ fontSize: 12.5, color: 'var(--color-neutral-700)' }}>{v.left > 0 ? `${fmt(v.today.budget)} a day until ${shortDate(v.to)}` : 'Nothing free until money comes in'}</span>
    </span>
    <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: v.left < 0 ? RED : undefined }}>{fmt(v.left)}</span>
  </div>
);

const Note = ({ children }: { children: ReactNode }) => <span style={{ display: 'block', fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{children}</span>;
const count = (n: number, one: string, many: string) => (n ? [plural(n, one, many)] : []);

export function FreeBreakdown({ v }: { v: FreeView }) {
  const today = todayISO();
  const card: React.CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: '2px 16px 16px', display: 'flex', flexDirection: 'column' };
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
  const of = (k: FreePart['kind']) => v.parts.filter(p => p.kind === k);
  const have = [...of('acct'), ...of('owed')], out = [...of('card'), ...of('bill'), ...of('iowe')];
  const anyOff = v.parts.some(p => !p.on);
  return (
    <div style={card}>
      <Group title="What you have" parts={have} today={today} line
        counts={[...count(of('acct').length, 'account', 'accounts'), ...count(of('owed').length, 'person owes you', 'people owe you')]} />
      <Group title="What still goes out" parts={out} today={today}
        counts={[...count(of('card').length, 'card', 'cards'), ...count(of('bill').length, 'bill to pay', 'bills to pay'), ...count(of('iowe').length, 'debt', 'debts')]} />
      <Result label={`Free in ${monthName(v.from.slice(0, 7))}`} v={v} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <Note>{anyOff ? 'Lines you untick are left out, here and on Home.' : 'Open a group and untick a line to leave it out and see another scenario.'}</Note>
        {v.spent > 0 && <Note>{`You've spent ${fmt(v.spent)} this month; it's already in these balances.`}</Note>}
        {anyOff && <button onClick={() => setData(x => ({ settings: { ...x.settings, freeOff: [] } }))} className="hv-n200" style={{ alignSelf: 'flex-start', height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-text)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>Count everything again</button>}
      </div>
    </div>
  );
}
