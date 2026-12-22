import { ScreenBand } from '../ui/ScreenBand';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Blocks, type Block } from '../ui/Blocks';
import { useApp, openSheet, setUI } from '../lib/store';
import { HUES, LINE, RED, ink, mid, tint } from '../lib/constants';
import { DAY_LETTERS, allStats, catOf, ctxOf, fmt, livePockets, monthExpenses, pctOf, plural, myExpenses } from '../lib/derive';
import { fmtDay, inRange, monthName, prevMonthKey } from '../lib/dates';
import { cashflow, expenseCats } from '../lib/reports';
import { goalRoom, spareSoFar } from '../lib/plan';
import { catDeltas, monthPace, pocketPace, spendByDay, topStores, weekView, weekdayAverages } from '../lib/insights';
import type { Data } from '../lib/types';
import type { Ctx } from '../lib/dates';
import { Bar } from '../ui/bits';
import { Columns, Donut, VIZ, compactNum, niceTicks, useWidth } from '../ui/charts';
import * as I from '../ui/icons';
import { ReportIcon } from './Reports';
import { TagIcon, openTag } from './Tags';
import { Percents } from '../ui/Percents';
import { DaySummary } from '../ui/DaySummary';
import { useDesk } from '../ui/Desk';
import { comingUp, leftForYear, planVsReal, yearMonths, yearTable, type Group } from '../lib/yearPlan';

type Mode = 'week' | 'month' | 'year';
const MODE_KEY = 'pockets-insights-mode';
const readMode = (): Mode => { try { const v = localStorage.getItem(MODE_KEY); return v === 'week' || v === 'year' ? v : 'month'; } catch { return 'month'; } };

const card = { background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column' } as const;
const head = (title: string, right?: ReactNode) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
    <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>{title}</span>{right}
  </div>
);
const note = (s: string) => <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{s}</span>;
const linkBtn = { border: 0, background: 'transparent', padding: '4px 0', color: 'var(--brand)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' } as const;
const GOOD = 'var(--safe-g-label)', BAD = RED;

