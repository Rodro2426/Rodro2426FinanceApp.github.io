import { PocketSquares, TagWords } from '../ui/PickSquares';
import { Fit } from '../ui/Fit';
import { moneyHidden } from '../lib/privacy';
import { glyph, lastEmoji, POCKET_ICONS } from '../ui/PocketIcons';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useApp, setData, setUI, openSheet, closeSheet, flash, getState } from '../lib/store';
import { UNCAT, catLabel } from '../lib/folders';
import { catHue } from '../ui/CategoryPicker';
import { cashbackOn, cashbackPct } from '../lib/cards';
import { addPaidByFriend, addYouPaid, otherAmounts, splitShares, typeAmount, type Typed } from '../lib/friendSplit';
import { FriendSplitBox, type SplitPerson } from './DebtSheets';
import { HUES, LINE, RED, TEXT, glassOn, ink, mid, tint, lively } from '../lib/constants';
import { freeMode, monthRoom, tiedBills } from '../lib/free';
import { DEFAULT_PAYDAYS, halfBase, livePockets, curCode, moneyScale, curInfo, isMonthly, periodsInMonth, sliderStep, withMonthPlan, weekBase, weeksText, weeksWorth, DAY_LETTERS, DAY_NAMES, catOf, editMove, incomeMoves, moveInPeriod, moveMax, moveMonth, moveTime, undoMove, allStats, monthAhead, byDateDesc, chargeAccount, ctxOf, curSymbol, dayLabel, dayStats, fmt, fmtAcct, fmtIn, symbolIn, isHalf, monthExpenses, monthPlanOf, monthStats, num, pctOf, periodAt, pocketCtx, pocketStats, weekdayOf, roundAmt, sortedExpenses, uid, weekExpenses, weeksLeft, type DayStats, myExpenses } from '../lib/derive';
import { formatNumber } from '../lib/currency';
import { latestRate } from '../lib/trm';
import { ownCur, rateOf } from '../lib/acctCur';
import type { CurrencyCode } from '../lib/currency';
import { salaryBills } from '../lib/salary';
import { refreshUsdRate } from '../lib/invest';
import { addDays, ctxAt, daysBetween, daysInMonth, inRange, monthName, relDay, shortDate, todayISO, weekPart, weekParts } from '../lib/dates';
import { counted } from '../lib/insights';
import { pickPhoto } from '../lib/photo';
import { applyRestOfMonth } from '../lib/monthChange';
import { COVER, NEXT, goalParts, goalRoom, pocketToSpend, addExtraIncome, borrowNext, coverFirst, coverWith, leftovers, monthSummary, overBy, refillFrom, splitAmong, suggestCover, suggestRefill, transferLeftover, type ExtraIncome, type SplitDist, type SplitMode } from '../lib/plan';
import { largestRemainder, unitsFor } from '../lib/split';
import type { Data, Move, Pocket, PocketView } from '../lib/types';
import { BigAmount, CashbackBox, DateField, Fill, Toggle, Bar, ExpRow, FieldLabel, GhostDanger, PctSlider, PocketDot, PrimaryBtn, Segmented, SmallAmount, expView, textInput } from '../ui/bits';
import { useDesk } from '../ui/Desk';
import { MoneyInput } from '../ui/MoneyInput';
import { AmountField, padText } from '../ui/AmountPad';
import { HuePicker } from '../ui/HuePicker';
import { CategoryPicker, IncomeCategoryPicker, type CatPick } from '../ui/CategoryPicker';
import { tr } from '../lib/i18n';
import { SayButton } from './SaySheet';
import { SheetFrame } from './Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import * as I from '../ui/icons';
import { matchName, nameKey, suggest, usable, type Fill as AutoFill, type Learned } from '../lib/autofill';
import { FillChoices, FilledPill, NameSuggestions } from '../ui/Autofill';
import { goalsUnder, isInnerBox } from '../lib/boxes';
import { offerGoal } from '../lib/goals';
import { GoalStop } from './GoalSheets';

const pill = (k: string, h: number) => ({ fontSize: 12, fontWeight: 600, color: k, background: glassOn(h), padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }) as const;

