import { ScreenBand } from '../ui/ScreenBand';
import { salaryBills, withIncome } from '../lib/salary';
import { glyph } from '../ui/PocketIcons';
import { Blocks } from '../ui/Blocks';
import { useApp, openSheet, setData, setUI } from '../lib/store';
import { extraIncomes, findMismatches, monthSummary } from '../lib/plan';
import { LINE, RED, TEXT, glassOn, ink, tint } from '../lib/constants';
import { allStats, ctxOf, curSymbol, fmt, isHalf, isMonthly, monthPlanOf, num, pctOf, periodsInMonth, weeksText } from '../lib/derive';
import { monthLabel, monthName, shortDate } from '../lib/dates';
import { Bar, Fill, SectionHead, Toggle } from '../ui/bits';
import { FreeBreakdown } from '../ui/FreeCard';
import { freeMode, freeView } from '../lib/free';
import { expenseCats } from '../lib/reports';
import type { Data } from '../lib/types';
import type { Ctx } from '../lib/dates';
import * as I from '../ui/icons';
import { MoneyInput } from '../ui/MoneyInput';

const line = (label: string, value: string, sub?: string, color?: string) => (
  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: 15, gap: 8 }}>
    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <span style={{ color: 'var(--color-neutral-700)' }}>{label}</span>
      {sub && <span style={{ fontSize: 11, color: 'var(--color-neutral-600)' }}>{sub}</span>}
    </span>
    <span style={{ fontWeight: 700, color: color ?? 'var(--color-text)', whiteSpace: 'nowrap' }}>{value}</span>
  </div>
);

