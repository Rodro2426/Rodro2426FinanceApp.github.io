// Adjust balance: type what the account really has, and the difference is saved as a transaction.
import { PocketSquares } from '../ui/PickSquares';
import { useState } from 'react';
import { useApp, setData, openSheet, flash } from '../lib/store';
import { liveStats, ctxOf, fmt, fmtAcct, fmtIn, num, roundAmt, symbolIn } from '../lib/derive';
import { inCur, ownCur } from '../lib/acctCur';
import { adjustBalance, adjustGap } from '../lib/adjust';
import { BigAmount, FieldLabel, PrimaryBtn, Toggle, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';

export function AdjustSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const a = d.accounts.find(x => x.id === id);
  const [real, setReal] = useState(a ? String(a.fx ? Math.round(a.fx.bal * 100) / 100 : roundAmt(a.bal)) : '');
  const [pocket, setPocket] = useState('');
  const [toPockets, setToPockets] = useState(false);
  const [note, setNote] = useState('');
  if (!a) return <SheetFrame title="Adjust balance"><span style={{ fontSize: 15 }}>This account was deleted.</span></SheetFrame>;
  const card = a.type === 'card', typed = real.trim() !== '', cur = ownCur(d, a), v = roundAmt(num(real) * (cur ? a.fx!.rate : 1));
  const gap = typed && !(cur && num(real) === Math.round(a.fx!.bal * 100) / 100) ? adjustGap(d, id, v) : 0, spent = gap > 0.004, got = gap < -0.004;
  const pockets = liveStats(d, c);
  const save = () => {
    const opts = a.notMine ? { note } : { pocket, toPockets, note };
    if (!adjustBalance(d, c, id, v, opts)) return;
    setData(x => {
      const p = adjustBalance(x, ctxOf(x), id, v, opts) ?? {};
      // In its own currency it ends exactly at what was typed.
      const was = x.accounts.find(y => y.id === id)?.fx?.bal ?? 0;
      const mark = <T extends { id: string },>(now: T[] | undefined, old: T[]) => now?.map(t => (old.some(y => y.id === t.id) ? t : { ...t, own: { [id]: Math.abs(num(real) - was) } }));
      return cur && p.accounts ? { ...p, ...(p.expenses ? { expenses: mark(p.expenses, x.expenses) } : {}), ...(p.incomes ? { incomes: mark(p.incomes, x.incomes) } : {}), accounts: p.accounts.map(y => (y.id === id ? inCur(x, y, cur, { ...y.fx!, bal: num(real) }) : y)) } : p;
    });
    openSheet({ name: 'acct', id });
    flash(spent ? `${a.name} adjusted: ${fmt(gap)} counted as spent` : `${a.name} adjusted: ${fmt(-gap)} counted as income`);
  };
  const tone = spent ? { bg: 'var(--warn-bg)', ink: 'var(--warn-ink)' } : { bg: 'var(--ok-bg)', ink: 'var(--ok-ink)' };
  return (
    <SheetFrame title="Adjust balance">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{card ? `Type what ${a.name} really owes now. Pockets has ${fmtAcct(a)}.` : `Type what ${a.name} really has now. Pockets has ${fmtAcct(a)}.`}</span>
        <BigAmount value={real} onChange={setReal} mt={10} {...(cur ? { code: cur, symbol: symbolIn(cur) } : {})} />
        {(spent || got) && (
          <div style={{ marginTop: 12, background: tone.bg, color: tone.ink, borderRadius: 24, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{spent ? 'Counts as spent' : 'Counts as money you got'}</span>
            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmt(Math.abs(gap))}</span>
            <span style={{ fontSize: 12, lineHeight: 1.4 }}>{spent ? 'Saved as an expense dated today, so your spending and your pockets stay true.' : 'Saved as an income dated today.'}</span>
          </div>
        )}
        {a.notMine && (spent || got) && <span style={{ margin: '10px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>This account isn't yours, so the difference is saved in its history but doesn't count in your spending or your pockets.</span>}
        {spent && !a.notMine && <>
          <FieldLabel>Take it from a pocket</FieldLabel>
          <PocketSquares d={d} at={ctxOf(d)} value={pocket} onChange={setPocket} />
          <span style={{ margin: '8px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{pocket ? `${pockets.find(x => x.id === pocket)?.name} will have ${fmt(gap)} less left.` : 'With no pocket it still counts as spent this month, but no pocket goes down.'}</span>
        </>}
        {got && !a.notMine && (
          <div style={{ marginTop: 12, background: 'var(--surface)', borderRadius: 24, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Share it into my pockets</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{toPockets ? 'Split between your pockets for this week, by their budgets.' : 'Off: it stays in the account as extra money.'}</span>
            </span>
            <Toggle on={toPockets} onChange={setToPockets} label="Share it into my pockets" />
          </div>
        )}
        {(spent || got) && <>
          <FieldLabel>Note (optional)</FieldLabel>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="Balance adjustment" aria-label="Note" style={textInput} />
        </>}
        <PrimaryBtn haptic onClick={save} disabled={!spent && !got}>{spent || got ? `Set ${a.name} to ${cur ? fmtIn(num(real), cur, true) : fmt(v)}` : 'Type the real balance'}</PrimaryBtn>
        <button onClick={() => openSheet({ name: 'editAcct', id })} style={{ marginTop: 10, border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: 8 }}>Only fix the number, with no transaction</button>
      </div>
    </SheetFrame>
  );
}
