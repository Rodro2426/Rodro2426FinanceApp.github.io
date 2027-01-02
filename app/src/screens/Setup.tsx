// First-time setup after creating an account (or starting from scratch). One blue runs through the whole start-up: the
// welcome is all blue, here it gathers into a band that holds each question and its number, and at the end that band is
// Home's own. Under it, the app's glass boxes, light or dark like the phone. Few questions; the rest waits, optional, in
// the last screen. Every step saves as you go. The buttons are Apple's glass in the iPhone app (ui/StartGlass.tsx).
import { refreshUsdRate } from '../lib/invest';
import { COUNTRIES, CURRENCIES, TOP_COUNTRIES, countryFor, type Country } from '../lib/currency';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { closeSheet, flash, getData, openSheet, replaceData, setData, setUI, useApp } from '../lib/store';
import { emptyData } from '../lib/seed';
import { pickPhoto } from '../lib/photo';
import { findLogo, siteHost } from '../lib/logo';
import { allStats, ctxOf, curSymbol, fmt, num, rateUnit, roundAmt, periodsInMonth, sliderStep, weekShare } from '../lib/derive';
import { daysInMonth, monthName } from '../lib/dates';
import { lumpy } from '../lib/setAside';
import { billAmount, whenText, yearAmt } from '../lib/schedule';
import { payDayOf } from '../lib/cards';
import type { Bill, Data } from '../lib/types';
import { BILLS, TAG_IDEAS, bankLogo, banksFor, makeAccount, makeCard, makeIncome, suggestPockets, weeklyOf, type BillGroup, type PocketPick } from '../lib/setup';
import { makeBox } from '../lib/boxes';
import { addCat, unusedIdeas } from '../lib/categories';
import { catHue, catMark } from '../ui/CategoryPicker';
import { cleanTag, tagUses } from '../lib/tags';
import { enablePush, pushOn, pushSupport } from '../lib/push';
import { pushLegacy } from '../lib/social';
import { phoneFacts } from '../lib/native';
import { biometricAvailable, disableLock, enableLock, lockOn } from '../lib/lock';
import { useSync } from '../sheets/CloudSheet';
import { haptic } from '../ui/haptic';
import type { Pocket, ScheduleKind } from '../lib/types';
import { Fill } from '../ui/bits';
import { CATS, HUES, hexOfColor, ink, isCustomColor, tint, vivid } from '../lib/constants';
import { HuePicker } from '../ui/HuePicker';
import { MoneyInput } from '../ui/MoneyInput';
import { glyph } from '../ui/PocketIcons';
import { tr } from '../lib/i18n';
import { limitIdeas } from '../lib/simple';
import { padText } from '../ui/AmountPad';
import * as I from '../ui/icons';
import { Slide } from './MonthChange';
import { holdTopBand } from '../lib/bg';
import { AmountField } from '../ui/AmountPad';
import { BandSeg } from '../ui/BandTop';
import { InvestTiles, addInvestment, investBlocks } from '../ui/InvestTiles';
import { GlassBtn, useAppleGlass } from '../ui/StartGlass';

type Step = 'name' | 'mode' | 'currency' | 'account' | 'income' | 'card' | 'bills' | 'pockets' | 'limit' | 'done' | Extra;
/** Optional, opened from the last screen. */
type Extra = 'split' | 'cats' | 'touches' | 'invest';
const FULL_STEPS: Step[] = ['name', 'mode', 'currency', 'account', 'income', 'card', 'bills', 'pockets', 'done'];
/** Simple mode only needs the currency and, if you want, a limit. */
const SIMPLE_STEPS: Step[] = ['name', 'mode', 'currency', 'limit', 'done'];
const EXTRAS: Extra[] = ['split', 'cats', 'touches', 'invest'];
const stepsNow = () => (getData().settings.simple ? SIMPLE_STEPS : FULL_STEPS);
const nameOf = (n: string) => (n && n !== 'there' ? n : '');

const INK = 'var(--color-text)', SOFT = 'var(--color-neutral-700)', MINT = 'var(--action)', DEEP = 'var(--action-ink)';
const BOX = 'var(--surface)', PICKED = 'var(--brand-tint)', RING = 'inset 0 0 0 2px var(--brand)';
const hueColor = (h: number) => `oklch(0.78 0.11 ${h})`;
/** The blue is this tall; it slides up until only the band shows, so nothing is laid out again while it moves. */
const BLUE = 2200;
/** Where a step puts its buttons: outside of the part that slides and scrolls. */
const Buttons = createContext<HTMLElement | null>(null);
/** The step on screen, for its help. */
const Now = createContext<Step>('name');

export default function Setup() {
  const { data: d } = useApp();
  const STEPS = d.settings.simple ? SIMPLE_STEPS : FULL_STEPS;
  const [step, setStep] = useState<Step>(() => { const s = getData().settings.setupStep as Step | undefined; return s && (STEPS.includes(s) || EXTRAS.includes(s as Extra)) ? s : nameOf(getData().settings.name) ? 'mode' : 'name'; });
  const [back0, setBack0] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const [band, setBand] = useState(innerHeight + 60);
  useAppleGlass(root);
  useEffect(() => holdTopBand(), []);
  useEffect(() => { setData(x => (x.settings.setupStep === step ? {} : { settings: { ...x.settings, setupStep: step } })); }, [step]);
  // The blue comes down to where this step's question ends, and follows it if it grows.
  useLayoutEffect(() => {
    const head = scroller.current?.querySelector<HTMLElement>('.su-head'); if (!head) return;
    // A frame later the first time, so it's seen leaving from the full screen.
    const measure = () => requestAnimationFrame(() => setBand(head.offsetTop + head.offsetHeight));
    const ro = new ResizeObserver(measure); ro.observe(head);
    return () => ro.disconnect();
    // The bills step draws another header when it changes to the whole year.
  }, [step, d.settings.planYear]);

  const go = (to: Step, isBack = false) => { setBack0(isBack); setStep(to); scroller.current?.scrollTo(0, 0); };
  const extra = EXTRAS.includes(step as Extra);
  // Read fresh: choosing simple or detailed changes the steps that follow.
  const next = () => { const all = stepsNow(); go(extra ? 'done' : all[Math.min(all.length - 1, all.indexOf(step) + 1)]); };
  // Going back keeps what was saved: each step shows its answers again (useKept) and saving it again updates them.
  // A setup with nothing made yet starts with nothing remembered.
  useState(() => { const g = getData(); if (!g.accounts.length && !g.pockets.length && !g.bills.length) forgetSetup(); });
  const prev = extra ? 'done' : STEPS[STEPS.indexOf(step) - 1];
  // Pockets set up by the month: Home's cards open on the month instead of the week.
  const finish = (guide = false) => {
    if (leaving) return;
    setLeaving(true); haptic('success');
    // Home is already under it, with its band in the same place: this one fades and Home's stays.
    setTimeout(() => { forgetSetup(); setData(x => ({ settings: { ...x.settings, setupStep: undefined, ...(x.pockets.length && x.pockets.every(p => p.period === 'month') ? { homeFaces: { safe: 2, pockets: 2 } } : {}) } })); setUI({ setup: false, tab: 'home', guide }); }, 320);
  };

  const name = nameOf(d.settings.name);
  const at = STEPS.indexOf(step), of = STEPS.length - 1;
  const skips = step === 'currency' || step === 'account' || step === 'income' || step === 'card' || (step === 'pockets' && !d.pockets.length);
  return (
    <div ref={root} inert={leaving} className={leaving ? 'setup su su-out' : 'setup su'} role="dialog" aria-modal="true" aria-label="Set up POCKETS">
      <div ref={scroller} className="noscroll su-scroll">
        <div className="su-blue" aria-hidden="true" style={{ height: BLUE, top: -BLUE, transform: `translateY(${band}px)` }}></div>
        <div key={step} className={back0 ? 'su-step back' : 'su-step'}>
          <Now.Provider value={step}><Buttons.Provider value={dock}>
            {step === 'name' && <NameStep onDone={next} />}
            {step === 'mode' && <ModeStep name={name} onDone={next} />}
            {step === 'limit' && <LimitStep onDone={next} />}
            {step === 'currency' && <CurrencyStep onDone={next} />}
            {step === 'account' && <AccountStep onDone={next} />}
            {step === 'income' && <IncomeStep onDone={next} />}
            {step === 'pockets' && <PocketsStep onDone={next} />}
            {step === 'card' && <CardStep onDone={next} />}
            {step === 'bills' && <BillsStep onDone={next} toAccounts={() => go('account', true)} />}
            {step === 'cats' && <CatsStep onDone={next} />}
            {step === 'split' && <SplitStep onDone={next} />}
            {step === 'touches' && <TouchesStep onDone={next} />}
            {step === 'invest' && <InvestStep onDone={next} />}
            {step === 'done' && <Done name={name} onFinish={() => finish()} onTour={() => finish(true)} open={go} />}
          </Buttons.Provider></Now.Provider>
        </div>
      </div>
      <div className="su-bar">
        {prev ? <GlassBtn kind="back" onClick={() => go(prev, true)} /> : <span />}
        {step !== 'done' && !extra ? <div className="su-prog" role="img" aria-label={`Step ${at + 1} of ${of}`}><i style={{ transform: `scaleX(${(at + 1) / of})` }} /></div> : <span className="wordmark">Pockets</span>}
        {skips ? <GlassBtn kind="small" onClick={next}>Skip</GlassBtn> : <span />}
      </div>
      <div ref={setDock} className="su-dock" />
    </div>
  );
}

