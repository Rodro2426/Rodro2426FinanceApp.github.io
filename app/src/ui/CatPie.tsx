// Insights' main chart, on the band: where the week, month or year has gone, as a pie by category. The middle shows the
// total against what's usual; tapping a slice or its row shows that category and opens its purchases. Two siblings: the
// pie and its sentence (the band covers only that, see ScreenBand) and, under the band, the card with the list.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { openSheet, setUI } from '../lib/store';
import { hexOfColor, isCustomColor } from '../lib/constants';
import { fmt, plural } from '../lib/derive';
import { monthName, type Ctx } from '../lib/dates';
import { catPie, offUsual, type PieMode, type PieRow } from '../lib/insights';
import type { Data } from '../lib/types';
import { catHue } from './CategoryPicker';

/** Slices shown before the small categories join in "The rest". */
const MAX = 6;
/** Slice and label colors on the band: the category's own hue, light enough to read on cobalt in both themes. */
function colors(name: string | null): { fill: string; ink: string } {
  if (name === null) return { fill: '#e6e8ee', ink: '#1a2a6e' };
  const h = catHue(name);
  if (!isCustomColor(h)) return { fill: `oklch(0.81 0.115 ${h})`, ink: `oklch(0.3 0.085 ${h})` };
  // A picked color can be as dark as the band: lighten it until it stands out.
  let rgb = [1, 3, 5].map(i => parseInt(hexOfColor(h).slice(i, i + 2), 16));
  while (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 170) rgb = rgb.map(v => Math.min(255, Math.round(v + (255 - v) * 0.15) + 1));
  return { fill: `rgb(${rgb.join(',')})`, ink: '#141a33' };
}

const C = 150, R = 146, r0 = 84;
const at = (rad: number, a: number) => `${(C + rad * Math.cos(a)).toFixed(2)} ${(C + rad * Math.sin(a)).toFixed(2)}`;
/** A ring slice from angle a to b, with a gap on each side. The whole ring is drawn as two halves (an arc can't close on itself). */
function slicePath(a: number, b: number): string {
  if (b - a > 2 * Math.PI - 0.001) return `M${at(R, a)}A${R} ${R} 0 0 1 ${at(R, a + Math.PI)}A${R} ${R} 0 0 1 ${at(R, a)}M${at(r0, a)}A${r0} ${r0} 0 0 0 ${at(r0, a + Math.PI)}A${r0} ${r0} 0 0 0 ${at(r0, a)}Z`;
  const g = Math.min(3, (b - a) * r0 / 3), big = b - a > Math.PI ? 1 : 0;
  return `M${at(R, a + g / R)}A${R} ${R} 0 ${big} 1 ${at(R, b - g / R)}L${at(r0, b - g / r0)}A${r0} ${r0} 0 ${big} 0 ${at(r0, a + g / r0)}Z`;
}

type Slice = Omit<PieRow, 'name'> & { name: string | null };
const label = (x: Slice) => x.name ?? 'The rest';
const pct = (x: number) => (x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);

