// The block store ("Layout" at the bottom of any main screen): every block of every screen, grouped by the screen it
// comes from, each with a small picture and a round + to put it on the screen you're editing.
import { useLayoutEffect, useRef, useState } from 'react';
import { useApp, flash, setData, setUI } from '../lib/store';
import { ask } from '../ui/Ask';
import { PROFILES, layoutsOf, profileInUse, type Profile } from '../ui/profiles';
import { ink, vivid } from '../lib/constants';
import { saveLayout } from '../ui/Blocks';
import { CATALOG, Foreign, SCREENS, idOn, isNative, isShown, type Entry, type Screen } from '../ui/blockCatalog';
import { useDesk } from '../ui/Desk';
import { SubPage } from './Reports';
import * as I from '../ui/icons';

const ON: Record<Screen, string> = { home: 'On Home screen', accounts: 'On Accounts', budget: 'On Budget', insights: 'On Insights', social: 'On Friends' };
const ALSO_HOME = 'Also on Home screen';

export default function BlockStore({ page }: { page: Screen }) {
  const { data: d } = useApp();
  const desk = useDesk();
  const [tab, setTab] = useState<Screen | 'all'>('all');
  const saved = d.settings.layouts?.[page];
  const name = SCREENS.find(s => s[0] === page)![1];
  const toggle = (id: string) => {
    const l = saved ?? { order: [], hidden: [] };
    saveLayout(page, isShown(d, page, id)
      ? { order: l.order.includes(id) ? l.order : [...l.order, id], hidden: [...l.hidden.filter(x => x !== id), id] }
      : { order: l.order.includes(id) ? l.order : [...l.order, id], hidden: l.hidden.filter(x => x !== id) });
  };
  const groups = SCREENS.map(([s, title]) => ({ s, title, items: even(CATALOG.filter(e => e.src === s)) }));
  return (
    <SubPage title="Blocks" back={() => setUI({ page: null, tab: page })} backLabel="Back">
      <label className="hv-n200" style={{ position: 'relative', alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 14px', borderRadius: 999, background: 'var(--surface)', fontSize: 14, fontWeight: 600, color: 'var(--color-neutral-700)', cursor: 'pointer' }}>
        <span>Adding to</span><b style={{ color: 'var(--color-text)' }}>{name}</b><I.Chevron size={13} color="var(--color-neutral-600)" style={{ transform: 'rotate(90deg)' }} />
        <select value={page} onChange={e => setUI({ page: `blocks:${e.target.value}` })} aria-label="Screen to add blocks to" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', fontSize: 16 }}>
          {SCREENS.map(([s, t]) => <option key={s} value={s}>{t}</option>)}
        </select>
      </label>

      <Profiles />

      <div style={{ display: 'grid', gridTemplateColumns: saved ? '1fr 1fr' : '1fr', gap: 10, maxWidth: 560 }}>
        {!(desk && page === 'home') && <Hero tint title="Move or hide" sub="The blocks you have now" onClick={() => setUI({ page: null, tab: page, editLayout: page })} />}
        {saved && <Hero title="Start over" sub="Back to the original layout" onClick={() => saveLayout(page, undefined)} icon={<I.Refresh size={17} />} />}
      </div>

      <div role="tablist" aria-label="Blocks by screen" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '6px -18px 0', padding: '0 18px', scrollbarWidth: 'none' }}>
        {([['all', 'All', CATALOG.length], ...groups.map(g => [g.s, g.title, g.items.length])] as [Screen | 'all', string, number][]).map(([k, t, n]) => {
          const on = tab === k;
          return <button key={k} role="tab" aria-selected={on} onClick={() => setTab(k)} className={on ? '' : 'hv-n200'} style={{ flex: 'none', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: on ? 'var(--color-text)' : 'var(--surface)', color: on ? 'var(--on-text)' : 'var(--color-text)', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7 }}>
            <span>{t}</span><span style={{ fontSize: 12, opacity: 0.6 }}>{n}</span>
          </button>;
        })}
      </div>

      {groups.filter(g => tab === 'all' || g.s === tab).map(g => <section key={g.s} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '12px 4px 0' }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{g.title}</h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{`${g.items.length} blocks`}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: desk ? 'repeat(4, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))', gridAutoFlow: 'row dense', gap: 10 }}>
          {g.items.map(e => {
            const id = idOn(e, page), on = isShown(d, page, id), [, src, own] = isNative(id) ? ['', page, id] : id.split(':');
            return (
              <article key={e.src + e.id} aria-label={e.name} style={{ gridColumn: e.wide ? 'span 2' : undefined, position: 'relative', background: 'var(--surface)', borderRadius: 24, padding: 10, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <div aria-hidden="true" style={{ position: 'relative' }}>
                  <Live src={src as Screen} id={own} h={e.wide ? 210 : 170} wide={e.wide} />
                  {on && <span style={{ position: 'absolute', top: 8, left: 8, fontSize: 12, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: 'var(--brand)', color: '#fff' }}>{ON[page]}</span>}
                </div>
                <span style={{ margin: '10px 48px 0 4px', fontSize: 14, fontWeight: 700, lineHeight: 1.2, minHeight: 34 }}>{e.name}</span>
                <span style={{ margin: '3px 48px 2px 4px', fontSize: 12, lineHeight: 1.3, color: 'var(--color-neutral-700)', minHeight: 32, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{e.twin && page !== 'home' ? ALSO_HOME : e.desc}</span>
                <button onClick={() => toggle(id)} aria-pressed={on} aria-label={on ? `Remove ${e.name}` : `Add ${e.name}`} className="pr97"
                  style={{ position: 'absolute', right: 10, bottom: 10, width: 42, height: 42, borderRadius: 999, border: 0, padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? 'var(--brand)' : 'var(--brand-tint)', color: on ? '#fff' : 'var(--brand)', transition: 'background .2s, color .2s' }}>
                  {on ? <I.Check size={18} /> : <I.Plus size={18} />}
                </button>
              </article>
            );
          })}
        </div>
      </section>)}
    </SubPage>
  );
}

/** Six ready-made layouts and the original one: a tap arranges the five main screens at once. */
function Profiles() {
  const { data: d } = useApp();
  const now = profileInUse(d);
  const use = async (p: Profile | null) => {
    // Blocks someone placed by hand would be lost: ask first.
    if (now === null && !(await ask('Change your layout? The blocks you arranged on the five main screens are replaced. Your money and your data stay the same.', 'Change', { calm: true }))) return;
    setData(x => ({ settings: { ...x.settings, layouts: p ? layoutsOf(p) : undefined } }));
    flash('Layout changed');
  };
  const card = (id: string, name: string, desc: string, p: Profile | null) => {
    const on = now === id;
    return (
      <button key={id} onClick={() => use(p)} disabled={on} aria-pressed={on} className="pr97 profile-card" style={{ background: p ? vivid(p.hue) : 'var(--surface)', color: p ? ink(p.hue) : 'var(--color-text)' }}>
        <b>{name}</b><span>{desc}</span>
        <em>{on ? 'In use' : 'Use this one'}</em>
      </button>
    );
  };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ margin: '6px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Ready-made layouts</h2>
      <span style={{ margin: '-6px 4px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>Pick one and your five main screens are arranged. You can change it whenever you want.</span>
      <div className="profile-grid">
        {PROFILES.map(p => card(p.id, p.name, p.desc, p))}
        {card('original', 'Original', 'The way POCKETS comes', null)}
      </div>
    </section>
  );
}

function Hero({ title, sub, onClick, tint, icon }: { title: string; sub: string; onClick: () => void; tint?: boolean; icon?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="pr97" style={{ position: 'relative', height: 128, borderRadius: 24, border: 0, padding: 16, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: tint ? 'var(--brand-tint)' : 'var(--surface)', color: 'var(--color-text)' }}>
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15, paddingRight: 8 }}>{title}</span>
      <span style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.3, color: 'var(--color-neutral-700)', paddingRight: 50 }}>{sub}</span>
      <span aria-hidden="true" style={{ position: 'absolute', right: 12, bottom: 12, width: 40, height: 40, borderRadius: 999, background: tint ? 'var(--surface)' : 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon ?? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M9 7h8v8" /></svg>}
      </span>
    </button>
  );
}

