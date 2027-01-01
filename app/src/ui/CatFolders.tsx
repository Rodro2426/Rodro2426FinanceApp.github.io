// Categories as folders. FolderCard is the card of one folder (Insights and the Categories page). CatFolders is the top of
// Insights: the total on the band and, under it, what each folder took and how far that is from your usual by now.
// Tapping a folder opens its page, over the same dates.
import { Fit } from './Fit';
import { useState, type ReactNode } from 'react';
import { setUI } from '../lib/store';
import { TEXT, hexOfColor, isCustomColor, mid } from '../lib/constants';
import { fmt, fmtRound, pctOf, plural } from '../lib/derive';
import { fmtDay, monthName, shortDate, type Ctx } from '../lib/dates';
import { UNCAT } from '../lib/folders';
import { tr } from '../lib/i18n';
import { offUsual, spendBars, weekName, type CatPie, type PieMode, type SpendBar } from '../lib/insights';
import type { Data } from '../lib/types';
import { FolderIcon, catHue } from './CategoryPicker';
import { BandTop, type Step } from './BandTop';
import { RollingMoney } from './RollingMoney';
import { Bar } from './bits';

/** The category's bright color, for charts and for the band: light enough to read on cobalt in both themes. */
export function catFill(name: string): string {
  const h = catHue(name);
  if (!isCustomColor(h)) return `oklch(0.81 0.115 ${h})`;
  // A picked color can be as dark as the band: lighten it until it stands out.
  let rgb = [1, 3, 5].map(i => parseInt(hexOfColor(h).slice(i, i + 2), 16));
  while (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 170) rgb = rgb.map(v => Math.min(255, Math.round(v + (255 - v) * 0.15) + 1));
  return `rgb(${rgb.join(',')})`;
}

const pct = (x: number) => (x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);

