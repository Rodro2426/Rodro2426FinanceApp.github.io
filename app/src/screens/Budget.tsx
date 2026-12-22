import { useState } from 'react';
import { ADJUST_NOTE } from '../lib/adjust';
import { ScreenBand } from '../ui/ScreenBand';
import { BandSeg, BandTop } from '../ui/BandTop';
import { EyeToggle } from '../ui/EyeToggle';
import { RollingMoney } from '../ui/RollingMoney';
import { useDesk } from '../ui/Desk';
import { salaryBills, withIncome } from '../lib/salary';
import { glyph } from '../ui/PocketIcons';
import { Blocks, type Block } from '../ui/Blocks';
import { useApp, openSheet, setData, setUI } from '../lib/store';
import { extraIncomes, monthSummary } from '../lib/plan';
import { LINE, RED, TEXT, glassOn, ink, mid, tint } from '../lib/constants';
import { allStats, ctxOf, curSymbol, fmt, isHalf, isMonthly, livePockets, monthPlanOf, num, pctOf } from '../lib/derive';
import { monthLabel, monthName, shortDate } from '../lib/dates';
import { Bar, Fill, SectionHead, Toggle } from '../ui/bits';
import { CoverBreakdown, FreeBreakdown } from '../ui/FreeCard';
import { freeMode, freeView } from '../lib/free';
import * as I from '../ui/icons';
import { AmountField, padText } from '../ui/AmountPad';

