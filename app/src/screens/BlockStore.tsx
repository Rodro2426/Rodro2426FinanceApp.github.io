// The block store ("Layout" at the bottom of any main screen). Three parts, like a shop: Discover (a few picks with the
// reason they're for you, then shelves named by the question their blocks answer), Layouts (all five screens arranged at
// once) and My screens (what you have now). Every picture is the real block with the person's own numbers.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Data } from '../lib/types';
import { flash, setData, setUI, useApp } from '../lib/store';
import { tr } from '../lib/i18n';
import { ask } from '../ui/Ask';
import { BandSeg } from '../ui/BandTop';
import { OnBand } from '../ui/PageBand';
import { arrange, saveLayout } from '../ui/Blocks';
import { CATALOG, Foreign, SCREENS, STARTS_OFF, idOn, isNative, isShown, type Entry, type Screen } from '../ui/blockCatalog';
import { HOME_BOXES } from '../ui/HomeBoxes';
import { PROFILES, layoutsOf, profileInUse, type Profile } from '../ui/profiles';
import { SHELVES, entryOf, keyOf, picksFor, relatedTo, searchBlocks, shelfOf, type Shelf } from '../ui/shelves';
import { peopleOf } from '../lib/people';
import { myUid } from '../lib/social';
import { useSocial } from '../ui/Friend';
import { tripScale } from '../lib/derive';
import { useDesk } from '../ui/Desk';
import { SubLayer, SubPage } from './Reports';
import * as I from '../ui/icons';

type Tab = 'discover' | 'layouts' | 'mine';
type Layouts = Data['settings']['layouts'];
const nameOf = (page: Screen) => SCREENS.find(s => s[0] === page)![1];
const ON: Record<Screen, string> = { home: 'On Home screen', accounts: 'On Accounts', budget: 'On Budget', insights: 'On Insights', social: 'On Friends' };
const ADD: Record<Screen, string> = { home: 'Add to Home screen', accounts: 'Add to Accounts', budget: 'Add to Budget', insights: 'Add to Insights', social: 'Add to Friends' };
const ADDED: Record<Screen, string> = { home: 'Added to Home screen', accounts: 'Added to Accounts', budget: 'Added to Budget', insights: 'Added to Insights', social: 'Added to Friends' };
const SEE: Record<Screen, string> = { home: 'See it on Home screen', accounts: 'See it on Accounts', budget: 'See it on Budget', insights: 'See it on Insights', social: 'See it on Friends' };

const glow = (hue: number) => ({ '--h': hue }) as CSSProperties;

/** What a screen shows with these layouts, in order: each block's entry and its id there. */
function shownOn(page: Screen, layouts: Layouts) {
  const all = new Map(CATALOG.map(e => [idOn(e, page), e]));
  const ids = [...all.keys()], own = ids.filter(isNative);
  const extras = [...ids.filter(id => !isNative(id)), ...(STARTS_OFF[page] ?? []), ...(page === 'home' ? HOME_BOXES.map(b => b.id) : [])];
  return arrange([...own, ...ids.filter(id => !isNative(id))], layouts?.[page], extras).shown.map(id => ({ id, e: all.get(id)! }));
}

function put(d: Data, page: Screen, e: Entry, on: boolean) {
  const id = idOn(e, page), l = d.settings.layouts?.[page] ?? { order: [], hidden: [] };
  saveLayout(page, { order: l.order.includes(id) ? l.order : [...l.order, id], hidden: on ? l.hidden.filter(x => x !== id) : [...l.hidden.filter(x => x !== id), id] });
}

/** Closes the store on that screen, scrolled to the block, which lights up for a moment. */
function seeIt(page: Screen, id: string) {
  setUI({ page: null, tab: page });
  let tries = 0;
  const look = () => {
    const el = document.querySelector<HTMLElement>(`[data-block="${CSS.escape(id)}"]`);
    if (!el) { if (tries++ < 20) setTimeout(look, 80); return; }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    el.classList.add('block-spot'); setTimeout(() => el.classList.remove('block-spot'), 2200);
  };
  setTimeout(look, 120);
}

