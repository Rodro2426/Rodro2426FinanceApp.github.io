// First-time setup after creating an account (or starting from scratch), told like the month plan (MonthChange.tsx):
// one question per screen, each with its own colour, progress bars on top and big buttons, and a 0.38 s slide between
// screens. Always dark, whatever the app's theme. Approved mock: mocks/inicio-historia. Every step saves as you go.
import { refreshUsdRate } from '../lib/invest';
import { COUNTRIES, CURRENCIES, TOP_COUNTRIES, countryFor, type Country } from '../lib/currency';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { closeSheet, flash, getData, replaceData, setData, setUI, useApp } from '../lib/store';
import { emptyData } from '../lib/seed';
import { pickPhoto } from '../lib/photo';
import { findLogo, siteHost } from '../lib/logo';
import { ctxOf, fmt, monthPlanOf, num, periodsInMonth, sliderStep } from '../lib/derive';
import { daysInMonth, monthName } from '../lib/dates';
import { lumpy } from '../lib/setAside';
import { whenText, yearAmt } from '../lib/schedule';
import type { Bill } from '../lib/types';
import { BILLS, TAG_IDEAS, bankLogo, banksFor, makeAccount, makeCard, makeIncome, suggestPockets, weeklyOf, type BillGroup } from '../lib/setup';
import { addCat } from '../lib/categories';
import { FolderIcon, catHue } from '../ui/CategoryPicker';
import { cleanTag, tagUses } from '../lib/tags';
import { enablePush, pushOn, pushSupport } from '../lib/push';
import { pushLegacy } from '../lib/social';
import { phoneFacts } from '../lib/native';
import { biometricAvailable, disableLock, enableLock, lockOn } from '../lib/lock';
import { useSync } from '../sheets/CloudSheet';
import { haptic } from '../ui/haptic';
import type { Pocket, ScheduleKind } from '../lib/types';
import { SheetHost } from '../sheets/Sheet';
import { EditPocketSheet } from '../sheets/PocketSheets';
import { ScheduleSheet } from '../sheets/ScheduleSheets';
import { Fill } from '../ui/bits';
import { HUES, hexOfColor, ink, isCustomColor, tint } from '../lib/constants';
import { HuePicker } from '../ui/HuePicker';
import { MoneyInput } from '../ui/MoneyInput';
import { glyph } from '../ui/PocketIcons';
import { tr } from '../lib/i18n';
import { Big, Btn, Kicker, Slide } from './MonthChange';

type Step = 'hello' | 'currency' | 'account' | 'card' | 'plan' | 'income' | 'bills' | 'pockets' | 'cats' | 'split' | 'touches' | 'done';
const STEPS: Step[] = ['hello', 'currency', 'account', 'card', 'plan', 'income', 'pockets', 'bills', 'cats', 'split', 'touches', 'done'];

const INK = '#eef0f7', SOFT = '#b3b9cd', MINT = '#8ea6ff', DEEP = '#0b1440', RED = '#ef8a8a';
const COBALT = 'radial-gradient(120% 80% at 20% 10%, #2f4fe0 0%, #0b1440 55%, #070b1a 100%)';
const PURPLE = 'radial-gradient(120% 80% at 80% 15%, #7a68b8 0%, #2a2346 55%, #070b1a 100%)';
// Each question has its own colour, like the month plan's slides.
const SLIDE_BG: Record<Step, string> = {
  hello: COBALT,
  currency: 'radial-gradient(120% 70% at 50% 30%, #1a2a6e 0%, #070b1a 70%)',
  account: 'radial-gradient(120% 70% at 30% 15%, #1d5a45 0%, #0f2a22 50%, #070b1a 100%)',
  card: 'radial-gradient(120% 70% at 30% 15%, #6b3434 0%, #2a1616 50%, #070b1a 100%)',
  plan: 'radial-gradient(120% 70% at 70% 15%, #3a4fb8 0%, #1a2350 50%, #070b1a 100%)',
  income: PURPLE,
  bills: 'radial-gradient(120% 70% at 70% 10%, #6b5a2a 0%, #2a2414 50%, #070b1a 100%)',
  pockets: 'radial-gradient(120% 80% at 20% 15%, #7a68b8 0%, #2a2346 55%, #070b1a 100%)',
  cats: 'radial-gradient(120% 70% at 25% 10%, #1f6070 0%, #10303a 50%, #070b1a 100%)',
  split: 'radial-gradient(120% 70% at 85% 0%, #2f4fe0 0%, #0b1440 50%, #070b1a 100%)',
  touches: 'radial-gradient(110% 60% at 50% 0%, #5b42a0 0%, #2a1f4c 45%, #0b0b1c 85%)',
  done: COBALT
};
const hueColor = (h: number) => `oklch(0.78 0.11 ${h})`;

