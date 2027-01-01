import { startJelly } from './ui/jelly';
import { AskHost } from './ui/Ask';
import { SheetFrame } from './sheets/Sheet';
import { Component, memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useApp, setUI, openSheet, setData, getData, getState, replaceData, isPersisting, onPersist } from './lib/store';
import { markDirty, startCloud, syncNow } from './lib/cloud';
import { People, TopBar, useDesk } from './ui/Desk';
import { applyBg } from './lib/bg';
import { movePushAddress, registerSW, syncReminders } from './lib/push';
import { phoneFacts } from './lib/native';
import { LockGate } from './ui/LockScreen';
import { openTripLink, pollTrips } from './lib/tripNotify';
import { publishPhoto, pushLegacy, refreshSocial, syncDebts } from './lib/social';
import { debtHold } from './lib/debtShare';
import { haptic } from './ui/haptic';
import { ConflictChoice, useSync } from './sheets/CloudSheet';
import { liveNotifs, runSchedule, trmNeeded } from './lib/schedule';
import { ensureTrm } from './lib/trm';
import { refreshUsdRate } from './lib/invest';
import { runInterest } from './lib/interest';
import { runCdts } from './lib/cdt';
import { runSetAside } from './lib/setAside';
import type { Data } from './lib/types';

/** Interest first (it uses yesterday's balance), then scheduled items and notifications, CDTs, and money set aside for items that fall in some months. */
function runAutomations(d: Data) {
  const a = runInterest(d), d1 = a ? { ...d, ...a } : d;
  const b = runSchedule(d1), d2 = b ? { ...d1, ...b } : d1;
  const c = runCdts(d2), d3 = c ? { ...d2, ...c } : d2;
  const e = runSetAside(d3);
  if (!(a || b || c || e)) return null;
  const all = { ...(a || {}), ...(b || {}), ...(c || {}), ...(e || {}) };
  // A scheduled income that just came in on its own: ask if some of it goes to a goal.
  const had = new Set(d.incomes.map(x => x.id)), came = b?.incomes?.find(x => x.ruleId && !had.has(x.id));
  return came ? { ...all, ...offerGoal({ ...d, ...all }, came.id) } : all;
}
import { todayISO } from './lib/dates';
import type { Notif, Tab } from './lib/types';
import Home from './screens/Home';
import { ArrivalVeil } from './ui/ArrivalVeil';
import InstallGuide, { isInstalled, shouldShowInstallGuide } from './screens/InstallGuide';
import { BottomBar } from './ui/BottomBar';
import FirstTip from './ui/FirstTip';
import { StreakShare, StreakStamp, startStreakWatch } from './ui/Streak';
import { BackupNowButton, NOTIF_TONE, NotifIcon } from './sheets/ScheduleSheets';
import { CropperHost } from './ui/Cropper';
import { tookSwipe, useSwipeNav, type Peek } from './ui/swipe';
import { offerGoal } from './lib/goals';
import { pullQuickInbox, pushQuickMenu } from './lib/quickaddSync';
import { quickMenu } from './lib/quickadd';
import { needsMonthChange } from './lib/monthChange';
import { moneyHidden } from './lib/privacy';
import { registerScreens } from './ui/blockCatalog';
import * as I from './ui/icons';
import { later } from './ui/later';
import { hasAssistant } from './lib/brain';
import { PageSafety } from './ui/PageSafety';

