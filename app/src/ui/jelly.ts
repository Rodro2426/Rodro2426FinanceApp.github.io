// Buttons and blocks that feel soft, like Apple's glass controls: they swell under the finger, lean and stretch the way
// it pulls, and wobble back when let go. One set of listeners for the whole app.
// Inside an iPhone app JavaScript draws at most 60 times a second, so nothing here moves frame by frame: each touch only
// sets where to go, and the screen itself plays the motion (CSS `scale` and `translate`), even while the app is busy.
const SOFT = 'button, [role=button], .pk-tile, .band-glass, [style*="cursor: pointer"]';
const HARD = '.swipe-front, .pad-panel *, .tabbar *, .pk-hold *, [disabled], [data-hard]';
const REACH = 12;
const FOLLOW = 'scale .24s cubic-bezier(.3,1.5,.5,1), translate .15s cubic-bezier(.2,.7,.3,1), transform .2s';
/** How far the block follows a pull of `d` px: almost 1:1 at first, never more than REACH. */
export const lean = (d: number) => (d * REACH) / (REACH + Math.abs(d) * 0.55) * 0.55;

/** What is left of the pull at each turn of the wobble, and when: a spring's own peaks, joined by its own curve. */
export const WOBBLE = [[1, 0], [-0.19, 0.36], [0.036, 0.72], [0, 1]] as const;

/** The block to move: the closest soft one with a colour of its own (a bare row of text swelling looks like a mistake). */
function softOf(t: Element | null): HTMLElement | null {
  const el = t?.closest<HTMLElement>(SOFT); if (!el || el.matches(HARD)) return null;
  const s = getComputedStyle(el);
  return /, 0\)$|\/ 0\)$|transparent/.test(s.backgroundColor) || parseFloat(s.borderRadius) < 8 || el.offsetHeight > 320 ? null : el;
}

/** Where the block is on screen right now, mid-motion or not. */
function now(el: HTMLElement) {
  const s = getComputedStyle(el), n = (v: string) => (v === 'none' ? [] : v.split(' ').map(parseFloat));
  const [sx = 1, sy = sx] = n(s.scale), [x = 0, y = 0] = n(s.translate);
  return { sx, sy, x, y };
}

function hold(el: HTMLElement, x0: number, y0: number, id: number) {
  const w = el.offsetWidth, h = el.offsetHeight, size = Math.max(w, h);
  const grow = 1 + Math.min(0.08, 7 / size), k = Math.min(0.07, 8 / size);
  const keep = 'jelly' in el.dataset ? el.dataset.jelly! : el.style.transition;
  const to = (sx: number, sy: number, x: number, y: number) => { el.style.scale = `${sx.toFixed(4)} ${sy.toFixed(4)}`; el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`; };
  // Caught while it still wobbles: carry on from there.
  const back = el.getAnimations().filter(a => a.id === 'jelly');
  if (back.length) { const p = now(el); el.style.transition = 'none'; to(p.sx, p.sy, p.x, p.y); back.forEach(a => a.cancel()); void el.offsetWidth; }
  el.dataset.jelly = keep; el.style.transition = FOLLOW; to(grow, grow, 0, 0);
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const x = lean(e.clientX - x0), y = lean(e.clientY - y0), sx = Math.abs(x) / REACH, sy = Math.abs(y) / REACH;
    to(grow + (sx - sy * 0.6) * k, grow + (sy - sx * 0.6) * k, x, y);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    const p = now(el);
    el.style.removeProperty('scale'); el.style.removeProperty('translate'); el.style.transition = keep;
    const a = el.animate(WOBBLE.map(([m, offset]) => ({ offset, easing: 'cubic-bezier(.37,0,.63,1)', scale: `${1 + (p.sx - 1) * m} ${1 + (p.sy - 1) * m}`, translate: `${p.x * m}px ${p.y * m}px` })), { duration: 520 });
    a.id = 'jelly'; a.onfinish = () => { delete el.dataset.jelly; };
  };
  addEventListener('pointermove', move, { passive: true }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}

export function startJelly() {
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = softOf(e.target as Element);
    if (el) hold(el, e.clientX, e.clientY, e.pointerId);
  };
  document.addEventListener('pointerdown', down, { passive: true });
  return () => document.removeEventListener('pointerdown', down);
}