export default function Setup() {
  const { data: d } = useApp();
  const [step, setStep] = useState<Step>(() => { const s = getData().settings.setupStep as Step | undefined; return s && STEPS.includes(s) ? s : 'hello'; });
  const scroller = useRef<HTMLDivElement>(null);
  // A bill or pocket form open inside a step: only its own Cancel shows, not Back or Skip.
  const [form, setForm] = useState(false);
  useEffect(() => { setData(x => (x.settings.setupStep === step ? {} : { settings: { ...x.settings, setupStep: step } })); }, [step]);

  const go = (to: Step) => { setStep(to); setForm(false); scroller.current?.scrollTo(0, 0); };
  const next = () => go(STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(step) + 1)]);
  // Going back keeps what was saved: each step shows its answers again (useKept) and saving it again updates them.
  // Opening at the welcome is a new setup; opening at a later step (after a reload) carries on with what it remembers.
  useState(() => { if (step === 'hello') forgetSetup(); });
  const prev = STEPS[STEPS.indexOf(step) - 1];
  const back = () => { if (prev) go(prev); };
  // Pockets set up by the month: Home's cards open on the month instead of the week.
  const finish = () => { forgetSetup(); setData(x => ({ settings: { ...x.settings, setupStep: undefined, ...(x.pockets.length && x.pockets.every(p => p.period === 'month') ? { homeFaces: { safe: 2, pockets: 2 } } : {}) } })); setUI({ setup: false, tab: 'home' }); flash('Your Pockets is ready'); };

  const name = d.settings.name && d.settings.name !== 'there' ? d.settings.name : '';
  // The bars count the questions, not the welcome or the end.
  const qs = STEPS.slice(1, -1), at = qs.indexOf(step as Step);
  // Every step shows what it saved (kept answers or the data itself), so Back always works, even after a reload.
  const canBack = !!prev;
  const asking = step !== 'hello' && step !== 'done';
  return (
    <div ref={scroller} className="noscroll setup story story-skin" role="dialog" aria-label="Set up Pockets" style={{ position: 'absolute', inset: 0, zIndex: 85, overflowY: 'auto', overflowX: 'hidden', background: '#070b1a', color: INK }}>
      {/* Every slide starts from the cobalt of the iPhone's status bar above it and blends into its own colour. */}
      <div style={{ minHeight: '100%', background: `linear-gradient(#2f4fe0 0, rgba(47,79,224,0) 260px), ${SLIDE_BG[step]}` }}>
        <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100dvh', boxSizing: 'border-box', padding: 'calc(var(--top) + 12px) 18px calc(var(--tb, 0px) + 24px)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {asking && <div style={{ display: 'flex', gap: 6, padding: '0 2px' }} aria-label={`Step ${at + 1} of ${qs.length}`}>
              {qs.map((s, i) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}><div className="mc-fill" style={{ height: '100%', background: '#fff', transform: `scaleX(${i <= at ? 1 : 0})` }} /></div>)}
            </div>}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
              {canBack && step !== 'hello' && !form ? <button onClick={back} aria-label="Back" style={iconBtn}>‹</button> : <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.16em', color: 'rgba(255,255,255,0.85)' }}>POCKETS</span>}
              <span style={{ flex: 1 }} />
              {asking && !form && !(step === 'pockets' && !d.pockets.length) && <button onClick={next} style={{ ...iconBtn, width: 'auto', padding: '0 14px', fontSize: 14, fontWeight: 700 }}>Skip</button>}
            </div>
          </div>
          <div key={step} className="mc-step" style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingTop: 18 }}>
            {step === 'hello' && <Hello name={name} onStart={next} />}
            {step === 'currency' && <CurrencyStep onDone={next} />}
            {step === 'account' && <AccountStep onDone={next} />}
            {step === 'card' && <CardStep onDone={next} />}
            {step === 'plan' && <PlanStep onDone={next} />}
            {step === 'income' && <IncomeStep onDone={next} />}
            {step === 'bills' && <BillsStep onDone={next} onForm={setForm} />}
            {step === 'pockets' && <PocketsStep onDone={next} onForm={setForm} />}
            {step === 'cats' && <CatsStep onDone={next} />}
            {step === 'split' && <SplitStep onDone={next} />}
            {step === 'touches' && <TouchesStep onDone={next} />}
            {step === 'done' && <Done name={name} onFinish={finish} onTour={() => { finish(); setUI({ guide: true }); }} />}
          </div>
        </div>
      </div>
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
const iconBtn: CSSProperties = { width: 36, height: 36, borderRadius: 999, border: 0, background: 'rgba(255,255,255,0.12)', color: INK, fontSize: 22, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };
const field: CSSProperties = { width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 14, background: 'rgba(255,255,255,0.1)', color: INK, fontSize: 17, fontWeight: 600, padding: '14px 16px', outline: 'none' };
const Sub = ({ children }: { children: ReactNode }) => <span style={{ marginTop: 12, fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,0.8)' }}>{children}</span>;
const Label = ({ children }: { children: ReactNode }) => <div style={{ margin: '20px 2px 8px', fontSize: 12, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>{children}</div>;
const Gap = () => <span style={{ flex: 1, minHeight: 20 }} />;
/** The main button stays at the bottom of the screen while a long list scrolls under it. */
const Dock = ({ children }: { children: ReactNode }) => <div style={{ position: 'sticky', bottom: 'calc(var(--tb, 0px) + 12px)', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>{children}</div>;
function Chip({ on, onClick, children, icon }: { on?: boolean; onClick: () => void; children: ReactNode; icon?: ReactNode }) {
  return <button onClick={onClick} aria-pressed={!!on} className="pr97" style={{ height: 44, padding: icon ? '0 16px 0 7px' : '0 16px', borderRadius: 24, border: 0, background: on ? MINT : 'rgba(255,255,255,0.1)', color: on ? DEEP : INK, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, transition: 'background .2s, color .2s' }}>{icon}{children}</button>;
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
      <button onClick={add} disabled={!v.trim()} className="pr97" style={{ flex: 'none', padding: '0 16px', borderRadius: 14, border: 0, background: v.trim() ? INK : 'rgba(255,255,255,0.1)', color: v.trim() ? DEEP : SOFT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add</button>
    </div>
  );
}
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
/** A bank's logo on a white tile, or its initials when there's no logo. */
const Logo = ({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) => (
  <span aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), overflow: 'hidden', background: src ? '#fff' : 'rgba(255,255,255,0.16)', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.36), fontWeight: 800, color: INK }}>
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
  const small: CSSProperties = { flex: 'none', height: 40, padding: '0 14px', borderRadius: 14, border: 0, background: 'rgba(255,255,255,0.12)', color: INK, fontSize: 15, fontWeight: 600, cursor: 'pointer' };
  return (
    <div style={{ margin: '8px 0 6px', padding: 10, borderRadius: 14, background: 'rgba(255,255,255,0.05)' }}>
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
function Hello({ name, onStart }: { name: string; onStart: () => void }) {
  return <>
    <span style={{ flex: 1, minHeight: 24 }} />
    <img className="mc-cal" src="./pockets-mark-dark.svg" alt="" width={96} height={96} style={{ alignSelf: 'flex-start' }} />
    <span style={{ marginTop: 22 }}><Kicker>Welcome to POCKETS</Kicker></span>
    <div className="mc-month" style={{ fontSize: 'clamp(48px, 15vw, 72px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, marginTop: 6 }}>{name ? `Hi, ${name}` : 'Hi there'}</div>
    <Sub>Let's set up your money with a few quick questions. You can skip any of them and change everything later.</Sub>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
      {['Accounts', 'Cards', 'Income', 'Budget pockets', 'Fixed bills', 'Categories'].map(w => <span key={w} style={{ fontSize: 13, fontWeight: 700, padding: '6px 11px', borderRadius: 12, background: 'rgba(255,255,255,0.12)' }}>{w}</span>)}
    </div>
    <Gap />
    <Btn onClick={onStart}>Let's start</Btn>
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
    return <button key={c.id} onClick={() => pick(c)} aria-pressed={on} className="pr97" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 54, padding: '0 16px', borderRadius: 16, border: 0, background: on ? MINT : 'rgba(255,255,255,0.07)', color: on ? DEEP : INK, cursor: 'pointer', textAlign: 'left', transition: 'background .2s, color .2s' }}>
      <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1 }}>{c.flag}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700 }}>{c.name}</span>
      <span style={{ fontSize: 13, fontWeight: 700, opacity: 0.7 }}>{c.cur}</span>
      <span aria-hidden="true" style={{ fontSize: 13, opacity: 0.7, minWidth: 22, textAlign: 'right' }}>{CURRENCIES[c.cur].symbol}</span>
    </button>;
  };
  const list = (cs: Country[]) => <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{cs.map(row)}</div>;
  return <>
    <Kicker>Your currency</Kicker>
    <Big>Which currency do you use?</Big>
    <Sub>Amounts in Pockets use it. You can still add a purchase in dollars, and change this later in Profile.</Sub>
    <Label>Most used</Label>{list(top)}
    <Label>Latin America</Label>{list(latam)}
    <Label>Others</Label>{list(rest)}
    <Dock><Btn onClick={onDone}>Continue</Btn></Dock>
  </>;
}

function AccountStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const country = countryFor(d.settings.country, d.settings.currency);
  const banks = banksFor(country.id);
  // A row per account. Several can be at the same bank (two savings accounts): \`bank\` is the tile, \`name\` the account.
  type Row = { id: number; bank: string; name: string; bal: string; photo?: string | null };
  const [rows, setRows] = useKept<Row[]>('acct:rows', []);
  // Which account each row saved, so saving again (after Back) updates them instead of adding them twice.
  const [made, setMade] = useKept<Record<number, string>>('acct:made', {});
  const nextId = useRef(Math.max(0, ...rows.map(r => r.id)) + 1);
  const row = (bank: string, name = bank): Row => ({ id: nextId.current++, bank, name, bal: '' });
  const own = (n: string) => !banks.some(b => b.name === n);
  const upd = (id: number, patch: Partial<Row>) => setRows(x => x.map(y => (y.id === id ? { ...y, ...patch } : y)));
  const has = (n: string) => rows.some(r => r.bank === n);
  const toggle = (n: string) => setRows(r => (has(n) ? r.filter(x => x.bank !== n) : [...r, row(n)]));
  const another = (bank: string) => setRows(r => { const k = r.filter(x => x.bank === bank).length + 1, at = r.map(x => x.bank).lastIndexOf(bank); return [...r.slice(0, at + 1), row(bank, `${bank} ${k}`), ...r.slice(at + 1)]; });
  const logoOf = (bank: string) => (bank === 'Cash' ? null : own(bank) ? rows.find(r => r.bank === bank)?.photo ?? null : bankLogo(bank, country.id));
  const save = () => {
    const ok = rows.filter(r => r.name.trim()), ids: Record<number, string> = {};
    const gone = new Set(Object.entries(made).filter(([k]) => !ok.some(r => String(r.id) === k)).map(([, v]) => v));
    // One after another, so each new account gets the next colour. Every account at a bank gets that bank's logo.
    setData(x => ({ accounts: ok.reduce((acc, r) => {
      const was = made[r.id] && acc.find(a => a.id === made[r.id]);
      const a = makeAccount({ ...x, accounts: acc }, r.name, num(r.bal), logoOf(r.bank), country.id);
      if (was) { ids[r.id] = was.id; return acc.map(y => (y.id === was.id ? { ...y, name: a.name, bal: a.bal, photo: a.photo } : y)); }
      ids[r.id] = a.id; return [...acc, a];
    }, x.accounts.filter(a => !gone.has(a.id))) }));
    setMade(ids); keep('acct:made', ids);
    onDone();
  };
  return <>
    <Kicker>Your accounts</Kicker>
    <Big>What's your main bank?</Big>
    <Sub>Tap your bank (or several). Not on the list? Type it below.</Sub>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 18 }}>
      {[...banks.map(b => b.name), ...new Set(rows.filter(r => own(r.bank)).map(r => r.bank))].map(n => {
        const on = has(n);
        return <button key={n} onClick={() => toggle(n)} aria-pressed={on} className="pr97" style={{ position: 'relative', minHeight: 96, padding: '12px 6px 10px', borderRadius: 18, border: 0, background: on ? 'rgba(142,166,255,0.24)' : 'rgba(255,255,255,0.07)', boxShadow: on ? `inset 0 0 0 2px ${MINT}` : 'none', color: INK, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, transition: 'background .2s, box-shadow .2s' }}>
          <Logo src={logoOf(n)} name={n === 'Cash' ? '$' : n} size={40} />
          <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'break-word', hyphens: 'auto', WebkitHyphens: 'auto' }}>{n}</span>
          {on && <span aria-hidden="true" style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, background: MINT, color: DEEP, fontSize: 12, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>}
        </button>;
      })}
    </div>
    <OwnName placeholder="Another bank or wallet" label="Your own bank name" onAdd={n => !has(n) && setRows(r => [...r, row(n)])} />
    {rows.length > 0 && <Label>How much is in each one now?</Label>}
    {rows.map((r, i) => {
      const first = rows.findIndex(x => x.bank === r.bank) === i, last = rows.map(x => x.bank).lastIndexOf(r.bank) === i;
      return <div key={r.id} style={{ marginTop: 8 }}>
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
        {last && r.bank !== 'Cash' && <button onClick={() => another(r.bank)} style={{ marginTop: 6, marginLeft: 46, height: 32, padding: '0 12px', border: 0, borderRadius: 999, background: 'rgba(255,255,255,0.08)', color: INK, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{`+ Another account at ${r.bank}`}</button>}
      </div>;
    })}
    <Dock><Btn onClick={save} disabled={!rows.length}>Continue</Btn></Dock>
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
    setData(x => ({ accounts: l.reduce((acc, c) => {
      const was = made[c.id] && acc.find(a => a.id === made[c.id]);
      const a = { ...makeCard({ ...x, accounts: acc }, c.name, num(c.owed), num(c.limit), num(c.cut), num(c.pay)), hue: c.hue, photo: c.photo };
      if (was) { ids[c.id] = was.id; return acc.map(y => (y.id === was.id ? { ...y, ...a, id: was.id } : y)); }
      ids[c.id] = a.id; return [...acc, a];
    }, x.accounts.filter(a => !mine.has(a.id) || l.some(c => made[c.id] === a.id))) }));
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
    <Kicker>Credit cards</Kicker>
    <Big>Do you have a credit card?</Big>
    <Sub>Pockets keeps track of what you owe on each card and reminds you before the pay-by day.</Sub>
    {/* The card itself, filling in as you type. */}
    <div className="mc-cal" aria-hidden="true" style={{ marginTop: 20, aspectRatio: '1.586', maxWidth: 320, width: '100%', alignSelf: 'center', borderRadius: 20, padding: 18, boxSizing: 'border-box', background: `linear-gradient(135deg, ${base} 0%, color-mix(in oklab, ${base} 55%, black) 55%, color-mix(in oklab, ${base} 22%, black) 100%)`, boxShadow: '0 18px 40px rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column', transition: 'background .25s' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <span style={{ width: 38, height: 28, borderRadius: 6, background: 'linear-gradient(135deg, #f2c76e, #b8913f)' }} />
        {f.photo && <Logo src={f.photo} name={f.name || 'Card'} size={36} />}
      </div>
      <span style={{ flex: 1 }} />
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name.trim() || 'Visa'}</span>
      <span style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{num(f.limit) > 0 ? fmt(num(f.limit)) : '•••• •••• •••• 4242'}</span>
    </div>
    <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
      <Chip on={yes === true} onClick={() => { setYes(true); setTimeout(() => nameBox.current?.focus(), 50); }}>Yes</Chip>
      <Chip on={yes === false} onClick={() => setYes(false)}>No</Chip>
    </div>
    {yes && list.length > 0 && <>
      <Label>Your cards</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map(c => <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => edit(c)} aria-pressed={f.id === c.id} className="pr97" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '6px 14px 6px 8px', borderRadius: 16, border: 0, background: f.id === c.id ? 'rgba(142,166,255,0.24)' : 'rgba(255,255,255,0.08)', boxShadow: f.id === c.id ? `inset 0 0 0 2px ${MINT}` : 'none', color: INK, cursor: 'pointer', textAlign: 'left' }}>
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
      <button onClick={() => setCustom(c => !c)} aria-expanded={custom} style={{ marginTop: 16, alignSelf: 'flex-start', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: custom ? MINT : 'rgba(255,255,255,0.1)', color: custom ? DEEP : INK, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{custom ? 'Done personalizing' : 'Personalize: logo and color'}</button>
      {custom && <>
        <OwnLogo name={f.name.trim() || 'your card'} photo={f.photo} onPhoto={p => setF(x => ({ ...x, photo: p }))} />
        {f.photo && <button onClick={() => setF(x => ({ ...x, photo: null }))} style={{ alignSelf: 'flex-start', padding: '4px 2px', border: 0, background: 'transparent', color: SOFT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Remove logo</button>}
        <Label>Card color</Label>
        <HuePicker value={f.hue} onChange={h => setF(x => ({ ...x, hue: h }))} label="Card color" />
      </>}
      <Btn ghost onClick={add} disabled={!f.name.trim()} style={{ marginTop: 16 }}>{changing ? 'Save and add another' : 'Add another'}</Btn>
    </>}
    <Gap />
    {/* Not docked: on the phone a docked button sat over the card's fields and the keyboard. */}
    <Btn onClick={save} disabled={yes === null} style={{ marginTop: 20 }}>{yes && list.length && !f.name.trim() ? 'Done with cards' : 'Continue'}</Btn>
  </>;
}

function IncomeStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const own = d.accounts.filter(a => a.type !== 'card' && !a.notMine);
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
    <Kicker>Your income</Kicker>
    <Big>How much do you earn a month?</Big>
    <Sub>What arrives each month after deductions. Pockets splits it into your pockets.</Sub>
    <div style={{ marginTop: 20 }}><Money big value={amt} onChange={setAmt} label="Monthly income" /></div>
    <span style={{ margin: '8px 2px 0', fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: SOFT }}>If it's different each month, you can change it when each month starts.</span>
    <Label>How you're paid</Label>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <Chip on={pay === 'month'} onClick={() => setPay('month')}>Once a month</Chip>
      <Chip on={pay === 'half'} onClick={() => setPay('half')}>Quincena (twice a month)</Chip>
    </div>
    {pay === 'half' && <><Label>Paydays</Label><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {[0, 1].map(i => <input key={i} inputMode="numeric" value={days[i]} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); setDays(days.map((x, j) => (j === i ? v : x))); }} aria-label={i ? 'Second payday' : 'First payday'} style={{ ...field, width: 90 }} />)}
    </div><Sub>The days your pay arrives, like 15 and 30, or 5 and 20.</Sub></>}
    {pay === 'month' && <><Label>Payday</Label><input inputMode="numeric" value={day} onChange={e => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Payday" style={{ ...field, width: 110 }} /></>}
    {own.length > 1 && <><Label>It arrives in</Label><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{own.map(a => <Chip key={a.id} on={acct === a.id} onClick={() => setAcct(a.id)} icon={<Logo src={a.photo ?? null} name={a.name} />}>{a.name}</Chip>)}</div></>}
    {!own.length && <Sub>Add a bank account to have your pay arrive on its own. Until then, Pockets reminds you on payday.</Sub>}
    <Gap />
    <Dock><Btn onClick={save} disabled={!(num(amt) > 0) || (pay === 'half' && (days.some(x => !(num(x) >= 1 && num(x) <= 31)) || num(days[0]) === num(days[1])))}>Continue</Btn></Dock>
  </>;
}

/** One row of what's already set up in this step (a pocket or a bill): tap it to change it. */
function ReadyRow({ icon, hue, name, sub, onClick }: { icon: ReactNode; hue: number; name: string; sub: string; onClick: () => void }) {
  return <button onClick={onClick} className="pr97" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '8px 14px 8px 8px', borderRadius: 18, border: 0, background: 'rgba(255,255,255,0.08)', color: INK, cursor: 'pointer', textAlign: 'left' }}>
    <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, flex: 'none', position: 'relative', overflow: 'hidden', background: tint(hue), color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800 }}>{icon}</span>
    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <b style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</b>
      <span style={{ fontSize: 13, fontWeight: 600, color: SOFT }}>{sub}</span>
    </span>
    <span aria-hidden="true" style={{ fontSize: 22, color: SOFT }}>›</span>
  </button>;
}
/** An idea to start from (a pocket or a bill), or "your own". */
function IdeaTile({ icon, name, sub, onClick, own }: { icon: ReactNode; name: string; sub?: string; onClick: () => void; own?: boolean }) {
  return <button onClick={onClick} className="pr97" style={{ minHeight: 96, padding: '12px 6px 10px', borderRadius: 18, border: own ? '1.5px dashed rgba(255,255,255,0.3)' : 0, background: own ? 'transparent' : 'rgba(255,255,255,0.07)', color: INK, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
    <span aria-hidden="true" style={{ fontSize: 26, lineHeight: 1, color: MINT, display: 'flex', fontWeight: 800 }}>{icon}</span>
    <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'break-word', hyphens: 'auto', WebkitHyphens: 'auto' }}>{name}</span>
    {sub && <span style={{ fontSize: 12, fontWeight: 600, color: SOFT }}>{sub}</span>}
  </button>;
}
const ideaGrid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 };
/** Opening a form and closing it starts at the top of the screen. */
const toTop = () => { document.querySelector('.setup.story')?.scrollTo(0, 0); };

