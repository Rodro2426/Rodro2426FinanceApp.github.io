// How "free to spend" is worked out (lib/free.ts), read top to bottom like a sum: what you have (only your accounts), what's coming in, what still goes out,
// a heavy rule, and the result. In "Just the month" both groups start folded (a big total with an arrow); open one to
// see every account, person, card, bill and debt on its own line, and tap a line to leave it out and try a scenario.
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { coverView, nextMonthKey, onByDefault, overWithoutNext, resetFreeParts, toggleFreePart, type FreePart, type FreeView } from '../lib/free';
import { findMismatches } from '../lib/plan';
import { openSheet, setData, setUI, useApp } from '../lib/store';
import { ctxOf, fmt, liveStats, plural, pocketStats } from '../lib/derive';
import { monthName, shortDate, todayISO } from '../lib/dates';
import { LINE, RED, ink, tint } from '../lib/constants';
import { AcctBadge, BillBadge, PocketDot } from './bits';
import { hueOf } from './Friend';
import { IconTile } from './HomeBoxes';
import * as I from './icons';

const money = (n: number) => (n > 0 ? '+' : '') + fmt(n);

/** The round tick at the start of a row: filled cobalt when the line counts, an empty ring when it's left out. */
const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? 'var(--band)' : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px var(--color-neutral-300)', color: '#fff', transition: 'background-color .18s, box-shadow .18s' }}>
    {on && <I.Check size={13} />}
  </span>
);

/** What a line is, in words: the account type, the card's pay-by day, the bill's due day, who owes whom. */
function useLine(p: FreePart, today: string): { badge: ReactNode; sub: string; sub2?: string; late: boolean } {
  const { data: d } = useApp();
  const late = !!p.due && p.due < today;
  if (p.kind === 'acct' || p.kind === 'card') {
    const a = d.accounts.find(x => x.id === p.ref);
    const badge = <AcctBadge photo={a?.photo} initial={p.name.trim().charAt(0).toUpperCase()} size={34} radius={11} bg={tint(a?.hue ?? 250)} color={ink(a?.hue ?? 250)} fs={14} bank={p.name} />;
    if (p.kind === 'acct') return { badge, sub: a?.kind ?? '', late: false };
    // A card with a cutoff day: this statement (pay by its day) and what goes on the next one, each with its dates.
    if (p.stage === 'later') return { badge, sub: `Next statement: pay by ${shortDate(p.due!)}`, sub2: `Cuts on ${shortDate(p.cut!)}`, late: false };
    if (p.stage === 'statement') return { badge, sub: late ? `This statement: overdue since ${shortDate(p.due!)}` : `This statement: pay by ${shortDate(p.due!)}`, sub2: `Cut on ${shortDate(p.cut!)}`, late };
    return { badge, sub: p.due ? (late ? `Overdue since ${shortDate(p.due)}` : `Pay by ${shortDate(p.due)}`) : 'Credit card', late };
  }
  if (p.kind === 'income' || p.kind === 'next') {
    const badge = <IconTile code="pk:money" size={34} bg="var(--safe-g-bg)" color="var(--safe-g-label)" />;
    if (p.kind === 'next') return { badge, sub: `Next pay, arrives ${shortDate(p.due!)}`, sub2: 'Tick it to count it', late: false };
    return { badge, sub: late ? `Should have arrived ${shortDate(p.due!)}` : `Arrives ${shortDate(p.due!)}`, late: false };
  }
  if (p.kind === 'pocket') {
    const st = pocketStats(d, p.ref, ctxOf(d));
    return { badge: st ? <PocketDot st={st} size={34} fs={16} bg={tint(st.hue)} color={ink(st.hue)} radius={11} /> : null, sub: st?.period === 'month' ? 'Every month' : st?.period === 'half' ? 'Every 15 days' : 'Every week', late: false };
  }
  if (p.kind === 'goal') {
    const g = d.goals.find(x => x.id === p.ref);
    return { badge: <AcctBadge initial={p.name.trim().charAt(0).toUpperCase()} size={34} radius={11} bg={tint(g?.hue ?? 155)} color={ink(g?.hue ?? 155)} fs={14} />, sub: 'Saved for this goal, not to spend', late: false };
  }
  if (p.kind === 'bill') {
    const b = d.bills.find(x => x.id === p.ref);
    return { badge: b ? <BillBadge b={b} size={34} radius={11} /> : null, sub: late ? `Overdue since ${shortDate(p.due!)}` : `Due ${shortDate(p.due!)}`, late };
  }
  // The same colour the person has in Friends.
  const badge = <AcctBadge initial={p.name.trim().charAt(0).toUpperCase()} size={34} radius={999} bg={tint(hueOf(p.name))} color={ink(hueOf(p.name))} fs={14} />;
  const sub = p.kind === 'owed' ? (p.due ? `Owes you, by ${shortDate(p.due)}` : 'Owes you') : (p.due ? `You owe them, by ${shortDate(p.due)}` : 'You owe them');
  return { badge, sub, late };
}