export default function BlockStore({ page, open: first }: { page: Screen; /** A block to open on arrival (`src:id`). */ open?: string }) {
  const { data: d } = useApp();
  const [tab, setTab] = useState<Tab>('discover');
  const [open, setOpen] = useState<string | null>(first ?? null);
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const back = () => setUI({ page: null, tab: page });
  const go = { page, open: (e: Entry) => setOpen(keyOf(e)), d };
  const e = open ? entryOf(open) : undefined;
  return (
    <SubPage title="Block store" back={back} backLabel="Back">
      <OnBand><div className="bs-tabs"><BandSeg label="Block store" options={[['discover', 'Discover'], ['layouts', 'Layouts'], ['mine', 'My screens']]} value={tab} onChange={setTab} /></div></OnBand>
      {tab === 'discover' && <Discover go={go} onShelf={setShelf} />}
      {tab === 'layouts' && <Layouts onOpen={setProfile} />}
      {tab === 'mine' && <Mine start={page} />}
      {shelf && <SubLayer title={shelf.name} back={() => setShelf(null)} backLabel="Back">
        <div className="bs-grid">{shelf.blocks.map(k => <Card key={k} e={entryOf(k)!} go={go} />)}</div>
      </SubLayer>}
      {profile && <SubLayer title={PROFILES.find(p => p.id === profile)?.name ?? 'Original'} back={() => setProfile(null)} backLabel="Back"><LayoutPage id={profile} /></SubLayer>}
      {e && <SubLayer title={e.name} back={() => setOpen(null)} backLabel="Back"><BlockPage key={open} e={e} go={go} /></SubLayer>}
    </SubPage>
  );
}
type Go = { page: Screen; open: (e: Entry) => void; d: Data };

