import { useState } from 'react';
import { setUI } from '../lib/store';
import { TEXT } from '../lib/constants';
import { fmt, tripScale } from '../lib/derive';
import { monthLabel, shortDate } from '../lib/dates';
import { myUid, tripMembers } from '../lib/social';
import { tripMonths, tripSpending } from '../lib/settle';
import { VIZ } from '../ui/charts';
import * as I from '../ui/icons';
import { PageBand } from '../ui/PageBand';
import { Avatar, useSocial } from '../ui/Friend';

/* ---------------- Spending summary ---------------- */
export function TripStatsPage({ id }: { id: string }) {
  const so = useSocial();
  const t = so.trips.find(x => x.id === id);
  const items = so.items[id] ?? [];
  const months = tripMonths(items);
  const [period, setPeriod] = useState<string>('all');
  if (!t) return null;
  const me = myUid(), members = tripMembers(t);
  const s = tripSpending(members, items, me, period, tripScale());
  const mi = months.indexOf(period);
  const label = period === 'all' ? 'All-time spending' : `${monthLabel(period)} spending`;
  // Ring: your share vs everyone else's, with a 2px gap between the two parts.
  const R = 92, W = 22, C = 2 * Math.PI * R, mineLen = s.total ? s.pct * C : 0, gap = s.mine > 0 && s.mine < s.total ? 3 : 0;
  const S = VIZ.series[0];
  return (
    <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 26, background: 'var(--page)' }}>
      <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 40px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <PageBand raw title={`${t.emoji} ${t.name}`} sub={label} back={() => setUI({ page: `trip:${id}` })} backLabel="Back to trip" />

        {/* Period: all time, or one month at a time. Part of the page, so it scrolls away with it. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', borderRadius: 999, padding: 5 }}>
          <button onClick={() => setPeriod('all')} style={{ height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: period === 'all' ? TEXT : 'transparent', color: period === 'all' ? 'var(--on-text)' : TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>All time</button>
          <button aria-label="Previous month" disabled={!months.length || mi === 0} onClick={() => setPeriod(mi < 0 ? months[months.length - 1] : months[Math.max(0, mi - 1)])} style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'transparent', color: TEXT, cursor: 'pointer', opacity: !months.length || mi === 0 ? 0.3 : 1 }}><I.ChevronLeft size={18} /></button>
          <span style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{period === 'all' ? (months.length ? 'Pick a month' : 'No expenses yet') : monthLabel(period)}</span>
          <button aria-label="Next month" disabled={mi < 0 || mi === months.length - 1} onClick={() => setPeriod(months[Math.min(months.length - 1, mi + 1)])} style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'transparent', color: TEXT, cursor: 'pointer', opacity: mi < 0 || mi === months.length - 1 ? 0.3 : 1 }}><I.Chevron size={18} /></button>
        </div>

        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '22px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <div style={{ position: 'relative', width: 230, height: 230 }}>
            <svg width="230" height="230" viewBox="0 0 230 230" role="img" aria-label={`Your share ${Math.round(s.pct * 100)}% of ${fmt(s.total)}`} style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="115" cy="115" r={R} fill="none" stroke={VIZ.track} strokeWidth={W} />
              {s.total > 0 && <circle cx="115" cy="115" r={R} fill="none" stroke={S} strokeOpacity={0.35} strokeWidth={W} strokeDasharray={`${Math.max(0, C - mineLen - gap * 2)} ${C}`} strokeDashoffset={-(mineLen + gap)} />}
              {s.mine > 0 && <circle cx="115" cy="115" r={R} fill="none" stroke={S} strokeWidth={W} strokeLinecap="butt" strokeDasharray={`${Math.max(0, mineLen - gap)} ${C}`} />}
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Total</span>
              <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmt(s.total)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>{s.count === 1 ? '1 expense' : `${s.count} expenses`}</span>
            </div>
          </div>
          <div style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 6, height: 34, borderRadius: 99, background: S, opacity: 0.35 }} />
              <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Total spent by the group</span><span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(s.total)}</span></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 6, height: 34, borderRadius: 99, background: S }} />
              <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Your share</span><span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(s.mine)}</span><span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{Math.round(s.pct * 100)}% of the group's spending</span></span>
            </div>
          </div>
        </div>

        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>Everyone's share</span>
          {s.people.map(p => (
            <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={p.name} size={28} uid={p.id} />
                <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{p.id === me ? 'You' : p.name}</span>
                <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmt(p.share)}</span>
              </div>
              <div style={{ height: 8, borderRadius: 99, background: 'var(--color-neutral-100)', overflow: 'hidden', marginLeft: 38 }}>
                <div style={{ width: `${s.total ? (p.share / s.total) * 100 : 0}%`, height: 8, borderRadius: 99, background: S, opacity: p.id === me ? 1 : 0.45 }} />
              </div>
              <span style={{ marginLeft: 38, fontSize: 12, color: 'var(--color-neutral-600)' }}>paid {fmt(p.paid)} · {s.total ? Math.round((p.share / s.total) * 100) : 0}% of spending</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}

export const tripDateLabel = (iso: string) => shortDate(iso);
