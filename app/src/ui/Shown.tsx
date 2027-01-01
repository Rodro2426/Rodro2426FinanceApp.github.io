// What the assistant wrote, drawn (lib/show.ts). The sliders work it out here, on the phone: trying another number costs nothing.
import { useState, type CSSProperties } from 'react';
import { covered } from '../lib/agent';
import type { Go } from '../lib/ask';
import { todayISO } from '../lib/dates';
import { fmtRound } from '../lib/derive';
import { tr } from '../lib/i18n';
import type { Piece } from '../lib/show';
import { project } from '../lib/tools';
import { haptic } from './haptic';
import * as I from './icons';

/** **Bold** and lists. */
export function Rich({ text }: { text: string }) {
  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x.replace(/\*\*/g, '')));
  return <div className="rich" translate="no">{covered(text).split(/\n+/).filter(x => x.trim()).map((l, i) => {
    const m = /^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/.exec(l);
    return m ? <p key={i} className="li"><i>{m[1] ? `${m[1]}.` : '•'}</i><span>{bold(m[2])}</span></p> : <p key={i}>{bold(l.replace(/^#+\s*/, ''))}</p>;
  })}</div>;
}

const Big = ({ value, label, bad }: { value: string; label?: string; bad?: boolean }) => <div className="big" data-bad={bad || undefined} translate="no"><strong style={value.length > 11 ? { fontSize: value.length > 16 ? 26 : 34 } : undefined}>{covered(value)}</strong>{label && <span>{covered(label)}</span>}</div>;
const Slide = ({ name, text, min = 0, max, step = 1, value, on }: { name: string; text: string; min?: number; max: number; step?: number; value: number; on: (n: number) => void }) => (
  <label className="sl"><span><em>{name}</em><b translate="no">{text}</b></span><input type="range" className="mc-range" min={min} max={max} step={step} value={Math.min(max, value)} aria-label={name} aria-valuetext={text} style={{ '--c': 'var(--brand)', '--t': 'var(--color-neutral-200)', '--p': `${((Math.min(max, value) - min) / (max - min)) * 100}%` } as CSSProperties} onChange={e => { on(Number(e.target.value)); haptic(); }} /></label>
);
const months = (n: number) => tr(n === 1 ? '1 month' : `${n} months`), years = (n: number) => tr(n === 1 ? '1 year' : `${n} years`);

/** Saving for something: move the time and see what it takes each month. */
function PlanIt({ p, onGo }: { p: Extract<Piece, { k: 'plan' }>; onGo: (g: Go) => void }) {
  const [n, setN] = useState(p.months), [saved, setSaved] = useState(false), each = p.target / n, rest = p.free === undefined ? undefined : p.free - each;
  return <div className="try">
    <Big value={fmtRound(each)} label={tr('a month')} bad={rest !== undefined && rest < 0} />
    {rest !== undefined && <p className="fit" data-bad={rest < 0 || undefined}>{rest < 0 ? `You'd have to cut ${fmtRound(-rest)} a month` : `It fits: ${fmtRound(rest)} a month still free`}</p>}
    <Slide name="In how long" text={months(n)} min={1} max={Math.max(24, p.months * 2)} value={n} on={x => { setN(x); setSaved(false); }} />
    <button className="save" disabled={saved} onClick={() => { setSaved(true); onGo({ label: '', goal: { name: p.name, target: p.target, months: n } }); }}>{saved ? 'Saved in your goals' : 'Save it as a goal'}</button>
  </div>;
}
/** Money growing: move the time and what goes in each month. */
function GrowIt({ p }: { p: Extract<Piece, { k: 'grow' }> }) {
  const [y, setY] = useState(p.years), [each, setEach] = useState(p.each), r = project({ start: p.start, annual_rate: p.rate, months: y * 12, flows: each ? [{ amount: each, from_month: 1 }] : [] }, todayISO());
  // Round steps in any currency: about forty stops from nothing to the end.
  const top = Math.max(p.each * 3, p.start / 10, 1), step = 10 ** Math.floor(Math.log10(top / 10)) || 1, put = r.put_in[r.put_in.length - 1];
  return <div className="try">
    <Big value={fmtRound(r.end)} label={tr(`in ${y === 1 ? '1 year' : `${y} years`}, at ${p.rate}%`)} />
    <i className="two" aria-hidden="true"><u style={{ width: `${(put / r.end) * 100}%` }} /></i>
    <p className="key"><span>{`You put in ${fmtRound(put)}`}</span><b>{`Interest ${fmtRound(r.total_interest)}`}</b></p>
    <Slide name="Time" text={years(y)} min={1} max={Math.max(20, Math.min(50, p.years * 2))} value={y} on={setY} />
    <Slide name="Each month" text={fmtRound(each)} max={Math.ceil(top / step) * step} step={step} value={each} on={setEach} />
  </div>;
}
function More({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return <div className="why"><button aria-expanded={open} onClick={() => { haptic(); setOpen(!open); }}><span>Why?</span><I.Chevron size={16} style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }} /></button>{open && <Rich text={text} />}</div>;
}

export function Shown({ list, onGo }: { list: Piece[]; onGo: (g: Go) => void }) {
  return <>{list.map((p, i) => {
    switch (p.k) {
      case 'text': return <Rich key={i} text={p.text} />;
      case 'big': return <Big key={i} {...p} />;
      case 'more': return <More key={i} text={p.text} />;
      case 'plan': return <PlanIt key={i} p={p} onGo={onGo} />;
      case 'grow': return <GrowIt key={i} p={p} />;
      case 'steps': return <ol key={i} className="steps">{p.list.map((s, k) => <li key={k} style={{ '--i': k } as CSSProperties}><i data-n={k + 1} /><span translate="no">{s.at && <small>{s.at}</small>}{covered(s.name)}</span>{s.value && <b translate="no">{covered(s.value)}</b>}</li>)}</ol>;
      case 'bars': {
        const top = Math.max(1, ...p.list.map(b => b.value));
        return <div key={i} className="bars">{p.list.map((b, k) => { const over = !!b.of && b.value < 0; return <div key={k} data-bad={over || undefined}><span><em translate="no">{b.name}</em><b translate="no">{!b.of ? fmtRound(b.value) : tr(over ? `Over by ${fmtRound(-b.value)}` : `${fmtRound(b.value)} left`)}</b></span><i><u data-lit={!!b.of || k === 0 || undefined} style={{ width: `${over ? 100 : Math.min(100, Math.max(2, (b.value / (b.of ?? top)) * 100))}%`, '--i': k } as CSSProperties} /></i></div>; })}</div>;
      }
    }
  })}</>;
}
