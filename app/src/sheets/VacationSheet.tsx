import { useEffect, useState, type CSSProperties } from 'react';
import { useApp, setData, closeSheet, flash } from '../lib/store';
import { addDays, daysBetween, monthName, shortDate, todayISO } from '../lib/dates';
import { ctxOf, curCode, curInfo, curSymbol, fmt, fmtIn, num, roundAmt, sliderStep } from '../lib/derive';
import { CURRENCIES, CURRENCY_LIST, unitsOf, type CurrencyCode } from '../lib/currency';
import { monthRoom } from '../lib/free';
import { latestRate } from '../lib/trm';
import { perUsd, refreshUsdRate } from '../lib/invest';
import { TEXT } from '../lib/constants';
import { FieldLabel, GhostDanger, textInput } from '../ui/bits';
import { AmountField, padText } from '../ui/AmountPad';
import { SheetFrame } from './Sheet';

/**
 * Vacation mode: a budget until a date. While it runs, Home counts down that budget and pockets rest (lib/free.ts).
 * It starts at what you have left for the month (after what you owe); lowering it shows what you'd save. A trip abroad
 * can be planned in its own currency: the budget is kept in yours (`amt`), with the currency and rate to show it back.
 */
export function VacationSheet() {
  const roundIn = (n: number, k: string) => Math.round(n * unitsOf(k)) / unitsOf(k); // cents only where the currency has them
  const { data: d } = useApp();
  const today = todayISO(), cur = d.settings.vacation, c = ctxOf(d), app = curCode();
  const room = Math.max(0, monthRoom(d, c).available);
  // One unit of a currency in yours: today's rate through the dollar (the TRM for pesos).
  // Kept as shown (whole, or 2 decimals when small) and typed with your currency's separators ("4.348" or "4,35").
  const roundRate = (r: number) => (r >= 100 ? Math.round(r) : Math.round(r * 100) / 100);
  const liveRate = (k: string) => (k === app ? 1 : roundRate(latestRate(d) / perUsd(d.investments, k)));
  const showRate = (r: number) => String(r).replace('.', curInfo().dec);
  const readRate = (s: string) => num(curInfo().group === '.' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''));
  const [code, setCode] = useState<string>(cur?.cur && cur.rate ? cur.cur : app);
  const abroad = code !== app;
  const [rateStr, setRateStr] = useState<string | null>(cur?.cur && cur.rate ? showRate(cur.rate) : null);
  const rate = abroad ? (rateStr === null ? liveRate(code) : readRate(rateStr)) : 1;
  const [amt, setAmt] = useState(cur ? String(cur.cur && cur.rate ? roundIn(cur.amt / cur.rate, cur.cur) : cur.amt) : room > 0 ? String(roundAmt(room)) : '');
  const [from, setFrom] = useState(cur?.from ?? today);
  const [to, setTo] = useState(cur?.to ?? addDays(today, 14));
  useEffect(() => { if (abroad) void refreshUsdRate(false, code); }, [abroad, code]);
  const v = num(amt), inYours = abroad ? roundAmt(v * rate) : v, days = daysBetween(from, to) + 1;
  const left = room - inYours;
  // The slider goes up to all you have left this month, in the trip's currency.
  const top = Math.max(abroad ? Math.round(room / Math.max(rate, 1e-9)) : room, v, 1);
  const stepAmt = sliderStep(code);
  const cant = !(v > 0) || days < 1 || !(rate > 0);
  // Changing the currency keeps the same money.
  const pick = (k: string) => { if (k === code) return; setAmt(v > 0 ? String(k === app ? roundAmt(inYours) : roundIn(inYours / liveRate(k), k)) : ''); setCode(k); setRateStr(null); };
  const save = () => {
    if (cant) return;
    // A pause stays with the same trip (same first day).
    const keep = cur && cur.from === from ? { paused: cur.paused, pauses: cur.pauses } : {};
    setData(x => ({ settings: { ...x.settings, vacation: { ...keep, amt: roundAmt(inYours), from, to, ...(abroad ? { cur: code, rate } : {}) } } }));
    closeSheet(); flash(from <= today ? 'Enjoy your vacation' : `Vacation saved for ${shortDate(from)}`);
  };
  // Paused: your pockets are back (Home counts with them) until you resume. On resuming, the paused days are kept so
  // what you spent then isn't taken from the vacation. shortcut: a pause and resume on the same day keeps nothing aside.
  const running = !!cur && cur.from <= today && today <= cur.to;
  const pause = () => { setData(x => ({ settings: { ...x.settings, vacation: x.settings.vacation && { ...x.settings.vacation, paused: today } } })); closeSheet(); flash('Vacation paused'); };
  const resume = () => {
    setData(x => {
      const v = x.settings.vacation; if (!v) return {};
      const upTo = addDays(today, -1), pauses = v.paused && v.paused <= upTo ? [...(v.pauses ?? []), [v.paused, upTo] as [string, string]] : v.pauses;
      return { settings: { ...x.settings, vacation: { ...v, paused: undefined, pauses } } };
    });
    closeSheet(); flash('Vacation resumed');
  };
  const end = () => { setData(x => ({ settings: { ...x.settings, vacation: undefined } })); closeSheet(); flash('Vacation ended'); };
  const card: CSSProperties = { background: 'var(--surface)', borderRadius: 24, padding: 16, marginTop: 8 };
  const note: CSSProperties = { display: 'block', fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' };
  const info = CURRENCIES[code as CurrencyCode] ?? CURRENCIES.COP, sym = abroad && info.symbol === '$' && code === 'USD' ? 'US$' : info.symbol;
  return (
    <SheetFrame title="Vacation mode" action={{ label: cur ? 'Save' : 'Start', onClick: save, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ ...note, margin: '0 4px 4px', fontSize: 14 }}>Your pockets rest while you're away. Home shows what's left of this budget and how much you can spend each day.</span>
        {cur?.paused && running && <span style={{ margin: '8px 0 0', padding: '12px 14px', borderRadius: 16, background: 'var(--color-neutral-100)', fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>{`Paused since ${shortDate(cur.paused)}. Your pockets are back until you resume it.`}</span>}
        <FieldLabel m="14px 4px 6px">Currency of the trip</FieldLabel>
        <select value={code} onChange={e => pick(e.target.value)} aria-label="Currency of the trip" style={{ ...textInput, fontWeight: 600, minHeight: 52 }}>
          {[app, ...CURRENCY_LIST.filter(k => k !== app)].map(k => <option key={k} value={k}>{k === app ? `${CURRENCIES[k as CurrencyCode].flag} ${k} · Your currency` : `${CURRENCIES[k as CurrencyCode].flag} ${k} · ${CURRENCIES[k as CurrencyCode].name}`}</option>)}
        </select>
        {abroad && <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{`1 ${code} =`}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface-solid)', borderRadius: 14, padding: '10px 14px' }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{curSymbol()}</span>
              <input inputMode="decimal" aria-label={`1 ${code} in ${app}`} value={rateStr ?? showRate(rate)} onChange={e => setRateStr(e.target.value.replace(/[^\d.,]/g, ''))}
                style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 16, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
            </span>
          </label>
          <span style={{ ...note, fontSize: 12 }}>Today's rate. Change it to what your bank or card charges.</span>
        </div>}
        <FieldLabel m="14px 4px 6px">Budget for the vacation</FieldLabel>
        <div style={{ ...card, marginTop: 0 }}>
          <AmountField value={amt} onChange={setAmt} code={code} symbol={sym} ariaLabel="Budget for the vacation" title="Vacation budget" sub={abroad ? code : undefined}
            style={{ width: '100%', display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 2, fontSize: 34, fontWeight: 800, letterSpacing: '-0.04em' }}>
            <span style={{ color: 'var(--color-neutral-400)' }}>{sym}</span>
            <span style={{ color: TEXT, textDecoration: 'underline dotted', textDecorationColor: 'var(--color-neutral-400)', textDecorationThickness: 2, textUnderlineOffset: 8 }}>{padText(amt, code)}</span>
            {abroad && info.symbol === '$' && code !== 'USD' && <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-700)', marginLeft: 6, letterSpacing: 0 }}>{code}</span>}
          </AmountField>
          <input type="range" className="mc-range" min={0} max={top} step={stepAmt} value={Math.min(v, top)} aria-label="Budget for the vacation" aria-valuetext={abroad ? fmtIn(v, code) : fmt(v)}
            onChange={e => setAmt(String(Number(e.target.value)))}
            style={{ width: '100%', marginTop: 10, ['--c' as string]: 'var(--brand)', ['--p' as string]: `${Math.min(100, v / top * 100)}%`, ['--t' as string]: 'var(--color-neutral-200)' } as CSSProperties} />
          {abroad && v > 0 && <span style={{ ...note, textAlign: 'center', marginTop: 4 }}>{`About ${fmt(inYours)} in your money`}</span>}
          <span style={{ ...note, textAlign: 'center', marginTop: 4, fontSize: 12 }}>{`You have ${fmt(room)} left for ${monthName(c.month)}, after what you owe.`}</span>
          <div role="status" style={{ marginTop: 12, padding: '12px 14px', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: left < -0.5 ? 'var(--color-accent-100)' : 'var(--ok-bg)', color: left < -0.5 ? 'var(--color-accent-800)' : 'var(--ok-ink)' }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>{left < -0.5 ? 'More than you have left by' : "You'd save"}</span>
            <span style={{ fontSize: 16, fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(Math.abs(left))}</span>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8, marginTop: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>First day</span>
            <input type="date" value={from} onChange={e => setFrom(e.target.value || today)} style={{ ...textInput, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={{ margin: '0 4px', fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Last day</span>
            <input type="date" value={to} min={from} onChange={e => setTo(e.target.value || from)} style={{ ...textInput, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />
          </label>
        </div>
        <span style={{ margin: '10px 4px 0', fontSize: 13, color: days < 1 ? 'var(--color-accent-700)' : 'var(--color-neutral-700)' }}>
          {days < 1 ? 'The last day must be after the first.' : v > 0 ? `${days === 1 ? '1 day' : `${days} days`}: about ${abroad ? fmtIn(v / days, code) : fmt(v / days)} a day.` : 'How much do you want to spend?'}
        </span>
        {running && <button onClick={cur!.paused ? resume : pause} className="hv-n200" style={{ marginTop: 18, height: 50, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>{cur!.paused ? 'Resume vacation' : 'Pause vacation'}</button>}
        {cur && <GhostDanger onClick={end}>End vacation</GhostDanger>}
      </div>
    </SheetFrame>
  );
}
