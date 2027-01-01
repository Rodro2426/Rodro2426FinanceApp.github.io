import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { infoFor, infoOf } from '../lib/currency';
import { getData } from '../lib/store';
import { STARS, moneyHidden } from '../lib/privacy';
import { haptic } from './haptic';

/** The look of a currency, always with your separators; without one, yours (with cents if Settings → Cents is on). */
const lookOf = (code?: string) => { const mine = infoFor(getData().settings); return code ? { ...infoOf(code), group: mine.group, dec: mine.dec } : mine; };
/** "16000" or "12.5" (how amounts are kept while typed) in a currency's own look: "16.000", "12,5". */
export function padText(raw: string, code?: string, hide = moneyHidden()) {
  if (hide) return STARS;
  const i = lookOf(code), [a, b] = (raw || '0').split('.');
  const int = (a || '0').replace(/\B(?=(\d{3})+(?!\d))/g, i.group);
  return b !== undefined ? int + i.dec + b : int;
}
const n = (s: string) => Number(s) || 0;
/**
 * A quick "+" amount. In pesos (COP, CLP, PYG) a number under 1.000 is read as thousands, the way people say
 * "1" for "1 mil": 1 then +500 is 1.500, the same as 1.000 then +500, and 45 then +1.000 is 46.000. In dollars and the like, or another unit (a rate, months) it just adds.
 */
export function quickAdd(draft: number, step: number, thousands: boolean) {
  return (thousands && draft > 0 && draft < 1000 && Number.isInteger(draft) ? draft * 1000 : draft) + step;
}

/**
 * A big amount that opens its own keypad, like sending money with Apple Cash: the number large on top, what it was
 * struck through with the difference, quick "+" amounts and "As it was". Nothing changes until Done, so erasing by
 * mistake loses nothing. `children` is how the amount shows where it lives; `code` a currency other than the app's.
 * `unit` is for a number that isn't money (a rate, months): its quick steps, whether it has decimals, and its word.
 */
export type PadUnit = { steps: number[]; decimals: boolean; suffix: string };
export function AmountField({ value, onChange, title, sub, code, symbol, ariaLabel, style, autoOpen, unit, lead, children }: {
  value: string; onChange: (v: string) => void; title: string; sub?: string; code?: string; symbol: string; ariaLabel: string; style?: CSSProperties; autoOpen?: boolean; unit?: PadUnit; /** Another way to do it, on top of the keypad. */ lead?: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(!!autoOpen);
  return <>
    <button type="button" aria-label={ariaLabel} aria-haspopup="dialog" onClick={() => setOpen(true)}
      style={{ border: 0, background: 'transparent', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'inherit', ...style }}>{children}</button>
    {open && <AmountPad value={value} title={title} sub={sub} code={code} symbol={symbol} unit={unit} lead={lead} onClose={() => setOpen(false)} onDone={v => { onChange(v); setOpen(false); }} />}
  </>;
}

/** What is typed after pressing a key (a digit, 000, a point or ⌫). */
export function typeKey(d: string, k: string) {
  let next = d;
  if (k === '⌫') next = d.slice(0, -1);
  else if (k === '.') next = d.includes('.') ? d : (d || '0') + '.';
  else if (d.includes('.')) next = d + k.slice(0, Math.max(0, 2 - d.split('.')[1].length));
  else next = (d + k).replace(/^0+(?=\d)/, '');
  return next.replace('.', '').length <= 12 ? next : d;
}
/** What the keypad of a currency needs: a point for cents, 000 for the ones counted in thousands. */
export const padFor = (code?: string) => ({ cents: lookOf(code).decimals > 0, thousands: !infoOf(code ?? getData().settings.currency).decimals });
export function PadKeys({ cents, thousands, unit, code, onKey, style }: { code?: string; cents: boolean; thousands: boolean; unit?: boolean; onKey: (k: string) => void; style?: CSSProperties }) {
  const padBtn = (k: string) => (
    <button key={k} onClick={() => onKey(k)} aria-label={k === '⌫' ? 'Erase one digit' : k === '.' ? 'Decimal point' : undefined} className="hv-n200 pad-key"
      style={{ height: 54, borderRadius: 16, border: 0, color: 'var(--color-text)', flex: 1, minWidth: 0, padding: 0, fontSize: k === '000' && thousands && cents ? 20 : 24, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {k === '⌫' ? <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true"><path d="M8 1h15a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8L1 10z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M12 6.5l7 7M19 6.5l-7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg> : k === '.' ? lookOf(code).dec : k}
    </button>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, ...style }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', thousands && cents ? '000.' : cents ? '.' : unit ? '' : '000', '0', '⌫'].map(k => k === '' ? <span key="_" />
        : k === '000.' ? <span key={k} style={{ display: 'flex', gap: 6 }}>{padBtn('000')}{padBtn('.')}</span> : padBtn(k))}
    </div>
  );
}

