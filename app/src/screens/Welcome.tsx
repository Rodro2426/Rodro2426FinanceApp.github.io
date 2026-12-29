import { askText } from '../ui/Ask';
import { useEffect, useState } from 'react';
import { glyph } from '../ui/PocketIcons';
import { getSync, pullForWelcome, subscribeSync, withoutMarking } from '../lib/cloud';
import { takeHandoff, type Handoff } from '../lib/handoff';
import { ArrivalScreen, dropVeil, holdVeil } from '../ui/ArrivalVeil';
import { SignInForm } from '../sheets/CloudSheet';
import { finishWelcome, flash, normalize, setUI } from '../lib/store';
import { PrivacyBody } from '../sheets/PrivacySheet';
import { emptyData, sampleData } from '../lib/seed';
import { pickBackupFile, readBackup } from '../lib/backup';
import { TEXT } from '../lib/constants';
import { textInput } from '../ui/bits';
import * as I from '../ui/icons';
import { useDesk } from '../ui/Desk';
import { holdTopBand } from '../lib/bg';
import { LangSwitch } from '../ui/LangSwitch';

/**
 * First open on a device. On the phone: one big "Start" that opens the setup, "I have an account" for people
 * coming back, and "More options" (sample data, a backup file). On a computer the account comes first.
 */
// The website's note, read once per page load (outside React so StrictMode's double render can't lose it).
let pending: Handoff | null | undefined;
const pendingHandoff = () => (pending === undefined ? (pending = takeHandoff()) : pending);

