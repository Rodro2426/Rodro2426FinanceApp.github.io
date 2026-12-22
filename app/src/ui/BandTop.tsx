// What sits on the cobalt band of every tab but Home (phone): a switch, one big number with its label and caption, and
// two glass tiles. Same sizes as Home's, so the band is about as tall on every tab. ScreenBand draws the blue behind it.
import type { ReactNode } from 'react';

export interface Tile { label: string; value: ReactNode; onClick: () => void; /** Drawn on the right of the tile. */ mark?: ReactNode }

/** The switch on the band. */
export function BandSeg<K extends string>({ label, options, value, onChange }: { label: string; options: [K, string][]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="hero-seg" role="tablist" aria-label={label}>
      {options.map(([k, name]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{name}</button>)}
    </div>
  );
}

export function BandTop({ nav, label, amount, sub, tiles, children, tour }: { nav: ReactNode; label: string; amount: ReactNode; sub?: ReactNode; tiles?: Tile[]; /** In place of the tiles. */ children?: ReactNode; tour?: string }) {
  return (
    <div className="band-top on-band">
      <div className="band-nav">{nav}</div>
      <div className="band-num" data-tour={tour} aria-live="polite">
        <span className="l">{label}</span>
        <span className="n">{amount}</span>
        <span className="s">{sub}</span>
      </div>
      {tiles && <div className="band-tiles">{tiles.map(t => (
        <button key={t.label} onClick={t.onClick} className="band-glass">
          <span className="t"><small>{t.label}</small><b>{t.value}</b></span>{t.mark}
        </button>
      ))}</div>}
      {children}
    </div>
  );
}
