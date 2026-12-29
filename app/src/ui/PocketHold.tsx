// A pocket's tile on Home. Tap opens it. Press and hold (right-click on a computer) lifts it and opens a small glass menu.
// Keep holding and drag: the money comes off as a drop; let it go on another pocket to choose how much to move there.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ink, vivid } from '../lib/constants';
import { fmt } from '../lib/derive';
import { openSheet, setUI } from '../lib/store';
import { haptic } from './haptic';
import { useLongPress } from './longPress';
import * as I from './icons';

const PULL = 14, MENU_W = 272, MENU_H = 208;

export function PocketHold({ id, name, hue, left, onOpen, style, tour, landed, ticket, onLanded, children }: { id: string; name: string; hue: number; left: number; onOpen: () => void; style: CSSProperties; tour?: string; landed?: boolean; ticket?: { id: string; note: string; amt: number }; onLanded?: (id: string) => void; children: ReactNode }) {
  const me = useRef<HTMLDivElement>(null), drop = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null), held = useRef(false), fresh = useRef(false), end = useRef<(() => void) | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; w: number; h: number; H: number; W: number } | null>(null);
  const [pull, setPull] = useState<{ x: number; y: number } | null>(null);
  const host = () => me.current?.closest('.shell') ?? document.body;

  // While holding, the finger moves the drop, not the page. iPhone only allows that from a listener that isn't passive.
  useEffect(() => {
    const el = me.current!, stop = (e: TouchEvent) => { if (held.current) { e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => { el.removeEventListener('touchmove', stop); end.current?.(); };
  }, []);

  const track = () => {
    const from = down.current; if (!from) return;
    held.current = true;
    let over: Element | null = null, out = false;
    const at = (e: PointerEvent) => { const s = host().getBoundingClientRect(); return { x: e.clientX - s.left, y: e.clientY - s.top }; };
    const move = (e: PointerEvent) => {
      if (!out) {
        if (left <= 0 || Math.hypot(e.clientX - from.x, e.clientY - from.y) < PULL) return;
        out = true; setMenu(null); setPull(at(e));
      }
      const p = at(e); if (drop.current) drop.current.style.translate = `${p.x}px ${p.y}px`;
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pk]') ?? null, next = t && t.getAttribute('data-pk') !== id ? t : null;
      if (next !== over) { over?.classList.remove('pk-over'); next?.classList.add('pk-over'); if (next) haptic(); over = next; }
    };
    const done = (e?: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done);
      end.current = null; held.current = false; down.current = null; setPull(null);
      over?.classList.remove('pk-over');
      const to = over?.getAttribute('data-pk');
      if (e?.type === 'pointerup' && to) openSheet({ name: 'move', id, to });
    };
    end.current = done;
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done);
  };
  const { style: noSelect, ...press } = useLongPress(() => {
    const r = me.current!.getBoundingClientRect(), s = host().getBoundingClientRect();
    fresh.current = false; haptic(); setMenu({ x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height, H: s.height, W: s.width }); track();
  });
  // The ticket is drawn over the screen, not in the grid: the carousel around the pockets would cut it off.
  const [tk, setTk] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (!ticket) return setTk(null);
    const r = me.current!.getBoundingClientRect(), s = host().getBoundingClientRect();
    setTk({ left: r.left - s.left, width: r.width, top: r.top - s.top - 120 });
  }, [ticket?.id]);
  const act = (go: () => void) => () => { setMenu(null); go(); };
  const below = menu && menu.y + menu.h + MENU_H + 24 < menu.H;
  return <>
    <div ref={me} {...press} data-pk={id} data-tour={tour} onClick={onOpen} className={'pr97 glow pk-tile' + (landed ? ' tk-in' : '')} style={{ ...style, ...noSelect }}
      onPointerDown={e => { if (e.button === 0) down.current = { x: e.clientX, y: e.clientY }; press.onPointerDown(e); }}
      onPointerUp={() => { if (!held.current) down.current = null; press.onPointerUp(); }}>{children}</div>
    {ticket && tk && createPortal(<div className="tk" aria-hidden="true" style={tk} onAnimationEnd={() => onLanded?.(ticket.id)}><span><b>{ticket.note}</b><b>{fmt(ticket.amt)}</b></span></div>, host())}
    {menu && createPortal(
      <div className="pk-hold" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setMenu(null); } }}>
        {/* Letting go of the hold also "clicks" here: only a press that starts on it (or the keyboard) closes. */}
        <button className="pk-dim" aria-label="Close" onPointerDown={() => { fresh.current = true; }} onClick={e => { if (fresh.current || !e.detail) setMenu(null); }} />
        <div className="glow pk-tile pk-lift" aria-hidden="true" style={{ ...style, gridColumn: undefined, left: menu.x, top: menu.y, width: menu.w, height: menu.h }}>{children}</div>
        <div role="menu" aria-label={name} className="lg pk-menu" style={{ width: MENU_W, left: Math.min(Math.max(12, menu.x), menu.W - MENU_W - 12), top: below ? menu.y + menu.h + 10 : Math.max(12, menu.y - MENU_H - 10), transformOrigin: `${menu.x > menu.W / 3 ? 'right' : 'left'} ${below ? 'top' : 'bottom'}` }}>
          <button role="menuitem" autoFocus onClick={act(() => openSheet({ name: 'add', pocket: id }))}><I.Plus size={19} />Add expense</button>
          <button role="menuitem" onClick={act(() => openSheet({ name: 'move', id }))}><I.Swap size={19} />Move leftover</button>
          <button role="menuitem" onClick={act(() => openSheet({ name: 'editPocket', id }))}><I.Pencil size={19} />Edit pocket</button>
          <button role="menuitem" onClick={act(() => setUI({ page: `pockets:${id}` }))}><I.Calendar size={19} />Pocket manager</button>
        </div>
      </div>, host())}
    {pull && createPortal(<div ref={drop} className="pk-drop" aria-hidden="true" style={{ translate: `${pull.x}px ${pull.y}px` }}><span style={{ ['--d' as string]: vivid(hue), color: ink(hue) }}>{fmt(left)}</span></div>, host())}
  </>;
}
