import { useApp, openSheet, setUI, setData, flash } from '../lib/store';
import { glyph } from '../ui/PocketIcons';
import { getLang } from '../lib/i18n';
import { EyeToggle } from '../ui/EyeToggle';
import { LINE, RED, glassOn, ink, mid, tint, vivid } from '../lib/constants';
import { allStats, liveStats, ctxOf, dayLabel, dayStats, fmt, fmtIn, monthAhead, monthExpenses, pctOf, weekShare, type PocketStats } from '../lib/derive';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { holdTopBand } from '../lib/bg';
import { addDays, daysBetween, daysInMonth } from '../lib/dates';
import type { Bill, Expense, PocketView } from '../lib/types';
import { fmtDay, monthName, shortDate, weekDays } from '../lib/dates';
import { billRows } from '../lib/bills';
import { AskDue } from '../ui/AskDue';
import { BillBadge, Fill, ExpRow, ListCard, SectionHead, expView } from '../ui/bits';
import { GoldRing, plusOn } from '../ui/AskBubble';
import * as I from '../ui/icons';
import { PocketHold } from '../ui/PocketHold';
import { moneyHidden } from '../lib/privacy';
import { netWorth } from '../lib/networth';
import { Blocks, type Block } from '../ui/Blocks';
import { RollingMoney, useSettled } from '../ui/RollingMoney';
import { SwipeRow } from '../ui/SwipeRow';
import { useDesk } from '../ui/Desk';
import { DeskFriends, FriendsHomeCard } from './Debts';
import { monthSummary } from '../lib/plan';
import { uncategorized } from '../lib/folders';
import { askNow, billAmount, cardPayAmount, isCardPay, liveNotifs } from '../lib/schedule';
import { bandOf } from '../lib/band';
import { freeMode, freeView, homeMode, nextMonthKey, overWithoutNext } from '../lib/free';
import { byDay } from '../lib/homeBoxes';
import { BOX_IDS, HOME_BOXES } from '../ui/HomeBoxes';
import { BandPill } from '../ui/BandPill';
import { BandSeg } from '../ui/BandTop';
import { arrange, LayoutIcon } from '../ui/Blocks';
import { foreignBlocks } from '../ui/blockCatalog';


/** Tones for the "Safe to spend" card (lib/derive.ts safeLevel): over 30% left green, 30% down to $0 yellow, past the limit red. */
const SAFE_TONES = {
  green: { key: 'green', bg: 'var(--safe-g-bg)', label: 'var(--safe-g-label)', amount: 'var(--safe-g-amt)', bar: 'var(--safe-g-bar)' },
  yellow: { key: 'yellow', bg: 'var(--safe-y-bg)', label: 'var(--safe-y-label)', amount: 'var(--safe-y-amt)', bar: 'var(--safe-y-bar)' },
  red: { key: 'red', bg: 'var(--color-accent-100)', label: 'var(--color-accent-800)', amount: 'var(--color-accent-900)', bar: 'var(--color-accent)' }
};