export default function Insights({ only }: { only?: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [mode, setModeRaw] = useState<Mode>(readMode);
  const desk = useDesk();
  const [sel, setSel] = useState(c.month);
  const setMode = (m: Mode) => { setModeRaw(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ } };
  const all = allStats(d, c);
  const monthExp = monthExpenses(d, c);

  const known = new Set(d.pockets.map(p => p.id));
  const weekSpent = all.reduce((a, x) => a + x.spent, 0);
  const lastWeek = myExpenses(d).filter(e => known.has(e.p) && inRange(e.date, c.lastWeekStart, c.lastWeekEnd)).reduce((a, e) => a + e.amt, 0);
  const maxW = Math.max(weekSpent, lastWeek, 1);

  // Only what a pocket has really saved so far (not the money for the days still ahead), and only money that's in your
  // accounts (not while the pockets promise more than you have).
  const spares = all.filter(x => x.budget > 0 && x.left > 0).map(x => ({ ...x, spare: Math.min(spareSoFar(d, c, x.id), goalRoom(d, c, x.id)) })).filter(x => x.spare > 0);
  const best = spares.sort((a, b) => b.spare / b.budget - a.spare / a.budget)[0];
  const goal0 = d.goals[0];

  const tagHue = (t: string) => HUES[Math.max(0, d.tags.indexOf(t)) % HUES.length];
  const tagTotals = d.tags.map(t => {
    const es = monthExp.filter(e => (e.tags || []).includes(t));
    return { t, n: es.length, sum: es.reduce((a, e) => a + e.amt, 0) };
  }).filter(x => x.n > 0).sort((a, b) => b.sum - a.sum);
  const maxTag = Math.max(1, ...tagTotals.map(x => x.sum)), topTag = tagTotals[0];

  const [allTags, setAllTags] = useState(false);
  const seeAll = { alignSelf: 'flex-start' as const, padding: '10px 0 4px', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer' };
  const catSums = new Map<string, number>();
  monthExp.forEach(e => { const k = catOf(e)[0]; catSums.set(k, (catSums.get(k) ?? 0) + e.amt); });
  const topCat = [...catSums.entries()].sort((a, b) => b[1] - a[1])[0];
  const hubCard = (title: string, sub: string, icon: ReactNode, go: () => void) => (
    <button onClick={go} className="hv-n100" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10, padding: 16, borderRadius: 24, border: 0, background: 'var(--surface)', color: 'var(--color-text)', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}>
      <span style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>{icon}<I.Chevron size={16} color="var(--color-neutral-500)" /></span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, width: '100%' }}>
        <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
      </span>
    </button>
  );

  const blocks: Block[] = [
    { id: 'hubs', name: 'Categories and tags', desc: 'Open your categories or your tags', node: (
      <div className="hubs" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 12 }}>
        {hubCard('Categories', topCat ? `Top: ${topCat[0]}` : plural(d.cats.length, 'category', 'categories'), <ReportIcon icon="pie" tone="#e5484d" />, () => setUI({ page: 'categories' }))}
        {hubCard('Tags', topTag ? `Top: #${topTag.t}` : plural(d.tags.length, 'tag'), <TagIcon size={34} />, () => setUI({ page: 'tags' }))}
      </div>
    ) },
    { id: 'percent', name: 'Your percentages', desc: 'Needs, wants and savings against the 50/30/20 guide', node: <Percents d={d} c={c} /> },
    ...(best && goal0 ? [{ id: 'tip', name: 'Savings tip', desc: 'Move leftovers to a goal', node: (
      <div style={{ background: 'var(--tip-bg)', borderRadius: 24, padding: 18, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--tip-icon-bg)', color: 'var(--tip-icon)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Bulb size={18} /></div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--tip-ink)', textWrap: 'pretty' }}>{`${best.name} is ${fmt(best.spare)} under plan this week. Save it in ${goal0.name}?`}</span>
          <button onClick={() => openSheet({ name: 'move', id: best.id, to: goal0.id, amt: best.spare })} style={{ alignSelf: 'flex-start', height: 36, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--tip-btn)', color: 'var(--tip-btn-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Move to goal</button>
        </div>
      </div>
    ) }] : []),
    { id: 'flow', name: 'Money in and out', desc: 'What came in, went out and is left this month', node: <InOut d={d} c={c} /> },
    { id: 'where', name: 'Where it went', desc: 'Categories against last month', node: <Where d={d} c={c} /> },
    { id: 'notes', name: 'What we noticed', desc: 'Short notes with your own numbers', node: <Noticed d={d} c={c} /> },
    ...(livePockets(d).length ? [{ id: 'month', name: 'Pockets this month', desc: 'Each pocket against the days gone', node: <PocketsMonth d={d} c={c} /> }] : []),
    { id: 'when', name: 'When you spend', desc: 'Days of the month and of the week', node: <WhenYouSpend d={d} c={c} /> },
    { id: 'stores', name: 'Where you spend most', desc: 'Top places this month', node: <Stores d={d} c={c} /> },
    { id: 'months', name: 'Last 6 months', desc: 'In and out, month by month', node: <SixMonths d={d} c={c} /> },
    ...(d.pockets.length ? [{ id: 'weekcheck', name: 'How this week is going', desc: 'Pick any day to see how its week went', node: <DaySummary /> }] : []),
    { id: 'tags', name: 'Spending by tag', desc: 'Totals for each tag', node: (
      <div style={{ ...card, padding: 20, gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>Spending by tag</span>
          <span style={{ display: 'flex', gap: 14 }}>
            {d.tags.length > 0 && <span onClick={() => setUI({ page: 'tags' })} style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600, cursor: 'pointer' }}>All tags</span>}
            <span onClick={() => openSheet({ name: 'search' })} style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600, cursor: 'pointer' }}>Search</span>
          </span>
        </div>
        {tagTotals.slice(0, allTags ? tagTotals.length : 3).map(x => (
          <div key={x.t} onClick={() => openTag(x.t)} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 0', cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
              <span style={{ fontWeight: 700, color: ink(tagHue(x.t)), background: tint(tagHue(x.t)), padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>#{x.t}</span>
              <span style={{ flex: 1, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{plural(x.n, 'expense')}</span>
              <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(x.sum)}</span>
            </div>
            <Bar h={8} pct={pctOf(x.sum, maxTag)} track="var(--color-neutral-200)" fill={mid(tagHue(x.t))} />
          </div>
        ))}
        {tagTotals.length > 3 && <button onClick={() => setAllTags(v => !v)} style={seeAll}>{allTags ? 'Show less' : `See all ${tagTotals.length}`}</button>}
        {tagTotals.length === 0 && <span style={{ fontSize: 15, color: 'var(--color-neutral-700)', padding: '6px 0' }}>Add tags to your expenses to see them here.</span>}
      </div>
    ) },
    { id: 'week', name: 'This week vs last week', desc: 'Weekly comparison', node: (
      <div style={{ ...card, padding: 20, gap: 12 }}>
        <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>This week vs last week</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>This week</span><span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(weekSpent)}</span></div>
          <Bar h={12} pct={pctOf(weekSpent, maxW)} track="var(--color-neutral-200)" fill="var(--color-accent)" />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 6 }}><span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>Last week</span><span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(lastWeek)}</span></div>
          <Bar h={12} pct={pctOf(lastWeek, maxW)} track="var(--color-neutral-200)" fill="var(--color-neutral-500)" />
        </div>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{weekSpent <= lastWeek ? `${fmt(lastWeek - weekSpent)} less than last week so far.` : `${fmt(weekSpent - lastWeek)} more than last week.`}</span>
      </div>
    ) },
  ];
  // Another screen shows just this one block (added from the block store).
  if (only) return <>{blocks.find(b => b.id === only)?.node}</>;

  const pick = (id: string) => blocks.find(b => b.id === id)?.node;
  return (
    <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ScreenBand />
      <div style={{ padding: '4px 4px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>Insights</span>
        <span style={{ fontSize: 13 }}>{mode === 'week' ? `${fmtDay(c.weekStart, { day: 'numeric', month: 'short' })} – ${fmtDay(c.weekEnd, { day: 'numeric', month: 'short' })}` : mode === 'year' ? c.today.slice(0, 4) : monthName(c.month)}</span>
      </div>
      <Hero d={d} c={c} mode={mode} setMode={setMode} sel={sel} setSel={setSel} />
      {mode === 'month' && <Blocks page="insights" title="Insights" blocks={blocks} />}
      {mode === 'week' && <>
        {pick('hubs')}
        {livePockets(d).length > 0 && <WeekPockets d={d} c={c} />}
        {pick('week')}
        {pick('weekcheck')}
      </>}
      {mode === 'year' && <>
        {pick('hubs')}
        <YearVsPlan d={d} c={c} />
        {desk ? <YearTable d={d} c={c} /> : <YearMonth d={d} c={c} month={sel} />}
        <ComingUp d={d} c={c} />
        <YearCats d={d} c={c} />
      </>}
    </div>
  );
}

/* ---------------- The hero on the band: the number and its chart ---------------- */
function Hero({ d, c, mode, setMode, sel, setSel }: { d: Data; c: Ctx; mode: Mode; setMode: (m: Mode) => void; sel: string; setSel: (m: string) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, color: '#fff' }}>
      <div className="hero-seg" role="tablist" aria-label="Insights period" style={{ alignSelf: 'flex-start' }}>
        {(['week', 'month', 'year'] as const).map((k, i) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{['Week', 'Month', 'Year'][i]}</button>)}
      </div>
      <div className="band-glass" style={{ cursor: 'default', padding: '16px 16px 12px', gap: 6 }}>
        {mode === 'month' ? <MonthHero d={d} c={c} /> : mode === 'week' ? <WeekHero d={d} c={c} /> : <YearHero d={d} c={c} sel={sel} setSel={setSel} />}
      </div>
    </div>
  );
}
const big = (n: number) => <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05 }}>{fmt(n)}</span>;
const chip = (text: string, good: boolean) => <span style={{ alignSelf: 'flex-start', marginTop: 4, fontSize: 13, fontWeight: 700, background: '#fff', color: good ? 'oklch(0.45 0.11 155)' : 'oklch(0.5 0.17 27)', borderRadius: 999, padding: '5px 11px' }}>{text}</span>;
const dim = { fontSize: 14, color: 'rgba(255,255,255,0.86)' } as const;

