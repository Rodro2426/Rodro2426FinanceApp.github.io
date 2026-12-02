import { useState } from 'react';
import { useApp, setData, closeSheet, flash } from '../lib/store';
import { addDays, daysBetween, shortDate, todayISO } from '../lib/dates';
import { fmt, num, roundAmt } from '../lib/derive';
import { FieldLabel, GhostDanger, SmallAmount, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';

/** Vacation mode: a budget until a date. While it runs, Home counts down that budget and pockets rest (lib/free.ts). */
export function VacationSheet() {
  const { data: d } = useApp();
  const today = todayISO(), cur = d.settings.vacation;
  const [amt, setAmt] = useState(cur ? String(cur.amt) : '');
  const [from, setFrom] = useState(cur?.from ?? today);
  const [to, setTo] = useState(cur?.to ?? addDays(today, 14));
  const v = num(amt), days = daysBetween(from, to) + 1;
  const cant = !(v > 0) || days < 1;
  const save = () => {
    if (cant) return;
    setData(x => ({ settings: { ...x.settings, vacation: { amt: roundAmt(v), from, to } } }));
    closeSheet(); flash(from <= today ? 'Enjoy your vacation' : `Vacation saved for ${shortDate(from)}`);
  };
  const end = () => { setData(x => ({ settings: { ...x.settings, vacation: undefined } })); closeSheet(); flash('Vacation ended'); };
  return (
    <SheetFrame title="Vacation mode" action={{ label: cur ? 'Save' : 'Start', onClick: save, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Your pockets rest while you're away. Home shows what's left of this budget and how much you can spend each day.</span>
        <FieldLabel m="14px 4px 6px">Budget for the vacation</FieldLabel>
        <SmallAmount value={amt} onChange={setAmt} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>From</span>
            <input type="date" value={from} onChange={e => setFrom(e.target.value || today)} style={{ ...textInput, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Until</span>
            <input type="date" value={to} min={from} onChange={e => setTo(e.target.value || from)} style={{ ...textInput, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />
          </label>
        </div>
        <span style={{ margin: '10px 4px 0', fontSize: 13, color: days < 1 ? 'var(--color-accent-700)' : 'var(--color-neutral-700)' }}>
          {days < 1 ? 'The last day must be after the first.' : v > 0 ? `${days === 1 ? '1 day' : `${days} days`}: about ${fmt(v / days)} a day.` : 'How much do you want to spend?'}
        </span>
        {cur && <GhostDanger onClick={end}>End vacation</GhostDanger>}
      </div>
    </SheetFrame>
  );
}
