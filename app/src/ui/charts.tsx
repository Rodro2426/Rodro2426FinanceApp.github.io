import { getLang, tr } from '../lib/i18n';
import { plainNum } from '../lib/derive';
// Small SVG charts for the reports. Light surface only (the app has no dark mode).
// Specs: bars <= 24px with a 4px rounded data end, 2px lines, >= 8px end dots with a 2px surface ring,
// hairline grid, text in ink colors (never the series color), a legend for 2+ series, and tap/drag readouts.
import { moneyHidden } from '../lib/privacy';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** True while the app is in dark mode. */
export const isDark = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
/**
 * Chart colors. Dark mode uses its own validated steps of the same hues (checked against the dark surface),
 * not an automatic flip.
 */
export const VIZ = {
  get surface() { return isDark() ? '#131a30' : '#ffffff'; },
  get ink() { return isDark() ? '#f0efec' : '#0b0b0b'; },
  get ink2() { return isDark() ? '#c3c2b7' : '#52514e'; },
  muted: 'var(--color-neutral-700)',
  get grid() { return isDark() ? '#2c2c2a' : '#e1e0d9'; },
  get axis() { return isDark() ? '#383835' : '#c3c2b7'; },
  get series() { return isDark() ? ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'] : ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']; },
  /** Sequential blue, faint -> strong (for heat tables). */
  get seq() { return isDark() ? ['#0d2a4d', '#104281', '#184f95', '#1c5cab', '#256abf', '#2a78d6', '#3987e5', '#5598e7', '#6da7ec'] : ['#cde2fb', '#b7d3f6', '#9ec5f4', '#86b6ef', '#6da7ec', '#5598e7', '#3987e5', '#2a78d6', '#256abf']; },
  get neg() { return isDark() ? '#e66767' : '#e34948'; },
  get track() { return isDark() ? '#1c2a3d' : '#e8f0fb'; }
};

/** Clean axis numbers: 0 / 500K / 1M / 1,5M. */
export function compactNum(n: number) {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (moneyHidden() && n !== 0) return s + '***';
  // In Spanish a "billón" is a million millions, so thousands of millions stay in M: 1.500M.
  if (a >= 999.95e6 && getLang() !== 'es') return s + plainNum(a / 1e9, 1) + 'B';
  if (a >= 999.5e3) return s + plainNum(a / 1e6, a >= 999.95e6 ? 0 : 1) + 'M';
  if (a >= 1e3) return s + plainNum(a / 1e3) + 'K';
  return s + plainNum(a);
}
/** 3–5 round ticks covering [min, max] (always including 0). */
export function niceTicks(min: number, max: number) {
  const lo = Math.min(0, min), hi = Math.max(0, max), span = hi - lo || 1;
  const raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => span / x <= 5) ?? 10 * mag;
  const start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320)); ro.observe(el); setW(el.clientWidth || 320);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export interface Series { name: string; values: number[]; color: string }

export function Legend({ series, line }: { series: { name: string; color: string }[]; line?: boolean }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12, color: VIZ.ink2 }}>
      {series.map(s => (
        <span key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {line ? <span style={{ width: 14, height: 2, borderRadius: 2, background: s.color }} /> : <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color }} />}
          {s.name}
        </span>
      ))}
    </div>
  );
}

