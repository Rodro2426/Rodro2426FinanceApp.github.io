// The two big charts of Investments: the wheel you spin with a finger (Portfolio) and the curve on the blue band (Returns
// simulator). They only draw: every number comes from screens/Investments.tsx.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmt } from '../lib/derive';
import { pctTxt } from './InvestTiles';
import { Fit } from './Fit';
import { haptic } from './haptic';
import * as I from './icons';
import { HZ, arcs, at, landing, nearest, track } from './wheel';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Slice { key: string; name: string; v: number; color: string; gain?: number; open: () => void }

const OUT = 140, IN = 99, SOFT = 7;
const point = (r: number, deg: number) => { const a = (deg - 90) * Math.PI / 180; return `${(160 + r * Math.cos(a)).toFixed(2)} ${(160 + r * Math.sin(a)).toFixed(2)}`; };
/** One block of the ring. It is drawn `SOFT` smaller and given a stroke that wide, which rounds its corners. */
function block(from: number, size: number) {
  const o = OUT - SOFT, n = IN + SOFT, edge = (r: number) => Math.min((SOFT + 2) / r * 180 / Math.PI, size / 2 - 0.05), a = edge(o), b = edge(n), big = size > 180 ? 1 : 0;
  return `M${point(o, from + a)}A${o} ${o} 0 ${big} 1 ${point(o, from + size - a)}L${point(n, from + size - b)}A${n} ${n} 0 ${big} 0 ${point(n, from + b)}Z`;
}

