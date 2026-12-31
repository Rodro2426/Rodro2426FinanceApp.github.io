// A savings goal: its page (what it has and where), and the sheet that sets money aside for it in a box (lib/goals.ts, lib/boxes.ts).
import { padText } from '../ui/AmountPad';
import { Fit } from '../ui/Fit';
import { useState, type ReactNode } from 'react';
import { useApp, closeSheet, flash, openSheet, setData } from '../lib/store';
import { LINE, RED, TEXT, glassOn, ink, tint, lively } from '../lib/constants';
import { ctxOf, fmt, initialOf, livePockets, num, pctOf, roundAmt, curSymbol, yearRate } from '../lib/derive';
import { infoOf } from '../lib/currency';
import { boxesOf, goalBoxes, inBoxes, takeFromGoal } from '../lib/boxes';
import { boxAccounts, goalCut, saveToGoal, setAsideIn } from '../lib/goals';
import { removeGoal } from '../lib/setAside';
import type { Account, Goal } from '../lib/types';
import { AcctBadge, Bar, BigAmount, FieldLabel, GhostDanger, PrimaryBtn } from '../ui/bits';
import * as I from '../ui/icons';
import { BoxFields } from './BoxSheets';
import { SheetFrame } from './Sheet';

const SUB = 'var(--color-neutral-700)';
const note = { margin: '10px 4px 0', fontSize: 13, lineHeight: 1.45, color: SUB } as const;
const plain = { height: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' } as const;

function Pick({ on, hue, title, sub, onClick }: { on: boolean; hue: number; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={on} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${on ? ink(hue) : 'var(--surface)'}`, background: on ? tint(hue) : 'var(--surface)', color: on ? ink(hue) : TEXT, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
      <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{title}</span>
      <span style={{ fontSize: 12, color: on ? 'inherit' : SUB, whiteSpace: 'nowrap' }}>{sub}</span>
    </button>
  );
}
const Row = ({ children }: { children: ReactNode }) => <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>{children}</div>;

/* ---------------- Set money aside ---------------- */
/** Which goal, how much, from which account and into which of its boxes (or a new one, made right here). */
export function SetAsideSheet({ goal, income, place, amt: amt0 }: { goal?: string; income?: string; place?: boolean; amt?: number }) {
  const { data: d } = useApp();
  const inc = d.incomes.find(x => x.id === income);
  const accts = boxAccounts(d), goals = goal ? d.goals.filter(g => g.id === goal) : d.goals.filter(g => g.saved < g.target);
  /** The box this goal already uses in an account; with none, you choose. No boxes at all: a new one. */
  const boxFor = (gid: string, aid: string) => goalBoxes(d, gid).find(x => x.box.box === aid)?.box.id ?? (boxesOf(d, aid).length ? '' : 'new');
  const [gid, setGid] = useState(goals[0]?.id ?? '');
  const g = d.goals.find(x => x.id === gid), loose = g ? roundAmt(Math.max(0, g.saved - inBoxes(d, g.id))) : 0;
  const [aid, setAid] = useState(() => {
    const used = goalBoxes(d, gid)[0]?.box.box;
    return accts.find(a => a.id === inc?.a)?.id ?? accts.find(a => a.id === used)?.id ?? [...accts].sort((x, y) => y.bal - x.bal)[0]?.id ?? '';
  });
  const a = accts.find(x => x.id === aid);
  const [amt, setAmt] = useState(place ? String(roundAmt(Math.min(loose, Math.max(0, a?.bal ?? 0))) || '') : amt0 ? String(amt0) : '');
  const [box, setBox] = useState(() => boxFor(gid, aid));
  const [name, setName] = useState(g?.name ?? ''), [rate, setRate] = useState('');
  if (!g || (place && !accts.length)) return <SheetFrame title="Savings goal"><span style={note}>{g ? 'Add a bank or savings account first: boxes live inside one.' : 'This goal was deleted.'}</span></SheetFrame>;

  const v = roundAmt(num(amt)), c = ctxOf(d), boxes = a ? boxesOf(d, a.id) : [];
  const tooMuch = !!a && v > a.bal + 0.004, overLoose = !!place && v > loose + 0.004;
  const ok = v > 0 && !tooMuch && !overLoose && (!accts.length || (!!a && !!box && (box !== 'new' || !!name.trim())));
  const cut = v > 0 && !place && livePockets(d).length ? goalCut(d, c, v) : null;
  const how = place ? 'Your goal already had this money. Now it also has its own place.'
    : !cut ? 'It stops counting as money you can spend.'
    : cut.fromPockets > 0 ? `Your pockets give up ${fmt(cut.fromPockets)} for the rest of the month, so you don't spend it.`
    : cut.short > 0 ? "Your pockets have nothing left to give up this month, so they'll promise more than you have."
    : 'It comes from money no pocket uses this month. Your pockets stay the same.';
  const pickGoal = (id: string) => { setGid(id); setBox(boxFor(id, aid)); setName(d.goals.find(x => x.id === id)?.name ?? ''); };
  const save = () => {
    if (!ok) return;
    setData(x => (a ? setAsideIn(x, ctxOf(x), { goal: g.id, amt: v, acct: a.id, box: box === 'new' ? { name, rate: num(rate) } : { id: box }, kept: place }) : saveToGoal(x, ctxOf(x), g.id, v)));
    closeSheet(); flash(`${fmt(v)} set aside for ${g.name}`);
  };
  const quick = inc ? ([[10, '10%'], [25, '25%'], [50, '50%'], [100, 'All of it']] as const).map(([p, label]) => ({ label, n: roundAmt(inc.amt * p / 100) }))
    : place ? [] : infoOf(d.settings.currency).quick.map(n => ({ label: `+${curSymbol()}${padText(String(n), undefined, false)}`, n }));
  return (
    <SheetFrame title={inc ? 'Save some of it?' : place ? 'Put it in a box' : 'Set money aside'}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {inc && <span style={{ ...note, margin: '0 4px' }}>{`${fmt(inc.amt)} arrived in ${d.accounts.find(x => x.id === inc.a)?.name ?? 'your account'}. You can set some aside for a goal now.`}</span>}
        {goals.length > 1 ? <><FieldLabel m="14px 4px 6px">Goal</FieldLabel>
          <Row>{goals.map(x => <Pick key={x.id} on={x.id === gid} hue={x.hue} title={x.name} sub={`${fmt(x.saved)} of ${fmt(x.target)}`} onClick={() => pickGoal(x.id)} />)}</Row></>
          : <span style={{ ...note, margin: inc ? '6px 4px 0' : '0 4px' }}>{`${g.name}: ${fmt(g.saved)} of ${fmt(g.target)}`}</span>}
        <BigAmount value={amt} onChange={setAmt} mt={14} title="How much?" />
        {quick.length > 0 && <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {quick.map(q => <button key={q.label} onClick={() => setAmt(String(q.n))} aria-pressed={v === q.n} style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: v === q.n ? TEXT : 'var(--color-neutral-200)', color: v === q.n ? 'var(--on-text)' : TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{q.label}</button>)}
        </div>}
        {accts.length > 0 && <>
          <FieldLabel>Which account does it come from?</FieldLabel>
          <Row>{accts.map(x => <Pick key={x.id} on={x.id === aid} hue={x.hue} title={x.name} sub={fmt(x.bal)} onClick={() => { setAid(x.id); setBox(boxFor(gid, x.id)); }} />)}</Row>
          {a && inc && inc.a !== a.id && !accts.some(x => x.id === inc.a) && <span style={note}>The account it arrived in can't have boxes, so pick a bank or savings account.</span>}
        </>}
        {a && <>
          <FieldLabel>{boxes.length ? `Which box in ${a.name}?` : `New box in ${a.name}`}</FieldLabel>
          {boxes.length > 0 && <Row>
            {boxes.map(b => <Pick key={b.id} on={b.id === box} hue={b.hue} title={b.name} sub={`${fmt(b.bal)} inside`} onClick={() => setBox(b.id)} />)}
            <Pick on={box === 'new'} hue={g.hue} title="New box" sub="Make one for this goal" onClick={() => setBox('new')} />
          </Row>}
          {!boxes.length && <span style={{ ...note, margin: '0 4px' }}>{`${a.name} has no boxes yet. This makes one to keep the money apart.`}</span>}
          {box === 'new' && <BoxFields name={name} setName={setName} rate={rate} setRate={setRate} />}
        </>}
        <span role={tooMuch || overLoose ? 'alert' : undefined} style={{ ...note, marginTop: 14, color: tooMuch || overLoose ? RED : SUB }}>
          {tooMuch ? `${a!.name} has ${fmt(a!.bal)}.` : overLoose ? `Only ${fmt(loose)} of this goal still needs a place.` : v > 0 ? how : 'How much are you setting aside?'}
        </span>
        <PrimaryBtn haptic onClick={save} disabled={!ok}>{v > 0 ? `Set aside ${fmt(v)}` : 'Set aside'}</PrimaryBtn>
        {inc && <GhostDanger onClick={closeSheet}>Not now</GhostDanger>}
      </div>
    </SheetFrame>
  );
}

/* ---------------- A goal's page ---------------- */
export function GoalSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const g = d.goals.find(x => x.id === id);
  const [out, setOut] = useState(false), [amt, setAmt] = useState(''), [confirmDel, setConfirmDel] = useState(false);
  if (!g) return null;
  const at = goalBoxes(d, id), loose = roundAmt(Math.max(0, g.saved - inBoxes(d, id))), v = roundAmt(num(amt)), tooMuch = v > roundAmt(g.saved) + 0.004, k = ink(g.hue);
  const parentOf = (b: Account) => d.accounts.find(a => a.id === b.box);
  const take = (spend: boolean) => {
    if (!(v > 0) || tooMuch) return;
    setData(x => takeFromGoal(x, id, v));
    if (spend) openSheet({ name: 'add', start: { amt: v, acct: at[0]?.box.box, note: g.name } });
    else { setOut(false); setAmt(''); }
    flash(`${fmt(v)} taken out of ${g.name}`);
  };
  const remove = () => {
    if (!confirmDel) return setConfirmDel(true);
    setData(x => removeGoal(x, id));
    closeSheet(); flash(`${g.name} deleted`);
  };
  const place = (badge: ReactNode, title: string, sub: string, n: number, last: boolean, go: () => void) => (
    <button key={title + sub} onClick={go} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', border: 0, borderBottom: last ? 0 : `1px solid ${LINE}`, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
      {badge}
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
        <span style={{ fontSize: 12, color: SUB }}>{sub}</span>
      </span>
      <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(n)}</span>
      <I.Chevron size={14} color="var(--color-neutral-400)" />
    </button>
  );
  return (
    <SheetFrame title={g.name}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="glow" style={{ ...lively(g.hue), color: k, borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Saved</span>
          <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.2 }}><Fit t={fmt(g.saved)} /></span>
          <div style={{ margin: '10px 0 8px' }}><Bar pct={pctOf(g.saved, g.target)} track={glassOn(g.hue)} fill={k} /></div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{`${Math.round(g.saved / g.target * 100)}% of ${fmt(g.target)}`}</span>
        </div>
        {g.saved > 0.004 && !out && <>
          <FieldLabel>Where it is</FieldLabel>
          <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
            {at.map((x, i) => place(<AcctBadge photo={x.box.photo} initial={initialOf(x.box.name)} size={38} radius={12} bg={tint(x.box.hue)} color={ink(x.box.hue)} fs={15} />, x.box.name, [parentOf(x.box) ? `Box in ${parentOf(x.box)!.name}` : 'Box', x.box.rate ? yearRate(x.box.rate) : ''].filter(Boolean).join(' · '), x.amt, i === at.length - 1 && !(loose > 0.004), () => openSheet({ name: 'acct', id: x.box.id })))}
            {loose > 0.004 && place(<span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 12, border: '2px dashed var(--color-neutral-300)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={16} /></span>, 'Not in a box yet', 'Tap to choose where it is', loose, true, () => openSheet({ name: 'setAside', goal: id, place: true }))}
          </div>
        </>}
        {out ? <>
          <BigAmount value={amt} onChange={setAmt} mt={14} title="Take out" />
          <span role={tooMuch ? 'alert' : undefined} style={{ ...note, color: tooMuch ? RED : SUB }}>{tooMuch ? `${g.name} has ${fmt(g.saved)}.` : 'It goes back to its account and you can spend it again.'}</span>
          <PrimaryBtn haptic onClick={() => take(false)} disabled={!(v > 0) || tooMuch}>Take it out</PrimaryBtn>
          <button onClick={() => take(true)} disabled={!(v > 0) || tooMuch} style={{ ...plain, marginTop: 8, opacity: !(v > 0) || tooMuch ? 0.45 : 1 }}>Take it out and add the expense</button>
          <GhostDanger onClick={() => { setOut(false); setAmt(''); }}>Cancel</GhostDanger>
        </> : <>
          <PrimaryBtn onClick={() => openSheet({ name: 'setAside', goal: id })}>Add money</PrimaryBtn>
          {g.saved > 0.004 && <button onClick={() => { setOut(true); setAmt(String(roundAmt(g.saved))); }} style={{ ...plain, marginTop: 8 }}>Take money out</button>}
          {confirmDel && at.length > 0 && <span style={note}>The money stays in its box, and stops being kept for this goal.</span>}
          <GhostDanger onClick={remove}>{confirmDel ? 'Tap again to delete' : 'Delete goal'}</GhostDanger>
        </>}
      </div>
    </SheetFrame>
  );
}

/** On an expense bigger than what its account has, when that account keeps goal money in boxes: it doesn't go through until the money comes out of a goal. */
export function GoalStop({ acct, need, goals }: { acct: Account; need: number; goals: { g: Goal; amt: number }[] }) {
  return (
    <div role="alert" style={{ marginTop: 14, background: 'var(--color-accent-100)', color: 'var(--color-accent-900)', borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 16, fontWeight: 800 }}>{`You're ${fmt(need)} over what you can spend`}</span>
      <span style={{ fontSize: 13, lineHeight: 1.45 }}>{`${acct.name} has ${fmt(Math.max(0, acct.bal))} to spend. The rest is set aside for your goals. Pay with another account, or take it out of a goal.`}</span>
      {goals.map(({ g, amt }) => <button key={g.id} onClick={() => setData(x => takeFromGoal(x, g.id, Math.min(need, amt), acct.id))} style={{ ...plain, height: 'auto', minHeight: 44, padding: '10px 14px', fontSize: 14 }}>{`Take ${fmt(Math.min(need, amt))} out of ${g.name}`}</button>)}
    </div>
  );
}