/** The value readout above a chart: values lead, names follow, keyed by a short stroke of the series color. */
function Readout({ title, rows, fmt }: { title: string; rows: { name: string; color: string; value: number }[]; fmt: (n: number) => string }) {
  return (
    <div aria-live="polite" style={{ minHeight: 40, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 12, color: VIZ.muted, fontWeight: 600 }}>{title}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px' }}>
        {rows.map(r => (
          <span key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <span style={{ width: 12, height: 2, borderRadius: 2, background: r.color }} />
            <b style={{ color: VIZ.ink, fontVariantNumeric: 'tabular-nums' }}>{fmt(r.value)}</b>
            {rows.length > 1 && <span style={{ color: VIZ.ink2 }}>{r.name}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars, each in its own color, largest first; value at the tip. */
export function RankedBars({ rows, fmt, onPick }: { rows: { label: string; value: number; note?: string; color: string }[]; fmt: (n: number) => string; onPick?: (label: string) => void }) {
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value)));
  return (
    <div role="list" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map(r => {
        const w = Math.abs(r.value) / max * 100, neg = r.value < 0;
        return (
          <div key={r.label} role="listitem" onClick={() => onPick?.(r.label)} style={{ display: 'flex', flexDirection: 'column', gap: 4, cursor: onPick ? 'pointer' : 'default' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
              <span style={{ color: VIZ.ink, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}{r.note && <span style={{ color: VIZ.muted, fontWeight: 500 }}> · {r.note}</span>}</span>
              <span style={{ color: VIZ.ink, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmt(r.value)}</span>
            </div>
            <div style={{ height: 14, background: 'transparent' }}>
              <div style={{ width: `${Math.max(w, r.value ? 1.5 : 0)}%`, height: 14, background: neg ? VIZ.neg : r.color, borderRadius: '0 4px 4px 0' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Columns over time; 1–2 series side by side, negatives grow down from zero. Tap a month to read it. */
/** `guess`: from that one on it's an estimate, drawn lighter with a dashed edge. */
export function Columns({ labels, series, fmt, initial, guess = Infinity }: { labels: string[]; series: Series[]; fmt: (n: number) => string; initial?: number; guess?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [sel, setSel] = useState<number>(initial ?? labels.length - 1);
  const H = 190, padL = 42, padB = 22, padT = 8, iw = W - padL - 4, ih = H - padB - padT;
  const all = series.flatMap(s => s.values), ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const lo = ticks[0], hi = ticks[ticks.length - 1], y = (v: number) => padT + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const band = iw / Math.max(1, labels.length), k = series.length, gap = 2;
  const bw = Math.min(24, Math.max(4, (band * 0.7 - gap * (k - 1)) / k));
  const every = Math.ceil(labels.length / Math.max(1, Math.floor(iw / 44)));
  const i = Math.min(sel, labels.length - 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Readout title={labels[i] ?? ''} rows={series.map(s => ({ name: s.name, color: s.color, value: s.values[i] ?? 0 }))} fmt={fmt} />
      <div ref={ref} style={{ width: '100%' }}>
        <svg width={W} height={H} role="img" aria-label={series.map(s => tr(s.name)).join(', ')} style={{ display: 'block', touchAction: 'pan-y' }}
          onPointerMove={e => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); setSel(Math.max(0, Math.min(labels.length - 1, Math.floor((e.clientX - r.left - padL) / band)))); }}>
          {ticks.map(t => <g key={t}><line x1={padL} x2={W - 4} y1={y(t)} y2={y(t)} stroke={t === 0 ? VIZ.axis : VIZ.grid} strokeWidth={1} /><text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill={VIZ.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{compactNum(t)}</text></g>)}
          {labels.map((l, j) => {
            const x0 = padL + j * band + (band - (bw * k + gap * (k - 1))) / 2;
            return (
              <g key={l + j} opacity={j === i ? 1 : 0.55} onClick={() => setSel(j)} style={{ cursor: 'pointer' }}>
                <rect x={padL + j * band} y={padT} width={band} height={ih} fill="transparent" />
                {series.map((s, si) => {
                  const v = s.values[j] ?? 0, top = y(Math.max(0, v)), bot = y(Math.min(0, v)), h = Math.max(v ? 1 : 0, bot - top);
                  const r = Math.min(4, h, bw / 2), x = x0 + si * (bw + gap);
                  // Rounded data end only (top for positive, bottom for negative); square at the zero line.
                  const d = v >= 0
                    ? `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${top + h} Z`
                    : `M${x},${top} V${bot - r} Q${x},${bot} ${x + r},${bot} H${x + bw - r} Q${x + bw},${bot} ${x + bw},${bot - r} V${top} Z`;
                  const fill = v < 0 && series.length === 1 ? VIZ.neg : s.color;
                  return <path key={s.name} className="viz-col" style={{ animationDelay: `${j * 45}ms`, transformOrigin: v < 0 ? '50% 0' : '50% 100%' }} d={d} fill={fill} {...(j >= guess ? { fillOpacity: 0.35, stroke: fill, strokeWidth: 1.5, strokeDasharray: '4 3' } : {})} />;
                })}
                {j % every === 0 && <text {...(j === labels.length - 1 && l.length > 3 ? { x: W - 4, textAnchor: 'end' } : { x: padL + j * band + band / 2, textAnchor: 'middle' })} y={H - 6} fontSize={12} fill={VIZ.muted}>{l}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      {series.length > 1 && <Legend series={series} />}
    </div>
  );
}

/** Lines over time with a crosshair that snaps to the nearest month. One series gets a 10% area wash. */
export function Lines({ labels, series, fmt, guess = Infinity }: { labels: string[]; series: Series[]; fmt: (n: number) => string; guess?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [sel, setSel] = useState(labels.length - 1);
  const H = 200, padL = 46, padR = 10, padB = 22, padT = 10, iw = W - padL - padR, ih = H - padB - padT;
  const all = series.flatMap(s => s.values), mn = Math.min(...all, 0), mx = Math.max(...all, 0);
  const ticks = niceTicks(mn, mx), lo = ticks[0], hi = ticks[ticks.length - 1];
  const x = (j: number) => padL + (labels.length <= 1 ? iw / 2 : (j / (labels.length - 1)) * iw);
  const y = (v: number) => padT + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const every = Math.ceil(labels.length / Math.max(1, Math.floor(iw / 48)));
  const i = Math.min(sel, labels.length - 1);
  const pick = (clientX: number, el: SVGSVGElement) => { const r = el.getBoundingClientRect(); const j = labels.length <= 1 ? 0 : Math.round(((clientX - r.left - padL) / iw) * (labels.length - 1)); setSel(Math.max(0, Math.min(labels.length - 1, j))); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Readout title={labels[i] ?? ''} rows={series.map(s => ({ name: s.name, color: s.color, value: s.values[i] ?? 0 }))} fmt={fmt} />
      <div ref={ref} style={{ width: '100%' }}>
        <svg width={W} height={H} role="img" aria-label={series.map(s => tr(s.name)).join(', ')} style={{ display: 'block', touchAction: 'pan-y' }}
          onPointerDown={e => pick(e.clientX, e.currentTarget)} onPointerMove={e => pick(e.clientX, e.currentTarget)}>
          {ticks.map(t => <g key={t}><line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? VIZ.axis : VIZ.grid} strokeWidth={1} /><text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill={VIZ.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{compactNum(t)}</text></g>)}
          {labels.map((l, j) => j % every === 0 && <text key={l + j} x={x(j)} y={H - 6} textAnchor={j === 0 ? 'start' : j === labels.length - 1 ? 'end' : 'middle'} fontSize={12} fill={VIZ.muted}>{l}</text>)}
          {series.length === 1 && labels.length > 1 && <path d={`M${x(0)},${y(0)} ${series[0].values.map((v, j) => `L${x(j)},${y(v)}`).join(' ')} L${x(labels.length - 1)},${y(0)} Z`} fill={series[0].color} opacity={0.1} />}
          {series.map(s => { const at = (from: number, to: number) => s.values.slice(from, to).map((v, j) => `${j ? 'L' : 'M'}${x(j + from)},${y(v)}`).join(' '), line = { fill: 'none', stroke: s.color, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
            return <g key={s.name}><path d={at(0, guess)} {...line} />{guess < labels.length && <path d={at(Math.max(0, guess - 1), labels.length)} {...line} strokeDasharray="5 5" />}</g>; })}
          <line x1={x(i)} x2={x(i)} y1={padT} y2={padT + ih} stroke={VIZ.axis} strokeWidth={1} />
          {series.map(s => <circle key={s.name} cx={x(i)} cy={y(s.values[i] ?? 0)} r={4.5} fill={s.color} stroke={VIZ.surface} strokeWidth={2} />)}
        </svg>
      </div>
      {series.length > 1 && <Legend series={series} line />}
    </div>
  );
}

/** A plain data table: the accessible view of every chart. Looks in styles.css (.dt). */
export function DataTable({ head, rows, foot }: { head: ReactNode[]; rows: ReactNode[][]; foot?: ReactNode[] }) {
  return (
    <div className="noscroll" style={{ overflowX: 'auto', margin: '0 -4px' }}>
      <table className="dt">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody>
        {foot && <tfoot><tr>{foot.map((v, i) => <td key={i}>{v}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

/** Background for a heat-table cell: one hue, more is darker; white or near-black text by the fill. */
export function heat(v: number, max: number) {
  if (!(v > 0) || !(max > 0)) return { background: 'transparent', color: VIZ.ink };
  const k = Math.min(VIZ.seq.length - 1, Math.floor((v / max) * (VIZ.seq.length - 1)));
  return { background: VIZ.seq[k], color: isDark() ? (k >= 7 ? '#0b0b0b' : '#fff') : k >= 6 ? '#fff' : VIZ.ink };
}

/**
 * Pie for part-to-whole. Slices keep their caller-given order and colors (color follows the category),
 * a 2px surface gap separates them, and tapping a slice (or its legend row) reads it out.
 */
export function Pie({ slices, fmt }: { slices: { label: string; value: number; color: string }[]; fmt: (n: number) => string }) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0);
  const [sel, setSel] = useState<number | null>(null);
  const S = 220, R = 104, C = S / 2;
  let a0 = -Math.PI / 2;
  const arcs = slices.map((s, i) => {
    const frac = total ? Math.max(0, s.value) / total : 0, a1 = a0 + frac * Math.PI * 2;
    const mid = (a0 + a1) / 2, big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a: number, r = R) => `${C + r * Math.cos(a)},${C + r * Math.sin(a)}`;
    const d = frac >= 0.9999 ? `M${C - R},${C} A${R},${R} 0 1 1 ${C + R},${C} A${R},${R} 0 1 1 ${C - R},${C} Z` : `M${C},${C} L${p(a0)} A${R},${R} 0 ${big} 1 ${p(a1)} Z`;
    const out = { ...s, i, d, frac, mid };
    a0 = a1;
    return out;
  }).filter(a => a.frac > 0);
  const cur = sel != null ? arcs.find(a => a.i === sel) : null;
  const share = (f: number) => `${plainNum(f * 100, f < 0.1 ? 1 : 0)}%`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div aria-live="polite" style={{ minHeight: 40, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 12, color: VIZ.muted, fontWeight: 600 }}>{cur ? cur.label : 'Tap a slice'}</span>
        <span style={{ fontSize: 13 }}>{cur ? <><b style={{ color: VIZ.ink }}>{fmt(cur.value)}</b> <span style={{ color: VIZ.ink2 }}>· {share(cur.frac)} of {fmt(total)}</span></> : <b style={{ color: VIZ.ink }}>{fmt(total)}</b>}</span>
      </div>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={arcs.map(a => `${tr(a.label)} ${share(a.frac)}`).join(', ')} style={{ alignSelf: 'center', display: 'block', overflow: 'visible' }}>
        {arcs.map(a => {
          const lift = cur?.i === a.i ? 6 : 0;
          return <path key={a.label} d={a.d} fill={a.color} stroke={VIZ.surface} strokeWidth={2} strokeLinejoin="round"
            transform={`translate(${lift * Math.cos(a.mid)},${lift * Math.sin(a.mid)})`} opacity={cur && cur.i !== a.i ? 0.45 : 1}
            onClick={() => setSel(s => (s === a.i ? null : a.i))} style={{ cursor: 'pointer', transition: 'transform .15s, opacity .15s' }} />;
        })}
      </svg>
      <div role="list" style={{ display: 'flex', flexDirection: 'column' }}>
        {arcs.map(a => (
          <button key={a.label} role="listitem" onClick={() => setSel(s => (s === a.i ? null : a.i))} aria-pressed={cur?.i === a.i}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 2px', border: 0, background: cur?.i === a.i ? 'var(--color-neutral-100)' : 'transparent', borderRadius: 10, cursor: 'pointer', fontSize: 13, color: VIZ.ink, textAlign: 'left' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: a.color, flex: 'none' }} />
            <span style={{ flex: 1, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.label}</span>
            <span style={{ color: VIZ.ink2, fontVariantNumeric: 'tabular-nums' }}>{share(a.frac)}</span>
            <span style={{ width: 92, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmt(a.value)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A ring of slices (like Investments' portfolio ring) with something in the middle. Tap a slice to light it up. */
/** A font size that fits `text` across a donut's middle (`box` px wide): `max` for short amounts, smaller for long ones. */
export const fitFont = (text: string, box: number, max: number) => Math.max(9, Math.min(max, Math.floor(box / (text.length * 0.6))));

export function Donut({ slices, size = 150, width = 16, focus, onFocus, children }: { slices: { key: string; value: number; color: string }[]; size?: number; width?: number; focus?: string | null; onFocus?: (k: string | null) => void; children?: ReactNode }) {
  const R = (size - width - 8) / 2, C = 2 * Math.PI * R, total = slices.reduce((a, x) => a + Math.max(0, x.value), 0);
  const live = slices.filter(x => x.value > 0), GAP = live.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = live.map(x => { const len = total ? (x.value / total) * C : 0, o = { ...x, off: at, len }; at += len; return o; });
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }} role="img" aria-label={live.map(x => `${tr(x.key)} ${total ? Math.round((x.value / total) * 100) : 0}%`).join(', ')}>
        <circle cx={size / 2} cy={size / 2} r={R} style={{ fill: 'none', stroke: 'var(--color-neutral-200)', strokeWidth: width }} />
        {arcs.map(a => (
          <circle key={a.key} cx={size / 2} cy={size / 2} r={R} onClick={onFocus && (() => onFocus(focus === a.key ? null : a.key))}
            style={{ fill: 'none', stroke: a.color, strokeWidth: focus === a.key ? width + 6 : width, strokeDasharray: `${Math.max(0.01, a.len - GAP)} ${C}`, strokeDashoffset: -a.off, cursor: onFocus ? 'pointer' : undefined, opacity: focus && focus !== a.key ? 0.35 : 1, transition: 'stroke-width .2s, opacity .2s' }} />
        ))}
      </svg>
      <div style={{ position: 'absolute', inset: width + 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 1 }}>{children}</div>
    </div>
  );
}