export default function Home({ live, only }: { live?: boolean; only?: string }) {
  const { data: d, ui } = useApp();
  const c = ctxOf(d);
  const uncat = uncategorized(d).length;
  const all = liveStats(d, c);
  const stats = new Map(allStats(d, c).map(x => [x.id, x]));
  // No pockets on, a vacation running, or the P button off: Home counts down one budget instead (lib/free.ts).
  // `mode` is whether pockets are on at all: the P button and the pockets block only show then.
  const mode = freeMode(d, c), fv = homeMode(d, c) === 'pockets' ? null : freeView(d, c);
  const fvWhole = fv && { tone: toneOf(fv.budget > 0 ? fv.left / fv.budget : 0, fv.left), spent: fv.spent, budget: fv.budget };
  const fvToday = fv && { tone: toneOf(fv.today.budget > 0 ? fv.today.left / fv.today.budget : fv.today.spent > 0 ? -1 : 1, fv.today.left), spent: fv.today.spent, budget: fv.today.budget };
  // Next month's pay switched on and this month already went over: the number is what's left for next month.
  const over = fv?.kind === 'month' ? overWithoutNext(fv) : 0;
  const fvTitle = fv?.kind === 'trip' ? 'Left for the vacation' : over ? `Left for ${monthName(nextMonthKey(c.month))}` : `Free in ${monthName(c.month)}`;
  const fvNote = over ? `${fmt(-over)} in ${monthName(c.month)}` : undefined;
  const fvSub = fv && `of ${fmt(fv.budget)} · ${fv.daysLeft === 1 ? 'last day' : `${fv.daysLeft} days left`}`;
  const fvTodaySub = fv && `${fmt(fv.left)} left until ${shortDate(fv.to)}`;
  const fvWeek = fv && { tone: toneOf(fv.week.budget > 0 ? fv.week.left / fv.week.budget : fv.week.spent > 0 ? -1 : 1, fv.week.left), spent: fv.week.spent, budget: fv.week.budget };
  // A trip abroad: the same money in the trip's currency, under the big number.
  const trip = fv?.kind === 'trip' ? d.settings.vacation : undefined;
  const inTrip = (n: number) => (trip?.cur && trip.rate ? `≈ ${fmtIn(n / trip.rate, trip.cur)}` : undefined);
  const fvWeekSub = fv && (fv.week.daysLeft === 1 ? `of ${fmt(fv.week.budget)} · last day` : `of ${fmt(fv.week.budget)} · ${fv.week.daysLeft} days left`);
  const shares = all.map(x => weekShare(d, x.id, c, x));
  const weekBudget = shares.reduce((a, x) => a + x.budget, 0);
  const weekLeft = shares.reduce((a, x) => a + x.left, 0);
  const weekSpent = shares.reduce((a, x) => a + x.spent, 0);
  // CDTs count as money you have: opening one moves money out of an account, not out of your net worth.
  const nw = netWorth(d), assets = nw.assets;
  const debt = nw.debts;
  const spent = monthExpenses(d, c).reduce((a, e) => a + e.amt, 0), income = monthSummary(d, c).income;
  // A card's minimum payment shows what the card owes from its last statement right now (not capped by the paying account).
  const upcomingAmount = (b: Bill) => { if (!isCardPay(b) || b.payMode === 'fixed') return billAmount(b); const n = cardPayAmount({ ...d, accounts: d.accounts.map(x => (x.id === b.acct ? { ...x, bal: Infinity } : x)) }, b); return n > 0 ? fmt(Math.round(n)) : billAmount(b); };
  const asking = new Set(askNow(d, c.today).filter(p => p.m === c.month).slice(0, 3).map(p => p.b.id)); // already on screen, in the question above
  const upcoming = billRows(d, c, false, true).filter(b => !b.paid && !b.others && !asking.has(b.id)).sort((a, b) => a.inDays - b.inDays).slice(0, 3);
  // Latest money in and out together (daily account interest is left out: it updates every day).
  const [recentDays, setRecentDays] = useState(3);
  const recentDay = byDay([
    ...d.expenses.map(e => ({ kind: 'expense' as const, date: e.date, ts: e.ts, id: e.id, e })),
    ...d.incomes.filter(t => !t.interest).map(t => ({ kind: 'income' as const, date: t.date, ts: t.ts, id: t.id, t }))
  ], recentDays);
  const days = all.map(p => dayStats(d, p.id, c, p));
  const todayActive = days.filter(x => x.active);
  const todayBudget = todayActive.reduce((a, x) => a + x.allowance, 0), todayLeft = days.reduce((a, x) => a + x.left, 0);
  const todaySpent = days.reduce((a, x) => a + x.spentToday, 0);
  const todayTone = toneOf(todayBudget > 0 ? todayLeft / todayBudget : todaySpent > 0 ? -1 : 1, todayLeft);
  const photo = d.settings.profilePhoto;
  const unread = liveNotifs(d).filter(n => !n.read).length;
  // Card colour follows how much of the week's budget is still safe to spend.
  const leftRatio = weekBudget > 0 ? weekLeft / weekBudget : 0;
  const tone = toneOf(leftRatio, weekLeft);
  // "This month" from today: what's still to spend until the month's last week (a week belongs to the month of its Monday).
  const months = all.map(p => monthAhead(d, p.id, c));
  const monthBudget = months.reduce((a, x) => a + x.budget, 0), monthLeft = months.reduce((a, x) => a + x.left, 0);
  const monthSaved = months.reduce((a, x) => a + x.saved, 0);
  const savedNote = Math.abs(monthSaved) < 0.5 ? undefined : <SavedNote amt={monthSaved} weeks={all.every(p => p.period === 'week')} />;
  const monthTone = toneOf(monthBudget > 0 ? monthLeft / monthBudget : 0, monthLeft);
  const monthDaysLeft = daysBetween(c.today, `${c.month}-${String(daysInMonth(c.month)).padStart(2, '0')}`) + 1;
  // Days left in the week counting today, like the month; on its last day it says so instead of "0 days".
  const weekDaysLeft = c.daysLeft + 1;
  const weekSub = weekDaysLeft === 1 ? `of ${fmt(weekBudget)} · last day` : `of ${fmt(weekBudget)} · ${weekDaysLeft} days left`;
  // The page each card opens on can be pinned (Profile isn't needed: the pin sits by the dots).
  const faces = d.settings.homeFaces ?? {}, safeFace = faces.safe ?? 1, pocketFace = faces.pockets ?? 1;
  const pinFace = (k: 'safe' | 'pockets', i: number) => setData(x => ({ settings: { ...x.settings, homeFaces: { ...x.settings.homeFaces, [k]: i } } }));
  const [pocketPage, setPocketPage] = useState(pocketFace);
  const desk = useDesk();
  const [view, setView] = useState<'day' | 'week' | 'month'>((['day', 'week', 'month'] as const)[safeFace] ?? 'week');
  // Top band (phone): always the app's cobalt, up under the iPhone status bar. Its bottom edge is a meter for the
  // safe-to-spend page showing (today, week or month): blue doing fine, yellow careful, red over.
  const [face, setFace] = useState(safeFace);
  const root = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), safeBox = useRef<HTMLDivElement>(null);
  const [bandH, setBandH] = useState(0);
  useLayoutEffect(() => {
    const r = root.current; if (!r || desk) return;
    const measure = () => {
      const top = r.getBoundingClientRect().top, h = head.current?.getBoundingClientRect(), s = safeBox.current?.getBoundingClientRect();
      if (!h) return;
      // The band takes in the card only when the card comes right under the greeting (the layout can move it).
      setBandH(Math.round((s && s.height && s.top - h.bottom < 40 ? s.bottom : h.bottom + 16) - top));
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(r);
    return () => ro.disconnect();
  }, [desk]);
  const meter = fv ? [fvToday!, fvWeek!, fvWhole!][face] ?? fvWeek! : [
    { tone: todayTone, spent: todaySpent, budget: todayBudget },
    { tone, spent: weekSpent, budget: weekBudget },
    { tone: monthTone, spent: monthBudget - monthLeft, budget: monthBudget }
  ][face] ?? { tone, spent: weekSpent, budget: weekBudget };
  // Over the limit the meter is full and red, even when the budget itself is $0 or below (then there's no share to show).
  useEffect(() => (!live || desk || ui.page ? undefined : holdTopBand()), [live, desk, ui.page]);
  const comingList = (
      <ListCard>
        {upcoming.map((b, i) => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === upcoming.length - 1 ? 'transparent' : LINE}` }}>
            <BillBadge b={b} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{b.name}</span>
              <span style={{ fontSize: 12, color: b.dueColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.dueLabel}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{upcomingAmount(b)}</span>
          </div>
        ))}
        {upcoming.length === 0 && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>All bills paid for {monthName(c.month)}.</div>}
      </ListCard>
  );
  // Newest day first, a line with the day's name over each; "Load another day" adds the next day that has any.
  const recentList = (
      <ListCard>
        {recentDay.days.map(({ date, rows }) => <div key={date}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0 2px' }}>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase', color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{date === c.today ? 'Today' : date === addDays(c.today, -1) ? 'Yesterday' : fmtDay(date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            <span style={{ flex: 1, height: 1, background: LINE }} />
          </div>
          {rows.map((r, i) => {
            const last = i === rows.length - 1;
            if (r.kind === 'expense') { const v = expView(d, r.e, c, stats, true); return <SwipeRow key={r.id} kind="expense" id={r.id}><ExpRow v={v} last={last} onClick={() => openSheet({ name: 'txn', kind: 'expense', id: r.id })} /></SwipeRow>; }
            const t = r.t, acct = d.accounts.find(a => a.id === t.a)?.name;
            const row = <ExpRow last={last} onClick={() => openSheet({ name: 'txn', kind: 'income', id: r.id })}
              v={{ key: r.id, initial: 'pk:money', photoBg: 'none', tint: 'oklch(0.95 0.045 155)', ink: 'oklch(0.42 0.09 155)', note: t.note, meta: ['Income', acct].filter(Boolean).join(' · '), amtFmt: '+' + fmt(t.amt), tagLine: '', amtColor: 'oklch(0.45 0.11 150)' }} />;
            return t.interest ? <div key={r.id}>{row}</div> : <SwipeRow key={r.id} kind="income" id={r.id}>{row}</SwipeRow>;
          })}
        </div>)}
        {recentDay.days.length === 0 && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing yet. Tap + to add an expense or income.</div>}
        {recentDay.more && <button onClick={() => setRecentDays(n => n + 1)} className="hv-n200" style={{ width: '100%', margin: '6px 0 10px', height: 44, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-text)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Load another day</button>}
      </ListCard>
  );

  if (desk && !only) {
    // "Tu semana": the week as a short report, top to bottom (see .impeccable/surfaces/app-src-ui-desk-tsx.md).
    const hidden = d.settings.layouts?.home?.hidden ?? [];
    // Boxes from the catalog and blocks from other screens, in your order (the four basics have their own places here).
    const more = foreignBlocks('home'), moreIds = more.map(b => b.id);
    const deskBoxes = arrange(['pockets', 'friends', 'coming', 'recent', ...BOX_IDS, ...moreIds], d.settings.layouts?.home, [...BOX_IDS, ...moreIds]).shown
      .flatMap(id => [...HOME_BOXES.filter(b => b.id === id).map(b => ({ id, node: <b.C /> })), ...more.filter(b => b.id === id)]);
    const safe = fv ? (view === 'day'
      ? { tone: fvToday!.tone, title: 'Free today', left: fv.today.left, budget: fv.today.budget, spent: fv.today.spent, sub: fvTodaySub! }
      : view === 'week' ? { tone: fvWeek!.tone, title: 'Free this week', left: fv.week.left, budget: fv.week.budget, spent: fv.week.spent, sub: fvWeekSub! }
      : { tone: fvWhole!.tone, title: fvTitle, left: fv.left, budget: fv.budget, spent: fv.spent, sub: fvSub!, note: fvNote }) : view === 'day'
      ? { tone: todayTone, title: 'Safe to spend today', left: todayLeft, budget: todayBudget, spent: todaySpent, sub: todayActive.length ? `of ${fmt(todayBudget)} for ${todayActive.length === all.length ? 'all your pockets' : todayActive.length === 1 ? '1 pocket' : `${todayActive.length} pockets`} today` : 'No pocket has today as a spending day' }
      : view === 'week'
        ? { tone, title: 'Safe to spend this week', left: weekLeft, budget: weekBudget, spent: weekSpent, sub: weekSub }
        : { tone: monthTone, title: `Left to spend in ${monthName(c.month)}`, left: monthLeft, budget: monthBudget, spent: monthBudget - monthLeft, sub: monthDaysLeft === 1 ? `of ${fmt(monthBudget)} · last day of ${monthName(c.month)}` : `of ${fmt(monthBudget)} · ${monthDaysLeft === 1 ? '1 day' : `${monthDaysLeft} days`} left in ${monthName(c.month)}`, extra: savedNote };
    const name = d.settings.name.trim();
    const vt = fvWeek?.tone ?? tone;
    const verdict = vt === SAFE_TONES.green ? (name ? `You're on track, ${name}.` : "You're on track.")
      : fv ? (vt === SAFE_TONES.yellow ? (name ? `Go easy, ${name}.` : 'Go easy.') : (name ? `Money is tight, ${name}.` : 'Money is tight.'))
      : tone === SAFE_TONES.yellow ? (name ? `Go easy this week, ${name}.` : 'Go easy this week.')
        : (name ? `This week is tight, ${name}.` : 'This week is tight.');
    const lines = all.map((p, i) => view === 'day'
      ? { p, left: days[i].left, budget: days[i].allowance, off: !days[i].active ? (days[i].spentToday > 0 ? `Spent ${fmt(days[i].spentToday)} today` : 'Not a spending day') : '' }
      : view === 'week' ? { p, left: p.left, budget: p.budget, off: '' } : { p, left: months[i].left, budget: months[i].budget, off: '' });
    return (
      <div className="dh">
        {/* The cobalt band, as on the phone: the verdict, the Today / Week / Month switch, the number in the middle, three
            glass figures, and the meter along the band's edge. It runs the full width under the top bar. */}
        <section className="dh-hero on-band" data-tour="safe">
          <span className="dh-band" aria-hidden="true">
            <span className="dh-band-p" />
            <span className="dh-meter"><i style={{ width: safe.tone.key === 'red' ? '100%' : pctOf(safe.spent, safe.budget), background: METER[safe.tone.key] }} /></span>
          </span>
          <div className="dh-hero-top">
            <div>
              <p className="dh-date"><span>{fmtDay(c.today, { weekday: 'long', month: 'long', day: 'numeric' })}</span><span aria-hidden="true">·</span><span>{`Week ${c.weekNo} (${weekDays(c.weekStart, c.weekEnd)})`}</span></p>
              <h1 className="dh-verdict">{verdict}</h1>
            </div>
            <div className="dh-hero-tools">
              {mode === 'pockets' && <PButton size={38} />}
              <BandSeg label="Safe to spend" options={[['day', 'Today'], ['week', 'Week'], ['month', fv?.kind === 'trip' ? 'Vacation' : 'Month']]} value={view} onChange={setView} />
              <EyeToggle size={38} tone="#fff" />
            </div>
          </div>
          <DeskSafe {...safe} />
          <div className="dh-glass">
            <button className="band-glass" onClick={() => setUI({ tab: 'accounts' })}>
              <span className="dh-fig-l">Net worth</span>
              <span className="dh-fig-n"><RollingMoney value={assets - debt} chip={false} /></span>
            </button>
            <button className="band-glass" onClick={() => setUI({ tab: 'insights' })}>
              <span className="dh-fig-l">Spent in {monthName(c.month)}</span>
              <span className="dh-fig-n"><RollingMoney value={spent} chip={false} /></span>
            </button>
            <button className="band-glass" onClick={() => setUI({ tab: 'budget' })}>
              <span className="dh-fig-l">Monthly income</span>
              <span className="dh-fig-n"><RollingMoney value={income} chip={false} /></span>
            </button>
          </div>
        </section>

        <AskDue />
        {!hidden.includes('pockets') && mode === 'pockets' && <section className="dh-sec">
          <SectionHead title={getLang() === 'es' ? 'Bolsillos' : 'Pockets'} right={view === 'day' ? 'Today' : view === 'week' ? `Week ${c.weekNo} (${weekDays(c.weekStart, c.weekEnd)})` : `All of ${monthName(c.month)}`} muted />
          {all.length > 0 ? <div className="dh-lines" data-tour="pocket">
            {lines.map(({ p, left, budget, off }) => {
              const pct = budget > 0 ? Math.max(0, Math.min(100, (left / budget) * 100)) : 0;
              return (
                <button key={p.id} className="dh-line" onClick={() => openSheet({ name: 'pocket', id: p.id, view })}>
                  <span className="dh-dot" style={{ backgroundColor: tint(p.hue), color: ink(p.hue) }}>{glyph(p.initial)}<Fill src={p.photoBg} /></span>
                  <span className="dh-name"><b>{p.name}</b><small>{off || (p.period === 'month' ? 'Every month' : p.period === 'half' ? 'Every 15 days' : 'Every week')}</small></span>
                  <span className="dh-track" style={{ backgroundColor: tint(p.hue) }}><span className="bar-fill" style={{ background: mid(p.hue), clipPath: `inset(0 ${100 - pct}% 0 0 round 999px)` }} /></span>
                  <span className="dh-amt"><b style={{ color: left < 0 ? RED : undefined }}>{fmt(left)}</b><small>left of {fmt(budget)}</small></span>
                </button>
              );
            })}
          </div> : <EmptyHint text="No pockets yet. Create them in the Budget tab." onClick={() => setUI({ tab: 'budget' })} />}
        </section>}

        <div className="dh-two">
          {!hidden.includes('coming') && <section className="dh-sec"><SectionHead title="Coming up" right="All payments" onRight={() => setUI({ tab: 'insights' })} />{comingList}</section>}
          {!hidden.includes('recent') && <section className="dh-sec"><SectionHead title="Recent" right="Search" onRight={() => openSheet({ name: 'search' })} />{recentList}</section>}
        </div>

        {!hidden.includes('friends') && <DeskFriends />}
        {/* Boxes added from the catalog, two by two. */}
        {deskBoxes.length > 0 && <div className="dh-two">{deskBoxes.map(b => <section key={b.id} data-block={b.id} className="dh-sec">{b.node}</section>)}</div>}
        <button onClick={() => setUI({ page: 'blocks:home' })} className="hv-n200" style={{ alignSelf: 'center', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><LayoutIcon />Layout</button>
      </div>
    );
  }

  const blocks: Block[] = [
        { id: 'pockets', name: 'Your pockets', desc: 'What is left in each pocket', node: <>
      <SectionHead title={getLang() === 'es' ? 'Bolsillos' : 'Pockets'} right={pocketPage === 0 ? 'Today' : pocketPage === 1 ? `Week ${c.weekNo} (${weekDays(c.weekStart, c.weekEnd)})` : `All of ${monthName(c.month)}`} muted />
      {all.length > 0 && <Pager label="Pockets" names={['today', 'this week', 'this month']} initial={pocketFace} pinned={pocketFace} onPin={i => pinFace('pockets', i)} onPage={setPocketPage} pages={[
        <PocketGrid key="d" tour view="day" items={all.map((p, i) => ({ p, left: days[i].left, budget: days[i].allowance, off: !days[i].active ? (days[i].spentToday > 0 ? `Spent ${fmt(days[i].spentToday)} today` : days[i].next ? `Not today · ${dayLabel(days[i].next!.date, c).slice(0, 3)} ${fmt(days[i].next!.amount)}` : 'Not today') : undefined }))} />,
        <PocketGrid key="w" view="week" items={all.map(p => ({ p, left: p.left, budget: p.budget }))} tour />,
        <PocketGrid key="m" tour view="month" items={all.map((p, i) => ({ p, left: months[i].left, budget: months[i].budget }))} />
      ]} />}
      {all.length === 0 && <EmptyHint text="No pockets yet. Create them in the Budget tab." onClick={() => setUI({ tab: 'budget' })} />}

      </> },
        { id: 'friends', name: 'Friends & trips', desc: 'Who owes you, what you owe, and shared trips', node: <FriendsHomeCard /> },
        { id: 'coming', name: 'Coming up', desc: 'Bills due soon', node: <>
      <SectionHead title="Coming up" right="All payments" onRight={() => setUI({ tab: 'insights' })} />
      {comingList}

      </> },
        { id: 'recent', name: 'Recent', desc: 'Latest expenses and income', node: <>
      <SectionHead title="Recent" right="Search" onRight={() => openSheet({ name: 'search' })} />
      {recentList}
      </> },
        ...HOME_BOXES.map(b => ({ id: b.id, name: b.name, desc: b.desc, node: <b.C /> }))
      ].filter(b => !(mode !== 'pockets' && b.id === 'pockets'));
  // Another screen shows just this one block (added from the block store).
  if (only) return <>{blocks.find(b => b.id === only)?.node}</>;

  return (
    <div ref={root} style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'relative', isolation: 'isolate' }}>
      {/* The page colour under everything below the band (behind the shell, the top half is the band's colour for the pull-down). */}
      <div aria-hidden="true" style={{ position: 'absolute', zIndex: -2, left: -18, right: -18, top: 0, bottom: 'calc(-1 * (var(--tb) + 100px))', background: 'var(--page)' }} />
      {/* The band: from far above (so a pull-down bounce shows colour, not white) down past safe to spend, with a big
          faint p behind the number and the meter along its bottom edge. */}
      <div aria-hidden="true" className="tab-band" data-h={bandH} style={{ position: 'absolute', zIndex: -1, left: -18, right: -18, top: 'calc(-1 * var(--top) - 600px)', height: `calc(${bandH}px + var(--top) + 600px)`, background: 'var(--band)', borderRadius: '0 0 28px 28px', overflow: 'hidden' }}>
        <span className="band-p" />
        {live && !desk && ui.tab === 'home' && !ui.page && <BandPill value={fmt(fv ? [fv.today.left, fv.week.left, fv.left][face] ?? fv.week.left : [todayLeft, weekLeft, monthLeft][face] ?? weekLeft)} word={['today', 'this week', fv?.kind === 'trip' ? 'the vacation' : 'this month'][face]} />}
        <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 8, background: 'rgba(255,255,255,.18)' }}>
          <span style={{ display: 'block', height: '100%', width: meter.tone.key === 'red' ? '100%' : pctOf(meter.spent, meter.budget), background: METER[meter.tone.key], borderRadius: '0 999px 999px 0', transition: 'width .45s var(--ease-out), background-color .3s ease' }} />
        </span>
      </div>
      <div ref={head} className="on-band" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 4px 0', color: '#fff' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,.8)' }}>{fmtDay(c.today, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>{d.settings.name.trim() ? `Hi, ${d.settings.name.trim()}` : 'Hi'}</span>
        </div>
        <div className="desk-hide" style={{ display: 'flex', gap: 8 }}>
          <button data-tour="bell" onClick={() => openSheet({ name: 'notifications' })} aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} style={{ position: 'relative', width: 44, height: 44, borderRadius: 999, background: 'rgba(255,255,255,.16)', border: 0, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
            <I.Bell size={19} />
            {unread > 0 && <span style={{ position: 'absolute', top: 6, right: 6, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999, background: 'var(--color-accent)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 2px var(--band)' }}>{unread > 9 ? '9+' : unread}</span>}
          </button>
          <button data-tour="search" onClick={() => openSheet({ name: 'search' })} aria-label="Search transactions" style={{ width: 44, height: 44, borderRadius: 999, background: 'rgba(255,255,255,.16)', border: 0, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
            <I.Search size={19} />
          </button>
          <button data-tour="profile" onClick={() => setUI({ page: 'settings' })} aria-label="Profile and settings" style={{ width: 44, height: 44, position: 'relative', isolation: 'isolate', borderRadius: 999, background: plusOn(d.settings.plusOff) ? 'none' : 'var(--color-accent-200)', color: 'var(--color-accent-800)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 17, border: 0, padding: 0, cursor: 'pointer' }}>
            {plusOn(d.settings.plusOff) && <GoldRing />}
            {photo ? <span style={{ position: 'relative', width: '100%', height: '100%', display: 'block', borderRadius: 999, overflow: 'hidden' }}><Fill src={photo} /></span> : <span>{d.settings.name.trim().charAt(0).toUpperCase() || 'P'}</span>}
          </button>
        </div>
      </div>

      {/* Safe to spend always stays first, under the greeting: it's what the band is built around, so Edit layout can't move it. */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* All of this sits on the band; the bottom padding leaves room for the meter along the band's edge. */}
      <div ref={safeBox} className="on-band" style={{ paddingBottom: 26, display: 'flex', flexDirection: 'column', gap: 16, color: '#fff' }}>{fv ? <Pager key={fv.kind === 'trip' ? 'trip' : 'safe'} corner={mode === 'pockets' && <PButton corner />} label="Safe to spend" names={['today', 'this week', fv.kind === 'trip' ? 'the vacation' : 'this month']} tabs={['Today', 'Week', fv.kind === 'trip' ? 'Vacation' : 'Month']} initial={safeFace} pinned={safeFace} onPin={i => pinFace('safe', i)} onPage={setFace} pages={[
        <SafeHero key="d" tour title="Free today" left={fv.today.left} alt={inTrip(fv.today.left)} sub={fvTodaySub!} />,
        <SafeHero key="w" tour title="Free this week" left={fv.week.left} alt={inTrip(fv.week.left)} sub={fvWeekSub!} />,
        <SafeHero key="m" tour title={fvTitle} left={fv.left} alt={inTrip(fv.left)} sub={fvSub!} note={fvNote} />
      ]} /> : <Pager key="safe" corner={<PButton corner />} label="Safe to spend" names={['today', 'this week', 'this month']} tabs={['Today', 'Week', 'Month']} initial={safeFace} pinned={safeFace} onPin={i => pinFace('safe', i)} onPage={setFace} pages={[
        <SafeHero key="d" tour title="Safe to spend" left={todayLeft}
          sub={todayActive.length ? `of ${fmt(todayBudget)} for ${todayActive.length === all.length ? 'all your pockets' : todayActive.length === 1 ? '1 pocket' : `${todayActive.length} pockets`} today` : 'No pocket has today as a spending day'} />,
        <SafeHero key="w" tour title="Safe to spend" left={weekLeft} sub={weekSub} />,
        <SafeHero key="m" tour title={`Left to spend in ${monthName(c.month)}`} left={monthLeft} sub={monthDaysLeft === 1 ? `of ${fmt(monthBudget)} · last day of the month` : `of ${fmt(monthBudget)} · ${monthDaysLeft === 1 ? '1 day' : `${monthDaysLeft} days`} left in the month`} extra={savedNote} />
      ]} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
        <div onClick={() => setUI({ tab: 'accounts' })} className="band-glass">
          <span style={{ fontSize: 12.5, opacity: 0.96 }}>Net worth</span>
          <span style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}><RollingMoney value={assets - debt} chip={false} /></span>
        </div>
        <div onClick={() => setUI({ tab: 'insights' })} className="band-glass">
          <span style={{ fontSize: 12.5, opacity: 0.96, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Spent in {monthName(c.month)}</span>
          <span style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}><RollingMoney value={spent} chip={false} /></span>
        </div>
      </div></div>

      </div>
      <AskDue />

      {uncat > 0 && <button onClick={() => openSheet({ name: 'sort' })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 20, border: 0, background: 'var(--surface)', color: 'var(--color-text)', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
        <span style={{ width: 36, height: 36, borderRadius: 12, background: 'var(--brand-tint)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 16, fontWeight: 800 }}>?</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{uncat === 1 ? 'You have 1 expense without a category' : `You have ${uncat} expenses without a category`}</span>
          <span style={{ fontSize: 12.5, color: 'var(--color-neutral-700)' }}>Tap to sort them</span>
        </span>
        <I.Chevron size={16} />
      </button>}

      <Blocks page="home" title="Home screen" blocks={blocks} extras={BOX_IDS} />
    </div>
  );
}

/** Below $0 is always red, even when the budget itself went negative (lib/band.ts). */
const toneOf = (r: number, left = 0) => SAFE_TONES[bandOf(r, left)];
/** The meter along the band's edge, in Colombia's colours. */
const METER: Record<string, string> = { green: 'var(--meter-ok)', yellow: 'var(--meter-warn)', red: 'var(--meter-bad)' };

/** Side-by-side pages you swipe between, with dots below. Opens on page `initial`. */
function Pager({ pages, label, names, tabs, initial = 0, onPage, pinned, onPin, corner }: { pages: ReactNode[]; label: string; names: string[]; tabs?: string[]; initial?: number; onPage?: (i: number) => void; pinned?: number; onPin?: (i: number) => void; corner?: ReactNode }) {
  const [i, setI] = useState(initial);
  const box = useRef<HTMLDivElement>(null);
  const step = () => (box.current ? box.current.clientWidth + 10 : 1);
  useLayoutEffect(() => { box.current?.scrollTo({ left: initial * step() }); }, []);
  // The row is as tall as the page showing, so a short card doesn't keep the tallest one's empty space.
  const [h, setH] = useState<number>();
  useLayoutEffect(() => {
    const pg = box.current?.children[i] as HTMLElement | undefined;
    if (!pg) return;
    const ro = new ResizeObserver(() => setH(pg.offsetHeight));
    ro.observe(pg);
    return () => ro.disconnect();
  }, [i]);
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const n = Math.round(e.currentTarget.scrollLeft / step());
    if (n !== i) { setI(n); onPage?.(n); }
  };
  const go = (n: number) => box.current?.scrollTo({ left: n * step(), behavior: 'smooth' });
  const pin = onPin && <button onClick={() => onPin(i)} aria-pressed={pinned === i} aria-label={pinned === i ? `${label} opens on ${names[i]}` : `Always open ${label} on ${names[i]}`}
    className="hit pr97" style={tabs
      ? { position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', width: 34, height: 34, borderRadius: 999, border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: pinned === i ? 'transparent' : 'rgba(255,255,255,.16)', color: '#fff', opacity: pinned === i ? 0.6 : 1 }
      : { position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', height: 28, padding: '0 10px', borderRadius: 999, border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700,
        background: pinned === i ? 'transparent' : 'var(--surface)', color: pinned === i ? 'var(--color-neutral-500)' : 'var(--color-text)' }}>
    <I.Pin size={13} />{!tabs && (pinned === i ? 'Pinned' : 'Pin')}
  </button>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* With tabs (Home's band), a Today / Week / Month switch sits above the pages instead of dots below. */}
      {tabs && <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
        {corner}
        <BandSeg label={label} options={tabs.map((t, k): [string, string] => [String(k), t])} value={String(i)} onChange={k => go(Number(k))} />
        {pin}
      </div>}
      {/* The height lives on a clipping wrapper, never on the scroller: resizing a snap scroller mid-swipe leaves iOS stuck between pages. */}
      <div style={{ height: h, overflow: 'hidden', transition: 'height .25s cubic-bezier(.32,.72,0,1)' }}>
      <div ref={box} onScroll={onScroll} className="noscroll" aria-roledescription="carousel" aria-label={label}
        style={{ display: 'flex', gap: 10, overflowX: 'auto', scrollSnapType: 'x mandatory', overscrollBehaviorX: 'contain', alignItems: 'flex-start' }}>
        {pages.map((pg, k) => <div key={k} aria-hidden={k !== i} style={{ flex: '0 0 100%', minWidth: 0, scrollSnapAlign: 'start', scrollSnapStop: 'always', display: 'flex', flexDirection: 'column' }}>{pg}</div>)}
      </div>
      </div>
      {!tabs && <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 7 }}>
        {pages.map((_, k) => <button key={k} aria-label={`${label}: ${names[k]}`} aria-current={k === i} onClick={() => go(k)}
          style={{ border: 0, background: 'transparent', padding: '12px 3px', margin: '-12px 0', cursor: 'pointer' }}>
          <span style={{ display: 'block', width: k === i ? 18 : 7, height: 7, borderRadius: 99, background: k === i ? 'var(--color-text)' : 'var(--color-neutral-300)', transition: 'width .2s, background .2s' }} />
        </button>)}
        {/* Pin: this page is the one the card opens on. Filled when the page showing is the pinned one. */}
        {pin}
      </div>}
    </div>
  );
}

/** Safe to spend on Home's band (phone): centred and white, no box of its own; its state shows on the band's meter. */
function SafeHero({ title, left: leftNow, sub, alt, tour, extra, note }: { title: string; left: number; sub: string; alt?: string; tour?: boolean; extra?: ReactNode; /** A small chip under the number. */ note?: string }) {
  const left = useSettled(leftNow);
  return (
    <div data-tour={tour ? 'safe' : undefined} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 2, padding: '10px 0 2px', color: '#fff' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 600 }}>{title}<EyeToggle size={28} tone="#fff" /></span>
      <span style={{ fontSize: 52, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.05 }}><RollingMoney value={left} /></span>
      {alt && <span style={{ fontSize: 17, fontWeight: 700 }}>{alt}</span>}
      <span style={{ fontSize: 13.5, color: 'rgba(255,255,255,.82)' }}>{sub}</span>
      {note && <span className="note-pill" style={{ marginTop: 6 }}>{note}</span>}
      {extra && <div className="band-note" style={{ alignSelf: 'stretch', textAlign: 'left' }}>{extra}</div>}
    </div>
  );
}

function PocketGrid({ items, tour, view }: { items: { p: PocketStats; left: number; budget: number; off?: string }[]; tour?: boolean; view: PocketView }) {
  const { data: { expenses } } = useApp();
  // Numbers wait for the sheet to close, so the ticket of the expense just added is seen falling in (.tk in styles.css).
  const now = useSettled(useMemo(() => ({ items, expenses }), [items, expenses]));
  const last = useRef(now), born = useRef(Date.now()), fall = useRef<{ e: Expense; before: typeof items } | null>(null), [landed, setLanded] = useState('');
  if (last.current.expenses !== now.expenses) {
    const old = new Set(last.current.expenses.map(e => e.id)), added = now.expenses.filter(e => !old.has(e.id)), e = added[0];
    const leftOf = (l: typeof items) => l.find(x => x.p.id === e?.p)?.left;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || moneyHidden() || Date.now() - born.current < 1500;
    fall.current = !still && added.length === 1 && leftOf(last.current.items) !== leftOf(now.items) ? { e, before: last.current.items } : null;
  }
  last.current = now;
  const f = fall.current && fall.current.e.id !== landed ? fall.current : null, at = f ? now.items.findIndex(x => x.p.id === f.e.p) : -1;
  // The pocket keeps its old number until the ticket is in.
  const shown = now.items.map((x, i) => (i === at && f!.before.find(y => y.p.id === x.p.id)) || x);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
      {shown.map(({ p, left, budget, off }, i, all) => (
        <PocketHold key={p.id} id={p.id} landed={!!landed && fall.current?.e.id === landed && fall.current.e.p === p.id} ticket={i === at ? f!.e : undefined} onLanded={setLanded} name={p.name} hue={p.hue} left={p.left} tour={tour ? 'pocket' : undefined} onOpen={() => openSheet({ name: 'pocket', id: p.id, view })} style={{ ['--pt' as string]: vivid(p.hue), ['--pi' as string]: ink(p.hue), ['--pg' as string]: glassOn(p.hue), gridColumn: i === all.length - 1 && i % 2 === 0 ? '1 / -1' : undefined }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 9, minHeight: 38 }}>
            <span className="pk-dot">{glyph(p.initial)}<Fill src={p.photoBg} /></span>
            <span style={{ minWidth: 0, fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'break-word' }}>{p.name}</span>
          </span>
          {off ? <>
            <span style={{ marginTop: 12, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.45 }}>{left < 0 ? fmt(left) : 'No spending today'}</span>
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>{off}</span>
          </> : <>
            <span style={{ marginTop: 12, fontSize: 24, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.15, color: left < 0 ? RED : undefined }}><RollingMoney value={left} chip={false} /></span>
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '-0.02em' }}>left of {fmt(budget)}{view === 'day' ? ' today' : view === 'week' && p.period !== 'week' ? ` · until ${shortDate(p.to)}` : ''}</span>
            <span className="meter" aria-hidden="true"><i style={{ transform: `translateX(${budget > 0 ? Math.min(1, Math.max(0, left) / budget) * 100 - 100 : -100}%)` }} /></span>
          </>}
        </PocketHold>
      ))}
    </div>
  );
}

function EmptyHint({ text, onClick }: { text: string; onClick: () => void }) {
  return <div onClick={onClick} style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, fontSize: 15, color: 'var(--color-neutral-700)', cursor: 'pointer' }}>{text}</div>;
}

