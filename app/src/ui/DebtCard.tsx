// One debt in a single card (what it was for, when, when it comes back, and what you can do), and the history with a person.
// A person's page shows these directly; the debt sheet shows the same card.
import type { CSSProperties, ReactNode } from 'react';
import { useApp, openSheet } from '../lib/store';
import { LINE, RED, TEXT } from '../lib/constants';
import { fmt } from '../lib/derive';
import { daysBetween, shortDate } from '../lib/dates';
import { debtTiming, isOpen, leftOf, paidOf, settledOn, tookOnText } from '../lib/debts';
import type { Data, Debt } from '../lib/types';
import { Bar } from './bits';
import { Fit } from './Fit';
import * as I from './icons';

const GREEN = 'var(--money-in)', SOFT = 'var(--color-neutral-700)';
const CARD: CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 };

/** How a debt with a friend is shared: waiting for them, accepted, declined, or no longer shared. */
export function shareLabel(x: Debt): { text: string; color: string } | null {
  if (!x.friend || !x.share) return null;
  if (x.share === 'pending') return { text: `Waiting for ${x.name} to accept`, color: 'oklch(0.55 0.12 70)' };
  if (x.share === 'accepted') return { text: `Shared with ${x.name}`, color: GREEN };
  if (x.share === 'declined') return { text: `${x.name} declined it. Only you see it.`, color: RED };
  return { text: `${x.name} removed it. Only you see it now.`, color: 'var(--color-neutral-600)' };
}

/** "in 24 days", "today" or "3 days late". */
function dueIn(due: string, today: string) {
  const n = daysBetween(today, due);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 0 ? `In ${n} days` : n === -1 ? '1 day late' : `${-n} days late`;
}

/** `big`: the amount leads the card (the sheet). `only`: it isn't written here, the page's band already says it. */
export function DebtCard({ x, today, onEdit, big, only }: { x: Debt; today: string; onEdit: () => void; big?: boolean; only?: boolean }) {
  const { data: d } = useApp();
  const left = leftOf(x), paid = paidOf(x), took = tookOnText(x), owed = x.dir === 'owed', open = isOpen(x);
  const acct = x.acct ? d.accounts.find(a => a.id === x.acct)?.name ?? 'a deleted account' : '';
  const t = debtTiming(d, x, today), share = shareLabel(x), late = !!x.due && open && x.due < today;
  const color = !open ? SOFT : owed ? GREEN : RED;
  const fact = (label: string, value: ReactNode, sub?: ReactNode, subColor = SOFT) => (
    <div style={{ minWidth: 0, background: 'var(--color-neutral-100)', borderRadius: 16, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 1 }}>
      <span style={{ fontSize: 12, color: SOFT }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: subColor, overflowWrap: 'anywhere' }}>{sub}</span>}
    </div>
  );
  const line = (dot: string, text: string) => (
    <span style={{ display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.4, color: SOFT }}>
      <i aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 99, background: dot, flex: 'none', marginTop: 6 }} /><span>{text}</span>
    </span>
  );
  const btn: CSSProperties = { minWidth: 0, minHeight: 48, padding: '6px 10px', borderRadius: 999, border: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.15, cursor: 'pointer' };
  return (
    <div style={CARD}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 700, lineHeight: 1.25, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.note ? <span translate="no">{x.note}</span> : owed ? 'You lent them money' : 'They lent you money'}</span>
        {!big && !only && <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color }}>{fmt(left)}</span>}
        <button onClick={onEdit} aria-label="Edit debt" className="hit hv-n200" style={{ width: 34, height: 34, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none', padding: 0 }}><I.Pencil size={15} /></button>
      </div>
      {big && <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 13, color: SOFT }}>{open ? 'Still owed' : took ?? 'Paid back in full'}</span>
        <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15, color }}><Fit t={fmt(open ? left : took ? x.pays.reduce((s, p) => s + (p.lost || p.off ? p.amt : 0), 0) : x.amt)} /></span>
      </span>}
      {open && paid > 0.004 && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Bar pct={`${Math.min(100, (paid / x.amt) * 100)}%`} h={8} track="var(--color-neutral-100)" fill={GREEN} />
        <span style={{ fontSize: 12, color: SOFT }}>{`${fmt(paid)} of ${fmt(x.amt)} paid back`}</span>
      </div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
        {fact(owed ? 'You lent it' : 'You got it', shortDate(x.date), acct ? (owed ? `With ${acct}` : `Into ${acct}`) : 'No account')}
        {!open ? fact('Closed on', shortDate(settledOn(x) ?? x.date)) : fact(owed ? 'Pays you back' : 'You pay it back', x.due ? shortDate(x.due) : 'No date', x.due ? dueIn(x.due, today) : undefined, late ? RED : SOFT)}
      </div>
      {((open && t.text) || share || (!open && took && !owed)) && <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {open && t.text && line(t.tone === 'ok' ? GREEN : 'oklch(0.7 0.14 70)', t.text)}
        {!open && took && !owed && line(GREEN, `You don't owe ${x.name} this anymore.`)}
        {share && line(share.color, share.text)}
      </div>}
      {open && <div style={{ display: 'grid', gridTemplateColumns: owed ? 'minmax(0,1fr) minmax(0,1fr)' : 'minmax(0,1fr)', gap: 8 }}>
        {owed && <button onClick={() => openSheet({ name: 'debtLost', id: x.id })} className="hv-n200 pr97" style={{ ...btn, background: 'var(--color-neutral-100)', color: TEXT }}>Won't pay me back</button>}
        <button onClick={() => openSheet({ name: 'debtPay', id: x.id })} className="hv-acc600 pr97" style={{ ...btn, background: 'var(--action)', color: 'var(--action-ink)' }}>{owed ? 'Paid me back' : 'I paid it back'}</button>
      </div>}
    </div>
  );
}