/* ---------------- Search ---------------- */
export function SearchSheet({ tag, cat, from, to }: { tag?: string | null; cat?: string | null; from?: string; to?: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [q, setQ] = useState('');
  const [filterTag, setFilterTag] = useState<string | null>(tag ?? null);
  const [filterCat, setFilterCat] = useState<string | null>(cat ?? null);
  const [days, setDays] = useState(from && to ? { from, to } : null);
  const searchRef = useRef<HTMLInputElement>(null);
  const back = { name: 'search' as const, tag: filterTag, cat: filterCat, ...days };
  // Focus after the sheet has slid in, without letting Safari scroll the page.
  useEffect(() => { if (days) return; const t = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 300); return () => clearTimeout(t); }, []);
  const stats = new Map(allStats(d, c).map(x => [x.id, x]));
  const qs = q.trim().toLowerCase().replace(/^#/, '');
  const mine = days && new Set(myExpenses(d).filter(counted).map(e => e.id));
  const matches = sortedExpenses(d).filter(e => {
    if (days && !(mine!.has(e.id) && inRange(e.date, days.from, days.to))) return false;
    const tg = e.tags || [];
    if (filterTag && !tg.includes(filterTag)) return false;
    if (filterCat && catOf(e)[0] !== filterCat) return false;
    if (!qs) return true;
    const pn = (stats.get(e.p)?.name || '').toLowerCase(), an = (d.accounts.find(a => a.id === e.a)?.name || '').toLowerCase();
    return e.note.toLowerCase().includes(qs) || pn.includes(qs) || an.includes(qs) || tg.some(t => t.includes(qs)) || catOf(e).join(' ').toLowerCase().includes(qs);
  });
  const shown = matches.slice(0, 200).map(e => expView(d, e, c, stats));
  const tagHue = (t: string) => HUES[Math.max(0, d.tags.indexOf(t)) % HUES.length];
  const tagCount = (t: string) => d.expenses.filter(e => (e.tags || []).includes(t)).length;
  const catCount = (k: string) => d.expenses.filter(e => catOf(e)[0] === k).length;
  const catNames = [...new Set([...d.cats.map(k => k.name), ...d.expenses.map(e => catOf(e)[0])])].filter(catCount).sort((a, b) => catCount(b) - catCount(a));
  const chips = [{ key: '', label: 'All tags', on: !filterTag, hue: null as number | null, pick: () => setFilterTag(null) },
    ...d.tags.filter(tagCount).map(t => ({ key: t, label: `#${t} · ${tagCount(t)}`, on: filterTag === t, hue: tagHue(t), pick: () => setFilterTag(f => (f === t ? null : t)) }))];

  return (
    <SheetFrame title="Transactions" topOnFocus>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 560 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, background: 'var(--surface)', borderRadius: 999, padding: '0 18px', height: 56, flex: 'none' }}>
          <I.Search size={20} color="var(--color-neutral-500)" />
          <input placeholder="Search by name, category, pocket or #tag" value={q} onChange={e => setQ(e.target.value)} ref={searchRef} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, color: TEXT, padding: 0, outline: 'none' }} />
          {q && <button onClick={() => setQ('')} aria-label="Clear" style={{ width: 24, height: 24, borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><I.X size={12} sw={3} /></button>}
        </div>
        {days && <button onClick={() => setDays(null)} aria-label="See every date" style={{ alignSelf: 'flex-start', height: 44, marginTop: 12, padding: '0 14px', borderRadius: 999, border: 0, background: TEXT, color: 'var(--on-text)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}><span>{days.from === days.to ? shortDate(days.from) : `${shortDate(days.from)} – ${shortDate(days.to)}`}</span><I.X size={12} sw={3} /></button>}
        <div className="noscroll" aria-label="Filter by category" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '12px -20px 0', padding: '0 20px' }}>
          {[{ k: '', label: 'All categories' }, ...catNames.map(k => ({ k, label: `${k} · ${catCount(k)}` }))].map(g => {
            const on = g.k ? filterCat === g.k : !filterCat;
            return <button key={'c' + g.k} onClick={() => setFilterCat(g.k ? (filterCat === g.k ? null : g.k) : null)} style={{ flex: 'none', height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: on ? TEXT : 'var(--surface)', color: on ? 'var(--on-text)' : TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{g.label}</button>;
          })}
        </div>
        <div className="noscroll" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '8px -20px 0', padding: '0 20px' }}>
          {chips.map(g => (
            <button key={g.key} onClick={g.pick} style={{ flex: 'none', height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: g.on ? (g.hue != null ? ink(g.hue) : TEXT) : 'var(--surface)', color: g.on ? 'var(--on-text)' : TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease' }}>{g.label}</button>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '16px 4px 8px', fontSize: 13 }}>
          <span style={{ color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{matches.length === 1 ? '1 transaction' : `${matches.length} transactions`}</span>
          <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>−{fmt(matches.reduce((a, e) => a + e.amt, 0))}</span>
        </div>
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
          {shown.map((v, i) => <SwipeRow key={v.key} kind="expense" id={v.key} back={back}><ExpRow v={v} size={38} last={i === shown.length - 1} onClick={() => openSheet({ name: 'txn', kind: 'expense', id: v.key, back })} /></SwipeRow>)}
          {matches.length === 0 && <div style={{ padding: '18px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>No transactions match.</div>}
          {matches.length > shown.length && <div style={{ padding: '14px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>Showing the latest {shown.length}. Refine your search to see more.</div>}
        </div>
      </div>
    </SheetFrame>
  );
}

/** The + button: add an expense or register income. */
export function AddSheet({ pocket, mode: mode0, date, start }: { pocket?: string; mode?: 'expense' | 'income'; date?: string; start?: ExpenseStart }) {
  const [mode, setMode] = useState<'expense' | 'income'>(mode0 ?? 'expense');
  return (
    <SheetFrame title={mode === 'income' ? 'New income' : 'New expense'}>
      <Segmented items={[['expense', 'Expense'], ['income', 'Income']]} value={mode} onPick={setMode} mt={4} />
      {mode === 'expense' && !start && <SayButton />}
      {mode === 'income' ? <IncomeForm day={date} /> : <ExpenseForm pocket={pocket} day={date} start={start} />}
    </SheetFrame>
  );
}

/* ---------------- Register income: save it, or split some of it into pockets ---------------- */
function IncomeForm({ day }: { day?: string }) {
  const { data: d } = useApp(), desk = useDesk();
  // The income counts on the day picked (today unless changed): its pocket split lands in that week.
  const today = todayISO();
  const [date, setDate] = useState(day ?? today);
  const c = ctxAt(date);
  const accounts = d.accounts.filter(a => a.type !== 'card');
  const [amt, setAmt] = useState('');
  const [a, setA] = useState((accounts.find(x => x.type === 'bank') || accounts[0])?.id ?? '');
  const [note, setNote] = useState('');
  const [incCat, setIncCat] = useState('');
  const [toP, setToP] = useState('0');
  const [mode, setMode] = useState<SplitMode>('month');
  const [dist, setDist] = useState<SplitDist>('budget');
  const [manual, setManual] = useState<Record<string, string>>({});
  const nWeeks = weeksLeft(c), scale = unitsFor(d.settings);
  const X = roundAmt(num(amt));
  const manualNums = Object.fromEntries(d.pockets.map(p => [p.id, roundAmt(num(manual[p.id]))]));
  const A = dist === 'manual' ? Object.values(manualNums).reduce((s, n) => s + n, 0) : Math.min(X, roundAmt(num(toP)));
  const tooMuch = A > X + 0.004;
  const cant = !(X > 0) || !accounts.some(x => x.id === a) || tooMuch;

  const before = monthSummary(d, c);
  const input: ExtraIncome = { amt: X, acct: a, note, toPockets: A, mode, dist, manual: manualNums, cat: incCat };
  const preview = X > 0 && !tooMuch && accounts.some(x => x.id === a) ? { ...d, ...addExtraIncome(d, c, { ...input, id: 'preview' }) } : null;
  const after = preview ? monthSummary(preview, c) : null;
  const parts = A > 0 && !tooMuch ? splitAmong(d, A, dist, manualNums, c) : {};
  const acctName = accounts.find(x => x.id === a)?.name;
  const cover = coverFirst(d, c, X);

  const quick = (v: number) => { setDist(dd => (dd === 'manual' ? 'budget' : dd)); setToP(String(v)); };
  // Pockets in the red that week: the income can refill them first (only that week), in order, until it runs out.
  const reds = d.pockets.map(p => ({ id: p.id, name: p.name, over: overBy(d, c, p.id) })).filter(x => x.over > 0);
  const redFill = (() => { let rest = X; const m: Record<string, number> = {}; for (const r of reds) { const t = Math.min(r.over, rest); if (t > 0) { m[r.id] = t; rest = roundAmt(rest - t); } } return m; })();
  const redTotal = Object.values(redFill).reduce((s, n) => s + n, 0);
  const coveringReds = dist === 'manual' && mode === 'week' && redTotal > 0 && Object.entries(manualNums).every(([k, v]) => Math.abs(v - (redFill[k] || 0)) < 0.005);
  const coverReds = () => { setManual(Object.fromEntries(Object.entries(redFill).map(([k, v]) => [k, String(v)]))); setDist('manual'); setMode('week'); };
  /** Tapping a pocket puts everything going to pockets there (the whole income if nothing was chosen yet). */
  const allTo = (id: string) => { setManual({ [id]: String(A > 0 && !tooMuch ? A : X) }); setDist('manual'); };
  /** What each pocket gets right now (typed, or from By budget / Evenly). */
  const cur: Record<string, number> = dist === 'manual' ? manualNums : parts;
  /** Sliding a pocket switches to Manual, keeping what the other pockets already had. */
  const slide = (id: string, amt: number) => {
    setManual({ ...Object.fromEntries(Object.entries(cur).filter(([, v]) => v > 0).map(([k, v]) => [k, String(v)])), [id]: amt > 0 ? String(amt) : '' });
    setDist('manual');
  };
  const save = () => {
    if (cant) return;
    setData(x => { const id = uid('in'), p = addExtraIncome(x, ctxAt(date), { ...input, id }); return { ...p, ...offerGoal({ ...x, ...p }, id) }; });
    closeSheet();
    const warn = after && after.real > 0.004 ? ` · Your pockets add up to ${fmt(after.real)} more than you have in your accounts` : '';
    flash(`+${fmt(X)} to ${acctName}${A > 0 ? ` · ${fmt(A)} to pockets` : ' · all saved'}${warn}`);
  };
  const chipBtn = (label: string, on: boolean, f: () => void, key?: string) => (
    <button key={key ?? label} onClick={f} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: on ? TEXT : 'var(--color-neutral-100)', color: on ? 'var(--on-text)' : TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>
  );
  const row = (label: string, b: number, x: number | undefined, sign = false) => (
    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, padding: '3px 0' }}>
      <span style={{ color: 'var(--color-neutral-700)' }}>{label}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{fmt(b, sign)} → <b style={{ color: x !== undefined && x !== b ? TEXT : 'var(--color-neutral-600)' }}>{x === undefined ? '—' : fmt(x, sign)}</b></span>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <BigAmount value={amt} onChange={setAmt} mt={12} title="Income" autoFocus={!desk} sub={amt ? undefined : 'Next: name, account and pockets'} />
      <FieldLabel m="14px 4px 6px">Name of the transaction</FieldLabel>
      <input placeholder="e.g. Freelance, gift, refund" aria-label="Name of the transaction" value={note} onChange={e => setNote(e.target.value)} style={textInput} />
      <DateField value={date} onChange={setDate} today={today} />
      <FieldLabel m="14px 4px 6px">Category</FieldLabel>
      <IncomeCategoryPicker value={incCat} onChange={setIncCat} />
      {incCat === 'Salary' && salaryBills(d).length > 0 && <span role="alert" style={{ margin: '8px 4px 0', fontSize: 12, lineHeight: 1.4, color: RED }}>{`Your salary already arrives on its own on day ${salaryBills(d).map(b => b.dueDay).join(' and ')}. Adding it here would count it twice; use this only for money on top of it.`}</span>}
      <FieldLabel>Goes into</FieldLabel>
      <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
        {accounts.map(x => (
          <button key={x.id} onClick={() => setA(x.id)} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${x.id === a ? ink(x.hue) : 'var(--surface)'}`, background: x.id === a ? tint(x.hue) : 'var(--surface)', cursor: 'pointer', textAlign: 'left', color: x.id === a ? ink(x.hue) : TEXT }}>
            <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{x.name}</span>
            <span style={{ fontSize: 12, color: x.id === a ? 'inherit' : 'var(--color-neutral-700)', opacity: x.id === a ? 0.8 : 1, whiteSpace: 'nowrap' }}>{fmtAcct(x)}</span>
          </button>
        ))}
        {accounts.length === 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '6px 0' }}>Add a bank or cash account first, in the Accounts tab.</span>}
      </div>

      <FieldLabel m="16px 4px 6px">How much goes to pockets?</FieldLabel>
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '12px 12px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '10px 14px', opacity: dist === 'manual' ? 0.6 : 1 }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{curSymbol()}</span>
          {dist === 'manual'
            ? <span aria-label="To pockets" style={{ flex: 1, fontSize: 20, fontWeight: 700 }}>{fmt(A).replace(curSymbol(), '')}</span>
            : <MoneyInput value={toP} onChange={setToP} ariaLabel="To pockets" style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 20, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />}
          <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>of {fmt(X)}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {chipBtn('None', dist !== 'manual' && A === 0, () => quick(0))}
          {chipBtn('All', dist !== 'manual' && X > 0 && A === X, () => quick(X))}
          {redTotal > 0 && chipBtn(reds.length === 1 ? `Cover ${reds[0].name} first (${fmt(redTotal)})` : `Cover pockets in the red first (${fmt(redTotal)})`, coveringReds, coverReds, 'reds')}
          {before.real > 0.004 && chipBtn(`Cover the shortfall first (${fmt(Math.min(X, before.real))})`, dist !== 'manual' && X > 0 && A === cover, () => quick(cover), 'cover')}
        </div>
        <span style={{ fontSize: 12, lineHeight: 1.4, color: tooMuch ? RED : 'var(--color-neutral-700)' }}>
          {tooMuch ? `That's more than the ${fmt(X)} you received.` : coveringReds ? (reds.length === 1 ? `${fmt(redTotal)} goes to ${reds[0].name} for this week only, so it's out of the red. The other ${fmt(Math.max(0, X - A))} stays saved.` : `${fmt(redTotal)} refills the pockets in the red for this week only. The other ${fmt(Math.max(0, X - A))} stays saved.`) : `${fmt(Math.max(0, X - A))} stays saved: it adds to this month's income without adding to the plan.`}
          {before.real > 0.004 && !tooMuch ? ` Your pockets already promise ${fmt(before.real)} more than your accounts have; "Cover the shortfall first" saves that much before splitting.` : ''}
        </span>
      </div>

      {(X > 0 || dist === 'manual') && (
        <div style={{ marginTop: 10, background: 'var(--surface)', borderRadius: 24, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Segmented items={[['week', 'This week'], ['month', `Rest of ${monthName(c.month)}`]]} value={mode} onPick={setMode} mt={0} h={36} />
          <span style={{ margin: '0 2px', fontSize: 12, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>
            {mode === 'week' ? (weekdayOf(c.weekEnd) === 6 ? 'All of it goes to this week. On Monday the pockets start over.' : 'All of it goes to this week. On the 1st the pockets start over.') : nWeeks > 1 ? `Shared over the ${nWeeks} weeks left in ${monthName(c.month)} by their days, this one included.` : `This is the last week of ${monthName(c.month)}, so it all goes to this week.`}
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
            {chipBtn('By budget', dist === 'budget', () => setDist('budget'))}
            {chipBtn('Evenly', dist === 'even', () => setDist('even'))}
            {chipBtn('Manual', dist === 'manual', () => { setManual(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, String(v)]))); setDist('manual'); })}
          </div>
          {livePockets(d).length > 0 && <span style={{ margin: '0 2px', fontSize: 12, color: 'var(--color-neutral-700)' }}>Tap a pocket to put it all there, or slide to choose a percent.</span>}
          {livePockets(d).map(p => {
            const ms0 = monthStats(d, p.id, c), part = parts[p.id] ?? 0;
            const perWeek = mode === 'month' ? largestRemainder(part, weekParts(c.month).slice(c.weekNo - 1).map(([x, y]) => daysBetween(x, y) + 1), scale)[0] : part; // the first week's share: weeks share by their days
            const st = allStats(d, c).find(x => x.id === p.id)!;
            return (
              <div key={p.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', padding: '6px 0', borderTop: `1px solid ${LINE}` }}>
                <button onClick={() => allTo(p.id)} aria-label={`Put all in ${p.name}`} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: 0, margin: 0, color: TEXT, font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
                  <PocketDot st={st} size={32} fs={15} bg={tint(p.hue)} color={ink(p.hue)} />
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                    <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Left in the month: ${fmt(ms0.left)} → ${fmt(ms0.left + part)}`}</span>
                    {part > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ok-ink)' }}>{mode === 'month' ? `+${fmt(perWeek)}/week` : `+${fmt(part)} this week`}</span>}
                  </span>
                </button>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, background: tint(p.hue), borderRadius: 14, padding: '8px 10px', width: 116, flex: 'none' }}>
                  <span style={{ fontSize: 15, color: ink(p.hue) }}>{curSymbol()}</span>
                  {dist === 'manual'
                    ? <MoneyInput value={manual[p.id] || ''} onChange={x => setManual(s0 => ({ ...s0, [p.id]: x }))} ariaLabel={`${p.name} share`} style={{ width: '100%', minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: ink(p.hue), padding: 0, outline: 'none', textAlign: 'right' }} />
                    : <span style={{ width: '100%', fontSize: 17, fontWeight: 700, color: ink(p.hue), textAlign: 'right' }}>{fmt(part).replace(curSymbol(), '')}</span>}
                </div>
                <PctSlider amount={cur[p.id] || 0} total={X} max={X - Object.entries(cur).reduce((t, [k, v]) => (k === p.id ? t : t + v), 0)} hue={p.hue} label={`Percent for ${p.name}`} onChange={v => slide(p.id, v)} />
              </div>
            );
          })}
          {d.pockets.length === 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '6px 0' }}>Create pockets in the Budget tab first.</span>}
        </div>
      )}

      <div aria-label="Preview" style={{ marginTop: 10, background: 'var(--surface)', borderRadius: 24, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Before → after</span>
        {row('Month income', before.income, after?.income)}
        {row('Month plan', before.plan, after?.plan)}
        {row(after && after.planGap < 0 || (!after && before.planGap < 0) ? 'Missing this month' : 'Free this month', before.planGap, after?.planGap, true)}
        {row('Missing to cover your pockets', Math.max(0, before.real), after ? Math.max(0, after.real) : undefined)}
        {after && after.real > 0.004 && (
          <div role="alert" style={{ marginTop: 8, background: 'var(--color-accent-100)', borderRadius: 14, padding: '9px 11px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-accent-900)' }}>
            Your pockets add up to <b>{fmt(after.real)}</b> more than you have in your accounts.
          </div>
        )}
      </div>
      <PrimaryBtn onClick={save} disabled={cant} bg="oklch(0.5 0.12 150)" hover="hv-green" haptic>Save income</PrimaryBtn>
    </div>
  );
}

/* ---------------- Add expense ---------------- */
type ExpenseStart = { amt: number; acct?: string; note: string };
function ExpenseForm({ pocket, day, start }: { pocket?: string; day?: string; start?: ExpenseStart }) {
  // On the phone the amount keypad opens first; the rest of the form waits behind it.
  const { data: d, ui } = useApp(), desk = useDesk();
  // The expense counts on the day picked (today unless changed), in the pockets' period for that day.
  const today = todayISO();
  const [date, setDate] = useState(day ?? today);
  const c = ctxAt(date), otherWeek = c.weekStart !== ctxAt(today).weekStart;
  // Paying with a goal's money: it was saved apart, so it doesn't come out of a pocket unless you pick one.
  const first = start || (freeMode(d, ctxAt(today)) !== 'pockets' && !pocket) ? '' : [pocket, ui.lastAdd.pocket].find(id => id && livePockets(d).some(p => p.id === id)) || livePockets(d)[0]?.id || '';
  const [amt, setAmt] = useState(start ? String(start.amt) : '');
  const [p, setP] = useState(first);
  const [a, setA] = useState(start?.acct && d.accounts.some(x => x.id === start.acct) ? start.acct : d.accounts.some(x => x.id === ui.lastAdd.acct) ? ui.lastAdd.acct : d.accounts[0]?.id || '');
  // An account with its own currency: what's typed is in it, unless it came filled in.
  const own = ownCur(d, d.accounts.find(x => x.id === a)), [cur, setCur] = useState<CurrencyCode>(start ? curCode() : own ?? curCode());
  const usd = cur !== curCode(), code = usd ? cur : undefined;
  useEffect(() => { if (code) void refreshUsdRate(false, code); }, [code]);
  const rate = cur === 'USD' && own !== 'USD' ? latestRate(d) : rateOf(d, cur), curs = [...new Set<CurrencyCode>([curCode(), 'USD', ...(own ? [own] : []), cur])];
  const [note, setNote] = useState(start?.note ?? '');
  const [tagSel, setTagSel] = useState<string[]>([]);
  // Every expense needs a category: nothing is picked until you choose one.
  const [[cat, sub], setCatOnly] = useState<[string, string]>(['', '']);
  const setCat = setCatOnly;
  // Split: one purchase shared between categories (each part is saved as its own transaction, linked together).
  // A part comes out of the pocket picked below unless it has its own (`p`, '' = no pocket).
  const [split, setSplit] = useState(false);
  const [parts, setParts] = useState<{ id: string; cat: CatPick; amt: string; p?: string }[]>([]);
  // Autofill: the name fills pocket, category, account and tags from past expenses with that name (lib/autofill.ts).
  const [nameFocus, setNameFocus] = useState(false);
  const [filled, setFilled] = useState<{ key: string; name: string; before: AutoFill } | null>(null);
  const [choice, setChoice] = useState<Learned | null>(null);
  // Tapping an account reads the number typed in its currency. A purchase being split stays as it is, and so does a number
  // already typed when autofill picks the account: 50.000 pesos must not turn into 50.000 dollars on their own.
  const pay = (id: string, auto = false) => {
    const to = ownCur(d, d.accounts.find(x => x.id === id));
    setA(id);
    if (!split && !(auto && amt) && (to || cur === own)) setCur(to ?? curCode());
  };
  const apply = (l: Learned, f: AutoFill) => {
    const now: AutoFill = { p, a, cat, sub, tags: tagSel }, u = usable(d, f, now);
    setFilled(x => ({ key: l.key, name: l.name, before: x?.before ?? now }));
    setP(u.p); pay(u.a, true); setCatOnly([u.cat, u.sub]); setTagSel(u.tags); setChoice(null);
  };
  const undoFill = () => { if (!filled) return; const b = filled.before; setP(b.p); pay(b.a, true); setCatOnly([b.cat, b.sub]); setTagSel(b.tags); setFilled(null); };
  // When you leave the name field: fill on its own if it was always filed the same way, else ask which one.
  const nameDone = (name = note) => {
    if (split) return;
    const m = matchName(d, name);
    if (m.sure) { if (filled?.key !== m.sure.key) apply(m.sure, m.sure.options[0]); }
    else setChoice(m.choices && filled?.key !== m.choices.key ? m.choices : null);
  };
  const known = !split && !amt ? matchName(d, note) : {}, lastAmt = (known.sure ?? known.choices)?.lastAmt;

  const all = allStats(d, c), addS = all.find(x => x.id === p), payA = d.accounts.find(x => x.id === a);
  const v = usd ? roundAmt(num(amt) * rate) : num(amt);
  // Split with people: you paid it all and each one owes you their part (a debt each), or one of them paid (`payer`, their
  // place in the list; -1 = you) and you owe them yours. Only your part is spending.
  const [fsOn, setFsOn] = useState(false);
  const [people, setPeople] = useState<SplitPerson[]>([]);
  const [fsEqual, setFsEqual] = useState(true);
  const [payer, setPayer] = useState(-1);
  // Other amount: your part, once you type it (undefined = it completes the total).
  const [myPart, setMyPart] = useState<string>();
  const sharing = fsOn && !split && people.length > 0;
  const theyPaid = sharing ? people[payer] : undefined;
  // Cashback comes off the price: on every purchase for an "all" card, else only when switched on here.
  const cbPct = cashbackPct(payA), cbAll = !!payA?.cashback?.all;
  const [cbAsk, setCbAsk] = useState(false);
  useEffect(() => setCbAsk(false), [a]);
  const cbOn = !theyPaid && cbPct > 0 && (cbAll || cbAsk);
  const cbOf = (n: number) => (cbOn ? cashbackOn(n, cbPct) : 0);
  const total = roundAmt(v);
  const n = (x?: string) => (x === undefined ? undefined : num(x)), typed: Typed = { me: n(myPart), them: people.map(x => n(x.amt)) };
  const fs = fsEqual ? splitShares(total, people.map(() => 0), true) : otherAmounts(total, typed, payer);
  const setAmount = (who: number, x: string) => {
    const t = typeAmount(total, typed, payer, who, num(x)), str = (y?: number) => (y === undefined ? undefined : String(y));
    setMyPart(str(t.me)); setPeople(people.map((y, k) => ({ ...y, amt: str(t.them[k]) })));
  };
  // It comes off your part, so it can't be more than that.
  const cb = sharing ? Math.max(0, Math.min(cbOf(v), fs.mine)) : cbOf(v);
  const mine = sharing ? fs.mine : v;
  const after = addS ? addS.left - (mine - cb) : 0;
  let preview = 'Enter an amount.', previewColor = 'var(--color-neutral-700)';
  if (!p && theyPaid && v > 0) preview = `Not in any pocket: it won't touch your weekly budgets, but it still counts in ${monthName(c.month)}'s spending.`;
  else if (!p && v > 0) preview = `Not in any pocket: it won't touch your weekly budgets, but it still counts in ${monthName(c.month)}'s spending and comes out of ${payA?.name ?? 'the account'}.`;
  if (addS && v > 0) {
    preview = otherWeek
      ? (after >= 0 ? `${fmt(after)} will be left in ${addS.name} that week.` : `This puts ${addS.name} ${fmt(-after)} over for that week.`)
      : (after >= 0 ? `${fmt(after)} will be left in ${addS.name} this week.` : `This puts ${addS.name} ${fmt(-after)} over for the week.`);
    if (after < 0) previewColor = RED;
  }
  if (!d.accounts.length && !theyPaid) preview = 'Add an account or card first, in the Accounts tab.';
  const partNums = parts.map(x => roundAmt(num(x.amt)));
  const assigned = partNums.reduce((s0, n) => s0 + n, 0), rest = roundAmt(v - assigned);
  const splitOk = split && parts.length >= 2 && parts.every((_, i) => partNums[i] > 0) && Math.abs(rest) < 0.005;
  // Your part can't go below 0, also after cashback (taken on the whole price).
  const shareOk = !sharing || (fs.mine - cb >= (theyPaid ? 0.005 : 0) && fs.mine <= total && fs.owed.every(x => (theyPaid ? x >= 0 : x > 0)));
  // A folder alone isn't a category: with nothing chosen inside it, the expense goes to Uncategorized.
  const halfCat = split ? parts.find(x => x.cat[0] && !x.cat[1])?.cat[0] : cat && !sub ? cat : undefined;
  // The account can't pay it all without the goal money it keeps in boxes.
  const need = !theyPaid && payA && payA.type !== 'card' && !payA.notMine && v > 0 ? roundAmt(v - cb - Math.max(0, payA.bal)) : 0, stops = need > 0 ? goalsUnder(d, a) : [];
  const cant = !(v > 0 && (addS || p === '') && (payA || theyPaid) && (split ? splitOk : true) && shareOk) || stops.length > 0;
  if (v > 0 && split && !splitOk) { preview = Math.abs(rest) >= 0.005 ? (rest > 0 ? `${fmt(rest)} still needs a category.` : `The parts add up to ${fmt(-rest)} more than the total.`) : 'Type an amount for each part.'; previewColor = RED; }
  if (v > 0 && !shareOk) { preview = fs.mine > total ? 'Your part can\'t be more than the total.' : fs.mine < 0 ? `Their parts add up to ${fmt(-fs.mine)} more than the total.` : theyPaid ? (fs.mine > 0 ? 'The parts add up to more than the total.' : 'Type how much you owe.') : 'Type how much each person owes you.'; previewColor = RED; }
  const startSplit = () => {
    setSplit(true);
    setParts([{ id: uid('pt'), cat: cat ? [cat, sub] : ['', ''], amt: v > 0 ? String(roundAmt(v)) : '' }, { id: uid('pt'), cat: ['', ''], amt: '' }]);
  };

  // Your most used tags first, so the usual ones are one tap away.
  const tagsByUse = useMemo(() => { const n = new Map<string, number>(); d.expenses.forEach(e => e.tags.forEach(t => n.set(t, (n.get(t) ?? 0) + 1))); return [...d.tags].sort((x, y) => (n.get(y) ?? 0) - (n.get(x) ?? 0)); }, [d.expenses, d.tags]);

  const save = () => {
    if (cant) return;
    const val = roundAmt(v), ts = Date.now();
    if (split) {
      const group = uid('split'), name = note.trim() || parts.map(x => (x.cat[0] ? catLabel(x.cat) : UNCAT)).join(' + ');
      const rows = parts.map((x, i) => ({ id: uid('e') + i, ts: ts + i, p: x.p ?? p, a, note: name, date: c.today, tags: tagSel, amt: partNums[i] - cbOf(partNums[i]), cat: x.cat[1] ? x.cat[0] : UNCAT, sub: x.cat[1] || '', split: group, ...(cbOf(partNums[i]) > 0 ? { cb: cbOf(partNums[i]) } : {}) }));
      setData(x => ({ expenses: [...rows, ...x.expenses], accounts: chargeAccount(x.accounts, a, rows.reduce((s0, r) => s0 + r.amt, 0)) }));
    } else if (theyPaid) {
      setData(x => addPaidByFriend(x, { id: uid('e'), ts, p, amt: fs.mine, note: note.trim() || cat || UNCAT, date: c.today, tags: tagSel, cat: sub ? cat : UNCAT, sub }, theyPaid, uid('debt')));
    } else if (sharing) {
      const id = uid('e'), name = note.trim() || cat || UNCAT;
      setData(x => addYouPaid(x, { id, ts, p, a, amt: fs.mine - cb, note: name, date: c.today, tags: tagSel, cat: sub ? cat : UNCAT, sub, ...(cb > 0 ? { cb } : {}) }, people, fs.owed));
    } else setData(x => ({
      expenses: [{ id: uid('e'), ts, p, a, amt: val - cb, note: note.trim() || cat || UNCAT, date: c.today, tags: tagSel, cat: sub ? cat : UNCAT, sub, ...(cb > 0 ? { cb } : {}), ...(usd ? { orig: { amt: Math.round(num(amt) * 100) / 100, cur, rate, official: false }, ...(cur === own ? { own: { [a]: num(amt) * (val ? (val - cb) / val : 1) } } : {}) } : {}) }, ...x.expenses],
      accounts: chargeAccount(x.accounts, a, val - cb)
    }));
    if (p && !otherWeek) setUI({ sheet: { name: 'saved', id: p }, lastAdd: { pocket: p, acct: a } });
    else if (p) { setUI({ sheet: null, lastAdd: { pocket: p, acct: a } }); flash(`−${fmt(theyPaid ? fs.mine : val)} saved on ${shortDate(date)}`); }
    else { setUI(u => ({ sheet: null, lastAdd: { ...u.lastAdd, acct: a } })); flash(`−${fmt(theyPaid ? fs.mine : val)} · ${split ? `split in ${parts.length} categories` : cat || UNCAT} · no pocket`); }
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <BigAmount value={amt} onChange={setAmt} mt={10} lead={!start && !amt && <SayButton />} autoFocus={!desk && !start} sub={amt ? undefined : 'Next: category, account and tags'} {...(usd ? { code: cur, symbol: symbolIn(cur), title: cur === 'USD' ? 'Amount in US dollars' : 'Expense' } : { title: 'Expense' })} />
        {curs.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 4px 0' }}>
            <span style={{ flex: 1, fontSize: 12, color: 'var(--color-neutral-700)' }}>{usd && v > 0 ? `≈ ${fmt(v)} · 1 ${cur} = ${fmt(rate)}` : usd ? `1 ${cur} ≈ ${fmt(rate)}` : ''}</span>
            <div role="group" aria-label="Currency of this expense" style={{ display: 'flex', gap: 2, background: 'var(--color-neutral-200)', borderRadius: 999, padding: 3 }}>
              {curs.map(k => (
                <button key={k} onClick={() => { if (k !== cur) { setCur(k); setAmt(''); setSplit(false); } }} aria-pressed={k === cur}
                  style={{ height: 28, padding: '0 12px', borderRadius: 999, border: 0, background: k === cur ? 'var(--surface)' : 'transparent', boxShadow: k === cur ? 'var(--shadow-sm)' : 'none', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{k}</button>
              ))}
            </div>
          </div>
        )}
        <FieldLabel m="14px 4px 6px">Name of the transaction</FieldLabel>
        <input placeholder="e.g. Lunch at Crepes & Waffles" aria-label="Name of the transaction" value={note} onChange={e => { setNote(e.target.value); setChoice(null); }}
          onFocus={() => setNameFocus(true)} onBlur={e => { const el = e.currentTarget; setTimeout(() => { if (document.activeElement !== el) { setNameFocus(false); nameDone(); } }, 250); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} autoComplete="off" style={textInput} />
        {nameFocus && !split && <NameSuggestions d={d} all={all} items={suggest(d, note).filter(l => !(filled?.key === l.key && nameKey(note) === l.key))}
          onPick={l => { setNote(l.name); (document.activeElement as HTMLElement | null)?.blur(); nameDone(l.name); }} />}
        {!nameFocus && lastAmt !== undefined && lastAmt > 0 && <button onClick={() => { setCur(curCode()); setAmt(String(lastAmt)); }} style={{ alignSelf: 'flex-start', margin: '8px 4px 0', padding: 0, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
          {`Last time: ${fmt(lastAmt)} · tap to use it`}
        </button>}
        {filled && !nameFocus && nameKey(note) === filled.key && <FilledPill name={filled.name} onUndo={undoFill} />}
        {choice && !nameFocus && <FillChoices d={d} all={all} l={choice} onPick={o => apply(choice, o)} onSkip={() => setChoice(null)} />}
        <DateField value={date} onChange={setDate} today={today} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 4px 8px', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{split ? 'Categories' : 'Category'} {!split && !cat && <span style={{ fontWeight: 500 }}>· optional</span>}</span>
          {!usd && <button onClick={() => (split ? (setSplit(false), setCat(parts[0]?.cat[0] ? parts[0].cat : [cat, sub])) : startSplit())} style={{ border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{split ? 'Use one category' : 'Split into categories'}</button>}
        </div>
        {!split ? <><CategoryPicker needSub value={[cat, sub]} onChange={setCat} />{halfCat && <span style={{ margin: '6px 4px 0', fontSize: 12.5, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`Choose what it was inside ${tr(halfCat)}, or it goes to Uncategorized.`}</span>}</> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {v > 0 && <div aria-hidden="true" style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', gap: 2, background: 'var(--color-neutral-100)' }}>
              {parts.map((x, i) => partNums[i] > 0 && <span key={x.id} style={{ flex: `0 0 ${Math.min(100, partNums[i] / v * 100)}%`, background: x.cat[0] ? mid(catHue(x.cat[0])) : 'var(--color-neutral-400)', transition: 'flex-basis .2s ease' }} />)}
            </div>}
            {parts.map((x, i) => (
              <div key={x.id} style={{ background: 'var(--color-neutral-100)', borderRadius: 24, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)', padding: '0 4px', whiteSpace: 'nowrap', flex: 'none' }}>Part {i + 1}</span>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 2, background: 'var(--surface)', borderRadius: 14, padding: '8px 12px' }}>
                    <span style={{ fontSize: 15, color: 'var(--color-neutral-600)', fontWeight: 700 }}>{curSymbol()}</span>
                    <MoneyInput value={x.amt} onChange={val => setParts(ps => ps.map(y => (y.id === x.id ? { ...y, amt: val } : y)))} ariaLabel={`Part ${i + 1} amount`} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
                  </div>
                  {rest > 0.004 && <button onClick={() => setParts(ps => ps.map(y => (y.id === x.id ? { ...y, amt: String(roundAmt(num(y.amt) + rest)) } : y)))} style={{ height: 34, padding: '0 10px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>+ rest</button>}
                  {parts.length > 2 && <button onClick={() => setParts(ps => ps.filter(y => y.id !== x.id))} aria-label={`Remove part ${i + 1}`} style={{ width: 32, height: 32, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.X size={14} /></button>}
                </div>
                <CategoryPicker compact needSub value={x.cat} onChange={cv => setParts(ps => ps.map(y => (y.id === x.id ? { ...y, cat: cv } : y)))} />
                {x.cat[0] && !x.cat[1] && <span style={{ margin: '6px 4px 0', fontSize: 12.5, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`Choose what it was inside ${tr(x.cat[0])}, or it goes to Uncategorized.`}</span>}
                {livePockets(d).length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>Comes out of</span>
                  <select value={x.p ?? '='} onChange={ev => { const val = ev.target.value; setParts(ps => ps.map(y => (y.id === x.id ? { ...y, p: val === '=' ? undefined : val } : y))); }} aria-label={`Pocket for part ${i + 1}`}
                    style={{ flex: 1, minWidth: 0, height: 32, borderRadius: 10, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 600, padding: '0 8px' }}>
                    <option value="=">{`Same as the rest${all.find(y => y.id === p) ? ` (${all.find(y => y.id === p)!.name})` : ''}`}</option>
                    {livePockets(d).map(q => <option key={q.id} value={q.id}>{q.name}</option>)}
                    <option value="">No pocket</option>
                  </select>
                </label>}
              </div>
            ))}
            <button onClick={() => setParts(ps => [...ps, { id: uid('pt'), cat: ['', ''], amt: rest > 0 ? String(rest) : '' }])} style={{ height: 44, borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Plus size={15} sw={2.5} />Add another category</button>
            {v > 0 && <button onClick={() => { const each = Math.floor(v / parts.length); setParts(ps => ps.map((y, k) => ({ ...y, amt: String(k === 0 ? roundAmt(v - each * (ps.length - 1)) : each) }))); }} style={{ alignSelf: 'flex-start', height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Equal parts</button>}
            <span style={{ margin: '0 4px', fontSize: 12, fontWeight: 600, color: Math.abs(rest) < 0.005 ? 'var(--money-in)' : RED }}>{Math.abs(rest) < 0.005 ? `✓ All ${fmt(v)} has a category` : rest > 0 ? `${fmt(rest)} left to assign` : `${fmt(-rest)} more than the total`}</span>
          </div>
        )}
        <FieldLabel>Tags <span style={{ fontWeight: 500 }}>· optional</span></FieldLabel>
        <TagWords tags={tagsByUse} value={tagSel} onChange={setTagSel} />
        {livePockets(d).length > 0 && <FieldLabel>{split ? 'Parts come out of' : 'Comes out of'}</FieldLabel>}
        {livePockets(d).length > 0 && <PocketSquares d={d} at={c} value={p} onChange={setP} />}
        {!split && <FriendSplitBox on={fsOn} onToggle={setFsOn} people={people} setPeople={setPeople} equal={fsEqual} setEqual={setFsEqual} payer={payer} setPayer={setPayer} resetMine={() => setMyPart(undefined)} setAmount={setAmount} mine={fs.mine} owed={fs.owed} price={roundAmt(v)} />}
        {!theyPaid && <FieldLabel>Paid with</FieldLabel>}
        {!theyPaid && <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {d.accounts.filter(x => !isInnerBox(d, x) || x.id === a).map(x => (
            <button key={x.id} onClick={() => pay(x.id)} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${x.id === a ? ink(x.hue) : 'var(--surface)'}`, background: x.id === a ? tint(x.hue) : 'var(--surface)', cursor: 'pointer', textAlign: 'left', color: x.id === a ? ink(x.hue) : TEXT }}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{x.name}</span>
              <span style={{ fontSize: 12, color: x.id === a ? 'inherit' : 'var(--color-neutral-700)', opacity: x.id === a ? 0.8 : 1, whiteSpace: 'nowrap' }}>{x.type === 'card' ? `${fmtAcct(x, (x.limit || 0) - x.bal)} available` : fmtAcct(x)}</span>
            </button>
          ))}
        </div>}
        {usd && v > 0 && !theyPaid && <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`${fmtIn(num(amt), cur, true)} ≈ ${fmt(v)}`}</span>}
        {payA && !theyPaid && cbPct > 0 && <CashbackBox card={payA} ask={!cbAll} on={cbOn} onChange={setCbAsk} price={v} cb={cb} />}
        {!theyPaid && d.accounts.find(x => x.id === a)?.notMine && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>This card or account isn't yours: the expense is saved on it, but it isn't counted as your spending or taken from your pockets.</span>}
        <div style={{ margin: '14px 4px 0', fontSize: 13, color: previewColor }}>{preview}</div>
        {payA && stops.length > 0 && <GoalStop acct={payA} need={need} goals={stops} />}
        <PrimaryBtn onClick={save} disabled={cant} fs={17} haptic>Save expense</PrimaryBtn>
      </div>
    </>
  );
}

/* ---------------- Pocket detail ---------------- */
export function PocketSheet({ id, view: v0 }: { id: string; view?: PocketView }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const s = pocketStats(d, id, c);
  const [view, setView] = useState<PocketView>(v0 ?? 'week');
  if (!s) return <SheetFrame title="Pocket"><div style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>This pocket was deleted.</div></SheetFrame>;
  const k = ink(s.hue);
  const ds = dayStats(d, id, c, s), ms = monthStats(d, id, c), ma = monthAhead(d, id, c);
  const pk = d.pockets.find(x => x.id === id), mon = isMonthly(pk), half = isHalf(pk) || mon, until = `Until ${shortDate(s.to)}`;
  // A monthly pocket's period is the month itself, so it has just Today and the month (its period view).
  const vw: PocketView = mon && view === 'month' ? 'week' : view;
  const list = vw === 'day' ? myExpenses(d).filter(e => e.p === id && e.date === c.today) : vw === 'week' ? weekExpenses(d, pocketCtx(pk, c)).filter(e => e.p === id) : monthExpenses(d, c).filter(e => e.p === id);
  const items = [...list].sort(byDateDesc).map(e => expView(d, e, c));
  const cantMove = s.left <= 0.004;
  const big = (label: string, n: number) => <>
    <span style={{ fontSize: 15, fontWeight: 600, color: k }}>{label}</span>
    <span style={{ fontSize: 'min(44px, 12vw)', fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05, color: n < 0 ? RED : k }}><Fit t={fmt(Math.abs(n))} /></span>
  </>;
  const empty = vw === 'day' ? 'Nothing spent here today.' : vw === 'week' ? (mon ? `Nothing spent here in ${monthName(c.month)} yet.` : half ? 'Nothing spent here yet this quincena.' : 'Nothing spent here yet this week.') : `Nothing spent here in ${monthName(c.month)} yet.`;

  return (
    <SheetFrame title={s.name}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <Segmented items={mon ? [['day', 'Today'], ['week', monthName(c.month)]] : [['day', 'Today'], ['week', half ? until : 'This week'], ['month', monthName(c.month)]]} value={vw} onPick={setView} mt={2} />
        <div className="glow" style={{ marginTop: 10, ...lively(s.hue), borderRadius: 24, padding: 22, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {vw === 'day' ? (
            ds.active ? <>
              {big(ds.left < 0 ? 'Over today’s amount by' : 'You can spend today', ds.left)}
              <div style={{ marginTop: 12 }}><Bar pct={pctOf(ds.spentToday, ds.allowance)} track={glassOn(s.hue)} fill={k} /></div>
              <span style={{ marginTop: 8, fontSize: 13, lineHeight: 1.4, color: k }}>
                {fmt(ds.allowance)} for today: {fmt(s.left + ds.spentToday)} {half ? `left until ${shortDate(s.to)}` : 'left this week'} ÷ {ds.week.filter(x => x.active && !x.past).length} {ds.week.filter(x => x.active && !x.past).length === 1 ? 'spending day' : 'spending days'} left (today included).{ds.spentToday > 0 ? ` Spent ${fmt(ds.spentToday)} so far.` : ''}
              </span>
            </> : <>
              <span style={{ fontSize: 15, fontWeight: 600, color: k }}>Today isn’t a spending day</span>
              <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, color: ds.spentToday > 0 ? RED : k }}>{ds.spentToday > 0 ? `Spent ${fmt(ds.spentToday)} today` : 'Better not spend today'}</span>
              <span style={{ marginTop: 8, fontSize: 13, lineHeight: 1.4, color: k }}>
                {ds.next ? `Next spending day: ${dayLabel(ds.next.date, c)}, with ${fmt(ds.next.amount)}.` : (half ? `No more spending days until ${shortDate(s.to)}. It starts over on ${shortDate(addDays(s.to, 1))}.` : 'No more spending days this week. It starts over on Monday.')}
                {ds.spentToday > 0 ? ' What you spend today comes out of the days still to come.' : ''}
              </span>
            </>
          ) : vw === 'week' ? <>
            {big(mon ? (s.left < 0 ? `Over budget in ${monthName(c.month)}` : `Left in ${monthName(c.month)}`) : half ? (s.left < 0 ? `Over budget until ${shortDate(s.to)}` : `Left until ${shortDate(s.to)}`) : s.left < 0 ? 'Over budget this week' : 'Left this week', s.left)}
            <div style={{ marginTop: 12 }}><Bar pct={pctOf(s.spent, s.budget)} track={glassOn(s.hue)} fill={k} /></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <span style={pill(k, s.hue)}>Planned {fmt(s.weekly)}</span>
              <span style={pill(k, s.hue)}>Spent {fmt(s.spent)}</span>
              {s.mIn - s.mOut > 0.004 && <span style={pill(k, s.hue)}>{`From other pockets ${fmt(s.mIn - s.mOut, true)}`}</span>}
              {s.mIn - s.mOut < -0.004 && <span style={pill(k, s.hue)}>{`Given to other pockets ${fmt(s.mIn - s.mOut, true)}`}</span>}
              {s.carry !== 0 && <span style={pill(k, s.hue)}>{`${mon ? 'From last month' : half ? 'From last quincena' : 'From last week'} ${fmt(s.carry, true)}`}</span>}
              <span style={pill(k, s.hue)}>{`Fills up again ${shortDate(addDays(s.to, 1))}`}</span>
            </div>
          </> : <>
            {big(ma.left < 0 ? `Over budget in ${monthName(c.month)}` : `Left in ${monthName(c.month)}`, ma.left)}
            <div style={{ marginTop: 12 }}><Bar pct={pctOf(ma.budget - ma.left, ma.budget)} track={glassOn(s.hue)} fill={k} /></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <span style={pill(k, s.hue)}>Planned {fmt(monthPlanOf(pk, c))}</span>
              <span style={pill(k, s.hue)}>Spent {fmt(ms.spent)}</span>
              {Math.abs(ma.saved) >= 0.5 && <span style={pill(k, s.hue)}>{ma.saved > 0 ? `Left over earlier ${fmt(ma.saved)}` : `Over earlier ${fmt(-ma.saved)}`}</span>}
              {Math.abs(ms.extra) > 0.004 && <span style={pill(k, s.hue)}>{`${ms.extra > 0 ? 'From other pockets' : 'Given to other pockets'} ${fmt(ms.extra, true)}`}</span>}
            </div>
            <span style={{ marginTop: 8, fontSize: 12, color: k }}>{half ? `${fmt(num(pk?.weeklyStr))} every 15 days × 2` : `${fmt(num(pk?.weeklyStr))} a week × ${weeksText(periodsInMonth(pk, c.month))} weeks`}{ms.extra ? `, ${ms.extra > 0 ? 'plus' : 'minus'} ${fmt(Math.abs(ms.extra))} moved this month` : ''}.</span>
          </>}
        </div>

        {vw !== 'day' && <PocketNudge id={id} />}
        {vw === 'day' && <DayPlanner id={id} hue={s.hue} ds={ds} />}
        {vw !== 'day' && <MovesCard id={id} />}

        <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
          {items.map((e, i) => (
            <SwipeRow key={e.key} kind="expense" id={e.key} back={{ name: 'pocket', id, view }}><div onClick={() => openSheet({ name: 'txn', kind: 'expense', id: e.key, back: { name: 'pocket', id, view } })} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: `1px solid ${i === items.length - 1 ? 'transparent' : LINE}`, fontSize: 15, cursor: 'pointer' }}>
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: 600 }}>{e.note}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{e.meta}</span>
                {e.tagLine && <span className="tagline" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent-700)' }}>{e.tagLine}</span>}
              </span>
              <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{e.amtFmt}</span>
            </div></SwipeRow>
          ))}
          {items.length === 0 && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>{empty}</div>}
        </div>
        <button onClick={() => openSheet({ name: 'editPocket', id })} className="hv-n200" style={{ marginTop: 12, height: 44, borderRadius: 999, border: 0, background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Pencil size={15} />Edit pocket
        </button>
        <button onClick={() => { closeSheet(); setUI({ page: `pockets:${id}` }); }} className="hv-n200" style={{ height: 44, borderRadius: 999, border: 0, background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Calendar size={15} />Pocket manager
        </button>
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          {s.left < -0.004 ? <button onClick={() => openSheet({ name: 'refill', id })} className="hv-n200" style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><I.Swap size={17} />Cover it</button>
          : <button onClick={() => openSheet({ name: 'move', id })} disabled={cantMove} className="hv-n200" style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: cantMove ? 0.45 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <I.Swap size={17} />Move leftover
          </button>}
          <button onClick={() => openSheet({ name: 'add', pocket: id })} className="hv-acc600" style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add expense</button>
        </div>
      </div>
    </SheetFrame>
  );
}

/**
 * Plain-words help that shows up only when it applies: "you went over, where do we take it from?" or, on the
 * period's last day, "you have some left, what do we do with it?". Each choice is one tap on the usual moves.
 */
function PocketNudge({ id }: { id: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const s = pocketStats(d, id, c);
  const [hidden, setHidden] = useState(false);
  if (!s || hidden) return null;
  const done = (p: Partial<Data> | null, msg: string) => { if (!p) return; setData(p); flash(msg); };
  const btn = (label: string, onClick: () => void) => (
    <button key={label} onClick={onClick} className="pr97" style={{ textAlign: 'left', minHeight: 44, padding: '10px 14px', borderRadius: 14, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>{label}</button>
  );
  const box = (bg: string, ink0: string, title: string, sub: string, buttons: ReturnType<typeof btn>[]) => (
    <div role="region" aria-label={title} style={{ marginTop: 10, background: bg, borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 17, fontWeight: 700, color: ink0 }}>{title}</span>
      <span style={{ fontSize: 13, color: ink0 }}>{sub}</span>
      {buttons}
      {btn('Leave it as it is', () => setHidden(true))}
    </div>
  );
  const over = overBy(d, c, id);
  if (over > 0) {
    const from = leftovers(d, c).find(x => x.id !== id), name = (pid: string) => d.pockets.find(p => p.id === pid)?.name ?? '';
    const take = from ? Math.min(from.left, over) : 0;
    return box('var(--color-accent-100)', RED, `You went ${fmt(over)} over in ${s.name}`, 'Where do we take it from?', [
      ...(from ? [btn(take < over ? `Take ${fmt(take)} from ${name(from.id)} (all it has left)` : `Take it from ${name(from.id)} (it has ${fmt(from.left)} left)`,
        () => done(refillFrom(d, c, id, { [from.id]: take }), `${fmt(take)} moved from ${name(from.id)} to ${s.name}`))] : []),
      ...(leftovers(d, c).filter(x => x.id !== id).length > 1 ? [btn('Choose from several pockets', () => openSheet({ name: 'refill', id }))] : []),
      // Or from the pocket's own next period ("cover from next week").
      (() => { const pk = d.pockets.find(p => p.id === id), nextName = isMonthly(pk) ? 'next month' : isHalf(pk) ? 'next quincena' : 'next week';
        return btn(isMonthly(pk) ? 'Cover it with next month' : isHalf(pk) ? 'Cover it with the next quincena' : 'Cover it with next week',
          () => done(borrowNext(d, c, id, over), `${s.name} is covered with ${fmt(over)} from its ${nextName}`)); })()
    ]);
  }
  // On the last day of the week (or quincena, or month), offer what to do with what's left.
  const left = whole(s.left);
  if (left > 0 && daysBetween(c.today, s.to) <= 1) {
    const goal = d.goals.find(g => g.saved < g.target) ?? d.goals[0];
    // Only money that's really in your accounts goes to a goal: with a shortfall, the leftover covers it first.
    const gp = goal ? goalParts(d, c, id, goal.id, left) : {}, saved = goal ? gp[goal.id] ?? 0 : 0, covered = gp[COVER] ?? 0;
    return box('oklch(0.95 0.05 150)', 'oklch(0.38 0.1 150)', `You have ${fmt(left)} left in ${s.name}`, 'What do we do with it?', [
      ...(goal && saved > 0 ? [btn(`Save it for ${goal.name}`, () => done(transferLeftover(d, c, id, gp), covered > 0 ? `${fmt(covered)} covers the shortfall and ${fmt(saved)} is saved for ${goal.name}` : `${fmt(left)} saved for ${goal.name}`))] : []),
      ...(goal && !saved && covered > 0 ? [btn('Cover the shortfall', () => done(transferLeftover(d, c, id, gp), `${fmt(covered)} from ${s.name} now covers the shortfall`))] : []),
      btn(isMonthly(d.pockets.find(p => p.id === id)) ? 'Move it to next month' : isHalf(d.pockets.find(p => p.id === id)) ? 'Move it to the next quincena' : 'Move it to next week',
        () => done(transferLeftover(d, c, id, { [NEXT]: left }), `${fmt(left)} goes to ${s.name}'s next period`))
    ]);
  }
  return null;
  function whole(n: number) { return Math.floor(n * moneyScale()) / moneyScale(); }
}

/** Every move in or out of a pocket this month, each one editable or reversible. */
function MovesCard({ id }: { id: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [open, setOpen] = useState<string | null>(null);
  const [amt, setAmt] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const pk = d.pockets.find(x => x.id === id), half = isHalf(pk), mon = isMonthly(pk);
  const prevEnd = addDays(periodAt(pk, c.today)[0], -1), prevC = { ...c, today: prevEnd, weekStart: periodAt(pk, prevEnd)[0] };
  const nextOut = (m: Move) => !!m.next && moveInPeriod(m, pk, c);
  const nextIn = (m: Move) => !!m.next && !nextOut(m);
  const list = d.moves.filter(m => (m.to === id || m.from === id) && (moveMonth(m) === c.month || m.week === c.weekStart || ((m.next || m.borrow) && moveInPeriod(m, pk, prevC))))
    .sort((a, b) => moveTime(b) - moveTime(a) || (b.week > a.week ? 1 : -1));
  if (!list.length) return null;
  const nameOf = (x: string) => (x === COVER ? 'cover the shortfall' : d.pockets.find(p => p.id === x)?.name ?? d.goals.find(g => g.id === x)?.name ?? 'a deleted pocket');
  const incomeOf = (m: Move) => d.incomes.find(t => incomeMoves([m], t).length);
  const label = (m: Move) => m.borrow ? (moveInPeriod(m, pk, c) ? (mon ? 'From next month' : half ? 'From next quincena' : 'From next week') : (mon ? 'Covered last month' : half ? 'Covered last quincena' : 'Covered last week')) : m.next ? (nextOut(m) ? (mon ? 'To next month' : half ? 'To next quincena' : 'To next week') : (mon ? 'From last month' : half ? 'From last quincena' : 'From last week')) : m.to === id
    ? (m.from === '_income' ? `From income${incomeOf(m) ? ` · ${incomeOf(m)!.note}` : ''}` : `From ${nameOf(m.from)}`)
    : `To ${nameOf(m.to)}${d.goals.some(g => g.id === m.to) ? ' (goal)' : ''}`;
  const when = (m: Move) => {
    const t = moveTime(m), w = `week of ${shortDate(m.week)}`;
    return [t ? relDay(isoOf(t), c.today) : '', m.month ? `spread over ${m.spread ?? 1} week${(m.spread ?? 1) > 1 ? 's' : ''}` : w].filter(Boolean).join(' · ');
  };
  const isIn = (m: Move) => m.borrow ? moveInPeriod(m, pk, c) : m.next ? nextIn(m) : m.to === id;
  const net = list.reduce((a, m) => a + (isIn(m) ? m.amt : -m.amt), 0);
  const save = (m: Move) => {
    const v = roundAmt(num(amt)), max = moveMax(d, m, c);
    if (v > max + 0.004) { flash(`The most this can be is ${fmt(max)}`); return; }
    setData(x => editMove(x, m.id, v)); setOpen(null); flash(v > 0 ? `Move changed to ${fmt(v)}` : 'Move undone');
  };
  const undo = (m: Move) => { setData(x => undoMove(x, m.id)); setOpen(null); flash(m.borrow ? `Undone · ${fmt(m.amt)} is back in the next period` : m.next ? `Undone · ${fmt(m.amt)} came back to this pocket` : `Undone · ${fmt(m.amt)} ${m.to === id ? `went back to ${m.from === '_income' ? 'your saved income' : nameOf(m.from)}` : `came back to this pocket`}`); };
  const undoAll = () => {
    if (!confirmAll) { setConfirmAll(true); return; }
    setData(x => list.reduce<Data>((acc, m) => ({ ...acc, ...undoMove(acc, m.id) }), x));
    setConfirmAll(false); flash(`${list.length === 1 ? '1 move' : `${list.length} moves`} undone`);
  };
  return (
    <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '12px 16px 8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>Moves this month</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: net < 0 ? RED : 'oklch(0.45 0.11 150)' }}>{fmt(net, true)}</span>
      </div>
      <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: 'var(--color-neutral-700)' }}>Tap a move to change it or undo it.</span>
      {list.map((m, i) => {
        const inn = isIn(m), isOpen = open === m.id;
        return (
          <div key={m.id} style={{ borderBottom: `1px solid ${i === list.length - 1 ? 'transparent' : LINE}` }}>
            <button onClick={() => { setOpen(isOpen ? null : m.id); setAmt(String(m.amt)); }} aria-expanded={isOpen}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', color: TEXT }}>
              <span style={{ width: 30, height: 30, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: inn ? 'oklch(0.95 0.045 155)' : 'var(--color-accent-100)', color: inn ? 'oklch(0.42 0.09 155)' : 'var(--color-accent-700)', fontSize: 15, fontWeight: 800 }}>{inn ? '↓' : '↑'}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label(m)}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{when(m)}</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: inn ? 'oklch(0.45 0.11 150)' : RED }}>{inn ? '+' : '−'}{fmt(m.amt)}</span>
            </button>
            {isOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 12 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ ...textInput, flex: 1, display: 'flex', alignItems: 'baseline', gap: 4, padding: '11px 14px', background: 'var(--color-neutral-100)' }}>
                    <span style={{ fontWeight: 700, color: 'var(--color-neutral-600)' }}>{curSymbol()}</span>
                    <MoneyInput value={amt} onChange={setAmt} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
                  </div>
                  <button onClick={() => save(m)} style={{ height: 46, padding: '0 16px', borderRadius: 14, border: 0, background: TEXT, color: 'var(--on-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Save</button>
                </div>
                <button onClick={() => undo(m)} style={{ height: 42, borderRadius: 999, border: 0, background: 'var(--color-accent-100)', color: 'var(--color-accent-800)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Undo this move</button>
                <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>
                  {m.from === '_income' ? 'Undoing it takes the money out of this pocket; the income stays in your account, just not assigned to a pocket.'
                    : m.borrow ? (inn ? 'Undoing it takes the money back out of this pocket and gives it back to the next period.' : 'Undoing it gives this money back to this period.') : m.next ? (inn ? 'Undoing it takes the money back out of this pocket and returns it to the period it left.' : 'Undoing it brings the money back to this pocket.') : inn ? `Undoing it gives the money back to ${nameOf(m.from)}.` : `Undoing it brings the money back to this pocket${d.goals.some(g => g.id === m.to) ? ' and takes it off the goal' : ''}.`} Moves never change your account balances.
                </span>
              </div>
            )}
          </div>
        );
      })}
      <button onClick={undoAll} style={{ width: '100%', marginTop: 4, height: 40, border: 0, borderRadius: 999, background: confirmAll ? 'var(--color-accent-100)' : 'transparent', color: 'var(--color-accent-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
        {confirmAll ? `Tap again to undo all ${list.length} and reset this pocket to its plan` : 'Undo all moves (reset pocket)'}
      </button>
    </div>
  );
}
const isoOf = (t: number) => { const x = new Date(t); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/** Saves a pocket's spending days; every day = no restriction. Keeps at least one day. */
export const setPocketDays = (id: string, days: number[]) => setData(x => ({ pockets: x.pockets.map(p => (p.id === id ? { ...p, days: days.length === 7 ? undefined : [...days].sort() } : p)) }));

/** Tap the days this pocket is used on; each day shows what it gets this week. */
function DayPlanner({ id, hue, ds }: { id: string; hue: number; ds: DayStats }) {
  const on = ds.week.filter(x => x.active).map(x => x.wd);
  const toggle = (wd: number) => {
    const next = on.includes(wd) ? on.filter(x => x !== wd) : [...on, wd];
    if (!next.length) { flash('Keep at least one spending day'); return; }
    setPocketDays(id, next);
  };
  const k = ink(hue);
  return (
    <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '14px 12px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, padding: '0 4px' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>Spending days</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Tap a day to turn it on or off</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${ds.week.length > 7 ? 8 : 7},minmax(0,1fr))`, gap: 4 }}>
        {ds.week.map(x => (
          <button key={x.date} onClick={() => toggle(x.wd)} aria-pressed={x.active} aria-label={`${DAY_NAMES[x.wd]}: ${x.active ? 'spending day' : 'no spending'}`}
            style={{ border: 0, borderRadius: 14, padding: '8px 0 7px', cursor: 'pointer', background: x.active ? tint(hue) : 'var(--color-neutral-100)', boxShadow: x.today ? `inset 0 0 0 2px ${k}` : 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: x.active ? k : 'var(--color-neutral-600)', opacity: x.past ? 0.6 : 1, minWidth: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>{DAY_LETTERS[x.wd]}</span>
            {ds.week.length > 7 && <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.75 }}>{Number(x.date.slice(8))}</span>}
            <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{x.past ? (x.spent ? compactAmt(x.spent) : '–') : x.active ? compactAmt(x.amount) : '0'}</span>
          </button>
        ))}
      </div>
      <span style={{ padding: '0 4px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>
        {ds.week.length > 7 ? "The quincena's money is shared only by the days you turn on, and days that are off get nothing. Past days show what you spent; today and the days ahead show what each one gets. Whatever you don't spend today moves on to the next spending day." : "The week's money is shared only by the days you turn on, and days that are off get nothing. Past days show what you spent; today and the days ahead show what each one gets. Whatever you don't spend today moves on to the next spending day."}
      </span>
    </div>
  );
}
const startChip = (on: boolean, hue: number): CSSProperties => ({ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: on ? tint(hue) : 'var(--color-neutral-100)', color: on ? ink(hue) : TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer' });
/** 18.000 → 18k, 1.250.000 → 1,3M, for the small day tiles. */
const compactAmt = (n: number) => {
  const a = Math.abs(n), i = curInfo();
  if (moneyHidden() && n) return '***';
  // Currencies without cents round; the others keep cents on small amounts (0.60, 12.5).
  const num1 = (v: number) => formatNumber(v, i, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);
  return a >= 1e6 ? `${n < 0 ? '-' : ''}${num1(a / 1e6)}M` : a >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n < 0 ? '-' : ''}${formatNumber(a, i, i.decimals && !Number.isInteger(a) ? 2 : 0)}`;
};

/* ---------------- Saved confirmation ---------------- */
export function SavedSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const s = pocketStats(d, id);
  if (!s) return null;
  const k = ink(s.hue), cantMove = s.left <= 0.004;
  return (
    <SheetFrame title="Expense saved">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="glow" style={{ marginTop: 10, ...lively(s.hue), borderRadius: 24, padding: 22, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: k }}>{s.name} · {s.left < 0 ? 'Over budget this week' : 'Left this week'}</span>
          <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05, color: s.left < 0 ? RED : k }}><Fit t={fmt(Math.abs(s.left))} /></span>
          <div style={{ marginTop: 12 }}><Bar pct={pctOf(s.spent, s.budget)} track={glassOn(s.hue)} fill={k} /></div>
          <span style={{ marginTop: 8, fontSize: 13, color: k }}>{fmt(s.spent)} spent of {fmt(s.budget)}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          {s.left < -0.004 ? <button onClick={() => openSheet({ name: 'refill', id })} className="hv-n200" style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cover it</button>
          : <button onClick={() => openSheet({ name: 'move', id })} disabled={cantMove} className="hv-n200" style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: cantMove ? 0.45 : 1 }}>Move leftover</button>}
          <button onClick={closeSheet} style={{ flex: 1, height: 54, borderRadius: 999, border: 0, background: TEXT, color: 'var(--on-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Done</button>
        </div>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Move leftover ---------------- */
/** Split what's left in a pocket this week among other pockets and goals. Only a transfer: no new money. */
export function MoveSheet({ id, to, amt }: { id: string; to?: string; amt?: number }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const all = allStats(d, c), s = all.find(x => x.id === id);
  const others = all.filter(x => x.id !== id);
  const leftover = s ? Math.max(0, roundAmt(s.left)) : 0;
  const half = isHalf(d.pockets.find(p => p.id === id)), mon = isMonthly(d.pockets.find(p => p.id === id));
  const shortfall = Math.max(0, roundAmt(monthSummary(d, c).real));
  /** Everything to one place (for the shortfall, only as much as it needs). */
  const isGoal = (key: string) => d.goals.some(g => g.id === key);
  const allTo = (key: string): Record<string, string> => {
    // All to a goal: the part the shortfall needs covers it first, the rest is saved.
    if (isGoal(key)) return Object.fromEntries(Object.entries(goalParts(d, c, id, key, Math.floor(leftover * moneyScale()) / moneyScale())).map(([k2, v]) => [k2, String(v)]));
    const v = key === COVER ? Math.min(leftover, shortfall) : leftover;
    return v > 0 ? { [key]: String(Math.floor(v * moneyScale()) / moneyScale()) } : {};
  };
  const [parts, setParts] = useState<Record<string, string>>(() => (to && amt && isGoal(to) ? Object.fromEntries(Object.entries(goalParts(d, c, id, to, Math.min(amt, leftover))).map(([k2, v]) => [k2, String(v)])) : to ? allTo(to) : {}));
  if (!s) return null;
  const nums = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, roundAmt(num(v))]));
  const total = Object.values(nums).reduce((a, n) => a + n, 0);
  const remaining = roundAmt(leftover - total), tooMuch = remaining < -0.004;
  const toGoals = Object.entries(nums).filter(([k2]) => isGoal(k2)).reduce((a, [, v]) => a + v, 0);
  const room = s ? goalRoom(d, c, id, nums) : 0, goalTooMuch = !tooMuch && toGoals > room + 0.004;
  const patch = !tooMuch && !goalTooMuch && total > 0 ? transferLeftover(d, c, id, nums) : null;
  const after = patch ? { ...d, ...patch } : d;
  const sumB = monthSummary(d, c), sumA = monthSummary(after, c);
  const weekLeftAfter = (pid: string) => pocketStats(after, pid, c)?.left ?? 0;
  const onlyNext = nums[NEXT] > 0 && Object.entries(nums).every(([k2, v]) => k2 === NEXT || !(v > 0));
  const k = ink(s.hue);
  const fill = (how: 'even' | 'budget' | 'clear') => {
    if (how === 'clear' || !others.length) return setParts({});
    const shares = largestRemainder(leftover, others.map(o => (how === 'budget' ? o.weekly : 1)), unitsFor(d.settings));
    setParts(Object.fromEntries(others.map((o, i) => [o.id, shares[i] ? String(shares[i]) : ''])));
  };
  const confirm = () => {
    if (!patch) return;
    setData(x => transferLeftover(x, ctxOf(x), id, nums) ?? {});
    const n = Object.values(nums).filter(v => v > 0).length;
    closeSheet(); flash(n === 1 && nums[NEXT] > 0 ? (mon ? `${fmt(total)} moves to ${s.name}'s next month` : half ? `${fmt(total)} moves to ${s.name}'s next quincena` : `${fmt(total)} moves to ${s.name}'s next week`) : n === 1 && nums[COVER] > 0 ? `${fmt(total)} from ${s.name} now covers the shortfall` : `Moved ${fmt(total)} from ${s.name} to ${n === 1 ? (d.pockets.find(p => nums[p.id] > 0)?.name ?? d.goals.find(g => nums[g.id] > 0)?.name) : `${n} places`} · just for this week`);
  };
  const destRow = (key: string, name: string, hue: number, sub: string, st?: { initial: string; photoBg: string }) => (
    <div key={key} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', padding: '8px 0', borderTop: `1px solid ${LINE}` }}>
      <button onClick={() => setParts(allTo(key))} disabled={!leftover} aria-label={`Move all to ${name}`} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: 0, margin: 0, color: TEXT, font: 'inherit', textAlign: 'left', cursor: leftover ? 'pointer' : 'default' }}>
        {st ? <PocketDot st={st} size={32} fs={15} bg={tint(hue)} color={ink(hue)} /> : <span style={{ width: 32, height: 32, borderRadius: 999, background: tint(hue), color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Target size={15} /></span>}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.25, overflowWrap: 'break-word' }}>{name}</span>
          <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{sub}</span>
        </span>
      </button>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, background: tint(hue), borderRadius: 14, padding: '8px 10px', width: 116, flex: 'none' }}>
        <span style={{ fontSize: 15, color: ink(hue) }}>{curSymbol()}</span>
        <MoneyInput value={parts[key] || ''} onChange={x => setParts(p0 => ({ ...p0, [key]: x }))} ariaLabel={`To ${name}`} style={{ width: '100%', minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: ink(hue), padding: 0, outline: 'none', textAlign: 'right' }} />
      </div>
      <PctSlider amount={nums[key] || 0} total={leftover} max={Math.min(key === COVER ? shortfall : isGoal(key) ? goalRoom(d, c, id, { ...nums, [key]: 0 }) - (toGoals - (nums[key] || 0)) : leftover, leftover - (total - (nums[key] || 0)))} hue={hue} label={`Percent for ${name}`} onChange={v => setParts(p0 => ({ ...p0, [key]: v > 0 ? String(v) : '' }))} />
    </div>
  );

  return (
    <SheetFrame title="Move leftover">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="glow" style={{ ...lively(s.hue), borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: k }}>Left in {s.name} this week</span>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: k }}><Fit t={fmt(leftover)} /></span>
          <span style={{ fontSize: 13, color: tooMuch || goalTooMuch ? RED : k }}>{tooMuch ? `That's ${fmt(-remaining)} more than ${s.name} has left.` : goalTooMuch ? (room > 0 ? `Only ${fmt(room)} can go to goals: you're ${fmt(shortfall)} short, and leftovers cover that first.` : `You're ${fmt(shortfall)} short this month: cover that first, then save what's left.`) : total > 0 ? `${fmt(total)} moves · ${fmt(remaining)} stays in ${s.name}` : 'Tap a pocket to move it all, or slide to choose a percent.'}</span>
        </div>

        <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '10px 12px 4px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingBottom: 8 }}>
            {[['Evenly', () => fill('even')], ['By budget', () => fill('budget')], ['Clear', () => fill('clear')]].map(([l, f]) => (
              <button key={l as string} onClick={f as () => void} disabled={!leftover || !others.length} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{l as string}</button>
            ))}
          </div>
          {destRow(NEXT, mon ? 'Next month' : half ? 'Next quincena' : 'Next week', s.hue, mon ? `${s.name} next month · only this once` : half ? `${s.name} next quincena · only this once` : `${s.name} next week · only this once`, s)}
          {(sumB.real > 0.004 || nums[COVER] > 0) && destRow(COVER, 'Cover the shortfall', 25, `Shortfall: ${fmt(Math.max(0, sumB.real))} → ${fmt(Math.max(0, sumA.real))}`)}
          {others.map(o => destRow(o.id, o.name, o.hue, `This week: ${fmt(o.left)} → ${fmt(nums[o.id] ? weekLeftAfter(o.id) : o.left)}`, o))}
          {d.goals.map(g => destRow(g.id, g.name, g.hue, `Goal: ${fmt(g.saved)} → ${fmt(g.saved + (nums[g.id] || 0))} of ${fmt(g.target)}`))}
          {others.length === 0 && d.goals.length === 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '8px 0' }}>Create another pocket or a savings goal first.</span>}
        </div>

        <div aria-label="Move check" style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
          <span style={{ fontWeight: 700 }}>{onlyNext ? 'Only moved in time' : nums[COVER] > 0 ? 'Only for this week' : 'Only a transfer for this week'}</span>
          <span style={{ lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{onlyNext ? `Nothing is created or lost: this money leaves ${s.name} now and is added to it when the next ${mon ? 'month' : half ? 'quincena' : 'week'} starts. Your month income and plan stay the same.` : nums[COVER] > 0 ? <>Money given up to the shortfall leaves {s.name} for this week and stays in your account. Your month income and plan stay the same, and next Monday every pocket starts again from its own budget.</> : <>No new money is created: what {s.name} gives, the others get. Your month income and plan stay the same, and next Monday every pocket starts again from its own budget.</>}</span>
          {sumB.real > 0.004 && <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: 'var(--color-neutral-700)' }}>Missing to cover your pockets</span><span style={{ whiteSpace: 'nowrap' }}>{fmt(Math.max(0, sumB.real))} → <b style={{ color: sumA.real > 0.004 ? RED : 'var(--money-in)' }}>{fmt(Math.max(0, sumA.real))}</b></span></div>}
          {[['Month income', sumB.income, sumA.income], ['Month plan', sumB.plan, sumA.plan], ['All pockets this week', all.reduce((a, x) => a + x.budget, 0), allStats(after, c).reduce((a, x) => a + x.budget, 0)]].map(([l, b, a]) => (
            <div key={l as string} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ color: 'var(--color-neutral-700)' }}>{l as string}</span>
              <span style={{ textAlign: 'right' }}>{fmt(b as number)} → <b>{fmt(a as number)}</b>{a === b ? ' ✓' : ''}</span>
            </div>
          ))}
          {d.goals.some(g => (nums[g.id] || 0) > 0) && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Money sent to a goal leaves the pockets and is saved there.</span>}
          {d.goals.length > 0 && shortfall > 0.004 && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`A goal only gets money that's really in your accounts. Your pockets promise ${fmt(shortfall)} more than you have, so leftovers cover that before anything is saved.`}</span>}
        </div>
        <PrimaryBtn haptic onClick={confirm} disabled={!patch}>{total > 0 && !tooMuch ? `Move ${fmt(total)}` : 'Move'}</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Cover the shortfall with this week's leftovers ---------------- */
export function CoverSheet() {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const all = allStats(d, c), left = leftovers(d, c);
  const [parts, setParts] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(suggestCover(d, c)).map(([k, v]) => [k, String(v)])));
  const nums = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, roundAmt(num(v))]));
  const total = Object.values(nums).reduce((a, n) => a + n, 0);
  const patch = total > 0 ? coverWith(d, c, nums) : null;
  const before = monthSummary(d, c), after = patch ? monthSummary({ ...d, ...patch }, c) : before;
  const over = left.find(x => (nums[x.id] || 0) > x.left + 0.004);
  const confirm = () => {
    if (!patch) return;
    setData(x => coverWith(x, ctxOf(x), nums) ?? {});
    closeSheet(); flash(after.real > 0.004 ? `${fmt(total)} covered · ${fmt(after.real)} still short` : `Shortfall covered with ${fmt(total)} of leftovers`);
  };
  return (
    <SheetFrame title="Cover the shortfall">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: before.real > 0.004 ? 'var(--color-accent-100)' : 'oklch(0.95 0.045 155)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: before.real > 0.004 ? 'var(--color-accent-800)' : 'oklch(0.42 0.09 155)' }}>Your pockets promise more than you have</span>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: before.real > 0.004 ? 'var(--color-accent-900)' : 'oklch(0.3 0.07 155)' }}><Fit t={fmt(Math.max(0, before.real))} /></span>
          <span style={{ fontSize: 13, color: before.real > 0.004 ? 'var(--color-accent-800)' : 'oklch(0.42 0.09 155)' }}>{total > 0 ? <>After this: <b>{after.real > 0.004 ? `${fmt(after.real)} short` : 'covered ✓'}</b></> : 'Give up some of this week\'s leftovers to close it.'}</span>
        </div>
        <span style={{ margin: '12px 6px 0', fontSize: 12, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Money you didn't spend this week stays in your account instead of being promised to the pocket. Only this week changes: next Monday every pocket starts again from its own budget.</span>
        <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '10px 12px 4px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', gap: 6, paddingBottom: 8 }}>
            <button onClick={() => setParts(Object.fromEntries(Object.entries(suggestCover(d, c)).map(([k, v]) => [k, String(v)])))} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Just enough</button>
            <button onClick={() => setParts(Object.fromEntries(left.map(x => [x.id, String(x.left)])))} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>All leftovers</button>
            <button onClick={() => setParts({})} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Clear</button>
          </div>
          {left.map(x => {
            const st = all.find(a => a.id === x.id)!;
            return (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: `1px solid ${LINE}` }}>
                <PocketDot st={st} size={32} fs={15} bg={tint(st.hue)} color={ink(st.hue)} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{st.name}</span>
                  <span style={{ fontSize: 12, color: (nums[x.id] || 0) > x.left + 0.004 ? RED : 'var(--color-neutral-700)' }}>{fmt(x.left)} left this week{nums[x.id] ? ` → ${fmt(Math.max(0, x.left - nums[x.id]))}` : ''}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, background: tint(st.hue), borderRadius: 14, padding: '8px 10px', width: 116, flex: 'none' }}>
                  <span style={{ fontSize: 15, color: ink(st.hue) }}>{curSymbol()}</span>
                  <MoneyInput value={parts[x.id] || ''} onChange={v => setParts(p0 => ({ ...p0, [x.id]: v }))} ariaLabel={`From ${st.name}`} style={{ width: '100%', minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: ink(st.hue), outline: 'none', padding: 0 }} />
                </div>
              </div>
            );
          })}
          {!left.length && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '8px 0 10px' }}>No pocket has money left this week.</span>}
        </div>
        {over && <span style={{ margin: '8px 6px 0', fontSize: 12, color: RED }}>That's more than {all.find(a => a.id === over.id)?.name} has left this week.</span>}
        <PrimaryBtn haptic onClick={confirm} disabled={!patch}>{total > 0 && patch ? `Use ${fmt(total)} of leftovers` : 'Choose how much to use'}</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Refill an over-budget pocket from the others ---------------- */
export function RefillSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const all = allStats(d, c), me = all.find(x => x.id === id);
  const left = leftovers(d, c).filter(x => x.id !== id);
  const [parts, setParts] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(suggestRefill(d, c, id)).map(([k, v]) => [k, String(v)])));
  if (!me) return <SheetFrame title="Cover it"><span style={{ fontSize: 15 }}>This pocket was deleted.</span></SheetFrame>;
  const nums = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, roundAmt(num(v))]));
  const total = roundAmt(Object.values(nums).reduce((a, n) => a + n, 0));
  const over = overBy(d, c, id), after = roundAmt(over - total);
  const tooMuch = left.find(x => (nums[x.id] || 0) > x.left + 0.004);
  const patch = total > 0 && !tooMuch ? refillFrom(d, c, id, nums) : null;
  const fill = (m: Record<string, number>) => setParts(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, String(v)])));
  const confirm = () => {
    if (!patch) return;
    setData(x => refillFrom(x, ctxOf(x), id, nums) ?? {});
    openSheet({ name: 'pocket', id });
    flash(after > 0.004 ? `${fmt(total)} moved · ${me.name} is still ${fmt(after)} over` : `${me.name} is covered with ${fmt(total)} from other pockets`);
  };
  const ok = over <= 0.004 || after <= 0.004;
  // Or cover it with this pocket's own next period: it starts with that much less.
  const pk = d.pockets.find(p => p.id === id);
  const nextBudget = pocketStats(d, id, ctxAt(addDays(me.to, 1)))?.budget ?? 0;
  const nextName = isMonthly(pk) ? 'next month' : isHalf(pk) ? 'next quincena' : 'next week';
  const borrow = () => {
    setData(x => borrowNext(x, ctxOf(x), id, over) ?? {});
    openSheet({ name: 'pocket', id });
    flash(`${me.name} is covered with ${fmt(over)} from its ${nextName}`);
  };
  return (
    <SheetFrame title="Cover it">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: ok ? 'var(--ok-bg)' : 'var(--color-accent-100)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: ok ? 'var(--ok-ink)' : 'var(--color-accent-800)' }}>{over > 0.004 ? `${me.name} is over budget by` : `${me.name} isn't over budget`}</span>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: ok ? 'var(--ok-ink)' : 'var(--color-accent-900)' }}><Fit t={fmt(over)} /></span>
          <span style={{ fontSize: 13, color: ok ? 'var(--ok-ink)' : 'var(--color-accent-800)' }}>{total > 0 ? (after > 0.004 ? `After this: still ${fmt(after)} over` : after < -0.004 ? `After this: covered, with ${fmt(-after)} to spare` : 'After this: covered ✓') : 'Take money from pockets that still have some left.'}</span>
        </div>
        {over > 0.004 && (
          <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{isMonthly(pk) ? `From ${me.name}'s next month` : isHalf(pk) ? `From ${me.name}'s next quincena` : `From ${me.name}'s next week`}</span>
            <span style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{`${me.name} will start ${shortDate(addDays(me.to, 1))} with ${fmt(nextBudget - over)} instead of ${fmt(nextBudget)}. Nothing else changes.`}</span>
            <PrimaryBtn haptic onClick={borrow} mt={2} h={48} fs={15}>{`Cover ${fmt(over)} with the ${nextName}`}</PrimaryBtn>
          </div>
        )}
        <span style={{ margin: '14px 6px 0', fontSize: 15, fontWeight: 700 }}>Or from other pockets</span>
        <span style={{ margin: '4px 6px 0', fontSize: 12, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Only a transfer between pockets for this period: your accounts and your month total don't change, and next period every pocket starts again from its own budget.</span>
        <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '10px 12px 4px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', gap: 6, paddingBottom: 8 }}>
            <button onClick={() => fill(suggestRefill(d, c, id))} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Suggested</button>
            <button onClick={() => setParts({})} className="hv-n200" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Clear</button>
          </div>
          {left.map(x => {
            const st = all.find(a => a.id === x.id)!;
            return (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: `1px solid ${LINE}` }}>
                <PocketDot st={st} size={32} fs={15} bg={tint(st.hue)} color={ink(st.hue)} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{st.name}</span>
                  <span style={{ fontSize: 12, color: (nums[x.id] || 0) > x.left + 0.004 ? RED : 'var(--color-neutral-700)' }}>{nums[x.id] ? `${fmt(x.left)} left → ${fmt(Math.max(0, x.left - nums[x.id]))}` : `${fmt(x.left)} left`}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, background: tint(st.hue), borderRadius: 14, padding: '8px 10px', width: 116, flex: 'none' }}>
                  <span style={{ fontSize: 15, color: ink(st.hue) }}>{curSymbol()}</span>
                  <MoneyInput value={parts[x.id] || ''} onChange={v => setParts(p0 => ({ ...p0, [x.id]: v }))} ariaLabel={`From ${st.name}`} style={{ width: '100%', minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: ink(st.hue), padding: 0, outline: 'none' }} />
                </div>
              </div>
            );
          })}
          {!left.length && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '8px 0 10px' }}>No other pocket has money left right now.</span>}
        </div>
        {tooMuch && <span style={{ margin: '8px 6px 0', fontSize: 12, color: RED }}>{`That's more than ${all.find(a => a.id === tooMuch.id)?.name} has left.`}</span>}
        <PrimaryBtn haptic onClick={confirm} disabled={!patch}>{patch ? `Move ${fmt(total)} into ${me.name}` : 'Choose how much to move'}</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}

