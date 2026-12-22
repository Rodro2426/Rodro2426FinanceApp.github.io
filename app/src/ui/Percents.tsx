// Insights → Your percentages: a donut of where the month's income goes, and under it each group against its guide
// (50/30/20) with a sentence on why it's fine or what to change (lib/shares.ts).
import { useState } from 'react';
import type { Data } from '../lib/types';
import { monthName, prevMonthKey, type Ctx } from '../lib/dates';
import { fmt } from '../lib/derive';
import { nextMonthKey } from '../lib/free';
import { boxAccounts } from '../lib/goals';
import { GUIDE, PARTS, PART_NAME, advice, hasBefore, heavy, sharesOf, type Part, type Shares } from '../lib/shares';
import { openSheet } from '../lib/store';
import { LINE, TEXT } from '../lib/constants';
import { VIZ } from './charts';
import * as I from './icons';

const SUB = 'var(--color-neutral-700)';
export const partColor = (p: Part) => VIZ.series[PARTS.indexOf(p)];
export const softColor = (p: Part) => `color-mix(in srgb, ${partColor(p)} 38%, transparent)`;

/** The donut with each share written next to its slice (the app's Donut has no room for labels). */
function Pie({ s }: { s: Shares }) {
  const parts = [...PARTS.map(p => ({ key: p as string, name: PART_NAME[p], v: s[p].total, pct: s[p].pct, color: partColor(p) })),
    { key: 'free', name: s.closed ? 'Adjustments' : 'Free', v: s.free, pct: s.freePct, color: 'var(--color-neutral-200)' }].filter(x => x.v > 0 && x.pct > 0);
  const R = 66, C = 2 * Math.PI * R, all = parts.reduce((a, x) => a + x.v, 0) || 1, gap = parts.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = parts.map(x => {
    const f = x.v / all, mid = (at + f / 2) * 2 * Math.PI - Math.PI / 2, o = { ...x, f, off: at, x: 165 + Math.cos(mid) * 126, y: 112 + Math.sin(mid) * 102 };
    at += f; return o;
  });
  const label = { fontSize: 12, fontWeight: 600, fill: SUB } as const;
  return (
    <svg viewBox="0 -12 330 254" style={{ display: 'block', width: '100%', maxWidth: 360, alignSelf: 'center', overflow: 'visible' }}>
      {arcs.map(a => <circle key={a.key} cx={165} cy={112} r={R} transform="rotate(-90 165 112)" style={{ fill: 'none', stroke: a.color, strokeWidth: 34, strokeDasharray: `${Math.max(0.5, a.f * C - gap)} ${C}`, strokeDashoffset: -a.off * C }} />)}
      {/* A thin free slice next to another thin one would write over its label. */}
      {arcs.filter(a => a.key !== 'free' || a.f >= 0.08).map(a => (
        <g key={a.key} textAnchor="middle">
          <text x={a.x} y={a.y} style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.03em', fill: TEXT }}>{`${a.pct}%`}</text>
          <text x={a.x} y={a.y + 15} style={label}>{a.name}</text>
        </g>
      ))}
      <g textAnchor="middle">
        <text x={165} y={114} style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.03em', fill: TEXT }}>{`${PARTS.filter(p => s[p].ok).length} of 3`}</text>
        <text x={165} y={131} style={label}>goals</text>
      </g>
    </svg>
  );
}