/** Why a category is off its usual: more or fewer purchases, or pricier ones. Each sentence is its own text (for Spanish). */
function why(x: Slice, mode: PieMode, year: string): string[] {
  if (x.name === null) return ['Your smaller categories together.'];
  if (x.usual == null || x.usualN == null) return [plural(x.n, 'purchase') + '.'];
  const off = offUsual(x), usualN = Math.round(x.usualN), last = String(Number(year) - 1);
  if (off == null) return [`${x.name}: about the same as always.`];
  if (x.n === 0) return [mode === 'year' ? `${x.name}: nothing yet; by this day in ${last} it was ${fmt(x.usual)}.` : `${x.name}: nothing yet; by now it's usually ${fmt(x.usual)}.`];
  if (usualN < 1) return [mode === 'week' ? `${x.name}: not something you pay every week.` : mode === 'month' ? `${x.name}: not something you pay every month.` : `${x.name}: nothing by this day in ${last}.`];
  const more = off > 0, each = (x.sum / x.n) / (x.usual / x.usualN) - 1;
  const out = [mode === 'year' ? (more ? `${x.name}: ${fmt(off)} more than by this day in ${last}.` : `${x.name}: ${fmt(-off)} less than by this day in ${last}.`) : more ? `${x.name}: ${fmt(off)} more than usual.` : `${x.name}: ${fmt(-off)} less than usual.`];
  const steady = Math.abs(each) > 0.05 && each > 0 === more;
  if (x.n === usualN && x.n === 1) out.push(steady ? (more ? 'One purchase, as always, but it cost more.' : 'One purchase, as always, but it cost less.') : 'One purchase, as always.');
  else if (x.n === usualN) out.push(steady ? (more ? 'As many purchases as always, but each one cost more.' : 'As many purchases as always, but each one cost less.') : 'As many purchases as always.');
  else {
    out.push(mode === 'year' ? `${plural(x.n, 'purchase')}; ${last} had ${usualN}.` : `${plural(x.n, 'purchase')}; you usually make ${usualN}.`);
    if (x.n > 1 && Math.abs(each) > 0.15) out.push(each > 0 ? 'Each one cost more.' : 'Each one cost less.');
  }
  return out;
}

