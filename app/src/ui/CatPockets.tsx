// Insights' main chart, on the band: each category is a little sewn pocket with money in it: the bills rise with how much of
// your usual you've spent by now, and spill out with a coin when it's above. Tapping one (or its row) shows that category and opens its purchases.
// Two siblings: the pockets (on the band, see ScreenBand) and, under the band, the card with the list.
import { useState, type ReactNode } from 'react';
import { openSheet, setUI } from '../lib/store';
import { hexOfColor, isCustomColor } from '../lib/constants';
import { fmt, initialOf, plural } from '../lib/derive';
import { monthName, type Ctx } from '../lib/dates';
import { offUsual, type CatPie, type PieMode, type PieRow } from '../lib/insights';
import type { Data } from '../lib/types';
import { catHue, catIcon } from './CategoryPicker';
import { BandTop } from './BandTop';
import { glyph } from './PocketIcons';
import { RollingMoney } from './RollingMoney';

/** Categories listed before the small categories join in "The rest". */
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

const FRONT = 'M5 17Q28 22 51 17V30C51 42 41 49 28 49S5 42 5 30Z';
const Bill = ({ x = 0, up, turn = 0 }: { x?: number; up: number; turn?: number }) => (
  <g className="bill" style={{ transform: `translate(${x}px, ${18 - up}px) rotate(${turn}deg)`, transformOrigin: '28px 28px' }}>
    <rect x="15" y="0" width="26" height="28" rx="2.5" fill="#c9f2d6" stroke="#3f9b6b" strokeWidth=".8" />
    <rect x="17.5" y="2.5" width="21" height="23" rx="1.2" fill="none" stroke="#3f9b6b" strokeWidth=".8" opacity=".55" />
    <circle cx="28" cy="9.5" r="3.6" fill="#7fd0a0" />
  </g>
);
/** The pocket. r: spent against usual (1 = the usual); over: it's above. */
function Pocket({ r, over, fill, ink }: { r: number; over: boolean; fill: string; ink: string }) {
  const lots = over && r > 1.15;
  return (
    <svg viewBox="0 0 56 50">
      <path d="M5 17Q28 12 51 17Q28 22 5 17Z" fill={ink} />
      {over && <Bill x={-8} up={12} turn={-13} />}
      {lots && <Bill x={8} up={13} turn={12} />}
      <Bill up={over ? 17 : 5 + 8 * Math.min(1, r)} />
      {lots && <g><circle cx="42" cy="13" r="6.5" fill="#ffcf1a" stroke="#c98f00" strokeWidth=".9" /><circle cx="42" cy="13" r="4.2" fill="none" stroke="#c98f00" strokeWidth=".9" opacity=".7" /></g>}
      <path d={FRONT} fill={fill} />
      <path d={FRONT} fill="url(#pk-cloth)" />
      <path d="M5 17Q28 22 51 17V21.5Q28 26.5 5 21.5Z" fill="#fff" opacity=".28" />
      <path d="M7.5 23.2Q28 27.6 48.5 23.2M7.8 27V30C7.8 40.2 16.8 46.4 28 46.4S48.2 40.2 48.2 30V27" fill="none" stroke={ink} strokeWidth="1" strokeDasharray="2.6 1.9" strokeLinecap="round" opacity=".5" />
    </svg>
  );
}

/** Pockets that fit side by side on the band; the rest are in the list below. */
const SHOWN = 5;