/* ---------------- Edit / new pocket ---------------- */
/**
 * New pocket: four short steps (name and icon → how often it fills up → how much → a preview that asks "Change anything?",
 * with Back on every step). Editing one: the same parts on one screen under a live preview.
 * The amount can be typed per day (× the days it's for), per period (week or quincena) or per month; whatever the way,
 * the pocket stores its amount per period (`weeklyStr`), and `perMonth` / `perDay` only say how the form reopens.
 */
export function EditPocketSheet({ id, seed }: { id: string | null; /** A new pocket started from a suggestion (setup): its name, icon and monthly amount. */ seed?: { name: string; emoji: string; monthly?: number } }) {
  const monthNow = ctxOf().month;
  const { data: d } = useApp();
  const close = closeSheet, hosted = !!getState().ui.setup;
  const base = id ? d.pockets.find(p => p.id === id) : undefined;
  const isNew = !base;
  const [step, setStep] = useState(isNew ? 1 : 0);
  const [name, setName] = useState(base?.name ?? seed?.name ?? '');
  const [weekly, setWeekly] = useState(base?.weeklyStr ?? (seed?.monthly ? String(salaryBills(d).length > 1 ? roundAmt(seed.monthly / 2) : seed.monthly) : ''));
  const [emoji, setEmoji] = useState(base ? base.emoji || '' : seed?.emoji ?? 'pk:gym');
  const emojiIn = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(base?.photo ?? null);
  const [allIcons, setAllIcons] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  // A new pocket starts with no spending day marked: you tap the ones you use it on. Until then the sums count every day.
  const [pickDays, setDays] = useState<number[]>(base?.days?.length ? base.days : isNew ? [] : [0, 1, 2, 3, 4, 5, 6]);
  const days = pickDays.length ? pickDays : [0, 1, 2, 3, 4, 5, 6];
  // A new pocket's first colour skips green (150): green is what's left to save in the income bar.
  const [hue, setHue] = useState(() => { const hs = HUES.filter(h => h !== 150); return base ? base.hue : hs[d.pockets.length % hs.length]; });
  // A new pocket fills up the way you get paid: every quincena when the salary comes twice a month, otherwise monthly.
  const [period, setPeriod] = useState<'week' | 'half' | 'month'>(base ? base.period ?? 'week' : salaryBills(d).length > 1 ? 'half' : 'month');
  // Editing a pocket that was created partway through this period: its starting amount can be changed.
  const [startStr, setStartStr] = useState<string | null>(base?.start && !base.start.until ? String(base.start.amt) : null);
  const [resetCarry, setResetCarry] = useState(false);
  // Carrying over is one switch for every pocket (settings.carryAll). Until it's been used, it starts the way this pocket
  // is (a new one: on when every pocket carries), so saving an edit never drops a pocket's own carry over.
  const carryAll = d.settings.carryAll ?? (base ? !!base.carry : livePockets(d).length > 0 && livePockets(d).every(p => !!p.carry));
  const [carry, setCarry] = useState(carryAll);
  // A quincena pocket fills up on your two paydays: the salary's days when it comes twice a month, else the 1st and the 16th.
  const sal = salaryBills(d);
  const [payStr, setPayStr] = useState<string[]>(() => (base?.payDays ?? (sal.length === 2 ? sal.map(b => b.dueDay) : DEFAULT_PAYDAYS)).map(String));
  const payNums = payStr.map(x => Math.round(num(x))).filter(x => x >= 1 && x <= 31);
  const payDays = payNums.length === 2 && new Set(payNums.map(x => (x >= 28 ? 1 : x))).size === 2 ? [...payNums].sort((a, b) => a - b) : DEFAULT_PAYDAYS;
  const half = period === 'half', mon = period === 'month';
  const c = ctxOf(d), [ps, pe] = periodAt({ period, payDays }, c.today);
  const spendDays = (a: string, b: string, ds = days) => { let n = 0; for (let x = a; x <= b; x = addDays(x, 1)) if (ds.includes(weekdayOf(x))) n++; return n; };
  const monthEnd = `${c.month}-${String(daysInMonth(c.month)).padStart(2, '0')}`, lastWeek = weekPart(monthEnd)[0];
  // How many spending days a "per day" amount is multiplied by: the week's days, this quincena's, or this month's.
  const perDays = (p: 'week' | 'half' | 'month', ds: number[]) => (p === 'week' ? ds.length : p === 'month' ? spendDays(`${c.month}-01`, monthEnd, ds) : spendDays(...periodAt({ period: 'half', payDays }, c.today), ds));
  const periods = periodsInMonth({ period, days }, monthNow);
  type Unit = 'day' | 'week' | 'period' | 'month';
  // Weeks in one period (a quincena or a month; 1 for a weekly pocket), counted like the app counts a month's weeks.
  const weeksPer = (p: 'week' | 'half' | 'month' | undefined, ds: number[] | undefined) => periodsInMonth({ period: 'week', days: ds }, monthNow) / periodsInMonth({ period: p, days: ds }, monthNow);
  // Three ways to type it: a day, a week, and the pocket's own period (a quincena pocket has no "per month"; a weekly one does).
  const [unit, setUnitState] = useState<Unit>(base ? (base.perDay ? 'day' : base.perWeek && (base.period ?? 'week') !== 'week' ? 'week' : base.perMonth && !isMonthly(base) && base.period !== 'half' ? 'month' : 'period') : period === 'half' ? 'period' : 'month');
  const [monthStr, setMonthStr] = useState(base?.weeklyStr ? String(roundAmt(num(base.weeklyStr) * periodsInMonth(base, monthNow))) : seed?.monthly ? String(seed.monthly) : '');
  // shortcut: a per-day amount for a quincena or a month counts the spending days of the period it's saved in; other
  // periods get the same total (like "per month" does with the weeks). Store the per-day amount if that ever matters.
  const [dayStr0] = useState(base?.perDay && base.weeklyStr ? String(roundAmt(num(base.weeklyStr) / Math.max(1, perDays(base.period ?? 'week', base.days?.length ? base.days : [0, 1, 2, 3, 4, 5, 6])))) : '');
  const [dayStr, setDayStr] = useState(dayStr0);
  const [weekStr0] = useState(base?.perWeek && base.weeklyStr ? String(roundAmt(num(base.weeklyStr) / Math.max(0.01, weeksPer(base.period, base.days)))) : '');
  const [weekStr, setWeekStr] = useState(weekStr0);
  // "Normally, each month": what the other pockets get from your monthly income. Changing one here changes it from now on
  // (withMonthPlan); only the changed ones are kept in `regAmt`.
  const income = monthSummary(d, c).base;
  const liveOthers = livePockets(d).filter(o => o.id !== id);
  const [regAmt, setRegAmt] = useState<Record<string, number>>({});
  const [rearrangeM, setRearrangeM] = useState(false);
  // A normal month: without the smaller first period of a pocket started partway through this month.
  const normal = (o: Pocket, cx = c) => monthPlanOf({ ...o, start: undefined }, cx);
  const planOf = (o: Pocket) => regAmt[o.id] ?? normal(o);
  const regMoved = liveOthers.filter(o => Math.abs(planOf(o) - normal(o)) > 0.5).map(o => o.id);
  // The new amount, and that smaller first period scaled by the same factor.
  const regular = (ps: Pocket[], cx = c) => ps.map(o => {
    if (!regMoved.includes(o.id)) return o;
    const n = withMonthPlan({ ...o, start: undefined }, regAmt[o.id], cx), k = num(o.weeklyStr) > 0 ? num(n.weeklyStr) / num(o.weeklyStr) : 1;
    return { ...n, start: o.start && { ...o.start, amt: roundAmt(o.start.amt * k) } };
  });
  const dReg: Data = regMoved.length ? { ...d, pockets: regular(d.pockets) } : d;
  // "This month", as of today and counting what you owe (lib/free.ts monthRoom), with those changes: what you have after
  // debts, and what each other pocket still has to spend. Rearranging them here changes only the rest of this month, like
  // the month plan does; `otherLeft` keeps only the ones moved.
  const room = monthRoom(dReg, c, id);
  const [otherLeft, setOtherLeft] = useState<Record<string, number>>({});
  const [rearrange, setRearrange] = useState(false);
  const perMonth = unit === 'month' && !mon;
  // Reopened in day mode and left alone (same amount, days and period): keep the stored amount, so rounding the
  // per-day figure never moves it by a peso.
  const dayKept = !!base?.perDay && unit === 'day' && dayStr === dayStr0 && period === (base.period ?? 'week') && [...days].sort().join() === (base.days?.length ? [...base.days].sort() : [0, 1, 2, 3, 4, 5, 6]).join();
  const weekKept = !!base?.perWeek && unit === 'week' && weekStr === weekStr0 && period === (base.period ?? 'week') && [...days].sort().join() === (base.days?.length ? [...base.days].sort() : [0, 1, 2, 3, 4, 5, 6]).join();
  const w = unit === 'day' ? (dayKept ? num(base!.weeklyStr) : roundAmt(num(dayStr) * perDays(period, days)))
    : unit === 'week' ? (weekKept ? num(base!.weeklyStr) : roundAmt(num(weekStr) * weeksPer(period, days)))
    : perMonth ? roundAmt(num(monthStr) / periods) : num(weekly);
  const monthTotal = mon ? w : roundAmt(w * periods), cant = !name.trim();
  // Starting partway through a week or quincena: the first period only gets the days that are left.
  const midPeriod = isNew && c.today > ps;
  // This period's full amount: a week cut by the end of the month only gets its days' share.
  const full = period === 'week' ? weekBase({ weeklyStr: String(w), days }, ps) : half ? halfBase(payDays, w, ps) : w;
  // A weekly pocket entered per month, created after the month started: ask what's left for the month and share it
  // over the month's remaining weeks (weeks never cross into the next month).
  const midMonth = isNew && perMonth && period === 'week' && c.today > `${c.month}-01`;
  const monthAmt = num(monthStr);
  const suggested = midMonth ? roundAmt(monthAmt * (daysBetween(c.today, monthEnd) + 1) / daysInMonth(c.month)) : roundAmt(full * spendDays(c.today, pe) / Math.max(1, spendDays(ps, pe)));
  const startAmt = startStr === null ? suggested : num(startStr);
  const editStart = !isNew && !!base?.start && !base.start.until && base.start.from === ps && (base.period ?? 'week') === period;
  // Changing how it's typed keeps the same money.
  const setUnit = (u: Unit) => {
    if (u === unit) return;
    if (u === 'month') setMonthStr(w > 0 ? String(monthTotal) : '');
    else if (u === 'period') setWeekly(w > 0 ? String(w) : '');
    else if (u === 'week') setWeekStr(w > 0 ? String(roundAmt(w / Math.max(0.01, weeksPer(period, days)))) : '');
    else setDayStr(w > 0 ? String(roundAmt(w / Math.max(1, perDays(period, days)))) : '');
    setUnitState(u); setStartStr(null);
  };
  // Changing how often it fills up keeps the same money per month (a per-day amount stays per day).
  const switchPeriod = (v: 'week' | 'half' | 'month') => {
    if (v === period) return;
    const next = periodsInMonth({ period: v, days }, monthNow);
    if (v === 'month') { if (unit === 'period' || unit === 'month') { setWeekly(w > 0 ? String(monthTotal) : ''); setUnitState('period'); } }
    else if (v === 'week' && unit === 'week') { setWeekly(weekStr); setUnitState('period'); }
    else if (v === 'half' && unit === 'month') { setWeekly(w > 0 ? String(roundAmt(monthTotal / next)) : ''); setUnitState('period'); }
    else if (unit === 'period') setWeekly(w > 0 ? String(roundAmt(monthTotal / next)) : '');
    setPeriod(v); setStartStr(null); setResetCarry(true);
  };
  // The pocket as Save stores it, for an amount per period `wv`; also used to work out what it takes this month.
  const pocketFor = (wv: number): Pocket => {
    const fullW = wv === w ? full : period === 'week' ? weekBase({ weeklyStr: String(wv), days }, ps) : half ? halfBase(payDays, wv, ps) : wv;
    const sAmt = wv === w ? startAmt : midMonth ? roundAmt(wv * periods * (daysBetween(c.today, monthEnd) + 1) / daysInMonth(c.month)) : roundAmt(fullW * spendDays(c.today, pe) / Math.max(1, spendDays(ps, pe)));
    const patch = { name: name.trim(), weeklyStr: String(wv), emoji, photo, hue, days: days.length === 7 ? undefined : [...days].sort(), period: period === 'week' ? undefined : period, payDays: half && payDays.join() !== DEFAULT_PAYDAYS.join() ? payDays : undefined, carry: carry ? (base?.carry && !resetCarry ? base.carry : periodAt({ period, payDays }, c.today)[0]) : undefined, perMonth: perMonth || undefined, perDay: unit === 'day' || undefined, perWeek: unit === 'week' || undefined };
    if (!base) {
      // shortcut: one amount per week, so splitting what's left can drop a peso or two of rounding; store a total if that ever matters.
      // What's left for the month becomes a weekly amount for the weeks left, so they add up to it (cut weeks get their days' share).
      const start = midMonth ? { from: ps, amt: Math.max(0, roundAmt(sAmt / Math.max(0.01, weeksWorth({ days }, ps, monthEnd)))), until: lastWeek }
        : midPeriod && Math.abs(sAmt - fullW) > 0.004 ? { from: ps, amt: Math.max(0, sAmt) } : undefined;
      return { id: '', ...patch, ...(start ? { start } : {}) };
    }
    // New paydays move the periods: a smaller first period no longer lines up, so it goes.
    return { ...base, ...patch, ...((base.period ?? 'week') !== period || (half && (base.payDays ?? DEFAULT_PAYDAYS).join() !== payDays.join()) ? { start: undefined } : editStart ? { start: Math.abs(sAmt - fullW) > 0.004 ? { from: ps, amt: Math.max(0, sAmt) } : undefined } : {}) };
  };
  // What this pocket takes from the rest of this month at an amount per period `wv` (what it would still have to spend).
  const takes = (wv: number) => { const pid = id ?? '_new'; return pocketToSpend({ ...d, pockets: [...d.pockets.filter(q => q.id !== pid), { ...pocketFor(wv), id: pid }] }, pid, c); };
  const save = () => {
    if (cant) return;
    const p = pocketFor(w);
    // Other pockets changed under "Normally, each month" get their new amount from now on; then the ones rearranged under
    // "This month" change only the rest of this month, from what they had left after that (as in the month plan).
    if (regMoved.length) setData(x => ({ pockets: regular(x.pockets, ctxOf(x)) }));
    const before = Object.fromEntries(room.pockets.map(o => [o.id, o.left]));
    const moved = Object.fromEntries(room.pockets.filter(o => Math.abs((otherLeft[o.id] ?? o.left) - o.left) > 0.5).map(o => [o.id, otherLeft[o.id]]));
    if (Object.keys(moved).length) setData(x => ({ ...applyRestOfMonth(x, ctxOf(x), moved, before), settings: x.settings }));
    // The carry-over switch, changed here, goes for every pocket: each one carries from its current period on.
    if (carry !== carryAll) setData(x => ({ settings: { ...x.settings, carryAll: carry }, pockets: x.pockets.map(q => (q.id === id ? q : { ...q, carry: carry ? (q.carry ?? periodAt(q, ctxOf(x).today)[0]) : undefined })) }));
    if (isNew) { const nid = uid('p'); setData(x => ({ pockets: [...x.pockets, { ...p, id: nid }] })); close(); }
    else { setData(x => ({ pockets: x.pockets.map(q => (q.id === id ? p : q)) })); if (hosted) close(); else openSheet({ name: 'pocket', id: id! }); }
    flash(isNew ? `${p.name} created` : 'Pocket updated');
  };
  const remove = () => {
    if (!confirmDel) { setConfirmDel(true); return; }
    setData(x => ({ pockets: x.pockets.filter(p => p.id !== id), moves: x.moves.filter(m => m.from !== id && m.to !== id) }));
    close(); flash(`${name || 'Pocket'} deleted`);
  };
  // Each step starts at the top of the sheet.
  useEffect(() => { document.querySelector('.sheet-panel')?.scrollTo({ top: 0 }); }, [step]);

  const icon = photo ? '' : emoji || name.trim().charAt(0).toUpperCase() || '·';
  const per = mon ? 'a month' : half ? 'every 15 days' : 'a week';
  const link: CSSProperties = { alignSelf: 'flex-start', margin: '8px 4px 0', padding: '6px 0', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 14, fontWeight: 700, cursor: 'pointer' };
  const card: CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: 16 };

  const previewOf = (big: string, sub: string) => (
    <div className="glow" style={{ ...lively(hue), borderRadius: 24, padding: 16, display: 'flex', alignItems: 'center', gap: 14, color: ink(hue) }}>
      <span style={{ width: 56, height: 56, borderRadius: 999, flex: 'none', background: glassOn(hue), position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 700 }}>{glyph(icon)}<Fill src={photo} /></span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <b style={{ fontSize: 17, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name.trim() || 'New pocket'}</b>
        <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>{big}</span>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{sub}</span>
      </span>
    </div>
  );
  const QUICK = ['pk:plate', 'pk:burger', 'pk:coffee', 'pk:cart', 'pk:bus', 'pk:fuel', 'pk:beer', 'pk:film', 'pk:gift', 'pk:gym', 'pk:shirt', 'pk:home'];
  const quick = !photo && emoji && !QUICK.includes(emoji) && POCKET_ICONS.some(m => m.code === emoji) ? [emoji, ...QUICK.slice(0, 11)] : QUICK;
  const iconBtn = (code: string, size = 46) => {
    const m = POCKET_ICONS.find(x => x.code === code), on = !photo && emoji === code;
    return <button key={code} aria-label={m?.name ?? code} aria-pressed={on} onClick={() => { setEmoji(code); setPhoto(null); }} style={{ aspectRatio: '1', minHeight: size, borderRadius: 14, border: 0, background: on ? tint(hue) : 'transparent', color: on ? ink(hue) : 'var(--brand)', fontSize: 22, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background .15s' }}>{glyph(code)}</button>;
  };
  const nameIcon = <>
    <FieldLabel m="10px 4px 6px">Name</FieldLabel>
    <input value={name} placeholder="Gym" onChange={e => setName(e.target.value)} style={textInput} />
    <FieldLabel m="14px 4px 6px">Icon</FieldLabel>
    {!allIcons
      ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 6, background: 'var(--surface)', borderRadius: 24, padding: 10 }}>{quick.map(code => iconBtn(code))}</div>
      : <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(8,minmax(0,1fr))', gap: 4, background: 'var(--surface)', borderRadius: 24, padding: 8 }}>
        {POCKET_ICONS.map(m => iconBtn(m.code, 36))}
        {(() => { const own = !photo && !!emoji && !emoji.startsWith('pk:'); return (
          <button aria-label="Choose any emoji" aria-pressed={own} onClick={() => { const el = emojiIn.current; if (el) { el.value = ''; el.focus(); } }} style={{ aspectRatio: '1', minHeight: 36, borderRadius: 14, border: own ? 0 : '1.5px dashed var(--color-neutral-300)', background: own ? tint(hue) : 'transparent', color: own ? ink(hue) : 'var(--brand)', fontSize: 20, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span aria-hidden="true">{own ? emoji : '😀'}</span>
          </button>); })()}
        {/* Invisible box: focusing it opens the phone keyboard, where the person picks any emoji. */}
        <input ref={emojiIn} aria-label="Type or choose an emoji" autoComplete="off" enterKeyHint="done" tabIndex={-1}
          onInput={e => { const m = lastEmoji(e.currentTarget.value); if (m) { setEmoji(m); setPhoto(null); e.currentTarget.blur(); } }}
          style={{ position: 'absolute', bottom: 0, right: 0, width: 1, height: 1, opacity: 0, border: 0, padding: 0, fontSize: 17, pointerEvents: 'none' }} />
      </div>}
    {allIcons && <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
      <button onClick={() => pickPhoto().then(p => p && setPhoto(p))} style={{ height: 38, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
        <I.Image size={14} />{photo ? 'Change image' : 'Upload image'}
      </button>
      {photo && <button onClick={() => setPhoto(null)} style={{ padding: '0 4px', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Use icon instead</button>}
    </div>}
    {allIcons && <><FieldLabel m="14px 4px 6px">Color</FieldLabel><HuePicker value={hue} onChange={setHue} label="Pocket color" /></>}
    <button onClick={() => setAllIcons(v => !v)} aria-expanded={allIcons} className="hit" style={{ ...link, display: 'flex', alignItems: 'center', gap: 4 }}>
      {allIcons ? 'Fewer icons' : 'More icons, emoji, photo or color'}
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ transform: allIcons ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}><path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  </>;
  const PERIODS: ['week' | 'half' | 'month', string, string][] = [
    ['half', 'Every quincena', 'You get paid twice a month. The pocket fills up on your two paydays.'],
    ['month', 'Every month', 'You get paid once a month. The pocket fills up on the 1st.']];
  const dayBox = (i: number) => <input inputMode="numeric" value={payStr[i]} aria-label={i ? 'Second payday' : 'First payday'}
    onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); setPayStr(s => s.map((x, j) => (j === i ? v : x))); setStartStr(null); }}
    style={{ width: 64, height: 44, borderRadius: 14, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 17, fontWeight: 700, textAlign: 'center', outline: 'none' }} />;
  // A payday from the 28th on pays for the next month, so it starts on the 1st: 1 and 30 would be one start.
  const sameDay = payNums.length === 2 && new Set(payNums.map(x => (x >= 28 ? 1 : x))).size < 2;
  const payPicker = half && <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '12px 4px 0' }}>
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}><span>Paid on day</span>{dayBox(0)}<span>and</span>{dayBox(1)}</span>
    <span style={{ fontSize: 12, lineHeight: 1.4, color: sameDay ? RED : 'var(--color-neutral-700)' }}>
      {sameDay ? 'Those two days start the same quincena. Pick days about 15 days apart.' : `This quincena: ${shortDate(ps)} to ${shortDate(pe)}`}
    </span>
  </div>;
  const periodCards = <div role="radiogroup" aria-label="How often you get paid" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
    {PERIODS.map(([v, t, desc]) => { const on = period === v; return (
      <button key={v} role="radio" aria-checked={on} onClick={() => switchPeriod(v)} style={{ border: 0, borderRadius: 20, padding: 16, display: 'flex', gap: 14, alignItems: 'center', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: TEXT, background: on ? tint(hue) : 'var(--surface)', boxShadow: on ? `inset 0 0 0 2px ${ink(hue)}` : 'none' }}>
        <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? ink(hue) : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px var(--color-neutral-400)', color: 'var(--surface-solid)' }}>{on && <I.Check size={15} sw={3} />}</span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><b style={{ fontSize: 16, color: on ? ink(hue) : TEXT }}>{t}</b><span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{desc}</span></span>
      </button>); })}
  </div>;
  // The amount: typed (big) or with the slider, per day, per period or per month.
  // Short names; the word after the amount says "a day", "a week"…
  const units: [Unit, string][] = mon ? [['day', 'Day'], ['week', 'Week'], ['period', 'Month']]
    : half ? [['day', 'Day'], ['week', 'Week'], ['period', 'Quincena']] : [['day', 'Day'], ['period', 'Week'], ['month', 'Month']];
  const val = unit === 'day' ? dayStr : unit === 'week' ? weekStr : perMonth ? monthStr : weekly, setVal = (v: string) => { (unit === 'day' ? setDayStr : unit === 'week' ? setWeekStr : perMonth ? setMonthStr : setWeekly)(v); setStartStr(null); };
  const unitWord = unit === 'day' ? 'a day' : unit === 'week' ? 'a week' : perMonth || mon ? 'a month' : per;
  const nDays = perDays(period, days);
  const share = (n: number, of: number) => (of > 0 ? `${Math.round(n / of * 100)}%` : '');
  // Each month, from your income: the other pockets, this one and what's left to save. One more peso typed adds `perVal`
  // a month (a day × its days, a week × its weeks…), so the amount can go up to what's left of the income.
  const othersM = liveOthers.reduce((a, o) => a + planOf(o), 0), saveM = income - othersM - monthTotal;
  const perVal = (unit === 'day' ? nDays : unit === 'week' ? weeksPer(period, days) : perMonth ? 1 / periods : 1) * (mon ? 1 : periods);
  const unitCap = perVal > 0 ? Math.max(0, roundAmt(num(val) + saveM / perVal)) : num(val);
  const max = Math.max(unitCap, num(val), 1), stepAmt = sliderStep();
  // This month, from what you have today: this pocket's share of the rest of the month, and what's left to save.
  // An unpaid bill tied to this pocket counts at least at the bill, as in the money summary.
  const thisLeft = Math.max(takes(w), base && !base.off ? tiedBills(d, c, base.id) : 0);
  const othersLeft = room.pockets.reduce((a, p) => a + (otherLeft[p.id] ?? p.left), 0), saveAmt = room.available - othersLeft - thisLeft, short = saveAmt < -0.5;
  // A rearranged pocket's amount, in the same terms as the one being typed: a day, a week, every 15 days or a month.
  const daysLeftM = daysBetween(c.today, monthEnd) + 1;
  // Each one is [how much money one of that unit is, its word]; the sliders move 500 at a time in that unit.
  type Per = [number, string];
  const byWeek = unit === 'week' || (unit === 'period' && period === 'week');
  const perUnit = (): Per => (unit === 'day' ? [daysLeftM, 'a day'] : byWeek ? [Math.max(1, daysLeftM / 7), 'a week']
    : unit === 'period' && half ? [Math.max(1, daysLeftM / 15), 'every 15 days'] : [1, 'this month']);
  const perUnitM = (o: Pocket): Per => (unit === 'day' ? [Math.max(1, spendDays(`${c.month}-01`, monthEnd, o.days?.length ? o.days : [0, 1, 2, 3, 4, 5, 6])), 'a day']
    : byWeek ? [Math.max(0.01, periodsInMonth({ period: 'week', days: o.days }, c.month)), 'a week'] : unit === 'period' && half ? [2, 'every 15 days'] : [1, 'a month']);
  const moneyRow = (dot: string, label: string, amt: number, pct: string) => <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
    <i style={{ width: 10, height: 10, borderRadius: 5, background: dot, flex: 'none' }} />
    <span style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
    <b style={{ fontSize: 14 }}>{fmt(amt)}</b><span style={{ width: 40, textAlign: 'right', fontSize: 13, color: 'var(--color-neutral-700)' }}>{pct}</span>
  </div>;
  // The money shared out as one bar: each other pocket in its color, this one with a ring, what's left to save in green.
  const bar = (segs: [string, number, string, boolean?][]) => <div aria-hidden="true" style={{ display: 'flex', gap: 3, height: 12, marginTop: 10 }}>
    {segs.map(([k, n, bg, me]) => n > 0.5 && <span key={k} style={{ flexGrow: n, flexBasis: 0, minWidth: me ? 6 : 4, background: bg, borderRadius: 6, boxShadow: me ? `0 0 0 2px ${ink(hue)}` : undefined, transition: 'flex-grow .2s' }} />)}
  </div>;
  const status = (bad: boolean, label: string, value: string) => <div role="status" style={{ marginTop: 12, padding: '12px 14px', borderRadius: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '2px 10px', background: bad ? 'var(--color-accent-100)' : 'var(--ok-bg)', color: bad ? 'var(--color-accent-800)' : 'var(--ok-ink)' }}>
    <span style={{ fontSize: 14, fontWeight: 700 }}>{label}</span>
    <span style={{ fontSize: 16, fontWeight: 800, whiteSpace: 'nowrap' }}>{value}</span>
  </div>;
  // One pocket's slider when rearranging: it goes down freely, and up only as far as what's left to save (`free`).
  const slideRow = (o: Pocket, v: number, free: number, was: number, [k, word]: Per, set: (n: number) => void, floor = 0) => {
    const top = Math.max(v, Math.min(v + Math.max(0, free), Math.max(was * 2, 1))), text = `${fmt(roundAmt(v / k))} ${word}`;
    return <div key={o.id} style={{ padding: '8px 0', borderBottom: `1px solid ${LINE}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <i style={{ width: 10, height: 10, borderRadius: 5, background: mid(o.hue), flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.name}</span>
        <b style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{text}</b>
      </div>
      <input type="range" className="mc-range" min={0} max={top / k} step={stepAmt} value={Math.min(v, top) / k} aria-label={o.name} aria-valuetext={text}
        onChange={e => { const n = Math.max(floor, Number(e.target.value) * k); set(n > v ? Math.min(n, v + Math.max(0, free)) : n); }}
        style={{ width: 'calc(100% - 20px)', margin: '4px 0 0 20px', ['--c' as string]: mid(o.hue), ['--p' as string]: `${Math.min(100, v / Math.max(1, top) * 100)}%`, ['--t' as string]: 'var(--color-neutral-200)' } as CSSProperties} />
    </div>;
  };
  const note: CSSProperties = { display: 'block', fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' };
  // What's left to save is green with stripes, so a pocket that happens to be green never looks like savings.
  const SAVE_STRIPES = `repeating-linear-gradient(135deg, ${mid(150)} 0 5px, color-mix(in oklab, ${mid(150)} 70%, white) 5px 8px)`;

  // "Normally, each month": your income shared out. Changing the other pockets here changes what they get from now on.
  const monthly = <div style={{ ...card, marginTop: 12 }}>
    <span style={note}>{`Your income each month · ${fmt(income)}`}</span>
    {bar([['_me', monthTotal, mid(hue), true], ...liveOthers.map(o => [o.id, planOf(o), mid(o.hue)] as [string, number, string]), ['_save', saveM, SAVE_STRIPES]])}
    <div style={{ marginTop: 8 }}>
      {moneyRow(mid(hue), `${name.trim() || 'This pocket'} (this one)`, monthTotal, share(monthTotal, income))}
      {liveOthers.map(o => <Fragment key={o.id}>{moneyRow(mid(o.hue), o.name, planOf(o), share(planOf(o), income))}</Fragment>)}
    </div>
    {liveOthers.length > 0 && <>
      <button onClick={() => setRearrangeM(r => !r)} aria-expanded={rearrangeM} style={{ ...link, display: 'block', margin: '6px auto 0' }}>{rearrangeM ? 'Done' : 'Rearrange my pockets'}</button>
      <span style={{ ...note, fontSize: 12, textAlign: 'center' }}>Here you change what they get from now on.</span>
      {rearrangeM && liveOthers.map(o => slideRow(o, planOf(o), saveM, normal(o), perUnitM(o), n => setRegAmt(a => ({ ...a, [o.id]: n }))))}
    </>}
    {saveM < -0.5 ? status(true, 'Over your income by', fmt(-saveM)) : status(false, "You'd save each month", [fmt(saveM), share(saveM, income)].filter(Boolean).join(' · '))}
  </div>;
  const regularPart = <>
    <Segmented items={units} value={unit} onPick={setUnit} mt={12} />
    <div style={{ ...card, marginTop: 10 }}>
      {/* Tapping the amount opens the keypad (ui/AmountPad.tsx): nothing is lost until Done. */}
      <AmountField value={val} onChange={setVal} ariaLabel="Amount" title={name.trim() || 'New pocket'} sub={unitWord} symbol={curSymbol()}
        style={{ width: '100%', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center', gap: 2 }}>
        <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.04em', color: 'var(--color-neutral-400)' }}>{curSymbol()}</span>
        <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.04em', color: TEXT, textDecoration: 'underline dotted', textDecorationColor: 'var(--color-neutral-400)', textDecorationThickness: 2, textUnderlineOffset: 8 }}>{padText(val)}</span>
        <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-neutral-700)', marginLeft: 6 }}>{unitWord}</span>
      </AmountField>
      <input type="range" className="mc-range" min={0} max={max} step={stepAmt} value={Math.min(num(val), max)} aria-label="Amount" aria-valuetext={fmt(num(val))}
        onChange={e => setVal(String(Number(e.target.value)))}
        style={{ width: '100%', marginTop: 10, ['--c' as string]: mid(hue), ['--p' as string]: `${Math.min(100, num(val) / Math.max(1, max) * 100)}%`, ['--t' as string]: 'var(--color-neutral-200)' } as CSSProperties} />
      <span style={{ ...note, marginTop: 6, fontSize: 12, textAlign: 'center' }}>{income > 0 ? `Up to ${fmt(unitCap)} ${unitWord} with your free income` : 'Add your monthly income in Budget to see how much fits.'}</span>
    </div>
    <FieldLabel m="14px 4px 6px">Spending days</FieldLabel>
    {!pickDays.length && <span style={{ ...note, margin: '-2px 4px 8px' }}>Optional. Tap the days you spend from this pocket, or leave it for every day.</span>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 4 }}>
      {DAY_LETTERS.map((l, wd) => {
        const on = pickDays.includes(wd);
        return <button key={wd} aria-pressed={on} aria-label={DAY_NAMES[wd]} onClick={() => setDays(on ? (pickDays.length > 1 || isNew ? pickDays.filter(x => x !== wd) : pickDays) : [...pickDays, wd])}
          style={{ height: 44, borderRadius: 14, border: 0, background: on ? tint(hue) : 'var(--surface)', color: on ? ink(hue) : 'var(--color-neutral-600)', fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>{l}</button>;
      })}
    </div>
    <div style={{ ...card, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{unit === 'week' ? (mon ? `${fmt(num(weekStr))} × ${weeksText(weeksPer(period, days))} weeks = ${fmt(w)} a month` : `${fmt(num(weekStr))} × ${weeksText(weeksPer(period, days))} weeks = ${fmt(w)} every 15 days`) : unit === 'day' ? (mon ? `${fmt(num(dayStr))} × ${nDays} days = ${fmt(w)} a month` : half ? `${fmt(num(dayStr))} × ${nDays} days = ${fmt(w)} every 15 days` : `${fmt(num(dayStr))} × ${nDays} days = ${fmt(w)} a week`) : `${fmt(w)} ${per}`}</span>
      {!mon && <span style={note}>{half ? `${fmt(monthTotal)} in ${monthName(c.month)} over 2 quincenas` : `${fmt(monthTotal)} in ${monthName(c.month)} (${weeksText(periods)} weeks)`}</span>}
      {!(period === 'week') && <span style={note}>{`About ${fmt(roundAmt(monthTotal / Math.max(1, daysInMonth(c.month) / 7)))} a week · ${fmt(roundAmt(monthTotal / Math.max(1, spendDays(`${c.month}-01`, monthEnd))))} a day`}</span>}
      {days.length < 7 && unit !== 'day' && <span style={note}>The Today view shares it across these days only.</span>}
    </div>
    {monthly}
    {/* Carrying over, in plain sight. */}
    <div style={{ ...card, marginTop: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>Carry over in all pockets</span>
        <span style={{ ...note, fontSize: 12 }}>What you don't spend in a week or quincena goes to the next one, and overspending is taken from it. It shows in what's left of your month. One switch for all your pockets.</span>
      </div>
      <Toggle on={carry} onChange={setCarry} label="Carry over in all pockets" />
    </div>
  </>;

  // "This month": what you have until the month ends after what you owe, how much this pocket gets now, and the rest
  // of the month shared out (the other pockets can be lowered here, for this month only).
  const others = room.pockets.map(r => ({ ...r, p: dReg.pockets.find(q => q.id === r.id)! })).filter(r => r.p);
  const nextStart = addDays(pe, 1);
  const avail = <div style={{ ...card, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={note}>{`Available until ${shortDate(monthEnd)}`}</span>
    <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: room.available < 0 ? RED : TEXT }}><Fit t={fmt(room.available)} /></span>
    <span style={note}>{room.coming > 0.004 ? `You have ${fmt(room.have)} · ${fmt(room.coming)} coming in · you owe ${fmt(room.owe)}` : `You have ${fmt(room.have)} · you owe ${fmt(room.owe)}`}</span>
  </div>;
  // A new pocket starting partway through the month (or quincena) gets the days that are left, the full amount, or
  // nothing until the next one.
  const startCard = isNew && midPeriod && w > 0 && <div style={{ ...card, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
    <span style={{ fontSize: 15, fontWeight: 700 }}>{mon ? `This month it gets ${fmt(startAmt)}` : `This quincena it gets ${fmt(startAmt)}`}</span>
    <span style={note}>{`It starts today: ${spendDays(c.today, pe)} spending days are left until ${shortDate(pe)}. From ${shortDate(nextStart)} it gets the full ${fmt(w)}.`}</span>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
      <button onClick={() => setStartStr(null)} aria-pressed={startStr === null} style={startChip(startStr === null, hue)}>{`Days left · ${fmt(suggested)}`}</button>
      <button onClick={() => setStartStr(String(full))} aria-pressed={startStr !== null && num(startStr) === full} style={startChip(startStr !== null && num(startStr) === full, hue)}>{mon ? `Full month · ${fmt(full)}` : `Full quincena · ${fmt(full)}`}</button>
      <button onClick={() => setStartStr('0')} aria-pressed={startStr !== null && num(startStr) === 0} style={startChip(startStr !== null && num(startStr) === 0, hue)}>{`From ${shortDate(nextStart)} · ${fmt(0)}`}</button>
    </div>
  </div>;
  const editStartCard = editStart && w > 0 && <div style={{ ...card, marginTop: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
    <span style={{ fontSize: 15, fontWeight: 700 }}>{mon ? 'This month started with' : half ? 'This quincena started with' : 'This week started with'}</span>
    <span style={note}>It was created partway through, so this period got only part of the full amount. Change it if that's not what you have.</span>
    <SmallAmount value={startStr ?? String(base!.start!.amt)} onChange={setStartStr} />
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      <button onClick={() => setStartStr(String(full))} aria-pressed={Math.abs(startAmt - full) < 0.005} style={startChip(Math.abs(startAmt - full) < 0.005, hue)}>{`Full amount · ${fmt(full)}`}</button>
      {Math.abs(base!.start!.amt - full) > 0.004 && <button onClick={() => setStartStr(String(base!.start!.amt))} aria-pressed={Math.abs(startAmt - base!.start!.amt) < 0.005} style={startChip(Math.abs(startAmt - base!.start!.amt) < 0.005, hue)}>{`As it was · ${fmt(base!.start!.amt)}`}</button>}
    </div>
    <span style={{ ...note, fontSize: 12 }}>{`Until ${shortDate(pe)}. From ${shortDate(nextStart)} it gets the full ${fmt(w)}.`}</span>
  </div>;
  const money = <div style={{ ...card, marginTop: 12 }}>
    <span style={note}>{`The rest of ${monthName(c.month)}`}</span>
    {bar([...others.map(r => [r.id, otherLeft[r.id] ?? r.left, mid(r.p.hue)] as [string, number, string]), ['_me', thisLeft, mid(hue), true], ['_save', saveAmt, mid(150)]])}
    <div style={{ marginTop: 8 }}>
      {others.length > 0 && moneyRow('var(--color-neutral-400)', others.length === 1 ? 'Your other pocket' : `Your other ${others.length} pockets`, othersLeft, short ? '' : share(othersLeft, room.available))}
      {moneyRow(mid(hue), `${name.trim() || 'This pocket'} (this month)`, thisLeft, short ? '' : share(thisLeft, room.available))}
    </div>
    {short ? status(true, "This month you're short", fmt(-saveAmt)) : status(false, 'Left for you to save this month', [fmt(saveAmt), share(saveAmt, room.available)].filter(Boolean).join(' · '))}
    {short && <span style={{ ...note, marginTop: 10 }}>{isNew && midPeriod ? `What you owe and what your pockets have left is more than your money today. Lower a pocket for this month only, or start this one on ${shortDate(nextStart)}.` : 'What you owe and what your pockets have left is more than your money today. Lower a pocket for this month only.'}</span>}
    {others.length > 0 && <button onClick={() => setRearrange(r => !r)} aria-expanded={rearrange} style={{ ...link, display: 'block', margin: '6px auto 0' }}>{rearrange ? 'Done' : 'Rearrange this month'}</button>}
    {rearrange && <>
      <span style={{ ...note, margin: '6px 0 4px' }}>Lower a pocket to give to this one or to save more. It won't let you go over your money. Only the rest of this month changes.</span>
      {/* A pocket whose tied bill is bigger than what it has left is counted at the bill: lowering it frees nothing. */}
      {others.map(r => slideRow(r.p, otherLeft[r.id] ?? r.left, saveAmt, r.left, perUnit(), n => setOtherLeft(a => ({ ...a, [r.id]: n })), r.left - pocketToSpend(dReg, r.id, c) > 0.5 ? r.left : 0))}
    </>}
  </div>;
  const thisMonthPart = <>{avail}{startCard}{editStartCard}{money}</>;

  const TITLES = ['', 'What is this pocket for?', 'How often do you get your money?', 'Normally, each month', `This ${monthName(c.month)}`];
  const SUBS = ['', '', '', income > 0 ? `With your income of ${fmt(income)}. This is how this pocket looks in the months ahead.` : 'This is how this pocket looks in the months ahead.', 'With what you have today minus what you owe.'];
  const stepHead = step > 0 && <>
    <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>{[1, 2, 3, 4].map(i => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? 'var(--action)' : 'var(--color-neutral-200)', transition: 'background .2s' }} />)}</div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, marginTop: 4 }}>
      {step > 1 && <button onClick={() => setStep(step - 1)} className="hv-n200" style={{ height: 34, padding: '0 12px 0 8px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 2 }}><I.ChevronLeft size={16} />Back</button>}
      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{`Step ${step} of 4`}</span>
    </div>
    <span style={{ margin: '4px 4px 0', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{TITLES[step]}</span>
    {SUBS[step] && <span style={{ ...note, margin: '4px 4px 0' }}>{SUBS[step]}</span>}
  </>;
  // The last step: the pocket as it will look, this month's money, quick ways back, and Create.
  const finish = step === 4 && <>
    <div style={{ marginTop: 12 }}>{previewOf(`${fmt(monthTotal)} a month`, `This month it gets ${fmt(monthPlanOf(pocketFor(w), c))}`)}</div>
    {thisMonthPart}
    <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
      {([[1, 'Change name and icon'], [2, 'Change how often'], [3, 'Change each month']] as [number, string][]).map(([n, t]) => (
        <button key={n} onClick={() => setStep(n)} className="hv-n200" style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{t}</button>))}
    </div>
  </>;
  const action = step === 0 ? { label: 'Save', onClick: save, disabled: cant }
    : step < 4 ? { label: 'Next', onClick: () => setStep(step + 1), disabled: (step === 1 && cant) } : { label: short ? 'Create anyway' : 'Create pocket', onClick: save, disabled: cant };

  return (
    <SheetFrame title={isNew ? 'New pocket' : 'Edit pocket'} action={action}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {stepHead}
        {step === 0 && <div style={{ marginTop: 6 }}>{previewOf(fmt(w), mon ? per : `${per} · ${fmt(monthTotal)} in ${monthName(c.month)}`)}</div>}
        {(step === 0 || step === 1) && nameIcon}
        {/* It fills up the way you get paid; a week is only a way to see it (Day · Week · Month below). Older weekly pockets
            stay weekly until one of these is picked. */}
        {step === 0 && <><FieldLabel m="16px 4px 0">Fills up</FieldLabel><Segmented items={[['half', 'Every 15 days'], ['month', 'Every month']]} value={period} onPick={v => switchPeriod(v as 'half' | 'month')} mt={8} />
          {period === 'week' && <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>Now it fills up every week. Pick one to fill it up the way you get paid.</span>}</>}
        {step === 2 && periodCards}
        {(step === 0 || step === 2) && payPicker}
        {step === 0 && <FieldLabel m="20px 4px 0">Normally, each month</FieldLabel>}
        {(step === 0 || step === 3) && regularPart}
        {step === 0 && <><FieldLabel m="20px 4px 0">{`This ${monthName(c.month)}`}</FieldLabel>{thisMonthPart}</>}
        {finish}
        {!isNew && <GhostDanger onClick={remove}>{confirmDel ? 'Tap again to delete' : 'Delete pocket'}</GhostDanger>}
      </div>
    </SheetFrame>
  );
}
