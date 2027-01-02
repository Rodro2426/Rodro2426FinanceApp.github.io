// The cobalt band at the top of every full page (Categories, Tags, Investments, a trip…): the back button, the title and,
// under them, the page's switch or main number. Anything inside the page can put its own there with <OnBand>.
import { Fit, hasCents } from './Fit';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as I from './icons';

export function PageBand({ title, sub, icon, back, backLabel, step, right, raw, children }: { /** Back only goes to the step before, in this same page: nothing slides away. */ step?: boolean; title: ReactNode; sub?: ReactNode; icon?: ReactNode; back: () => void; backLabel: string; right?: ReactNode; /** The title is the user's own words: never translated. */ raw?: boolean; children?: ReactNode }) {
  return (
    <div className="page-band">
      <div className="row">
        <button onClick={back} aria-label={backLabel} data-back={step ? 'step' : ''} className="pb-btn"><I.ChevronLeft size={20} /></button>
        {icon}
        <span className="ttl"><span translate={raw ? 'no' : undefined}>{title}</span>{sub && <small>{sub}</small>}</span>
        {right}
      </div>
      {children}
      <div className="pb-slot" />
    </div>
  );
}

/** Draws its children on the band of the page it is in. */
export function OnBand({ children }: { children: ReactNode }) {
  const at = useRef<HTMLSpanElement>(null);
  const [slot, setSlot] = useState<Element | null>(null);
  useLayoutEffect(() => { setSlot(at.current?.closest('.page')?.querySelector('.pb-slot') ?? null); }, []);
  return <><span ref={at} hidden />{slot && createPortal(children, slot)}</>;
}

/** Two small numbers on glass under the main one; with `go`, the block opens something. */
export function BandStats({ items }: { items: [label: string, value: string, go?: () => void][] }) {
  return <div className="band-tiles">{items.map(([l, v, go]) => {
    const inside = <span className="t"><small>{l}</small><b><Fit t={v} /></b></span>;
    return go ? <button key={l} onClick={go} className="band-glass">{inside}<I.Chevron size={15} /></button> : <div key={l} className="band-glass" style={{ cursor: 'default' }}>{inside}</div>;
  })}</div>;
}

/** The page's main number, with its label and caption, and a bar in the colours of what it is made of. */
export function BandNumber({ label, value, sub, parts }: { label: ReactNode; value: ReactNode; sub?: ReactNode; parts?: { key: string; v: number; color: string }[] }) {
  return (
    <div className="pb-num">
      <span className="l">{label}</span><span className="n">{typeof value === 'string' && hasCents(value) ? <Fit t={value} /> : value}</span>{sub && <span className="s">{sub}</span>}
      {!!parts?.length && <span className="parts" aria-hidden="true">{parts.map(p => <i key={p.key} style={{ flexGrow: p.v, background: p.color }} />)}</span>}
    </div>
  );
}