/** Under "This month": what the month's finished weeks left over (or went over). That money is gone once a week closes. */
function SavedNote({ amt, weeks }: { amt: number; weeks: boolean }) {
  const up = amt > 0;
  return (
    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--surface)', borderRadius: 14, padding: '10px 12px', color: 'var(--color-neutral-900)' }}>
      <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: up ? 'var(--stamp-tint)' : 'var(--color-accent-100)', color: up ? 'var(--stamp)' : 'var(--color-accent-800)' }}>
        {up ? <I.Check size={16} sw={2.6} /> : <I.Alert size={16} sw={2.4} />}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <b style={{ fontSize: 15 }}>{up ? `You had ${fmt(amt)} left over` : `You went ${fmt(-amt)} over`}</b>
        <small style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{weeks ? 'in weeks that already closed this month' : 'in periods that already closed this month'}</small>
      </span>
    </div>
  );
}

/** The desktop safe-to-spend panel: the card with the faint p, wide, with a Today / Week / Month switch instead of swiping. */
/** Safe to spend on the desktop band: centred and white, like the phone; its state shows on the band's meter. */
function DeskSafe({ title, left: leftNow, sub, extra, note }: { title: string; left: number; sub: string; extra?: ReactNode; note?: string }) {
  const left = useSettled(leftNow);
  return (
    <div className="dh-safe">
      <span className="dh-safe-title">{title}</span>
      <div className="dh-safe-num"><RollingMoney value={left} /></div>
      <span className="dh-safe-sub">{sub}</span>
      {note && <span className="note-pill" style={{ marginTop: 6 }}>{note}</span>}
      {extra && <div className="band-note dh-safe-extra">{extra}</div>}
    </div>
  );
}