function AmountPad({ value, title, sub, code, symbol, unit, lead, onDone, onClose }: { lead?: ReactNode; value: string; title: string; sub?: string; code?: string; symbol: string; unit?: PadUnit; onDone: (v: string) => void; onClose: () => void }) {
  const cents = unit ? unit.decimals : lookOf(code).decimals > 0;
  // Pesos keep their thousands keys, with or without cents.
  const thousands = !unit && !infoOf(code ?? getData().settings.currency).decimals;
  const [draft, setDraft] = useState(value);
  // Until the first key, typing starts a new number (the old one stays struck through below); ⌫ edits the old one.
  const [fresh, setFresh] = useState(true);
  const panel = useRef<HTMLDivElement>(null);
  const round = (x: number) => String(cents ? Math.round(x * 100) / 100 : Math.round(x));
  const press = (k: string) => {
    haptic();
    setDraft(typeKey(fresh && k !== '⌫' ? '' : draft, k));
    setFresh(false);
  };
  const add = (x: number) => { haptic(); setDraft(round(quickAdd(n(draft), x, thousands))); setFresh(false); };
  const done = () => { haptic('success'); onDone(draft.replace(/\.$/, '')); };
  // A computer keyboard works too: digits, comma or point, ⌫, Enter and Esc.
  useEffect(() => {
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if ((e.key === ',' || e.key === '.') && cents) press('.');
      else if (e.key === 'Enter') done();
      else if (e.key === 'Escape') onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const diff = n(draft) - n(value), changed = !!value && Math.abs(diff) > 0.004;
  const steps = unit?.steps ?? (thousands ? [500, 1000, 5000] : [1, 5, 10]);
  const chip: CSSProperties = { height: 34, padding: '0 12px', borderRadius: 999, border: 0, color: 'var(--color-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer' };
  const text = padText(draft, code, false);
  return createPortal(
    <div className="pad-wrap" style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div className="pad-scrim" onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.35)' }} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="pad-panel"
        style={{ position: 'relative', width: '100%', maxWidth: 440, margin: '0 auto', background: 'var(--surface-solid)', color: 'var(--color-text)', borderRadius: '28px 28px 0 0', boxShadow: '0 -10px 40px rgba(0,0,0,.25)', padding: '10px 18px calc(env(safe-area-inset-bottom, 0px) + 18px)', outline: 'none' }}>
        <div aria-hidden="true" className="pad-grip" style={{ width: 40, height: 5, borderRadius: 3, background: 'var(--color-neutral-300)', margin: '0 auto 10px' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <button onClick={onClose} style={{ minWidth: 72, height: 40, padding: 0, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer', textAlign: 'left' }}>Cancel</button>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <b style={{ fontSize: 15, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</b>
            {sub && <span style={{ fontSize: 12, lineHeight: 1.3, textAlign: 'center', textWrap: 'balance', color: 'var(--color-neutral-700)' }}>{sub}</span>}
          </span>
          <button onClick={done} style={{ minWidth: 72, height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Done</button>
        </div>
        {lead}
        <div aria-live="polite" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 2, marginTop: 18, fontSize: text.length > 10 ? 40 : 52, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.1 }}>
          <span style={{ color: 'var(--color-neutral-400)' }}>{symbol}</span><span>{text}</span>{unit && <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-neutral-700)', marginLeft: 6, letterSpacing: 0 }}>{unit.suffix}</span>}
        </div>
        <div style={{ minHeight: 22, display: 'flex', justifyContent: 'center', gap: 8, marginTop: 4, fontSize: 14 }}>
          {changed && <><s style={{ color: 'var(--color-neutral-700)' }}>{symbol + padText(value, code, false)}</s><b style={{ color: diff > 0 ? 'var(--ok-ink)' : 'var(--color-accent-700)' }}>{(diff > 0 ? '+' : '−') + symbol + padText(round(Math.abs(diff)), code, false)}</b></>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {steps.map(s => <button key={s} onClick={() => add(s)} className="hv-n200 pad-key" style={chip}>{'+' + padText(String(s), code, false)}</button>)}
          {changed && <button onClick={() => { haptic(); setDraft(value); setFresh(true); }} className="hv-n200 pad-key" style={chip}>As it was</button>}
        </div>
        <PadKeys code={code} cents={cents} thousands={thousands} unit={!!unit} onKey={press} style={{ marginTop: 14 }} />
      </div>
    </div>, document.body);
}