/* ---------------- Pieces ---------------- */
// What each step had on screen, so going Back shows it again, and which accounts, cards and pay each step saved, so
// saving it again updates them instead of adding them twice. Kept on the phone (not only in memory): the app can
// reload in the middle of the setup (an update, iOS closing it) and must still know what it already made.
const KEPT_KEY = 'pockets-setup-kept';
const kept = new Map<string, unknown>((() => { try { return Object.entries(JSON.parse(localStorage.getItem(KEPT_KEY) || '{}')); } catch { return []; } })());
const store = () => { try { localStorage.setItem(KEPT_KEY, JSON.stringify(Object.fromEntries(kept))); } catch { /* full: memory still has it */ } };
const keep = (k: string, v: unknown) => { kept.set(k, v); store(); };
/** A new setup starts with nothing remembered. */
export const forgetSetup = () => { kept.clear(); try { localStorage.removeItem(KEPT_KEY); } catch { /* nothing to remove */ } };
function useKept<T>(key: string, init: T | (() => T)) {
  const [v, setV] = useState<T>(() => (kept.has(key) ? kept.get(key) as T : init instanceof Function ? init() : init));
  useEffect(() => { keep(key, v); }, [key, v]);
  return [v, setV] as const;
}
const iconBtn: CSSProperties = { width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: INK, fontSize: 22, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };
const field: CSSProperties = { width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 16, background: BOX, color: INK, fontSize: 17, fontWeight: 600, padding: '14px 16px', outline: 'none' };
/** The question, on the blue; under it its number or box, as Home shows its own. */
const Head = ({ q, sub, children, tall }: { q: string; sub?: ReactNode; children?: ReactNode; tall?: boolean }) => {
  const step = useContext(Now);
  return <header className="su-head on-band" data-tall={tall || undefined}><h1>{q}</h1>{children}{sub && <p>{sub}</p>}
    <button className="su-help pr97" onClick={() => openSheet({ name: 'setupHelp', step })}><span aria-hidden="true">?</span>How does this work?</button></header>;
};
/** The big number of the band, smaller when it's long. */
const Num = ({ t, faint }: { t: string; faint?: boolean }) => <span className="su-num" style={{ ['--n' as string]: Math.max(8, t.length), opacity: faint ? 0.55 : 1 }}>{t}</span>;
/** The same number, to type it. */
const NumBox = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <AmountField value={value} onChange={onChange} title={label} ariaLabel={label} symbol={curSymbol()} style={{ display: 'block', width: '100%' }}>
    <span className="su-type"><Num t={num(value) ? fmt(num(value)) : `${curSymbol()}0`} faint={!num(value)} /></span>
  </AmountField>
);
const Sub = ({ children }: { children: ReactNode }) => <span style={{ margin: '12px 4px 0', fontSize: 14.5, fontWeight: 500, lineHeight: 1.45, color: SOFT }}>{children}</span>;
const Label = ({ children }: { children: ReactNode }) => <div style={{ margin: '22px 4px 9px', fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em', color: INK }}>{children}</div>;
/** The step's buttons, always at the bottom of the screen. */
const Dock = ({ children }: { children: ReactNode }) => { const at = useContext(Buttons); return at && createPortal(children, at); };
function Chip({ on, onClick, children, icon, half }: { on?: boolean; half?: boolean; onClick: () => void; children: ReactNode; icon?: ReactNode }) {
  return <button onClick={onClick} aria-pressed={!!on} className="pr97" style={{ height: 44, padding: icon ? '0 16px 0 7px' : '0 16px', borderRadius: 24, border: 0, background: on ? MINT : BOX, color: on ? DEEP : INK, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, ...(half && { flex: 1, minWidth: 0, justifyContent: 'center', padding: 0, fontSize: 'min(15px, 3.8vw)' }), transition: 'background .2s, color .2s' }}>{icon}{children}</button>;
}
const Money = ({ value, onChange, label, big }: { value: string; onChange: (v: string) => void; label: string; big?: boolean }) =>
  <MoneyInput value={value} onChange={onChange} ariaLabel={label} style={big ? { ...field, fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', padding: '16px 18px' } : field} />;
/** A box to type your own name for something the suggestions don't have, with an Add button. */
function OwnName({ placeholder, onAdd, label }: { placeholder: string; onAdd: (name: string) => void; label: string }) {
  const [v, setV] = useState('');
  const add = () => { if (v.trim()) { onAdd(v.trim()); setV(''); } };
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
      <input value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder={placeholder} aria-label={label} enterKeyHint="done" style={{ ...field, flex: 1, minWidth: 0 }} />
      <button onClick={add} disabled={!v.trim()} className="pr97" style={{ flex: 'none', padding: '0 16px', borderRadius: 14, border: 0, background: v.trim() ? MINT : 'var(--color-neutral-200)', color: v.trim() ? DEEP : SOFT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add</button>
    </div>
  );
}
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
/** A bank's logo on a white tile, or its initials when there's no logo. */
const Logo = ({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) => (
  <span aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), overflow: 'hidden', background: src ? '#fff' : 'var(--color-neutral-200)', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.36), fontWeight: 800, color: INK }}>
    {/* The bundled logos are already drawn as app icons (their own background, the mark centred), so they fill the tile. */}
    {src ? <img src={src} alt="" width={size} height={size} style={src.startsWith('./banks/') ? { width: '100%', height: '100%', objectFit: 'cover' } : { width: '82%', height: '82%', objectFit: 'contain' }} /> : initials(name)}
  </span>
);

/** For a bank typed by hand: a photo from the phone, or the logo of its website. */
function OwnLogo({ name, photo, onPhoto }: { name: string; photo: string | null; onPhoto: (p: string | null) => void }) {
  const [site, setSite] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  const get = () => {
    if (!siteHost(site) || state === 'busy') return;
    setState('busy');
    findLogo(site).then(u => { if (u) { onPhoto(u); setSite(''); } setState(u ? 'idle' : 'none'); });
  };
  const small: CSSProperties = { flex: 'none', height: 40, padding: '0 14px', borderRadius: 14, border: 0, background: 'var(--color-neutral-200)', color: INK, fontSize: 15, fontWeight: 600, cursor: 'pointer' };
  return (
    <div style={{ margin: '8px 0 6px', padding: 10, borderRadius: 18, background: BOX }}>
      <div style={{ fontSize: 13, color: SOFT, margin: '0 2px 8px' }}>{`Logo for ${name}`}</div>
      <button onClick={() => pickPhoto().then(p => p && onPhoto(p))} className="pr97" style={{ ...small, width: '100%' }}>{photo ? 'Change photo' : 'Add photo'}</button>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input value={site} onChange={e => { setSite(e.target.value); setState('idle'); }} onKeyDown={e => { if (e.key === 'Enter') get(); }} placeholder="or its website" aria-label={`Website of ${name}`} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          style={{ ...field, flex: 1, minWidth: 0, padding: '10px 12px', fontSize: 15, height: 40 }} />
        {site.trim() && <button onClick={get} disabled={!siteHost(site) || state === 'busy'} className="pr97" style={{ ...small, background: MINT, color: DEEP }}>{state === 'busy' ? '…' : 'Logo'}</button>}
      </div>
      {state === 'none' && <div style={{ marginTop: 6, fontSize: 13, color: SOFT }}>No logo found for that website. Check the address, or add a photo instead.</div>}
    </div>
  );
}

/* ---------------- Steps ---------------- */
function NameStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const [v, setV] = useState(nameOf(d.settings.name));
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const save = () => { if (!v.trim()) return; box.current?.blur(); setData(x => ({ settings: { ...x.settings, name: v.trim() } })); onDone(); };
  return <>
    <Head tall q="What should we call you?">
      <input ref={box} className="su-name" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(); }} placeholder="Your name" aria-label="Your name" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" maxLength={40} />
    </Head>
    <Dock><GlassBtn kind="main" onClick={save} disabled={!v.trim()}>Continue</GlassBtn></Dock>
  </>;
}

