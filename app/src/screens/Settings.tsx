// Settings, one place for everything that used to be split between Profile and the gear: you on the band, four blocks that
// say how things are right now, and short rows. Each setting opens its own page on top (page 'settings:<name>'), and this
// one stays drawn underneath, so going back slides onto it.
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import '../settings.css';
import { makeBackup, pickBackupFile, readBackup, restoreBackup } from '../lib/backup';
import { googleOnly } from '../lib/cloud';
import { TEXT, glassOn, ink, tint, vivid } from '../lib/constants';
import { CURRENCIES, CURRENCY_LIST, codeOf, infoOf } from '../lib/currency';
import { shortDate } from '../lib/dates';
import { fmt } from '../lib/derive';
import { dateLocale, getLang, setLang } from '../lib/i18n';
import { hasAssistant } from '../lib/brain';
import { refreshUsdRate } from '../lib/invest';
import { bioName, lockConfig } from '../lib/lock';
import { phoneFacts } from '../lib/native';
import { pickPhoto } from '../lib/photo';
import { pushOn, pushSupport } from '../lib/push';
import { deleteAccountAndClear, logOutAndClear } from '../lib/session';
import { flash, getData, leavePage, openSheet, setData, setUI, useApp } from '../lib/store';
import type { Currency, Settings, UI } from '../lib/types';
import { POLICY_URL, syncLabel, useSync } from '../sheets/CloudSheet';
import { Alive, GoldRing, plusOn } from '../ui/AskBubble';
import { ask, askText } from '../ui/Ask';
import { BandSeg } from '../ui/BandTop';
import { Fill, Toggle, textInput } from '../ui/bits';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import { LiveIcon } from '../ui/LiveIcon';
import { LockSetting } from '../ui/LockSetting';
import { glyph } from '../ui/PocketIcons';
import { PushToggle } from '../ui/PushToggle';
import AutofillPage from './AutofillPage';
import CheckupPage from './Checkup';
import { isInstalled } from './InstallGuide';
import PlusPage from './Plus';
import { SubPage } from './Reports';
import { StartOverButton } from './Setup';

type Theme = NonNullable<Settings['theme']>;
const setS = (patch: Partial<Settings>) => setData(x => ({ settings: { ...x.settings, ...patch } }));
const go = (page: UI['page']) => setUI({ page });

export default function SettingsPages({ page }: { page: string }) {
  const at = page.slice('settings:'.length);
  return <>
    <Hub />
    {at === 'me' && <Me />}
    {at === 'mode' && <Mode />}
    {at === 'alerts' && <Alerts />}
    {at === 'lock' && <Lock />}
    {at === 'backup' && <Backup />}
    {at === 'money' && <Money />}
    {at === 'autofill' && <AutofillPage />}
    {at === 'checkup' && <CheckupPage />}
    {at === 'plus' && <PlusPage />}
  </>;
}