export function CatPockets({ d, c, mode, p, nav }: { d: Data; c: Ctx; mode: PieMode; p: CatPie; /** Goes on top, on the band. */ nav: ReactNode }) {
  const [pick, setPick] = useState<string | null | undefined>(undefined); // undefined: nothing picked; null: "The rest"
  const year = c.today.slice(0, 4);
  const top = p.rows.length > MAX ? p.rows.slice(0, MAX - 1) : p.rows, small = p.rows.slice(top.length);
  const add = (f: (r: PieRow) => number, xs: PieRow[]) => xs.reduce((a, r) => a + f(r), 0);
  const slices: Slice[] = small.length ? [...top, { name: null, sum: add(r => r.sum, small), n: add(r => r.n, small), usual: p.usual == null ? null : add(r => r.usual ?? 0, small), usualN: null }] : top;
  const sel = slices.find(x => x.name === pick), off = offUsual({ sum: p.total, usual: p.usual });
  const tap = (x: Slice) => setPick(sel === x ? undefined : x.name);
  const mover = [...top, ...(p.missing ? [p.missing] : [])].filter(x => offUsual(x) != null && Math.round(x.usualN ?? 0) >= 1).sort((a, b) => Math.abs(offUsual(b)!) - Math.abs(offUsual(a)!))[0];
  const say = sel ? why(sel, mode, year) : mover ? why(mover, mode, year) : p.usual != null && off == null ? ["Each category is close to what's usual for you."] : [];
  const title = mode === 'week' ? 'Spent this week' : mode === 'month' ? `Spent in ${monthName(c.month)}` : `Spent in ${year}`;
  const against = off == null
    ? (p.usual == null ? '' : mode === 'week' ? 'Like other weeks by now' : mode === 'month' ? 'Like other months by now' : `Like ${Number(year) - 1} by this day`)
    : mode === 'year' ? (off > 0 ? `${fmt(off)} more than ${Number(year) - 1} by this day` : `${fmt(-off)} less than ${Number(year) - 1} by this day`)
    : off > 0 ? `${fmt(off)} more than usual by now` : `${fmt(-off)} less than usual by now`;
  const key = p.usual != null
    ? (mode === 'year' ? `Arrows: against ${Number(year) - 1} up to this same day.` : p.periods === 1 ? (mode === 'week' ? 'Arrows: against an earlier week up to this same day.' : 'Arrows: against an earlier month up to this same day.')
      : mode === 'week' ? `Arrows: against the average of ${p.periods} earlier weeks up to this same day.` : `Arrows: against the average of ${p.periods} earlier months up to this same day.`)
    : mode === 'week' ? "Once you have a full week before this one, you'll see what changed." : mode === 'month' ? "Once you have a full month before this one, you'll see what changed." : "Once you have a full year before this one, you'll see what changed.";
  const selOff = sel && offUsual(sel);
  const rows = slices.map(x => ({ x, f: x.sum / p.total, ...colors(x.name) })), most = Math.max(...slices.map(x => x.sum), 1);
  const pockets = rows.filter(r => r.x.name !== null).slice(0, SHOWN);

  if (!slices.length) return <BandTop nav={nav} label={title} amount={<RollingMoney value={0} chip={false} />} sub="Nothing spent yet."><div className="cat-pockets" aria-hidden="true" /></BandTop>;
  return <>
    <BandTop nav={nav} label={sel ? label(sel) : title} amount={<RollingMoney value={sel ? sel.sum : p.total} chip={false} />}
      sub={sel ? (selOff == null ? `${pct(sel.sum / p.total)} of the total` : selOff > 0 ? `${fmt(selOff)} more than usual by now` : `${fmt(-selOff)} less than usual by now`) : against || (mode === 'year' ? 'so far this year' : 'so far')}>
      <div className="cat-pockets">
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><linearGradient id="pk-cloth" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".16" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#10183a" stopOpacity=".2" /></linearGradient></svg>
        {pockets.map(({ x, f, fill, ink }) => {
          // Nothing to compare with yet: each one fills against the biggest, and says its share.
          const r = p.usual == null ? x.sum / most : x.usual ? x.sum / x.usual : 1.2, over = p.usual != null && r > 1.05, off = Math.round(Math.abs(r - 1) * 100);
          const icon = glyph(catIcon(x.name!)) ?? initialOf(x.name!);
          const says = p.usual == null ? pct(f) : !x.usual ? 'new' : off <= 5 ? '=' : `${over ? '↑' : '↓'}${off > 999 ? '999+' : off}%`;
          return (
            <button key={x.name} onClick={() => tap(x)} aria-pressed={sel === x} aria-label={`${x.name}: ${fmt(x.sum)}`} className={(over ? 'over' : '') + (sel && sel !== x ? ' dim' : '')}>
              <span className="pk" aria-hidden="true">
                <Pocket r={r} over={over} fill={fill} ink={ink} />
                <span className="i" style={{ color: ink }}>{icon}</span>
              </span>
              <small>{says}</small>
            </button>
          );
        })}
      </div>
    </BandTop>
    <div className="catpie-list">
      {say.length > 0 && <p className="catpie-say">{say.map((s, i) => <span key={i}>{i ? ' ' : ''}{s}</span>)}</p>}
      <div className="catpie-rows">
        {rows.map(({ x, f, fill }) => {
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