/* ---------------- Discover ---------------- */
function Discover({ go, onShelf }: { go: Go; onShelf: (s: Shelf) => void }) {
  const [q, setQ] = useState('');
  const social = useSocial();
  // The picks stay still while you add them, so the card you just used doesn't vanish from under your finger.
  const picks = useMemo(() => picksFor(go.d, go.page, peopleOf(go.d, social, myUid(), tripScale()).length), [go.page]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = searchBlocks(q, tr);
  return <>
    <div className="bs-top">
      <label className="bs-search"><I.Search size={18} /><input value={q} onChange={x => setQ(x.target.value)} placeholder="Search blocks" aria-label="Search blocks" type="search" enterKeyHint="search" /></label>
      <label className="bs-for hv-n200"><span>For</span><b>{nameOf(go.page)}</b><I.Chevron size={13} style={{ transform: 'rotate(90deg)' }} />
        <select value={go.page} onChange={x => setUI({ page: `blocks:${x.target.value}` })} aria-label="Screen to add blocks to">{SCREENS.map(([s, t]) => <option key={s} value={s}>{t}</option>)}</select>
      </label>
    </div>
    {q.trim() ? (found.length ? <div className="bs-grid">{found.map(e => <Card key={keyOf(e)} e={e} go={go} />)}</div>
      : <p className="bs-none">No blocks with that name. Try “cards”, “week” or “goals”.</p>) : <>
      {picks.length > 0 && <section aria-label="For you" className="bs-rail big">
        {picks.map(p => { const e = entryOf(p.key)!, hue = shelfOf(e).hue; return (
          <article key={p.key} className="bs-hero bs-hue" style={glow(hue)}>
            <button className="bs-hit" onClick={() => go.open(e)} aria-label={tr(e.name)} />
            <small>{p.why}</small><h2>{p.line}</h2>
            <Live e={e} page={go.page} tail={86} className="art" />
            <footer><b>{e.name}</b><AddPill e={e} go={go} /></footer>
          </article>
        ); })}
      </section>}
      {SHELVES.map(s => <section key={s.id} className="bs-shelf">
        <header><h2>{s.name}</h2><button onClick={() => onShelf(s)} aria-label={`${tr('See all')}: ${tr(s.name)}`}>See all</button></header>
        <div className="bs-rail">{s.blocks.map(k => <Card key={k} e={entryOf(k)!} go={go} />)}</div>
      </section>)}
    </>}
  </>;
}

function Card({ e, go }: { e: Entry; go: Go }) {
  return (
    <article className="bs-card">
      <button className="bs-hit" onClick={() => go.open(e)} aria-label={tr(e.name)} />
      <div className="stage bs-hue" style={glow(shelfOf(e).hue)}><Live e={e} page={go.page} className="art" /></div>
      <div className="txt"><b>{e.name}</b><span>{e.desc}</span></div>
      <AddPill e={e} go={go} />
    </article>
  );
}

/** Adds in one tap. Once added it opens the block's page instead, so nothing is taken away by accident. */
function AddPill({ e, go }: { e: Entry; go: Go }) {
  const on = isShown(go.d, go.page, idOn(e, go.page));
  return on
    ? <button className="bs-pill on" onClick={() => go.open(e)} aria-label={`${tr(e.name)}: ${tr(ON[go.page])}`}><I.Check size={14} />Added</button>
    : <button className="bs-pill pr97" onClick={() => { put(go.d, go.page, e, true); flash(ADDED[go.page]); }} aria-label={`${tr('Add')}: ${tr(e.name)}`}>Add</button>;
}

/* ---------------- One block ---------------- */
function BlockPage({ e, go }: { e: Entry; go: Go }) {
  const { d, page } = go, id = idOn(e, page), on = isShown(d, page, id), hue = shelfOf(e).hue;
  return <>
    <div className="bs-stage bs-hue" style={glow(hue)}><Live e={e} page={page} whole /></div>
    <p className="bs-lead">{e.desc}</p>
    <div className="bs-acts">
      {on ? <button className="bs-go pr97" onClick={() => seeIt(page, id)}>{SEE[page]}</button>
        : <button className="bs-go pr97" onClick={() => { put(d, page, e, true); flash(ADDED[page]); }}>{ADD[page]}</button>}
      {on && <button className="bs-off pr97" onClick={() => put(d, page, e, false)}>Remove</button>}
    </div>
    <section className="bs-shelf">
      <header><h2>Where you have it</h2></header>
      <div className="bs-where">{SCREENS.map(([s, t]) => { const y = isShown(d, s, idOn(e, s)); return <button key={s} aria-pressed={y} className="pr97" onClick={() => put(d, s, e, !y)}>{y ? <I.Check size={15} /> : <I.Plus size={15} />}<span>{t}</span></button>; })}</div>
    </section>
    <section className="bs-shelf">
      <header><h2>Goes well with</h2></header>
      <div className="bs-rail">{relatedTo(e).slice(0, 6).map(x => <Card key={keyOf(x)} e={x} go={go} />)}</div>
    </section>
  </>;
}

/* ---------------- Ready-made layouts ---------------- */
function Layouts({ onOpen }: { onOpen: (id: string) => void }) {
  const { data: d } = useApp();
  const now = profileInUse(d);
  const card = (p: Profile | null) => {
    const id = p?.id ?? 'original', on = now === id;
    return (
      <div key={id} className={p ? 'bs-layout bs-hue' : 'bs-layout'} style={p ? glow(p.hue) : undefined}>
        <button className="bs-hit" onClick={() => onOpen(id)} aria-label={`${tr(p?.name ?? 'Original')}: ${tr(on ? 'In use' : 'See it')}`} />
        <span className="txt"><b>{p?.name ?? 'Original'}</b><span>{p?.desc ?? 'The way POCKETS comes'}</span><em className={on ? 'on' : ''}>{on && <I.Check size={13} />}{on ? 'In use' : 'See it'}</em></span>
        <Phone page="home" layouts={p ? layoutsOf(p) : undefined} />
      </div>
    );
  };
  return <>
    <p className="bs-lead">Your five screens, arranged in one tap.</p>
    <div className="bs-layouts">{PROFILES.map(card)}{card(null)}</div>
  </>;
}

function LayoutPage({ id }: { id: string }) {
  const { data: d } = useApp();
  const p = PROFILES.find(x => x.id === id) ?? null, now = profileInUse(d), on = now === id;
  const layouts = p ? layoutsOf(p) : undefined;
  const [before, setBefore] = useState<{ was: Layouts } | null>(null);
  const use = async () => {
    // Blocks someone placed by hand would be lost: ask first.
    if (now === null && !(await ask('Change your layout? The blocks you arranged on the five main screens are replaced. Your money and your data stay the same.', 'Change', { calm: true }))) return;
    setBefore({ was: d.settings.layouts });
    setData(x => ({ settings: { ...x.settings, layouts } }));
    flash('Layout changed');
  };
  return <>
    <p className="bs-lead">{p?.desc ?? 'The way POCKETS comes'}</p>
    <div className="bs-rail phones">{SCREENS.map(([s, t]) => <figure key={s}><Phone page={s} layouts={layouts} /><figcaption>{t}</figcaption></figure>)}</div>
    <div className="bs-acts">
      {on ? <button className="bs-go pr97" onClick={() => setUI({ page: null, tab: 'home' })}>See it on Home screen</button> : <button className="bs-go pr97" onClick={use}>Use this one</button>}
      {on && before && <button className="bs-off pr97" onClick={() => { setData(x => ({ settings: { ...x.settings, layouts: before.was } })); setBefore(null); }}>Undo</button>}
    </div>
    <p className="bs-note">Only the order of your blocks changes. Your money stays the same.</p>
  </>;
}

/* ---------------- My screens ---------------- */
function Mine({ start }: { start: Screen }) {
  const { data: d } = useApp();
  const desk = useDesk();
  const [page, setPage] = useState<Screen>(start);
  const l = d.settings.layouts, rows = shownOn(page, l);
  return <>
    <div className="bs-chips" role="tablist" aria-label="My screens">{SCREENS.map(([s, t]) => <button key={s} role="tab" aria-selected={s === page} onClick={() => setPage(s)}>{t}</button>)}</div>
    <div className="bs-mine">
      <Phone key={page} page={page} layouts={l} />
      <div className="rows">
        {rows.map(({ id, e }) => <div key={id} className="row"><b>{e.name}</b><button onClick={() => put(d, page, e, false)} aria-label={`${tr('Remove')}: ${tr(e.name)}`} className="pr97"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg></button></div>)}
        {!rows.length && <p className="bs-none">This screen has no blocks yet. Add some from Discover.</p>}
      </div>
    </div>
    <div className="bs-acts">
      {/* Home on a computer has its own fixed order, so there's nothing to drag there. */}
      {!(desk && page === 'home') && rows.length > 1 && <button className="bs-go pr97" onClick={() => setUI({ page: null, tab: page, editLayout: page })}>Change the order</button>}
      {l?.[page] && <button className="bs-off pr97" onClick={() => { saveLayout(page, undefined); flash('Back to the original'); }}>Back to the original</button>}
    </div>
  </>;
}

/* ---------------- Pictures ---------------- */
/** Draws its children only once they're about to be seen: a shelf holds real blocks, and forty at once would be slow. */
function useNear<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useLayoutEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver(x => { if (x.some(y => y.isIntersecting)) setNear(true); }, { rootMargin: '250px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near] as const;
}

/** The real block, drawn at phone width and shrunk to fit; taps are off. `whole`: the frame takes the block's height. */
function Live({ e, page, whole, tail, className = '' }: { e: Entry; page: Screen; whole?: boolean; /** How much of the bottom something else covers. */ tail?: number; className?: string }) {
  const [box, near] = useNear<HTMLDivElement>(), inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 0, h: 0, y: 0 });
  useLayoutEffect(() => {
    const b = box.current, i = inner.current; if (!b || !i) return;
    // A block shorter than its frame sits in the middle of it; a tall one starts at the top and runs off the bottom.
    const m = () => { const k = b.clientWidth / 382, h = i.offsetHeight; setFit({ k, h, y: whole ? 0 : Math.max(0, (b.clientHeight - (tail ?? 16) - h * k) / 2) }); };
    m();
    const ro = new ResizeObserver(m); ro.observe(b); ro.observe(i);
    return () => ro.disconnect();
  }, [near]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = idOn(e, page), [, src, own] = isNative(id) ? ['', page, id] : id.split(':');
  const k = whole ? Math.min(1, fit.k) : fit.k, empty = near && fit.h > 0 && fit.h < 58;
  return (
    <div ref={box} aria-hidden="true" className={`bs-live ${className}`} style={whole ? { height: empty ? 120 : Math.min(fit.h * k, 460) } : undefined}>
      {near && <div ref={inner} inert style={{ transform: `translate(-50%, ${fit.y}px) scale(${k})` }}><Foreign src={src as Screen} id={own} /></div>}
      {empty && <span>It fills up as you use POCKETS</span>}
    </div>
  );
}

/** One of the five screens in miniature, with these layouts. */
function Phone({ page, layouts }: { page: Screen; layouts: Layouts }) {
  const [box, near] = useNear<HTMLDivElement>();
  const [k, setK] = useState(0);
  useLayoutEffect(() => { const b = box.current; if (!b) return; const ro = new ResizeObserver(() => setK(b.clientWidth / 390)); ro.observe(b); return () => ro.disconnect(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const parts: ReactNode[] = near ? shownOn(page, layouts).slice(0, 6).map(({ id, e }) => { const [, src, own] = isNative(id) ? ['', page, id] : id.split(':'); return <Foreign key={keyOf(e)} src={src as Screen} id={own} />; }) : [];
  return (
    <div ref={box} className="bs-phone" aria-hidden="true">
      <div inert className="in" style={{ transform: `scale(${k})` }}><header><span>{nameOf(page)}</span></header><main>{parts}</main></div>
    </div>
  );
}
