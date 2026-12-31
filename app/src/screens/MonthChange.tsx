// The month plan, as a story. A step's bar fills when you finish it. Saving is lib/monthChange.ts.
// Start of the month (opens on its own, with the calendar turning over): last month's recap → this month's income
//   → change the pockets? → everything you owe → each pocket's month with sliders.
// Any day (from Budget): last month's recap → your money to date → everything you owe → what people owe you (count it?)
//   → adjust pockets for it? → what's left in each pocket until the month ends, with sliders. Only the rest of this month changes.
import { freeBal } from '../lib/boxes';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flash, openSheet, setData, setUI, useApp } from '../lib/store';
import { ctxOf, curInfo, curSymbol, fmt, num, roundAmt } from '../lib/derive';
import { addDays, daysInMonth, fmtDay, monthName } from '../lib/dates';
import { allDebts, applyMonthChange, applyRestOfMonth, daysLeft, moneyToDate, monthAmounts, owedToYou, perDayWeek, prevMonth, recapOf, recommend, remainingAmounts, sliderStep, startIncome } from '../lib/monthChange';
import { baseIncome } from '../lib/salary';
import { MoneyInput } from '../ui/MoneyInput';
import { padText } from '../ui/AmountPad';
import { haptic } from '../ui/haptic';

type Step = 'recap' | 'income' | 'money' | 'ask' | 'debt' | 'owedYou' | 'debtAsk' | 'split';
const BG = '#070b1a', INK = '#eef0f7', SOFT = '#b3b9cd', MINT = '#8ea6ff', DEEP = '#0b1440', GOLD = '#f2c76e', RED = '#ef8a8a', DEBT = '#c94f4f';
const PURPLE = 'radial-gradient(120% 80% at 80% 15%, #7a68b8 0%, #2a2346 55%, #070b1a 100%)', WINE = 'radial-gradient(120% 70% at 30% 15%, #6b3434 0%, #2a1616 50%, #070b1a 100%)';
const SLIDE_BG: Record<Step, string> = {
  recap: 'radial-gradient(120% 80% at 20% 10%, #2f4fe0 0%, #0b1440 55%, #070b1a 100%)',
  income: PURPLE, money: PURPLE,
  ask: 'radial-gradient(120% 70% at 50% 30%, #1a2a6e 0%, #070b1a 70%)',
  debt: WINE, debtAsk: WINE,
  owedYou: 'radial-gradient(120% 70% at 30% 15%, #1d5a45 0%, #0f2a22 50%, #070b1a 100%)',
  // The last step: the app's cobalt fading in from the top corner, like the first one (mirrored).
  split: 'radial-gradient(120% 70% at 85% 0%, #2f4fe0 0%, #0b1440 50%, #070b1a 100%)'
};
const hueColor = (h: number) => `oklch(0.78 0.11 ${h})`;
const cap = (s: string) => s.replace(/^./, x => x.toUpperCase());
const shortDay = (s: string) => fmtDay(s, { day: 'numeric', month: 'short' });