/* ---------------- The main page ---------------- */
function Hub() {
  const { data: d } = useApp(), st = d.settings, sync = useSync();
  const lock = !!lockConfig(), push = pushOn(), cur = codeOf(st.currency);
  return (
    <SubPage title="Settings" back={() => go(null)} backLabel="Back" top={<div className="st-you st-hub">
      <Face />
      <b translate={st.name.trim() ? 'no' : undefined}>{st.name.trim() || 'Your name'}</b>
      {sync.email && <small translate="no">{sync.email}</small>}
      <button className="pb-btn" onClick={() => go('settings:me')}>Profile and account<I.Chevron size={16} /></button>
      <ThemeSeg />
    </div>}>
      {hasAssistant() && <button className="px-pro" style={{ marginBottom: 0 }} onClick={() => go('settings:plus')}><Alive /><span className="t"><b>POCKETS Plus</b><small>Say what you spent, ask, make plans</small></span><I.Chevron size={20} /></button>}
      <div className="st-tiles">
        {pushSupport() !== 'off' && <Tile i={0} hue={82} icon={<LiveIcon kind="bell" on={push} />} title="Notifications" now={push ? 'They’re on' : 'They’re off'} to="settings:alerts" />}
        <Tile i={1} hue={300} icon={<LiveIcon kind="lock" on={lock} />} title={bioName()} now={lock ? 'It’s on' : 'It’s off'} to="settings:lock" />
        <Tile i={2} hue={235} icon={<LiveIcon kind="cloud" on={!!sync.uid} />} title="Backup" now={sync.uid ? syncLabel(sync) : 'Only on this phone'} to="settings:backup" />
        <Tile i={3} hue={155} icon={<LiveIcon kind="coin" on turn={cur} />} title="Currency" now={`${CURRENCIES[cur].flag} ${cur}`} to="settings:money" />
      </div>
      <h3 className="st-h">Your way</h3>
      <div className="st-list">
        <Row icon={glyph('pk:pocket')} hue={265} title="How you use POCKETS" value={st.simple ? 'Simple' : 'Detailed'} onClick={() => go('settings:mode')} />
        <div className="st-row">
          <Dot hue={200}>{glyph('pk:compass')}</Dot><span className="t">Language</span>
          <BandSeg label="Language" options={[['en', 'English'], ['es', 'Español']]} value={getLang()} onChange={v => { if (v !== getLang()) setLang(v); }} />
        </div>
      </div>
      <h3 className="st-h">Adding expenses</h3>
      <div className="st-list">
        <Row icon={<I.Card size={19} />} hue={235} title="Apple Pay purchases" sub={st.quickAdd?.key ? 'On · added when you pay with your iPhone' : 'Add them on their own when you pay'} onClick={() => openSheet({ name: phoneFacts ? 'wallet' : 'quickAdd' })} />
        {phoneFacts && <Row icon={<I.Plus size={19} />} hue={265} title="Shortcut to add expenses" sub="Write them down without opening the app" onClick={() => openSheet({ name: 'shortcut' })} />}
        {!st.simple && <Row icon={glyph('pk:sparkle')} hue={82} title="Autofill" sub="Names you've used fill in the rest" onClick={() => go('settings:autofill')} />}
        {!st.simple && <Row icon={<I.Check size={18} />} hue={155} title="Account check-up" sub="If your pockets don't add up, find and fix it" onClick={() => go('settings:checkup')} />}
      </div>
      <h3 className="st-h">Help and privacy</h3>
      <div className="st-list">
        {!st.simple && <Row icon={<I.Bulb size={19} />} hue={82} title="App tutorial" onClick={() => setUI({ page: null, guide: true })} />}
        {!isInstalled() && <Row icon={<I.Download size={18} />} hue={200} title="How to install Pockets on iPhone" onClick={() => setUI({ page: null, install: 'profile' })} />}
        <Row icon={<I.Shield size={18} />} hue={300} title="Your privacy" sub="What Pockets keeps and where" onClick={() => openSheet({ name: 'privacy' })} />
        <a className="st-row" href={POLICY_URL} target="_blank" rel="noreferrer"><Dot hue={265}>{glyph('pk:list')}</Dot><span className="t">Privacy policy</span><I.Chevron size={17} /></a>
      </div>
    </SubPage>
  );
}

function Face() {
  const { data: d } = useApp(), st = d.settings;
  return <span className="st-face" aria-hidden="true">{plusOn(st.plusOff) && <GoldRing />}{st.profilePhoto ? <span className="ph"><Fill src={st.profilePhoto} /></span> : <span style={{ position: 'relative' }} translate="no">{st.name.trim().charAt(0).toUpperCase() || 'P'}</span>}</span>;
}