export default function Welcome() {
  // Arriving from the website: show only a calm loading screen, never this welcome page in between.
  const [arriving, setArriving] = useState(() => { const h = pendingHandoff(); return h?.kind === 'signedin' || h?.kind === 'sample'; });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const who = name.trim();
  const desk = useDesk();
  // The band reaches the iPhone's status bar, like on every tab.
  useEffect(() => (desk ? undefined : holdTopBand()), [desk]);

  const scratch = (n = who) => {
    const d = emptyData(sampleData());
    finishWelcome({ ...d, settings: { ...d.settings, name: n, lastBackup: undefined, tourSeen: true } });
    setUI({ setup: true });
  };
  const sample = () => { const d = sampleData(); finishWelcome(who ? { ...d, settings: { ...d.settings, name: who } } : d); };
  const restore = async () => {
    const f = await pickBackupFile(); if (!f) return;
    setBusy('Restoring your backup…');
    try { const r = await readBackup(f, () => askText('This backup has a password. Type it to open it:', 'Open', 'password')); finishWelcome(r.data); flash(r.data.settings.name ? `Welcome back, ${r.data.settings.name}` : 'Welcome back'); }
    catch (e) { flash((e as Error).message); }
    setBusy(null);
  };
  /** Signed in: bring back the cloud copy, or start a new account with the tour (on a practice copy). */
  const afterSignIn = async ({ created, name: n }: { created: boolean; name: string }) => {
    setBusy('Bringing back your data…');
    try {
      const d = await pullForWelcome();
      if (d) { withoutMarking(() => finishWelcome(normalize(d))); flash(d.settings.name ? `Welcome back, ${d.settings.name}` : 'Welcome back'); }
      else { scratch(n); flash(created ? 'Account created · it backs up as you go' : 'Signed in · let\'s set things up'); }
    } catch (e) { flash((e as Error).message); setArriving(false); dropVeil(); }
    setBusy(null);
  };

  // Coming from the website: finish what was started there (sign-in, or sample data).
  useEffect(() => {
    const h = pendingHandoff(); pending = null;
    if (!h) return;
    if (h.kind === 'sample') { holdVeil('Opening Pockets…'); sample(); return; }
    if (h.kind !== 'signedin') return;
    holdVeil('Bringing back your data…');
    setBusy('Bringing back your data…');
    let done = false;
    const go = () => { if (done || !getSync().uid) return; done = true; stop(); clearTimeout(t); afterSignIn({ created: h.created, name: h.name }); };
    const stop = subscribeSync(go);
    // If the sign-in didn't carry over, show the normal welcome so they can sign in here.
    const t = setTimeout(() => { if (done) return; done = true; stop(); setBusy(null); setArriving(false); dropVeil(); flash('Sign in again to continue'); }, 12000);
    go();
    // No cleanup on purpose: the note is read once, so the wait must survive React's dev double-run.
  }, []);

  const option = (icon: string, title: string, sub: string, onClick: () => void) => (
    <button onClick={onClick} disabled={!!busy} style={{ width: '100%', textAlign: 'left', border: 0, borderRadius: 24, padding: '14px 16px', background: 'var(--surface)', color: TEXT, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, boxShadow: 'inset 0 0 0 1px var(--color-neutral-200)' }}>
      <span aria-hidden="true" style={{ fontSize: 20, width: 30, display: 'flex', justifyContent: 'center', color: 'var(--brand)' }}>{glyph(icon)}</span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 17, fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{sub}</span>
      </span>
      <I.Chevron size={18} />
    </button>
  );

  const promise = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '0 6px', fontSize: 13, color: 'var(--color-neutral-700)' }}>
      <span aria-hidden="true" style={{ display: 'flex', fontSize: 15 }}>{glyph('pk:lock')}</span>
      <span>Your data lives on your phone.</span>
      <button onClick={() => setPrivacy(true)} aria-label="How we protect your privacy" style={{ border: 0, background: 'transparent', padding: 0, minHeight: 44, color: 'inherit', font: 'inherit', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}>See how</button>
    </div>
  );
  const waiting = <div role="status" style={{ padding: '40px 0', textAlign: 'center', fontSize: 15, fontWeight: 600, color: TEXT }}>{busy}</div>;

  const privacyModal = privacy && (
    <div data-modal role="dialog" aria-label="Your privacy" className="noscroll" style={{ position: 'fixed', inset: 0, zIndex: 90, overflowY: 'auto', background: 'var(--veil-bg)', padding: 'calc(var(--top) + 14px) 20px calc(var(--tb) + 24px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.025em', color: TEXT }}>Your privacy</span>
        <button onClick={() => setPrivacy(false)} aria-label="Close" style={{ width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I.X size={16} sw={2.5} /></button>
      </div>
      <PrivacyBody />
    </div>
  );

  const features: [string, string, string][] = [
    ['pk:pocket', 'Weekly pockets', "Split your income into pockets and see what's safe to spend today, this week and this month."],
    ['pk:cloud', 'Same data everywhere', 'Sign in on your iPhone and here: every change backs up to the cloud and shows up on both.'],
    ['pk:beach', 'Trips with friends', 'Share expenses, see who owes what, settle up in the fewest payments and chat.'],
    ['pk:chart', 'Net worth and investments', 'Accounts, cards, stocks and CDTs in one place, with reports you can filter.']
  ];
  if (arriving) return <ArrivalScreen text="Bringing back your data…" />;
  if (desk) return (
    <div className="noscroll wl wl-desk">
      <div className="wl-band" aria-hidden="true"><span className="band-p" /></div>
      <header>
        <img src="./pockets-mark-dark.svg" alt="" width={40} height={40} />
        <span className="wordmark">Pockets</span>
        <LangSwitch />
      </header>
      <main>
        <section aria-label="About Pockets">
          <div className="wl-say">
            <h1>Always know what's safe to spend.</h1>
            <p>Pockets splits your income into weekly pockets, tracks every account and card, and keeps you and your friends even on shared trips.</p>
          </div>
          <div className="wl-feats">
            {features.map(([icon, title, body]) => (
              <div key={title}>
                <span aria-hidden="true">{glyph(icon)}</span>
                <b>{title}</b>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Your account" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="wl-card">{busy ? waiting : <SignInForm onDone={afterSignIn} welcome="Sign in to Pockets" />}</div>
          <span style={{ margin: '0 10px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)', textAlign: 'center' }}>Use the same account as on your iPhone and your data comes right back. Only you can see it.</span>
          <details className="wl-more">
            <summary>Start without an account</summary>
            <div>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="What should we call you?" autoComplete="given-name" aria-label="Name for starting without an account" style={textInput} />
              {option('pk:sparkle', 'Start from scratch', 'Data stays only in this browser', () => scratch())}
              {option('pk:flask', 'Try it with sample data', 'Made-up accounts and expenses', sample)}
              {option('pk:folder', 'Restore a backup file', 'Bring back a Pockets backup', restore)}
            </div>
          </details>
          {promise}
        </section>
      </main>
      {privacyModal}
    </div>
  );

  return (
    <div className="noscroll wl" data-in={signIn || undefined}>
      <div className="wl-band">
        <span className="band-p" aria-hidden="true" />
        <div className="wl-top">
          {signIn && <>
            <button onClick={() => setSignIn(false)} className="wl-round" aria-label="Back" data-back><I.ChevronLeft size={20} sw={2.4} /></button>
            <span className="wordmark">Pockets</span>
          </>}
          <LangSwitch />
        </div>
        <div className="wl-brand" aria-hidden={signIn || undefined}>
          <img src="./pockets-mark-dark.svg" alt="" width={92} height={92} />
          <span className="wordmark">Pockets</span>
          <p>Split your income into pockets and always know what's safe to spend.</p>
        </div>
      </div>
      <section key={signIn ? 'in' : 'start'} aria-label="Start" className="wl-body">
        {busy ? waiting : signIn ? <SignInForm onDone={afterSignIn} welcome="Good to see you again" /> : <>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ margin: '0 4px', fontSize: 13.5, fontWeight: 600, color: 'var(--color-neutral-700)' }}>What should we call you?</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" aria-label="Your name" style={textInput} />
          </label>
          <button onClick={() => scratch()} className="pr97 wl-btn">Start</button>
          <button onClick={() => setSignIn(true)} className="pr97 wl-btn soft">I already have an account</button>
          <details className="wl-more">
            <summary>More options</summary>
            <div>
              {option('pk:flask', 'Try it with sample data', 'Explore with made-up accounts and expenses', sample)}
              {option('pk:folder', 'Restore a backup file', 'Bring back your data from a backup file', restore)}
            </div>
          </details>
          {promise}
        </>}
      </section>
      {privacyModal}
    </div>
  );
}