interface Event { key: string; debt: string; date: string; ts: number; text: string; sub: string; amt: number; kind: 'out' | 'in' | 'lost' }
/** Everything that happened with someone, newest first: what was lent, what was paid back and what you took on. */
export function debtEvents(d: Data, debts: Debt[]): Event[] {
  const name = (id?: string) => d.accounts.find(a => a.id === id)?.name ?? '';
  return debts.flatMap(x => {
    const owed = x.dir === 'owed', mk = (key: string, date: string, ts: number, text: string, acct: string, amt: number, kind: Event['kind']): Event => ({ key, debt: x.id, date, ts, text, sub: [x.note, acct].filter(Boolean).join(' · '), amt, kind });
    return [mk(x.id, x.date, x.ts, owed ? 'You lent' : 'You borrowed', name(x.acct), x.amt, owed ? 'out' : 'in'),
      ...x.pays.map(p => mk(p.id, p.date, p.ts, p.lost ? 'You took it on' : p.off ? `${x.name} took it on` : owed ? 'Paid you back' : 'You paid back', name(p.acct), p.amt, p.lost || p.off ? 'lost' as const : owed ? 'in' as const : 'out' as const))];
  }).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
}

export function DebtHistory({ debts, all, onAll }: { debts: Debt[]; all: boolean; onAll: () => void }) {
  const { data: d } = useApp();
  const events = debtEvents(d, debts), shown = all ? events : events.slice(0, 6);
  return (
    <div style={{ ...CARD, gap: 0, padding: '14px 16px 6px' }}>
      <span style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>History</span>
      {shown.map((e, i) => (
        <button key={e.key} onClick={() => openSheet({ name: 'debt', id: e.debt })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 6px', margin: '0 -6px', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
          <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)', color: e.kind === 'in' ? GREEN : TEXT }}>
            {e.kind === 'lost' ? <I.X size={15} sw={2.6} /> : <span style={{ display: 'flex', rotate: e.kind === 'in' ? '180deg' : '0deg' }}><I.ArrowUp size={16} sw={2.4} /></span>}
          </span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{e.text}</span>
            <span style={{ fontSize: 12, color: SOFT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><span>{shortDate(e.date)}</span>{e.sub && <span translate="no"> · {e.sub}</span>}</span>
          </span>
          <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: e.kind === 'in' ? GREEN : TEXT }}>{fmt(e.amt)}</span>
        </button>
      ))}
      {events.length > shown.length && <button onClick={onAll} style={{ border: 0, borderTop: `1px solid ${LINE}`, background: 'transparent', color: 'var(--brand)', fontSize: 14, fontWeight: 700, padding: '12px 0 10px', cursor: 'pointer' }}>See all</button>}
    </div>
  );
}