/** Light or dark. The new look opens out from the option you touched, where the browser can do it. */
function ThemeSeg() {
  const { data: d } = useApp(), box = useRef<HTMLDivElement>(null);
  const order: Theme[] = ['system', 'light', 'dark'];
  const pick = (theme: Theme) => {
    const put = () => flushSync(() => setS({ theme })), root = document.documentElement, mq = (q: string) => matchMedia(q).matches;
    const dark = theme === 'dark' || (theme === 'system' && mq('(prefers-color-scheme: dark)'));
    const at = box.current?.querySelectorAll('[role=tab]')[order.indexOf(theme)]?.getBoundingClientRect();
    haptic();
    if (!at || !document.startViewTransition || dark === (root.dataset.theme === 'dark') || mq('(prefers-reduced-motion: reduce)')) { put(); return; }
    const x = at.left + at.width / 2, y = at.top + at.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    for (const [k, v] of [['--vx', x], ['--vy', y], ['--vr', far]] as const) root.style.setProperty(k, `${v}px`);
    root.classList.add('st-reveal');
    document.startViewTransition(put).finished.finally(() => root.classList.remove('st-reveal'));
  };
  return <div ref={box} className="st-theme"><BandSeg label="Appearance" options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} value={d.settings.theme ?? 'system'} onChange={pick} /></div>;
}

/** A block of colour, like a pocket on Home: what it is and how it is right now. */
function Tile({ i, hue, icon, title, now, to }: { i: number; hue: number; icon: ReactNode; title: string; now: string; to: UI['page'] }) {
  const open = () => go(to);
  return (
    <div role="button" tabIndex={0} className="glow pk-tile" onClick={open} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
      style={{ '--i': i, '--pt': vivid(hue), '--pi': ink(hue), '--pg': glassOn(hue) } as CSSProperties}>
      <span className="pk-dot">{icon}</span>
      <span className="t"><b>{title}</b><small>{now}</small></span>
    </div>
  );
}

const Dot = ({ hue, children }: { hue: number; children: ReactNode }) => <span className="ic" aria-hidden="true" style={{ background: tint(hue), color: ink(hue) }}>{children}</span>;

function Row({ icon, hue, title, sub, value, onClick }: { icon: ReactNode; hue: number; title: string; sub?: string; value?: string; onClick: () => void }) {
  return <button className="st-row" onClick={onClick}><Dot hue={hue}>{icon}</Dot><span className="t"><span>{title}</span>{sub && <small>{sub}</small>}</span>{value && <span className="v">{value}</span>}<I.Chevron size={17} /></button>;
}

const Hero = ({ icon, title, sub }: { icon: ReactNode; title: ReactNode; sub?: string }) => <div className="st-hero" aria-live="polite"><span className="st-orb">{icon}</span><b>{title}</b>{sub && <small>{sub}</small>}</div>;

/* ---------------- Each setting ---------------- */
function Me() {
  const { data: d } = useApp(), st = d.settings, sync = useSync();
  return (
    <SubPage title="Profile" back={leavePage} backLabel="Back to settings" top={<div className="st-you">
      <Face />
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="pb-btn" onClick={() => pickPhoto().then(p => p && setS({ profilePhoto: p }))}>{st.profilePhoto ? 'Change photo' : 'Add photo'}</button>
        {st.profilePhoto && <button className="pb-btn" onClick={() => setS({ profilePhoto: null })}>Remove photo</button>}
      </div>
    </div>}>
      <h3 className="st-h">Your name</h3>
      <input aria-label="Your name" value={st.name} onChange={e => setS({ name: e.target.value })} style={{ ...textInput, borderRadius: 24 }} />
      <h3 className="st-h">Your account</h3>
      <div className="st-list"><CloudRow /></div>
      {sync.uid ? <><LogOutBlock /><DeleteAccountBlock /></> : <StartOverButton />}
    </SubPage>
  );
}

function CloudRow() {
  const sync = useSync();
  return <Row icon={glyph('pk:cloud')} hue={235} title={sync.uid ? sync.email ?? '' : 'Turn on cloud backup'} sub={sync.uid ? syncLabel(sync) : 'Sign in so your data is never lost'} onClick={() => openSheet({ name: 'cloud' })} />;
}

