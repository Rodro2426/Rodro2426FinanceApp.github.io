// Home's optional boxes: each one is whole on its own, so the catalog (screens/HomeCatalog.tsx) can show it as a preview
// and Home can add it as a block. They start hidden; people add the ones they want.
// Look: a section title, then one surface card. Figures sit on hairlines (never boxes inside the card), icons are ours.
import { freeBal } from '../lib/boxes';
import { useState, type ReactNode } from 'react';
import { useApp, setUI, openSheet } from '../lib/store';
import { ctxOf, fmt, fmtAcct, myAccounts, pctOf } from '../lib/derive';
import { addDays, fmtDay, monthName, shortDate } from '../lib/dates';
import { cashflow, expenseCats, monthsIn, netWorthSeries, pieSlices } from '../lib/reports';
import { investmentsValue, netWorth } from '../lib/networth';
import { billsMonth, cardsDue, compareSoFar, lastWeek, paceOf, tagTotals } from '../lib/homeBoxes';
import { bestStreak, currentStreak, sealedDays } from '../lib/achievements';
import { HUES, ink, tint, RED, LINE } from '../lib/constants';
import { Donut, VIZ, fitFont } from './charts';
import { AcctBadge, Bar, BillBadge, SectionHead } from './bits';
import { PkIcon } from './PocketIcons';
import { CoverBreakdown, FreeBreakdown } from './FreeCard';
import { freeView, homeMode } from '../lib/free';

const GREEN = 'oklch(0.62 0.12 160)', GREEN_INK = 'var(--safe-g-label)';
const Card = ({ children, onClick, gap = 12 }: { children: ReactNode; onClick?: () => void; gap?: number }) =>
  <div onClick={onClick} style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap, cursor: onClick ? 'pointer' : undefined }}>{children}</div>;
const Empty = ({ text }: { text: string }) => <span style={{ fontSize: 14, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{text}</span>;
const Muted = ({ children }: { children: ReactNode }) => <span style={{ fontSize: 12.5, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{children}</span>;
const Big = ({ children, color }: { children: ReactNode; color?: string }) => <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', color }}>{children}</span>;

/** Our icon in a small tile: cobalt on brand tint unless a tone is given. */
export function IconTile({ code, size = 40, bg = 'var(--brand-tint)', color = 'var(--brand)' }: { code: string; size?: number; bg?: string; color?: string }) {
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: size * 0.34, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg, color, fontSize: size * 0.5 }}><PkIcon code={code} /></span>;
}

/** Up or down, drawn (not a text glyph). */
const Tick = ({ up }: { up: boolean }) => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: up ? undefined : 'rotate(180deg)', flex: 'none' }}><path d="m5 12 7-7 7 7M12 19V5" /></svg>;
const Change = ({ v, goodWhenUp = true, children }: { v: number; goodWhenUp?: boolean; children: ReactNode }) => {
  const good = v === 0 || (v > 0) === goodWhenUp;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, padding: '4px 9px', borderRadius: 999, whiteSpace: 'nowrap', background: good ? 'var(--safe-g-bg)' : 'var(--color-neutral-100)', color: good ? GREEN_INK : 'var(--color-text)' }}><Tick up={v >= 0} />{children}</span>;
};