/** One folder: its mark, a note in the corner, what it took and a bar against the biggest one (`top`). */
export function FolderCard({ name, sum, n, top, corner, onClick }: { name: string; sum: number; n: number; top: number; corner?: string; onClick: () => void }) {
  const h = catHue(name), unc = name === UNCAT;
  return (
    <button onClick={onClick} aria-label={`${tr(name)}, ${fmt(sum)}`} className="hv-n100"
      style={{ position: 'relative', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: 14, borderRadius: 22, border: 0, background: 'var(--surface)', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit', opacity: sum > 0 ? 1 : 0.72 }}>
      {unc ? <span aria-hidden="true" style={{ width: 44, height: 35, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-neutral-600)', fontSize: 16, fontWeight: 800 }}>?</span>
        : <FolderIcon hue={h} name={name} size={44} />}
      {corner && <span style={{ position: 'absolute', top: 16, right: 14, fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{corner}</span>}
      <span style={{ marginTop: 8, fontSize: 15, fontWeight: 700, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}><Fit t={fmt(sum)} /></span>
      <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{plural(n, 'expense')}</span>
      <span style={{ alignSelf: 'stretch', marginTop: 8 }}><Bar h={5} pct={pctOf(sum, top)} track="var(--color-neutral-100)" fill={unc ? 'var(--color-neutral-400)' : mid(h)} /></span>
    </button>
  );
}

/** Spending over time on the band: a column per day (per month in a year). Tapping one shows it on the big number. */
function DayBars({ bars, mode, pick, onPick, past }: { /** A period that's over: no day stands for today. */ past: boolean; bars: SpendBar[]; mode: PieMode; pick: string | null; onPick: (key: string | null) => void }) {
  const top = Math.max(1, ...bars.map(b => b.sum));
  const mark = (b: SpendBar, i: number) => mode === 'month' ? (i % 7 === 0 ? String(i + 1) : '') : mode === 'week' ? fmtDay(b.key, { weekday: 'narrow' }) : fmtDay(b.key + '-15', { month: 'narrow' });
  // One wide button: with 31 columns each is too thin for a finger, so the nearest one to the tap is picked.
  const tap = (x: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(), b = bars[Math.max(0, Math.min(bars.length - 1, Math.floor((x - r.left) / r.width * bars.length)))];
    onPick(b.future || b.key === pick ? null : b.key);
  };
  return (
    <button className="day-bars" aria-label={mode === 'year' ? 'Spending month by month' : 'Spending day by day'} onClick={e => tap(e.clientX, e.currentTarget)}>
      {bars.map((b, i) => (
        <span key={b.key} className={(b.future ? 'f' : '') + ((pick ? b.key === pick : b.now && !past) ? ' on' : '')} aria-hidden="true">
          <i style={{ height: `${b.sum / top * 100}%`, animationDelay: `${i * (mode === 'month' ? 10 : 30)}ms` }} />
          <small translate="no">{mark(b, i)}</small>
        </span>
      ))}
    </button>
  );
}

/** Folders shown before "See all". */
const SHOWN = 6;

export function CatFolders({ d, c, mode, p, nav, past = false, step }: { /** `c` is a period that's over. */ past?: boolean; step?: Step; d: Data; c: Ctx; mode: PieMode; p: CatPie; /** Goes on top, on the band. */ nav: ReactNode }) {
  const [all, setAll] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const bars = spendBars(d, c, mode), on = bars.find(b => b.key === day);
  const year = c.today.slice(0, 4);
  const off = offUsual({ sum: p.total, usual: p.usual });
  const title = mode === 'week' ? past ? weekName(c) : 'Spent this week' : mode === 'month' ? `Spent in ${monthName(c.month)}` : `Spent in ${year}`;
  const before = Number(year) - 1, against = past ? (p.usual == null ? '' : off == null ? (mode === 'year' ? `Like ${before}` : 'Like usual') : mode === 'year' ? (off > 0 ? `${fmt(off)} more than ${before}` : `${fmt(-off)} less than ${before}`) : off > 0 ? `${fmt(off)} more than usual` : `${fmt(-off)} less than usual`)
    : off == null
    ? (p.usual == null ? '' : mode === 'week' ? 'Like other weeks by now' : mode === 'month' ? 'Like other months by now' : `Like ${Number(year) - 1} by this day`)
    : mode === 'year' ? (off > 0 ? `${fmt(off)} more than ${Number(year) - 1} by this day` : `${fmt(-off)} less than ${Number(year) - 1} by this day`)
    : off > 0 ? `${fmt(off)} more than usual by now` : `${fmt(-off)} less than usual by now`;
  const key = past && p.usual != null ? (mode === 'year' ? `Arrows: against ${before}.` : p.periods === 1 ? (mode === 'week' ? 'Arrows: against an earlier week.' : 'Arrows: against an earlier month.') : mode === 'week' ? `Arrows: against the average of ${p.periods} earlier weeks.` : `Arrows: against the average of ${p.periods} earlier months.`)
    : p.usual != null
    ? (mode === 'year' ? `Arrows: against ${Number(year) - 1} up to this same day.` : p.periods === 1 ? (mode === 'week' ? 'Arrows: against an earlier week up to this same day.' : 'Arrows: against an earlier month up to this same day.')
      : mode === 'week' ? `Arrows: against the average of ${p.periods} earlier weeks up to this same day.` : `Arrows: against the average of ${p.periods} earlier months up to this same day.`)
    : mode === 'week' ? "Once you have a full week before this one, you'll see what changed." : mode === 'month' ? "Once you have a full month before this one, you'll see what changed." : "Once you have a full year before this one, you'll see what changed.";
  const band = (sub: string) => (
    <BandTop nav={nav} step={step} label={!on ? title : mode === 'year' ? `Spent in ${monthName(on.key)}` : `Spent on ${shortDate(on.key)}`} amount={<RollingMoney value={on ? on.sum : p.total} chip={false} />} sub={on ? plural(on.n, 'expense') : sub}>
      <DayBars past={past} bars={bars} mode={mode} pick={day} onPick={setDay} />
    </BandTop>
  );
  const heading = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '0 4px' }}>
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Folders</span>
      <button onClick={() => setUI({ page: 'categories' })} style={link}>Organize</button>
    </div>
  );
  // The folders with nothing yet go after the ones with spending.
  const rows = [...p.rows, ...d.cats.filter(k => !p.rows.some(r => r.name === k.name)).map(k => ({ name: k.name, sum: 0, n: 0, usual: null }))];
  return <>
    {band(!p.rows.length ? past ? 'Nothing spent.' : 'Nothing spent yet.' : against || (past ? plural(p.rows.reduce((t, r) => t + r.n, 0), 'expense') : mode === 'year' ? 'so far this year' : 'so far'))}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {heading}
      <div className="cat-folders">
        {(all ? rows : rows.slice(0, SHOWN)).map(r => {
          const o = offUsual(r);
          return <FolderCard key={r.name} name={r.name} sum={r.sum} n={r.n} top={rows[0].sum} onClick={() => setUI({ page: past ? `folder:${mode}@${c.today}:${r.name}` : `folder:${mode}:${r.name}` })}
            corner={!r.n ? undefined : p.usual == null ? pct(r.sum / p.total) : o == null ? '=' : o > 0 ? `↑ ${fmtRound(o)}` : `↓ ${fmtRound(-o)}`} />;
        })}
      </div>
      {rows.length > SHOWN && <button onClick={() => setAll(v => !v)} style={{ ...link, alignSelf: 'flex-start', margin: '0 4px' }}>{all ? 'Show less' : `See all ${rows.length}`}</button>}
      {p.rows.length > 0 && <span className="cat-key">{key}</span>}
    </div>
  </>;
}

const link = { border: 0, background: 'transparent', padding: '4px 0', color: 'var(--brand)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' } as const;