export function MonthChange({ mode }: { mode: 'auto' | 'manual' }) {
  const { data: d } = useApp();
  const anyDay = mode === 'manual';
  const c = ctxOf(d), today = c.today, month = monthName(c.month), Month = cap(month);
  // Worked out once when it opens, so the numbers don't move while you decide.
  const recap = useMemo(() => recapOf(d, today), []); // eslint-disable-line react-hooks/exhaustive-deps
  const due = useMemo(() => allDebts(d, today), []); // eslint-disable-line react-hooks/exhaustive-deps
  const startOf = (x: typeof d) => (anyDay ? remainingAmounts(x, ctxOf(x)) : monthAmounts(x, ctxOf(x)));
  const [start, setStart] = useState<Record<string, number>>(() => startOf(d));
  const owed = due.reduce((a, x) => a + x.amt, 0);
  const theyOwe = useMemo(() => owedToYou(d), []); // eslint-disable-line react-hooks/exhaustive-deps
  const owedIn = theyOwe.reduce((a, x) => a + x.amt, 0);
  const lastIncome = baseIncome(d, prevMonth(c.month)), normal = num(d.incomeStr);
  const days = anyDay ? daysLeft(today) : daysInMonth(c.month);

  const [intro, setIntro] = useState(mode === 'auto');
  const [step, setStep] = useState<Step>('recap');
  // The amount being shared out: this month's income (start of month) or the money you have today (any day).
  const [incomeStr, setIncomeStr] = useState(String(anyDay ? moneyToDate(d) : startIncome(d, c.month)));
  const [fresh, setFresh] = useState(true);
  const [typing, setTyping] = useState(!anyDay);
  const [asNormal, setAsNormal] = useState(false);
  const [payDebt, setPayDebt] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, number>>(start);
  // A pocket created from the last step joins with what it has for the rest of the month, so moving nothing changes nothing;
  // one deleted or switched off meanwhile leaves the plan, with its money.
  useEffect(() => {
    const now = startOf(d), add = Object.fromEntries(Object.entries(now).filter(([k]) => !(k in start))), gone = Object.keys(start).some(k => !(k in now));
    if (!Object.keys(add).length && !gone) return;
    const keep = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([k]) => k in now));
    setStart(s => ({ ...keep(s), ...add })); setAmounts(a => ({ ...keep(a), ...add }));
  }, [d.pockets]); // eslint-disable-line react-hooks/exhaustive-deps
  // Only pockets that are on take part in the plan (an off one would get money it can't use).
  const live = d.pockets.filter(p => !p.off);
  // Sliders stop where the money runs out, unless the limit is unlocked.
  const [unlocked, setUnlocked] = useState(false);
  const [reserve, setReserve] = useState(0);
  // Any day, with debts: the people whose money the plan counts as money you'll have this month (none until ticked).
  const [counted, setCounted] = useState<string[]>([]);
  const income = num(incomeStr), extra = theyOwe.filter(x => counted.includes(x.id)).reduce((a, x) => a + x.amt, 0), have = income + extra;
  const steps: Step[] = anyDay
    ? ['recap', 'money', ...(due.length ? ['debt' as const, ...(theyOwe.length ? ['owedYou' as const] : []), 'debtAsk' as const] : []), 'split']
    : ['recap', 'income', 'ask', ...(due.length ? ['debt' as const] : []), 'split'];
  const at = steps.indexOf(step);
  const suggested = useMemo(() => recommend(d, have, start, owed), [have, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const startTotal = Object.values(start).reduce((a, v) => a + v, 0), suggestedTotal = Object.values(suggested).reduce((a, v) => a + v, 0);
  const cutPct = startTotal > 0 ? Math.round((1 - suggestedTotal / startTotal) * 100) : 0;

  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(false), 2600); return () => clearTimeout(t); }, [intro]);

  const go = (s: Step) => { haptic(); setStep(s); };
  const back = () => at > 0 && setStep(steps[at - 1]);
  const close = () => { setData(x => ({ settings: { ...x.settings, monthChange: c.month } })); setUI({ monthChange: null }); };
  const save = (withPockets: boolean) => {
    if (anyDay) setData(x => applyRestOfMonth(x, ctxOf(x), amounts, start));
    else setData(x => applyMonthChange(x, ctxOf(x), { income, normal: asNormal && income !== normal, amounts: withPockets ? amounts : undefined }));
    setUI({ monthChange: null }); haptic('success');
    flash(anyDay ? `Pockets updated until the end of ${month}` : `${Month} is ready`);
  };
  const toSplit = (pay: boolean) => {
    setPayDebt(pay);
    setReserve(pay ? owed : 0);
    setAmounts(pay ? suggested : start);
    go('split');
  };

  // Typing on the keypad: the first key replaces the starting amount.
  const key = (k: string) => {
    haptic();
    setIncomeStr(s => {
      const cur = fresh ? '' : s.replace(/^0+(?!\.)/, '');
      const [, frac] = cur.split('.');
      const next = k === 'del' ? cur.slice(0, -1) : k === '.' ? (frac !== undefined ? cur : (cur || '0') + '.') : frac !== undefined ? (frac.length < 2 ? cur + k.slice(0, 2 - frac.length) : cur) : (cur + k).slice(0, 12);
      return next || '0';
    });
    setFresh(false);
  };
  const next1: Step = anyDay ? (due.length ? 'debt' : 'split') : 'ask';
  useEffect(() => {
    if ((step !== 'income' && step !== 'money') || intro || !typing) return;
    const on = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) key(e.key); else if ((e.key === ',' || e.key === '.') && curInfo().decimals) key('.'); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Enter' && income > 0) go(next1); };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  });

  if (intro) return <Shell bg={BG}><Calendar from={addDays(c.month + '-01', -1)} to={c.month + '-01'} onDone={() => setIntro(false)} /></Shell>;

  const bars = (
    <div style={{ display: 'flex', gap: 6, padding: '0 2px' }} aria-label={`Step ${at + 1} of ${steps.length}`}>
      {steps.map((s, i) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}><div className="mc-fill" style={{ height: '100%', background: '#fff', transform: `scaleX(${i < at ? 1 : 0})` }} /></div>)}
    </div>
  );
  const top = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {bars}
      <div style={{ display: 'flex', alignItems: 'center', minHeight: 32 }}>
        {at > 0 ? <button onClick={back} aria-label="Back" style={iconBtn}>‹</button> : <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.16em', color: 'rgba(255,255,255,0.85)' }}>POCKETS</span>}
        <span style={{ flex: 1 }} />
        <button onClick={close} aria-label="Close" style={iconBtn}>×</button>
      </div>
    </div>
  );
  // While you type, the comma and the cents show as you press them.
  const shownIncome = fresh ? fmt(income) : curSymbol() + padText(incomeStr);
  const keyBtn = (k: string) => (
    <button key={k} onClick={() => key(k)} aria-label={k === 'del' ? 'Delete' : k === '.' ? 'Decimal point' : k} className="pr97" style={{ flex: 1, minWidth: 0, padding: 0, height: 54, borderRadius: 18, border: 0, background: 'rgba(255,255,255,0.1)', color: INK, fontSize: 22, fontWeight: 700, cursor: 'pointer' }}>{k === 'del' ? '⌫' : k === '.' ? curInfo().dec : k}</button>
  );
  const keypad = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map(k => (k === '000' && curInfo().decimals
        ? <span key={k} style={{ display: 'flex', gap: 6 }}>{keyBtn('000')}{keyBtn('.')}</span> : keyBtn(k)))}
    </div>
  );

  let body: React.ReactNode;
  if (step === 'recap') {
    const name = cap(monthName(recap.month));
    body = <>
      <Kicker>{`${name}, done`}</Kicker>
      <Big>{recap.left >= 0 ? 'Good month. See how it went.' : 'A tight month. See how it went.'}</Big>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 22 }}>
        <Stat label={recap.left >= 0 ? 'Left over in your pockets' : 'Over budget'} value={fmt(Math.abs(recap.left))} />
        <Stat label="Streak" value={recap.streak === 1 ? '1 day 🔥' : `${recap.streak} days 🔥`} />
        {recap.best && <Stat label="Most careful pocket" value={recap.best} />}
      </div>
      <span style={{ flex: 1 }} />
      <Btn ghost onClick={() => go(steps[1])}>Next</Btn>
    </>;
  } else if (step === 'income') {
    body = <>
      <Kicker>Starting</Kicker>
      <div style={{ fontSize: 'clamp(56px, 17vw, 84px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, marginTop: 4 }} className="mc-month">{Month}</div>
      <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 22 }}>How much comes in this month?</span>
      <span aria-live="polite" style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-0.04em', marginTop: 6, color: fresh ? '#d9cdea' : '#fff' }}>{shownIncome}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.6)' }}>{fresh ? `Last month: ${fmt(lastIncome)} · tap the numbers to change it` : `Last month: ${fmt(lastIncome)}`}</span>
      {income !== normal && income > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>
        <input type="checkbox" checked={asNormal} onChange={e => setAsNormal(e.target.checked)} style={{ width: 20, height: 20, accentColor: MINT }} />
        {`From now on this is my normal income (now ${fmt(normal)})`}
      </label>}
      <span style={{ flex: 1, minHeight: 16 }} />
      {keypad}
      <Btn onClick={() => go('ask')} disabled={!(income > 0)} style={{ marginTop: 12 }}>Next</Btn>
    </>;
  } else if (step === 'money') {
    const mine = d.accounts.filter(a => a.type !== 'card' && !a.notMine && !(a.box && a.bal > 0.004 && freeBal(d, a) <= 0.004));
    body = <>
      <Kicker>To date</Kicker>
      <div style={{ fontSize: 'clamp(44px, 13vw, 64px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, marginTop: 4 }} className="mc-month">{cap(fmtDay(today, { day: 'numeric', month: 'long' }))}</div>
      <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 22 }}>This is all the money you have today</span>
      <span aria-live="polite" style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-0.04em', marginTop: 6 }}>{fmt(income)}</span>
      {!typing ? <>
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {mine.map(a => <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span><span>{fmt(freeBal(d, a))}</span></div>)}
        </div>
        <span style={{ flex: 1, minHeight: 16 }} />
        <Btn ghost onClick={() => { setTyping(true); setFresh(true); }}>Change it</Btn>
        <Btn onClick={() => go(next1)} disabled={!(income > 0)} style={{ marginTop: 8 }}>Next</Btn>
      </> : <>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.6)' }}>{`Your accounts add up to ${fmt(moneyToDate(d))} · this is only for this plan, your accounts don't change`}</span>
        <span style={{ flex: 1, minHeight: 16 }} />
        {keypad}
        <Btn onClick={() => go(next1)} disabled={!(income > 0)} style={{ marginTop: 12 }}>Next</Btn>
      </>}
    </>;
  } else if (step === 'ask') {
    const diff = income - lastIncome;
    body = <>
      <Kicker>{diff === 0 ? 'Your income' : 'Your income changed'}</Kicker>
      <Big>Do you want to change your pockets?</Big>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24 }}>
        <Row label={cap(monthName(prevMonth(c.month)))} value={fmt(lastIncome)} />
        <Row label={Month} value={fmt(income)} />
      </div>
      <span style={{ marginTop: 14, fontSize: 17, fontWeight: 800, color: diff < 0 ? RED : MINT }}>{diff > 0 ? `+ ${fmt(diff)} to share out` : diff < 0 ? `${fmt(-diff)} less than last month` : 'The same as last month'}</span>
      <span style={{ flex: 1 }} />
      <Btn onClick={() => go(due.length ? 'debt' : 'split')}>Yes, change them</Btn>
      <Btn ghost onClick={() => save(false)} style={{ marginTop: 8 }}>Keep them as they are</Btn>
    </>;
  } else if (step === 'debt') {
    body = <>
      <Kicker>{anyDay ? 'Your debts' : `Carried into ${month}`}</Kicker>
      <Big>{anyDay ? `You owe ${fmt(owed)} in all` : `For ${month} you owe ${fmt(owed)}`}</Big>
      <div style={{ marginTop: 22, padding: '6px 18px', borderRadius: 22, background: 'rgba(255,255,255,0.08)' }}>
        {due.map((x, i) => {
          const st = 'statement' in x ? (x as { statement?: number }).statement : undefined;
          const late = !!x.due && x.due < today;
          const when = !x.due ? 'No due date' : late ? `Overdue since ${shortDay(x.due)}` : st !== undefined && st < x.amt - 0.004 ? `Pay ${fmt(st)} by ${shortDay(x.due)}` : `Due ${shortDay(x.due)}`;
          return <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', borderBottom: i < due.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 0 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: late ? RED : '#c9b4b4' }}>{when}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 800 }}>{fmt(x.amt)}</span>
          </div>;
        })}
      </div>
      {anyDay ? <>
        <span style={{ flex: 1 }} />
        <Btn onClick={() => go(steps[at + 1])}>Next</Btn>
      </> : <>
        <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 24 }}>Shall we pay it with your pockets?</span>
        <span style={{ flex: 1 }} />
        <Btn onClick={() => toSplit(true)}>Yes, pay it with my pockets</Btn>
        <Btn ghost onClick={() => toSplit(false)} style={{ marginTop: 8 }}>No, carry on as usual</Btn>
      </>}
    </>;
  } else if (step === 'owedYou') {
    const flip = (id: string) => { haptic(); setCounted(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id])); };
    body = <>
      <Kicker>To collect</Kicker>
      <Big>{`People owe you ${fmt(owedIn)}`}</Big>
      <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 18 }}>Which do you count in your plan?</span>
      <span style={{ marginTop: 6, fontSize: 14, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,0.75)' }}>{`Tick the ones you expect back before ${month} ends. They help pay what you owe, so your pockets go down less.`}</span>
      <div style={{ marginTop: 16, padding: '4px 10px', borderRadius: 22, background: 'rgba(255,255,255,0.08)' }}>
        {theyOwe.map((x, i) => {
          const late = !!x.due && x.due < today, on = counted.includes(x.id);
          const when = !x.due ? 'No date to pay you back' : late ? `Should have paid you by ${shortDay(x.due)}` : `Pays you back by ${shortDay(x.due)}`;
          return <button key={x.id} role="checkbox" aria-checked={on} aria-label={`Count ${x.name}`} onClick={() => flip(x.id)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 8px', border: 0, borderBottom: i < theyOwe.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 0, background: 'transparent', color: INK, font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
            <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background .15s, box-shadow .15s', background: on ? MINT : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px rgba(255,255,255,0.4)' }}>
              {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={DEEP} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: late ? GOLD : '#b4c9bf' }}>{when}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 800, opacity: on ? 1 : 0.6, transition: 'opacity .15s' }}>{fmt(x.amt)}</span>
          </button>;
        })}
      </div>
      <span style={{ flex: 1, minHeight: 16 }} />
      <Btn onClick={() => go('debtAsk')}>{extra > 0 ? `Count ${fmt(extra)}` : "Don't count any"}</Btn>
    </>;
  } else if (step === 'debtAsk') {
    body = <>
      <Kicker>Your pockets</Kicker>
      <Big>Shall we fit your pockets to your debts?</Big>
      <span style={{ marginTop: 16, fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,0.8)' }}>
        {extra > 0
          ? (cutPct > 0 ? `Every pocket goes down by the same ${cutPct}%, so your ${fmt(income)} and the ${fmt(extra)} people owe you cover the ${fmt(owed)} you owe and the rest of ${month}.` : `Your ${fmt(income)} and the ${fmt(extra)} people owe you already cover the ${fmt(owed)} you owe and what's left in your pockets. They can stay as they are.`)
          : (cutPct > 0 ? `Every pocket goes down by the same ${cutPct}%, so your ${fmt(income)} covers the ${fmt(owed)} you owe and the rest of ${month}.` : `Your ${fmt(income)} already covers the ${fmt(owed)} you owe and what's left in your pockets. They can stay as they are.`)}
      </span>
      {cutPct > 0 && <div style={{ marginTop: 18, padding: '6px 18px', borderRadius: 22, background: 'rgba(255,255,255,0.08)' }}>
        {live.map((p, i) => <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: i < live.length - 1 ? '1px solid rgba(255,255,255,0.08)' : 0, fontSize: 14, fontWeight: 600 }}>
          <i style={{ width: 10, height: 10, borderRadius: 5, background: hueColor(p.hue), flex: 'none' }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
          <s style={{ color: SOFT, fontWeight: 500 }}>{fmt(start[p.id] ?? 0)}</s>
          <b style={{ fontWeight: 800 }}>{fmt(suggested[p.id] ?? 0)}</b>
        </div>)}
      </div>}
      <span style={{ flex: 1, minHeight: 16 }} />
      <Btn onClick={() => toSplit(true)}>Yes, fit my pockets</Btn>
      <Btn ghost onClick={() => toSplit(false)} style={{ marginTop: 8 }}>No, I'll set them myself</Btn>
    </>;
  } else {
    const ids = live.map(p => p.id), used = ids.reduce((a, k) => a + (amounts[k] ?? 0), 0) + reserve;
    const free = have - used, max = Math.max(have, ...ids.map(k => amounts[k] ?? 0), reserve), stepAmt = sliderStep();
    // Locked, a slider can go up only to what's still free (or stay where it is if it was already over); down always.
    const capped = (cur: number, n: number, rest: number) => (unlocked || n <= cur ? n : Math.min(n, Math.max(cur, have - rest)));
    const setPocket = (id: string, n: number) => setAmounts(a => ({ ...a, [id]: capped(a[id] ?? 0, n, ids.reduce((t, k) => t + (k === id ? 0 : a[k] ?? 0), 0) + reserve) }));
    const setRes = (n: number) => setReserve(r => capped(r, n, used - reserve));
    const seg = (w: number, color: string, k: string) => w > 0 ? <div key={k} style={{ flexGrow: w, flexBasis: 0, minWidth: 4, background: color, borderRadius: 8, transition: 'flex-grow .2s' }} /> : null;
    body = <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Kicker>Last step</Kicker>
        <button onClick={() => { haptic(); setUnlocked(u => !u); }} aria-pressed={unlocked} className="pr97" style={{ height: 34, padding: '0 12px 0 10px', borderRadius: 999, border: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, cursor: 'pointer', background: unlocked ? 'rgba(242,199,110,0.18)' : 'rgba(255,255,255,0.12)', color: unlocked ? GOLD : INK }}>
          <Lock open={unlocked} />{unlocked ? 'Limit unlocked' : 'Unlock limit'}
        </button>
      </div>
      <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 6 }}>{anyDay ? `What's left for ${month}` : `Share out your ${fmt(income)}`}</span>
      {anyDay && <span style={{ fontSize: 13, fontWeight: 600, color: SOFT, marginTop: 4 }}>{extra > 0
        ? (days === 1 ? `You have ${fmt(have)}, counting what people owe you · 1 day left` : `You have ${fmt(have)}, counting what people owe you · ${days} days left`)
        : (days === 1 ? `You have ${fmt(income)} · 1 day left` : `You have ${fmt(income)} · ${days} days left`)}</span>}
      {payDebt && reserve > 0 && <span style={{ alignSelf: 'flex-start', marginTop: 8, padding: '4px 12px', borderRadius: 999, background: 'rgba(242,199,110,0.16)', color: GOLD, fontSize: 12, fontWeight: 700 }}>✨ Suggested to pay what you owe</span>}
      <div style={{ display: 'flex', gap: 3, height: 22, marginTop: 14 }} aria-hidden="true">
        {seg(reserve, DEBT, 'r')}{live.map(p => seg(amounts[p.id] ?? 0, hueColor(p.hue), p.id))}{seg(Math.max(0, free), 'rgba(255,255,255,0.12)', 'f')}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
        {payDebt && <Slide name="To pay what you owe" note="It stays in your accounts to pay your debts" color={DEBT} value={reserve} max={max} step={stepAmt} days={days} anyDay={anyDay} onChange={setRes} mark={{ at: owed, label: 'All you owe' }} />}
        {live.map(p => {
          const v = amounts[p.id] ?? 0, pd = perDayWeek(d, v, c.month, days);
          return <Slide key={p.id} name={p.name} note={`${fmt(pd.day)} a day · ${fmt(pd.week)} a week`} color={hueColor(p.hue)} value={v} max={max} step={stepAmt} days={days} anyDay={anyDay} onChange={n => setPocket(p.id, n)} />;
        })}
        <button onClick={() => openSheet({ name: 'editPocket', id: null })} className="pr97" style={{ height: 52, borderRadius: 18, border: '1.5px dashed rgba(255,255,255,0.3)', background: 'transparent', color: INK, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>+</span>New pocket
        </button>
        {live.length < d.pockets.length && <span style={{ fontSize: 13, fontWeight: 600, color: SOFT, textAlign: 'center' }}>Pockets that are off aren't shown here.</span>}
      </div>
      <div role="status" style={{ marginTop: 12, minHeight: 44, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px', textAlign: 'center', fontSize: 14, fontWeight: 700,
        background: free < -0.004 ? 'rgba(239,138,138,0.16)' : 'rgba(142,166,255,0.14)', color: free < -0.004 ? RED : MINT }}>
        {free < -0.004 ? (anyDay ? `${fmt(-free)} more than you have` : `${fmt(-free)} more than comes in`) : free > 0.004 ? `Not in a pocket: ${fmt(free)}` : (anyDay ? 'All your money has a pocket ✓' : 'All your income has a pocket ✓')}
      </div>
      <span style={{ flex: 1, minHeight: 16 }} />
      <Btn onClick={() => save(true)}>{anyDay ? 'Save my pockets' : `Start ${month}`}</Btn>
    </>;
  }

  return (
    <Shell bg={SLIDE_BG[step]}>
      {top}
      <div key={step} className="mc-step" style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingTop: 18 }}>{body}</div>
    </Shell>
  );
}