/** Numbers side by side on a hairline, split by hairlines. */
function Figures({ items }: { items: [string, ReactNode, string?][] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length},minmax(0,1fr))`, borderTop: `1px solid ${LINE}`, paddingTop: 10 }}>
      {items.map(([label, value, color], i) => (
        <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, paddingLeft: i ? 12 : 0, borderLeft: i ? `1px solid ${LINE}` : 0 }}>
          <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{label}</span>
          <b style={{ fontSize: 15, color, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>{value}</b>
        </div>
      ))}
    </div>
  );
}

/** One row of a legend: colour dot, name, share, amount. */
const LegendRow = ({ color, label, value, share }: { color: string; label: string; value?: number; share?: string }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, minWidth: 0 }}>
    <span style={{ width: 9, height: 9, borderRadius: 3, background: color, flex: 'none' }} />
    <span style={{ flex: 1, minWidth: 0, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
    {share && <b style={{ fontVariantNumeric: 'tabular-nums' }}>{share}</b>}
    {value != null && <b style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmt(value)}</b>}
  </div>
);

/** Net worth month by month: a soft area under one line, month names below, today's dot at the end. */
function AreaLine({ values, labels }: { values: number[]; labels: string[] }) {
  const W = 300, H = 96, lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo || Math.abs(hi) || 1) * 0.18;
  const y = (v: number) => H - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * H, x = (i: number) => (values.length > 1 ? (i / (values.length - 1)) * W : W);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ position: 'relative', height: H }}>
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
          <defs><linearGradient id="nw-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--brand)" stopOpacity=".2" /><stop offset="1" stopColor="var(--brand)" stopOpacity="0" /></linearGradient></defs>
          <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#nw-fill)" />
          <path d={line} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span style={{ position: 'absolute', right: -5, top: y(values[values.length - 1]) - 5, width: 10, height: 10, borderRadius: 999, background: 'var(--brand)', boxShadow: '0 0 0 2.5px var(--surface-solid)' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-neutral-700)' }}>
        {labels.map((l, i) => <span key={i} style={{ fontWeight: i === labels.length - 1 ? 700 : 500, color: i === labels.length - 1 ? 'var(--color-text)' : undefined }}>{l}</span>)}
      </div>
    </div>
  );
}

/* ---------------- Spending ---------------- */

function PaceBox() {
  const { data: d } = useApp();
  const p = paceOf(d, ctxOf(d)), ok = p.end >= 0;
  return <>
    <SectionHead title="At this pace" right={p.kind === 'trip' ? 'Vacation' : undefined} muted />
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <IconTile code="pk:compass" size={44} bg={ok ? 'var(--safe-g-bg)' : 'var(--color-accent-100)'} color={ok ? GREEN_INK : 'var(--color-accent-800)'} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <b style={{ fontSize: 16, lineHeight: 1.3, color: ok ? undefined : RED }}>{ok ? `${fmt(p.end)} left over by ${shortDate(p.to)}` : `${fmt(-p.end)} short by ${shortDate(p.to)}`}</b>
          <Muted>{`You spend about ${fmt(p.perDay)} a day. If you keep it up, that's how you end.`}</Muted>
        </span>
      </div>
    </Card>
  </>;
}

function CategoryDonutBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), rows = expenseCats(d, c, 'month'), total = rows.reduce((a, r) => a + r.sum, 0);
  const slices = pieSlices(d, rows, 'expense', VIZ.series, '#9b9797');
  const [focus, setFocus] = useState<string | null>(null), cur = slices.find(s => s.label === focus);
  const share = (v: number) => `${total ? Math.round((v / total) * 100) : 0}%`;
  return <>
    <SectionHead title="Spending by category" right="Report" onRight={() => setUI({ page: 'report:cat-exp' })} />
    <Card>
      {rows.length ? <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Donut slices={slices.map(s => ({ key: s.label, value: s.value, color: s.color }))} size={132} width={15} focus={focus} onFocus={setFocus}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)', maxWidth: 80, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur ? cur.label : monthName(c.month)}</span>
          <b style={{ fontSize: fitFont(fmt(cur ? cur.value : total), 82, 15), letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmt(cur ? cur.value : total)}</b>
          {cur && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{share(cur.value)}</span>}
        </Donut>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {slices.slice(0, 5).map(s => <LegendRow key={s.label} color={s.color} label={s.label} share={share(s.value)} />)}
        </div>
      </div> : <Empty text="Nothing spent yet this month." />}
    </Card>
  </>;
}

