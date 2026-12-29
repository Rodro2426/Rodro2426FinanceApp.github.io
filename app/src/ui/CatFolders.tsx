// Categories as folders. FolderCard is the card of one folder (Insights and the Categories page). CatFolders is the top of
// Insights: the total on the band and, under it, what each folder took and how far that is from your usual by now.
// Tapping a folder opens it right there: what's inside and a button to its purchases.
import { useState, type ReactNode } from 'react';
import { openSheet, setUI } from '../lib/store';
import { TEXT, hexOfColor, isCustomColor, mid } from '../lib/constants';
import { fmt, pctOf, plural } from '../lib/derive';
import { monthName, type Ctx } from '../lib/dates';
import { UNCAT } from '../lib/folders';
import { tr } from '../lib/i18n';
import { catSubs, offUsual, type CatPie, type PieMode, type PieRow } from '../lib/insights';
import type { Data } from '../lib/types';
import { FolderIcon, catHue } from './CategoryPicker';
import { BandTop } from './BandTop';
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
export function FolderCard({ name, sum, n, top, corner, open, onClick, children }: { name: string; sum: number; n: number; top: number; corner?: string; /** Only for a folder that opens in place. */ open?: boolean; onClick: () => void; /** What's inside, shown while it is open. */ children?: ReactNode }) {
  const h = catHue(name), unc = name === UNCAT;
  return (
    <div className="hv-n100" style={{ gridColumn: open ? '1 / -1' : undefined, borderRadius: 22, background: 'var(--surface)', color: TEXT, opacity: sum > 0 ? 1 : 0.72, minWidth: 0 }}>
      <button onClick={onClick} aria-expanded={open} aria-label={`${tr(name)}, ${fmt(sum)}`}
        style={{ position: 'relative', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: 14, borderRadius: 22, border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
        {unc ? <span aria-hidden="true" style={{ width: 44, height: 35, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-neutral-600)', fontSize: 16, fontWeight: 800 }}>?</span>
          : <FolderIcon hue={h} name={name} size={44} />}
        {corner && <span style={{ position: 'absolute', top: 16, right: 14, fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{corner}</span>}
        <span style={{ marginTop: 8, fontSize: 15, fontWeight: 700, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
        <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmt(sum)}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{plural(n, 'expense')}</span>
        <span style={{ alignSelf: 'stretch', marginTop: 8 }}><Bar h={5} pct={pctOf(sum, top)} track="var(--color-neutral-100)" fill={unc ? 'var(--color-neutral-400)' : mid(h)} /></span>
      </button>
      {open && children}
    </div>
  );
}

/** Why a category is off its usual: more or fewer purchases, or pricier ones. Each sentence is its own text (for Spanish). */
function why(x: PieRow, mode: PieMode, year: string): string[] {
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

/** Folders shown before "See all". */
const SHOWN = 6;

export function CatFolders({ d, c, mode, p, nav }: { d: Data; c: Ctx; mode: PieMode; p: CatPie; /** Goes on top, on the band. */ nav: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const year = c.today.slice(0, 4);
  const off = offUsual({ sum: p.total, usual: p.usual });
  const title = mode === 'week' ? 'Spent this week' : mode === 'month' ? `Spent in ${monthName(c.month)}` : `Spent in ${year}`;
  const against = off == null
    ? (p.usual == null ? '' : mode === 'week' ? 'Like other weeks by now' : mode === 'month' ? 'Like other months by now' : `Like ${Number(year) - 1} by this day`)
    : mode === 'year' ? (off > 0 ? `${fmt(off)} more than ${Number(year) - 1} by this day` : `${fmt(-off)} less than ${Number(year) - 1} by this day`)
    : off > 0 ? `${fmt(off)} more than usual by now` : `${fmt(-off)} less than usual by now`;
  const key = p.usual != null
    ? (mode === 'year' ? `Arrows: against ${Number(year) - 1} up to this same day.` : p.periods === 1 ? (mode === 'week' ? 'Arrows: against an earlier week up to this same day.' : 'Arrows: against an earlier month up to this same day.')
      : mode === 'week' ? `Arrows: against the average of ${p.periods} earlier weeks up to this same day.` : `Arrows: against the average of ${p.periods} earlier months up to this same day.`)
    : mode === 'week' ? "Once you have a full week before this one, you'll see what changed." : mode === 'month' ? "Once you have a full month before this one, you'll see what changed." : "Once you have a full year before this one, you'll see what changed.";
  const colors = p.rows.map(r => ({ key: r.name, v: r.sum, color: r.name === UNCAT ? 'rgba(255,255,255,.5)' : catFill(r.name) }));
  const band = (sub: string, parts = colors) => (
    <BandTop nav={nav} label={title} amount={<RollingMoney value={p.total} chip={false} />} sub={sub}>
      {parts.length > 0 && <span className="parts" aria-hidden="true">{parts.map(x => <i key={x.key} style={{ flexGrow: x.v, background: x.color }} />)}</span>}
    </BandTop>
  );
  const heading = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '0 4px' }}>
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Folders</span>
      <button onClick={() => setUI({ page: 'categories' })} style={link}>Organize</button>
    </div>
  );
  if (!p.rows.length) return <>{band('Nothing spent yet.')}{heading}</>;
  return <>
    {band(against || (mode === 'year' ? 'so far this year' : 'so far'))}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {heading}
      <div className="cat-folders">
        {(all ? p.rows : p.rows.slice(0, SHOWN)).map(r => {
          const o = offUsual(r), on = open === r.name, subs = on ? catSubs(d, p, r.name) : [];
          return (
            <FolderCard key={r.name} name={r.name} sum={r.sum} n={r.n} top={p.rows[0].sum} open={on} onClick={() => setOpen(on ? null : r.name)}
              corner={p.usual == null ? pct(r.sum / p.total) : o == null ? '=' : o > 0 ? `↑ ${fmt(o)}` : `↓ ${fmt(-o)}`}>
              <div className="cat-in">
                <p>{why(r, mode, year).map((t, i) => <span key={i}>{i ? ' ' : ''}{t}</span>)}</p>
                {subs.some(x => x.sub) && subs.map(x => <span key={x.sub} className="r"><span>{x.sub || `Just ${r.name}`}</span><b>{fmt(x.sum)}</b></span>)}
                <button onClick={() => openSheet({ name: 'search', cat: r.name, from: p.from, to: p.to })}>{r.n === 1 ? 'See the purchase' : `See the ${r.n} purchases`}</button>
              </div>
            </FolderCard>
          );
        })}
      </div>
      {p.rows.length > SHOWN && <button onClick={() => setAll(v => !v)} style={{ ...link, alignSelf: 'flex-start', margin: '0 4px' }}>{all ? 'Show less' : `See all ${p.rows.length}`}</button>}
      <span className="cat-key">{key}</span>
    </div>
  </>;
}

const link = { border: 0, background: 'transparent', padding: '4px 0', color: 'var(--brand)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' } as const;
