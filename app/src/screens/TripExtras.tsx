import { useState } from 'react';
import { setUI } from '../lib/store';
import { fmt, tripScale } from '../lib/derive';
import { monthLabel, shortDate } from '../lib/dates';
import { myUid, tripMembers } from '../lib/social';
import { tripMonths, tripSpending } from '../lib/settle';
import { VIZ } from '../ui/charts';
import { BandStats, PageBand } from '../ui/PageBand';
import { BandTop } from '../ui/BandTop';
import { RollingMoney } from '../ui/RollingMoney';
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
  // The whole trip first, then back month by month, like the arrows in Insights.
  const steps = [...months, 'all'], at = steps.indexOf(period), to = (i: number) => (steps[i] ? () => setPeriod(steps[i]) : undefined);
  const S = VIZ.series[0];
  return (
    <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 26, background: 'var(--page)' }}>
      <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 40px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <PageBand raw title={t.name} back={() => setUI({ page: `trip:${id}` })} backLabel="Back to trip">
          <BandTop nav={null} step={{ back: to(at - 1), next: to(at + 1) }} label={period === 'all' ? 'The whole trip' : monthLabel(period)} amount={<RollingMoney value={s.total} chip={false} />} sub={s.count === 1 ? '1 expense' : `${s.count} expenses`}>
            <BandStats items={[['Your share', fmt(s.mine)], ['You paid', fmt(s.people.find(p => p.id === me)?.paid ?? 0)]]} />
          </BandTop>
        </PageBand>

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
              <span style={{ marginLeft: 38, fontSize: 12, color: 'var(--color-neutral-600)' }}>{`paid ${fmt(p.paid)} · ${s.total ? Math.round((p.share / s.total) * 100) : 0}%`}</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}

export const tripDateLabel = (iso: string) => shortDate(iso);