/** What the portfolio is made of. The block at the top is the one in the middle: spin the ring, flick it, or touch a name. */
export function Wheel({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((a, s) => a + s.v, 0), parts = arcs(slices.map(s => s.v));
  const [key, setKey] = useState(slices[0]?.key), [turned, setTurned] = useState(false);
  const i = Math.max(0, slices.findIndex(s => s.key === key)), on = slices[i];
  const stage = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  // The turn lives outside React: it changes on every frame.
  const m = useRef({ x: 0, v: 0, raf: 0, key, parts, slices, spin: null as Animation | null }).current;
  m.parts = parts; m.slices = slices;

  /** The block on top is the one in the middle. */
  const pick = (feel = true) => {
    const k = m.slices[at(m.parts, -m.x)]?.key;
    if (k !== m.key) { m.key = k; setKey(k); if (feel) haptic(); }
  };
  const put = () => { if (ring.current) ring.current.style.transform = `rotate(${m.x}deg)`; };
  const stop = () => { cancelAnimationFrame(m.raf); put(); m.spin?.cancel(); m.spin = null; stage.current?.removeAttribute('data-fast'); };
  // The phone's own animator turns it, with every frame worked out before it starts: it runs at the screen's speed (120 a
  // second on an iPhone Pro) even while the page is busy. What runs here only follows it, to know which block is on top.
  const spring = (to: number, feel = true) => {
    stop();
    const el = ring.current;
    if (!el || calm()) { m.x = to; m.v = 0; put(); pick(feel); return; }
    const path = track(m.x, m.v, to), ms = (path.length - 1) * 1000 / HZ;
    const spin = m.spin = el.animate(path.map(x => ({ transform: `rotate(${x}deg)` })), { duration: ms, fill: 'forwards' });
    const follow = () => {
      if (m.spin !== spin) return;
      const f = Math.min(path.length - 1, Math.round(Number(spin.currentTime ?? 0) / 1000 * HZ)), was = path[Math.max(0, f - 1)];
      m.x = path[f]; m.v = (m.x - was) * HZ;
      // The block on top only steps out once the wheel is slow: redrawing it on the run is what made it stutter.
      stage.current?.toggleAttribute('data-fast', Math.abs(m.v) > 110);
      pick(feel);
      if (f >= path.length - 1) { m.v = 0; stop(); } else m.raf = requestAnimationFrame(follow);
    };
    m.raf = requestAnimationFrame(follow);
  };
  const goTo = (n: number, feel = true) => spring(nearest(m.x, -parts[n].mid), feel);

  // It comes in spinning and stops on the biggest one; when the amounts change it stays on the one it was on.
  const shape = slices.map(s => s.key + Math.round(s.v)).join(), first = useRef(true);
  useLayoutEffect(() => {
    if (!parts.length) return;
    const n = Math.max(0, slices.findIndex(s => s.key === m.key));
    if (first.current) { first.current = false; m.x = -parts[n].mid - (calm() ? 0 : 200); m.key = slices[n].key; }
    spring(nearest(m.x + 180, -parts[n].mid), false);
    return stop;
  }, [shape]);

  useEffect(() => {
    const el = stage.current; if (!el) return;
    let drag: { id: number; a: number; t: number; x: number; y: number; moved: boolean } | null = null;
    const polar = (x: number, y: number) => { const b = el.getBoundingClientRect(), dx = x - b.left - b.width / 2, dy = y - b.top - b.height / 2; return { a: Math.atan2(dy, dx) * 180 / Math.PI + 90, r: Math.hypot(dx, dy) / b.width * 320 }; };
    const grabs = (r: number) => r > IN - 8 && r < 162;
    const down = (e: PointerEvent) => {
      const p = polar(e.clientX, e.clientY); if (drag || e.button || !grabs(p.r)) return;
      stop(); m.v = 0;
      drag = { id: e.pointerId, a: p.a, t: e.timeStamp, x: e.clientX, y: e.clientY, moved: false };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const p = polar(e.clientX, e.clientY), turn = nearest(0, p.a - drag.a), dt = Math.max(1, e.timeStamp - drag.t) / 1000;
      if (!drag.moved) { drag.moved = true; setTurned(true); }
      m.v = m.v * 0.6 + turn / dt * 0.4; m.x += turn; drag.a = p.a; drag.t = e.timeStamp; put(); pick();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      // A finger that stopped before letting go doesn't throw it.
      if (d.moved) { if (e.timeStamp - d.t > 80) m.v = 0; m.v = Math.max(-1400, Math.min(1400, m.v)); spring(landing(m.parts, m.x, m.v)); }
      else { const n = at(m.parts, d.a - m.x); setTurned(true); spring(nearest(m.x, -m.parts[n].mid)); }
    };
    // On the ring the finger turns it; in the middle and around it the page still scrolls.
    const hold = (e: TouchEvent) => { if (drag && e.cancelable) e.preventDefault(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('touchmove', hold, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('touchmove', hold); };
  }, []);

  const share = (v: number) => `${v / (total || 1) < 0.01 ? '<1' : Math.round(v / (total || 1) * 100)}%`;
  return (
    <div className="wheel" style={{ '--c': on?.color ?? 'var(--brand)' } as React.CSSProperties}>
      <div className="stage" ref={stage} data-noswipe>
        <span className="halo" aria-hidden="true" /><span className="disc" aria-hidden="true" />
        <div className="dial" aria-hidden="true"><div className="turn" ref={ring}><svg viewBox="0 0 320 320">
          {slices.length === 1 || !slices.length ? <circle cx="160" cy="160" r={(OUT + IN) / 2} style={{ fill: 'none', stroke: on?.color ?? 'var(--color-neutral-200)', strokeWidth: OUT - IN }} />
            : slices.map((s, n) => <path key={s.key} d={block(parts[n].from, parts[n].size)} className={n === i ? 'on' : ''} style={{ fill: s.color, stroke: s.color, strokeWidth: SOFT * 2 }} />)}
        </svg></div></div>
        <span className="pin" aria-hidden="true" />
        {on && <button className="mid" onClick={on.open}>
          <span key={on.key} className="in">
            <small translate={on.key.startsWith('_') ? undefined : 'no'}>{on.name}</small>
            <b><Fit t={fmt(on.v)} /></b>
            <em>{on.gain != null && <span style={{ color: on.gain >= 0 ? 'var(--money-in)' : 'var(--color-accent-700)' }}>{pctTxt(on.gain)}</span>}<span>{share(on.v)}</span></em>
          </span>
          <span className="see">See<I.Chevron size={13} /></span>
        </button>}
      </div>
      {slices.length > 1 && <span className="hint" data-off={turned || undefined}>Spin the wheel</span>}
      {slices.length > 1 && <div className="names">
        {slices.map((s, n) => <button key={s.key} aria-pressed={n === i} onClick={() => { setTurned(true); goTo(n); }}><i style={{ background: s.color }} /><span translate={s.key.startsWith('_') ? undefined : 'no'}>{s.name}</span><b>{share(s.v)}</b></button>)}
      </div>}
    </div>
  );
}

export interface Grown { m: number; money: number; interest: number; bal: number }
const DOTS = 60;

/** How the money grows, on the blue band: your own money is the dashed line and what it earns is the green on top. Slide a finger along it. */
export function GrowthCurve({ rows, tip, onTip, when }: { rows: Grown[]; /** The moment under the finger. */ tip: number | null; onTip: (i: number | null) => void; when: (m: number) => string }) {
  const last = rows.length - 1;
  // The scale starts a bit under the first amount, not at 0: what it earns would be a thread next to what you put in.
  const top = Math.max(...rows.map(x => x.bal)), low = Math.min(...rows.map(x => x.money)), base = Math.max(0, low - ((top - low) || top || 1) * 0.3);
  const y = (v: number) => 92 - (v - base) / (top - base || 1) * 84;
  const sample = (k: 'money' | 'bal') => Array.from({ length: DOTS + 1 }, (_, n) => { const p = n / DOTS * last, a = Math.floor(p), b = Math.min(last, a + 1); return y(rows[a][k] + (rows[b][k] - rows[a][k]) * (p - a)); });
  const goal = [sample('money'), sample('bal')], sig = goal.map(g => g.map(n => n.toFixed(1)).join()).join();
  // It rises from flat when it opens, and bends from one shape to the next when a number changes.
  const [now, setNow] = useState(() => (calm() ? goal : goal.map(g => g.map(() => 92))));
  const live = useRef(now); live.current = now;
  useEffect(() => {
    if (calm()) { setNow(goal); return; }
    const from = live.current, t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 650), e = 1 - (1 - p) ** 4; setNow(goal.map((g, k) => g.map((v, n) => from[k][n] + (v - from[k][n]) * e))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [sig]);

  const plot = useRef<HTMLDivElement>(null), felt = useRef(-1), down = useRef(false);
  const read = (e: React.PointerEvent) => {
    const b = plot.current!.getBoundingClientRect(), i = Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * last), notch = Math.round(i / last * Math.min(24, last));
    if (notch !== felt.current) { felt.current = notch; haptic(); }
    onTip(i);
  };
  const end = () => { down.current = false; felt.current = -1; onTip(null); };
  const i = Math.min(tip ?? last, last), x = i / last * 100, yAt = (g: number[]) => { const p = i / last * DOTS, a = Math.floor(p), b = Math.min(DOTS, a + 1); return g[a] + (g[b] - g[a]) * (p - a); };
  const line = (g: number[]) => g.map((v, n) => `${(n / DOTS * 100).toFixed(2)},${v.toFixed(2)}`);
  const money = line(now[0]), bal = line(now[1]), cut = { clipPath: `inset(-20% ${100 - x}% -20% -5%)` };
  return (
    <div className="curve" data-noswipe data-live={tip != null || undefined}>
      <div className="plot" ref={plot} onPointerDown={e => { if (e.button) return; down.current = true; e.currentTarget.setPointerCapture(e.pointerId); read(e); }} onPointerMove={e => { if (down.current || e.pointerType === 'mouse') read(e); }} onPointerUp={end} onPointerCancel={end} onPointerLeave={() => { if (!down.current) end(); }}>
        {/* The whole curve, faint, and over it the part up to the finger. */}
        {[false, true].map(lit => <svg key={String(lit)} className={lit ? 'lit' : 'faint'} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={lit ? cut : undefined}>
          {lit && <defs><linearGradient id="curve-earn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7df5c3" stopOpacity=".75" /><stop offset="1" stopColor="#7df5c3" stopOpacity=".12" /></linearGradient></defs>}
          {lit && <polygon points={`0,100 ${money.join(' ')} 100,100`} fill="#fff" fillOpacity=".1" />}
          {lit && <polygon points={`${bal.join(' ')} ${[...money].reverse().join(' ')}`} fill="url(#curve-earn)" />}
          <polyline className="own" points={money.join(' ')} /><polyline className="all" points={bal.join(' ')} />
        </svg>)}
        <span className="cross" style={{ left: `${x}%` }} />
        <span className="pt own" style={{ left: `${x}%`, top: `${yAt(now[0])}%` }} /><span className="pt all" style={{ left: `${x}%`, top: `${yAt(now[1])}%` }} />
        <input type="range" min={0} max={last} value={i} onChange={e => onTip(Number(e.target.value))} onBlur={() => onTip(null)} aria-label="Balance over time" aria-valuetext={`${when(rows[i].m)}: ${fmt(rows[i].bal)}`} />
      </div>
      <div className="ends"><span>{when(0)}</span><span>{when(rows[last].m)}</span></div>
    </div>
  );
}
