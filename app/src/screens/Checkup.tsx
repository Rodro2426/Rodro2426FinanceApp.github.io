// Account check-up (cuadre): optional, for when you feel your pockets and your money don't add up.
// 1. Your accounts against the bank. 2. Automatic checks. 3. Back to the plan if the pockets promise too much. 4. Done.
import { useState } from 'react';
import { useApp, leavePage, openSheet, setData, setUI, flash, getData } from '../lib/store';
import { LINE, RED, TEXT, ink, tint, vivid } from '../lib/constants';
import { ctxOf, fmt, livePockets, num } from '../lib/derive';
import { fixBalance } from '../lib/cards';
import { adjustBalance, adjustGap } from '../lib/adjust';
import { applyCut, findings, markOk, restOfMonthCut, type Finding } from '../lib/checkup';
import { leftovers, monthSummary, shortfallNow } from '../lib/plan';
import { applyOccurrence } from '../lib/schedule';
import { deleteTxn } from '../sheets/EditTxn';
import { MoneyInput } from '../ui/MoneyInput';
import { AcctBadge } from '../ui/bits';
import { SubPage } from './Reports';
import * as I from '../ui/icons';

const box = { background: 'var(--surface)', borderRadius: 24, padding: '6px 16px' } as const;
const btn = (primary: boolean) => ({ height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: primary ? 'var(--action)' : 'var(--color-neutral-100)', color: primary ? 'var(--action-ink)' : TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }) as const;
const bigBtn = { height: 54, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', marginTop: 6 } as const;

export default function CheckupPage() {
  const [step, setStep] = useState(1);
  const [log, setLog] = useState<string[]>([]);
  const did = (s: string) => setLog(l => [...l, s]);
  const back = () => (step > 1 && step < 4 ? setStep(step - 1) : leavePage());
  return (
    <SubPage title="Account check-up" back={back} step={step > 1 && step < 4} backLabel={step > 1 && step < 4 ? 'Back' : 'Close'} top={step < 4 && <div style={{ display: 'flex', gap: 6 }}>{[1, 2, 3].map(k => <div key={k} style={{ flex: 1, height: 6, borderRadius: 99, background: k <= step ? '#fff' : 'rgba(255,255,255,.25)' }} />)}</div>}>
      {step === 1 && <Accounts did={did} next={() => setStep(2)} />}
      {step === 2 && <Checks did={did} next={() => setStep(3)} />}
      {step === 3 && <BackOnTrack did={did} next={() => setStep(4)} />}
      {step === 4 && <Done log={log} />}
    </SubPage>
  );
}

function Intro({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '6px 4px 4px' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{`Step ${n} of 3`}</span>
      <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{title}</span>
      <span style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{sub}</span>
    </div>
  );
}

/* ---------------- 1. Accounts against the bank ---------------- */
function Accounts({ did, next }: { did: (s: string) => void; next: () => void }) {
  const { data: d } = useApp();
  const accts = d.accounts.filter(a => !a.notMine);
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [how, setHow] = useState<'log' | 'fix'>('log');
  const [pocket, setPocket] = useState('');
  const [okIds, setOkIds] = useState<string[]>([]);
  const a = accts.find(x => x.id === open), real = num(typed), gap = a && typed ? adjustGap(d, a.id, real) : 0;
  const save = () => {
    if (!a) return;
    const c = ctxOf(getData());
    if (Math.abs(gap) >= 0.005) {
      if (how === 'fix') setData(x => ({ accounts: x.accounts.map(y => (y.id === a.id ? fixBalance(y, real, c.today) : y)) }));
      else setData(x => adjustBalance(x, c, a.id, real, gap > 0 ? { pocket } : { income: true, note: "Income I didn't log" }) ?? {});
      const what = how === 'fix' ? `${a.name}: balance fixed to ${fmt(real)}` : gap > 0 ? `${a.name}: ${fmt(gap)} expense added` : `${a.name}: ${fmt(-gap)} income added`;
      did(what); flash(what);
    }
    setOkIds(l => [...l, a.id]); setOpen(null); setTyped('');
  };
  return <>
    <Intro n={1} title="What does your bank say?" sub="Open your bank's app and compare each account. If one is different, type what the bank shows." />
    <div style={box}>
      {accts.length === 0 && <div style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>You have no accounts yet.</div>}
      {accts.map((x, i) => {
        const card = x.type === 'card', isOpen = open === x.id, ok = okIds.includes(x.id);
        return (
          <div key={x.id} style={{ borderTop: i ? `1px solid ${LINE}` : 0, padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AcctBadge photo={x.photo} initial={x.name.trim().charAt(0).toUpperCase()} size={38} radius={12} bg={tint(x.hue)} color={ink(x.hue)} fs={15} bank={x.name} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <b style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</b>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{card ? `Pockets says you owe ${fmt(x.bal)}` : `Pockets says ${fmt(x.bal)}`}</span>
              </span>
              {ok ? <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 700, color: 'var(--safe-g-label)' }}><I.Check size={16} />OK</span>
                : !isOpen && <span style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => setOkIds(l => [...l, x.id])} style={{ ...btn(false), height: 36, padding: '0 12px', fontSize: 13 }}>Same</button>
                  <button onClick={() => { setOpen(x.id); setTyped(''); setHow('log'); setPocket(''); }} style={{ ...btn(true), height: 36, padding: '0 12px', fontSize: 13 }}>Different</button>
                </span>}
            </div>
            {isOpen && <>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{card ? 'What the bank says you owe' : 'What the bank says'}</span>
              <MoneyInput value={typed} onChange={setTyped} ariaLabel={card ? 'What the bank says you owe' : 'What the bank says'} autoFocus />
              {typed !== '' && Math.abs(gap) >= 0.005 && <>
                <span style={{ fontSize: 14, fontWeight: 700, color: gap > 0 ? RED : 'var(--safe-g-label)' }}>{gap > 0 ? `${fmt(gap)} went out that Pockets doesn't know about` : `${fmt(-gap)} came in that Pockets doesn't know about`}</span>
                {([['log', gap > 0 ? "An expense I didn't log" : "Income I didn't log", gap > 0 ? 'It comes out of a pocket, like any expense' : 'It counts as income this month'], ['fix', "I don't know, just fix the balance", 'No expense or income, only the number changes']] as const).map(([k, t, s]) => (
                  <button key={k} onClick={() => setHow(k)} style={{ textAlign: 'left', borderRadius: 16, padding: '11px 14px', border: `2px solid ${how === k ? 'var(--brand)' : 'transparent'}`, background: how === k ? 'var(--surface)' : 'var(--color-neutral-100)', color: TEXT, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <b style={{ fontSize: 15 }}>{t}</b><span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{s}</span>
                  </button>
                ))}
                {how === 'log' && gap > 0 && livePockets(d).length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {[{ id: '', name: 'No pocket', hue: -1 }, ...livePockets(d)].map(p => (
                    <button key={p.id} onClick={() => setPocket(p.id)} aria-pressed={pocket === p.id} className={pocket === p.id && p.hue >= 0 ? 'glow' : undefined} style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, backgroundColor: pocket === p.id ? (p.hue < 0 ? TEXT : vivid(p.hue)) : 'var(--color-neutral-100)', color: pocket === p.id ? (p.hue < 0 ? 'var(--on-text)' : ink(p.hue)) : TEXT }}>{p.name}</button>
                  ))}
                </div>}
              </>}
              {typed !== '' && Math.abs(gap) < 0.005 && <span style={{ fontSize: 14, color: 'var(--safe-g-label)', fontWeight: 700 }}>That's the same. All good.</span>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={save} disabled={typed === ''} style={{ ...btn(true), opacity: typed === '' ? 0.5 : 1 }}>Save</button>
                <button onClick={() => setOpen(null)} style={btn(false)}>Cancel</button>
              </div>
            </>}
          </div>
        );
      })}
    </div>
    <button onClick={next} style={bigBtn}>Next</button>
  </>;
}

/* ---------------- 2. Automatic checks ---------------- */
const PASSED: Record<string, string> = {
  dup: 'No expense saved twice', bill: 'Every bill that was due is marked', future: 'No expense dated in the future',
  noPocket: 'Every expense has a pocket that exists', big: 'No amount far bigger than usual', twice: 'No income counted twice', short: 'Your accounts cover your pockets'
};
function Checks({ did, next }: { did: (s: string) => void; next: () => void }) {
  const { data: d } = useApp();
  const c = ctxOf(d), list = findings(d, c);
  const exp = (id: string) => d.expenses.find(e => e.id === id);
  const fine = (f: Finding) => setData(x => markOk(x, f.id));
  const edit = (id: string) => openSheet({ name: 'txn', kind: 'expense', id });
  const card = (f: Finding) => {
    const e = exp(f.ids[0]), bill = f.kind === 'bill' ? d.bills.find(b => b.id === f.ids[0]) : undefined;
    let title = '', sub = '', actions: [string, () => void, boolean][] = [];
    switch (f.kind) {
      case 'dup': title = 'This expense may be saved twice'; sub = `${e?.note || 'Expense'} · ${fmt(f.amt)}, twice on the same day`;
        actions = [['Delete one', () => { if (deleteTxn('expense', f.ids[1])) did(`Deleted a repeated ${e?.note || 'expense'} (${fmt(f.amt)})`); }, true], ['Both are real', () => fine(f), false]]; break;
      case 'bill': title = `${bill?.name ?? 'A bill'} is overdue and not marked`; sub = `${fmt(f.amt)}. If you already paid it, mark it and it comes out of its account.`;
        actions = [['I paid it', () => { const x = getData(), b = x.bills.find(y => y.id === f.ids[0]); if (b) { setData(applyOccurrence(x, b, c.month, c.today)); did(`${b.name} marked as paid`); } }, true], ['Not yet', () => fine(f), false]]; break;
      case 'future': title = 'An expense has a date in the future'; sub = `${e?.note || 'Expense'} · ${fmt(f.amt)} · ${e?.date ?? ''}`;
        actions = [['Fix the date', () => edit(f.ids[0]), true], ["It's right", () => fine(f), false]]; break;
      case 'noPocket': title = 'An expense is in a pocket that no longer exists'; sub = `${e?.note || 'Expense'} · ${fmt(f.amt)}`;
        actions = [['Pick a pocket', () => edit(f.ids[0]), true], ["Leave it", () => fine(f), false]]; break;
      case 'big': title = 'Much bigger than usual. An extra zero?'; sub = `${e?.note || 'Expense'} · ${fmt(f.amt)}`;
        actions = [['Check it', () => edit(f.ids[0]), true], ["It's right", () => fine(f), false]]; break;
      case 'twice': title = 'Money may be counted twice'; sub = `${fmt(f.amt)} put into pockets from income that's missing or already in your monthly income.`;
        actions = [['Review', () => openSheet({ name: 'reconcile' }), true]]; break;
      case 'short': title = 'Your pockets promise more money than you have'; sub = `${fmt(f.amt)} short. You fix this in the next step.`; break;
    }
    const warn = f.kind === 'short';
    return (
      <div key={f.id} style={{ background: warn ? 'var(--warn-bg)' : 'var(--color-accent-100)', color: warn ? 'var(--warn-ink)' : 'var(--color-accent-900)', borderRadius: 20, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <b style={{ fontSize: 15 }}>{title}</b>
        <span style={{ fontSize: 13, lineHeight: 1.4 }}>{sub}</span>
        {actions.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{actions.map(([t, go, p]) => <button key={t} onClick={go} style={{ ...btn(p), height: 38, background: p ? 'var(--color-text)' : 'var(--surface)', color: p ? 'var(--on-text)' : TEXT }}>{t}</button>)}</div>}
      </div>
    );
  };
  const passed = Object.keys(PASSED).filter(k => !list.some(f => f.kind === k));
  return <>
    <Intro n={2} title="We checked everything for you" sub={list.length ? (list.length === 1 ? '1 thing needs a look. The rest is fine.' : `${list.length} things need a look. The rest is fine.`) : 'Nothing looks wrong.'} />
    {list.map(card)}
    {passed.length > 0 && <div style={box}>
      {passed.map((k, i) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0, fontSize: 14 }}><span style={{ color: 'var(--safe-g-label)', display: 'flex' }}><I.Check size={16} /></span>{PASSED[k]}</div>)}
    </div>}
    <button onClick={next} style={bigBtn}>Next</button>
  </>;
}

/* ---------------- 3. Back to the plan ---------------- */
function BackOnTrack({ did, next }: { did: (s: string) => void; next: () => void }) {
  const { data: d } = useApp();
  const c = ctxOf(d), short = shortfallNow(d, c), cut = restOfMonthCut(d, c), canCover = leftovers(d, c).length > 0;
  const name = (id: string) => d.pockets.find(p => p.id === id)?.name ?? '';
  if (!(short > 0)) return <>
    <Intro n={3} title="Your pockets add up" sub={`Your accounts hold enough for everything your pockets still promise this month, with ${fmt(Math.max(0, -monthSummary(d, c).real))} to spare.`} />
    <button onClick={next} style={bigBtn}>Finish</button>
  </>;
  const clean = () => { setData(x => applyCut(x, ctxOf(x)) ?? {}); did(`Pockets lowered by ${fmt(cut!.cut)} for the rest of the month`); next(); };
  return <>
    <Intro n={3} title={`${fmt(short)} short. Where does it come from?`} sub="Your pockets promise more than your accounts hold. Pick one way to make them match." />
    {canCover && <button onClick={() => openSheet({ name: 'cover' })} style={{ textAlign: 'left', background: 'var(--surface)', border: 0, borderRadius: 20, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4, cursor: 'pointer', color: TEXT, fontFamily: 'inherit' }}>
      <b style={{ fontSize: 15 }}>Use this week's leftovers</b>
      <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', lineHeight: 1.4 }}>Give up what's left in some pockets this week. You choose how much from each.</span>
    </button>}
    {cut && <div style={{ background: 'var(--surface)', borderRadius: 20, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <b style={{ fontSize: 15 }}>Start clean from today</b>
      <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', lineHeight: 1.4 }}>{`Every pocket gives up a fair part of what it has left until the end of the month, ${fmt(cut.cut)} in all. Next month is back to normal and nothing you spent is deleted.`}</span>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {Object.keys(cut.before).filter(id => cut.before[id] > 0).map((id, i) => (
          <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: i ? `1px solid ${LINE}` : 0, fontSize: 14 }}>
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name(id)}</span>
            <span style={{ color: 'var(--color-neutral-600)', textDecoration: 'line-through', whiteSpace: 'nowrap' }}>{fmt(cut.before[id])}</span>
            <b style={{ whiteSpace: 'nowrap' }}>{fmt(cut.after[id])}</b>
          </div>
        ))}
      </div>
      {cut.cut < short && <span style={{ fontSize: 13, lineHeight: 1.4, fontWeight: 600, color: 'var(--warn-ink)', background: 'var(--warn-bg)', borderRadius: 14, padding: '10px 12px' }}>{`Even with every pocket at zero you'd still be ${fmt(short - cut.cut)} short. Check your accounts in step 1, a card balance, or a bill you haven't paid yet.`}</span>}
      <button onClick={clean} style={{ ...btn(true), alignSelf: 'flex-start' }}>{`Lower my pockets by ${fmt(cut.cut)}`}</button>
    </div>}
    <button onClick={() => openSheet({ name: 'moneyCheck' })} style={{ ...btn(false), alignSelf: 'flex-start', background: 'transparent', padding: '0 4px', color: 'var(--brand)' }}>See the numbers in detail</button>
    <button onClick={next} style={{ ...bigBtn, background: 'var(--surface)', color: TEXT }}>Skip for now</button>
  </>;
}