/** Fixed bills: ideas in groups (or your own); tapping one opens the app's full bill form in the story's look, and
 *  saving it comes back here with it in the list. */
function BillsStep({ onDone, onForm }: { onDone: () => void; onForm: (open: boolean) => void }) {
  const { data: d } = useApp();
  const [open, setOpen] = useState<null | YearOpen>(null);
  useEffect(toTop, [open]);
  useEffect(() => onForm(!!open), [open]);
  if (open) return <SheetHost.Provider value={{ close: () => setOpen(null) }}><ScheduleSheet id={open.id} kind={open.kind} seed={open.seed} /></SheetHost.Provider>;
  if (d.settings.planYear) return <YearBills open={setOpen} onDone={onDone} />;
  const made = d.bills.filter(b => b.kind !== 'Income' && !b.salary);
  const names = new Set(made.map(b => b.name.toLowerCase()));
  const ideas = BILLS.filter(b => !names.has(tr(b.name).toLowerCase()));
  const groups: [BillGroup, string][] = [['home', 'Home'], ['services', 'Services'], ['subs', 'Subscriptions'], ['other', 'Other']];
  return <>
    <Kicker>Fixed bills</Kicker>
    <Big>Any fixed bills?</Big>
    <Sub>Tap one to add its amount and day, or add your own. Pockets reminds you the day before and counts them in your month.</Sub>
    {made.length > 0 && <>
      <Label>Your fixed bills so far</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {made.map(b => <ReadyRow key={b.id} hue={b.hue} icon={b.photo ? <Fill src={b.photo} /> : glyph(BILLS.find(x => tr(x.name).toLowerCase() === b.name.toLowerCase())?.icon || 'pk:receipt')} name={b.name} sub={`${fmt(b.amt)} · day ${b.dueDay}`} onClick={() => setOpen({ id: b.id })} />)}
      </div>
    </>}
    {groups.map(([g, label]) => {
      const list = ideas.filter(b => b.group === g && b.group !== 'year');
      return list.length > 0 && <div key={g}>
        <Label>{label}</Label>
        <div style={ideaGrid}>{list.map(b => <IdeaTile key={b.key} icon={glyph(b.icon)} name={b.name} onClick={() => setOpen({ id: null, kind: b.kind, seed: { name: tr(b.name), cat: b.cat, sub: b.sub } })} />)}</div>
      </div>;
    })}
    <button onClick={() => setOpen({ id: null })} className="pr97" style={{ marginTop: 16, minHeight: 52, borderRadius: 18, border: '1.5px dashed rgba(255,255,255,0.3)', background: 'transparent', color: INK, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>+ Add my own fixed bill</button>
    <Gap />
    <Dock><Btn onClick={onDone}>{made.length ? 'Continue' : 'No fixed bills'}</Btn></Dock>
  </>;
}

/** Month by month, or the whole year: the year plan adds items that fall in some months and amounts that change. */
function PlanStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const year = !!d.settings.planYear;
  const pick = (y: boolean) => setData(x => ({ settings: { ...x.settings, planYear: y || undefined } }));
  const bars = (hs: number[], hi: number[]) => <div aria-hidden="true" style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 44, marginTop: 12 }}>
    {hs.map((h, i) => <i key={i} style={{ flex: 1, height: `${h}%`, borderRadius: 4, background: hi.includes(i) ? MINT : 'rgba(255,255,255,0.22)' }} />)}
  </div>;
  const choice = (y: boolean, title: string, text: string, art: ReactNode) => (
    <button onClick={() => pick(y)} aria-pressed={year === y} className="pr97" style={{ marginTop: 14, padding: 18, borderRadius: 22, border: 0, textAlign: 'left', cursor: 'pointer', color: INK,
      background: year === y ? 'rgba(142,166,255,0.18)' : 'rgba(255,255,255,0.08)', boxShadow: year === y ? `inset 0 0 0 2px ${MINT}` : 'inset 0 0 0 1px rgba(255,255,255,0.07)' }}>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 19, fontWeight: 800 }}>{title}
        <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 99, boxShadow: year === y ? `inset 0 0 0 7px ${MINT}` : 'inset 0 0 0 2px rgba(255,255,255,0.4)' }} /></span>
      <span style={{ display: 'block', marginTop: 6, fontSize: 14, fontWeight: 600, lineHeight: 1.4, color: 'rgba(255,255,255,0.75)' }}>{text}</span>
      {art}
    </button>
  );
  return <>
    <Kicker>Your plan</Kicker>
    <Big>How do you like to plan?</Big>
    <Sub>Both use the same pockets. Only how you set up your bills changes.</Sub>
    {choice(false, 'Month by month', 'Say what you earn each month and share it into pockets. The same every month.', bars(Array(12).fill(60), []))}
    {choice(true, 'The whole year', 'Plan the 12 months at once: the property tax in February, the SOAT in its month, bonuses in June and December. Each month knows what it has.', bars([45, 100, 70, 45, 45, 50, 45, 62, 52, 45, 45, 50], [1, 2, 7]))}
    <Gap />
    <Dock><Btn onClick={onDone}>Continue</Btn></Dock>
  </>;
}

