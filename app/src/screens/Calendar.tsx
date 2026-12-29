import { ScreenBand } from '../ui/ScreenBand';
import { useRef, useState } from 'react';
import { useSettled } from '../ui/RollingMoney';
import { Seal, StreakStrip, ZeroDayButton } from '../ui/Streak';
import { BandTop } from '../ui/BandTop';
import { useDesk } from '../ui/Desk';
import { ACHIEVEMENTS, RESTORES_PER_MONTH, bestStreak, currentStreak, canRestore, lateDays, restoresLeft, sealedDays, toggleRestore } from '../lib/achievements';
import { haptic } from '../ui/haptic';
import { glyph } from '../ui/PocketIcons';
import { SwipeRow } from '../ui/SwipeRow';
import { getLang } from '../lib/i18n';
import { useApp, openSheet, setData, setUI, flash, getData } from '../lib/store';
import { SubPage } from './Reports';
import { ALL_WEEK, WEEKDAYS, WEEKEND, nightly, remindersOf } from '../lib/customReminders';
import { DAY_LETTERS, uid } from '../lib/derive';
import { pushOn } from '../lib/push';
import { NOTIF_TONE, NotifIcon } from '../sheets/ScheduleSheets';
import { openTripLink } from '../lib/tripNotify';
import type { Notif } from '../lib/types';
import { LINE, RED, TEXT, ink, tint } from '../lib/constants';
import { ctxOf, fmt, myExpenses } from '../lib/derive';
import { daysInMonth, fmtDay, monthLabel, monthName, parse, prevMonthKey, relDay, shortDate, todayISO } from '../lib/dates';
import { eventsOn } from '../lib/schedule';
import { BillBadge, Fill, ListCard, SectionHead, Toggle, expView } from '../ui/bits';
import * as I from '../ui/icons';
import { BandNumber } from '../ui/PageBand';
import { applyOccurrence, billAmount, isAsk, undoOccurrence } from '../lib/schedule';
import { monthFixed, startedBy, type BillRow } from '../lib/bills';