function LastWeekBox() {
  const { data: d } = useApp();
  const w = lastWeek(d, ctxOf(d)), total = w.days.reduce((a, x) => a + x.spent, 0);
  const max = Math.max(w.perDay * 1.15, ...w.days.map(x => x.spent), 1), H = 104;
  return <>
    <SectionHead title="Last 7 days" right={fmt(total)} muted />
    <Card>
      <div style={{ position: 'relative', height: H, display: 'flex', alignItems: 'flex-end', gap: 8 }}>
        {w.perDay > 0 && <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: H - (w.perDay / max) * H, borderTop: '1.5px dashed var(--color-neutral-400)' }} />}
        {w.days.map(x => <span key={x.date} title={fmt(x.spent)} style={{ flex: 1, height: `${Math.max(4, (x.spent / max) * H)}px`, borderRadius: '8px 8px 4px 4px', background: x.spent > w.perDay && w.perDay > 0 ? RED : 'var(--brand)', opacity: x.spent ? 1 : 0.2 }} />)}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: -4 }}>
        {w.days.map((x, i) => <span key={x.date} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: i === 6 ? 700 : 500, color: i === 6 ? 'var(--color-text)' : 'var(--color-neutral-700)' }}>{i === 6 ? 'Today' : fmtDay(x.date, { weekday: 'narrow' })}</span>)}
      </div>
      {w.perDay > 0 && <Muted>{`The dashed line is ${fmt(w.perDay)}, your free money per day.`}</Muted>}
    </Card>
  </>;
}

function CompareBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), r = compareSoFar(d, c);
  const row = (label: string, x: { now: number; before: number }, than: string) => {
    const diff = x.now - x.before, pct = x.before ? Math.round((Math.abs(diff) / x.before) * 100) : 0;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 12.5, color: 'var(--color-neutral-700)' }}>{label}</span>
          <b style={{ fontSize: 19, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{fmt(x.now)}</b>
          <Muted>{`${fmt(x.before)} ${than}`}</Muted>
        </span>
        {x.before > 0 && <Change v={diff} goodWhenUp={false}>{`${pct}%`}</Change>}
      </div>
    );
  };
  return <>
    <SectionHead title="Compared with before" right="So far" muted />
    <Card gap={14}>
      {row('This week', r.week, 'by this day last week')}
      <span style={{ height: 1, background: LINE }} />
      {row(`${monthName(c.month).replace(/^./, s => s.toUpperCase())}`, r.month, `by this day in ${monthName(addDays(c.month + '-01', -1).slice(0, 7))}`)}
    </Card>
  </>;
}

function TagsBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), rows = tagTotals(d, c).slice(0, 4), top = rows[0]?.sum ?? 0;
  const hue = (t: string) => HUES[Math.max(0, d.tags.indexOf(t)) % HUES.length];
  return <>
    <SectionHead title="By tag" right={monthName(c.month)} muted />
    <Card>
      {rows.length ? rows.map(r => (
        <div key={r.t} onClick={() => openSheet({ name: 'search', tag: r.t })} style={{ display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 14.5 }}>
            <span className="chip1" style={{ fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: tint(hue(r.t)), color: ink(hue(r.t)) }}>#{r.t}</span>
            <b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(r.sum)}</b>
          </div>
          <Bar pct={pctOf(r.sum, top)} h={6} track="var(--color-neutral-100)" fill={ink(hue(r.t))} />
        </div>
      )) : <Empty text="No tagged spending this month. Add a tag when you add an expense." />}
    </Card>
  </>;
}

/* ---------------- Your money ---------------- */

/** Budget's money summary on Home: with pockets, what's left over at the end of the month; without, what's free. */
function SummaryBox() {
  const { data: d } = useApp();
  // The same counting as Home's big number (the P button), so this box and that number tell the same story.
  const c = ctxOf(d), mode = homeMode(d, c);
  return <>
    <SectionHead title="Your month in numbers" right="Budget" onRight={() => setUI({ tab: 'budget' })} />
    {mode === 'pockets' ? <CoverBreakdown /> : <FreeBreakdown v={freeView(d, c)} />}
  </>;
}

function NetWorthBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), months = monthsIn(d, c, 6), values = netWorthSeries(d, months, c);
  const now = netWorth(d), change = values.length > 1 ? values[values.length - 1] - values[values.length - 2] : 0;
  return <>
    <SectionHead title="Net worth" right="Report" onRight={() => setUI({ page: 'report:networth' })} />
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Big>{fmt(now.total)}</Big>
        {values.length > 1 && <Change v={change}>{change >= 0 ? `${fmt(change)} up this month` : `${fmt(-change)} down this month`}</Change>}
      </div>
      {values.length > 1 && <AreaLine values={values} labels={months.map(m => fmtDay(m + '-15', { month: 'short' }).replace('.', ''))} />}
      <Figures items={[['You have', fmt(now.accounts)], ...(now.others > 0.004 ? [['Investments and more', fmt(now.others)] as [string, ReactNode]] : []), ['You owe', fmt(now.debts), now.debts > 0 ? RED : undefined]]} />
    </Card>
  </>;
}