/** Simple ↔ detailed. The data is the same; someone who never told us their accounts and budget is asked for them on the way in. */
function setMode(simple: boolean) {
  const d = getData(), first = !simple && !d.accounts.length && !d.pockets.length;
  haptic();
  setS({ simple: simple || undefined, ...(first ? { setupStep: 'account' as const } : {}) });
  setUI({ page: null, tab: 'home', ...(first ? { setup: true } : {}) });
}

function Mode() {
  const simple = !!useApp().data.settings.simple;
  const card = (v: boolean, title: string, text: string) => (
    <button role="radio" aria-checked={simple === v} className="st-pick" onClick={() => { if (simple !== v) setMode(v); }}>
      <span className="t"><b>{title}</b>{text}</span><span className="st-ck"><I.Check size={16} /></span>
    </button>
  );
  return (
    <SubPage title="How you use POCKETS" back={leavePage} backLabel="Back to settings">
      <div role="radiogroup" aria-label="How you use POCKETS" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {card(true, 'Simple', 'Only what you spend and what it went on.')}
        {card(false, 'Detailed', 'Accounts, pockets, bills, goals and more.')}
      </div>
      <p className="st-note">Switch whenever you want. Nothing you have is erased.</p>
    </SubPage>
  );
}

function Alerts() {
  const [on, setOn] = useState(pushOn());
  return (
    <SubPage title="Notifications" back={leavePage} backLabel="Back to settings" top={<Hero icon={<LiveIcon kind="bell" on={on} size={46} />} title={on ? 'They’re on' : 'They’re off'} />}>
      <PushToggle onFlip={setOn} />
    </SubPage>
  );
}

function Lock() {
  const [on, setOn] = useState(!!lockConfig());
  return (
    <SubPage title={`${bioName()} lock`} back={leavePage} backLabel="Back to settings" top={<Hero icon={<LiveIcon kind="lock" on={on} size={46} />} title={on ? 'It’s on' : 'It’s off'} />}>
      <LockSetting onFlip={setOn} />
    </SubPage>
  );
}

function Money() {
  const { data: d } = useApp(), st = d.settings, cur = codeOf(st.currency), sample = fmt(1234567.89);
  const change = async (c: Currency) => {
    if (c === cur) return;
    if ((d.accounts.length || d.expenses.length) && !await ask('Change the currency?', 'Change', { calm: true, detail: 'Your saved amounts keep their numbers, they are not converted. For example, 1.000.000 stays 1.000.000 in the new currency.' })) return;
    setS({ currency: c }); refreshUsdRate();
  };
  return (
    <SubPage title="Currency" back={leavePage} backLabel="Back to settings" top={<Hero icon={<LiveIcon kind="coin" on turn={cur} size={46} />} title={<span key={sample} className="num st-swap">{sample}</span>} sub="This is how your amounts will look." />}>
      <select aria-label="Currency" value={cur} onChange={e => change(e.target.value as Currency)} style={{ height: 58, borderRadius: 24, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 600, padding: '0 18px' }}>
        {CURRENCY_LIST.map(k => <option key={k} value={k}>{`${CURRENCIES[k].flag} ${k} · ${CURRENCIES[k].country}`}</option>)}
      </select>
      <p className="st-note">Changing it changes how amounts look, not the numbers you saved.</p>
      {!infoOf(st.currency).decimals && <div className="st-list"><div className="st-row">
        <span className="t"><span>Show cents</span><small>{st.cents ? 'Amounts show 2 decimals and you can type them.' : 'Amounts are rounded to whole numbers. Nothing you saved changes.'}</small></span>
        <Toggle on={!!st.cents} onChange={v => setS({ cents: v })} label="Show cents" />
      </div></div>}
    </SubPage>
  );
}

const half: CSSProperties = { height: 50, borderRadius: 999, border: 0, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 };