export default function Budget({ only }: { only?: string }) {
  const { data: d } = useApp(), desk = useDesk();
  const [view, setView] = useState<'income' | 'pockets' | 'free'>('income');
  const c = ctxOf(d), cur = curSymbol();
  const all = allStats(d, c), sum = monthSummary(d, c);
  const setOn = (id: string, on: boolean) => setData(x => ({ pockets: x.pockets.map(p => p.id === id ? { ...p, off: on ? undefined : true } : p) }));
  // One switch for all of them: with every pocket off the app counts the whole month instead (lib/free.ts freeMode).
  const onCount = d.pockets.filter(p => !p.off).length;
  const setAll = (on: boolean) => setData(x => ({ pockets: x.pockets.map(p => ({ ...p, off: on ? undefined : true })) }));
  const mode = freeMode(d, c), fv = mode === 'pockets' ? null : freeView(d, c), vac = d.settings.vacation, vacLater = vac && vac.from > c.today;
  const vacSub = vac?.paused && vac.to >= c.today ? 'Paused' : mode === 'trip' && vac ? `Until ${shortDate(vac.to)}` : vacLater && vac ? `Starts ${shortDate(vac.from)}` : null;
  const Month = monthName(c.month).replace(/^./, x => x.toUpperCase());
  const pill = { height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 14px' } as const;

  const blocks: Block[] = [
        { id: 'income', name: 'Income', desc: 'Your monthly income', node: <>
      <div data-tour="income" style={{ background: 'var(--surface)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>Monthly income</span>
        <AmountField value={d.incomeStr} onChange={v => setData(x => withIncome(x, v))} ariaLabel="Monthly income" title="Monthly income" symbol={cur}
          style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'baseline', fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--color-text)' }}>
          <span>{cur}</span><span style={{ textDecoration: 'underline dotted', textDecorationColor: 'var(--color-neutral-400)', textDecorationThickness: 2, textUnderlineOffset: 8 }}>{padText(d.incomeStr)}</span>
        </AmountField>
        <IncomeRows />
      </div>
      </> },
        ...(fv ? [{ id: 'free', name: 'Without pockets', desc: "What's free this month", node: <>
      <SectionHead title={fv.kind === 'trip' ? `On vacation until ${shortDate(fv.to)}` : `${monthName(c.month).replace(/^./, x => x.toUpperCase())} without pockets`} right={fv.kind === 'trip' ? 'Change' : undefined} onRight={() => openSheet({ name: 'vacation' })} />
      <FreeBreakdown v={fv} />
      </> }] : []),
        { id: 'pockets', name: 'Your pockets', desc: 'How your income is split, and each pocket', node: <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 4px 0' }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Your pockets</span>
        {d.pockets.length > 1 && <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>All pockets<Toggle on={onCount > 0} onChange={setAll} label="All pockets: on" /></span>}
      </div>
      {/* The month at a glance: how much of the income the pockets take (a bar in their colours), and the month plan. */}
      {d.pockets.length > 0 && <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{`${Month} in pockets`}</span>
          <span style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}>
            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(sum.plan)}</span>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{`of ${fmt(sum.income)}`}</span>
          </span>
        </div>
        <div aria-hidden="true" style={{ display: 'flex', gap: 3, height: 12 }}>
          {livePockets(d).map(p => { const v = monthPlanOf(p, c); return v > 0 ? <span key={p.id} style={{ flexGrow: v, flexBasis: 0, minWidth: 6, background: mid(p.hue), borderRadius: 6 }} /> : null; })}
          {sum.planGap > 0.5 && <span style={{ flexGrow: sum.planGap, flexBasis: 0, minWidth: 6, background: 'var(--color-neutral-200)', borderRadius: 6 }} />}
        </div>
        <span style={{ fontSize: 13, color: sum.planGap < -0.5 ? RED : 'var(--color-neutral-700)' }}>{sum.planGap < -0.5 ? `Over your income by ${fmt(-sum.planGap)} a month` : `Not in a pocket: ${fmt(Math.max(0, sum.planGap))}`}</span>
        <button onClick={() => setUI({ monthChange: 'manual' })} className="hv-acc600" style={{ height: 50, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Calendar size={18} />New month plan
        </button>
      </div>}
      {/* One tile per pocket: tap anywhere on it (the amount too) to edit it in the pocket window; the switch keeps its own tap. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
        {all.map(s => {
          const p = d.pockets.find(x => x.id === s.id)!, edit = () => openSheet({ name: 'editPocket', id: s.id });
          return (
            <div key={s.id} onClick={edit} className="pk-tile" style={{ ['--pt' as string]: tint(s.hue), ['--pi' as string]: ink(s.hue), ['--pg' as string]: glassOn(s.hue), borderRadius: 22, padding: 14, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, cursor: 'pointer', opacity: p.off ? 0.55 : 1, transition: 'opacity .2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                <button aria-label="Edit pocket" style={{ width: 40, height: 40, borderRadius: 999, border: 0, padding: 0, cursor: 'pointer', backgroundColor: 'var(--pk-icon)', position: 'relative', overflow: 'hidden', color: ink(s.hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 17, flex: 'none' }}>{glyph(s.initial)}<Fill src={s.photoBg} /></button>
                <span onClick={e => e.stopPropagation()} style={{ display: 'flex' }}><Toggle on={!p.off} onChange={on => setOn(s.id, on)} label={`${p.name}: on`} /></span>
              </div>
              <button style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left', fontSize: 14, fontWeight: 600, color: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer', font: 'inherit' }}>{p.name}</button>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fmt(num(p.weeklyStr))}</span>
              <span style={{ fontSize: 12, opacity: 0.8 }}>{p.off ? 'Off' : isMonthly(p) ? 'per month' : isHalf(p) ? 'every 15 days' : 'per week'}</span>
            </div>
          );
        })}
        <button data-tour="add-pocket" onClick={() => openSheet({ name: 'editPocket', id: null })} className="hv-white" style={{ minHeight: 140, borderRadius: 22, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span style={{ width: 36, height: 36, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)' }}><I.Plus size={18} /></span>
          Add pocket
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: d.pockets.length ? '1fr 1fr' : '1fr', gap: 8 }}>
        {d.pockets.length > 0 && <button onClick={() => setUI({ page: `pockets:${d.pockets[0].id}` })} className="hv-white" style={pill}>
          <span style={{ fontSize: 18, display: 'flex' }}>{glyph('pk:list')}</span>Manage
        </button>}
        <button onClick={() => openSheet({ name: 'vacation' })} className="hv-white" style={pill}>
          <span style={{ fontSize: 18, display: 'flex' }}>{glyph('pk:beach')}</span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.15 }}>Vacation{vacSub && <small style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{vacSub}</small>}</span>
        </button>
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
          <div key={g.id} onClick={() => openSheet({ name: 'goal', id: g.id })} style={{ background: tint(g.hue), borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 4, cursor: 'pointer' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <button style={{ padding: 0, border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 17, fontWeight: 700, color: k }}>{g.name}</button>
              <span style={{ fontSize: 13, fontWeight: 700, color: k }}>{Math.round(g.saved / g.target * 100)}%</span>
            </div>
            <span style={{ fontSize: 13, color: k }}>{fmt(g.saved)} of {fmt(g.target)}</span>
            <div style={{ marginTop: 8 }}><Bar pct={pctOf(g.saved, g.target)} track={glassOn(g.hue)} fill={k} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 10 }}>
              <span style={{ fontSize: 12, color: k }}>{rem <= 0 ? 'Goal reached' : `${fmt(rem / g.months)}/mo to finish in ${g.months} months`}</span>
              <button onClick={e => { e.stopPropagation(); openSheet({ name: 'setAside', goal: g.id }); }} className="hv-w75" style={{ height: 36, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--surface)', color: k, fontSize: 15, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>Add money</button>
            </div>
          </div>
        );
      })}
      <button onClick={() => openSheet({ name: 'newGoal' })} className="hv-white" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-400)', background: 'transparent', color: 'var(--color-text)', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I.Plus size={18} />
        Add savings goal
      </button>
      </> },
      ].filter(b => !(b.id === 'cover' && mode !== 'pockets'));
  // Another screen shows just this one block (added from the block store).
  if (only) return <>{blocks.find(b => b.id === only)?.node}</>;

  const pays = salaryBills(d), over = sum.planGap < -0.5, different = !!d.monthIncome?.[c.month] && d.monthIncome[c.month].amt !== num(d.incomeStr);
  const top = view === 'income' ? { l: 'Monthly income', a: num(d.incomeStr), s: 'Tap the number to change it', w: 'income' }
    : view === 'pockets' ? { l: 'Shared out in pockets', a: sum.plan, s: `of ${fmt(sum.income)}`, w: 'in pockets' }
    : { l: over ? 'Over your income' : 'Not in a pocket', a: Math.abs(sum.planGap), s: over ? 'You shared out more than comes in' : 'Free to share out', w: over ? 'over' : 'free' };

  return (
    <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ScreenBand tab="budget" meter={{ f: over ? 1 : sum.income > 0 ? sum.plan / sum.income : 0, tone: over ? 'bad' : 'ok' }} pill={{ value: fmt(top.a), word: top.w }} />
      <div style={{ padding: '4px 4px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span className="band-title"><small>{monthLabel(c.month)}</small>Budget</span>
        {!desk && <EyeToggle size={44} />}
      </div>
      {!desk && <BandTop label={top.l} sub={top.s} tour="income"
        nav={<BandSeg label="What to show" value={view} onChange={setView} options={[['income', 'Income'], ['pockets', 'In pockets'], ['free', 'Free']]} />}
        amount={view === 'income' ? <AmountField value={d.incomeStr} onChange={v => setData(x => withIncome(x, v))} ariaLabel="Monthly income" title="Monthly income" symbol={cur} style={{ color: '#fff' }}>
          {cur}<span style={{ textDecoration: 'underline dotted', textDecorationColor: 'rgba(255,255,255,.5)', textDecorationThickness: 2, textUnderlineOffset: 7 }}>{padText(d.incomeStr)}</span>
        </AmountField> : <RollingMoney value={top.a} chip={false} />}
        tiles={[{ label: 'Salary', value: pays.length ? pays.length === 2 ? `Days ${pays[0].dueDay} and ${pays[1].dueDay}` : `Day ${pays.map(b => b.dueDay).join(', ')}` : 'Add it', onClick: () => openSheet({ name: 'schedule', id: pays[0]?.id ?? null }) },
          { label: 'This month', value: different ? fmt(d.monthIncome![c.month].amt) : 'was different', onClick: () => openSheet({ name: 'incomeMonth' }) }]} />}
      {!desk && sum.extra > 0 && <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 20px' }}><IncomeRows extrasOnly /></div>}
      <Blocks page="budget" title="Budget" blocks={desk ? blocks : blocks.filter(b => b.id !== 'income')} />
    </div>
  );
}

/** This month's spending by category, biggest first. */

/**
 * Under the monthly income: a bar of salary against extra income (when there is some), then rows to tap:
 * the salary (payday and account), the month's extra income (opens a list) and "This month was different".
 */
function IncomeRows({ extrasOnly }: { /** The phone's band already shows the salary and the month. */ extrasOnly?: boolean }) {
  const { data: d } = useApp(), c = ctxOf(d), sum = monthSummary(d, c), extras = extraIncomes(d, c), pays = salaryBills(d);
  const [open, setOpen] = useState(false);
  const thisMonth = d.monthIncome?.[c.month], income = num(d.incomeStr), Month = monthName(c.month).replace(/^./, x => x.toUpperCase());
  const salary = Math.max(0, sum.income - sum.extra), share = sum.income > 0 ? salary / sum.income : 1;
  const acct = pays.length ? d.accounts.find(a => a.id === pays[0].acct)?.name ?? 'your account' : '';
  const row = { font: 'inherit', width: '100%', border: 0, background: 'transparent', padding: '13px 0', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', color: TEXT, cursor: 'pointer' } as const;
  const sub = { fontSize: 13, color: 'var(--color-neutral-700)' } as const;
  const chev = <I.Chevron size={16} style={{ color: 'var(--color-neutral-500)', flex: 'none', transform: open ? 'rotate(90deg)' : undefined }} />;
  return <>
    {sum.extra > 0 && !extrasOnly && <>
      <div role="img" aria-label={`Salary ${Math.round(share * 100)}%, extra ${100 - Math.round(share * 100)}%`} style={{ display: 'flex', gap: 3, height: 10, marginTop: 10 }}>
        {salary > 0 && <span style={{ width: `${share * 100}%`, borderRadius: 999, background: 'var(--action)' }} />}
        <span style={{ flex: 1, borderRadius: 999, background: 'var(--ok-ink)' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13, fontWeight: 600, marginTop: 2 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--action)' }} />{`Salary ${fmt(salary)}`}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--ok-ink)' }} />{`Extra ${fmt(sum.extra)}`}</span>
      </div>
    </>}
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: extrasOnly ? 0 : 8, borderTop: extrasOnly ? 0 : `1px solid ${LINE}` }}>
      {!extrasOnly && pays.length > 0 && <button onClick={() => openSheet({ name: 'schedule', id: pays[0].id })} style={{ ...row, borderBottom: `1px solid ${LINE}` }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>Salary</span><span style={sub}>{`Arrives in ${acct} on day ${pays.map(b => b.dueDay).join(' and ')}`}</span></span>
        <I.Chevron size={16} style={{ color: 'var(--color-neutral-500)', flex: 'none' }} />
      </button>}
      {sum.extra > 0 && <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ ...row, borderBottom: extrasOnly ? 0 : `1px solid ${LINE}` }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>{`Extra in ${monthName(c.month)}`}</span><span style={sub}>{extras.length === 1 ? '1 entry' : `${extras.length} entries`}</span></span>
        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ok-ink)', whiteSpace: 'nowrap' }}>{`+${fmt(sum.extra)}`}</span>
        {chev}
      </button>}
      {open && extras.map(t => <button key={t.id} onClick={() => openSheet({ name: 'txn', kind: 'income', id: t.id })} style={{ ...row, padding: '9px 0 9px 12px', borderBottom: `1px solid ${LINE}` }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} translate={t.note === ADJUST_NOTE ? undefined : 'no'}>{t.note || 'Income'}</span>
        <span style={{ ...sub, whiteSpace: 'nowrap' }}>{shortDate(t.date)}</span>
        <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmt(t.amt)}</span>
      </button>)}
      {!extrasOnly && <button onClick={() => openSheet({ name: 'incomeMonth' })} style={row}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>This month was different</span>{thisMonth && thisMonth.amt !== income && <span style={sub}>{`${Month}: ${fmt(thisMonth.amt)} came in (normally ${fmt(income)})`}</span>}</span>
        <I.Chevron size={16} style={{ color: 'var(--color-neutral-500)', flex: 'none' }} />
      </button>}
    </div>
  </>;
}
