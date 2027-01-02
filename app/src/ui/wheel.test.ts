import { expect, it } from 'vitest';
import { arcs, at, landing, nearest, track, HZ } from './wheel';

const p = arcs([50, 25, 25]); // 0-180, 180-270, 270-360
it('finds the block under an angle, whatever the turns', () => {
  expect([0, 179, 181, 300, -10, 725].map(a => at(p, a))).toEqual([0, 0, 1, 2, 2, 0]);
});
it('takes the short way round', () => { expect(nearest(350, 10)).toBe(370); expect(nearest(-700, 0)).toBe(-720); });
it('always stops on the middle of a block, and further when thrown harder', () => {
  for (const [x, v] of [[0, 0], [-100, 900], [500, -1400], [33, 20]]) { const end = landing(p, x, v), a = ((-end % 360) + 360) % 360; expect(p.some(s => Math.abs(s.mid - a) < 1e-6)).toBe(true); }
  expect(landing(p, -90, 1400)).toBeGreaterThan(landing(p, -90, 0));
});
it('keeps tiny blocks big enough to touch and still fills the ring', () => {
  const a = arcs([5000, 4000, 1, 2, 0.5]);
  expect(Math.min(...a.map(x => x.size))).toBe(9); expect(a.reduce((s, x) => s + x.size, 0)).toBeCloseTo(360); expect(a[0].size / a[1].size).toBeCloseTo(1.25);
});
it('spins without a jump: starts where it is, ends where it should, and no frame skips', () => {
  for (const [x, v, to] of [[0, 0, 40], [-200, 0, -40], [10, 1400, 430], [10, -1400, -410]]) {
    const r = track(x, v, to), steps = r.slice(1).map((n, i) => Math.abs(n - r[i]));
    expect(r[0]).toBe(x); expect(r[r.length - 1]).toBe(to); expect(r.length).toBeLessThan(HZ * 2.5); expect(Math.max(...steps)).toBeLessThan(15);
  }
});