/** Simple or detailed, with what each one does. Touching one chooses it and goes on; Profile changes it any day. */
const MODES = [
  { simple: true, name: 'Simple', line: 'For knowing what you spend, and nothing else.', art: ['pk:plate', 'pk:cart', 'pk:bus', 'pk:home'], hues: [40, 150, 235, 85],
    does: ['Write down an expense in seconds', 'See what you’ve spent this month', 'Set a limit, if you want one', 'See what it went on'] },
  { simple: false, name: 'Detailed', line: 'For managing all your money in one place.', art: ['pk:bank', 'pk:pocket', 'pk:receipt', 'pk:people'], hues: [205, 300, 60, 345],
    does: ['Everything in Simple, in more detail', 'Your accounts, cards and savings', 'Pockets that split your income', 'Bills, debts, goals and investments', 'Shared trips and splits with friends'] }
];
function ModeStep({ name, onDone }: { name: string; onDone: () => void }) {
  const pick = (simple: boolean) => { haptic(); setData(x => ({ settings: { ...x.settings, simple: simple || undefined } })); onDone(); };
  return <>
    <Head q={name ? `Hi, ${name}` : 'Hi there'} sub="How do you want to use it?" />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {MODES.map(m => (
        <button key={m.name} onClick={() => pick(m.simple)} className="pr97 mode-card" style={{ background: BOX }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <b>{m.name}</b>
            {m.art.map((a, i) => <span key={a} aria-hidden="true" className="ic" style={{ background: hueColor(m.hues[i]) }}>{glyph(a)}</span>)}
          </span>
          <span className="line">{m.line}</span>
          <span className="does">{m.does.map(t => <span key={t}><I.Check size={14} sw={3} /><span>{t}</span></span>)}</span>
        </button>
      ))}
    </div>
    <Sub>You can switch any day in your profile, and nothing gets lost.</Sub>
  </>;
}

function LimitStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const [v, setV] = useState(d.settings.limit ? String(d.settings.limit) : '');
  const put = (limit?: number) => { setData(x => ({ settings: { ...x.settings, limit } })); onDone(); };
  return <>
    <Head q="What’s your limit this month?"><NumBox value={v} onChange={setV} label="Limit for the month" /></Head>
    <div style={{ display: 'flex', gap: 8 }}>{limitIdeas(d.settings.currency).map(x => <Chip half key={x} on={num(v) === x} onClick={() => setV(String(x))}>{curSymbol() + padText(String(x), undefined, false)}</Chip>)}</div>
    <span style={{ textAlign: 'center', display: 'flex', flexDirection: 'column' }}><Sub>POCKETS tells you how much you have left. It repeats every month and you change it whenever you want.</Sub></span>
    <Dock><GlassBtn kind="main" onClick={() => put(num(v))} disabled={!(num(v) > 0)}>Set limit</GlassBtn><GlassBtn kind="soft" onClick={() => put(undefined)}>Go on without a limit</GlassBtn></Dock>
  </>;
}


/** The country, asked first so every amount after it looks right and the bank step suggests that country's banks. */
function CurrencyStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const now = countryFor(d.settings.country, d.settings.currency).id;
  const pick = (c: Country) => { setData(x => ({ settings: { ...x.settings, currency: c.cur, country: c.id } })); refreshUsdRate(); };
  const top = TOP_COUNTRIES.map(id => COUNTRIES.find(c => c.id === id)!);
  const latam = COUNTRIES.filter(c => !TOP_COUNTRIES.includes(c.id) && c.id !== 'GB').sort((a, b) => tr(a.name).localeCompare(tr(b.name)));
  const rest = COUNTRIES.filter(c => c.id === 'GB');
  const row = (c: Country) => {
    const on = c.id === now;
    return <button key={c.id} onClick={() => pick(c)} aria-pressed={on} className="su-row">
      <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1 }}>{c.flag}</span>
      <span style={{ flex: 1, minWidth: 0, fontWeight: on ? 700 : 500 }}>{c.name}</span>
      <span style={{ fontSize: 14, color: SOFT }}>{c.cur}</span>
      <span aria-hidden="true" style={{ width: 18, display: 'flex', color: 'var(--brand)' }}>{on && <I.Check size={18} sw={3} />}</span>
    </button>;
  };
  const list = (cs: Country[]) => <div className="su-list" style={{ background: BOX }}>{cs.map(row)}</div>;
  return <>
    <Head q="Which currency do you use?" sub="This is how your amounts will look."><Num t={fmt(CURRENCIES[countryFor(d.settings.country, d.settings.currency).cur].quick[2])} /></Head>
    {list(top)}
    <Label>Latin America</Label>{list(latam)}
    <Label>Others</Label>{list(rest)}
    <Dock><GlassBtn kind="main" onClick={onDone}>Continue</GlassBtn></Dock>
  </>;
}

function AccountStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const country = countryFor(d.settings.country, d.settings.currency);
  const banks = banksFor(country.id);
  // A row per account. Several can be at the same bank (two savings accounts): \`bank\` is the tile, \`name\` the account.
  // `boxes`: the savings boxes inside it; their ids share the count with the rows, so `made` holds both.
  type BoxRow = { id: number; name: string; bal: string; rate: string };
  type Row = { id: number; bank: string; name: string; bal: string; photo?: string | null; boxes?: BoxRow[] };
  const [rows, setRows] = useKept<Row[]>('acct:rows', []);
  // Which account each row saved, so saving again (after Back) updates them instead of adding them twice.
  const [made, setMade] = useKept<Record<number, string>>('acct:made', {});
  const nextId = useRef(Math.max(0, ...rows.flatMap(r => [r.id, ...(r.boxes ?? []).map(b => b.id)])) + 1);
  const updBox = (r: Row, id: number, patch: Partial<BoxRow>) => upd(r.id, { boxes: r.boxes!.map(b => (b.id === id ? { ...b, ...patch } : b)) });
  const row = (bank: string, name = bank): Row => ({ id: nextId.current++, bank, name, bal: '' });
  const own = (n: string) => !banks.some(b => b.name === n);
  const upd = (id: number, patch: Partial<Row>) => setRows(x => x.map(y => (y.id === id ? { ...y, ...patch } : y)));
  const has = (n: string) => rows.some(r => r.bank === n);
  const toggle = (n: string) => setRows(r => (has(n) ? r.filter(x => x.bank !== n) : [...r, row(n)]));
  const another = (bank: string) => setRows(r => { const k = r.filter(x => x.bank === bank).length + 1, at = r.map(x => x.bank).lastIndexOf(bank); return [...r.slice(0, at + 1), row(bank, `${bank} ${k}`), ...r.slice(at + 1)]; });
  const inRow = (r: Row) => num(r.bal) + (r.boxes ?? []).reduce((a, b) => a + num(b.bal), 0);
  // The box for its balance opens under the button at the bottom: bring it up.
  const added = useRef<HTMLDivElement>(null), newest = Math.max(0, ...rows.map(r => r.id)), shown = useRef(newest);
  useEffect(() => { if (newest > shown.current) added.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); shown.current = Math.max(newest, shown.current); }, [newest]);
  const logoOf = (bank: string) => (bank === 'Cash' ? null : own(bank) ? rows.find(r => r.bank === bank)?.photo ?? null : bankLogo(bank, country.id));
  const save = () => {
    const ok = rows.filter(r => r.name.trim()), filled = (r: Row) => (r.boxes ?? []).filter(b => b.name.trim() || num(b.bal) > 0), ids: Record<number, string> = {};
    const gone = new Set(Object.entries(made).filter(([k]) => !ok.some(r => String(r.id) === k || filled(r).some(b => String(b.id) === k))).map(([, v]) => v));
    // One after another, so each new account gets the next colour. Every account at a bank gets that bank's logo.
    setData(x => ({ accounts: ok.reduce((acc, r) => {
      const was = made[r.id] && acc.find(a => a.id === made[r.id]);
      const a = makeAccount({ ...x, accounts: acc }, r.name, num(r.bal), logoOf(r.bank), country.id);
      if (was) { ids[r.id] = was.id; return acc.map(y => (y.id === was.id ? { ...y, name: a.name, bal: a.bal, photo: a.photo } : y)); }
      ids[r.id] = a.id; return [...acc, a];
    }, x.accounts.filter(a => !gone.has(a.id))) }));
    setData(x => ({ accounts: ok.reduce((acc, r) => {
      const parent = acc.find(a => a.id === ids[r.id])!;
      return filled(r).reduce((l, b) => {
        const was = l.find(a => a.id === made[b.id]), box = makeBox(parent, { name: b.name.trim() || tr('Box'), rate: num(b.rate), hue: was?.hue ?? HUES[l.length % HUES.length] }, roundAmt(num(b.bal)));
        ids[b.id] = was?.id ?? box.id;
        return was ? l.map(a => (a.id === was.id ? { ...box, id: was.id } : a)) : [...l, box];
      }, acc);
    }, x.accounts) }));
    setMade(ids); keep('acct:made', ids);
    onDone();
  };
  return <>
    <Head q="Where do you keep your money?" sub="Tap your banks and type how much is in each one. Credit cards come later."><Num t={fmt(rows.reduce((a, r) => a + inRow(r), 0))} faint={!rows.length} /></Head>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
      {[...banks.map(b => b.name), ...new Set(rows.filter(r => own(r.bank)).map(r => r.bank))].map(n => {
        const on = has(n);
        return <button key={n} onClick={() => toggle(n)} aria-pressed={on} className="pr97" style={{ position: 'relative', minHeight: 96, padding: '12px 6px 10px', borderRadius: 18, border: 0, background: on ? PICKED : BOX, ...(on ? { boxShadow: RING } : {}), color: INK, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, transition: 'background .2s, box-shadow .2s' }}>
          <Logo src={logoOf(n)} name={n === 'Cash' ? '$' : n} size={40} />
          <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'break-word', textWrap: 'balance' }}>{n}</span>
          {on && <span aria-hidden="true" style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, background: MINT, color: DEEP, fontSize: 12, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>}
        </button>;
      })}
    </div>
    <OwnName placeholder="Another bank or wallet" label="Your own bank name" onAdd={n => !has(n) && setRows(r => [...r, row(n)])} />
    {rows.length > 0 && <Label>How much is in each one now?</Label>}
    {rows.some(r => r.boxes?.length) && <span style={{ margin: '-4px 4px 4px', fontSize: 13.5, color: SOFT }}>In the account, type only what’s outside its boxes.</span>}
    {rows.map((r, i) => {
      const first = rows.findIndex(x => x.bank === r.bank) === i, last = rows.map(x => x.bank).lastIndexOf(r.bank) === i;
      return <div key={r.id} ref={r.id === newest ? added : undefined} style={{ marginTop: 8, scrollMarginBottom: 150 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Logo src={logoOf(r.bank)} name={r.bank === 'Cash' ? '$' : r.bank} size={36} />
          {/* The bank's first account shows its name; another one at the same bank gets a box to name it. */}
          {first ? <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
            : <input value={r.name} onChange={e => upd(r.id, { name: e.target.value })} aria-label="Account name" style={{ ...field, flex: 1, minWidth: 0, padding: '10px 12px', fontSize: 15 }} />}
          {first ? <div style={{ width: '52%' }}><Money value={r.bal} onChange={v => upd(r.id, { bal: v })} label={`Balance of ${r.name}`} /></div>
            : <button onClick={() => setRows(x => x.filter(y => y.id !== r.id))} aria-label={`Remove ${r.name}`} style={{ ...iconBtn, width: 32, height: 32, fontSize: 18, flex: 'none' }}>×</button>}
        </div>
        {/* Another account at the same bank: its name on one line, its balance under it. */}
        {!first && <div style={{ margin: '8px 0 0 46px' }}><Money value={r.bal} onChange={v => upd(r.id, { bal: v })} label={`Balance of ${r.name}`} /></div>}
        {first && own(r.bank) && <OwnLogo name={r.bank} photo={r.photo ?? null} onPhoto={p => setRows(x => x.map(y => (y.bank === r.bank ? { ...y, photo: p } : y)))} />}
        {(r.boxes ?? []).map(b => <div key={b.id} className="su-box">
          <div><input value={b.name} onChange={e => updBox(r, b.id, { name: e.target.value })} placeholder="e.g. Trip, Emergencies" aria-label="Box name" autoFocus={!b.name} enterKeyHint="next" style={{ ...field, flex: 1, minWidth: 0, padding: '10px 12px', fontSize: 15, background: 'var(--color-neutral-200)' }} />
            <button onClick={() => upd(r.id, { boxes: r.boxes!.filter(y => y.id !== b.id) })} aria-label={b.name.trim() ? `Remove ${b.name}` : 'Remove box'} style={{ ...iconBtn, width: 32, height: 32, fontSize: 18, flex: 'none' }}>×</button></div>
          <div><label><span>How much it has</span><MoneyInput value={b.bal} onChange={v => updBox(r, b.id, { bal: v })} ariaLabel="How much it has" style={{ ...field, padding: '10px 12px', fontSize: 15, background: 'var(--color-neutral-200)' }} /></label>
            <label className="rt"><span>{`Earns (${rateUnit()})`}</span><input inputMode="decimal" value={b.rate} onChange={e => updBox(r, b.id, { rate: e.target.value.replace(/[^\d.,]/g, '') })} placeholder="0" aria-label="Annual return" style={{ ...field, padding: '10px 12px', fontSize: 15, background: 'var(--color-neutral-200)' }} /></label></div>
        </div>)}
        {(r.boxes?.length ?? 0) > 0 && <div className="su-sum"><span>Account + boxes</span><b>{fmt(inRow(r))}</b></div>}
        {r.bank !== 'Cash' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0 0 46px' }}>
          <button onClick={() => upd(r.id, { boxes: [...(r.boxes ?? []), { id: nextId.current++, name: '', bal: '', rate: '' }] })} style={{ height: 34, padding: '0 12px', border: 0, borderRadius: 999, background: BOX, color: INK, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ Box</button>
          {last && <button onClick={() => another(r.bank)} style={{ height: 34, padding: '0 12px', border: 0, borderRadius: 999, background: BOX, color: INK, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{`+ Another account at ${r.bank}`}</button>}
        </div>}
      </div>;
    })}
    <Dock><GlassBtn kind="main" onClick={save} disabled={!rows.length}>Continue</GlassBtn></Dock>
  </>;
}

function CardStep({ onDone }: { onDone: () => void }) {
  const [yes, setYes] = useKept<boolean | null>('card:yes', null);
  // Every card of this step is a draft until Continue: coming back shows them, and saving again updates the same
  // cards (which card each draft saved is in `made`), removes the ones taken out, and adds the new ones.
  type Draft = { id: number; name: string; limit: string; owed: string; cut: string; pay: string; hue: number; photo: string | null };
  const [list, setList] = useKept<Draft[]>('card:list', []);
  const [made] = useKept<Record<number, string>>('card:made', {});
  const nextId = useRef(Math.max(0, ...list.map(c => c.id)) + 1);
  const blank = (n = list.length): Draft => ({ id: nextId.current++, name: '', limit: '', owed: '', cut: '', pay: '', hue: HUES[(getData().accounts.filter(a => a.type === 'card' && !Object.values(made).includes(a.id)).length + n) % HUES.length], photo: null });
  const [f, setF] = useKept<Draft>('card:form', () => blank());
  const [custom, setCustom] = useKept('card:custom', false);
  const set = (k: 'name' | 'limit' | 'owed' | 'cut' | 'pay') => (v: string) => setF(x => ({ ...x, [k]: v }));
  // The card being typed joins the list (or replaces itself, when it was one of them being changed).
  const withForm = (l: Draft[]) => (f.name.trim() ? (l.some(c => c.id === f.id) ? l.map(c => (c.id === f.id ? f : c)) : [...l, f]) : l);
  const add = () => { const l = withForm(list); setList(l); setF(blank(l.length)); setCustom(false); };
  const edit = (c: Draft) => { const l = withForm(list); setList(l); setF(c); };
  const drop = (c: Draft) => { setList(l => l.filter(x => x.id !== c.id)); if (f.id === c.id) setF(blank()); };
  const save = () => {
    const l = yes ? withForm(list) : [];
    const ids: Record<number, string> = {}, mine = new Set(Object.values(made));
    // A card taken out takes its scheduled payment with it.
    const gone = new Set([...mine].filter(id => !l.some(c => made[c.id] === id)));
    setData(x => ({ bills: x.bills.filter(b => !b.toCard || !gone.has(b.toCard)), accounts: l.reduce((acc, c) => {
      const was = made[c.id] && acc.find(a => a.id === made[c.id]);
      const a = { ...makeCard({ ...x, accounts: acc }, c.name, num(c.owed), num(c.limit), num(c.cut), num(c.pay)), hue: c.hue, photo: c.photo };
      if (was) { ids[c.id] = was.id; return acc.map(y => (y.id === was.id ? { ...y, ...a, id: was.id } : y)); }
      ids[c.id] = a.id; return [...acc, a];
    }, x.accounts.filter(a => !gone.has(a.id))) }));
    keep('card:made', ids); keep('card:list', l); keep('card:form', blank(l.length));
    onDone();
  };
  const base = isCustomColor(f.hue) ? hexOfColor(f.hue) : `oklch(0.56 0.14 ${f.hue})`;
  const nameBox = useRef<HTMLInputElement>(null);
  const day = (k: 'cut' | 'pay', label: string, ph: string) => (
    <label style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', margin: '0 2px 6px', fontSize: 13, color: SOFT }}>{label}</span>
      <input inputMode="numeric" value={f[k]} placeholder={ph} aria-label={label} onChange={e => set(k)(e.target.value.replace(/\D/g, '').slice(0, 2))} style={field} /></label>
  );
  const changing = list.some(c => c.id === f.id);
  return <>
    <Head q="Do you have a credit card?" sub="POCKETS keeps track of what you owe on each card and reminds you before the pay-by day." />
    {/* The card itself, filling in as you type. */}
    <div className="mc-cal" aria-hidden="true" style={{ aspectRatio: '1.586', maxWidth: 320, width: '100%', alignSelf: 'center', borderRadius: 20, padding: 18, boxSizing: 'border-box', background: `linear-gradient(135deg, ${base} 0%, color-mix(in oklab, ${base} 55%, black) 55%, color-mix(in oklab, ${base} 22%, black) 100%)`, boxShadow: '0 18px 40px rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column', transition: 'background .25s', color: '#fff' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <span style={{ width: 38, height: 28, borderRadius: 6, background: 'linear-gradient(135deg, #f2c76e, #b8913f)' }} />
        {f.photo && <Logo src={f.photo} name={f.name || 'Card'} size={36} />}
      </div>
      <span style={{ flex: 1 }} />
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name.trim() || 'Visa'}</span>
      <span style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{num(f.limit) > 0 ? fmt(num(f.limit)) : '•••• •••• •••• 4242'}</span>
    </div>
    <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
      <Chip on={yes === true} onClick={() => { setYes(true); setTimeout(() => nameBox.current?.focus(), 50); }}>Yes</Chip>
      <Chip on={yes === false} onClick={() => setYes(false)}>No</Chip>
    </div>
    {yes && list.length > 0 && <>
      <Label>Your cards</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map(c => <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => edit(c)} aria-pressed={f.id === c.id} className="pr97" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '6px 14px 6px 8px', borderRadius: 16, border: 0, background: f.id === c.id ? PICKED : BOX, ...(f.id === c.id ? { boxShadow: RING } : {}), color: INK, cursor: 'pointer', textAlign: 'left' }}>
            <span aria-hidden="true" style={{ width: 38, height: 26, borderRadius: 6, flex: 'none', background: isCustomColor(c.hue) ? hexOfColor(c.hue) : `oklch(0.56 0.14 ${c.hue})` }} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</b>
              <span style={{ fontSize: 12, fontWeight: 600, color: SOFT }}>{f.id === c.id ? 'Changing it below' : num(c.owed) > 0 ? `You owe ${fmt(num(c.owed))}` : 'Tap to change'}</span>
            </span>
          </button>
          <button onClick={() => drop(c)} aria-label={`Remove ${c.name}`} style={{ ...iconBtn, width: 36, height: 36, fontSize: 18, flex: 'none' }}>×</button>
        </div>)}
      </div>
    </>}
    {yes && <>
      <Label>{changing ? 'Change this card' : list.length ? 'Another card' : 'Card name'}</Label>
      <input ref={nameBox} value={f.name} onChange={e => set('name')(e.target.value)} placeholder="Visa Davivienda" aria-label="Card name" enterKeyHint="next" style={{ ...field, scrollMarginBottom: 120 }} />
      <Label>Credit limit</Label>
      <Money value={f.limit} onChange={set('limit')} label="Credit limit" />
      <Label>What you owe today</Label>
      <Money value={f.owed} onChange={set('owed')} label="What you owe today" />
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>{day('cut', 'Cutoff day', '25')}{day('pay', 'Pay-by day', '10')}</div>
      <button onClick={() => setCustom(c => !c)} aria-expanded={custom} style={{ marginTop: 16, alignSelf: 'flex-start', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: custom ? MINT : BOX, color: custom ? DEEP : INK, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{custom ? 'Done personalizing' : 'Personalize: logo and color'}</button>
      {custom && <>
        <OwnLogo name={f.name.trim() || 'your card'} photo={f.photo} onPhoto={p => setF(x => ({ ...x, photo: p }))} />
        {f.photo && <button onClick={() => setF(x => ({ ...x, photo: null }))} style={{ alignSelf: 'flex-start', padding: '4px 2px', border: 0, background: 'transparent', color: SOFT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Remove logo</button>}
        <Label>Card color</Label>
        <HuePicker value={f.hue} onChange={h => setF(x => ({ ...x, hue: h }))} label="Card color" />
      </>}
      <button onClick={add} disabled={!f.name.trim()} className="pr97" style={{ marginTop: 16, height: 48, borderRadius: 999, border: 0, background: 'var(--brand-tint)', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: f.name.trim() ? 1 : 0.5 }}>{changing ? 'Save and add another' : 'Add another'}</button>
    </>}
    <Dock><GlassBtn kind="main" onClick={save} disabled={yes === null}>Continue</GlassBtn></Dock>
  </>;
}

function IncomeStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const own = d.accounts.filter(a => a.type !== 'card' && !a.notMine && !a.box);
  const [amt, setAmt] = useKept('inc:amt', num(d.incomeStr) ? d.incomeStr : '');
  const [pay, setPay] = useKept<'month' | 'half'>('inc:pay', 'month');
  const [day, setDay] = useKept('inc:day', '30');
  const [days, setDays] = useKept('inc:days', ['15', '30']);
  const [acct0, setAcct] = useKept('inc:acct', own[0]?.id ?? '');
  const acct = own.some(a => a.id === acct0) ? acct0 : own[0]?.id ?? '';
  const save = () => {
    const made = makeIncome(num(amt), pay, num(day), acct, undefined, days.map(num));
    // Saved again after Back: the pay it made before is replaced, not added twice.
    const was = new Set((kept.get('inc:made') as string[] | undefined) ?? []);
    // With no account to land in, the pay is still scheduled: Pockets reminds you on payday and you tick it off.
    const sched = acct ? made.bills : made.bills.map(b => ({ ...b, acct: undefined, auto: false }));
    keep('inc:made', sched.map(b => b.id));
    setData(x => ({ incomeStr: made.incomeStr, bills: [...x.bills.filter(b => !was.has(b.id)), ...sched] }));
    onDone();
  };
  return <>
    <Head q="How much do you earn a month?" sub="What reaches you, after deductions."><NumBox value={amt} onChange={setAmt} label="Monthly income" /></Head>
    <Label>How you're paid</Label>
    <div style={{ display: 'flex', gap: 8 }}>
      <Chip half on={pay === 'month'} onClick={() => setPay('month')}>Once a month</Chip>
      <Chip half on={pay === 'half'} onClick={() => setPay('half')}>Twice a month</Chip>
    </div>
    {pay === 'half' && <><Label>Paydays</Label><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {[0, 1].map(i => <input key={i} inputMode="numeric" value={days[i]} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); setDays(days.map((x, j) => (j === i ? v : x))); }} aria-label={i ? 'Second payday' : 'First payday'} style={{ ...field, width: 90 }} />)}
    </div><Sub>The days your pay arrives, like 15 and 30, or 5 and 20.</Sub></>}
    {pay === 'month' && <><Label>Payday</Label><input inputMode="numeric" value={day} onChange={e => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Payday" style={{ ...field, width: 110 }} /></>}
    {own.length > 1 && <><Label>It arrives in</Label><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{own.map(a => <Chip key={a.id} on={acct === a.id} onClick={() => setAcct(a.id)} icon={<Logo src={a.photo ?? null} name={a.name} />}>{a.name}</Chip>)}</div></>}
    {!own.length && <Sub>Add a bank account to have your pay arrive on its own. Until then, Pockets reminds you on payday.</Sub>}
    <Sub>If it's different each month, you can change it when each month starts.</Sub>
    <Dock><GlassBtn kind="main" onClick={save} disabled={!(num(amt) > 0) || (pay === 'half' && (days.some(x => !(num(x) >= 1 && num(x) <= 31)) || num(days[0]) === num(days[1])))}>Continue</GlassBtn></Dock>
  </>;
}

/** One row of what's already set up in this step (a pocket or a bill): tap it to change it. */
function ReadyRow({ icon, hue, name, sub, onClick }: { icon: ReactNode; hue: number; name: string; sub: string; onClick: () => void }) {
  return <button onClick={onClick} className="pr97" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '8px 14px 8px 8px', borderRadius: 20, border: 0, background: BOX, color: INK, cursor: 'pointer', textAlign: 'left' }}>
    <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, flex: 'none', position: 'relative', overflow: 'hidden', background: tint(hue), color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800 }}>{icon}</span>
    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <b style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</b>
      <span style={{ fontSize: 13, fontWeight: 600, color: SOFT }}>{sub}</span>
    </span>
    <span aria-hidden="true" style={{ fontSize: 22, color: SOFT }}>›</span>
  </button>;
}
/** An idea to start from (a pocket or a bill), or "your own". */
function IdeaTile({ icon, name, sub, onClick, own, ghost, hue }: { icon: ReactNode; name: string; sub?: string; onClick: () => void; own?: boolean; /** See-through: not created until it's tapped. */ ghost?: boolean; hue?: number }) {
  const on = hue != null;
  return <button onClick={onClick} className={on ? 'pr97 glow su-picked' : 'pr97'} style={{ ...(on && { ['--pt' as string]: vivid(hue), ['--pi' as string]: ink(hue) }), minHeight: 96, padding: '12px 6px 10px', borderRadius: 18, border: own ? '1.5px dashed var(--color-neutral-400)' : ghost ? '1.5px solid var(--color-neutral-300)' : 0, ...(!on && { background: own || ghost ? 'transparent' : BOX, color: ghost ? SOFT : INK }), cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
    <span aria-hidden="true" style={{ fontSize: 26, lineHeight: 1, color: on || ghost ? 'inherit' : 'var(--brand)', display: 'flex', fontWeight: 800 }}>{icon}</span>
    <span style={{ fontSize: `min(13px, 3.6vw, ${(44 / Math.max(...tr(name).split(' ').map(w => w.length))).toFixed(2)}vw)`, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'break-word', textWrap: 'balance' }}>{name}</span>
    {sub && <span style={{ fontSize: Math.min(12, 138 / sub.length), fontWeight: 600, color: on ? 'inherit' : SOFT }}>{sub}</span>}
  </button>;
}
/** The fixed bills of an average month. Paying a card isn't a new expense: what was bought with it already counts (as in lib/free.ts). */
const billsMonth = (d: Data) => d.bills.filter(b => b.kind !== 'Income' && b.kind !== 'CardPayment' && !b.notMine).reduce((a, b) => a + yearAmt(b) / 12, 0);
const ideaGrid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 };
const openBill = (b: YearOpen) => openSheet({ name: 'schedule', ...b });
/** Fixed bills, by the month or for the whole year: ideas in groups (or your own); each one opens the app's own form.
 *  Asked before the pockets, so what's free there already counts them. */
function BillsStep({ onDone, toAccounts }: { onDone: () => void; toAccounts: () => void }) {
  const { data: d } = useApp(), year = !!d.settings.planYear;
  const count = d.bills.filter(b => b.kind !== 'Income').length;
  const seg = <BandSeg label="How do you like to plan?" options={[['month', 'Month by month'], ['year', 'The whole year']]} value={year ? 'year' : 'month'} onChange={k => setData(x => ({ settings: { ...x.settings, planYear: k === 'year' || undefined } }))} />;
  if (year) return <YearBills open={openBill} onDone={onDone} seg={seg} cards={<CardPays toAccounts={toAccounts} />} />;
  const made = d.bills.filter(b => b.kind !== 'Income' && b.kind !== 'CardPayment' && !b.salary);
  const names = new Set(made.map(b => b.name.toLowerCase()));
  const ideas = BILLS.filter(b => !names.has(tr(b.name).toLowerCase()));
  const groups: [BillGroup, string][] = [['home', 'Home'], ['services', 'Services'], ['subs', 'Subscriptions'], ['other', 'Other']];
  return <>
    <Head q="Any fixed bills?" sub="Tap one to add its amount and day. POCKETS reminds you the day before.">{seg}</Head>
    <CardPays toAccounts={toAccounts} />
    {made.length > 0 && <>
      <Label>Your fixed bills so far</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {made.map(b => <ReadyRow key={b.id} hue={b.hue} icon={b.photo ? <Fill src={b.photo} /> : glyph(BILLS.find(x => tr(x.name).toLowerCase() === b.name.toLowerCase())?.icon || 'pk:receipt')} name={b.name} sub={`${fmt(b.amt)} · day ${b.dueDay}`} onClick={() => openBill({ id: b.id })} />)}
      </div>
    </>}
    {groups.map(([g, label]) => {
      const list = ideas.filter(b => b.group === g && b.group !== 'year');
      return list.length > 0 && <div key={g}>
        <Label>{label}</Label>
        <div style={ideaGrid}>{list.map(b => <IdeaTile key={b.key} icon={glyph(b.icon)} name={b.name} onClick={() => openBill({ id: null, kind: b.kind, seed: { name: tr(b.name), cat: b.cat, sub: b.sub } })} />)}</div>
      </div>;
    })}
    <button onClick={() => openBill({ id: null })} className="pr97" style={{ marginTop: 16, minHeight: 52, borderRadius: 18, border: '1.5px dashed var(--color-neutral-400)', background: 'transparent', color: INK, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>+ Add my own fixed bill</button>
    <Dock><GlassBtn kind="main" onClick={onDone}>{count || d.accounts.some(a => a.type === 'card') ? 'Continue' : 'No fixed bills'}</GlassBtn></Dock>
  </>;
}

/** The cards made in the step before: a tap schedules each one's payment, or changes it once it's scheduled. */
function CardPays({ toAccounts }: { toAccounts: () => void }) {
  const { data: d } = useApp();
  const cards = d.accounts.filter(a => a.type === 'card' && !a.notMine), from = d.accounts.some(a => a.type !== 'card' && !a.notMine);
  return cards.length > 0 && <>
    <Label>Your cards</Label>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {cards.map(c => {
        const b = d.bills.find(x => x.kind === 'CardPayment' && x.toCard === c.id);
        return <ReadyRow key={c.id} hue={c.hue} icon={c.photo ? <Fill src={c.photo} /> : glyph('pk:card')} name={c.name}
          sub={b ? `${tr(billAmount(b))} · ${tr(`day ${b.dueDay}`)}` : from ? 'Tap to schedule its payment' : 'Add an account to pay it from'}
          onClick={() => (b ? openBill({ id: b.id }) : from ? openSheet({ name: 'schedule', id: null, kind: 'CardPayment', card: c.id, day: payDayOf(c) || undefined }) : toAccounts())} />;
      })}
    </div>
  </>;
}

type YearOpen = { id: string | null; kind?: ScheduleKind; seed?: { name: string; cat?: string; sub?: string; when?: 'some' } };
/** The bills step when planning the year: what comes in and goes out in the year, each item with the months it falls in. */
function YearBills({ open, onDone, seg, cards }: { cards: ReactNode; open: (b: YearOpen) => void; onDone: () => void; seg: ReactNode }) {
  const { data: d } = useApp();
  const incomes = d.bills.filter(b => b.kind === 'Income' && !b.notMine), out = d.bills.filter(b => b.kind !== 'Income' && b.kind !== 'CardPayment' && !b.salary);
  const typed = num(d.incomeStr), salaried = incomes.some(b => b.salary);
  const inYear = (salaried ? 0 : typed * 12) + incomes.reduce((a, b) => a + (b.salary ? typed * 12 / incomes.filter(x => x.salary).length : yearAmt(b)), 0);
  const outYear = out.filter(b => !b.notMine).reduce((a, b) => a + yearAmt(b), 0);
  const names = new Set(d.bills.map(b => b.name.toLowerCase()));
  const strip = (b: Bill) => {
    const max = Math.max(...(b.amts ?? [1]));
    return <span aria-hidden="true" style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 16, marginTop: 8 }}>
      {Array.from({ length: 12 }, (_, i) => { const on = b.amts ? b.amts[i] > 0 : !b.months?.length || b.months.includes(i + 1);
        return <i key={i} style={{ flex: 1, borderRadius: 9, height: b.amts && on ? Math.max(5, 16 * b.amts[i] / max) : 5, background: on ? 'var(--brand)' : 'var(--color-neutral-300)' }} />; })}
    </span>;
  };
  const row = (b: Bill) => (
    <button key={b.id} onClick={() => open({ id: b.id })} className="pr97" style={{ padding: '13px 14px', borderRadius: 20, border: 0, background: BOX, color: INK, cursor: 'pointer', textAlign: 'left', display: 'flex', flexDirection: 'column' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 16, fontWeight: 700 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span><span>{fmt(b.salary ? typed : b.amts ? yearAmt(b) : b.amt)}</span></span>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, fontWeight: 600, color: SOFT, marginTop: 2 }}>
        <span>{b.amts ? 'Changes every month · in the year' : whenText(b)}</span>
        {lumpy(b) && d.goals.some(g => g.bill === b.id) && <span style={{ fontSize: 12, fontWeight: 700, padding: '1px 8px', borderRadius: 99, background: 'var(--ok-bg)', color: 'var(--ok-ink)' }}>Saving</span>}
      </span>
      {strip(b)}
    </button>
  );
  const ideas = BILLS.filter(b => !names.has(tr(b.name).toLowerCase()) && (b.group === 'year' || b.group === 'home' || b.group === 'services'));
  return <>
    <Head q="Your year, month by month" sub="Add what comes in and what goes out, and in which months.">{seg}</Head>
    <div style={{ display: 'flex', gap: 8 }}>
      {([['In this year', inYear], ['Out this year', outYear]] as const).map(([l, v]) => <div key={l} style={{ flex: 1, minWidth: 0, padding: '12px', borderRadius: 20, background: BOX }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: SOFT }}>{l}</div><b style={{ fontSize: `min(19px, calc((min(100vw, 480px) - 92px) / ${Math.max(12, fmt(v).length) * 1.16}))`, letterSpacing: '-0.02em' }}>{fmt(v)}</b></div>)}
    </div>
    <Label>Income</Label>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!salaried && typed > 0 && <div style={{ padding: '13px 14px', borderRadius: 20, background: BOX }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700 }}><span>Your monthly income</span><span>{fmt(typed)}</span></span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: SOFT }}>Every month</span>
      </div>}
      {incomes.map(row)}
      <button onClick={() => open({ id: null, kind: 'Income', seed: { name: '', when: 'some' } })} className="pr97" style={addBtn}>+ Add income, like a bonus (prima)</button>
    </div>
    {cards}
    <Label>What goes out</Label>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {out.map(row)}
      <button onClick={() => open({ id: null })} className="pr97" style={addBtn}>+ Add my own</button>
    </div>
    {ideas.length > 0 && <>
      <Label>Ideas</Label>
      <div style={ideaGrid}>{ideas.map(b => <IdeaTile key={b.key} icon={glyph(b.icon)} name={b.name} sub={b.group === 'year' ? 'Once a year' : undefined} onClick={() => open({ id: null, kind: b.kind, seed: { name: tr(b.name), cat: b.cat, sub: b.sub, when: b.group === 'year' ? 'some' : undefined } })} />)}</div>
    </>}
    <Dock><GlassBtn kind="main" onClick={onDone}>Continue</GlassBtn></Dock>
  </>;
}
const addBtn: CSSProperties = { minHeight: 50, borderRadius: 18, border: '1.5px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer' };

