// "What was it?": a search box, your recent categories and the folders (open one to see its subcategories).
// The search finds a folder or subcategory, or creates one (asking which folder it goes in). Once chosen, it shows as one row.
import { glyph } from './PocketIcons';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getData, setData, useApp } from '../lib/store';
import { catOf, initialOf } from '../lib/derive';
import { catLabel, findCat, searchCats } from '../lib/folders';
import { addCat } from '../lib/categories';
import { FitText } from './PickSquares';
import { shortCat } from '../lib/simple';
import type { Category } from '../lib/types';
import { tr } from '../lib/i18n';
import { TEXT, ink, isCustomColor, lively, mid, tint } from '../lib/constants';
import * as I from './icons';
import { INCOME_CATS } from '../lib/reports';
import { catHue } from '../lib/catHue';

export type CatPick = [string, string];
export { catHue };

/** The last categories used (newest first, no repeats). */
export function recentCats(expenses: { ts: number; cat: string; sub: string; p: string }[], n = 3): CatPick[] {
  const out: CatPick[] = [], seen = new Set<string>();
  for (const e of [...expenses].sort((a, b) => b.ts - a.ts)) {
    const [c, s] = catOf(e as Parameters<typeof catOf>[0]);
    if (!c || seen.has(c + '/' + s)) continue;
    seen.add(c + '/' + s); out.push([c, s]);
    if (out.length >= n) break;
  }
  return out;
}