/** Big blocks first, then the small ones two by two; an odd small one left over gets a full row, so every row is even. */
function even(items: Entry[]): Entry[] {
  const wide = items.filter(e => e.wide), small = items.filter(e => !e.wide);
  return [...wide, ...small.map((e, i) => (small.length % 2 && i === small.length - 1 ? { ...e, wide: true } : e))];
}

// The real block, with your own numbers, drawn at phone width and shrunk to fit the card; taps are off.
function Live({ src, id, h, wide }: { src: Screen; id: string; h: number; wide?: boolean }) {
  const W = wide ? 390 : 330;
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 0.4, x: 0, y: 0 }), [empty, setEmpty] = useState(false);
  useLayoutEffect(() => {
    const b = box.current, i = inner.current; if (!b || !i) return;
    // Fill the card's width; a short block shrinks a little more to fit whole, and sits in the middle.
    const m = () => {
      const bw = b.clientWidth, bh = b.clientHeight, ih = i.offsetHeight, kw = bw / W;
      const k = Math.max(Math.min(kw, bh / Math.max(ih, 1)), kw * 0.75);
      setFit({ k, x: (bw - W * k) / 2, y: Math.max(0, (bh - ih * k) / 2) });
      setEmpty(ih < 30);
    };
    m();
    const ro = new ResizeObserver(m); ro.observe(b); ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} style={{ position: 'relative', height: h, borderRadius: 18, overflow: 'hidden', background: 'var(--page)' }}>
      <div ref={inner} inert style={{ width: W, padding: 14, boxSizing: 'border-box', transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})`, transformOrigin: 'top left', pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Foreign src={src} id={id} />
      </div>
      {empty && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14, textAlign: 'center', fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--color-neutral-600)' }}>Nothing to show right now</span>}
      <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, background: 'linear-gradient(transparent, var(--page))' }} />
    </div>
  );
}