type YearOpen = { id: string | null; kind?: ScheduleKind; seed?: { name: string; cat?: string; sub?: string; when?: 'some' } };
/** The bills step when planning the year: what comes in and goes out in the year, each item with the months it falls in. */
function YearBills({ open, onDone }: { open: (b: YearOpen) => void; onDone: () => void }) {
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
        return <i key={i} style={{ flex: 1, borderRadius: 9, height: b.amts && on ? Math.max(5, 16 * b.amts[i] / max) : 5, background: on ? MINT : 'rgba(255,255,255,0.14)' }} />; })}
    </span>;
  };
  const row = (b: Bill) => (
    <button key={b.id} onClick={() => open({ id: b.id })} className="pr97" style={{ padding: '13px 14px', borderRadius: 18, border: 0, background: 'rgba(255,255,255,0.08)', color: INK, cursor: 'pointer', textAlign: 'left', display: 'flex', flexDirection: 'column' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 16, fontWeight: 700 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span><span>{fmt(b.salary ? typed : b.amts ? yearAmt(b) : b.amt)}</span></span>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, fontWeight: 600, color: SOFT, marginTop: 2 }}>
        <span>{b.amts ? 'Changes every month · in the year' : whenText(b)}</span>
        {lumpy(b) && d.goals.some(g => g.bill === b.id) && <span style={{ fontSize: 12, fontWeight: 700, padding: '1px 8px', borderRadius: 99, background: 'rgba(95,209,143,0.16)', color: '#7fe0a6' }}>Saving</span>}
      </span>
      {strip(b)}
    </button>
  );
  const ideas = BILLS.filter(b => !names.has(tr(b.name).toLowerCase()) && (b.group === 'year' || b.group === 'home' || b.group === 'services'));
  return <>
    <Kicker>Your year</Kicker>
    <Big>Your year, month by month</Big>
    <Sub>Add what comes in and what goes out, and in which months.</Sub>
    <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
      {([['In this year', inYear], ['Out this year', outYear]] as const).map(([l, v]) => <div key={l} style={{ flex: 1, padding: '12px 14px', borderRadius: 18, background: 'rgba(255,255,255,0.08)' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: SOFT }}>{l}</div><b style={{ fontSize: 19, letterSpacing: '-0.02em' }}>{fmt(v)}</b></div>)}
    </div>
    <Label>Income</Label>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!salaried && typed > 0 && <div style={{ padding: '13px 14px', borderRadius: 18, background: 'rgba(255,255,255,0.08)' }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700 }}><span>Your monthly income</span><span>{fmt(typed)}</span></span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: SOFT }}>Every month</span>
      </div>}
      {incomes.map(row)}
      <button onClick={() => open({ id: null, kind: 'Income', seed: { name: '', when: 'some' } })} className="pr97" style={addBtn}>+ Add income, like a bonus (prima)</button>
    </div>
    <Label>What goes out</Label>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {out.map(row)}
      <button onClick={() => open({ id: null })} className="pr97" style={addBtn}>+ Add my own</button>
    </div>
    {ideas.length > 0 && <>
      <Label>Ideas</Label>
      <div style={ideaGrid}>{ideas.map(b => <IdeaTile key={b.key} icon={glyph(b.icon)} name={b.name} sub={b.group === 'year' ? 'Once a year' : undefined} onClick={() => open({ id: null, kind: b.kind, seed: { name: tr(b.name), cat: b.cat, sub: b.sub, when: b.group === 'year' ? 'some' : undefined } })} />)}</div>
    </>}
    <Gap />
    <Dock><Btn onClick={onDone}>Continue</Btn></Dock>
  </>;
}
const addBtn: CSSProperties = { minHeight: 50, borderRadius: 18, border: '1.5px dashed rgba(255,255,255,0.3)', background: 'transparent', color: '#a9bbff', fontSize: 15, fontWeight: 700, cursor: 'pointer' };