/** The pockets, drawn as on Home: a tap on an idea opens it with an amount that fits the income; saved, it takes its colour. */
function PocketsStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month;
  // A week's amount is kept in cents: over the month, the cent that adds is only rounding.
  const monthOf = (p: Pocket) => { const v = num(p.weeklyStr) * periodsInMonth(p, weeks), whole = Math.round(v); return Math.abs(v - whole) < 0.03 ? whole : v; };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const ideas = suggestPockets(income);
  const bills = billsMonth(d);
  const free = income - bills - d.pockets.reduce((a, p) => a + monthOf(p), 0);
  const add = (i: PocketPick) => openSheet({ name: 'editPocket', id: null, seed: { name: i.name, emoji: i.emoji, monthly: i.monthly || undefined } });
  const tile = (p: Pocket) => <IdeaTile key={p.id} icon={p.photo ? <span style={{ position: 'relative', width: 30, height: 30, borderRadius: 10, overflow: 'hidden' }}><Fill src={p.photo} /></span> : glyph(p.emoji || 'pk:pocket')} name={p.name} sub={fmt(monthOf(p))} hue={p.hue} onClick={() => openSheet({ name: 'editPocket', id: p.id })} />;
  return <>
    <Head q="What do you spend on?" sub={income > 0 ? (free < 0 ? 'You went over your income by this much' : d.pockets.length ? 'This is still free each month' : 'Tap the pockets you want.') : 'Tap the pockets you want.'}>{income > 0 && <Num t={fmt(Math.abs(free))} />}</Head>
    <div style={ideaGrid}>
      {ideas.map(i => { const p = d.pockets.find(x => same(x.name, i.name)); return p ? tile(p) : <IdeaTile key={i.key} icon={glyph(i.emoji)} name={i.name} sub={i.monthly > 0 ? fmt(i.monthly) : undefined} onClick={() => add(i)} />; })}
      {d.pockets.filter(p => !ideas.some(i => same(i.name, p.name))).map(tile)}
      <IdeaTile own icon="+" name="Create my own" onClick={() => openSheet({ name: 'editPocket', id: null, seed: { name: '', emoji: 'pk:pocket' } })} />
    </div>
    <Dock><GlassBtn kind="main" onClick={onDone} disabled={!d.pockets.length}>Continue</GlassBtn></Dock>
  </>;
}