/* ---------------- 4. Done ---------------- */
function Done({ log }: { log: string[] }) {
  const { data: d } = useApp();
  const c = ctxOf(d), short = shortfallNow(d, c), left = findings(d, c).filter(f => f.kind !== 'short').length;
  const allGood = !(short > 0) && left === 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'stretch' }}>
      <div style={{ background: allGood ? 'var(--safe-g-bg)' : 'var(--band)', borderRadius: 28, padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ width: 64, height: 64, borderRadius: 99, background: allGood ? 'var(--safe-g-label)' : '#fff', color: allGood ? 'var(--on-text)' : 'var(--band)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I.Check size={32} /></span>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: allGood ? 'var(--safe-g-amt)' : '#fff' }}>{allGood ? 'Everything adds up' : 'Almost there'}</span>
        <span style={{ fontSize: 15, lineHeight: 1.45, color: allGood ? 'var(--safe-g-label)' : '#fff' }}>{allGood ? 'Your accounts, your pockets and your bills say the same thing.' : short > 0 ? `Your pockets still promise ${fmt(short)} more than you have. You can come back to it any time.` : 'A few things were left to look at. You can come back to them any time.'}</span>
      </div>
      {log.length > 0 && <div style={box}>
        {log.map((s, i) => <div key={i} style={{ padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0, fontSize: 14 }}>{s}</div>)}
      </div>}
      <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Come back whenever something feels off: Settings › Account check-up. You don't need to do it every month.</span>
      <button onClick={() => setUI({ page: null })} style={bigBtn}>Done</button>
    </div>
  );
}