/** Pockets: what you spend on each month. Pick an idea or make your own; each opens the app's full new-pocket steps in
 *  the story's look (name and icon, how often, how much, this month), and saving it comes back here for the next one. */
function PocketsStep({ onDone, onForm }: { onDone: () => void; onForm: (open: boolean) => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month;
  const [open, setOpen] = useState<null | { id: string | null; seed?: { name: string; emoji: string; monthly?: number } }>(null);
  useEffect(toTop, [open]);
  useEffect(() => onForm(!!open), [open]);
  if (open) return <SheetHost.Provider value={{ close: () => setOpen(null) }}><EditPocketSheet id={open.id} seed={open.seed} /></SheetHost.Provider>;
  const monthOf = (p: Pocket) => num(p.weeklyStr) * periodsInMonth(p, weeks);
  const names = new Set(d.pockets.map(p => p.name.toLowerCase()));
  const ideas = suggestPockets(income).filter(p => !names.has(p.name.toLowerCase()));
  const bills = d.bills.filter(b => b.kind !== 'Income' && !b.notMine).reduce((a, b) => a + yearAmt(b) / 12, 0);
  const free = income - bills - d.pockets.reduce((a, p) => a + monthOf(p), 0);
  return <>
    <Kicker>Your pockets</Kicker>
    <Big>What do you spend on each month?</Big>
    <Sub>Tap one to set it up step by step, or create your own. Then come back here for the next one.</Sub>
    {d.pockets.length > 0 && <>
      <Label>Your pockets so far</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {d.pockets.map(p => <ReadyRow key={p.id} hue={p.hue} icon={<>{glyph(p.emoji || 'pk:pocket')}<Fill src={p.photo} /></>} name={p.name} sub={`${fmt(monthOf(p))} a month`} onClick={() => setOpen({ id: p.id })} />)}
      </div>
    </>}
    <Label>Ideas</Label>
    <div style={ideaGrid}>
      {ideas.map(p => <IdeaTile key={p.key} icon={glyph(p.emoji)} name={p.name} sub={p.monthly > 0 ? `${fmt(p.monthly)} a month` : undefined} onClick={() => setOpen({ id: null, seed: { name: p.name, emoji: p.emoji, monthly: p.monthly || undefined } })} />)}
      <IdeaTile own icon="+" name="Create my own" onClick={() => setOpen({ id: null, seed: { name: '', emoji: 'pk:pocket' } })} />
    </div>
    {income > 0 && <div role="status" style={{ marginTop: 16, minHeight: 44, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px', textAlign: 'center', fontSize: 14, fontWeight: 700, background: free < 0 ? 'rgba(239,138,138,0.16)' : 'rgba(142,166,255,0.14)', color: free < 0 ? RED : MINT }}>
      {free < 0 ? `Over your income by ${fmt(-free)} a month` : `Left free each month: ${fmt(free)}`}
    </div>}
    <Gap />
    {!d.pockets.length && <span style={{ textAlign: 'center', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>Create at least one pocket to continue.</span>}
    <Dock><Btn onClick={onDone} disabled={!d.pockets.length}>Continue</Btn></Dock>
  </>;
}

/** Folders and hashtags: the folders your spending goes in (tap one to see what's inside, add or take things out), then
 *  the hashtags you'll use. Changes save as you go. */
function CatsStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const [openF, setOpenF] = useState<string | null>(null);
  const tags = [...TAG_IDEAS.map(t => cleanTag(tr(t))), ...d.tags].filter((t, i, a) => t && a.indexOf(t) === i);
  const flipTag = (t: string) => setData(x => x.tags.includes(t) ? (tagUses(x, t) ? {} : { tags: x.tags.filter(y => y !== t) }) : { tags: [...x.tags, t] });
  const dropSub = (f: string, n: string) => setData(x => ({ cats: x.cats.map(k => (k.name === f ? { ...k, subs: k.subs.filter(y => y !== n) } : k)) }));
  return <>
    <Kicker>Organize your spending</Kicker>
    <Big>Where does your money go?</Big>
    <Sub>Each expense goes in a folder, like Groceries › Supermarket. Pockets say where the money comes from; folders say what it was.</Sub>
    <Label>Folders</Label>
    {d.cats.map(k => {
      const isOpen = openF === k.name;
      return (
        <div key={k.name} style={{ marginTop: 8, padding: '10px 12px', borderRadius: 18, background: 'rgba(255,255,255,0.07)' }}>
          <button onClick={() => setOpenF(isOpen ? null : k.name)} aria-expanded={isOpen} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', color: 'inherit', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
            <FolderIcon hue={catHue(k.name)} name={k.name} size={32} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800 }}>{k.name}</span>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: SOFT }}>{k.subs.length ? `${k.subs.length} inside` : ''}</span>
          </button>
          {isOpen && <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {k.subs.map(n => <Chip key={n} on onClick={() => dropSub(k.name, n)}>{n}</Chip>)}
            </div>
            <OwnName placeholder={`Add inside ${k.name}`} label={`New in ${k.name}`} onAdd={n => setData(x => addCat(x, k.name, n))} />
            <button onClick={() => { setData(x => ({ cats: x.cats.filter(y => y.name !== k.name) })); setOpenF(null); }} style={{ marginTop: 8, border: 0, background: 'transparent', color: SOFT, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 }}>Remove this folder</button>
          </>}
        </div>
      );
    })}
    <OwnName placeholder="A folder of your own" label="New folder" onAdd={n => setData(x => addCat(x, n))} />
    <Label>Hashtags</Label>
    <span style={{ margin: '0 2px 10px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,0.75)' }}>A category says what you bought; a hashtag says who with or what for, like everything from one trip. An expense can have several.</span>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {tags.map(t => <Chip key={t} on={d.tags.includes(t)} onClick={() => flipTag(t)}><span translate="no">{`#${t}`}</span></Chip>)}
    </div>
    <OwnName placeholder="#your-own" label="New hashtag" onAdd={n => { const t = cleanTag(n); if (t) setData(x => (x.tags.includes(t) ? {} : { tags: [...x.tags, t] })); }} />
    <Gap />
    <Dock><Btn onClick={onDone}>Continue</Btn></Dock>
  </>;
}