/** The P in the corner of Home's card: on, the big number counts your pockets; off, all your money (`settings.homeAll`).
 *  It changes only Home: the pockets keep working in Budget. Off it just dims, like a light turned down. */
function PButton({ size = 34, corner }: { size?: number; corner?: boolean }) {
  const { data: d } = useApp(), on = !d.settings.homeAll;
  const flip = () => { setData(x => ({ settings: { ...x.settings, homeAll: on || undefined } })); flash(on ? 'Counting all your money' : 'Counting with your pockets'); };
  return (
    <button data-tour="p" onClick={flip} aria-pressed={on} aria-label="Count with your pockets" className="hit pr97"
      style={{ ...(corner ? { position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)' } as const : {}), width: size, height: size, flex: 'none', borderRadius: 999, border: 0, padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: `rgba(255,255,255,${on ? 0.22 : 0.1})`, transition: 'background .2s' }}>
      <PMark h={Math.round(size * 0.56)} coin={on} />
    </button>
  );
}

/** The logo's lowercase p (Plus Jakarta Sans 800, as in public/pockets-p.svg), white, with the gold coin in its hole. */
function PMark({ h, coin }: { h: number; coin: boolean }) {
  const id = 'pcoin' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg width={Math.round(h * 585 / 758)} height={h} viewBox="0 0 585 758" aria-hidden="true" style={{ display: 'block', opacity: coin ? 1 : 0.55, transition: 'opacity .2s' }}>
      <defs><radialGradient id={id} cx=".38" cy=".3" r=".8"><stop offset="0" stopColor="#fffbe8" /><stop offset=".6" stopColor="#ffe680" /><stop offset="1" stopColor="#FCD116" /></radialGradient></defs>
      <path transform="translate(-55 558) scale(1 -1)" d="M55 -200V546H195V442L182 472Q209 513 255.5 535.5Q302 558 362 558Q440 558 503.0 520.0Q566 482 603.0 417.5Q640 353 640 273Q640 194 603.5 129.0Q567 64 504.0 26.0Q441 -12 361 -12Q305 -12 257.5 8.5Q210 29 181 69L205 100V-200ZM343 123Q385 123 417.0 142.0Q449 161 467.0 195.0Q485 229 485 273Q485 317 467.0 350.5Q449 384 417.0 403.5Q385 423 343 423Q303 423 271.5 404.0Q240 385 222.5 351.0Q205 317 205 273Q205 229 222.5 195.0Q240 161 271.5 142.0Q303 123 343 123Z" fill="#fff" />
      {coin && <circle cx="290" cy="285" r="112" fill={`url(#${id})`} />}
    </svg>
  );
}