export default function Budget() {
  const { data: d } = useApp();
  // The month's weeks: its days ÷ 7 (30 days ≈ 4.29), the same count the plan uses.
  const c = ctxOf(d), weeks = periodsInMonth({}, c.month), cur = curSymbol();
  const income = num(d.incomeStr), pays = salaryBills(d), thisMonth = d.monthIncome?.[c.month];
  const all = allStats(d, c);
  const sum = monthSummary(d, c), extras = extraIncomes(d, c);
  const mm = findMismatches(d, c), issues = mm.orphan.length;
  const splitFromExtra = sum.plan - d.pockets.reduce((a, p) => a + monthPlanOf(p, c), 0) - Object.values(thisMonth?.adj ?? {}).reduce((a, x) => a + x, 0);
  // Editing the typed income when this month already has extra income: ask whether it's already in there.
  const setPocket = (id: string, patch: { name?: string; weeklyStr?: string }) => setData(x => ({ pockets: x.pockets.map(p => p.id === id ? { ...p, ...patch } : p) }));
  const setOn = (id: string, on: boolean) => setData(x => ({ pockets: x.pockets.map(p => p.id === id ? { ...p, off: on ? undefined : true } : p) }));
  const mode = freeMode(d, c), fv = mode === 'pockets' ? null : freeView(d, c), vac = d.settings.vacation, vacLater = vac && vac.from > c.today;
  const vacBtn = (
        <button onClick={() => openSheet({ name: 'vacation' })} className="hv-white" style={{ minHeight: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 18px' }}>
        <span aria-hidden="true">🏖️</span>{mode === 'trip' && vac ? `On vacation until ${shortDate(vac.to)}` : vacLater && vac ? `Vacation from ${shortDate(vac.from)} to ${shortDate(vac.to)}` : 'Vacation mode'}
      </button>
  );
  const chipStyle = { fontSize: 13, fontWeight: 600, background: 'var(--color-neutral-200)', padding: '7px 12px', borderRadius: 999, whiteSpace: 'nowrap' } as const;

  return (
    <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ScreenBand />
      <div style={{ padding: '4px 4px 0', display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>Budget</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{monthLabel(c.month)}</span>
      </div>
      <Blocks page="budget" title="Budget" blocks={[
        { id: 'income', name: 'Income', desc: 'Your monthly income', node: <>
      <div data-tour="income" style={{ background: 'var(--surface)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>Monthly income</span>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--color-text)' }}>{cur}</span>
          <MoneyInput value={d.incomeStr} onChange={v => setData(x => withIncome(x, v))} ariaLabel="Monthly income"
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--color-text)', padding: 0, outline: 'none' }} />
        </div>
        {pays.length > 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{`Arrives in ${d.accounts.find(a => a.id === pays[0].acct)?.name ?? 'your account'} on day ${pays.map(b => b.dueDay).join(' and ')}`}</span>}
        {thisMonth && thisMonth.amt !== income && <span style={{ fontSize: 13, fontWeight: 600, color: TEXT }}>{`${monthName(c.month).replace(/^./, x => x.toUpperCase())}: ${fmt(thisMonth.amt)} came in (normally ${fmt(income)})`}</span>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          {d.pockets.length > 0 && <button onClick={() => setUI({ monthChange: 'manual' })} className="hv-n200" style={{ ...chipStyle, border: 0, cursor: 'pointer', color: TEXT, background: 'var(--color-neutral-100)' }}>New month plan</button>}
          <button onClick={() => openSheet({ name: 'incomeMonth' })} className="hv-n200" style={{ ...chipStyle, border: 0, cursor: 'pointer', color: TEXT, background: 'var(--color-neutral-100)' }}>This month was different</button>
          {pays.length > 0 && <button onClick={() => openSheet({ name: 'schedule', id: pays[0].id })} className="hv-n200" style={{ ...chipStyle, border: 0, cursor: 'pointer', color: TEXT, background: 'var(--color-neutral-100)' }}>Payday and account</button>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          <span style={chipStyle}>{`${weeksText(weeks)} weeks`}</span>
          <span style={chipStyle}>{fmt(income / weeks)} per week</span>
        </div>
        {sum.extra > 0 && <span style={{ marginTop: 4, fontSize: 13, lineHeight: 1.4, color: 'oklch(0.36 0.08 155)', fontWeight: 600 }}>{`+${fmt(sum.extra)} extra this month (${extras.map(t => t.note).join(', ')}). In total ${fmt(sum.income)}.`}</span>}
      </div>
      </> },
        ...(fv ? [{ id: 'free', name: 'Without pockets', desc: "What's free and where it went", node: <>
      <SectionHead title={fv.kind === 'trip' ? `On vacation until ${shortDate(fv.to)}` : `${monthName(c.month).replace(/^./, x => x.toUpperCase())} without pockets`} right={fv.kind === 'trip' ? 'Change' : undefined} onRight={() => openSheet({ name: 'vacation' })} />
      <FreeBreakdown v={fv} />
      {mode === 'month' && <>
        <SectionHead title="Where it went" right={monthName(c.month)} muted />
        <CatSpend d={d} c={c} />
      </>}
      {d.settings.noPockets && vacBtn}
      </> }] : []),
        { id: 'pockets', name: 'Weekly pockets', desc: 'Your pockets and their budgets', node: <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 4px 0' }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{d.pockets.length && d.pockets.every(isMonthly) ? 'Monthly pockets' : 'Weekly pockets'}</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{d.pockets.length && d.pockets.every(isMonthly) ? 'per month' : d.pockets.some(p => isHalf(p) || isMonthly(p)) ? 'per period' : 'per week'}</span>
      </div>
      <span style={{ margin: '-2px 4px 2px', fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{d.pockets.length && d.pockets.every(isMonthly) ? 'Each pocket is what you can spend on one thing. It fills up again every month.' : 'Each pocket is what you can spend on one thing. It fills up again every week (or quincena).'}</span>
      {d.pockets.length > 0 && <button onClick={() => setUI({ page: `pockets:${d.pockets[0].id}` })} className="hv-white" style={{ height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Calendar size={18} />Pocket manager
      </button>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {all.map(s => {
          const p = d.pockets.find(x => x.id === s.id)!;
          return (
            <div key={s.id} style={{ background: 'var(--surface)', borderRadius: 24, padding: '10px 10px 10px 12px', display: 'flex', alignItems: 'center', gap: 10, opacity: p.off ? 0.55 : 1, transition: 'opacity .2s' }}>
              <button onClick={() => openSheet({ name: 'editPocket', id: s.id })} aria-label="Edit pocket" style={{ width: 40, height: 40, borderRadius: 999, border: 0, padding: 0, cursor: 'pointer', backgroundColor: tint(s.hue), position: 'relative', overflow: 'hidden', color: ink(s.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 17, flex: 'none' }}>{glyph(s.initial)}<Fill src={s.photoBg} /></button>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <input value={p.name} onChange={e => setPocket(s.id, { name: e.target.value })} style={{ border: 0, background: 'transparent', fontSize: 15, fontWeight: 600, color: 'var(--color-text)', padding: '1px 0', outline: 'none', minWidth: 0, textOverflow: 'ellipsis' }} />
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.off ? 'Off' : `${fmt(monthPlanOf(p, c))} / month${isHalf(p) ? ' · every 15 days' : isMonthly(p) ? ' · just the month' : ''}`}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, background: tint(s.hue), borderRadius: 14, padding: '9px 10px', width: 104, flex: 'none' }}>
                <span style={{ fontSize: 15, color: ink(s.hue) }}>{cur}</span>
                <MoneyInput value={p.weeklyStr} onChange={v => setPocket(s.id, { weeklyStr: v })} style={{ width: '100%', minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: ink(s.hue), padding: 0, outline: 'none', textAlign: 'right' }} />
              </div>
              <Toggle on={!p.off} onChange={on => setOn(s.id, on)} label={`${p.name}: on`} />
            </div>
          );
        })}
        <button data-tour="add-pocket" onClick={() => openSheet({ name: 'editPocket', id: null })} className="hv-white" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Plus size={18} />
          Add pocket
        </button>
        {vacBtn}
      </div>
      </> },
        { id: 'goals', name: 'Savings goals', desc: 'Your goals and progress', node: <>
      <div style={{ padding: '10px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Savings goals</div>
      {d.goals.map(g => {
        const k = ink(g.hue), rem = Math.max(0, g.target - g.saved);
        return (
          <div key={g.id} style={{ background: tint(g.hue), borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 17, fontWeight: 700, color: k }}>{g.name}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: k }}>{Math.round(g.saved / g.target * 100)}%</span>
            </div>
            <span style={{ fontSize: 13, color: k }}>{fmt(g.saved)} of {fmt(g.target)}</span>
            <div style={{ marginTop: 8 }}><Bar pct={pctOf(g.saved, g.target)} track={glassOn(g.hue)} fill={k} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 10 }}>
              <span style={{ fontSize: 12, color: k }}>{rem <= 0 ? 'Goal reached' : `${fmt(rem / g.months)}/mo to finish in ${g.months} months`}</span>
              <button onClick={() => openSheet({ name: 'goal', id: g.id })} className="hv-w75" style={{ height: 36, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--surface)', color: k, fontSize: 15, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>Add money</button>
            </div>
          </div>
        );
      })}
      <button onClick={() => openSheet({ name: 'newGoal' })} className="hv-white" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Add savings goal
      </button>
      </> },
        { id: 'plan', name: 'Month plan', desc: 'Income vs plan, and what is missing', node: <>
      <div aria-label="Month plan" style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Bar pct={pctOf(sum.plan, sum.income)} track="var(--color-neutral-200)" fill={sum.planGap < 0 ? 'var(--color-accent)' : 'oklch(0.62 0.12 160)'} ease=".3s" />
        {line('Month income', fmt(sum.income), sum.extra > 0 ? `${fmt(sum.base)} + ${fmt(sum.extra)} extra` : undefined)}
        {line(`Planned for ${weeksText(weeks)} weeks`, fmt(sum.plan), splitFromExtra > 0 ? `includes ${fmt(splitFromExtra)} split from extra income` : undefined)}
        {line(sum.planGap < 0 ? 'Over your income by' : 'Free for bills and saving', fmt(Math.abs(sum.planGap)), undefined, sum.planGap < 0 ? RED : undefined)}
        <div style={{ height: 1, background: LINE, margin: '2px 0' }} />
        {/* Just the verdict here; the numbers are one tap away (MoneyCheckSheet). */}
        <button onClick={() => openSheet({ name: 'moneyCheck' })} role={sum.real > 0.004 ? 'alert' : undefined} className="pr97" style={{ border: 0, font: 'inherit', textAlign: 'left', cursor: 'pointer', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 2, ...(sum.real > 0.004 ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' } : { background: 'var(--safe-g-bg)', color: 'var(--safe-g-label)' }) }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{sum.real > 0.004 ? 'Missing to cover your pockets' : 'Your accounts cover every pocket'}</span>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: sum.real > 0.004 ? 'var(--color-accent-900)' : 'var(--safe-g-amt)' }}>{fmt(Math.abs(sum.real))}</span>
          <span style={{ fontSize: 13, lineHeight: 1.4 }}>{sum.real > 0.004 ? 'Your pockets promise more than your accounts have.' : 'Left over after every pocket.'}</span>
          <span style={{ marginTop: 8, alignSelf: 'flex-end', display: 'flex', alignItems: 'center', gap: 2, fontSize: 13, fontWeight: 700 }}>See the details<I.Chevron size={14} /></span>
        </button>
        {mm.orphan.length > 0 &&         <button onClick={() => openSheet({ name: 'reconcile' })} className="hv-n200" style={{ height: 42, borderRadius: 999, border: 0, background: issues ? 'oklch(0.96 0.055 92)' : 'var(--color-neutral-100)', color: issues ? 'oklch(0.33 0.07 70)' : TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
          {issues ? `Money counted twice? (${issues})` : 'Money counted twice?'}
        </button>}
      </div>
      </> },
      ].filter(b => !(b.id === 'plan' && mode === 'month') && !(b.id === 'pockets' && d.settings.noPockets))} />
    </div>
  );
}

/** This month's spending by category, biggest first. */
function CatSpend({ d, c }: { d: Data; c: Ctx }) {
  const rows = expenseCats(d, c, 'month'), top = rows[0]?.sum ?? 0;
  if (!rows.length) return <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing spent yet this month.</div>;
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '6px 16px' }}>
      {rows.map((r, i) => (
        <div key={r.name} style={{ padding: '10px 0', borderBottom: i === rows.length - 1 ? 0 : `1px solid ${LINE}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15 }}><span style={{ fontWeight: 600 }}>{r.name}</span><b>{fmt(r.sum)}</b></div>
          <Bar pct={pctOf(r.sum, top)} h={6} track="var(--color-neutral-100)" fill="var(--brand)" />
        </div>
      ))}
    </div>
  );
}
