import { ScreenBand } from '../ui/ScreenBand';
import { salaryBills, withIncome } from '../lib/salary';
import { glyph } from '../ui/PocketIcons';
import { Blocks } from '../ui/Blocks';
import { useApp, openSheet, setData, setUI } from '../lib/store';
import { extraIncomes, monthSummary } from '../lib/plan';
import { LINE, TEXT, glassOn, ink, tint } from '../lib/constants';
import { allStats, ctxOf, curSymbol, fmt, isHalf, isMonthly, monthPlanOf, num, pctOf, periodsInMonth, weeksText } from '../lib/derive';
import { monthLabel, monthName, shortDate } from '../lib/dates';
import { Bar, Fill, SectionHead, Toggle } from '../ui/bits';
import { CoverBreakdown, FreeBreakdown } from '../ui/FreeCard';
import { freeMode, freeView } from '../lib/free';
import { expenseCats } from '../lib/reports';
import type { Data } from '../lib/types';
import type { Ctx } from '../lib/dates';
import * as I from '../ui/icons';
import { MoneyInput } from '../ui/MoneyInput';

export default function Budget() {
  const { data: d } = useApp();
  // The month's weeks: its days ÷ 7 (30 days ≈ 4.29), the same count the plan uses.
  const c = ctxOf(d), weeks = periodsInMonth({}, c.month), cur = curSymbol();
  const income = num(d.incomeStr), pays = salaryBills(d), thisMonth = d.monthIncome?.[c.month];
  const all = allStats(d, c);
  const sum = monthSummary(d, c), extras = extraIncomes(d, c);
  // Editing the typed income when this month already has extra income: ask whether it's already in there.
  const setPocket = (id: string, patch: { name?: string; weeklyStr?: string }) => setData(x => ({ pockets: x.pockets.map(p => p.id === id ? { ...p, ...patch } : p) }));
  const setOn = (id: string, on: boolean) => setData(x => ({ pockets: x.pockets.map(p => p.id === id ? { ...p, off: on ? undefined : true } : p) }));
  // One switch for all of them: with every pocket off the app counts the whole month instead (lib/free.ts freeMode).
  const onCount = d.pockets.filter(p => !p.off).length;
  const setAll = (on: boolean) => setData(x => ({ pockets: x.pockets.map(p => ({ ...p, off: on ? undefined : true })) }));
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
        {d.pockets.length > 1 && <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '10px 10px 10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)', color: 'var(--color-text)' }}><I.Pocket size={20} /></span>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>All pockets</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{onCount ? `${onCount} of ${d.pockets.length} on` : 'All off: Home counts the whole month'}</span>
          </div>
          <Toggle on={onCount > 0} onChange={setAll} label="All pockets: on" />
        </div>}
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
        { id: 'cover', name: 'Your month with pockets', desc: 'What you have, what goes out and what your pockets still spend', node: <>
      <SectionHead title={`${monthName(c.month).replace(/^./, x => x.toUpperCase())} with your pockets`} muted />
      <CoverBreakdown />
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
      ].filter(b => !(b.id === 'cover' && mode !== 'pockets'))} />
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