/** A padlock: closed while the sliders stop at what you have, open once the limit is unlocked. */
const Lock = ({ open }: { open: boolean }) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d={open ? 'M8 10.5V7.5a4 4 0 0 1 7.6-1.7' : 'M8 10.5V7.5a4 4 0 0 1 8 0v3'} /></svg>;

const iconBtn: React.CSSProperties = { width: 36, height: 36, borderRadius: 999, border: 0, background: 'rgba(255,255,255,0.12)', color: INK, fontSize: 22, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };

function Shell({ bg, children }: { bg: string; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="New month" className="noscroll" style={{ position: 'absolute', inset: 0, zIndex: 86, overflowY: 'auto', background: BG, color: INK }}>
      {/* Every slide starts from the cobalt of the iPhone's status bar above it and blends into its own colour. */}
      <div style={{ minHeight: '100%', background: `linear-gradient(#2f4fe0 0, rgba(47,79,224,0) 260px), ${bg}`, transition: 'background .4s' }}>
        <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100dvh', padding: 'calc(var(--top) + 12px) 18px calc(var(--tb, 0px) + 24px)', display: 'flex', flexDirection: 'column' }}>{children}</div>
      </div>
    </div>
  );
}
export const Kicker = ({ children }: { children: string }) => <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.7)' }}>{children}</span>;
export const Big = ({ children }: { children: string }) => <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05, marginTop: 8 }}>{children}</span>;
const Stat = ({ label, value }: { label: string; value: string }) => (
  <div style={{ padding: '16px 20px', borderRadius: 22, background: 'rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>{label}</span>
    <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{value}</span>
  </div>
);
const Row = ({ label, value }: { label: string; value: string }) => (
  <div style={{ minHeight: 54, padding: '0 18px', borderRadius: 18, background: 'rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 15, fontWeight: 600, color: SOFT }}>
    {label}<b style={{ fontSize: 19, fontWeight: 800, color: INK }}>{value}</b>
  </div>
);
export function Btn({ children, onClick, ghost, disabled, style }: { children: string; onClick: () => void; ghost?: boolean; disabled?: boolean; style?: React.CSSProperties }) {
  return <button onClick={onClick} disabled={disabled} className="pr97" style={{ height: 54, borderRadius: 999, border: 0, fontSize: 16, fontWeight: 800, cursor: disabled ? 'default' : 'pointer', background: ghost ? 'rgba(255,255,255,0.1)' : MINT, color: ghost ? INK : DEEP, opacity: disabled ? 0.4 : 1, flex: 'none', ...style }}>{children}</button>;
}

type Unit = 'month' | 'week' | 'day';
/** A pocket's amount: a slider for the whole (month, or what's left of it), and an arrow that opens a box to type it per month, week or day. */
export function Slide({ name, note, color, value, max, step, days, onChange, mark }: { name: string; note: string; color: string; value: number; max: number; step: number; days: number; anyDay?: boolean; onChange: (n: number) => void; /** A dot on the track at this amount; its label under it sets the slider there. */ mark?: { at: number; label: string } }) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<Unit>('month');
  const [str, setStr] = useState<string | null>(null);
  const pct = max > 0 ? Math.min(100, value / max * 100) : 0;
  const per = (v: number, u: Unit) => roundAmt(u === 'month' ? v : u === 'week' ? v / days * 7 : v / days);
  const from = (n: number, u: Unit) => Math.max(0, u === 'month' ? n : u === 'week' ? n / 7 * days : n * days);
  const units: [Unit, string][] = [['month', 'Month'], ['week', 'Week'], ['day', 'Day']];
  // The mark pulls the slider in like a magnet when it passes close, so landing exactly on it is easy.
  const stuck = useRef(false), onMark = !!mark && Math.abs(value - mark.at) < 0.5;
  const slide = (n: number) => {
    if (mark && Math.abs(n - mark.at) <= max * 0.04) { if (!stuck.current) haptic(); stuck.current = true; n = mark.at; } else stuck.current = false;
    onChange(n);
  };
  return (
    <div style={{ padding: '12px 16px 14px', borderRadius: 20, background: 'var(--sl-box, rgba(255,255,255,0.06))' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <i style={{ width: 10, height: 10, borderRadius: 5, background: color, flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        <b style={{ fontSize: 16, fontWeight: 800 }}>{fmt(value)}</b>
        <button onClick={() => { setOpen(o => !o); setStr(null); }} aria-expanded={open} aria-label={`Type the amount for ${name}`}
          style={{ width: 32, height: 32, marginRight: -6, borderRadius: 999, border: 0, background: open ? 'var(--sl-fill, rgba(255,255,255,0.16))' : 'transparent', color: 'var(--sl-ink, #f2efea)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flex: 'none' }}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}><path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <span style={{ display: 'block', margin: '2px 0 0 20px', fontSize: 12, fontWeight: 600, color: 'var(--sl-soft, #a9a49e)' }}>{note}</span>
      <div style={{ position: 'relative', margin: '10px 0 0 20px' }}>
        <input type="range" className="mc-range" min={0} max={max} step={step} value={Math.min(value, max)} aria-label={name} aria-valuetext={fmt(value)}
          onChange={e => { setStr(null); slide(Number(e.target.value)); }}
          style={{ ['--c' as string]: color, ['--p' as string]: `${pct}%`, display: 'block', width: '100%', margin: 0 }} />
        {/* The thumb's centre runs from 13px to the width minus 13px; the dot only draws (drags go through it). */}
        {mark && <i aria-hidden="true" style={{ position: 'absolute', top: 9, left: `calc(13px + (100% - 26px) * ${Math.min(1, mark.at / Math.max(1, max))})`, width: 10, height: 10, marginLeft: -5, borderRadius: 5, background: INK, boxShadow: '0 0 0 2px #070b1a', pointerEvents: 'none' }} />}
      </div>
      {mark && <div style={{ position: 'relative', height: 26, margin: '2px 0 0 20px' }}>
        <button onClick={() => { haptic(); setStr(null); onChange(mark.at); }} style={{ position: 'absolute', top: 0, left: `clamp(48px, calc(13px + (100% - 26px) * ${Math.min(1, mark.at / Math.max(1, max))}), calc(100% - 48px))`, transform: 'translateX(-50%)', height: 26, padding: '0 8px', border: 0, borderRadius: 999, background: onMark ? 'var(--sl-fill, rgba(255,255,255,0.14))' : 'transparent', color: onMark ? 'var(--sl-ink, #f2efea)' : 'var(--sl-soft, #a9a49e)', fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap', cursor: 'pointer', transition: 'background .15s, color .15s' }}>{onMark ? `✓ ${mark.label}` : mark.label}</button>
      </div>}
      {open && <div style={{ margin: '12px 0 0 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div role="radiogroup" aria-label="Type it per" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'var(--sl-fill, rgba(255,255,255,0.08))' }}>
          {units.map(([u, label]) => <button key={u} role="radio" aria-checked={unit === u} onClick={() => { setUnit(u); setStr(null); }}
            style={{ flex: 1, height: 32, borderRadius: 999, border: 0, background: unit === u ? 'var(--sl-ink, #f2efea)' : 'transparent', color: unit === u ? 'var(--sl-on, #070b1a)' : 'var(--sl-soft, #a9a49e)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{label}</button>)}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 46, padding: '0 14px', borderRadius: 14, background: 'var(--sl-fill, rgba(255,255,255,0.1))' }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--sl-soft, #a9a49e)' }}>{curSymbol()}</span>
          <MoneyInput value={str ?? String(per(value, unit))} ariaLabel={`${name} per ${unit}`} onChange={s => { setStr(s); onChange(roundAmt(from(num(s), unit))); }}
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', color: 'var(--sl-ink, #f2efea)', fontSize: 17, fontWeight: 800, outline: 'none', padding: 0 }} />
        </div>
      </div>}
    </div>
  );
}

/** The last day of last month tears off; the 1st is underneath. Tap to skip. */
function Calendar({ from, to, onDone }: { from: string; to: string; onDone: () => void }) {
  const mon = (s: string) => fmtDay(s, { month: 'short' }).replace('.', '').toUpperCase();
  return (
    <button onClick={onDone} aria-label="Continue" style={{ flex: 1, border: 0, background: 'transparent', color: INK, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 36, perspective: 1200 }}>
      <div className="mc-cal" style={{ position: 'relative', width: 200, height: 224 }}>
        {[['to', to, '#2f4fe0'], ['from', from, '#6f6b66']].map(([k, day, color]) => (
          <div key={k} className={k === 'from' ? 'mc-page mc-tear' : 'mc-page'} style={{ position: 'absolute', inset: 0, borderRadius: 26, background: INK, color: BG, display: 'flex', flexDirection: 'column', alignItems: 'center', overflow: 'hidden', transformOrigin: 'center top' }}>
            <span style={{ width: '100%', height: 60, background: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, letterSpacing: '0.14em' }}>{mon(day)}</span>
            <span style={{ flex: 1, display: 'flex', alignItems: 'center', fontSize: 108, fontWeight: 800, letterSpacing: '-0.06em' }}>{Number(day.slice(8))}</span>
          </div>
        ))}
      </div>
      <span className="mc-hello" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em' }}>New month, new plan</span>
    </button>
  );
}
