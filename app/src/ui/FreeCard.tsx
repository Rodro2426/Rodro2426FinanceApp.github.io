import type { ReactNode } from 'react';
import type { FreeView } from '../lib/free';
import { fmt, pctOf } from '../lib/derive';
import { monthName, shortDate } from '../lib/dates';
import { LINE, RED } from '../lib/constants';
import { Bar } from './bits';

const row = (label: string, value: string, sub?: string, strong?: boolean, color?: string): ReactNode => (
  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, padding: '11px 0', borderBottom: strong ? 0 : `1px solid ${LINE}` }}>
    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <span style={{ fontSize: 15, fontWeight: strong ? 700 : 600 }}>{label}</span>
      {sub && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span>}
    </span>
    <span style={{ fontSize: strong ? 17 : 15, fontWeight: 700, whiteSpace: 'nowrap', color }}>{value}</span>
  </div>
);

/** How "free to spend" is worked out, line by line (lib/free.ts). */
export function FreeBreakdown({ v }: { v: FreeView }) {
  const trip = v.kind === 'trip';
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px 6px' }}>
      {trip ? row('Vacation budget', fmt(v.income), `${shortDate(v.from)} – ${shortDate(v.to)}`) : row('Month income', fmt(v.income))}
      {!trip && row('Bills and subscriptions', fmt(-v.bills), v.billsLeft > 0 ? `${fmt(v.billsLeft)} still to pay` : v.bills > 0 ? 'All paid' : undefined)}
      {row('Spent', fmt(-v.spent), trip ? `since ${shortDate(v.from)}` : undefined)}
      <div style={{ margin: '0 0 2px' }}><Bar pct={v.left < 0 ? '100%' : pctOf(v.spent, Math.max(0, v.budget))} h={6} track="var(--color-neutral-100)" fill={v.left < 0 ? RED : 'oklch(0.62 0.12 160)'} /></div>
      {row(trip ? 'Left for the vacation' : `Free in ${monthName(v.from.slice(0, 7))}`, fmt(v.left), v.left > 0 ? `${fmt(v.today.budget)} a day until ${shortDate(v.to)}` : undefined, true, v.left < 0 ? RED : undefined)}
    </div>
  );
}