// Everything the first screen doesn't need, in files of its own. They're fetched as soon as the app is up (see `rest` below).
const Accounts = later(() => import('./screens/Accounts').then(m => m.default));
const Budget = later(() => import('./screens/Budget').then(m => m.default));
const CalendarScreen = later(() => import('./screens/Calendar').then(m => m.default));
const Insights = later(() => import('./screens/Insights').then(m => m.default));
const SocialPage = later(() => import('./screens/Social').then(m => m.default));
// Any screen can show another screen's blocks (the block store); the catalog asks these for just one block.
registerScreens({ home: Home, accounts: Accounts, budget: Budget, insights: Insights, social: SocialPage });
const SheetRouter = later(() => import('./Sheets').then(m => m.default));
const Pages = later(() => import('./Pages').then(m => m.default));
const Welcome = later(() => import('./screens/Welcome').then(m => m.default));
const Setup = later(() => import('./screens/Setup').then(m => m.default));
const GuidedTour = later(() => import('./screens/GuidedTour').then(m => m.default));
const MonthChange = later(() => import('./screens/MonthChange').then(m => m.MonthChange));
const SimpleHome = later(() => import('./screens/Simple').then(m => m.SimpleHome));
const SimpleSummary = later(() => import('./screens/Simple').then(m => m.SimpleSummary));
const AskChat = later(() => import('./ui/AskChat').then(m => m.default));
const rest = [SimpleHome, SimpleSummary, Accounts, Budget, CalendarScreen, Insights, SocialPage, SheetRouter, Pages, Setup, GuidedTour, MonthChange, ...(hasAssistant() ? [AskChat] : [])];

const TABS: [Tab, string, (p: { size?: number; sw?: number }) => ReactNode][] = [
  ['home', 'Home', I.Home], ['accounts', 'Accounts', I.Wallet], ['budget', 'Budget', I.Pocket], ['calendar', 'Calendar', I.Calendar], ['insights', 'Insights', I.Chart], ['social', 'Friends', People]
];

/** Simple mode has two. */
const SIMPLE_TABS: typeof TABS = [['home', 'Home', I.Home], ['insights', 'Summary', I.Chart]];

// memo: the screens read their own data, so a tab doesn't need to redraw just because the App did (e.g. when a swipe ends).
/** `live`: the tab on screen (not the one peeking in during a swipe). */
const TabView = memo(function TabView({ tab, live, simple }: { tab: Tab; live?: boolean; simple?: boolean }) {
  if (simple) return tab === 'insights' ? <SimpleSummary /> : <SimpleHome />;
  if (tab === 'home') return <Home live={live} />;
  if (tab === 'accounts') return <Accounts />;
  if (tab === 'budget') return <Budget />;
  if (tab === 'insights') return <Insights />;
  if (tab === 'social') return <SocialPage />;
  return <CalendarScreen />;
});

/** If a sheet breaks while drawing, show a calm message instead of a black screen; the rest of the app keeps working. */
class SheetSafety extends Component<{ children: ReactNode }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() { return { broke: true }; }
  componentDidCatch(e: unknown) { console.error('Sheet failed', e); }
  render() {
    if (!this.state.broke) return this.props.children;
    return <SheetFrame title="Something went wrong"><span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>This screen couldn't open. Your data is safe. Close it and try again; if it keeps happening, tell us what you tapped.</span></SheetFrame>;
  }
}

/** How old the last full read of shared debts can be before opening the app reads them again. */
const DEBT_MAX_AGE = 6 * 3600e3;