function AccountsBox() {
  const { data: d } = useApp();
  // What goals keep in boxes isn't counted, like in Accounts.
  const list = myAccounts(d).filter(a => a.type !== 'card' && !(a.box && a.bal > 0.004 && freeBal(d, a) <= 0.004)), total = list.reduce((a, x) => a + freeBal(d, x), 0);
  return <>
    <SectionHead title="Your accounts" right={fmt(total)} muted />
    <Card gap={0}>
      {list.length ? list.map((a, i) => (
        <div key={a.id} onClick={() => openSheet({ name: 'acct', id: a.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', padding: '9px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
          <AcctBadge photo={a.photo} initial={a.name.trim().charAt(0).toUpperCase()} size={36} radius={12} bg={tint(a.hue)} color={ink(a.hue)} fs={15} bank={a.name} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{a.kind}</span>
          </span>
          <b style={{ fontSize: 15, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{fmtAcct(a, freeBal(d, a))}</b>
        </div>
      )) : <Empty text="No accounts yet." />}
    </Card>
  </>;
}

function CardsBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), list = cardsDue(d, c.today);
  return <>
    <SectionHead title="Credit cards" right="Accounts" onRight={() => setUI({ tab: 'accounts' })} />
    <Card gap={0}>
      {list.length ? list.map((x, i) => (
        <div key={x.a.id} onClick={() => openSheet({ name: 'acct', id: x.a.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', padding: '9px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
          <AcctBadge photo={x.a.photo} initial={x.a.name.trim().charAt(0).toUpperCase()} size={36} radius={12} bg={tint(x.a.hue)} color={ink(x.a.hue)} fs={15} bank={x.a.name} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.a.name}</span>
            <span style={{ fontSize: 12, color: x.overdue ? RED : 'var(--color-neutral-700)', fontWeight: x.overdue ? 700 : 500 }}>
              {x.statement > 0.004 ? (x.overdue ? `Overdue since ${shortDate(x.due!)}` : x.due ? `Pay by ${shortDate(x.due)}` : 'To pay') : `${fmt(x.later)} on the next statement`}
            </span>
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <b style={{ fontSize: 15, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: x.overdue ? RED : undefined }}>{fmt(x.statement > 0.004 ? x.statement : x.later)}</b>
            {Math.abs(x.a.bal - (x.statement > 0.004 ? x.statement : x.later)) > 0.5 && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{`${fmt(x.a.bal)} owed in all`}</span>}
          </span>
        </div>
      )) : <Empty text="Your cards owe nothing right now." />}
    </Card>
  </>;
}

function InvestmentsBox() {
  const { data: d } = useApp();
  const v = investmentsValue(d);
  // Accounts that earn interest show here like in Investments, but `v.total` (what net worth adds) leaves them out.
  const parts = [{ key: 'Stocks', value: v.stocks, color: VIZ.series[0] }, { key: 'CDTs', value: v.cdts, color: VIZ.series[6] }, { key: 'Funds', value: v.funds, color: VIZ.series[2] }, { key: 'Accounts', value: v.earning, color: VIZ.series[3] }].filter(x => x.value > 0);
  return <>
    <SectionHead title="Investments" right="Open" onRight={() => setUI({ page: 'investments' })} />
    <Card onClick={() => setUI({ page: 'investments' })}>
      {parts.length ? <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Donut slices={parts} size={116} width={13}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Total</span>
          <b style={{ fontSize: fitFont(fmt(v.total + v.earning), 70, 14), letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmt(v.total + v.earning)}</b>
        </Donut>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {parts.map(p => <LegendRow key={p.key} color={p.color} label={p.key} value={p.value} />)}
          {v.stocksCount > 0 && <span style={{ alignSelf: 'flex-start' }}><Change v={v.stocksGain}>{`${fmt(Math.abs(v.stocksGain))} on stocks`}</Change></span>}
        </div>
      </div> : <Empty text="No investments yet. Add stocks, CDTs or funds in Investments." />}
    </Card>
  </>;
}

function CashflowBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), r = cashflow(d, [c.month])[0], max = Math.max(r.income, r.expenses, 1);
  return <>
    <SectionHead title="In and out" right={monthName(c.month)} muted />
    <Card>
      {([['Came in', r.income, GREEN], ['Went out', r.expenses, 'var(--brand)']] as const).map(([label, v, color]) => (
        <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14.5 }}><span style={{ fontWeight: 600 }}>{label}</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(v)}</b></div>
          <Bar pct={pctOf(v, max)} h={8} track="var(--color-neutral-100)" fill={color} />
        </div>
      ))}
      <span style={{ fontSize: 13, fontWeight: 700, color: r.net >= 0 ? GREEN_INK : RED }}>{r.net >= 0 ? `You kept ${fmt(r.net)} this month` : `You spent ${fmt(-r.net)} more than came in`}</span>
    </Card>
  </>;
}

/* ---------------- Goals and payments ---------------- */

function GoalsBox() {
  const { data: d } = useApp();
  return <>
    <SectionHead title="Savings goals" right="Budget" onRight={() => setUI({ tab: 'budget' })} />
    <Card gap={14}>
      {d.goals.length ? d.goals.map(g => (
        <div key={g.id} onClick={() => openSheet({ name: 'goal', id: g.id })} style={{ display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14.5 }}><span style={{ fontWeight: 700 }}>{g.name}</span><b style={{ color: ink(g.hue) }}>{Math.round((g.saved / Math.max(1, g.target)) * 100)}%</b></div>
          <Bar pct={pctOf(g.saved, g.target)} h={8} track={tint(g.hue)} fill={ink(g.hue)} />
          <Muted>{`${fmt(g.saved)} of ${fmt(g.target)}`}</Muted>
        </div>
      )) : <Empty text="No savings goals yet." />}
    </Card>
  </>;
}

function BillsBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), b = billsMonth(d, c);
  return <>
    <SectionHead title="Bills and subscriptions" right={`${fmt(b.total)} / mo`} muted />
    <Card>
      {b.count ? <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 14.5, fontWeight: 600 }}>{`${b.paidCount} of ${b.count} paid`}</span>
          <Muted>{`${fmt(b.total - b.paid)} to go`}</Muted>
        </div>
        <Bar pct={pctOf(b.paid, b.total)} h={8} track="var(--color-neutral-100)" fill={GREEN} />
        {b.next && <div onClick={() => openSheet({ name: 'schedule', id: b.next!.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, borderTop: `1px solid ${LINE}`, paddingTop: 12, cursor: 'pointer' }}>
          <BillBadge b={b.next} size={36} radius={12} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.next.name}</span>
            <span style={{ fontSize: 12, color: b.next.dueColor }}>{`Next · ${b.next.dueLabel}`}</span>
          </span>
          <b style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{fmt(b.nextAmt)}</b>
        </div>}
        {!b.next && <span style={{ fontSize: 13, fontWeight: 700, color: GREEN_INK }}>{`All paid for ${monthName(c.month)}.`}</span>}
      </> : <Empty text="No bills or subscriptions yet." />}
    </Card>
  </>;
}