function MonthHero({ d, c }: { d: Data; c: Ctx }) {
  const p = monthPace(d, c), last = monthName(prevMonthKey(c.month));
  const W = 320, H = 150, padB = 18, top = 8;
  const max = Math.max(p.plan, p.hasLast ? p.last[p.last.length - 1] : 0, p.spent, 1) * 1.05;
  const x = (day: number) => 4 + (day - 1) / Math.max(1, p.days - 1) * (W - 8), y = (v: number) => top + (H - padB - top) * (1 - v / max);
  const pts = (xs: number[]) => xs.map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lastPts = p.hasLast ? pts(p.last.slice(0, p.days)) : '';
  const cur = pts(p.cum), endX = x(p.today), endY = y(p.spent);
  const diff = p.spent - p.lastSame, vsPlan = p.spent - p.planToday;
  return <>
    <span style={dim}>{`Spent so far in ${monthName(c.month)}`}</span>
    {big(p.spent)}
    {p.hasLast && chip(diff <= 0 ? `${fmt(-diff)} less than this point in ${last}` : `${fmt(diff)} more than this point in ${last}`, diff <= 0)}
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Spending so far this month, against last month and your plan" style={{ marginTop: 8, overflow: 'visible' }}>
      <line x1="4" x2={W - 4} y1={H - padB} y2={H - padB} stroke="rgba(255,255,255,.3)" />
      {p.plan > 0 && <line x1={x(1)} y1={y(0)} x2={x(p.days)} y2={y(p.plan)} stroke="#FCD116" strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" />}
      {lastPts && <polyline points={lastPts} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />}
      {p.cum.length > 0 && <path d={`M${x(1)},${y(0)} L${cur.split(' ').join(' L')} L${endX},${y(0)} Z`} fill="rgba(255,255,255,.18)" />}
      {p.cum.length > 0 && <polyline points={cur} fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
      <circle cx={endX} cy={endY} r="10" fill="rgba(255,255,255,.25)" /><circle cx={endX} cy={endY} r="5.5" fill="#fff" />
      <text x="4" y={H - 3} fontSize="11" fill="rgba(255,255,255,.75)">1</text>
      <text x={Math.min(Math.max(endX - 10, 18), W - 60)} y={H - 3} fontSize="11" fontWeight="700" fill="#fff">today</text>
      <text x={W - 4} y={H - 3} fontSize="11" fill="rgba(255,255,255,.75)" textAnchor="end">{p.days}</text>
      <text x={W - 4} y="10" fontSize="10" fill="rgba(255,255,255,.75)" textAnchor="end">{compactNum(max)}</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12, color: 'rgba(255,255,255,0.86)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 3, borderRadius: 2, background: '#fff' }} />{monthName(c.month)}</span>
      {p.hasLast && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, borderTop: '2px dashed rgba(255,255,255,.7)' }} />{last}</span>}
      {p.plan > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, borderTop: '2px dotted #FCD116' }} />Your plan</span>}
    </div>
    {p.plan > 0 && <span style={{ fontSize: 14, lineHeight: 1.45, marginTop: 4 }}>
      {(vsPlan <= 0 ? `You're ${fmt(-vsPlan)} under your plan for these days.` : `You're ${fmt(vsPlan)} over your plan for these days.`) + (p.projected != null ? ` At this pace the month ends near ${fmt(p.projected)}.` : '')}
    </span>}
  </>;
}

function WeekHero({ d, c }: { d: Data; c: Ctx }) {
  const w = weekView(d, c), left = w.budget - w.total, daysLeft = w.daysLeft;
  const max = Math.max(w.perDay, ...w.spent, 1) * 1.15, H = 120;
  return <>
    <span style={dim}>Spent this week</span>
    {big(w.total)}
    {w.budget > 0 && <span style={{ fontSize: 14 }}>{left >= 0 ? `of ${fmt(w.budget)} · ${fmt(left)} left for ${plural(daysLeft, 'day')}` : `of ${fmt(w.budget)} · ${fmt(-left)} over`}</span>}
    <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 8, alignItems: 'end', height: H + 22, marginTop: 10 }}>
      {w.perDay > 0 && <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 22 + H * w.perDay / max, borderTop: '2px dashed rgba(252,209,22,.9)' }} />}
      {w.days.map((day, i) => {
        const v = w.spent[i], future = i > w.todayIdx;
        return (
          <div key={day} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div title={fmt(v)} style={{ width: '100%', height: future ? 4 : Math.max(4, H * v / max), borderRadius: 7, background: future ? 'rgba(255,255,255,.2)' : i === w.todayIdx ? '#fff' : v > w.perDay ? '#ffb4a2' : 'rgba(255,255,255,.6)' }} />
            <span style={{ fontSize: 11, fontWeight: i === w.todayIdx ? 800 : 500, opacity: future ? 0.6 : 1 }}>{i === w.todayIdx ? 'Today' : DAY_LETTERS[i]}</span>
          </div>
        );
      })}
    </div>
    {w.perDay > 0 && <span style={{ fontSize: 12, color: 'rgba(255,255,255,.8)' }}>{`The yellow line is what you could spend a day: ${fmt(w.perDay)}.`}</span>}
    <span style={{ fontSize: 14, lineHeight: 1.45 }}>{w.lastSame === w.total ? 'The same as last week at this point.' : w.total < w.lastSame ? `${fmt(w.lastSame - w.total)} less than last week at this point.` : `${fmt(w.total - w.lastSame)} more than last week at this point.`}</span>
  </>;
}