const CARD = '#2a78d6', GREEN = 'oklch(0.62 0.12 160)', GREEN_TEXT = 'var(--money-in)', BILL = 'var(--color-accent)', SPEND = 'var(--color-neutral-400)';
const pad = (n: number) => String(n).padStart(2, '0');
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${pad(mo + 1)}`; };

export default function CalendarScreen() {
  const { data: d } = useApp(), desk = useDesk();
  const c = ctxOf(d), streak = currentStreak(d, c.today), best = bestStreak(d, c.today), earned = Object.keys(d.trophies ?? {}).length;
  const [month, setMonth] = useState(c.month);
  const [sel, setSel] = useState(c.today);
  // Clean view: no streak colours, dots or legend. Remembered on this device only.
  const [clean, setClean] = useState(() => { try { return localStorage.getItem('pockets-cal-clean') === '1'; } catch { return false; } });
  const flip = () => { const v = !clean; setClean(v); try { localStorage.setItem('pockets-cal-clean', v ? '1' : '0'); } catch { /* private mode */ } };

  const n = daysInMonth(month);
  const lead = (parse(month + '-01').getDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);

  const spentOn = (date: string) => myExpenses(d).filter(e => e.date === date);
  const incomeOn = (date: string) => (d.incomes || []).filter(t => t.date === date);
  const amountText = (b: typeof d.bills[number]) => (b.kind === 'CardPayment' && b.payMode !== 'fixed' ? billAmount(b) : `${b.kind === 'Income' ? '+' : '−'}${billAmount(b)}`);

  const selEvents = eventsOn(d, sel);
  const selSpent = spentOn(sel).sort((x, y) => y.ts - x.ts).map(e => expView(d, e, c));
  const selIncome = incomeOn(sel).filter(t => !selEvents.some(ev => ev.b.id === t.ruleId && ev.paid));
  const selDay = Number(sel.slice(8, 10));

  const sealed = sealedDays(d), late = lateDays(d), zero = new Set(d.zeroDays ?? []), restored = new Set(d.restoredDays ?? []);
  // Days missed are red from the first day ever logged up to yesterday.
  const firstDay = [...sealed, ...late].sort()[0] ?? c.today;
  const go = (m: string) => { setMonth(m); setSel(m === c.month ? c.today : `${m}-01`); };

  return (
    <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ScreenBand tab="calendar" pill={{ value: streak === 1 ? '1 day' : `${streak} days`, word: 'in a row' }} />
      <div style={{ padding: '4px 4px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span className="band-title"><small>Your money and your streak</small>Calendar</span>
        <button onClick={flip} aria-pressed={clean} className="hv-n200" style={{ flex: 'none', height: 44, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: clean ? 'transparent' : desk ? 'var(--stamp)' : '#c9b8ff', border: clean ? '1.5px solid currentColor' : 0 }} />{clean ? 'Show colors' : 'Hide colors'}
        </button>
      </div>

      {desk ? <StreakStrip /> : <BandTop label="Days in a row" amount={<button onClick={() => setUI({ page: 'streak' })} aria-label="Show my streak stamp big">{streak === 1 ? '1 day' : `${streak} days`}</button>}
        sub={best > 0 ? (best === 1 ? 'Best streak: 1 day' : `Best streak: ${best} days`) : 'Log an expense or tap "I spent nothing"'}
        nav={<div className="hero-seg band-months"><button onClick={() => go(prevMonthKey(month))} aria-label="Previous month"><I.ChevronLeft size={16} /></button><button onClick={() => go(c.month)}>{monthLabel(month)}</button><button onClick={() => go(nextMonth(month))} aria-label="Next month"><I.Chevron size={16} /></button></div>}
        tiles={[{ label: 'Achievements', value: `${earned} of ${ACHIEVEMENTS.length}`, onClick: () => setUI({ page: 'trophies' }), mark: <span className="band-seal"><Seal n={streak} small /></span> },
          { label: 'Left to pay', value: fmt(monthFixed(d, c).left), onClick: () => setUI({ page: 'fixed' }) }]} />}

      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '16px 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {desk && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button onClick={() => go(prevMonthKey(month))} aria-label="Previous month" className="hv-n200" style={{ width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><I.ChevronLeft size={18} /></button>
          <span onClick={() => go(c.month)} style={{ fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>{monthLabel(month)}</span>
          <button onClick={() => go(nextMonth(month))} aria-label="Next month" className="hv-n200" style={{ width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><I.Chevron size={18} /></button>
        </div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 2 }}>
          {(getLang() === 'es' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((w, i) => <span key={i} style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-600)', padding: '2px 0 4px' }}>{w}</span>)}
          {cells.map((date, i) => {
            if (!date) return <span key={i} />;
            const ev = eventsOn(d, date), on = date === sel, isToday = date === c.today;
            // Streak: a day with an expense is washed in teal, a day marked "nothing spent" in lavender.
            // A day whose expenses were all logged on a later day is red: it doesn't count for the streak.
            const stamp = clean ? null : restored.has(date) ? 'restored' : late.has(date) ? 'late' : !sealed.has(date) ? (date >= firstDay && date < c.today ? 'missed' : null) : zero.has(date) && !d.expenses.some(e => e.date === date) ? 'zero' : 'spent';
            // Logged that day: lavender. Nothing spent: teal wash. Logged later: yellow. Not logged: red.
            const [sBg, sFg] = stamp === 'spent' || stamp === 'restored' ? ['var(--stamp-tint)', 'var(--stamp)'] : stamp === 'zero' ? ['color-mix(in srgb, var(--brand) 13%, transparent)', TEXT] : stamp === 'late' ? ['var(--safe-y-bg)', 'var(--safe-y-amt)'] : stamp === 'missed' ? ['var(--safe-r-bg)', 'var(--safe-r-amt)'] : ['transparent', ''];
            const dots = clean ? [] : [
              ...(ev.some(e => e.b.kind === 'Income') || incomeOn(date).length ? [GREEN] : []),
              ...(ev.some(e => (e.b.kind === 'Bill' || e.b.kind === 'Subscription') && !e.b.notMine) ? [BILL] : []),
              ...(ev.some(e => e.b.kind === 'CardPayment') ? [CARD] : []),
              ...(spentOn(date).some(e => !e.ruleId) ? [SPEND] : [])
            ];
            return (
              <button key={date} onClick={() => setSel(date)} aria-label={fmtDay(date, { weekday: 'long', month: 'long', day: 'numeric' })}
                style={{ height: 46, borderRadius: 14, border: 0, padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
                  background: on ? TEXT : sBg,
                  color: on ? 'var(--on-text)' : sFg || (isToday ? 'var(--brand)' : date < c.today ? 'var(--color-neutral-600)' : TEXT),
                  // A restored day looks stamped, with a dashed ring so you can tell it was brought back.
                  outline: isToday && !on ? '2px dashed var(--brand)' : stamp === 'restored' && !on ? '1.5px dashed var(--stamp)' : 'none', outlineOffset: -2, transition: 'background .15s' }}>
                <span style={{ fontSize: 15, fontWeight: isToday || on ? 700 : 600, lineHeight: 1 }}>{Number(date.slice(8))}</span>
                <span style={{ display: 'flex', gap: 3, height: 5 }}>{dots.map((col, j) => <span key={j} style={{ width: 5, height: 5, borderRadius: 999, background: on && col === SPEND ? 'rgba(255,255,255,.6)' : col }} />)}</span>
              </button>
            );
          })}
        </div>
        {/* Legend in two lines: what the dots mean (money), then what the day colours mean (streak). */}
        <div style={{ display: clean ? 'none' : 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)', paddingTop: 4 }}>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
            {[[GREEN, 'Income'], [BILL, 'Bills'], ...(d.bills.some(b => b.kind === 'CardPayment') ? [[CARD, 'Cards']] : []), [SPEND, 'Spending']].map(([col, l]) => (
              <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: col }} />{l}</span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
            {[['var(--stamp-tint)', 'var(--stamp)', 'Stamped'], ['color-mix(in srgb, var(--brand) 13%, transparent)', 'var(--color-text)', 'Nothing spent'], ['var(--safe-y-bg)', 'var(--safe-y-amt)', 'Logged late'], ['var(--safe-r-bg)', 'var(--safe-r-amt)', 'Not logged']].map(([bg, fg, l]) => (
              <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 5, background: bg, color: fg, fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>1</span>{l}</span>
            ))}
            {restored.size > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 5, background: 'var(--stamp-tint)', outline: '1.5px dashed var(--stamp)', outlineOffset: -1.5 }} />Restored</span>}
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 5, outline: '1.5px dashed var(--brand)', outlineOffset: -1.5 }} />Today</span>
          </div>
        </div>
      </div>

      <RestoreCard day={sel} today={c.today} missed={!clean && !sealed.has(sel) && sel < c.today && sel >= firstDay} restored={restored.has(sel)} />

      <SectionHead title={relDay(sel, c.today) === 'Today' ? 'Today' : fmtDay(sel, { weekday: 'long', month: 'short', day: 'numeric' })} right="Add here" onRight={() => openSheet({ name: 'add', date: sel })} />
      <ListCard>
        {selEvents.map(({ b, paid, auto, past }, i) => {
          const inc = b.kind === 'Income';
          const status = b.notMine && !inc ? 'Not paid by you' : paid ? (inc ? 'Received' : 'Paid') : past ? (auto ? 'Skipped' : 'Not ticked off') : auto ? 'Auto' : 'Reminder';
          const acct = d.accounts.find(a => a.id === b.acct)?.name;
          return (
            <div key={b.id} onClick={() => openSheet({ name: 'schedule', id: b.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === selEvents.length - 1 && !selSpent.length && !selIncome.length ? 'transparent' : LINE}`, cursor: 'pointer' }}>
              <BillBadge b={b} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
                <span style={{ fontSize: 12, color: paid ? GREEN_TEXT : 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[status, acct].filter(Boolean).join(' · ')}</span>
              </div>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: inc ? GREEN_TEXT : b.notMine ? 'var(--color-neutral-600)' : TEXT }}>{amountText(b)}</span>
            </div>
          );
        })}
        {selIncome.map((t, i) => (
          <SwipeRow key={t.id} kind="income" id={t.id}><div onClick={() => openSheet({ name: 'txn', kind: 'income', id: t.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === selIncome.length - 1 && !selSpent.length ? 'transparent' : LINE}`, cursor: 'pointer' }}>
            <div style={{ width: 40, height: 40, borderRadius: 999, background: tint(150), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flex: 'none', color: ink(150) }}>{glyph('pk:money')}</div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{t.note}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Income · {d.accounts.find(a => a.id === t.a)?.name || ''}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: GREEN_TEXT }}>+{fmt(t.amt)}</span>
          </div></SwipeRow>
        ))}
        {selSpent.map((v, i) => (
          <SwipeRow key={v.key} kind="expense" id={v.key}><div onClick={() => openSheet({ name: 'txn', kind: 'expense', id: v.key })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === selSpent.length - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
            <span style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: v.tint, position: 'relative', overflow: 'hidden', color: v.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 15, flex: 'none' }}>{glyph(v.initial)}<Fill src={v.photoBg} /></span>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{v.note}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{v.meta}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{v.amtFmt}</span>
          </div></SwipeRow>
        ))}
        {!selEvents.length && !selSpent.length && !selIncome.length && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing on this day.</div>}
      </ListCard>
      {late.has(sel) && <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--safe-r-label)', fontWeight: 600 }}>This day was logged later, so it doesn't count for your streak.</span>}
      <ZeroDayButton day={sel} />

      <EveryMonth />
      <button data-tour="add-schedule" onClick={() => openSheet({ name: 'schedule', id: null, day: selDay })} className="hv-white" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Add income, bill or subscription
      </button>

      <RemindersBlock />
      <NotificationCenter />
    </div>
  );
}

/** Calendar's "Every month": one big card with what your scheduled items cost this month; tapping it opens the full list. */
function EveryMonth() {
  const { data: d } = useApp();
  const f = monthFixed(d, ctxOf(d));
  return <>
    <SectionHead title="Subscriptions and other bills" />
    {f.groups.length ? <FixedCard f={f} open={() => setUI({ page: 'fixed' })} /> : <ListCard><div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing scheduled yet. Add your salary, rent or subscriptions.</div></ListCard>}
  </>;
}

/** The month's fixed costs (everything scheduled that you pay), and a bar of how much of what comes in they take. */
function FixedCard({ f, open }: { f: ReturnType<typeof monthFixed>; open?: () => void }) {
  const { data: d } = useApp();
  const c = ctxOf(d), left = f.income - f.fixed;
  const dot = (bg: string) => <span style={{ width: 8, height: 8, borderRadius: 9, background: bg, flex: 'none' }} />;
  return (
    <div role={open ? 'button' : undefined} tabIndex={open ? 0 : undefined} onClick={open} onKeyDown={open && (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } })}
      className={open ? 'hv-n100' : undefined} style={{ background: 'var(--surface)', borderRadius: 24, padding: '18px 18px 16px', display: 'flex', flexDirection: 'column', gap: 12, cursor: open ? 'pointer' : 'default' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{`Fixed costs in ${monthName(c.month)}`}</span>
          <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>{fmt(f.fixed)}</span>
        </div>
        {open && <I.Chevron size={20} color="var(--color-neutral-500)" />}
      </div>
      {f.income > 0 && <>
        <div role="img" aria-label={`${fmt(f.fixed)} of ${fmt(f.income)}`} style={{ display: 'flex', gap: 3, height: 10 }}>
          <span style={{ flex: Math.max(f.fixed, 1), borderRadius: 999, background: 'var(--brand)' }} />
          {left > 0 && <span style={{ flex: left, borderRadius: 999, background: GREEN }} />}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 13, color: 'var(--color-neutral-700)', fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{dot('var(--brand)')}Fixed costs</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: left < 0 ? RED : undefined }}>{dot(left < 0 ? RED : GREEN)}{left < 0 ? `${fmt(-left)} more than comes in` : `${fmt(left)} left over`}</span>
        </div>
      </>}
      {/* On Calendar the card also says what's next to pay; the page it opens has everything, to tick off. */}
      {open && f.fixed > 0 && <div style={{ display: 'flex', flexDirection: 'column', marginTop: 2 }}>
        {f.due.slice(0, 2).map(r => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: `1px solid ${LINE}` }}>
            <BillBadge b={r} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
              <span style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: r.dueColor }}>{r.dueLabel}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{billAmount(r)}</span>
          </div>
        ))}
        {!f.due.length && <span style={{ padding: '12px 0', borderTop: `1px solid ${LINE}`, fontSize: 14, color: 'var(--color-neutral-700)' }}>All paid this month.</span>}
        <span style={{ paddingTop: 12, borderTop: `1px solid ${LINE}`, textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--brand)' }}>See all</span>
      </div>}
    </div>
  );
}

/** "PAID" under the amount. It lands like a rubber stamp when the item gets paid while you look, once any sheet has closed. */
function PaidStamp({ paid }: { paid: boolean }) {
  const shown = useSettled(paid), was = useRef(shown);
  if (!shown) was.current = false;
  return shown ? <span className={'paid-stamp' + (was.current ? '' : ' hit')}>Paid</span> : null;
}

/** Every scheduled item this month in one calm card per kind with its total; tick a bill or subscription once it's paid. */
export function FixedPage() {
  const { data: d } = useApp();
  const c = ctxOf(d), f = monthFixed(d, c);
  const toggle = (id: string) => {
    const x = getData(), b = x.bills.find(y => y.id === id);
    if (!b) return;
    haptic();
    // One that asks opens "Did you pay it?", where this month's amount can be changed.
    if (!b.paidMonths.includes(c.month) && isAsk(b, x)) return openSheet({ name: 'billAsk', id, month: c.month });
    setData(b.paidMonths.includes(c.month) ? undoOccurrence(x, b, c.month) : applyOccurrence(x, b, c.month, c.today));
  };
  const title = { Bill: 'Rent and bills', Subscription: 'Subscriptions', CardPayment: 'Card payments', Income: 'Your income' } as const;
  const num = { fontVariantNumeric: 'tabular-nums' } as const;
  const row = (r: BillRow) => {
    const inc = r.kind === 'Income', on = startedBy(r), tick = !inc && r.kind !== 'CardPayment' && !r.others && on;
    const sub = r.others ? `${shortDate(r.due)} · Not paid by you` : !on ? `Starts ${shortDate(r.start!)}` : inc ? [r.paid ? 'Received' : shortDate(r.due), r.acctName].filter(Boolean).join(' · ') : tick && r.paid && r.acctName ? r.acctName : r.dueLabel;
    const quiet = r.others || !on || (r.paid && !inc);
    return (
      <div key={r.id} onClick={() => openSheet({ name: 'schedule', id: r.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: `1px solid ${LINE}`, cursor: 'pointer' }}>
        <BillBadge b={r} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: quiet ? 'var(--color-neutral-600)' : TEXT }}>{r.name}</span>
          <span style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: tick && !r.paid ? r.dueColor : 'var(--color-neutral-700)' }}>{sub}</span>
        </div>
        <span style={{ ...num, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, fontSize: 15, lineHeight: 1.3, fontWeight: 700, whiteSpace: 'nowrap', color: inc ? GREEN_TEXT : quiet ? 'var(--color-neutral-600)' : TEXT }}>
          <span>{inc ? '+' : ''}{billAmount(r)}</span>
          {tick && <PaidStamp paid={r.paid} />}
        </span>
        {tick && <button onClick={e => { e.stopPropagation(); toggle(r.id); }} aria-label={r.paid ? 'Mark unpaid' : 'Mark paid'} aria-pressed={r.paid} style={{ width: 44, height: 44, margin: '-6px -8px -6px -4px', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <span style={{ width: 28, height: 28, borderRadius: 999, boxSizing: 'border-box', border: r.paid ? 0 : '2px solid var(--color-neutral-300)', background: r.paid ? GREEN : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{r.paid && <I.Check size={15} />}</span>
        </button>}
      </div>
    );
  };
  return (
    <SubPage title="Subscriptions and other bills" back={() => setUI({ page: null })} backLabel="Back to calendar" top={f.groups.length > 0 && <BandNumber label={`Fixed costs in ${monthName(c.month)}`} value={fmt(f.fixed)}
      sub={f.income > 0 ? f.income < f.fixed ? `${fmt(f.fixed - f.income)} more than comes in` : `${fmt(f.income - f.fixed)} left over` : undefined} />}>
      {f.groups.map(g => (
        <div key={g.kind} style={{ background: 'var(--surface)', borderRadius: 24, padding: '14px 16px 2px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, paddingBottom: 10 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em' }}>{title[g.kind]}</span>
              {g.kind === 'Subscription' && g.total > 0 && <span style={{ ...num, fontSize: 12, color: 'var(--color-neutral-600)' }}>{`${fmt(g.total * 12)} a year`}</span>}
            </span>
            <span style={{ ...num, fontSize: 16, fontWeight: 800, whiteSpace: 'nowrap', color: g.kind === 'Income' ? GREEN_TEXT : TEXT }}>{g.kind === 'Income' ? '+' : ''}{fmt(g.total)}</span>
          </div>
          {g.rows.map(row)}
        </div>
      ))}
      <button onClick={() => openSheet({ name: 'schedule', id: null })} className="hv-white" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Add income, bill or subscription
      </button>
    </SubPage>
  );
}

const dayText = (days: number[]) => same(days, ALL_WEEK) ? 'Every day' : same(days, WEEKDAYS) ? 'Weekdays' : same(days, WEEKEND) ? 'Weekends' : [...days].sort().map(k => DAY_LETTERS[k]).join(' ');
const same = (a: number[], b: number[]) => a.length === b.length && a.every(x => b.includes(x));

/** Your own reminders, like "Add today's expenses" every night. */
function RemindersBlock() {
  const { data: d } = useApp();
  const list = remindersOf(d);
  const flip = (id: string, on: boolean) => setData(x => ({ reminders: remindersOf(x).map(r => (r.id === id ? { ...r, on } : r)) }));
  return <>
    <SectionHead title="Reminders" right="Add" onRight={() => openSheet({ name: 'reminder', id: null })} />
    <ListCard>
      {list.map((r, i) => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: i === list.length - 1 ? 0 : `1px solid ${LINE}` }}>
          <button onClick={() => openSheet({ name: 'reminder', id: r.id })} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', padding: 0, font: 'inherit', opacity: r.on ? 1 : 0.5 }}>
            <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', flex: 'none' }}>{r.time}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{dayText(r.days)}</span>
            </span>
          </button>
          <Toggle on={r.on} onChange={v => flip(r.id, v)} label={`${r.title} on`} />
        </div>
      ))}
      {!list.length && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 0' }}>
          <span style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>A daily nudge makes it easy to log what you spend before you forget.</span>
          <button onClick={() => { setData(x => ({ reminders: [...remindersOf(x), nightly(uid('rem'))] })); flash('Reminder set for 21:00'); }} className="hv-acc600" style={{ alignSelf: 'flex-start', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Remind me every night at 9:00</button>
        </div>
      )}
    </ListCard>
    {list.length > 0 && !pushOn() && (
      <button onClick={() => openSheet({ name: 'appSettings' })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'var(--surface)', borderRadius: 14, padding: '12px 14px', color: TEXT, textAlign: 'left', cursor: 'pointer' }}>
        <I.Bell size={18} />
        <span style={{ flex: 1, fontSize: 13, lineHeight: 1.4 }}>Lock-screen notifications are off, so reminders only show inside Pockets. Turn them on in Settings.</span>
        <I.Chevron size={16} color="var(--color-neutral-500)" />
      </button>
    )}
  </>;
}

/** The latest notifications: bills, money in and out, budget warnings, trips, messages and your reminders. */
function NotificationCenter() {
  const { data: d } = useApp();
  const today = todayISO();
  const list = d.notifications.filter(n => !n.dismissed);
  const unread = list.filter(n => !n.read).length;
  const open = (n: Notif) => {
    setData(x => ({ notifications: x.notifications.map(y => (y.id === n.id ? { ...y, read: true, bannered: true } : y)) }));
    if (n.kind === 'reminder') openSheet({ name: 'add' });
    else if (n.card) openSheet({ name: 'cardLink', card: n.card });
    else if (n.link) openTripLink(n.link);
    else openSheet({ name: 'notifications' });
  };
  return <>
    <SectionHead title={unread ? `Notification center · ${unread} new` : 'Notification center'} right={list.length ? 'See all' : undefined} onRight={() => openSheet({ name: 'notifications' })} />
    <ListCard>
      {list.slice(0, 4).map((n, i, arr) => (
        <button key={n.id} onClick={() => open(n)} style={{ width: '100%', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 0', border: 0, borderBottom: i === arr.length - 1 ? 0 : `1px solid ${LINE}`, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
          <span style={{ width: 36, height: 36, borderRadius: 999, background: NOTIF_TONE[n.kind].bg, color: NOTIF_TONE[n.kind].fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><NotifIcon kind={n.kind} /></span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: n.read ? 600 : 800 }}>{n.title}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', lineHeight: 1.35 }}>{n.body}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)', marginTop: 2 }}>{relDay(n.date, today)}</span>
          </span>
          {!n.read && <span aria-label="New" style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--color-accent)', marginTop: 6, flex: 'none' }} />}
        </button>
      ))}
      {!list.length && <div style={{ padding: '14px 0', fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>You're all caught up. Bills, money that moves on its own, budget warnings, trips and your reminders show up here.</div>}
    </ListCard>
  </>;
}

/** Under the calendar, for a day that broke the streak: bring it back (RESTORES_PER_MONTH a month), or undo a restore. */
function RestoreCard({ day, today, missed, restored }: { day: string; today: string; missed: boolean; restored: boolean }) {
  const { data: d } = useApp();
  if (!missed && !restored) return null;
  const month = monthName(day.slice(0, 7)), left = restoresLeft(d, day.slice(0, 7));
  const toggle = () => {
    if (!restored) haptic('success');
    setData(x => toggleRestore(x, day));
    flash(restored ? `Restore undone · ${month} has it back` : `Day restored · ${left - 1} of ${RESTORES_PER_MONTH} left in ${month}`);
  };
  const btn = { flex: 'none', height: 36, padding: '0 14px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' } as const;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: restored ? 'var(--stamp-tint)' : 'var(--safe-r-bg)', color: restored ? 'var(--stamp)' : 'var(--safe-r-amt)', borderRadius: 24, padding: '12px 14px' }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.4, fontWeight: 600 }}>
        {restored ? 'Restored: this day counts for your streak.'
          : left > 0 ? `This day broke your streak. ${left} of ${RESTORES_PER_MONTH} restores left in ${month}.`
          : `This day broke your streak. You used both restores for ${month}.`}
      </span>
      {restored ? <button onClick={toggle} style={{ ...btn, background: 'var(--surface)', color: TEXT }}>Undo</button>
        : canRestore(d, day, today) && <button onClick={toggle} style={{ ...btn, background: 'var(--safe-r-amt)', color: 'var(--safe-r-bg)' }}>Restore</button>}
    </div>
  );
}
