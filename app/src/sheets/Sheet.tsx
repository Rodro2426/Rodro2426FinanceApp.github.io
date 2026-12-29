import { createContext, useContext, useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { EASE, FLICK } from '../ui/swipe';
import { closeSheet, getState } from '../lib/store';
import { tr } from '../lib/i18n';
import * as I from '../ui/icons';

/** A sheet shown inside the first-time setup's story (Setup.tsx) instead of over the app: same form and features, in the
 *  story's dark look (.story-skin), with its main button at the bottom; closing it goes back to the setup's list. */
export const SheetHost = createContext<{ close: () => void } | null>(null);
/** What a sheet calls when it's done: back to the setup's list when hosted there, otherwise it closes. */
export const useSheetClose = () => useContext(SheetHost)?.close ?? closeSheet;
export const useHosted = () => !!useContext(SheetHost);

/** `action`: the sheet's main button (Save, Add…), shown at the top right next to the close button. */
export function SheetFrame({ title, children, topOnFocus, action, tool }: { title: string; children: ReactNode; topOnFocus?: boolean; tool?: ReactNode; action?: { label: string; onClick: () => void; disabled?: boolean } }) {
  const panel = useRef<HTMLDivElement>(null);
  const host = useContext(SheetHost);
  // Keep the top of the sheet in view while the keyboard slides up.
  const toTop = () => { if (!topOnFocus) return; [0, 120, 350].forEach(t => setTimeout(() => panel.current?.scrollTo({ top: 0 }), t)); };
  // The sheet follows the finger down, from the bar on top or from anywhere once its content is at the start; let go past
  // a third of it, or with a quick flick, and it slides away and closes; otherwise it slides back. It can be caught while
  // it's still moving. Moved directly, no re-render per frame.
  const drag = useRef<{ y: number; from: number; lastY: number; lastT: number; v: number } | null>(null);
  const scrim = () => panel.current?.previousElementSibling as HTMLElement | null;
  const start = (y: number, t: number) => {
    const p = panel.current; if (!p || p.parentElement?.dataset.going != null) return;
    const from = new DOMMatrix(getComputedStyle(p).transform).m42; // where it is right now, also halfway through opening
    drag.current = { y, from, lastY: y, lastT: t, v: 0 };
    p.style.animation = 'none'; p.style.transition = 'none'; p.style.transform = `translateY(${from}px)`;
    const s = scrim(); if (s) { s.style.animation = 'none'; s.style.transition = 'none'; }
  };
  const follow = (y: number, t: number) => {
    const g = drag.current, p = panel.current; if (!g || !p) return;
    const dt = t - g.lastT; if (dt > 0) g.v = 0.6 * ((y - g.lastY) / dt) + 0.4 * g.v;
    g.lastY = y; g.lastT = t;
    const dy = g.from + y - g.y, to = dy > 0 ? dy : Math.max(-24, dy / 4); // a little give upwards, like iOS
    p.style.transform = `translateY(${to}px)`;
    const s = scrim(); if (s) s.style.opacity = String(Math.max(0, 1 - Math.max(0, to) / p.offsetHeight));
  };
  const letGo = (y: number, t: number, cancelled: boolean) => {
    const g = drag.current, p = panel.current; drag.current = null; if (!g || !p) return;
    if (t - g.lastT > 80) g.v = 0; // it stopped before letting go
    const dy = g.from + y - g.y, h = p.offsetHeight, s = scrim();
    // Past a third closes, unless the finger was already going back up.
    if (!cancelled && ((dy > h / 3 && g.v > -0.2) || (dy > 10 && g.v > FLICK))) {
      const ms = Math.round(Math.min(300, Math.max(140, (h - dy) / Math.max(g.v, 1.2))));
      p.style.transition = `transform ${ms}ms ${EASE}`; p.style.transform = `translateY(${h + 40}px)`;
      if (s) { s.style.transition = `opacity ${ms}ms ease`; s.style.opacity = '0'; }
      if (p.parentElement) p.parentElement.dataset.going = '';
      setTimeout(closeSheet, ms);
      return;
    }
    p.style.transition = `transform 380ms ${EASE}`; p.style.transform = 'translateY(0)';
    if (s) { s.style.transition = 'opacity 300ms ease'; s.style.opacity = ''; }
    setTimeout(() => { if (!drag.current && p.parentElement?.dataset.going == null) { p.style.transition = ''; p.style.transform = ''; } }, 400);
  };
  // Mouse: only from the bar on top. Fingers: the listeners below.
  const down = (e: PointerEvent) => { if (e.pointerType === 'touch') return; e.currentTarget.setPointerCapture(e.pointerId); start(e.clientY, e.timeStamp); };
  const move = (e: PointerEvent) => { if (e.pointerType !== 'touch') follow(e.clientY, e.timeStamp); };
  const up = (e: PointerEvent) => { if (e.pointerType !== 'touch') letGo(e.clientY, e.timeStamp, e.type !== 'pointerup'); };
  useEffect(() => {
    const p = panel.current; if (!p) return;
    let at: { x: number; y: number; grab: boolean } | null = null, on = false;
    // Text boxes, sliders and what has its own drag or its own scroll keep their touches.
    const free = (el: Element | null) => {
      for (let n = el; n && n !== p; n = n.parentElement) if (n.matches('input, textarea, select, [data-noswipe]') || n.scrollTop > 0 || getComputedStyle(n).touchAction === 'none') return false;
      return p.scrollTop <= 0;
    };
    const begin = (e: TouchEvent) => {
      if (on) return;
      const t = e.touches[0], el = e.target as Element, grab = !!el.closest('.grab');
      at = e.touches.length === 1 && (grab || free(el)) ? { x: t.clientX, y: t.clientY, grab } : null;
    };
    const go = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!on) {
        if (!at) return;
        const dx = t.clientX - at.x, dy = t.clientY - at.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
        if (!at.grab && (dy <= 0 || dy < Math.abs(dx) * 1.2 || p.scrollTop > 0)) { at = null; return; } // it's a scroll or a sideways swipe
        start(t.clientY, e.timeStamp); on = !!drag.current; at = null;
        if (!on) return;
      }
      if (e.cancelable) e.preventDefault();
      follow(t.clientY, e.timeStamp);
    };
    const end = (e: TouchEvent) => { at = null; if (!on || e.touches.length) return; on = false; letGo(e.changedTouches[0].clientY, e.timeStamp, e.type !== 'touchend'); };
    p.addEventListener('touchstart', begin, { passive: true }); p.addEventListener('touchmove', go, { passive: false });
    p.addEventListener('touchend', end); p.addEventListener('touchcancel', end);
    return () => { p.removeEventListener('touchstart', begin); p.removeEventListener('touchmove', go); p.removeEventListener('touchend', end); p.removeEventListener('touchcancel', end); };
  }, []);
  if (host) return (
    <div className="story-skin" role="group" aria-label={title} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 34 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.7)' }}>{title}</span>
        <button onClick={host.close} style={{ height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'rgba(255,255,255,0.12)', color: 'var(--color-text)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
      </div>
      {children}
      <span style={{ flex: 1, minHeight: 20 }} />
      {action && <div style={{ position: 'sticky', bottom: 'calc(var(--tb, 0px) + 12px)', marginTop: 16, zIndex: 3 }}>
        <button onClick={action.onClick} disabled={action.disabled} className="pr97" style={{ width: '100%', height: 54, borderRadius: 999, border: 0, background: action.disabled ? '#3a4266' : '#8ea6ff', color: action.disabled ? 'rgba(242,239,234,0.55)' : '#0b1440', fontSize: 16, fontWeight: 800, cursor: action.disabled ? 'default' : 'pointer' }}>{action.label}</button>
      </div>}
    </div>
  );
  return (
    // Over the month plan (z 86) when it's open, so "New pocket" in its last step opens on top of it.
    <div data-sheet style={{ position: 'absolute', inset: 0, zIndex: getState().ui.monthChange ? 95 : 40, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div className="sheet-scrim" onClick={closeSheet} style={{ position: 'absolute', inset: 0, background: 'rgba(32,30,29,.3)' }} />
      <div ref={panel} onFocus={toTop} className="sheet-panel noscroll" role="dialog" aria-label={title} style={{ position: 'relative', background: 'var(--page)', borderRadius: '32px 32px 0 0', padding: '10px 20px calc(24px + var(--tb))', maxHeight: '88%', overflowY: 'auto', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-lg)' }}>
        <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true"
          style={{ margin: '-10px -20px 0', padding: '10px 0 10px', display: 'flex', justifyContent: 'center', touchAction: 'none', cursor: 'grab', flex: 'none' }}>
          <div className="grabber" style={{ width: 40, height: 5, borderRadius: 999, background: 'var(--color-neutral-300)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 6px', gap: 10, ...(action ? { position: 'sticky', top: -10, zIndex: 3, background: 'var(--page)', margin: '0 -20px 6px', padding: '10px 20px 8px' } : {}) }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: tr(title).length > 16 ? 21 : 24, lineHeight: 1.15, fontWeight: 700, letterSpacing: '-0.025em', overflowWrap: 'break-word' }}>{title}</span>
          {action && <button onClick={action.onClick} disabled={action.disabled} className="hit pr97" style={{ flex: 'none', height: 34, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: action.disabled ? 'default' : 'pointer', opacity: action.disabled ? 0.4 : 1, transition: 'opacity .15s' }}>{action.label}</button>}
          {tool}
          <button onClick={closeSheet} aria-label="Close" data-back className="hit" style={{ width: 34, height: 34, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 'var(--color-neutral-200)', color: 'var(--color-text)', cursor: 'pointer', padding: 0, flex: 'none' }}>
            <I.X size={16} sw={2.5} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