export default function App() {
  const { ui, data } = useApp();
  const simple = !!data.settings.simple, tabs = simple ? SIMPLE_TABS : TABS;
  // A link or a notice can ask for a tab simple mode doesn't have.
  const lost = !tabs.some(t => t[0] === ui.tab);
  useEffect(() => { if (lost) setUI({ tab: 'home' }); }, [lost]);
  // The first screen is up: bring the rest now, so it's there before you tap (a miss is asked for again on opening).
  useEffect(() => { const t = setTimeout(() => rest.forEach(x => { x.load().catch(() => {}); }), 300); return () => clearTimeout(t); }, []);
  const scroll = useRef<HTMLDivElement>(null);
  const brand = useRef<HTMLDivElement>(null);
  // Friends only: pull down at the top (iPhone rubber-band) to reveal the logo, and let go past it to reload.
  const pulled = useRef(0);
  const onScroll = () => {
    const el = scroll.current, b = brand.current;
    if (!el || !b) return;
    const pull = Math.max(0, -el.scrollTop), t = Math.min(1, Math.max(0, (pull - 14) / 70));
    pulled.current = Math.max(pulled.current, pull);
    b.style.opacity = String(t);
    b.style.transform = `translateY(${Math.min(0, pull * 0.45 - 40)}px) scale(${0.86 + 0.14 * t})`;
  };
  // Let go past the logo and it stays, spinning like a coin, with the page held below it while Friends reloads (at least
  // a moment, so it never just flickers); then it fades and the page goes back up.
  const [ptr, setPtr] = useState<'idle' | 'hold' | 'letgo'>('idle');
  const reload = async () => {
    haptic(); setPtr('hold');
    const t0 = Date.now();
    await refreshSocial();
    await new Promise(r => setTimeout(r, Math.max(0, 800 - (Date.now() - t0))));
    const b = brand.current;
    if (b) { b.style.opacity = '0'; b.style.transform = 'translateY(-40px) scale(0.86)'; }
    setPtr('letgo'); setTimeout(() => setPtr('idle'), 400);
  };

  // Run scheduled income/bills and build notifications whenever data changes,
  // when the app comes back to the foreground, and once a minute (to catch midnight).
  // Money that just arrived: once nothing else is open, ask if some goes to a goal. Asked once.
  const offer = data.settings.goalOffer, free = !ui.sheet && !ui.page && !ui.monthChange && !ui.welcome && !ui.setup && !ui.guide;
  useEffect(() => {
    if (!offer || !free) return;
    const t = setTimeout(() => {
      const there = getData().incomes.some(x => x.id === offer);
      setData(x => ({ settings: { ...x.settings, goalOffer: undefined } }));
      if (there) setUI({ sheet: { name: 'setAside', income: offer } });
    }, 450);
    return () => clearTimeout(t);
  }, [offer, free]);
  useEffect(startJelly, []);
  useEffect(() => { ensureTrm(trmNeeded(data)); const p = runAutomations(data); if (p) setData(p); }, [data]);
  // Accounts in another currency: today's rate when the app opens and when it comes back (at most every 6 hours).
  const foreign = data.accounts.some(a => a.fx);
  useEffect(() => { if (foreign) void refreshUsdRate(); }, [foreign]);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') { if (getData().accounts.some(a => a.fx)) void refreshUsdRate(); const p = runAutomations(getData()); if (p) setData(p); } };
    document.addEventListener('visibilitychange', tick);
    const t = setInterval(tick, 60000);
    return () => { document.removeEventListener('visibilitychange', tick); clearInterval(t); };
  }, []);

  // Lock-screen notifications: the background script, tapping a notification opens its screen, and the phone's
  // upcoming reminders are handed to the server whenever they change.
  useEffect(() => {
    registerSW();
    const open = (link: string) => {
      const h = link.replace(/^\.?\/?#?/, '');
      // Notifications from an older Pockets may still point to a chat: those open the person or the trip.
      if (/^(dm|trip|tripchat|tripstats):/.test(h)) setUI({ sheet: null, page: h.replace(/^dm:/, 'person:').replace(/^tripchat:/, 'trip:') as never });
      else if (h === 'calendar' || h === 'accounts') setUI({ sheet: null, page: null, tab: h });
      else if (h === 'friends') setUI({ sheet: null, page: null, tab: 'social' });
      else if (h === 'backup') setUI({ sheet: null, page: 'settings:backup' });
      // From a widget: `add:<pocket>` starts in that pocket (just the sheet if it's gone).
      else if (h === 'add' || h.startsWith('add:')) setUI({ sheet: { name: 'add', pocket: getData().pockets.find(p => p.id === h.slice(4) && !p.off)?.id } });
      else if (h.startsWith('pocket:')) { if (getData().pockets.some(p => p.id === h.slice(7))) setUI({ page: null, tab: 'home', sheet: { name: 'pocket', id: h.slice(7) } }); }
      else if (h === 'home' || h === 'budget' || h === 'insights') setUI({ sheet: null, page: null, tab: h });
      else if (h.startsWith('bill:')) setUI({ sheet: { name: 'billAsk', id: h.slice(5) } });
      else return false;
      return true;
    };
    if (location.hash && open(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'open') open(String(e.data.url || '')); };
    const onHash = () => { if (location.hash && open(location.hash)) history.replaceState(null, '', location.pathname + location.search); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    window.addEventListener('hashchange', onHash);
    return () => { navigator.serviceWorker?.removeEventListener('message', onMsg); window.removeEventListener('hashchange', onHash); };
  }, []);
  useEffect(() => {
    // A phone from an older version first moves its notification address off the public profile.
    const t = setTimeout(() => { movePushAddress(pushLegacy).then(() => syncReminders(getData())).catch(() => {}); }, 5000);
    return () => clearTimeout(t);
  }, [data]);

  // The iPhone app's Home Screen widgets, a moment after anything changes and when you come back to the app.
  useEffect(() => {
    if (!phoneFacts?.widgets) return;
    const run = () => { if (document.visibilityState === 'visible') import('./lib/widgetSync').then(m => m.syncWidgets()).catch(() => {}); };
    const t = setTimeout(run, 1200);
    document.addEventListener('visibilitychange', run);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', run); };
  }, [data]);

  // The iPhone's widgets: a moment after anything they show changes, and right away when you leave the app.
  const hide = moneyHidden();
  useEffect(() => {
    if (!phoneFacts) return;
    const send = () => { import('./ui/widgetFeed').then(m => m.sendWidgets()).catch(() => {}); import('./ui/shortcutFeed').then(m => m.sendShortcut()).catch(() => {}); };
    const t = setTimeout(send, 1200), leave = () => { clearTimeout(t); if (document.visibilityState === 'hidden') send(); };
    document.addEventListener('visibilitychange', leave);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', leave); };
  }, [data, ui.welcome, ui.setup, hide]);
  // Expenses answered in the iPhone's shortcut: saved when it finishes, when the app opens and when you come back to it.
  useEffect(() => {
    if (!phoneFacts || ui.welcome || ui.setup) return;
    const take = () => import('./ui/shortcutFeed').then(m => m.takeShortcuts());
    const back = () => { if (document.visibilityState === 'visible') take().catch(() => {}); };
    (window as unknown as { pocketsShortcut?: typeof take }).pocketsShortcut = take;
    take().catch(() => {});
    document.addEventListener('visibilitychange', back);
    return () => { delete (window as unknown as { pocketsShortcut?: typeof take }).pocketsShortcut; document.removeEventListener('visibilitychange', back); };
  }, [ui.welcome, ui.setup]);

  // Shared trips: while signed in and the app is open, check for friends' expenses every 90 seconds
  // (and right away when you come back to the app). There is no push, so this only runs while Pockets is open.
  const sync = useSync();
  const desk = useDesk();
  // On a computer the window often stays open for hours: bring down changes made on the phone once a minute.
  useEffect(() => {
    if (!desk || !sync.uid) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60_000);
    return () => clearInterval(t);
  }, [desk, sync.uid]);
  // Each check only looks inside trips that changed. It runs when the app opens or comes back (at most every
  // 5 minutes), and every 90 seconds only while a trip is on screen.
  const onTrip = !!ui.page && /^(trip|tripstats):/.test(ui.page);
  useEffect(() => {
    if (!sync.uid) return;
    let last = 0;
    const run = (force = false) => { if (document.visibilityState !== 'visible' || (!force && Date.now() - last < 5 * 60_000)) return; last = Date.now(); pollTrips(); };
    run(true);
    const t = onTrip ? setInterval(() => run(true), 90_000) : undefined;
    const back = () => run();
    document.addEventListener('visibilitychange', back);
    return () => { if (t) clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [sync.uid, onTrip]);

  // Your profile picture: a small copy goes to your public profile so friends see it (only when it changes).
  const photo = data.settings.profilePhoto;
  useEffect(() => {
    if (!sync.uid) return;
    const mark = photo ? `${sync.uid}:${photo.length}:${photo.slice(-40)}` : `${sync.uid}:none`;
    let last = ''; try { last = localStorage.getItem('pockets-photo-pub') ?? ''; } catch { /* none */ }
    if (last === mark) return;
    publishPhoto(photo).then(() => { try { localStorage.setItem('pockets-photo-pub', mark); } catch { /* not saved */ } }).catch(() => {});
  }, [sync.uid, photo]);

  // Today's newest notification: a banner at the top on a computer, a strip over the bar on the phone. Paying its bill clears it.
  const banner = liveNotifs(data).find(n => n.date === todayISO() && !n.bannered && !(n.bill && ui.tab === 'home' && !ui.page) /* Home asks it in its own card */ && (!simple || n.kind === 'backup' || n.id.startsWith('ran:')));
  useEffect(() => {
    // On the phone it waits by the tab bar until you throw it away (ui/BottomBar.tsx).
    if (!desk || !banner || banner.kind === 'backup') return;
    const t = setTimeout(() => setData(x => ({ notifications: x.notifications.map(n => (n.id === banner.id ? { ...n, bannered: true } : n)) })), 7000);
    return () => clearTimeout(t);
  }, [banner?.id, desk]);
  const patchNotif = (id: string, p: { dismissed?: boolean; bannered?: boolean }) => setData(x => ({ notifications: x.notifications.map(n => (n.id === id ? { ...n, ...p } : n)) }));

  const openBanner = (n: Notif) => { if (n.kind === 'reminder') { patchNotif(n.id, { bannered: true, dismissed: true }); openSheet({ name: 'add' }); } else if (n.card) { patchNotif(n.id, { bannered: true }); openSheet({ name: 'cardLink', card: n.card }); } else if (n.bill) { patchNotif(n.id, { bannered: true }); openSheet({ name: 'billAsk', id: n.bill }); } else if (n.txn) { patchNotif(n.id, { bannered: true, dismissed: true }); openSheet({ name: 'txn', kind: 'expense', id: n.txn }); } else if (n.link) { patchNotif(n.id, { bannered: true, dismissed: true }); openTripLink(n.link); } else { patchNotif(n.id, { bannered: true }); openSheet({ name: 'notifications' }); } };

  // After a finger swipe the new tab was already on screen (and maybe scrolled by you), so it stays where it is.
  useEffect(() => { if (!bySwipe.current) scroll.current?.scrollTo({ top: 0 }); if (ui.page) setUI({ page: null }); if (ui.undo) setUI({ toast: null, undo: undefined }); }, [ui.tab]);
  // Shared debts: send and receive changes when the app opens or comes back, and shortly after a shared debt changes.
  const debtKey = sync.uid ? JSON.stringify((data.debts ?? []).filter(x => x.friend).map(x => [x.id, x.dir, x.amt, x.date, x.due, x.note, x.pays.map(p => [p.id, p.amt, p.date])])) : '';
  // Opening the app (or coming back) reads them at most every 6 hours; a change you made is sent right away.
  const debtFirst = useRef(true);
  useEffect(() => {
    if (!sync.uid) return;
    const first = debtFirst.current; debtFirst.current = false;
    const t = setTimeout(() => { syncDebts(first ? { maxAge: DEBT_MAX_AGE } : {}).catch(() => {}); }, Math.max(1200, debtHold(data.debts ?? [], Date.now()) + 300));
    return () => clearTimeout(t);
  }, [debtKey, sync.uid, sync.syncedAt > 0]);
  useEffect(() => {
    if (!sync.uid) return;
    const run = () => { if (document.visibilityState === 'visible') syncDebts({ maxAge: DEBT_MAX_AGE }).catch(() => {}); };
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [sync.uid]);
  // Phone swipes: left edge → back; left/right on a main tab → next/previous tab.
  const [peek, setPeek] = useState<Peek | null>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  useSwipeNav({ tabs: tabs.map(t => t[0]), enabled: !desk, scroller: scroll, peek: peekRef, setPeek });
  // After a swipe the tab changes while the old one is slid off-screen: put the scroller back before the screen is drawn.
  useLayoutEffect(() => { const el = scroll.current; if (el) { el.style.transition = ''; el.style.transform = ''; } }, [ui.tab]);
  // A tapped tab glides in from its side; after a finger swipe it's already in place, so no second animation.
  const lastTab = useRef(ui.tab);
  const tabAnim = useRef('');
  const bySwipe = useRef(false);
  if (lastTab.current !== ui.tab) {
    const order = tabs.map(t => t[0]);
    bySwipe.current = tookSwipe();
    tabAnim.current = desk || bySwipe.current ? '' : order.indexOf(ui.tab) > order.indexOf(lastTab.current) ? 'tab-in-r' : 'tab-in-l';
    lastTab.current = ui.tab;
  }
  // Quick add from an iPhone Shortcut: collect the inbox when the app opens or comes back, and keep the Shortcut's pocket list current.
  const quickKey = data.settings.quickAdd?.key;
  const quickOn = !!quickKey && !ui.welcome;
  useEffect(() => {
    if (!quickOn) return;
    const run = () => { if (document.visibilityState === 'visible') { pullQuickInbox(); pushQuickMenu().catch(() => {}); } };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [quickOn, quickKey]);
  const quickList = quickOn ? JSON.stringify(quickMenu(data, 'en')) : '';
  useEffect(() => { if (quickList) pushQuickMenu().catch(() => {}); }, [quickList]);
  // ?install=1 comes from the website's Start free on an iPhone: show the install guide right away (even if skipped before).
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.has('install')) {
      q.delete('install');
      history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
      if (!isInstalled()) { setUI({ install: 'auto' }); return; }
    }
    if (shouldShowInstallGuide()) setUI({ install: 'auto' });
  }, []);
  // A new month: the month change opens on its own (once, early in the month), also when the app comes back from the background.
  useEffect(() => {
    const check = () => { const u = getState().ui; if (!u.welcome && !u.setup && !u.guide && !u.monthChange && !getData().settings.simple && !getData().settings.setupStep && needsMonthChange(getData(), todayISO())) setUI({ monthChange: 'auto' }); };
    check();
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [ui.welcome, ui.setup, data.settings.monthChange, data.pockets.length, simple]);
  // Closed the app in the middle of the first-time setup: open it again at the same step.
  useEffect(() => { if (getData().settings.setupStep && !ui.welcome) setUI({ setup: true }); }, [ui.welcome]);
  // Light/dark: follow the setting, or the iPhone when it's "System".
  const theme = data.settings.theme ?? 'system';
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = t;
      // The page is plain white or black (the custom background colour was removed on 2026-11-30).
      applyBg(undefined, t);
      // The page-level color-scheme hint stays "dark" (index.html): iOS repaints the status bar from it, and the bar is always
      // the cobalt band with white text, in light and dark. Form controls follow the CSS color-scheme on :root instead.
      try { localStorage.setItem('pockets-theme', theme); } catch { /* not saved */ }
      setUI({});
    };
    apply(); mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  // Cloud sync: every saved change is uploaded a few seconds later; other phones' changes come down on open.
  useEffect(() => { startCloud({ getData, replace: d => replaceData(d), canSync: isPersisting }); return onPersist(markDirty); }, []);
  useEffect(() => startStreakWatch(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setUI({ sheet: null }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={desk ? 'shell desk' : 'shell'} data-welcome={ui.welcome || undefined}>
      {desk && <TopBar tabs={tabs} simple={simple} />}
      <div className="main">
      {ui.tab === 'social' && <div ref={brand} className={`brand-reveal${ptr === 'hold' ? ' holding' : ptr === 'letgo' ? ' letgo' : ''}`} aria-hidden="true">
        {/* Only the logo's gold coin (styles.css .brand-coin); it spins while Friends reloads. */}
        <img className="brand-coin" src="./pockets-mark.svg" alt="" width={58} height={58} />
      </div>}
      {/* The current tab, plus the one sliding beside it while you swipe (see ui/swipe.ts). Each is keyed by its tab and listed
          in tab order, so when a swipe ends and the two swap roles React only changes their styles: nothing is redrawn from scratch
          (that redraw made letting go of a swipe stutter). */}
      {tabs.filter(([t]) => t === ui.tab || t === peek?.tab).map(([t]) => t === ui.tab
        ? <div key={t} ref={scroll} onScroll={t === 'social' ? onScroll : undefined} onTouchStart={() => { pulled.current = 0; }}
            onTouchEnd={() => { if (t === 'social' && pulled.current > 84 && ptr === 'idle') reload(); pulled.current = 0; }} className="noscroll scroller" style={{ flex: 1, minHeight: 0, position: 'relative', zIndex: 1 }}>
            <div className={`scroll-body ${tabAnim.current}`} style={{ padding: `var(--top) 18px calc(var(--tb) + 100px)`, boxSizing: 'border-box', ...(t === 'social' ? { transform: ptr === 'hold' ? 'translateY(64px)' : undefined, transition: 'transform .35s var(--ease-drawer)' } : {}) }}><TabView tab={t} live simple={simple} /></div>
          </div>
        : <div key={t} ref={peekRef} aria-hidden="true" className="noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none', transform: `translateX(${peek!.side * 100}%)` }}>
            <div className="scroll-body" style={{ padding: `var(--top) 18px calc(var(--tb) + 100px)`, boxSizing: 'border-box' }}><TabView tab={t} simple={simple} /></div>
          </div>)}

      {ui.page && ui.page !== 'streak' && <PageSafety><Pages page={ui.page} /></PageSafety>}
      </div>

      {!ui.sheet && <div className="conflict-slot" style={{ position: 'absolute', left: 14, right: 14, top: 'calc(var(--top) - 6px)', zIndex: 32 }}><ConflictChoice /></div>}

      {ui.page === 'streak' && <StreakShare />}
      {ui.stamp != null && <StreakStamp n={ui.stamp} />}
      {ui.toast && ui.stamp == null && (
        <div role="status" style={{ position: 'absolute', left: 18, right: 18, bottom: 'calc(var(--tb) + 82px)', zIndex: 30, background: 'var(--color-text)', color: 'var(--on-text)', padding: '14px 18px', borderRadius: 999, fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 10, boxShadow: 'var(--shadow-lg)' }}>
          <I.Check size={16} sw={2.5} />
          <span style={{ flex: 1, minWidth: 0 }}>{ui.toast}</span>
          {ui.undo && <button onClick={() => { const undo = ui.undo; haptic(); setUI({ toast: null, undo: undefined }); undo?.(); }} style={{ height: 44, margin: '-8px -12px -8px 0', padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', font: 'inherit', fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Undo</button>}
        </div>
      )}

      {desk && banner && !ui.sheet && (
        <div className="banner" role="alert" onClick={() => openBanner(banner)}
          style={{ position: 'absolute', left: 12, right: 12, top: 'calc(var(--top) - 10px)', zIndex: 35, background: 'var(--surface)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', borderRadius: 24, padding: '12px 10px 12px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 10px 30px rgba(45,43,43,.18),0 0 0 1px rgba(45,43,43,.05)', cursor: 'pointer' }}>
          <div style={{ width: 38, height: 38, borderRadius: 999, background: NOTIF_TONE[banner.kind].bg, color: NOTIF_TONE[banner.kind].fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><NotifIcon kind={banner.kind} /></div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{banner.title}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', lineHeight: 1.3 }}>{banner.body}</span>
            {banner.kind === 'backup' && <BackupNowButton id={banner.id} />}
          </div>
          <button onClick={e => { e.stopPropagation(); patchNotif(banner.id, { dismissed: true }); }} aria-label="Dismiss notification" className="hit" style={{ width: 30, height: 30, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.X size={14} /></button>
        </div>
      )}

      {!desk && <BottomBar tabs={tabs} notice={ui.sheet ? undefined : banner} onOpen={openBanner} onDrop={id => patchNotif(id, { bannered: true })} />}

      {ui.ask !== undefined && <PageSafety><AskChat /></PageSafety>}
      {ui.sheet && <SheetSafety key={JSON.stringify(ui.sheet)}><SheetRouter sheet={ui.sheet} /></SheetSafety>}
      {ui.welcome && <Welcome />}
      {ui.setup && <Setup />}
      {ui.guide && <GuidedTour />}
      {ui.monthChange && <MonthChange mode={ui.monthChange} />}
      <FirstTip />
      <ArrivalVeil />
      {ui.install && <InstallGuide fromProfile={ui.install === 'profile'} onClose={() => setUI({ install: false })} />}
      <CropperHost />
      <AskHost />
      <LockGate />
    </div>
  );
}