/** A line: tick, badge, the name with its amount on the right, and underneath, with the whole width, what it is and when. */
function PartRow({ p, last, today }: { p: FreePart; last: boolean; today: string }) {
  const { badge, sub, sub2, late } = useLine(p, today);
  return (
    <button role="checkbox" aria-checked={p.on} aria-label={`Count ${p.name}`} onClick={() => setData(x => toggleFreePart(x, p.key))} className="hv-n100"
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', border: 0, borderBottom: last ? 0 : `1px solid ${LINE}`, background: 'transparent', color: 'var(--color-text)', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
      <Tick on={p.on} />
      <span style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, opacity: p.on ? 1 : 0.45, transition: 'opacity .18s' }}>
        {badge}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textDecoration: p.on ? 'none' : 'line-through' }}>{money(p.amt)}</span>
          </span>
          {sub && <span style={{ fontSize: 12, lineHeight: 1.35, fontWeight: late ? 700 : 500, color: late ? RED : 'var(--color-neutral-700)' }}>{sub}</span>}
          {sub2 && <span style={{ fontSize: 12, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>{sub2}</span>}
        </span>
      </span>
    </button>
  );
}

/** A folded group: its name, what's in it in plain words, its total (only lines that count) and an arrow. Open, every line. */
function Group({ title, parts, counts, today, line, tone }: { title: string; parts: FreePart[]; counts: string[]; today: string; line?: boolean; /** Green for what you have, red for what leaves. */ tone?: string }) {
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const total = parts.filter(p => p.on).reduce((a, p) => a + p.amt, 0), off = parts.filter(p => !p.on && onByDefault(p.key)).length;
  const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toggle = () => {
    const el = body.current;
    if (!open) { setOpen(true); return; }
    setOpen(false);
    if (!el || still()) return;
    el.getAnimations().forEach(a => a.cancel());
    el.animate([{ height: `${el.offsetHeight}px` }, { height: '0px' }], { duration: 220, easing: 'cubic-bezier(.32, .72, 0, 1)' });
  };
  // The lines are built once and kept (folded to 0 height), so opening or closing only moves the height, never rebuilds them.
  const lines = useMemo(() => parts.length
    ? parts.map((p, i) => <PartRow key={p.key} p={p} last={i === parts.length - 1} today={today} />)
    : <span style={{ display: 'block', padding: '4px 0 10px', fontSize: 13, color: 'var(--color-neutral-700)' }}>Nothing here.</span>, [parts, today]);
  // Opening: once the lines are in, grow from 0 to their height and let them fade down into place.
  useLayoutEffect(() => {
    const el = body.current, list = inner.current;
    if (!open || !el || !list || still()) return;
    el.getAnimations().forEach(a => a.cancel());
    el.animate([{ height: '0px' }, { height: `${list.offsetHeight}px` }], { duration: 320, easing: 'cubic-bezier(.32, .72, 0, 1)' });
    list.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 40, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'backwards' });
  }, [open]);
  return (
    <div style={{ borderBottom: line ? `1px solid ${LINE}` : 0 }}>
      <button onClick={toggle} aria-expanded={open} className="hv-n100"
        style={{ width: '100%', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 0', border: 0, background: 'transparent', color: 'var(--color-text)', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{title}</span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', color: total ? tone : undefined }}>{money(total)}</span>
          {/* What's inside, in plain words; each piece is its own text so it translates whole, the dot after it. */}
          <span style={{ display: 'flex', flexWrap: 'wrap', columnGap: 6, fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-neutral-700)' }}>
            {[...counts, ...(off > 0 ? [plural(off, 'line left out', 'lines left out')] : [])].map((c, i, all) => (
              <span key={c} style={{ whiteSpace: 'nowrap', fontWeight: off > 0 && i === all.length - 1 ? 700 : 500 }}><span>{c}</span>{i < all.length - 1 ? ' ·' : ''}</span>
            ))}
          </span>
        </span>
        <span aria-hidden="true" style={{ width: 32, height: 32, marginTop: 2, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)', color: 'var(--color-text)', transform: `rotate(${open ? 180 : 0}deg)`, transition: 'transform .25s cubic-bezier(.23, 1, .32, 1)' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </button>
      {/* Opening animates the measured height (drawer curve, 320 ms) while the lines fade down into place; closing runs
          back in 220 ms. Folded, the lines stay built but take no room and can't be reached. */}
      <div ref={body} inert={!open} style={{ height: open ? 'auto' : 0, overflow: 'hidden' }}>
        <div ref={inner} style={{ paddingBottom: 6 }}>{lines}</div>
      </div>
    </div>
  );
}

/** The same deep red in light and dark: RED turns pale in dark mode, and the letters on it are white. */
const DEEP_RED = '#ae1800';
/** The result: a solid cobalt block (red when short) with what it all adds up to, big and white. */
const Result = ({ label, sub, amt, note }: { label: string; sub?: string; amt: number; note?: string }) => (
  <div style={{ marginTop: 14, borderRadius: 18, padding: '14px 16px', background: amt < 0 ? DEEP_RED : 'var(--band)', color: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
    <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
      <span style={{ flex: '1 1 72px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{label}</span>
        {sub && <span style={{ fontSize: 12.5, color: 'rgba(255,255,255,.85)' }}>{sub}</span>}
      </span>
      <span style={{ fontSize: fmt(amt).length > 15 ? 20 : fmt(amt).length > 13 ? 24 : 28, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1, marginLeft: 'auto', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{fmt(amt)}</span>
    </span>
    {note && <span className="note-pill" style={{ borderColor: amt < 0 ? '#fff' : undefined }}>{note}</span>}
  </div>
);
const freeSub = (v: FreeView) => (v.left > 0 ? `${fmt(v.today.budget)} a day` : undefined);

const count = (n: number, one: string, many: string) => (n ? [plural(n, one, many)] : []);
const pill: React.CSSProperties = { alignSelf: 'flex-start', height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-text)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' };
const ResetButton = () => <button onClick={() => setData(resetFreeParts)} className="hv-n200" style={pill}>Back to normal</button>;
const changed = (ps: FreePart[]) => ps.some(p => p.on !== onByDefault(p.key));
const CARD: React.CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: '2px 16px 16px', display: 'flex', flexDirection: 'column' };
const outCounts = (of: (k: FreePart['kind']) => FreePart[]) => [...count(new Set(of('card').map(p => p.ref)).size, 'card', 'cards'), ...count(of('bill').length, 'bill to pay', 'bills to pay'), ...count(of('iowe').length, 'debt', 'debts'), ...count(of('goal').length, 'goal', 'goals')];
const comingCounts = (of: (k: FreePart['kind']) => FreePart[]) => [...count(of('income').length, 'pay coming', 'pays coming'), ...count(of('owed').length, 'person owes you', 'people owe you')];

export function FreeBreakdown({ v }: { v: FreeView }) {
  const today = todayISO();
  const card: React.CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: '2px 16px 16px', display: 'flex', flexDirection: 'column' };
  if (v.kind === 'trip') {
    const plain = (label: string, amt: number, sub: string) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${LINE}` }}>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span><span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span></span>
        <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{money(amt)}</span>
      </div>
    );
    return <div style={card}>
      {plain('Vacation budget', v.income, `${shortDate(v.from)} – ${shortDate(v.to)}`)}
      {plain('Spent', -v.spent, `since ${shortDate(v.from)}`)}
      <Result label="Left for the vacation" sub={freeSub(v)} amt={v.left} />
    </div>;
  }
  const of = (k: FreePart['kind']) => v.parts.filter(p => p.kind === k);
  const have = of('acct'), coming = [...of('income'), ...of('next'), ...of('owed')], out = [...of('card'), ...of('bill'), ...of('iowe'), ...of('goal')];
  const anyOff = changed(v.parts), month = v.from.slice(0, 7), over = overWithoutNext(v);
  return (
    <div style={card}>
      <Group title="What you have" tone="var(--ok-ink)" parts={have} today={today} line counts={count(have.length, 'account', 'accounts')} />
      {coming.length > 0 && <Group title="What's coming in" tone="var(--ok-ink)" parts={coming} today={today} line counts={comingCounts(of)} />}
      <Group title="What still goes out" tone={RED} parts={out} today={today} counts={outCounts(of)} />
      <Result label={over ? `Left for ${monthName(nextMonthKey(month))}` : `Free in ${monthName(month)}`} sub={freeSub(v)} amt={v.left} note={over ? `${fmt(-over)} in ${monthName(month)}` : undefined} />
      {anyOff && <div style={{ marginTop: 10 }}><ResetButton /></div>}
    </div>
  );
}

/**
 * With pockets (Budget, under the pockets): what you have, what still goes out, and what each pocket still has to spend
 * this month; the result is what's left over at the end of the month, or what's missing to cover the pockets.
 */
export function CoverBreakdown() {
  const { data: d } = useApp();
  const c = ctxOf(d), v = coverView(d, c), today = c.today, month = monthName(c.month);
  const of = (k: FreePart['kind']) => v.parts.filter(p => p.kind === k);
  const have = of('acct'), coming = [...of('income'), ...of('next'), ...of('owed')], out = [...of('card'), ...of('bill'), ...of('iowe'), ...of('goal')], pockets = of('pocket');
  const anyOff = changed(v.parts), short = v.left < -0.004;
  const mm = findMismatches(d, c), issues = mm.orphan.length;
  return (
    <div style={CARD}>
      <Group title="What you have" tone="var(--ok-ink)" parts={have} today={today} line counts={count(have.length, 'account', 'accounts')} />
      {coming.length > 0 && <Group title="What's coming in" tone="var(--ok-ink)" parts={coming} today={today} line counts={comingCounts(of)} />}
      <Group title="What still goes out" tone={RED} parts={out} today={today} line counts={outCounts(of)} />
      <Group title="What your pockets still spend" parts={pockets} today={today} counts={[...count(pockets.length, 'pocket', 'pockets'), `until ${shortDate(v.to)}`]} />
      <Result label={short ? `Short in ${month}` : `Left over in ${month}`} amt={v.left} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {short && liveStats(d, c).some(p => p.left > 0.004) && <button onClick={() => openSheet({ name: 'cover' })} className="hv-acc600" style={{ ...pill, background: 'var(--action)', color: 'var(--action-ink)' }}>Cover the shortfall</button>}
          {short && <button onClick={() => setUI({ sheet: null, page: 'checkup' })} className="hv-n200" style={pill}>Check my accounts</button>}
          {anyOff && <ResetButton />}
          {issues > 0 && <button onClick={() => openSheet({ name: 'reconcile' })} className="hv-n200" style={{ ...pill, background: 'oklch(0.96 0.055 92)', color: 'oklch(0.36 0.08 75)' }}>{`Money counted twice? (${issues})`}</button>}
        </div>
      </div>
    </div>
  );
}