const arrow = { width: 44, height: 44, margin: '-12px 0', border: 0, background: 'transparent', color: SUB, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const;

export function Percents({ d, c }: { d: Data; c: Ctx }) {
  const [month, setMonth] = useState(c.month);
  const s = sharesOf(d, c, month), empty = !s || (!s.items.length && !s.closed), back = hasBefore(d, month), now = month === c.month;
  const say = s && advice(s), top = Math.min(100, Math.max(70, ...(s ? PARTS.map(p => s[p].pct) : []))), big = s && !s.need.ok && heavy(s);
  const canGoal = boxAccounts(d).length > 0 && d.goals.some(g => g.saved < g.target);
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>Your percentages</span>
        {back && <button aria-label="Previous month" onClick={() => setMonth(prevMonthKey(month))} style={{ ...arrow, transform: 'rotate(180deg)' }}><I.Chevron size={14} /></button>}
        <span style={{ fontSize: 13, color: SUB }}>{monthName(month)}</span>
        {!now && <button aria-label="Next month" onClick={() => setMonth(nextMonthKey(month))} style={{ ...arrow, marginRight: -14 }}><I.Chevron size={14} /></button>}
      </div>
      {empty || !say ? <>
        <span style={{ fontSize: 14, lineHeight: 1.45, color: SUB, marginTop: 6 }}>{!s ? 'Add what you earn in a month and you\'ll see how much goes to needs, wants and savings.' : 'Add an expense or a pocket and you\'ll see how much goes to needs, wants and savings.'}</span>
        {!s && now && <button onClick={() => openSheet({ name: 'incomeMonth' })} style={{ ...btn, marginTop: 12 }}>Add my income</button>}
      </> : <>
        <span style={{ fontSize: 13, color: SUB, marginTop: 4 }}>{s.closed ? `How your month ended, out of ${fmt(s.income)} of income` : `How your month would end, out of ${fmt(s.income)} of income`}</span>
        <Pie s={s} />
        {!s.closed && s.freePct > 0 && <span style={{ fontSize: 13, lineHeight: 1.45, color: SUB, margin: '0 0 14px' }}>{`Free: ${fmt(s.free)} of your income with no use yet. What you don't spend counts as savings when the month ends.`}</span>}
        {PARTS.map(p => {
          const x = s[p], w = (n: number) => `${Math.min(100, n / s.income * 10000 / top)}%`, at = `${GUIDE[p] / top * 100}%`;
          const chip = x.ok ? '✓ Good' : p === 'save' ? (s.closed ? `${fmt(x.gap)} short` : `↑ Add ${fmt(x.gap)}`) : s.closed || (p === 'need' && big) ? `+${fmt(x.gap)}` : `↓ Cut ${fmt(x.gap)}`;
          return (
            <div key={p} style={{ borderTop: `1px solid ${LINE}`, padding: '6px 0 14px' }}>
              <button onClick={() => openSheet({ name: 'share', part: p, month })} style={{ width: '100%', minHeight: 44, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 0, border: 0, background: 'transparent', color: TEXT, font: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                <span style={{ width: 12, height: 12, borderRadius: 4, background: partColor(p), flex: 'none' }} />
                <span style={{ fontSize: 15.5, fontWeight: 700 }}>{PART_NAME[p]}</span>
                <span style={{ fontSize: 12.5, fontWeight: 700, padding: '4px 9px', borderRadius: 999, whiteSpace: 'nowrap', background: x.ok ? 'var(--tip-bg)' : 'var(--guide-bg)', color: x.ok ? 'var(--tip-ink)' : 'var(--guide-ink)' }}>{chip}</span>
                <span style={{ marginLeft: 'auto', fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em' }}>{`${x.pct}%`}</span>
                <I.Chevron size={14} color="var(--color-neutral-500)" />
              </button>
              <div style={{ position: 'relative', display: 'flex', gap: 2, height: 10, borderRadius: 5, background: 'var(--color-neutral-200)' }}>
                {x.now > 0 && <span style={{ width: w(x.now), background: partColor(p), borderRadius: x.left > 0 ? '5px 0 0 5px' : 5 }} />}
                {x.left > 0 && <span style={{ width: w(x.left), background: softColor(p), borderRadius: x.now > 0 ? '0 5px 5px 0' : 5 }} />}
                <span style={{ position: 'absolute', left: at, top: -4, width: 3, height: 18, marginLeft: -1.5, borderRadius: 2, background: TEXT, boxShadow: '0 0 0 2px var(--surface-solid)' }} />
              </div>
              <div style={{ position: 'relative', height: 22, fontSize: 12, fontWeight: 700 }}>
                <span style={{ position: 'absolute', top: 5, left: at, transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}>{p === 'save' ? `Goal: at least ${GUIDE[p]}%` : `Goal: up to ${GUIDE[p]}%`}</span>
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.45, color: SUB, marginTop: 2 }}>{say[p]}</div>
              {p === 'save' && s.can > 0 && <button onClick={() => openSheet(canGoal ? { name: 'setAside', amt: s.can } : { name: 'newGoal' })} style={{ ...btn, marginTop: 11 }}>{canGoal ? `Set aside ${fmt(s.can)}` : 'Create a savings goal'}</button>}
            </div>
          );
        })}
        {PARTS.some(p => s[p].left > 0) && <div style={{ display: 'flex', gap: 16, borderTop: `1px solid ${LINE}`, paddingTop: 12, fontSize: 12, color: SUB }}>
          {([['Already used', 1], ['Still to spend', 0.38]] as const).map(([t, o]) => <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 8, borderRadius: 3, background: 'currentColor', opacity: o }} />{t}</span>)}
        </div>}
      </>}
    </div>
  );
}
const btn = { alignSelf: 'flex-start', minHeight: 44, padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--tip-btn)', color: 'var(--tip-btn-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' } as const;
