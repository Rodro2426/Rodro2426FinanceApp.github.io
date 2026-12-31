import { useLayoutEffect, useRef, useState } from 'react';
import { allStats, fmtRound } from '../lib/derive';
import type { Ctx } from '../lib/dates';
import { TEXT, ink, isCustomColor, lively } from '../lib/constants';
import { cleanTag } from '../lib/tags';
import { setData } from '../lib/store';
import { tr } from '../lib/i18n';
import type { Data } from '../lib/types';
import { glyph } from './PocketIcons';
import { Fill } from './bits';
import { haptic } from './haptic';
import * as I from './icons';

/** Text in a square that never breaks a word: the letters get smaller until the longest one fits.
 *  `short` is shown instead when that would make them too small. */
export function FitText({ text, short, className, max = 14 }: { text: string; short?: string; className: string; max?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [tight, setTight] = useState(false);
  // Translated here, not by the page's translator, which runs after this has measured.
  const shown = tight && short ? short : tr(text);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    el.style.fontSize = max + 'px';
    // scrollWidth is rounded: half a pixel too much already shows "…", so the text itself is measured too.
    const text = document.createRange(); text.selectNodeContents(el);
    const need = Math.max(el.scrollWidth > el.clientWidth ? el.scrollWidth : 0, text.getBoundingClientRect().width);
    if (need <= el.clientWidth - 0.5) return;
    const size = Math.floor(max * el.clientWidth / need * 2 - 0.2) / 2;
    if (short && !tight && size < 11) setTight(true);
    else el.style.fontSize = Math.max(9.5, size) + 'px';
  }, [shown, short, tight, max]);
  return <span ref={ref} className={className} translate="no">{shown}</span>;
}

/** The pocket an expense comes out of, as squares with what's left in each. */
export function PocketSquares({ d, at, value, onChange }: { d: Data; at: Ctx; value: string; onChange: (id: string) => void }) {
  const pick = (id: string) => { haptic(); onChange(id); };
  return (
    <div className="cat-grid pk-grid">
      {allStats(d, at).filter(x => x.id === value || !d.pockets.find(y => y.id === x.id)?.off).map(x => {
        const on = x.id === value, own = isCustomColor(x.hue), amt = fmtRound(x.left), over = x.left < -0.005;
        return (
          <button key={x.id} type="button" onClick={() => pick(x.id)} aria-pressed={on} data-on={on || undefined} className="cat-tile pr97" style={on ? { ...lively(x.hue), ...(own ? { color: ink(x.hue) } : {}) } : undefined}>
            <span aria-hidden="true" className="mk" style={on || own ? undefined : { color: ink(x.hue) }}>{x.photo ? <span className="ph"><Fill src={x.photoBg} /></span> : glyph(x.initial)}</span>
            <FitText className="nm" text={x.name} />
            <FitText className={over ? 'sm over' : 'sm'} max={12} text={over ? amt : `${amt} left`} short={amt} />
          </button>
        );
      })}
      <button type="button" onClick={() => pick('')} aria-pressed={value === ''} data-on={value === '' || undefined} className="cat-tile pr97">
        <span aria-hidden="true" className="mk"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M6 18 18 6" /></svg></span>
        <FitText className="nm" text="No pocket" />
      </button>
    </div>
  );
}

/** Tags as plain words, the chosen ones underlined. "New" opens a box right there. */
export function TagWords({ tags, value, onChange }: { tags: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [adding, setAdding] = useState<string | null>(null);
  const add = () => {
    const t = cleanTag(adding ?? '');
    if (t) {
      setData(x => (x.tags.includes(t) ? {} : { tags: [...x.tags, t] }));
      if (!value.includes(t)) onChange([...value, t]);
    }
    setAdding(null);
  };
  return (
    <div className="words">
      {tags.map(t => { const on = value.includes(t); return <button key={t} type="button" className="word" translate="no" aria-pressed={on} onClick={() => { haptic(); onChange(on ? value.filter(y => y !== t) : [...value, t]); }}>#{t}</button>; })}
      {adding === null
        ? <button type="button" className="word new" onClick={() => setAdding('')} aria-label="New tag"><I.Plus size={14} sw={2.6} /><span>New</span></button>
        : <input autoFocus value={adding} onChange={e => setAdding(e.target.value)} onBlur={add} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="New tag" aria-label="New tag" enterKeyHint="done" className="word" style={{ width: 130, color: TEXT }} />}
    </div>
  );
}