function StreakBox() {
  const { data: d } = useApp();
  const c = ctxOf(d), now = currentStreak(d, c.today), best = bestStreak(d, c.today), sealed = sealedDays(d);
  const days = Array.from({ length: 7 }, (_, i) => addDays(c.today, i - 6));
  return <>
    <SectionHead title="Streak" right="Calendar" onRight={() => setUI({ tab: 'calendar' })} />
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <IconTile code="pk:flame" size={44} bg="var(--stamp-tint)" color="var(--stamp)" />
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Big>{now === 1 ? '1 day' : `${now} days`}</Big>
          <Muted>{best > now ? `Your best: ${best} days` : 'Your best so far'}</Muted>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        {days.map((x, i) => {
          const on = sealed.has(x);
          return <span key={x} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ width: '100%', maxWidth: 34, aspectRatio: '1', borderRadius: 10, background: on ? 'var(--stamp)' : 'var(--color-neutral-100)', color: on ? 'var(--stamp-ink)' : 'var(--color-neutral-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{Number(x.slice(8))}</span>
            <span style={{ fontSize: 12, fontWeight: i === 6 ? 700 : 500, color: i === 6 ? 'var(--color-text)' : 'var(--color-neutral-700)' }}>{fmtDay(x, { weekday: 'narrow' })}</span>
          </span>;
        })}
      </div>
    </Card>
  </>;
}

