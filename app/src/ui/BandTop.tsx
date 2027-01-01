// What sits on the cobalt band of every tab but Home (phone): a switch, one big number with its label and caption, and
// two glass tiles. Same sizes as Home's, so the band is about as tall on every tab. ScreenBand draws the blue behind it.
import { Fit } from './Fit';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Chevron } from './icons';

export interface Tile { label: string; value: ReactNode; onClick: () => void; /** Drawn on the right of the tile. */ mark?: ReactNode }

/** The switch on the band: its white mark slides to the option you choose. */
export function BandSeg<K extends string>({ label, options, value, onChange }: { label: string; options: [K, string][]; value: K; onChange: (k: K) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>('.on'), mark = el.firstElementChild as HTMLElement;
      mark.style.width = `${on?.offsetWidth ?? 0}px`; mark.style.transform = `translateX(${on?.offsetLeft ?? 0}px)`;
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div ref={box} className="hero-seg" role="tablist" aria-label={label}>
      <i aria-hidden="true" />
      {options.map(([k, name]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{name}</button>)}
    </div>
  );
}

/** Arrows beside the label, to the period before and the one after; without one, that arrow rests. */
export interface Step { back?: () => void; next?: () => void }

export function BandTop({ nav, label, amount, sub, tiles, children, tour, step }: { step?: Step; nav: ReactNode; label: string; amount: ReactNode; sub?: ReactNode; tiles?: Tile[]; /** In place of the tiles. */ children?: ReactNode; tour?: string }) {
  return (
    <div className="band-top on-band">
      <div className="band-nav">{nav}</div>
      <div className="band-num" data-tour={tour} aria-live="polite">
        {step ? <span className="l band-step">
          <button aria-label="Previous period" disabled={!step.back} onClick={step.back}><Chevron size={18} /></button>
          <span>{label}</span>
          <button aria-label="Next period" disabled={!step.next} onClick={step.next}><Chevron size={18} /></button>
        </span> : <span className="l">{label}</span>}
        <span className="n">{amount}</span>
        <span className="s">{sub}</span>
      </div>
      {tiles && <div className="band-tiles">{tiles.map(t => (
        <button key={t.label} onClick={t.onClick} className="band-glass">
          <span className="t"><small>{t.label}</small><b>{typeof t.value === 'string' && /\d[.,]\d/.test(t.value) ? <Fit t={t.value} /> : t.value}</b></span>{t.mark}
        </button>
      ))}</div>}
      {children}
    </div>
  );
}