/** The income as one bar, like the month plan's last step: a slice per pocket, the fixed bills, and what's not in a pocket yet. */
function SplitStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month, days = daysInMonth(weeks);
  const bills = d.bills.filter(b => b.kind !== 'Income' && !b.notMine).reduce((a, b) => a + yearAmt(b) / 12, 0);
  const [month, setMonth] = useState<Record<string, number>>(() => Object.fromEntries(d.pockets.map(p => [p.id, num(p.weeklyStr) * periodsInMonth(p, weeks)])));
  if (!income || !d.pockets.length) return <>
    <Kicker>Last step</Kicker>
    <Big>Your split</Big>
    <Sub>{!income ? 'Add your monthly income to see how it splits into your pockets. You can do it later in the Budget tab.' : 'Add a pocket to see how your income splits. You can do it later in the Budget tab.'}</Sub>
    <Gap />
    <Btn onClick={onDone}>Continue</Btn>
  </>;
  const free = income - bills - Object.values(month).reduce((a, m) => a + m, 0);
  const max = Math.max(income, ...Object.values(month));
  const seg = (w: number, color: string, k: string) => w > 0 ? <div key={k} style={{ flexGrow: w, flexBasis: 0, minWidth: 4, background: color, borderRadius: 8, transition: 'flex-grow .2s' }} /> : null;
  const save = () => {
    setData(x => ({ pockets: x.pockets.map(p => (p.id in month ? { ...p, weeklyStr: String(weeklyOf(month[p.id], periodsInMonth(p, weeks))), perMonth: p.period === 'month' ? undefined : true } : p)) }));
    onDone();
  };
  return <>
    <Kicker>Last step</Kicker>
    <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 6 }}>{`Share out your ${fmt(income)}`}</span>
    {bills > 0 && <span style={{ fontSize: 13, fontWeight: 600, color: SOFT, marginTop: 4 }}>{`${fmt(bills)} goes to your fixed bills`}</span>}
    <div style={{ display: 'flex', gap: 3, height: 22, marginTop: 14 }} aria-hidden="true">
      {seg(bills, 'rgba(255,255,255,0.45)', 'b')}{d.pockets.map(p => seg(month[p.id] ?? 0, hueColor(p.hue), p.id))}{seg(Math.max(0, free), 'rgba(255,255,255,0.12)', 'f')}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
      {d.pockets.map(p => {
        const m = month[p.id] ?? 0, per = periodsInMonth(p, weeks);
        const note = p.period === 'month' ? 'For the whole month' : p.period === 'half' ? `${fmt(weeklyOf(m, per))} every 15 days` : `${fmt(weeklyOf(m, per))} a week`;
        return <Slide key={p.id} name={p.name} note={note} color={hueColor(p.hue)} value={m} max={max} step={sliderStep()} days={days} onChange={n => setMonth(x => ({ ...x, [p.id]: n }))} />;
      })}
    </div>
    <div role="status" style={{ marginTop: 12, minHeight: 44, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px', textAlign: 'center', fontSize: 14, fontWeight: 700,
      background: free < -0.004 ? 'rgba(239,138,138,0.16)' : 'rgba(142,166,255,0.14)', color: free < -0.004 ? RED : MINT }}>
      {free < -0.004 ? `${fmt(-free)} more than comes in` : free > 0.004 ? `Left to save: ${fmt(free)}` : 'All your income has a pocket ✓'}
    </div>
    <Gap />
    <Dock><Btn onClick={save}>Looks good</Btn></Dock>
  </>;
}

