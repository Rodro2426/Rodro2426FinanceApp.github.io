// The phone's glass bar: the tabs, the + and, only when there's one, today's notice. Scrolling down folds the tabs into
// the one you're on; scrolling up (or tapping it) brings them back. A notice is thrown away down or to a side.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { openSheet, setUI, useApp } from '../lib/store';
import { nativeBar } from '../lib/native';
import type { Notif, Tab } from '../lib/types';
import { AskBubble } from './AskBubble';
import { BackupNowButton, NOTIF_TONE, NotifIcon } from '../sheets/ScheduleSheets';

type TabDef = [Tab, string, (p: { size?: number; sw?: number }) => ReactNode];

export function BottomBar({ tabs, notice, onOpen, onDrop }: { tabs: TabDef[]; notice?: Notif; onOpen: (n: Notif) => void; onDrop: (id: string) => void }) {
  const { ui } = useApp();
  const [down, setDown] = useState(false);
  const mini = down && !ui.guide;
  const at = tabs.findIndex(t => t[0] === ui.tab), was = useRef(at), to = useRef<'left' | 'right'>('right');
  if (at !== was.current) { to.current = at > was.current ? 'right' : 'left'; was.current = at; }
  useEffect(() => {
    let last = 0, el: HTMLElement | null = null;
    const shell = () => document.querySelector<HTMLElement>('.shell');
    const on = (e: Event) => {
      const t = e.target as HTMLElement;
      if (!t.matches?.('.main > .scroller:not([aria-hidden])')) return;
      const y = t.scrollTop, end = t.scrollHeight - t.clientHeight;
      if (t !== el) { el = t; last = y; }
      const h = Number(t.querySelector<HTMLElement>('.tab-band')?.dataset.h) || 340;
      shell()?.toggleAttribute('data-past', y > h - 150);
      if (y < 60) { setDown(false); last = y; return; }
      // The rubber band at the bottom springs back up on its own: that isn't you scrolling up.
      if (y > end - 2) return;
      if (Math.abs(y - last) > 14) { setDown(y > last); last = y; }
    };
    document.addEventListener('scroll', on, true);
    return () => { document.removeEventListener('scroll', on, true); shell()?.removeAttribute('data-past'); };
  }, []);
  useEffect(nativeBar, []);
  useEffect(() => { setDown(false); document.querySelector('.shell')?.removeAttribute('data-past'); }, [ui.tab]);

  return <>
    {notice && <Notice key={notice.id} n={notice} mini={mini} onOpen={onOpen} onDrop={onDrop} />}
    <AskBubble mini={mini} notice={!!notice} />
    <div className="tabbar" data-mini={mini || undefined}>
      <nav className="lg" data-mini={mini || undefined}>
        <span className="drop" aria-hidden="true" data-to={to.current} style={{ ['--l' as string]: mini ? 0 : at / tabs.length, ['--r' as string]: mini ? 0 : 1 - (at + 1) / tabs.length }} />
        {tabs.map(([k, label, Icon]) => {
          const on = ui.tab === k, off = mini && !on;
          return (
            <button key={k} data-tour={`tab-${k}`} onClick={() => (mini ? setDown(false) : setUI({ tab: k }))} aria-label={mini && on ? 'Show the tabs' : label} aria-current={on ? 'page' : undefined} aria-hidden={off || undefined} tabIndex={off ? -1 : undefined}
              style={{ color: on ? 'var(--brand)' : 'var(--color-text)' }}>
              <Icon size={21} sw={2} />{tabs.length < 4 && !mini && <span className="lbl">{label}</span>}
            </button>
          );
        })}
      </nav>
      <button data-tour="add" onClick={() => openSheet({ name: 'add' })} aria-label="Add expense" className="add-flower pr92">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 1.8V16.2M1.8 9H16.2" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
      </button>
    </div>
  </>;
}

const THROW = 56; // px past which letting go throws it away

function Notice({ n, mini, onOpen, onDrop }: { n: Notif; mini: boolean; onOpen: (n: Notif) => void; onDrop: (id: string) => void }) {
  const { data } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; t: number; axis: '' | 'x' | 'y'; d: number } | null>(null);
  const moved = useRef(false), gone = useRef(false);
  const bill = n.bill ? data.bills.find(b => b.id === n.bill) : undefined;
  const toPay = !!bill;
  const put = (axis: 'x' | 'y', v: number, ms = 0) => {
    const el = box.current; if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms var(--ease-out), opacity ${ms}ms ease-out` : 'none';
    el.style.transform = v ? `translate${axis.toUpperCase()}(${v}px)` : '';
    el.style.opacity = String(Math.max(0, 1 - Math.abs(v) / (axis === 'x' ? 320 : 130)));
  };
  const drop = (axis: 'x' | 'y', dir: number) => {
    if (gone.current) return;
    gone.current = true;
    put(axis, dir * (axis === 'x' ? 420 : 140), 220);
    setTimeout(() => onDrop(n.id), 200);
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current; if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; moved.current = true;
      box.current?.setPointerCapture(e.pointerId);
    }
    // Up is not a way out: it only gives a little.
    s.d = s.axis === 'x' ? dx : dy > 0 ? dy : dy / 6;
    put(s.axis, s.d);
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current; g.current = null;
    if (!s?.axis) return;
    const fast = Math.abs(s.d) / Math.max(1, e.timeStamp - s.t) > 0.5 && Math.abs(s.d) > 18, ok = s.axis === 'x' || s.d > 0;
    if (ok && e.type === 'pointerup' && (fast || Math.abs(s.d) > THROW)) drop(s.axis, Math.sign(s.d)); else put(s.axis, 0, 260);
  };
  return (
    <div ref={box} className="banner notice lg" role="status" data-noswipe data-mini={mini || undefined}
      onPointerDown={e => { if (gone.current) return; moved.current = false; g.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: '', d: 0 }; }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClickCapture={e => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } }}>
      <button className="open" onClick={() => onOpen(n)}>
        <span className="ic" style={{ background: NOTIF_TONE[n.kind].bg, color: NOTIF_TONE[n.kind].fg }}><NotifIcon kind={n.kind} /></span>
        <span className="t"><b>{n.title}</b><small>{n.body}</small></span>
      </button>
      {n.kind === 'backup' ? <BackupNowButton id={n.id} /> : toPay && <button className="act" onClick={() => openSheet({ name: 'billAsk', id: n.bill! })}>{bill?.kind === 'Income' ? 'It arrived' : 'I paid it'}</button>}
      {/* For screen readers and keyboards, which can't throw it. */}
      <button className="bye" onClick={() => drop('y', 1)} aria-label="Dismiss notification" />
    </div>
  );
}
