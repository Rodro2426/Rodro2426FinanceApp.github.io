// First-time setup after creating an account (or starting from scratch), told like the month plan (MonthChange.tsx):
// one question per screen, each with its own colour, progress bars on top and big buttons, and a 0.38 s slide between
// screens. Always dark, whatever the app's theme. Approved mock: mocks/inicio-historia. Every step saves as you go.
import { refreshUsdRate } from '../lib/invest';
import { COUNTRIES, CURRENCIES, TOP_COUNTRIES, countryFor, type Country } from '../lib/currency';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { closeSheet, flash, getData, replaceData, setData, setUI, useApp } from '../lib/store';
import type { Data } from '../lib/types';
import { emptyData } from '../lib/seed';
import { pickPhoto } from '../lib/photo';
import { findLogo, siteHost } from '../lib/logo';
import { ctxOf, fmt, monthPlanOf, num, periodsInMonth, sliderStep } from '../lib/derive';
import { daysInMonth, monthName } from '../lib/dates';
import { BILLS, bankLogo, banksFor, leftFree, makeAccount, makeBills, makeCard, makeIncome, makePockets, suggestPockets, weeklyOf, type BillPick, type PocketPick } from '../lib/setup';
import { MoneyInput } from '../ui/MoneyInput';
import { glyph } from '../ui/PocketIcons';
import { tr } from '../lib/i18n';
import { Big, Btn, Kicker, Slide } from './MonthChange';

type Step = 'hello' | 'currency' | 'account' | 'card' | 'income' | 'bills' | 'pockets' | 'split' | 'done';
const STEPS: Step[] = ['hello', 'currency', 'account', 'card', 'income', 'bills', 'pockets', 'split', 'done'];

const INK = '#f2efea', SOFT = '#a9a49e', MINT = '#8ea6ff', DEEP = '#0b1440', RED = '#ef8a8a';
const COBALT = 'radial-gradient(120% 80% at 20% 10%, #2f4fe0 0%, #0b1440 55%, #070b1a 100%)';
const PURPLE = 'radial-gradient(120% 80% at 80% 15%, #7a68b8 0%, #2a2346 55%, #070b1a 100%)';
// Each question has its own colour, like the month plan's slides.
const SLIDE_BG: Record<Step, string> = {
  hello: COBALT,
  currency: 'radial-gradient(120% 70% at 50% 30%, #1a2a6e 0%, #070b1a 70%)',
  account: 'radial-gradient(120% 70% at 30% 15%, #1d5a45 0%, #0f2a22 50%, #070b1a 100%)',
  card: 'radial-gradient(120% 70% at 30% 15%, #6b3434 0%, #2a1616 50%, #070b1a 100%)',
  income: PURPLE,
  bills: 'radial-gradient(120% 70% at 70% 10%, #6b5a2a 0%, #2a2414 50%, #070b1a 100%)',
  pockets: 'radial-gradient(120% 80% at 20% 15%, #7a68b8 0%, #2a2346 55%, #070b1a 100%)',
  split: 'radial-gradient(120% 70% at 85% 0%, #2f4fe0 0%, #0b1440 50%, #070b1a 100%)',
  done: COBALT
};
const hueColor = (h: number) => `oklch(0.78 0.11 ${h})`;