export type BoxGroup = 'spend' | 'money' | 'plans' | 'home';
export const BOX_GROUPS: [BoxGroup, string][] = [['spend', 'Spending'], ['money', 'Your money'], ['plans', 'Goals and payments'], ['home', 'Home basics']];

/** The catalog: name, what it's for, its icon, its group, and the box itself. Order here is the catalog's order. */
export const HOME_BOXES: { id: string; name: string; desc: string; icon: string; group: BoxGroup; C: () => ReactNode }[] = [
  { id: 'pace', name: 'At this pace', desc: 'How you end the month if you keep spending like this', icon: 'pk:compass', group: 'spend', C: PaceBox },
  { id: 'catpie', name: 'Spending by category', desc: 'A ring of this month, biggest categories first', icon: 'pk:donut', group: 'spend', C: CategoryDonutBox },
  { id: 'last7', name: 'Last 7 days', desc: 'Spending per day, against your free money per day', icon: 'pk:bars', group: 'spend', C: LastWeekBox },
  { id: 'compare', name: 'Compared with before', desc: 'This week and month against the same days before', icon: 'pk:compare', group: 'spend', C: CompareBox },
  { id: 'tags', name: 'By tag', desc: 'What each tag cost this month', icon: 'pk:tag', group: 'spend', C: TagsBox },
  { id: 'summary', name: 'Your month in numbers', desc: "What you have, what still goes out, and what's left", icon: 'pk:money', group: 'money', C: SummaryBox },
  { id: 'networth', name: 'Net worth', desc: 'What you have minus what you owe, month by month', icon: 'pk:trend', group: 'money', C: NetWorthBox },
  { id: 'accounts', name: 'Your accounts', desc: 'Every bank, savings and cash balance', icon: 'pk:bank', group: 'money', C: AccountsBox },
  { id: 'cards', name: 'Credit cards', desc: 'What to pay on each card, and by when', icon: 'pk:card', group: 'money', C: CardsBox },
  { id: 'invest', name: 'Investments', desc: 'Stocks, CDTs and funds in one ring', icon: 'pk:chart', group: 'money', C: InvestmentsBox },
  { id: 'cashflow', name: 'In and out', desc: 'What came in and what went out this month', icon: 'pk:swap', group: 'money', C: CashflowBox },
  { id: 'goals', name: 'Savings goals', desc: 'How close you are to each goal', icon: 'pk:target', group: 'plans', C: GoalsBox },
  { id: 'bills', name: 'Bills and subscriptions', desc: "How much of this month's bills is paid, and what's next", icon: 'pk:receipt', group: 'plans', C: BillsBox },
  { id: 'streak', name: 'Streak', desc: 'Days in a row you logged your spending', icon: 'pk:flame', group: 'plans', C: StreakBox }
];
export const BOX_IDS = HOME_BOXES.map(b => b.id);

/** Home's own blocks, as the catalog lists them. */
export const HOME_BASE: { id: string; name: string; desc: string; icon: string; group: BoxGroup }[] = [
  { id: 'pockets', name: 'Your pockets', desc: 'What is left in each pocket', icon: 'pk:pocket', group: 'home' },
  { id: 'friends', name: 'Friends & trips', desc: 'Who owes you, what you owe, and shared trips', icon: 'pk:people', group: 'home' },
  { id: 'coming', name: 'Coming up', desc: 'Bills due soon', icon: 'pk:calendar', group: 'home' },
  { id: 'recent', name: 'Recent', desc: 'Latest expenses and income, day by day', icon: 'pk:list', group: 'home' }
];