function YearHero({ d, c, sel, setSel }: { d: Data; c: Ctx; sel: string; setSel: (m: string) => void }) {
  const y = c.today.slice(0, 4), ms = yearMonths(d, y, c.today), left = leftForYear(ms);
  const spent = ms.filter(m => m.past || m.now).reduce((a, m) => a + m.outReal, 0);
  const val = (m: typeof ms[number]) => (m.past || m.now ? m.outReal : m.outPlan);
  const max = Math.max(1, ...ms.map(m => Math.max(val(m), m.outPlan))), H = 104;
  return <>
    <span style={dim}>{`Left for ${y}`}</span>
    <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05 }}>{fmt(left)}</span>
    <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>{`${fmt(spent)} spent so far · the months ahead go by your plan`}</span>
    <div role="tablist" aria-label="Months" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0,1fr))', gap: 5, alignItems: 'end', height: H + 22, marginTop: 10 }}>
      {ms.map(m => {
        const over = (m.past || m.now) && m.outPlan > 0 && m.outReal > m.outPlan * 1.05, on = m.month === sel, fut = !m.past && !m.now;
        return (
          <button key={m.month} role="tab" aria-selected={on} aria-label={`${monthName(m.month)}: ${fmt(val(m))}`} onClick={() => setSel(m.month)} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 5, height: '100%', color: '#fff', fontFamily: 'inherit' }}>
            <div style={{ width: '100%', height: Math.max(4, H * val(m) / max), borderRadius: 5, background: fut ? 'transparent' : over ? '#ff8a7a' : 'rgba(255,255,255,0.88)', boxShadow: fut ? 'inset 0 0 0 1.5px rgba(255,255,255,0.45)' : undefined, outline: on ? '2px solid #fff' : undefined, outlineOffset: 2 }} />
            <span style={{ fontSize: 10, fontWeight: on ? 800 : 600, opacity: on ? 1 : 0.75 }}>{fmtDay(m.month + '-15', { month: 'narrow' })}</span>
          </button>
        );
      })}
    </div>
  </>;
}