/** Categories and tags: the suggested categories are see-through and only the ones tapped are created; a created one
 *  (in its colour) opens to edit it. Then the hashtags. Changes save as you go. */
function CatsStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const tags = [...TAG_IDEAS.map(t => cleanTag(tr(t))), ...d.tags].filter((t, i, a) => t && a.indexOf(t) === i);
  const flipTag = (t: string) => setData(x => x.tags.includes(t) ? (tagUses(x, t) ? {} : { tags: x.tags.filter(y => y !== t) }) : { tags: [...x.tags, t] });
  // The first time here, the app's own list goes back to being only suggestions.
  useLayoutEffect(() => { if (!kept.has('cats:seen')) { keep('cats:seen', true); setData(x => { const out = unusedIdeas(x); return { cats: x.cats.filter(k => !out.includes(k.name)) }; }); } }, []);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  // One tap makes it and opens it, like a pocket.
  const add = (n: string, subs: string[] = []) => {
    haptic(); setData(x => ({ cats: subs.reduce((c, s) => addCat({ cats: c }, n, s).cats, addCat(x, n).cats) }));
    const k = getData().cats.find(x => same(x.name, n.trim())); if (k) openSheet({ name: 'editCat', folder: k.name });
  };
  const tile = (n: string) => <IdeaTile key={n} icon={catMark(n)} name={n} hue={catHue(n)} onClick={() => openSheet({ name: 'editCat', folder: n })} />;
  return <>
    <Head q="Your categories" sub="Tap the ones you'll use and leave them your way. Only those are created." />
    <div style={ideaGrid}>
      {CATS.map(k => { const have = d.cats.find(x => same(x.name, k.name)); return have ? tile(have.name) : <IdeaTile key={k.name} ghost icon={catMark(k.name)} name={k.name} onClick={() => add(k.name, k.subs)} />; })}
      {d.cats.filter(k => !CATS.some(x => same(x.name, k.name))).map(k => tile(k.name))}
    </div>
    <OwnName placeholder="A category of your own" label="New category" onAdd={add} />
    <Label>Hashtags</Label>
    <span style={{ margin: '0 2px 10px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: SOFT }}>A category says what you bought; a hashtag says who with or what for, like everything from one trip. An expense can have several.</span>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {tags.map(t => <Chip key={t} on={d.tags.includes(t)} onClick={() => flipTag(t)}><span translate="no">{`#${t}`}</span></Chip>)}
    </div>
    <OwnName placeholder="#your-own" label="New hashtag" onAdd={n => { const t = cleanTag(n); if (t) setData(x => (x.tags.includes(t) ? {} : { tags: [...x.tags, t] })); }} />
    <Dock><GlassBtn kind="main" onClick={onDone}>Done</GlassBtn></Dock>
  </>;
}

/** The income as one bar, like the month plan's last step: a slice per pocket, the fixed bills, and what's not in a pocket yet. */
function SplitStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month, days = daysInMonth(weeks);
  const bills = billsMonth(d);
  const [month, setMonth] = useState<Record<string, number>>(() => Object.fromEntries(d.pockets.map(p => [p.id, num(p.weeklyStr) * periodsInMonth(p, weeks)])));
  if (!income || !d.pockets.length) return <>
    <Head q="Your split" sub={!income ? 'Add your monthly income to see how it splits into your pockets. You can do it later in the Budget tab.' : 'Add a pocket to see how your income splits. You can do it later in the Budget tab.'} />
    <Dock><GlassBtn kind="main" onClick={onDone}>Done</GlassBtn></Dock>
  </>;
  const free = income - bills - Object.values(month).reduce((a, m) => a + m, 0);
  const max = Math.max(income, ...Object.values(month));
  const seg = (w: number, color: string, k: string) => w > 0 ? <div key={k} style={{ flexGrow: w, flexBasis: 0, minWidth: 4, background: color, borderRadius: 8, transition: 'flex-grow .2s' }} /> : null;
  const save = () => {
    setData(x => ({ pockets: x.pockets.map(p => (p.id in month ? { ...p, weeklyStr: String(weeklyOf(month[p.id], periodsInMonth(p, weeks))), perMonth: p.period === 'month' ? undefined : true } : p)) }));
    onDone();
  };
  return <>
    <Head q={`Share out your ${fmt(income)}`} sub={free < -0.004 ? 'You went over your income by this much' : 'This is left to save'}><Num t={fmt(Math.abs(free))} /></Head>
    {bills > 0 && <span style={{ textAlign: 'center', fontSize: 14, color: SOFT }}>{`${fmt(bills)} goes to your fixed bills`}</span>}
    <div style={{ display: 'flex', gap: 3, height: 22, marginTop: 14 }} aria-hidden="true">
      {seg(bills, 'var(--color-neutral-500)', 'b')}{d.pockets.map(p => seg(month[p.id] ?? 0, hueColor(p.hue), p.id))}{seg(Math.max(0, free), 'var(--color-neutral-300)', 'f')}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
      {d.pockets.map(p => {
        const m = month[p.id] ?? 0, per = periodsInMonth(p, weeks);
        const note = p.period === 'month' ? 'For the whole month' : p.period === 'half' ? `${fmt(weeklyOf(m, per))} every 15 days` : `${fmt(weeklyOf(m, per))} a week`;
        return <Slide key={p.id} name={p.name} note={note} color={hueColor(p.hue)} value={m} max={max} step={sliderStep()} days={days} onChange={n => setMonth(x => ({ ...x, [p.id]: n }))} />;
      })}
    </div>
    <Dock><GlassBtn kind="main" onClick={save}>Done</GlassBtn></Dock>
  </>;
}