function Backup() {
  const { data: d } = useApp(), st = d.settings, sync = useSync();
  const [restore, setRestore] = useState<Awaited<ReturnType<typeof readBackup>> | null>(null);
  const [locked, setLocked] = useState(false), [pass, setPass] = useState('');
  const save = async () => {
    if (locked && pass.length < 6) { flash('Use at least 6 characters for the backup password.'); return; }
    const r = await makeBackup(locked ? pass : '');
    if (r === 'shared') flash('Backup saved'); else if (r === 'downloaded') flash('Backup downloaded to Files');
  };
  const open = async () => {
    const f = await pickBackupFile(); if (!f) return;
    try { setRestore(await readBackup(f, () => askText('This backup has a password. Type it to open it:', 'Open', 'password'))); } catch (e) { flash((e as Error).message); }
  };
  return (
    <SubPage title="Backup" back={leavePage} backLabel="Back to settings" top={<Hero icon={<LiveIcon kind="cloud" on={!!sync.uid} size={46} />} title={sync.uid ? syncLabel(sync) : 'Only on this phone'} />}>
      <h3 className="st-h">Cloud backup</h3>
      <div className="st-list"><CloudRow /></div>
      <h3 className="st-h">Backup file</h3>
      <div className="st-list" style={{ padding: '14px 14px 4px' }}>
        <span style={{ fontSize: 13.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>
          {sync.uid ? 'An extra copy of everything, saved as a file in iCloud Drive or Files.' : 'Your data lives only on this phone. Save a backup file to iCloud Drive so you can get everything back if the app is deleted.'}
          {st.lastBackup ? <> Last backup: <b style={{ color: TEXT }}>{shortDate(st.lastBackup)}</b>.</> : <> <b style={{ color: 'var(--color-accent-700)' }}>No backup yet.</b></>}
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, margin: '12px 0 6px' }}>
          <button onClick={save} className="hv-acc600" style={{ ...half, background: 'var(--action)', color: 'var(--action-ink)' }}><I.Download size={16} />Back up</button>
          <button onClick={open} className="hv-n200" style={{ ...half, background: 'var(--color-neutral-100)', color: TEXT }}>Restore</button>
        </div>
        {restore && (
          <div style={{ background: 'var(--color-accent-100)', borderRadius: 18, padding: 12, margin: '8px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-accent-900)' }}>
              Backup{restore.summary.exportedAt ? ` from ${new Date(restore.summary.exportedAt).toLocaleDateString(dateLocale(), { month: 'short', day: 'numeric', year: 'numeric' })}` : ''} for {restore.summary.name}: {restore.summary.accounts} accounts, {restore.summary.expenses} expenses, {restore.summary.pockets} pockets, {restore.summary.scheduled} scheduled, {restore.summary.trades} trades. <b>Restoring replaces everything on this phone.</b>
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => { restoreBackup(restore.data); setRestore(null); flash('Backup restored'); }} style={{ ...half, flex: 1, height: 44, background: 'var(--color-accent)', color: '#fff' }}>Restore it</button>
              <button onClick={() => setRestore(null)} style={{ ...half, flex: 1, height: 44, background: 'var(--surface)', color: TEXT }}>Cancel</button>
            </div>
          </div>
        )}
        <div className="st-row"><span className="t">Protect with a password</span><Toggle on={locked} onChange={setLocked} label="Protect with a password" /></div>
        <div className={locked ? 'fold open' : 'fold'}><div>
          <input type="password" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Backup password" aria-label="Backup password" style={{ ...textInput, width: '100%', boxSizing: 'border-box', background: 'var(--color-neutral-100)' }} />
          <p className="st-note" style={{ margin: '8px 4px 12px' }}>Anyone with the file and this password can see all your money data. Pockets can't recover a forgotten password.</p>
        </div></div>
        <div className="st-row" style={{ borderTop: '1px solid var(--color-neutral-200)' }}>
          <span className="t"><span>Monthly reminder</span><small>A one-tap "Back up now" on the day you pick</small></span>
          {st.backupReminder !== false && (
            <select aria-label="Reminder day" value={st.backupDay || 1} onChange={e => setS({ backupDay: Number(e.target.value) })} style={{ height: 38, borderRadius: 14, border: 0, background: 'var(--color-neutral-100)', fontWeight: 700, padding: '0 8px', color: TEXT }}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map(n => <option key={n} value={n}>Day {n}</option>)}
            </select>
          )}
          <Toggle on={st.backupReminder !== false} onChange={v => setS({ backupReminder: v })} label="Monthly backup reminder" />
        </div>
      </div>
    </SubPage>
  );
}

