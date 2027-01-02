// The sums behind the portfolio's wheel (ui/InvestCharts.tsx). Degrees, clockwise from the top.
export interface Arc { from: number; size: number; mid: number }

/** The smallest block that can be seen and touched; the big ones give up the room. Its true share is written beside it. */
const MIN = 9;
export function arcs(vals: number[]): Arc[] {
  const total = vals.reduce((a, v) => a + v, 0) || 1, small = (v: number) => v / total * 360 < MIN;
  const big = vals.filter(v => !small(v)).reduce((a, v) => a + v, 0) || 1, room = 360 - vals.filter(small).length * MIN;
  let at = 0;
  return vals.map(v => { const size = small(v) ? MIN : v / big * room, a = { from: at, size, mid: at + size / 2 }; at += size; return a; });
}
/** Which block is at this angle. */
export const at = (p: Arc[], deg: number) => { const a = ((deg % 360) + 360) % 360, i = p.findIndex(x => a < x.from + x.size); return i < 0 ? Math.max(0, p.length - 1) : i; };
/** The turn closest to `x` that looks the same as `to`. */
export const nearest = (x: number, to: number) => to + Math.round((x - to) / 360) * 360;
/** Where a thrown wheel stops: on the middle of the block its speed (degrees a second) would take it to. */
export function landing(p: Arc[], x: number, v: number) { const end = x + v * 0.3; return p.length ? nearest(end, -p[at(p, -end)].mid) : end; }
/** Frames a second the spin is worked out at: an iPhone Pro's screen. */
export const HZ = 120;
/** The whole spin ahead of time, one turn per frame: a spring from `x`, at speed `v`, to `to`. */
export function track(x: number, v: number, to: number) {
  const out = [x], dt = 1 / HZ / 4;
  while (out.length < HZ * 4 && (Math.abs(to - x) > 0.04 || Math.abs(v) > 0.6)) {
    for (let k = 0; k < 4; k++) { v += ((to - x) * 62 - v * 14.6) * dt; x += v * dt; }
    out.push(x);
  }
  out.push(to);
  return out;
}