/* ---------------- Year: the plan against what really happened ---------------- */
function YearVsPlan({ d, c }: { d: Data; c: Ctx }) {
  const [kind, setKind] = useState<'out' | 'in'>('out');
  const y = c.today.slice(0, 4), ms = yearMonths(d, y, c.today);
  const day = Number(c.today.slice(8, 10)), dim0 = new Date(Number(y), Number(c.month.slice(5, 7)), 0).getDate();
  const r = planVsReal(ms, kind, day / dim0), out = kind === 'out';
  const nowIdx = Math.max(0, ms.findIndex(m => m.now));
  const [sel, setSel] = useState(nowIdx);
  const [ref, W] = useWidth<HTMLDivElement>();
  const real = (m: typeof ms[number]) => (out ? m.outReal : m.inReal), plan = (m: typeof ms[number]) => (out ? m.outPlan : m.inPlan);
  const H = 190, padL = 40, padR = 4, padB = 22, padT = 8, iw = Math.max(1, W - padL - padR), ih = H - padB - padT;
  const [acc, setAcc] = useState(false);
  const top = acc ? Math.max(ms.reduce((t, x) => t + real(x), 0), ms.reduce((t, x) => t + plan(x), 0)) : Math.max(...ms.map(x => Math.max(real(x), plan(x))));
  const ticks = niceTicks(0, Math.max(1, top)), hi = ticks[ticks.length - 1] || 1;
  const yv = (v: number) => padT + ih - (v / hi) * ih, sw = (iw - 16) / 11, xc = (j: number) => padL + 8 + sw * j;
  const good = out ? r.diff <= 0 : r.diff >= 0;
  const headline = out ? (r.diff <= 0 ? `${fmt(-r.diff)} under plan so far` : `${fmt(r.diff)} over plan so far`) : (r.diff >= 0 ? `${fmt(r.diff)} more than planned so far` : `${fmt(-r.diff)} less than planned so far`);
  const realCol = out ? VIZ.series[0] : VIZ.series[2];
  const m = ms[Math.min(sel, 11)], mFut = !m.past && !m.now;
  const done = ms.filter(x => x.past || x.now).length;
  /** Each month's value, or the year adding up month after month. */
  const cum = (f: (x: typeof ms[number]) => number) => { let t = 0; return ms.map(x => (acc ? (t += f(x)) : f(x))); };
  const realPts = cum(real).slice(0, done);
  // A month just started would drop the line to the floor: it hangs off a dotted line instead.
  const solid = !acc && ms[done - 1]?.now ? done - 1 : done;
  const pick = (clientX: number, el: SVGSVGElement) => { const b = el.getBoundingClientRect(); setSel(Math.max(0, Math.min(11, Math.round((clientX - b.left - xc(0)) / sw)))); };
  const segBtn = (k: 'out' | 'in', label: string) => <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} style={{ height: 30, padding: '0 12px', borderRadius: 999, border: 0, background: kind === k ? 'var(--surface)' : 'transparent', boxShadow: kind === k ? 'var(--shadow-sm)' : 'none', color: 'var(--color-text)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>{label}</button>;
  return (
    <div style={{ ...card, gap: 10 }}>
      {head('Plan vs real', <div role="group" aria-label="Spending or income" style={{ display: 'flex', gap: 2, background: 'var(--color-neutral-100)', borderRadius: 999, padding: 3 }}>{segBtn('out', 'Spending')}{segBtn('in', 'Money in')}</div>)}
      <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, color: good ? GOOD : BAD }}>{headline}</span>
      {note(out ? `You've spent ${fmt(r.realToDate)}; the plan up to today was ${fmt(r.planToDate)}.` : `${fmt(r.realToDate)} came in; the plan up to today was ${fmt(r.planToDate)}.`)}
      <div role="group" aria-label="How to see it" style={{ alignSelf: 'flex-start', display: 'flex', gap: 2, background: 'var(--color-neutral-100)', borderRadius: 999, padding: 3, marginTop: 4 }}>
        {([[false, 'Each month'], [true, 'Adding up']] as const).map(([v, l]) => <button key={l} onClick={() => setAcc(v)} aria-pressed={acc === v} style={{ height: 28, padding: '0 12px', borderRadius: 999, border: 0, background: acc === v ? 'var(--surface)' : 'transparent', boxShadow: acc === v ? 'var(--shadow-sm)' : 'none', color: 'var(--color-text)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{l}</button>)}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginTop: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 800 }}>{monthName(m.month)}</span>
        <span style={{ color: 'var(--color-neutral-700)' }}>{acc ? (mFut ? `Plan ${fmt(cum(plan)[sel])} by then` : `${fmt(cum(real)[sel])} of ${fmt(cum(plan)[sel])} by then`) : mFut ? `Plan ${fmt(plan(m))}` : `${fmt(real(m))} of ${fmt(plan(m))} planned`}</span>
      </div>
      <div ref={ref} style={{ width: '100%' }}>
        <svg width={W} height={H} role="img" aria-label={headline} style={{ display: 'block', touchAction: 'pan-y', cursor: 'pointer' }} onPointerDown={e => pick(e.clientX, e.currentTarget)} onPointerMove={e => e.buttons && pick(e.clientX, e.currentTarget)}>
          <defs><linearGradient id="pvr-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={realCol} stopOpacity={0.22} /><stop offset="1" stopColor={realCol} stopOpacity={0} /></linearGradient></defs>
          {ticks.map(t => <g key={t}><line x1={padL} x2={W - padR} y1={yv(t)} y2={yv(t)} stroke={t === 0 ? VIZ.axis : VIZ.grid} strokeWidth={1} /><text x={padL - 6} y={yv(t) + 4} textAnchor="end" fontSize={11} fill={VIZ.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{compactNum(t)}</text></g>)}
          {ms.map((x, j) => <text key={x.month} x={xc(j)} y={H - 6} textAnchor="middle" fontSize={11} fontWeight={j === sel ? 800 : 500} fill={j === sel ? VIZ.ink : VIZ.muted}>{fmtDay(x.month + '-15', { month: 'narrow' })}</text>)}
          <line x1={xc(sel)} x2={xc(sel)} y1={padT} y2={padT + ih} stroke={VIZ.axis} strokeWidth={1} />
          <path d={ms.map((x, j) => `${j ? 'L' : 'M'}${xc(j)},${yv(cum(plan)[j])}`).join(' ')} fill="none" stroke={VIZ.ink2} strokeWidth={2} strokeDasharray="5 5" strokeLinecap="round" />
          {ms.map((x, j) => <circle key={'p' + x.month} cx={xc(j)} cy={yv(cum(plan)[j])} r={j === sel ? 4 : 2.5} fill={VIZ.surface} stroke={VIZ.ink2} strokeWidth={1.5} />)}
          {solid > 1 && <path d={`M${xc(0)},${yv(0)} ${realPts.slice(0, solid).map((v, j) => `L${xc(j)},${yv(v)}`).join(' ')} L${xc(solid - 1)},${yv(0)} Z`} fill="url(#pvr-fill)" />}
          {solid > 0 && <path d={realPts.slice(0, solid).map((v, j) => `${j ? 'L' : 'M'}${xc(j)},${yv(v)}`).join(' ')} fill="none" stroke={realCol} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />}
          {solid > 0 && solid < done && <line x1={xc(solid - 1)} y1={yv(realPts[solid - 1])} x2={xc(done - 1)} y2={yv(realPts[done - 1])} stroke={realCol} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" opacity={0.6} />}
          {realPts.map((v, j) => {
            const x = ms[j], over = !x.now && plan(x) > 0 && (out ? real(x) > plan(x) * 1.05 : real(x) < plan(x) * 0.95);
            return <circle key={'r' + x.month} cx={xc(j)} cy={yv(v)} r={j === sel ? 6.5 : 5} fill={x.now ? VIZ.surface : over ? VIZ.neg : realCol} stroke={x.now ? realCol : VIZ.surface} strokeWidth={x.now ? 2.5 : 2} />;
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, color: 'var(--color-neutral-700)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 16, height: 3, borderRadius: 2, background: realCol }} />Real</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 16, borderTop: `2px dashed ${VIZ.ink2}` }} />Your plan</span>
        {out && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 9, height: 9, borderRadius: 999, background: VIZ.neg }} />{acc ? 'Month over plan' : 'Over plan'}</span>}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 9, height: 9, borderRadius: 999, border: `2px solid ${realCol}` }} />This month, so far</span>
      </div>
      <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 10, display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
        <span style={{ color: 'var(--color-neutral-700)' }}>{out ? `The year, if the rest goes by plan` : `Income for the year, if the rest goes by plan`}</span>
        <span style={{ fontWeight: 800, whiteSpace: 'nowrap', color: out && r.expected > r.yearPlan ? BAD : undefined }}>{`${fmt(r.expected)} of ${fmt(r.yearPlan)}`}</span>
      </div>
    </div>
  );
}

/* ---------------- Month blocks ---------------- */
function InOut({ d, c }: { d: Data; c: Ctx }) {
  const f = cashflow(d, [c.month])[0], left = f.income - f.expenses;
  const parts = f.income > 0 ? [{ v: Math.min(f.expenses, f.income), color: VIZ.series[0] }, { v: Math.max(0, left), color: VIZ.series[2] }] : [];
  return (
    <div style={{ ...card, gap: 12 }}>
      {head('Money in and out', <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{monthName(c.month)}</span>)}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
        {([['Came in', f.income, GOOD], ['Went out', f.expenses, undefined], ...(f.income > 0 ? [[left >= 0 ? 'Left' : 'Short', Math.abs(left), left >= 0 ? 'var(--brand)' : BAD]] : [])] as [string, number, string | undefined][]).map(([k, v, col]) => (
          <div key={k as string} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{k as string}</span>
            <span style={{ fontSize: 16, fontWeight: 800, color: col as string | undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fmt(v as number)}</span>
          </div>
        ))}
      </div>
      {parts.length > 0 && <div style={{ display: 'flex', height: 14, borderRadius: 999, overflow: 'hidden', gap: 3, background: 'var(--color-neutral-200)' }}>
        {parts.filter(x => x.v > 0).map((x, i) => <div key={i} style={{ flex: x.v, background: x.color }} />)}
      </div>}
      {note(f.income === 0 ? 'No income saved this month yet.' : left >= 0 ? `${Math.round(left / f.income * 100)}% of what came in is still yours.` : 'More went out than came in this month.')}
    </div>
  );
}

function Where({ d, c }: { d: Data; c: Ctx }) {
  const rows = catDeltas(d, c), total = rows.reduce((a, r) => a + r.sum, 0), last = monthName(prevMonthKey(c.month));
  if (!rows.length) return <div style={{ ...card, gap: 6 }}>{head('Where it went')}{note('Nothing spent yet this month.')}</div>;
  const top = rows.slice(0, 4), rest = rows.slice(4).reduce((a, r) => a + r.sum, 0);
  const slices = [...top.map((r, i) => ({ key: r.name, value: r.sum, color: VIZ.series[i] })), ...(rest > 0 ? [{ key: 'Other', value: rest, color: 'var(--color-neutral-400)' }] : [])];
  const badge = (pct: number | null) => {
    if (pct == null) return <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)', background: 'var(--color-neutral-100)', borderRadius: 999, padding: '3px 8px' }}>new</span>;
    const r = Math.round(pct * 100), same = Math.abs(r) < 5;
    return <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', borderRadius: 999, padding: '3px 8px', color: same ? 'var(--color-neutral-700)' : r < 0 ? GOOD : BAD, background: same ? 'var(--color-neutral-100)' : r < 0 ? 'var(--safe-g-bg)' : 'var(--color-accent-100)' }}>{same ? '= same' : `${r < 0 ? '↓' : '↑'} ${Math.abs(r)}%`}</span>;
  };
  return (
    <div style={{ ...card, gap: 14 }}>
      {head('Where it went', <button onClick={() => setUI({ page: 'categories' })} style={linkBtn}>See all</button>)}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Donut slices={slices} size={124} width={18}>
          <span style={{ fontSize: 11, color: 'var(--color-neutral-700)' }}>{plural(rows.length, 'category', 'categories')}</span>
          <span style={{ fontSize: 14, fontWeight: 800 }}>{compactNum(total)}</span>
        </Donut>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
          {slices.map(s => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ width: 9, height: 9, borderRadius: 99, background: s.color, flex: 'none' }} />
              <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.key}</span>
              <b>{`${Math.round(s.value / total * 100)}%`}</b>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {rows.slice(0, 3).map(r => (
          <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: `1px solid ${LINE}` }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
            {badge(r.pct)}
            <span style={{ minWidth: 90, textAlign: 'right', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(r.sum)}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Arrows: against ${last} at this same point of the month.`}</span>
    </div>
  );
}

/** Up to three short notes, each from your own numbers. */
function Noticed({ d, c }: { d: Data; c: Ctx }) {
  const out: { text: string; tone: 'warn' | 'good' | 'info'; go?: () => void; btn?: string }[] = [];
  const wd = weekdayAverages(d, c);
  if (wd.weeks >= 3) {
    const i = wd.avg.indexOf(Math.max(...wd.avg)), others = wd.avg.filter((_, k) => k !== i), mean = others.reduce((a, x) => a + x, 0) / others.length;
    if (wd.avg[i] > 0 && wd.avg[i] >= mean * 1.4) {
      const dayName = fmtDay(addDaysLocal(c.weekStart, i), { weekday: 'long' });
      out.push({ text: `Your priciest day is ${dayName}: ${fmt(Math.round(wd.avg[i]))} on average, the other days ${fmt(Math.round(mean))}.`, tone: 'info' });
    }
  }
  const up = catDeltas(d, c).find(r => r.pct != null && r.pct >= 0.25 && r.sum - r.prev >= 20000);
  if (up) out.push({ text: `${up.name} is up ${Math.round(up.pct! * 100)}% on ${monthName(prevMonthKey(c.month))} at this point: ${fmt(up.sum)} against ${fmt(up.prev)}.`, tone: 'warn', btn: 'See those expenses', go: () => setUI({ page: 'categories' }) });
  const pp = pocketPace(d, c), fast = pp.rows.filter(r => r.state === 'fast').sort((a, b) => b.used - a.used)[0], slow = pp.rows.filter(r => r.state === 'slow' && r.used > 0.05).sort((a, b) => a.used - b.used)[0];
  if (fast) out.push({ text: `${fast.name} has used ${Math.round(fast.used * 100)}% of its month and ${Math.round(pp.time * 100)}% of the month has gone.`, tone: 'warn' });
  if (slow && out.length < 3) out.push({ text: `${slow.name} is going slow: ${Math.round(slow.used * 100)}% used with ${Math.round(pp.time * 100)}% of the month gone.`, tone: 'good' });
  const bg = { warn: 'var(--tip-bg)', good: 'var(--safe-g-bg)', info: 'var(--color-neutral-100)' }, fg = { warn: 'var(--tip-ink)', good: 'var(--safe-g-label)', info: 'var(--color-text)' };
  return (
    <div style={{ ...card, gap: 10 }}>
      {head('What we noticed')}
      {out.length === 0 && note('Nothing stands out yet. As you add expenses, notes about your habits show up here.')}
      {out.slice(0, 3).map((n, i) => (
        <div key={i} style={{ background: bg[n.tone], color: fg[n.tone], borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{n.text}</span>
          {n.go && <button onClick={n.go} style={{ alignSelf: 'flex-start', height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-text)', color: 'var(--surface)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{n.btn}</button>}
        </div>
      ))}
    </div>
  );
}
const addDaysLocal = (iso: string, n: number) => { const [y, m, dd] = iso.split('-').map(Number); const t = new Date(y, m - 1, dd + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

function PocketsMonth({ d, c }: { d: Data; c: Ctx }) {
  const { time, rows } = pocketPace(d, c);
  const word = { fast: 'going fast', ok: 'on time', slow: 'room to spare' } as const;
  const col = { fast: BAD, ok: 'var(--color-neutral-700)', slow: GOOD } as const;
  return (
    <div style={{ ...card, gap: 14 }}>
      {head('Pockets this month')}
      {note(`The line is today: ${Math.round(time * 100)}% of the month has gone. A bar past it is spending faster than planned.`)}
      {rows.map(r => (
        <div key={r.id} onClick={() => openSheet({ name: 'pocket', id: r.id })} style={{ display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15 }}>
            <b style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</b>
            <span style={{ color: col[r.state], fontWeight: r.state === 'ok' ? 500 : 700, whiteSpace: 'nowrap' }}>{`${Math.round(r.used * 100)}% · ${word[r.state]}`}</span>
          </div>
          <div style={{ position: 'relative', height: 10, borderRadius: 99, background: 'var(--color-neutral-200)' }}>
            <div style={{ width: `${Math.min(100, r.used * 100)}%`, height: 10, borderRadius: 99, background: mid(r.hue) }} />
            <div aria-hidden="true" style={{ position: 'absolute', left: `${time * 100}%`, top: -4, width: 2, height: 18, borderRadius: 2, background: 'var(--color-text)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function WhenYouSpend({ d, c }: { d: Data; c: Ctx }) {
  const days = spendByDay(d, c.month), today = Number(c.today.slice(8)), max = Math.max(1, ...days);
  const lead = (new Date(Number(c.month.slice(0, 4)), Number(c.month.slice(5)) - 1, 1).getDay() + 6) % 7;
  const wd = weekdayAverages(d, c), wmax = Math.max(1, ...wd.avg), top = wd.avg.indexOf(Math.max(...wd.avg));
  const shade = (v: number) => (v <= 0 ? 'var(--color-neutral-100)' : VIZ.seq[Math.min(8, 1 + Math.floor(v / max * 7.99))]);
  const letters = DAY_LETTERS;
  return (
    <div style={{ ...card, gap: 12 }}>
      {head('When you spend', <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{monthName(c.month)}</span>)}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 5, textAlign: 'center' }}>
        {letters.map((l, i) => <span key={i} style={{ fontSize: 11, color: 'var(--color-neutral-700)' }}>{l}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={'b' + i} />)}
        {days.map((v, i) => {
          const day = i + 1, future = day > today, strong = v / max > 0.55;
          return (
            <button key={day} disabled={future} onClick={() => openSheet({ name: 'search' })} aria-label={`${day}: ${fmt(v)}`} title={fmt(v)}
              style={{ aspectRatio: '1', border: 0, borderRadius: 9, padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: day === today ? 800 : 500, cursor: future ? 'default' : 'pointer',
                background: future ? 'transparent' : shade(v), color: future ? 'var(--color-neutral-500)' : strong ? '#fff' : 'var(--color-text)', boxShadow: day === today ? 'inset 0 0 0 2px var(--color-text)' : 'none' }}>{day}</button>
          );
        })}
      </div>
      {note('Darker means more spent.')}
      {wd.weeks >= 2 && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 8, alignItems: 'end', height: 92, paddingTop: 10, borderTop: `1px solid ${LINE}` }}>
          {wd.avg.map((v, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div title={fmt(v)} style={{ width: '100%', height: Math.max(3, 62 * v / wmax), borderRadius: 6, background: i === top ? 'var(--brand)' : VIZ.seq[1] }} />
              <span style={{ fontSize: 11, fontWeight: i === top ? 700 : 500, color: i === top ? 'var(--color-text)' : 'var(--color-neutral-700)' }}>{letters[i]}</span>
            </div>
          ))}
        </div>
        {note(`On average a day, over the last ${plural(Math.min(12, wd.weeks), 'week')}.`)}
      </>}
    </div>
  );
}

function Stores({ d, c }: { d: Data; c: Ctx }) {
  const rows = topStores(d, c, 5);
  return (
    <div style={{ ...card, gap: 4 }}>
      {head('Where you spend most')}
      {rows.length === 0 && note('Name your expenses (Rappi, Éxito, Uber…) to see your top places here.')}
      {rows.map((r, i) => (
        <button key={r.name} onClick={() => openSheet({ name: 'search' })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, background: 'transparent', color: 'var(--color-text)', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
          <span style={{ width: 36, height: 36, borderRadius: 12, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, background: tint(HUES[i % HUES.length]), color: ink(HUES[i % HUES.length]) }}>{r.name.charAt(0).toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <b style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</b>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{plural(r.n, 'purchase')}</span>
          </span>
          <b style={{ fontSize: 15, whiteSpace: 'nowrap' }}>{fmt(r.sum)}</b>
        </button>
      ))}
    </div>
  );
}

function monthsBack(c: Ctx, n: number) { const out = [c.month]; while (out.length < n) out.unshift(prevMonthKey(out[0])); return out; }
function SixMonths({ d, c }: { d: Data; c: Ctx }) {
  const months = monthsBack(c, 6), flow = cashflow(d, months);
  const saved = flow.slice(0, -1).filter(m => m.income > 0 && m.net > 0).length, done = flow.slice(0, -1).filter(m => m.income > 0 || m.expenses > 0).length;
  return (
    <div style={{ ...card, gap: 10 }}>
      {head('Last 6 months')}
      <Columns labels={months.map(m => fmtDay(m + '-15', { month: 'short' }))} series={[{ name: 'Came in', values: flow.map(m => m.income), color: VIZ.series[2] }, { name: 'Went out', values: flow.map(m => m.expenses), color: VIZ.series[0] }]} fmt={fmt} />
      {done > 0 && flow.some(m => m.income > 0) && note(`More came in than went out in ${saved} of the last ${plural(done, 'month')}.`)}
    </div>
  );
}

/* ---------------- Week and year ---------------- */
function WeekPockets({ d, c }: { d: Data; c: Ctx }) {
  const rows = livePockets(d).map(p => allStats(d, c).find(s => s.id === p.id)!).filter(s => s && s.budget > 0);
  const R = 19, C = 2 * Math.PI * R;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ padding: '6px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Pockets this week</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
        {rows.map(s => {
          const used = Math.max(0, Math.min(1, s.spent / s.budget));
          return (
            <button key={s.id} onClick={() => openSheet({ name: 'pocket', id: s.id })} className="hv-n100" style={{ background: 'var(--surface)', borderRadius: 20, padding: 14, border: 0, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', color: 'var(--color-text)', fontFamily: 'inherit', minWidth: 0 }}>
              <svg width="46" height="46" viewBox="0 0 46 46" style={{ flex: 'none' }} aria-hidden="true">
                <circle cx="23" cy="23" r={R} fill="none" stroke="var(--color-neutral-200)" strokeWidth="6" />
                <circle cx="23" cy="23" r={R} fill="none" stroke={s.left < 0 ? BAD : mid(s.hue)} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${Math.max(0.01, used * C)} ${C}`} transform="rotate(-90 23 23)" />
              </svg>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</b>
                <span style={{ fontSize: 12, color: s.left < 0 ? BAD : 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{s.left < 0 ? `${fmt(-s.left)} over` : `${fmt(s.left)} left`}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One month of the year (picked on the hero's bars): what each pocket spent against its plan, or the plan ahead. */
function YearMonth({ d, c, month }: { d: Data; c: Ctx; month: string }) {
  const i = Number(month.slice(5)) - 1, groups = yearTable(d, month.slice(0, 4), c.today).filter(g => !g.income && g.total);
  const fut = month > c.month, spent = groups.reduce((a, g) => a + g.total!.cells[i].v, 0), plan = groups.reduce((a, g) => a + g.total!.cells[i].plan, 0);
  return (
    <div style={{ ...card, gap: 2 }}>
      {head(monthName(month), <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{fut ? `${fmt(plan)} planned` : `${fmt(spent)} of ${fmt(plan)}`}</span>)}
      {groups.length === 0 && note('Nothing planned or spent this month yet.')}
      {groups.map((g, k) => { const x = g.total!.cells[i]; return (
        <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: k ? `1px solid ${LINE}` : 0, fontSize: 15 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 99, flex: 'none', background: mid(g.hue) }} /><span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</span></span>
          <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
            <b style={{ color: x.over ? BAD : undefined, display: 'block' }}>{fmt(x.v)}</b>
            {!fut && <span style={{ fontSize: 11.5, color: 'var(--color-neutral-600)' }}>{`plan ${fmt(x.plan)}`}</span>}
          </span>
        </div>
      ); })}
    </div>
  );
}

/** Bills that fall in some months only, coming in the next 12 months, and what's already saved for each. */
function ComingUp({ d, c }: { d: Data; c: Ctx }) {
  const list = comingUp(d, c.today);
  if (!list.length) return null;
  return (
    <div style={{ ...card, gap: 2 }}>
      {head('Coming up', <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Next 12 months</span>)}
      {list.map((x, k) => (
        <button key={x.b.id} onClick={() => openSheet({ name: 'schedule', id: x.b.id })} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', border: 0, borderTop: k ? `1px solid ${LINE}` : 0, background: 'transparent', color: 'var(--color-text)', fontFamily: 'inherit', fontSize: 15, textAlign: 'left', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontWeight: 600 }}>{x.b.name}</span><span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{monthName(x.month)}</span></span>
          <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
            <b style={{ display: 'block' }}>{fmt(x.amt)}</b>
            <span style={{ fontSize: 11.5, color: x.saved >= x.amt - 0.5 ? GOOD : 'var(--color-neutral-600)' }}>{x.saved >= x.amt - 0.5 ? 'Already saved' : x.saved > 0 ? `${fmt(x.saved)} saved` : 'Not saving for it'}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** The year as a table (computer): rows by pocket and category, past months as they happened, months ahead as planned. */
function YearTable({ d, c }: { d: Data; c: Ctx }) {
  const y = c.today.slice(0, 4), groups = yearTable(d, y, c.today), ci = Number(c.month.slice(5)) - 1;
  const months = Array.from({ length: 12 }, (_, i) => fmtDay(`${y}-${String(i + 1).padStart(2, '0')}-15`, { month: 'short' }));
  const n = (v: number) => (Math.abs(v) < 0.5 ? '–' : fmt(v).replace(/^[^\d-]+/, ''));
  const td = (i: number, extra?: CSSProperties): CSSProperties => ({ padding: '7px 6px', textAlign: 'right', whiteSpace: 'nowrap', borderTop: `1px solid ${LINE}`, background: i === ci ? 'var(--brand-tint, rgba(47,79,224,0.06))' : undefined, ...extra });
  const spark = (cells: Group['rows'][number]['cells']) => {
    const mx = Math.max(1, ...cells.map(x => x.v));
    return <svg width="64" height="20" aria-hidden="true"><polyline points={cells.map((x, i) => `${i * 5.6},${18 - x.v / mx * 16}`).join(' ')} fill="none" stroke="var(--brand)" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
  };
  const line = (r: Group['rows'][number], key: string, bold?: boolean, green?: boolean) => (
    <tr key={key} style={{ fontWeight: bold ? 800 : 500, background: bold ? 'var(--color-neutral-100)' : undefined }}>
      <td style={{ ...td(-1), textAlign: 'left', paddingLeft: 18, color: green ? GOOD : undefined }}>{r.name}</td>
      {r.cells.map((x, i) => <td key={i} style={td(i, { color: x.over ? BAD : x.future ? 'var(--color-neutral-500)' : undefined })}>{n(x.v)}</td>)}
      <td style={td(-1, { fontWeight: 800 })}>{n(r.total)}</td>
      <td style={td(-1, { paddingRight: 18 })}>{!bold && spark(r.cells)}</td>
    </tr>
  );
  return (
    <div style={{ ...card, padding: '8px 0 12px', overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
        <thead><tr>
          <th style={{ textAlign: 'left', paddingLeft: 18, width: 200 }} />
          {months.map((m, i) => <th key={i} style={{ ...td(i, { borderTop: 0 }), fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--color-neutral-700)' }}>{m}</th>)}
          <th style={{ ...td(-1, { borderTop: 0 }), fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--color-neutral-700)' }}>{y}</th><th />
        </tr></thead>
        <tbody>
          {groups.map(g => [
            <tr key={g.id}><td colSpan={15} style={{ padding: '16px 18px 6px', fontWeight: 800, fontSize: 13 }}><span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 99, background: mid(g.hue), marginRight: 8 }} />{g.name}</td></tr>,
            ...g.rows.map((r, k) => line(r, g.id + k, false, r.setAside)),
            ...(g.total && g.rows.length > 1 ? [line(g.total, g.id + 't', true)] : [])
          ])}
        </tbody>
      </table>
      <div style={{ display: 'flex', gap: 18, padding: '12px 18px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>
        <span>Past months: what happened</span><span style={{ color: BAD }}>Red: more than planned</span><span style={{ color: 'var(--color-neutral-500)' }}>Grey: the plan, not here yet</span>
      </div>
    </div>
  );
}

function YearCats({ d, c }: { d: Data; c: Ctx }) {
  const rows = expenseCats(d, c, 'year'), top = rows[0]?.sum ?? 0;
  return (
    <div style={{ ...card, gap: 4 }}>
      {head('Where it went this year', <button onClick={() => setUI({ page: 'categories' })} style={linkBtn}>See all</button>)}
      {rows.length === 0 && note('Nothing spent yet this year.')}
      {rows.slice(0, 6).map((r, i) => (
        <div key={r.name} style={{ padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15 }}><span style={{ fontWeight: 600 }}>{r.name}</span><b>{fmt(r.sum)}</b></div>
          <Bar pct={pctOf(r.sum, top)} h={6} track="var(--color-neutral-100)" fill="var(--brand)" />
        </div>
      ))}
    </div>
  );
}