export default function Setup() {
  const { data: d } = useApp();
  const [step, setStep] = useState<Step>(() => { const s = getData().settings.setupStep as Step | undefined; return s && STEPS.includes(s) ? s : 'hello'; });
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { setData(x => (x.settings.setupStep === step ? {} : { settings: { ...x.settings, setupStep: step } })); }, [step]);

  const go = (to: Step) => { setStep(to); scroller.current?.scrollTo(0, 0); };
  const next = () => go(STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(step) + 1)]);
  // What the data looked like when each step opened: going back to a step puts that back, so what the step saved is undone.
  const before = useRef<Partial<Record<Step, Data>>>({});
  useEffect(() => { before.current[step] = getData(); }, [step]);
  const prev = STEPS[STEPS.indexOf(step) - 1];
  const back = () => {
    const snap = prev && before.current[prev];
    if (!snap) return;
    replaceData({ ...snap, settings: { ...getData().settings, ...snap.settings, setupStep: prev } });
    go(prev);
  };
  // Pockets set up by the month: Home's cards open on the month instead of the week.
  const finish = () => { setData(x => ({ settings: { ...x.settings, setupStep: undefined, ...(x.pockets.length && x.pockets.every(p => p.period === 'month') ? { homeFaces: { safe: 2, pockets: 2 } } : {}) } })); setUI({ setup: false, tab: 'home' }); flash('Your Pockets is ready'); };
  // Leave setup right away: what earlier steps saved stays, the rest can be set up later in Budget and Accounts.
  const skipAll = () => { setData(x => ({ settings: { ...x.settings, setupStep: undefined } })); setUI({ setup: false, tab: 'home' }); };

  const name = d.settings.name && d.settings.name !== 'there' ? d.settings.name : '';
  // The bars count the questions, not the welcome or the end.
  const qs = STEPS.slice(1, -1), at = qs.indexOf(step as Step);
  // Back only while this visit remembers what the earlier step looked like (not after the app was reopened).
  const canBack = !!(prev && before.current[prev]);
  const asking = step !== 'hello' && step !== 'done';
  return (
    <div ref={scroller} className="noscroll setup story" role="dialog" aria-label="Set up Pockets" style={{ position: 'absolute', inset: 0, zIndex: 85, overflowY: 'auto', overflowX: 'hidden', background: '#070b1a', color: INK }}>
      {/* Every slide starts from the cobalt of the iPhone's status bar above it and blends into its own colour. */}
      <div style={{ minHeight: '100%', background: `linear-gradient(#2f4fe0 0, rgba(47,79,224,0) 260px), ${SLIDE_BG[step]}` }}>
        <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100dvh', boxSizing: 'border-box', padding: 'calc(var(--top) + 12px) 18px calc(var(--tb, 0px) + 24px)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {asking && <div style={{ display: 'flex', gap: 6, padding: '0 2px' }} aria-label={`Step ${at + 1} of ${qs.length}`}>
              {qs.map((s, i) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}><div className="mc-fill" style={{ height: '100%', background: '#fff', transform: `scaleX(${i <= at ? 1 : 0})` }} /></div>)}
            </div>}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
              {canBack && step !== 'hello' ? <button onClick={back} aria-label="Back" style={iconBtn}>‹</button> : <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.16em', color: 'rgba(255,255,255,0.85)' }}>POCKETS</span>}
              <span style={{ flex: 1 }} />
              {asking && <button onClick={next} style={{ ...iconBtn, width: 'auto', padding: '0 14px', fontSize: 14, fontWeight: 700 }}>Skip</button>}
              {step !== 'done' && <button onClick={skipAll} aria-label="Skip setup, I'll do it later" style={iconBtn}>×</button>}
            </div>
          </div>
          <div key={step} className="mc-step" style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingTop: 18 }}>
            {step === 'hello' && <Hello name={name} onStart={next} onSkip={skipAll} />}
            {step === 'currency' && <CurrencyStep onDone={next} />}
            {step === 'account' && <AccountStep onDone={next} />}
            {step === 'card' && <CardStep onDone={next} />}
            {step === 'income' && <IncomeStep onDone={next} />}
            {step === 'bills' && <BillsStep onDone={next} />}
            {step === 'pockets' && <PocketsStep onDone={next} />}
            {step === 'split' && <SplitStep onDone={next} />}
            {step === 'done' && <Done name={name} onFinish={finish} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Pieces ---------------- */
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
function Hello({ name, onStart, onSkip }: { name: string; onStart: () => void; onSkip: () => void }) {
  return <>
    <span style={{ flex: 1, minHeight: 24 }} />
    <img className="mc-cal" src="./pockets-mark-dark.svg" alt="" width={96} height={96} style={{ alignSelf: 'flex-start' }} />
    <span style={{ marginTop: 22 }}><Kicker>Welcome to POCKETS</Kicker></span>
    <div className="mc-month" style={{ fontSize: 'clamp(48px, 15vw, 72px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, marginTop: 6 }}>{name ? `Hi, ${name}` : 'Hi there'}</div>
    <Sub>Let's set up your money in 2 minutes: your bank, your income and your pockets. You can skip anything and change it later.</Sub>
    <Gap />
    <Btn onClick={onStart}>Let's start</Btn>
    <button onClick={onSkip} style={{ alignSelf: 'center', marginTop: 8, minHeight: 44, padding: '0 16px', border: 0, background: 'transparent', color: SOFT, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Skip setup, I'll do it later</button>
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
  const [rows, setRows] = useState<Row[]>([]);
  const nextId = useRef(1);
  const row = (bank: string, name = bank): Row => ({ id: nextId.current++, bank, name, bal: '' });
  const own = (n: string) => !banks.some(b => b.name === n);
  const upd = (id: number, patch: Partial<Row>) => setRows(x => x.map(y => (y.id === id ? { ...y, ...patch } : y)));
  const has = (n: string) => rows.some(r => r.bank === n);
  const toggle = (n: string) => setRows(r => (has(n) ? r.filter(x => x.bank !== n) : [...r, row(n)]));
  const another = (bank: string) => setRows(r => { const k = r.filter(x => x.bank === bank).length + 1, at = r.map(x => x.bank).lastIndexOf(bank); return [...r.slice(0, at + 1), row(bank, `${bank} ${k}`), ...r.slice(at + 1)]; });
  const logoOf = (bank: string) => (bank === 'Cash' ? null : own(bank) ? rows.find(r => r.bank === bank)?.photo ?? null : bankLogo(bank, country.id));
  const save = () => {
    const ok = rows.filter(r => r.name.trim());
    // One after another, so each new account gets the next colour. Every account at a bank gets that bank's logo.
    if (ok.length) setData(x => ({ accounts: ok.reduce((acc, r) => [...acc, makeAccount({ ...x, accounts: acc }, r.name, num(r.bal), logoOf(r.bank), country.id)], x.accounts) }));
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
          <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere' }}>{n}</span>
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
  const [yes, setYes] = useState<boolean | null>(null);
  const empty = { name: '', limit: '', owed: '', cut: '', pay: '' };
  const [f, setF] = useState(empty);
  // Cards added in this step (they're saved right away, so "Add another" can follow).
  const [added, setAdded] = useState<string[]>([]);
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const add = () => {
    if (!f.name.trim()) return;
    setData(x => ({ accounts: [...x.accounts, makeCard(x, f.name, num(f.owed), num(f.limit), num(f.cut), num(f.pay))] }));
    setAdded(a => [...a, f.name.trim()]); setF(empty);
  };
  const save = () => { if (yes) add(); onDone(); };
  const nameBox = useRef<HTMLInputElement>(null);
  const day = (k: 'cut' | 'pay', label: string, ph: string) => (
    <label style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', margin: '0 2px 6px', fontSize: 13, color: SOFT }}>{label}</span>
      <input inputMode="numeric" value={f[k]} placeholder={ph} aria-label={label} onChange={e => set(k)(e.target.value.replace(/\D/g, '').slice(0, 2))} style={field} /></label>
  );
  return <>
    <Kicker>Credit cards</Kicker>
    <Big>Do you have a credit card?</Big>
    <Sub>Pockets keeps track of what you owe on each card and reminds you before the pay-by day.</Sub>
    {/* The card itself, filling in as you type. */}
    <div className="mc-cal" aria-hidden="true" style={{ marginTop: 20, aspectRatio: '1.586', maxWidth: 320, width: '100%', alignSelf: 'center', borderRadius: 20, padding: 18, boxSizing: 'border-box', background: 'linear-gradient(135deg, #c94f4f 0%, #6b3434 55%, #2a1616 100%)', boxShadow: '0 18px 40px rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column' }}>
      <span style={{ width: 38, height: 28, borderRadius: 6, background: 'linear-gradient(135deg, #f2c76e, #b8913f)' }} />
      <span style={{ flex: 1 }} />
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name.trim() || added[added.length - 1] || 'Visa'}</span>
      <span style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{num(f.limit) > 0 ? fmt(num(f.limit)) : '•••• •••• •••• 4242'}</span>
    </div>
    {!added.length && <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
      <Chip on={yes === true} onClick={() => { setYes(true); setTimeout(() => nameBox.current?.focus(), 50); }}>Yes</Chip>
      <Chip on={yes === false} onClick={() => setYes(false)}>No</Chip>
    </div>}
    {added.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>{added.map((n, k) => <Chip key={k} on onClick={() => {}}>{`✓ ${n}`}</Chip>)}</div>}
    {yes && <>
      <Label>{added.length ? 'Another card' : 'Card name'}</Label>
      <input ref={nameBox} value={f.name} onChange={e => set('name')(e.target.value)} placeholder="Visa Davivienda" aria-label="Card name" enterKeyHint="next" style={{ ...field, scrollMarginBottom: 120 }} />
      <Label>Credit limit</Label>
      <Money value={f.limit} onChange={set('limit')} label="Credit limit" />
      <Label>What you owe today</Label>
      <Money value={f.owed} onChange={set('owed')} label="What you owe today" />
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>{day('cut', 'Cutoff day', '25')}{day('pay', 'Pay-by day', '10')}</div>
      <Btn ghost onClick={add} disabled={!f.name.trim()} style={{ marginTop: 16 }}>Add and add another</Btn>
    </>}
    <Gap />
    {/* Not docked: on the phone a docked button sat over the card's fields and the keyboard. */}
    <Btn onClick={save} disabled={yes === null} style={{ marginTop: 20 }}>{added.length && !f.name.trim() ? 'Done with cards' : 'Continue'}</Btn>
  </>;
}

function IncomeStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const own = d.accounts.filter(a => a.type !== 'card' && !a.notMine);
  const [amt, setAmt] = useState(num(d.incomeStr) ? d.incomeStr : '');
  const [pay, setPay] = useState<'month' | 'half'>('month');
  const [day, setDay] = useState('30');
  const [acct, setAcct] = useState(own[0]?.id ?? '');
  const save = () => {
    const made = makeIncome(num(amt), pay, num(day), acct);
    setData(x => ({ incomeStr: made.incomeStr, bills: [...x.bills, ...(acct ? made.bills : [])] }));
    onDone();
  };
  return <>
    <Kicker>Your income</Kicker>
    <Big>How much do you earn a month?</Big>
    <Sub>What arrives each month after deductions. Pockets splits it into your pockets.</Sub>
    <div style={{ marginTop: 20 }}><Money big value={amt} onChange={setAmt} label="Monthly income" /></div>
    <Label>How you're paid</Label>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <Chip on={pay === 'month'} onClick={() => setPay('month')}>Once a month</Chip>
      <Chip on={pay === 'half'} onClick={() => setPay('half')}>Quincena (15 and 30)</Chip>
    </div>
    {pay === 'month' && <><Label>Payday</Label><input inputMode="numeric" value={day} onChange={e => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Payday" style={{ ...field, width: 110 }} /></>}
    {own.length > 1 && <><Label>It arrives in</Label><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{own.map(a => <Chip key={a.id} on={acct === a.id} onClick={() => setAcct(a.id)} icon={<Logo src={a.photo ?? null} name={a.name} />}>{a.name}</Chip>)}</div></>}
    {!own.length && <Sub>Add a bank account first to have your pay arrive on its own. The amount is still used for your pockets.</Sub>}
    <Gap />
    <Dock><Btn onClick={save} disabled={!(num(amt) > 0)}>Continue</Btn></Dock>
  </>;
}

function BillsStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const [picks, setPicks] = useState<BillPick[]>(() => BILLS.map(b => ({ ...b, on: false, amt: 0, day: 5 })));
  const upd = (key: string, patch: Partial<BillPick>) => setPicks(p => p.map(x => (x.key === key ? { ...x, ...patch } : x)));
  const acct = (d.accounts.find(a => a.type === 'bank' && !a.notMine) ?? d.accounts.find(a => !a.notMine))?.id ?? '';
  const save = () => { const bs = makeBills(picks, acct); if (bs.length) setData(x => ({ bills: [...x.bills, ...bs] })); onDone(); };
  return <>
    <Kicker>Fixed bills</Kicker>
    <Big>Any fixed bills?</Big>
    <Sub>Rent, services and subscriptions. Pockets reminds you the day before and counts them in your month.</Sub>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
      {picks.map(b => <Chip key={b.key} on={b.on} onClick={() => upd(b.key, { on: !b.on })}>{b.name}</Chip>)}
    </div>
    <OwnName placeholder="Another bill" label="Your own bill name" onAdd={n => setPicks(p => [...p, { key: 'own:' + n + p.length, name: n, kind: 'Bill', cat: 'Home', sub: 'Utilities', on: true, amt: 0, day: 5 }])} />
    {picks.some(b => b.on) && <Label>Amount and day of the month</Label>}
    {picks.filter(b => b.on).map(b => (
      <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
        <div style={{ width: '42%' }}><Money value={b.amt ? String(b.amt) : ''} onChange={v => upd(b.key, { amt: num(v) })} label={`Amount of ${b.name}`} /></div>
        <input inputMode="numeric" value={String(b.day)} onChange={e => upd(b.key, { day: num(e.target.value.replace(/\D/g, '').slice(0, 2)) })} aria-label={`Day of ${b.name}`} style={{ ...field, width: 64, textAlign: 'center', padding: '14px 6px' }} />
      </div>
    ))}
    <Gap />
    <Dock><Btn onClick={save}>{picks.some(b => b.on && b.amt > 0) ? 'Continue' : 'No fixed bills'}</Btn></Dock>
  </>;
}

function PocketsStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month;
  const [picks, setPicks] = useState<PocketPick[]>(() => suggestPockets(income));
  const [onlyMonth, setOnlyMonth] = useState(false);
  const free = leftFree(income, picks, d.bills.filter(b => b.kind !== 'Income').map(b => ({ on: true, amt: b.amt })));
  const upd = (key: string, patch: Partial<PocketPick>) => setPicks(p => p.map(x => (x.key === key ? { ...x, ...patch } : x)));
  const save = () => { const ps = makePockets(picks, periodsInMonth({}, weeks), onlyMonth); if (ps.length) setData(x => ({ pockets: [...x.pockets, ...ps] })); onDone(); };
  return <>
    <Kicker>Your pockets</Kicker>
    <Big>What do you spend on each month?</Big>
    <Sub>Money for each kind of spending. Type what you spend on each one a month. We suggested amounts from your income.</Sub>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
      {picks.map(p => <Chip key={p.key} on={p.on} onClick={() => upd(p.key, { on: !p.on })} icon={<span style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>{glyph(p.emoji)}</span>}>{p.name}</Chip>)}
    </div>
    <OwnName placeholder="Your own pocket" label="Your own pocket name" onAdd={n => setPicks(p => [...p, { key: 'own:' + n + p.length, name: n, emoji: 'pk:pocket', share: 0, on: true, monthly: 0 }])} />
    <Label>How you want to follow them</Label>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <Chip on={!onlyMonth} onClick={() => setOnlyMonth(false)}>Week by week</Chip>
      <Chip on={onlyMonth} onClick={() => setOnlyMonth(true)}>Just the month</Chip>
    </div>
    <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.4, color: SOFT }}>{onlyMonth ? 'One amount per pocket for the whole month. It starts over on the 1st.' : 'Each pocket gets a weekly budget that starts over every Monday.'}</div>
    {picks.some(p => p.on) && <Label>Each month</Label>}
    {picks.filter(p => p.on).map(p => (
      <div key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <span style={{ width: 28, display: 'inline-flex', justifyContent: 'center', fontSize: 20 }}>{glyph(p.emoji)}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
        <div style={{ width: '48%' }}><Money value={p.monthly ? String(p.monthly) : ''} onChange={v => upd(p.key, { monthly: num(v) })} label={`Monthly budget for ${p.name}`} /></div>
      </div>
    ))}
    {income > 0 && <div role="status" style={{ marginTop: 16, minHeight: 44, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px', textAlign: 'center', fontSize: 14, fontWeight: 700, background: free < 0 ? 'rgba(239,138,138,0.16)' : 'rgba(142,166,255,0.14)', color: free < 0 ? RED : MINT }}>
      {free < 0 ? `Over your income by ${fmt(-free)} a month` : `Left free each month: ${fmt(free)}`}
    </div>}
    <Gap />
    <Dock><Btn onClick={save} disabled={!picks.some(p => p.on)}>Continue</Btn></Dock>
  </>;
}

/** The income as one bar, like the month plan's last step: a slice per pocket, the fixed bills, and what's not in a pocket yet. */
function SplitStep({ onDone }: { onDone: () => void }) {
  const { data: d } = useApp();
  const income = num(d.incomeStr), weeks = ctxOf().month, days = daysInMonth(weeks);
  const bills = d.bills.filter(b => b.kind !== 'Income').reduce((a, b) => a + b.amt, 0);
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
function Done({ name, onFinish }: { name: string; onFinish: () => void }) {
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
    <Gap />
    <Btn onClick={onFinish}>Go to POCKETS</Btn>
  </>;
}