/** Last touches: two twin tiles. Reminders (on by default) asks the phone's permission on Continue; Face ID turns on
 *  when its tile is tapped, since the phone only asks for your face right after a tap. Approved mock: mocks/ultimos-toques-3. */
/** What they already have invested, with the app's own forms: each block adds one, and shows what it holds. */
function InvestStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const blocks = investBlocks(d).filter(b => b.k !== 'earn' && b.k !== 'homes');
  return <>
    <Head q="Your investments" sub="Tap a block to add what you already have."><Num t={fmt(blocks.reduce((a, b) => a + b.value, 0))} faint={blocks.every(b => !b.n)} /></Head>
    <InvestTiles onOpen={addInvestment} only={['stocks', 'cdts', 'funds', 'homes']} />
    <Dock><GlassBtn kind="main" onClick={onDone}>Done</GlassBtn></Dock>
  </>;
}

function TouchesStep({ onDone }: { onDone: () => void }) {
  const sync = useSync();
  const free = !!phoneFacts || !!sync.uid;
  const pushCan = free && pushSupport() === 'ok';
  const [push, setPush] = useState(() => pushOn() || pushCan);
  const [lock, setLock] = useState(lockOn());
  const [bio, setBio] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { biometricAvailable().then(setBio); }, []);
  const lockCan = free && bio === true;
  const flipLock = async () => {
    if (busy) return;
    if (lock) { disableLock(); setLock(false); return; }
    setBusy(true);
    const e = await enableLock(60);
    if (e) flash(e); else haptic('success');
    setLock(lockOn()); setBusy(false);
  };
  const go = async () => {
    if (push && pushCan && !pushOn()) { setBusy(true); const e = await enablePush(pushLegacy, getData()); if (e) flash(e); setBusy(false); }
    onDone();
  };
  const reason = !free ? 'Needs your Pockets account' : 'Not available on this phone';
  const tile = (on: boolean, can: boolean, onTap: () => void, icon: string, title: string, text: string, example: ReactNode) =>
    <button onClick={() => { if (!can) return; haptic(); onTap(); }} aria-pressed={on && can} aria-disabled={!can} className="pr97" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '22px 14px 18px', borderRadius: 28, border: 0, cursor: can ? 'pointer' : 'default', color: INK, opacity: can ? 1 : 0.55,
      background: on && can ? PICKED : BOX, ...(on && can ? { boxShadow: RING } : {}), transition: 'background .25s, box-shadow .25s' }}>
      <span aria-hidden="true" style={{ width: 60, height: 60, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, background: on && can ? MINT : 'var(--color-neutral-200)', color: on && can ? DEEP : SOFT, transition: 'background .25s, color .25s' }}>{glyph(icon)}</span>
      <b style={{ fontSize: 16.5, marginTop: 14 }}>{title}</b>
      <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: SOFT, marginTop: 6, minHeight: 54 }}>{can ? text : reason}</span>
      <span aria-hidden="true" style={{ marginTop: 14, width: '100%', height: 96, borderRadius: 18, background: 'var(--color-neutral-100)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px 12px', boxSizing: 'border-box', fontSize: 12, fontWeight: 700, lineHeight: 1.4 }}>{example}</span>
      <span style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: on && can ? 'var(--brand)' : SOFT }}>
        <span aria-hidden="true" style={{ width: 46, height: 28, borderRadius: 14, background: on && can ? MINT : 'var(--color-neutral-400)', position: 'relative', transition: 'background .25s' }}>
          <span style={{ position: 'absolute', left: 3, top: 3, width: 22, height: 22, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.3)', transform: on && can ? 'translateX(18px)' : 'none', transition: 'transform .25s cubic-bezier(.23,1,.32,1)' }} />
        </span>
        {on && can ? 'Turned on' : 'Turned off'}
      </span>
    </button>;
  return <>
    <Head q="Last touches" sub="Two things that make your POCKETS more useful and safer." />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {tile(push, pushCan, () => setPush(v => !v), 'pk:bell', 'Reminders', 'We remind you the day before each bill.',
        <><span style={{ width: 26, height: 26, borderRadius: 8, background: '#fff', color: '#2f4fe0', fontWeight: 900, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>p</span><span>Netflix is tomorrow<br />{fmt(44900)}</span></>)}
      {tile(lock, lockCan, flipLock, 'pk:faceid', 'Face ID', 'Only you open the app and see your money.',
        <><span style={{ fontSize: 22, display: 'flex', color: SOFT }}>{glyph('pk:lock')}</span><span>Opens with<br />your face</span></>)}
    </div>
    <span style={{ textAlign: 'center', fontSize: 13, fontWeight: 600, color: SOFT, marginTop: 24 }}>You can change this anytime in your profile.</span>
    <Dock><GlassBtn kind="main" onClick={go} disabled={busy}>Done</GlassBtn></Dock>
  </>;
}

/** Profile → start over: erases this phone's data (and the cloud copy, once it syncs) and runs the setup again. */
export function StartOverButton() {
  const [ask, setAsk] = useState(false);
  const go = () => {
    const d = getData();
    const e = emptyData(d);
    replaceData({ ...e, settings: { ...e.settings, setupStep: 'mode', tourSeen: true, simple: undefined, limit: undefined } });
    closeSheet();
    setUI({ setup: true, tab: 'home', page: null });
  };
  return ask ? (
    <div role="alertdialog" aria-label="Start over" style={{ marginTop: 12, background: 'var(--color-accent-100)', borderRadius: 24, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-accent-900)' }}>This erases your accounts, pockets, income, bills and transactions on this phone and in your cloud copy, then opens the setup. Your name and settings stay. It can't be undone: make a backup first if you might want them back.</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={go} style={{ flex: 1, height: 44, borderRadius: 999, border: 0, background: 'var(--color-accent-700)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Erase and start the setup</button>
        <button onClick={() => setAsk(false)} style={{ flex: 'none', padding: '0 18px', height: 44, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
      </div>
    </div>
  ) : <button onClick={() => setAsk(true)} className="hv-n200" style={{ marginTop: 12, height: 46, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-accent-700)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Start over with the setup</button>;
}

/** The end: the band already says what Home will say, and under it what's left to do, only if you want. */
function Done({ name, onFinish, onTour, open }: { name: string; onFinish: () => void; onTour: () => void; open: (s: Extra) => void }) {
  const { data: d } = useApp(), c = ctxOf(), simple = !!d.settings.simple;
  // The same number Home opens with.
  const total = simple ? d.settings.limit ?? 0 : allStats(d, c).reduce((n, x) => n + weekShare(d, x.id, c, x).left, 0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!total || matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(total); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setShown(k < 1 ? Math.round(total * (1 - (1 - k) ** 3)) : total); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total]);
  // With everything made, the iPhone's own question about notifications, once. A "no" is a no: it's still in "Reminders and Face ID" and in the profile.
  const sync = useSync(), [, asked] = useState(false);
  useEffect(() => {
    if (kept.has('push:asked') || pushOn() || !(phoneFacts || sync.uid) || pushSupport() !== 'ok') return;
    const t = setTimeout(() => { keep('push:asked', true); enablePush(pushLegacy, getData()).then(() => asked(true)); }, 1400);
    return () => clearTimeout(t);
  }, []);
  const more: [Extra, string, string, boolean][] = [
    ['split', 'pk:pocket', 'Adjust your pockets', false],
    ['cats', 'pk:folder', 'Categories and tags', false], ['invest', 'pk:chart', 'Your investments', investBlocks(d).some(b => b.k !== 'earn' && b.n > 0)], ['touches', 'pk:bell', 'Reminders and Face ID', pushOn() || lockOn()]
  ];
  return <>
    <Head q={name ? `You're all set, ${name}` : "You're all set"} sub={total > 0 ? (simple ? `You can spend this much in ${monthName(c.month)}` : 'You can spend this much this week') : undefined}>{total > 0 && <Num t={fmt(shown)} />}</Head>
    {simple ? <div className="su-note" style={{ background: BOX }}>Each time you spend, tap +, type how much and touch what it was for. That’s all.</div> : <>
      <Label>If you want, leave this ready too</Label>
      <div className="su-more">
        {more.map(([k, icon, label, done]) => <button key={k} onClick={() => open(k)} className="pr97" style={{ background: BOX }}><span aria-hidden="true">{glyph(icon)}</span><b>{label}</b>{done && <i><I.Check size={13} sw={3.4} /></i>}</button>)}
        <button onClick={onTour} className="pr97" style={{ background: BOX }}><span aria-hidden="true">{glyph('pk:sparkle')}</span><b>Show me how it works</b></button>
      </div>
    </>}
    <Dock><GlassBtn kind="main" onClick={onFinish}>Go to POCKETS</GlassBtn></Dock>
  </>;
}