/** `needSub`: a folder alone can't be picked (adding an expense): only what's inside one, or a new name inside one. */
export function CategoryPicker({ value, onChange, compact, start, needSub, without }: { value: CatPick; onChange: (v: CatPick) => void; compact?: boolean; /** Opens with the list showing, when the line that opened it already says what was chosen. */ start?: boolean; needSub?: boolean; /** A folder, or one of its subcategories, that isn't offered (the one being deleted). */ without?: [string, string?] }) {
  const { data: all } = useApp();
  const d = without ? { ...all, cats: without[1] === undefined ? all.cats.filter(k => k.name !== without[0]) : all.cats.map(k => (k.name === without[0] ? { ...k, subs: k.subs.filter(s => s !== without[1]) } : k)) } : all;
  const [cat, sub] = value;
  const half = !!needSub && !!cat && !sub;
  const [editing, setEditing] = useState(!cat || half || !!start);
  // A value set from outside (autofill, undo) shows as chosen, or reopens the list when cleared (or left in a folder only).
  const had = useRef(`${cat}|${sub}`);
  useEffect(() => { if (had.current === `${cat}|${sub}`) return; had.current = `${cat}|${sub}`; setEditing(!cat || half); if (half) { setOpenF(cat); setBrowse(true); } }, [cat, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState('');
  const [making, setMaking] = useState(false);
  // The folder opened in the list (its subcategories show under it).
  const [openF, setOpenF] = useState<string | null>(half ? cat : null);
  const [inner, setInner] = useState('');
  // "New" was chosen: its box takes the keyboard.
  const [adding, setAdding] = useState(false);
  // In a small picker (a part of a split purchase) the folders wait behind one button.
  const [browse, setBrowse] = useState(!compact || half || !!start);
  const valid = (v: CatPick) => (!needSub || !!v[1]) && d.cats.some(k => k.name === v[0] && (!v[1] || k.subs.includes(v[1])));
  const recent = useMemo(() => recentCats(d.expenses, 4).filter(valid), [d.expenses, d.cats]); // eslint-disable-line react-hooks/exhaustive-deps
  const qs = q.trim().toLowerCase();
  const matches = searchCats(d, q, tr).filter(v => !needSub || v[1]);
  const exact0 = findCat(d, q) ?? matches.find(v => tr(catLabel(v)).toLowerCase() === qs) ?? null;
  const exact = exact0 && (!needSub || exact0[1]) ? exact0 : null;
  // The list closes on a pick and the sheet gets much shorter: keep what was chosen in view.
  const chosen = useRef<HTMLDivElement>(null);
  const picked = useRef(false);
  useLayoutEffect(() => { if (!editing && picked.current) { picked.current = false; chosen.current?.scrollIntoView({ block: 'nearest' }); } }, [editing]);
  const pick = (v: CatPick) => { picked.current = true; onChange(v); setEditing(false); setQ(''); setMaking(false); setOpenF(null); setInner(''); setAdding(false); };
  /** A new name: a subcategory in `folder`, or a folder of its own (folder = ''). */
  const create = (folder: string) => {
    const n = q.trim(); if (!n) return;
    setData(x => (folder ? addCat(x, folder, n) : addCat(x, n)));
    pick(folder ? [folder, n] : [n, '']);
  };
  const on = (v: CatPick) => v[0] === cat && v[1] === sub;
  const chip = (v: CatPick, key: string, hint?: boolean) => (
    <button key={key} type="button" className="word" onClick={() => pick(v)} aria-pressed={on(v)}>
      <span>{catLabel(v)}</span>{hint && v[1] && <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.7 }}>{v[0]}</span>}
    </button>
  );
  const head = (t: string) => <span style={{ margin: '6px 8px 0', fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{t}</span>;

  if (cat && !editing) {
    const h = catHue(cat);
    return (
      <div ref={chosen} style={{ background: 'var(--surface)', borderRadius: compact ? 16 : 20, padding: compact ? 8 : 10, display: 'flex', alignItems: 'center', gap: 10, scrollMargin: '56px 0 24px' }}>
        <FolderIcon hue={h} name={cat} size={compact ? 32 : 36} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {sub && <span translate="no" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${tr(cat)} ›`}</span>}
          <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{catLabel(value)}</span>
        </span>
        <button onClick={() => setEditing(true)} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Change</button>
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--surface)', borderRadius: compact ? 16 : 20, padding: compact ? 8 : 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '0 12px' }}>
        <I.Search size={16} color="var(--color-neutral-600)" />
        <input value={q} onChange={e => { setQ(e.target.value); setMaking(false); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (exact) pick(exact); else if (matches.length) pick(matches[0]); else if (qs) setMaking(true); } }}
          placeholder="Search or create a category" aria-label="Search categories" autoFocus={!!cat && !start}
          style={{ flex: 1, minWidth: 0, height: 42, border: 0, background: 'transparent', color: TEXT, fontSize: 17, outline: 'none' }} />
        {cat && !start && <button onClick={() => { setEditing(false); setQ(''); setMaking(false); }} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 4 }}>Cancel</button>}
      </div>
      {!qs ? <>
        {recent.length > 0 && <>{head('Recent')}<div className="words" style={{ padding: '0 8px' }}>{recent.map(v => chip(v, 'r' + v.join('/')))}</div></>}
        {!browse && <button onClick={() => setBrowse(true)} style={{ alignSelf: 'flex-start', margin: '2px 4px 4px', height: 32, padding: '0 12px', borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>See folders</button>}
        {browse && head('Folders')}
        {browse && <div className="cat-grid" style={{ padding: '2px 0' }}>
          {d.cats.map(k => k.subs.length ? (
            <CatTile key={k.name} name={k.name} label={shortCat(k.name)} on={openF === k.name || undefined}>
              <InsideList folder={k} whole={!needSub} onPick={s => pick([k.name, s])} onNew={needSub ? () => { setOpenF(k.name); setAdding(true); } : undefined} />
            </CatTile>
          ) : <CatTile key={k.name} name={k.name} label={shortCat(k.name)} on={openF === k.name || undefined} onClick={() => { if (needSub) { setOpenF(openF === k.name ? null : k.name); setAdding(true); } else pick([k.name, '']); }} />)}
        </div>}
        {browse && openF && (() => { const k = d.cats.find(x => x.name === openF); return k && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 16px', padding: '6px 12px', margin: '0 4px', borderRadius: 16, background: tint(catHue(k.name)) }}>
            {!needSub && chip([k.name, ''], 'f', false)}
            {k.subs.map(s => chip([k.name, s], 's' + s))}
            {needSub && <span style={{ display: 'flex', alignItems: 'center', height: 34, borderRadius: 999, background: 'var(--surface)', padding: '0 4px 0 12px', gap: 4 }}>
              <input key={`${k.name}${adding}`} autoFocus={adding} value={inner} onChange={e => setInner(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && inner.trim()) { e.preventDefault(); setData(x => addCat(x, k.name, inner)); pick([k.name, inner.trim()]); } }} placeholder={k.subs.length ? 'New' : `What goes in ${k.name}?`} aria-label={`New in ${k.name}`} style={{ width: k.subs.length ? 70 : 150, border: 0, background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 600, outline: 'none', padding: 0 }} />
              <button onClick={() => { if (inner.trim()) { setData(x => addCat(x, k.name, inner)); pick([k.name, inner.trim()]); } }} aria-label={`Add in ${k.name}`} style={{ width: 26, height: 26, borderRadius: 999, border: 0, background: 'var(--color-accent-100)', color: 'var(--color-accent-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><I.Plus size={13} sw={3} /></button>
            </span>}
          </div>
        ); })()}
      </> : <>
        {matches.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', padding: '4px 0' }}>{matches.map(v => {
          const h = catHue(v[0]), first = v === matches[0];
          return (
            <button key={'m' + v.join('/')} onClick={() => pick(v)} aria-label={tr(catLabel(v))} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px', border: 0, borderRadius: 12, background: first ? 'var(--color-accent-50, rgba(47,79,224,0.08))' : 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', font: 'inherit', minWidth: 0 }}>
              <FolderIcon hue={h} name={v[0]} size={24} />
              <span translate="no" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                {v[1] ? <><span style={{ color: 'var(--color-neutral-700)', fontWeight: 500, flex: 'none' }}>{tr(v[0])}</span><span style={{ color: 'var(--color-neutral-500)', fontWeight: 700, flex: 'none' }}>›</span><Hit text={tr(v[1])} q={qs} /></> : <Hit text={tr(v[0])} q={qs} />}
              </span>
            </button>
          );
        })}</div>}
        {!exact && (!making ? (
          <button onClick={() => setMaking(true)} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 8px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ width: 30, height: 30, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={14} sw={2.5} /></span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Create “{q.trim()}”</span>
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 4px' }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{`Which folder does “${q.trim()}” go in?`}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {d.cats.map(k => <button key={k.name} className="chip1" onClick={() => create(k.name)} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, background: tint(catHue(k.name)), color: ink(catHue(k.name)), fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{k.name}</button>)}
              {!needSub && <button onClick={() => create('')} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Its own folder</button>}
            </div>
          </div>
        ))}
      </>}
    </div>
  );
}

/** A name with the part you typed in bold brand color. */
function Hit({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  const st = { fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' } as const;
  if (i < 0) return <span style={st}>{text}</span>;
  return <span style={st}>{text.slice(0, i)}<span style={{ color: 'var(--brand)', fontWeight: 800 }}>{text.slice(i, i + q.length)}</span>{text.slice(i + q.length)}</span>;
}

const FOLDER_MARKS: Record<string, string> = { Groceries: 'cart', 'Food & dining': 'plate', Transport: 'bus', Entertainment: 'ticket', 'Personal care': 'bottle', Health: 'pill', Home: 'home', Shopping: 'shirt', Education: 'book', Pets: 'paw', Travel: 'plane', Financial: 'receipt', Other: 'money' };
/** What a folder's square shows: the icon you picked, the built-in folder's own, or its first letter. */
export const catIconOf = (name: string) => catIcon(name) || (FOLDER_MARKS[name] ? 'pk:' + FOLDER_MARKS[name] : initialOf(name));
export const catMark = (name: string) => glyph(catIconOf(name));

/** A folder as a coloured square with its icon and name (styles.css .cat-tile). `children` goes on top, e.g. the iPhone's own list. */
export function CatTile({ name, label = name, on, onClick, children }: { name: string; label?: string; on?: boolean; onClick?: () => void; children?: ReactNode }) {
  const inside = <><span aria-hidden="true" className="mk">{catMark(name)}</span><FitText className="nm" text={label} /></>;
  const look = { className: 'cat-tile pr97', 'data-on': on || undefined, style: lively(catHue(name)) };
  return children ? <div {...look}>{inside}{children}</div> : <button type="button" {...look} onClick={onClick} aria-pressed={on}>{inside}</button>;
}

/** What's inside a folder, in the phone's own list: an unseen <select> over the square, so a tap opens Apple's menu right there
 *  (and the computer's own list on a computer). Nothing starts chosen, or picking the first one wouldn't count as a change. */
function InsideList({ folder, whole, onPick, onNew }: { folder: Category; /** The folder itself can be picked too. */ whole: boolean; onPick: (sub: string) => void; onNew?: () => void }) {
  const box = useRef<HTMLSelectElement>(null);
  const none = () => { if (box.current) box.current.selectedIndex = -1; };
  useLayoutEffect(none);
  // Values carry a mark in front, so a subcategory with any name can't be confused with the other two choices.
  return (
    <select ref={box} aria-label={tr(folder.name)} onChange={e => { const v = e.target.value; none(); if (v === 'new') onNew?.(); else onPick(v.slice(2)); }}>
      <optgroup label={tr(folder.name)}>
        {whole && <option value="s:">{tr('The whole folder')}</option>}
        {folder.subs.map(s => <option key={s} value={`s:${s}`}>{tr(s)}</option>)}
        {onNew && <option value="new">{tr('New…')}</option>}
      </optgroup>
    </select>
  );
}

/** The icon or emoji picked for a folder, if any. */
export const catIcon = (name: string) => getData()?.cats?.find(k => k.name === name)?.icon;

/** A small folder drawn in a category's color, with its icon or emoji, or else its first letter (nothing without `name`; `plain`, on a dark chip). `icon` shows another one instead ('' = the letter). */
export function FolderIcon({ hue, name, icon, size = 36, plain }: { hue: number; name?: string; icon?: string; size?: number; plain?: boolean }) {
  const own = icon ?? (name ? catIcon(name) : ''), mark = own ? glyph(own) : name ? initialOf(name) : null;
  const w = size, h = Math.round(size * 0.8);
  // A picked custom color stays as it is; the palette colors take the folder shade (deeper in dark mode).
  const custom = isCustomColor(hue), body = custom ? mid(hue) : `oklch(var(--folder-l) var(--folder-c) ${hue})`, letterInk = custom ? ink(hue) : `oklch(var(--folder-ink-l) var(--folder-ink-c) ${hue})`;
  return (
    <span aria-hidden="true" style={{ position: 'relative', width: w, height: h, flex: 'none', display: 'inline-block' }}>
      <span style={{ position: 'absolute', left: 0, top: 0, width: w * 0.45, height: h * 0.3, borderRadius: `${h * 0.12}px ${h * 0.12}px 0 0`, background: plain ? 'currentColor' : body, opacity: 0.6 }} />
      <span style={{ position: 'absolute', left: 0, right: 0, top: h * 0.18, bottom: 0, borderRadius: `${h * 0.1}px ${h * 0.2}px ${h * 0.2}px ${h * 0.2}px`, background: plain ? 'currentColor' : body, display: 'flex', alignItems: 'center', justifyContent: 'center', color: letterInk, fontSize: h * (own ? 0.58 : 0.48), fontWeight: 800, lineHeight: 1 }}>{mark}</span>
    </span>
  );
}

/* ---------------- Income: a simple picker (incomes have no pockets) ---------------- */
/** The last income categories used (newest first, no repeats); the start of your list fills any gaps. */
export function recentIncomeCats(incomes: { ts: number; cat?: string }[], list: string[], n = 3): string[] {
  const out: string[] = [];
  for (const t of [...incomes].sort((a, b) => b.ts - a.ts)) {
    if (!t.cat || out.includes(t.cat) || !list.includes(t.cat)) continue;
    out.push(t.cat);
    if (out.length >= n) break;
  }
  for (const k of list) { if (out.length >= n) break; if (!out.includes(k)) out.push(k); }
  return out;
}

export function IncomeCategoryPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data: d } = useApp();
  const list = d.incCats ?? INCOME_CATS;
  const [editing, setEditing] = useState(!value);
  const [q, setQ] = useState('');
  const recent = useMemo(() => recentIncomeCats(d.incomes, list), [d.incomes, list]);
  const qs = q.trim().toLowerCase();
  const matches = qs ? list.filter(k => k.toLowerCase().includes(qs)).slice(0, 7) : [];
  const exact = list.find(k => k.toLowerCase() === qs);
  const pick = (v: string) => { onChange(v); setEditing(false); setQ(''); };
  const create = () => {
    const n = q.trim(); if (!n) return;
    if (exact) { pick(exact); return; }
    setData(x => ({ incCats: [...(x.incCats ?? INCOME_CATS), n] }));
    pick(n);
  };
  const badge = (k: string, size: number, r: number, fs: number) => {
    const h = catHue(k);
    return <span style={{ width: size, height: size, borderRadius: r, background: tint(h), color: ink(h), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: fs, fontWeight: 800, flex: 'none' }}>{initialOf(k)}</span>;
  };
  const row = (k: string, key: string) => (
    <button key={key} onClick={() => pick(k)} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 8px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
      {badge(k, 30, 10, 13)}
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k}</span>
    </button>
  );

  if (value && !editing) return (
    <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
      {badge(value, 36, 12, 15)}
      <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
      <button onClick={() => setEditing(true)} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Change</button>
    </div>
  );

  return (
    <div aria-label="Income category" style={{ background: 'var(--surface)', borderRadius: 24, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '0 12px' }}>
        <I.Search size={16} color="var(--color-neutral-600)" />
        <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (matches.length) pick(matches[0]); else create(); } }}
          placeholder="Search or create a category" aria-label="Search categories" autoFocus={!!value}
          style={{ flex: 1, minWidth: 0, height: 42, border: 0, background: 'transparent', color: TEXT, fontSize: 17, outline: 'none' }} />
        {value && <button onClick={() => { setEditing(false); setQ(''); }} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 4 }}>Cancel</button>}
      </div>
      {!qs ? <>
        <span style={{ margin: '4px 8px 0', fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>Recent</span>
        {recent.map((k, i) => row(k, `r${i}`))}
      </> : <>
        {matches.map((k, i) => row(k, `m${i}`))}
        {!exact && <button onClick={create} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 8px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
          <span style={{ width: 30, height: 30, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={14} sw={2.5} /></span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Create “{q.trim()}”</span>
        </button>}
      </>}
    </div>
  );
}