/** Last touches: two twin tiles. Reminders (on by default) asks the phone's permission on Continue; Face ID turns on
 *  when its tile is tapped, since the phone only asks for your face right after a tap. Approved mock: mocks/ultimos-toques-3. */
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
      background: on && can ? 'rgba(142,166,255,0.16)' : 'rgba(255,255,255,0.07)', boxShadow: on && can ? `inset 0 0 0 2px ${MINT}` : 'inset 0 0 0 1px rgba(255,255,255,0.12)', transition: 'background .25s, box-shadow .25s' }}>
      <span aria-hidden="true" style={{ width: 60, height: 60, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, background: on && can ? MINT : 'rgba(255,255,255,0.09)', color: on && can ? DEEP : 'rgba(255,255,255,0.8)', transition: 'background .25s, color .25s' }}>{glyph(icon)}</span>
      <b style={{ fontSize: 16.5, marginTop: 14 }}>{title}</b>
      <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'rgba(255,255,255,0.74)', marginTop: 6, minHeight: 54 }}>{can ? text : reason}</span>
      <span aria-hidden="true" style={{ marginTop: 14, width: '100%', height: 96, borderRadius: 18, background: 'rgba(0,0,0,0.24)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px 12px', boxSizing: 'border-box', fontSize: 12, fontWeight: 700, lineHeight: 1.4 }}>{example}</span>
      <span style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: on && can ? MINT : 'rgba(255,255,255,0.62)' }}>
        <span aria-hidden="true" style={{ width: 46, height: 28, borderRadius: 14, background: on && can ? MINT : 'rgba(255,255,255,0.22)', position: 'relative', transition: 'background .25s' }}>
          <span style={{ position: 'absolute', left: 3, top: 3, width: 22, height: 22, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.3)', transform: on && can ? 'translateX(18px)' : 'none', transition: 'transform .25s cubic-bezier(.23,1,.32,1)' }} />
        </span>
        {on && can ? 'Turned on' : 'Turned off'}
      </span>
    </button>;
  return <>
    <Gap />
    <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, color: MINT, background: 'linear-gradient(160deg, rgba(142,166,255,0.35), rgba(142,166,255,0.08))', boxShadow: 'inset 0 0 0 1px rgba(142,166,255,0.4)' }}>{glyph('pk:sparkle')}</span>
      <span style={{ fontSize: 31, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.1, marginTop: 20 }}>Last touches</span>
      <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.5, color: 'rgba(255,255,255,0.78)', marginTop: 10, maxWidth: 300 }}>Two things that make your Pockets more useful and safer.</span>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 30 }}>
      {tile(push, pushCan, () => setPush(v => !v), 'pk:bell', 'Reminders', 'We remind you the day before each bill.',
        <><span style={{ width: 26, height: 26, borderRadius: 8, background: '#fff', color: '#2f4fe0', fontWeight: 900, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>p</span><span>Netflix is tomorrow<br />{fmt(44900)}</span></>)}
      {tile(lock, lockCan, flipLock, 'pk:faceid', 'Face ID', 'Only you open the app and see your money.',
        <><span style={{ fontSize: 22, display: 'flex', color: 'rgba(255,255,255,0.85)' }}>{glyph('pk:lock')}</span><span>Opens with<br />your face</span></>)}
    </div>
    <span style={{ textAlign: 'center', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.62)', marginTop: 24 }}>You can change this anytime in your profile.</span>
    <Gap />
    <Dock><Btn onClick={go} disabled={busy}>Continue</Btn></Dock>
  </>;
}

/** Profile → start over: erases this phone's data (and the cloud copy, once it syncs) and runs the setup again. */
export function StartOverButton() {
  const [ask, setAsk] = useState(false);
  const go = () => {
    const d = getData();
    const e = emptyData(d);
    replaceData({ ...e, settings: { ...e.settings, setupStep: 'hello', tourSeen: true } });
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

/** The end, like a Wrapped card: the coin pops in, what you can spend counts up, and what you set up in three cards. */
function Done({ name, onFinish, onTour }: { name: string; onFinish: () => void; onTour: () => void }) {
  const { data: d } = useApp();
  // Pockets by the week: what this week holds; any other period: the whole month (a weekly sum would mix periods).
  const weekly = d.pockets.every(p => !p.period || p.period === 'week'), c = ctxOf();
  const total = weekly ? d.pockets.reduce((a, p) => a + num(p.weeklyStr), 0) : d.pockets.reduce((a, p) => a + monthPlanOf(p, c), 0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!total || matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(total); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setShown(Math.round(total * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total]);
  const bills = d.bills.filter(b => b.kind !== 'Income').length;
  return <>
    <img className="mc-cal" src="./pockets-mark-dark.svg" alt="" width={84} height={84} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
    <span style={{ height: 10 }} />
    <Big>{name ? `You're all set, ${name}` : "You're all set"}</Big>
    {total > 0 ? <>
      <Sub>{weekly ? 'This week you can spend' : `In ${monthName(c.month)} you can spend`}</Sub>
      <div className="mc-month" style={{ marginTop: 4, fontSize: 'clamp(44px, 13vw, 64px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, color: MINT, fontVariantNumeric: 'tabular-nums' }}>{fmt(shown)}</div>
    </> : <Sub>You can add accounts, income and pockets anytime from their tabs.</Sub>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 22 }}>
      {([['Your accounts', d.accounts.length], ['Your pockets', d.pockets.length], ['Fixed bills', bills]] as const).map(([label, n], i) => (
        <div key={label} className="mc-cal" style={{ animationDelay: `${0.25 + i * 0.08}s`, padding: '14px 14px 12px', borderRadius: 20, background: 'rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.25, color: 'rgba(255,255,255,0.7)' }}>{label}</span>
          <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}>{String(n)}</span>
        </div>
      ))}
    </div>
    {total > 0 && <Sub>Every expense comes out of a pocket. When a pocket runs out, Pockets helps you move money from another one.</Sub>}
    <button onClick={onTour} className="pr97" style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, border: 0, background: 'rgba(255,255,255,0.1)', color: INK, cursor: 'pointer', textAlign: 'left' }}>
      <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 999, background: MINT, color: DEEP, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z" /></svg></span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><b style={{ fontSize: 15 }}>Show me how it works</b><span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>8 cards, under a minute</span></span>
    </button>
    <Gap />
    <Btn onClick={onFinish}>Go to POCKETS</Btn>
  </>;
}