export function CatPie({ d, c, mode, desk, top: tabs }: { d: Data; c: Ctx; mode: PieMode; desk?: boolean; /** Goes over the pie, on the band. */ top: ReactNode }) {
  const [pick, setPick] = useState<string | null | undefined>(undefined); // undefined: nothing picked; null: "The rest"
  const p = catPie(d, c, mode), year = c.today.slice(0, 4);
  const top = p.rows.length > MAX ? p.rows.slice(0, MAX - 1) : p.rows, small = p.rows.slice(top.length);
  const add = (f: (r: PieRow) => number, xs: PieRow[]) => xs.reduce((a, r) => a + f(r), 0);
  const slices: Slice[] = small.length ? [...top, { name: null, sum: add(r => r.sum, small), n: add(r => r.n, small), usual: p.usual == null ? null : add(r => r.usual ?? 0, small), usualN: null }] : top;
  const sel = slices.find(x => x.name === pick), off = offUsual({ sum: p.total, usual: p.usual });
  const tap = (x: Slice) => setPick(sel === x ? undefined : x.name);
  const mover = [...top, ...(p.missing ? [p.missing] : [])].filter(x => offUsual(x) != null && Math.round(x.usualN ?? 0) >= 1).sort((a, b) => Math.abs(offUsual(b)!) - Math.abs(offUsual(a)!))[0];
  const say = sel ? why(sel, mode, year) : mover ? why(mover, mode, year) : p.usual != null && off == null ? ["Each category is close to what's usual for you."] : [];
  const title = mode === 'week' ? 'This week' : mode === 'month' ? `In ${monthName(c.month)}` : `In ${year}`;
  const against = off == null
    ? (p.usual == null ? '' : mode === 'week' ? 'Like other weeks by now' : mode === 'month' ? 'Like other months by now' : `Like ${Number(year) - 1} by this day`)
    : mode === 'year' ? (off > 0 ? `${fmt(off)} more than ${Number(year) - 1} by this day` : `${fmt(-off)} less than ${Number(year) - 1} by this day`)
    : off > 0 ? `${fmt(off)} more than usual by now` : `${fmt(-off)} less than usual by now`;
  const key = p.usual != null
    ? (mode === 'year' ? `Arrows: against ${Number(year) - 1} up to this same day.` : p.periods === 1 ? (mode === 'week' ? 'Arrows: against an earlier week up to this same day.' : 'Arrows: against an earlier month up to this same day.')
      : mode === 'week' ? `Arrows: against the average of ${p.periods} earlier weeks up to this same day.` : `Arrows: against the average of ${p.periods} earlier months up to this same day.`)
    : mode === 'week' ? "Once you have a full week before this one, you'll see what changed." : mode === 'month' ? "Once you have a full month before this one, you'll see what changed." : "Once you have a full year before this one, you'll see what changed.";
  const amount = fmt(sel ? sel.sum : p.total), selOff = sel && offUsual(sel);

  let a = -Math.PI / 2;
  const arcs = slices.map(x => { const f = x.sum / p.total, from = a; a += f * 2 * Math.PI; return { x, f, from, to: a, mid: (from + a) / 2, ...colors(x.name) }; });
  const move = (m: number): CSSProperties => ({ transform: `translate(${(Math.cos(m) * 6).toFixed(1)}px, ${(Math.sin(m) * 6).toFixed(1)}px)` });

  if (!slices.length) return (
    <div className="catpie">
      {tabs}
      <div className="catpie-ring">
        <svg viewBox="0 0 300 300" aria-hidden="true"><path d={slicePath(0, 2 * Math.PI)} fill="rgba(255,255,255,.16)" /></svg>
        <div className="catpie-mid"><span>{title}</span><b>{fmt(0)}</b><small>Nothing spent yet.</small></div>
      </div>
    </div>
  );
  return <>
    <div className={desk ? 'catpie wide' : 'catpie'}>
      {tabs}
      <div className="catpie-ring">
        <svg viewBox="0 0 300 300" role="img" aria-label={arcs.map(s => `${label(s.x)} ${pct(s.f)}`).join(', ')}>
          {arcs.map(s => (
            <g key={s.x.name ?? ''} onClick={() => tap(s.x)} style={sel === s.x && slices.length > 1 ? move(s.mid) : undefined}>
              <path d={slicePath(s.from, s.to)} fill={s.fill} stroke={s.fill} strokeWidth={s.f > 0.02 ? 3 : 0} strokeLinejoin="round" opacity={sel && sel !== s.x ? 0.62 : 1} />
              {s.f >= 0.05 && <text x={C + (R + r0) / 2 * Math.cos(s.mid)} y={C + (R + r0) / 2 * Math.sin(s.mid) + 6} textAnchor="middle" fontSize={s.f > 0.09 ? 17 : 14} fill={s.ink}>{pct(s.f)}</text>}
            </g>
          ))}
        </svg>
        <div className="catpie-mid" aria-live="polite">
          <span>{sel ? label(sel) : title}</span>
          <b style={amount.length > 11 ? { fontSize: 18 } : undefined}>{amount}</b>
          {sel ? <small>{selOff == null ? `${pct(sel.sum / p.total)} of the total` : selOff > 0 ? `${fmt(selOff)} more` : `${fmt(-selOff)} less`}</small> : against && <small>{against}</small>}
        </div>
      </div>
      {say.length > 0 && <p className="catpie-say">{say.map((s, i) => <span key={i}>{i ? ' ' : ''}{s}</span>)}</p>}
    </div>
    <div className="catpie-list">
      <div className="catpie-rows">
        {arcs.map(({ x, f, fill }) => {
          const o = offUsual(x), on = sel === x;
          return (
            <div key={x.name ?? ''}>
              <button onClick={() => tap(x)} aria-pressed={on} className={on ? 'on' : ''}>
                <i style={{ background: fill }} />
                <span className="t">{label(x)}</span>
                {p.usual != null && <span className="c">{o == null ? '=' : o > 0 ? `↑ ${fmt(o)}` : `↓ ${fmt(-o)}`}</span>}
                {p.usual == null && f < 0.05 && <span className="c">{pct(f)}</span>}
                <b>{fmt(x.sum)}</b>
              </button>
              {on && <button className="go" onClick={() => (x.name === null ? setUI({ page: 'categories' }) : openSheet({ name: 'search', cat: x.name, from: p.from, to: p.to }))}>{x.name === null ? 'See all categories' : x.n === 1 ? 'See the purchase' : `See the ${x.n} purchases`}</button>}
            </div>
          );
        })}
      </div>
      <span className="catpie-key">{key}</span>
    </div>
  </>;
}