/* ---------------- Leaving ---------------- */
/** Log out of your account on this device, so another account can sign in. */
function LogOutBlock() {
  const [step, setStep] = useState<'idle' | 'ask' | 'busy' | 'unsynced'>('idle');
  const go = async (anyway = false) => { setStep('busy'); const r = await logOutAndClear(anyway); if (r === 'unsynced') setStep('unsynced'); };
  return (
    <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {step === 'ask' && <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Your data stays safe in your account and comes back when you sign in again. This {'ontouchstart' in window ? 'phone' : 'device'} will be cleared so you can sign in with another account.</span>}
      {step === 'unsynced' && <span role="alert" style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-accent-700)' }}>Some changes on this device haven't been backed up yet (no internet, or a conflict to choose in Cloud backup). If you log out now, they'll be lost.</span>}
      <button onClick={() => (step === 'idle' ? setStep('ask') : step === 'ask' ? go() : step === 'unsynced' ? go(true) : undefined)} disabled={step === 'busy'} className="hv-acc100"
        style={{ height: 50, borderRadius: 999, border: 0, background: step === 'idle' ? 'var(--surface)' : 'var(--color-accent)', color: step === 'idle' ? 'var(--color-accent-700)' : '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
        {step === 'busy' ? 'Logging out…' : step === 'ask' ? 'Tap again to log out' : step === 'unsynced' ? 'Log out anyway' : 'Log out'}
      </button>
      {step !== 'idle' && step !== 'busy' && <button onClick={() => setStep('idle')} style={{ height: 40, border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>}
    </div>
  );
}

/** Delete the account for good. Asks for the password again (or Google), then the email is free for a new account. */
function DeleteAccountBlock() {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const google = googleOnly();
  const go = async () => { setBusy(true); setErr(null); const e = await deleteAccountAndClear(google ? null : pw); if (e) { setErr(e); setBusy(false); } };
  if (!open) return <button onClick={() => setOpen(true)} className="hv-n200" style={{ marginTop: 12, height: 46, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-accent-700)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Delete account</button>;
  return (
    <div role="alertdialog" aria-label="Delete account" style={{ marginTop: 12, background: 'var(--color-accent-100)', borderRadius: 24, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-accent-900)' }}>This deletes your account, your cloud copy, your friends list, your messages and photos, your shared debts and your notifications, and clears this phone. It can't be undone. Your email can then be used for a new account. In shared trips, your expenses stay as "Deleted user" so your friends' balances still add up.</span>
      {google
        ? <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-accent-900)' }}>To be sure it's you, Google will ask you to sign in once more.</span>
        : <input type="password" autoComplete="current-password" placeholder="Your Pockets password" aria-label="Your Pockets password" value={pw} onChange={e => setPw(e.target.value)} style={{ ...textInput, background: 'var(--surface)' }} />}
      {err && <span role="alert" style={{ fontSize: 13, color: 'var(--color-accent-700)', fontWeight: 600 }}>{err}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={go} disabled={busy || (!google && !pw)} style={{ flex: 1, height: 44, borderRadius: 999, border: 0, background: 'var(--color-accent-700)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: busy || (!google && !pw) ? 0.5 : 1 }}>{busy ? 'Deleting…' : 'Delete for good'}</button>
        <button onClick={() => { setOpen(false); setPw(''); setErr(null); }} disabled={busy} style={{ flex: 'none', padding: '0 18px', height: 44, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
      </div>
    </div>
  );
}
