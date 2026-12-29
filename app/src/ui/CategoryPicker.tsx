// "What was it?": a search box, your recent categories and the folders (open one to see its subcategories).
// The search finds a folder or subcategory, or creates one (asking which folder it goes in). Once chosen, it shows as one row.
import { glyph } from './PocketIcons';
import { useEffect, useMemo, useState } from 'react';
import { getData, setData, useApp } from '../lib/store';
import { catOf, initialOf } from '../lib/derive';
import { catLabel, findCat, searchCats } from '../lib/folders';
import { addCat } from '../lib/categories';
import { tr } from '../lib/i18n';
import { TEXT, ink, isCustomColor, mid, tint } from '../lib/constants';
import * as I from './icons';
import { INCOME_CATS } from '../lib/reports';

export type CatPick = [string, string];
const FOLDER_HUES: Record<string, number> = { Groceries: 150, 'Food & dining': 40, Transport: 235, Entertainment: 300, 'Personal care': 345, Health: 185, Home: 265, Shopping: 320, Education: 85, Pets: 60, Travel: 205, Financial: 120, Other: 255 };
/** A steady color per category name, so the same category always looks the same (a folder's picked color first, then built-in folders' own). */
export const catHue = (name: string) => { const own = getData()?.cats?.find(k => k.name === name)?.hue; if (own !== undefined) return own; if (FOLDER_HUES[name] !== undefined) return FOLDER_HUES[name]; let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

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
export function CategoryPicker({ value, onChange, compact, needSub, without }: { value: CatPick; onChange: (v: CatPick) => void; compact?: boolean; needSub?: boolean; /** A folder, or one of its subcategories, that isn't offered (the one being deleted). */ without?: [string, string?] }) {
  const { data: all } = useApp();
  const d = without ? { ...all, cats: without[1] === undefined ? all.cats.filter(k => k.name !== without[0]) : all.cats.map(k => (k.name === without[0] ? { ...k, subs: k.subs.filter(s => s !== without[1]) } : k)) } : all;
  const [cat, sub] = value;
  const half = !!needSub && !!cat && !sub;
  const [editing, setEditing] = useState(!cat || half);
  // A value set from outside (autofill, undo) shows as chosen, or reopens the list when cleared (or left in a folder only).
  useEffect(() => { setEditing(!cat || half); if (half) { setOpenF(cat); setBrowse(true); } }, [cat, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState('');
  const [making, setMaking] = useState(false);
  // The folder opened in the list (its subcategories show under it).
  const [openF, setOpenF] = useState<string | null>(half ? cat : null);
  const [inner, setInner] = useState('');
  // In a small picker (a part of a split purchase) the folders wait behind one button.
  const [browse, setBrowse] = useState(!compact || half);
  const valid = (v: CatPick) => (!needSub || !!v[1]) && d.cats.some(k => k.name === v[0] && (!v[1] || k.subs.includes(v[1])));
  const recent = useMemo(() => recentCats(d.expenses, 4).filter(valid), [d.expenses, d.cats]); // eslint-disable-line react-hooks/exhaustive-deps
  const qs = q.trim().toLowerCase();
  const matches = searchCats(d, q, tr).filter(v => !needSub || v[1]);
  const exact0 = findCat(d, q) ?? matches.find(v => tr(catLabel(v)).toLowerCase() === qs) ?? null;
  const exact = exact0 && (!needSub || exact0[1]) ? exact0 : null;
  const pick = (v: CatPick) => { onChange(v); setEditing(false); setQ(''); setMaking(false); setOpenF(null); setInner(''); };
  /** A new name: a subcategory in `folder`, or a folder of its own (folder = ''). */
  const create = (folder: string) => {
    const n = q.trim(); if (!n) return;
    setData(x => (folder ? addCat(x, folder, n) : addCat(x, n)));
    pick(folder ? [folder, n] : [n, '']);
  };
  const on = (v: CatPick) => v[0] === cat && v[1] === sub;
  const chip = (v: CatPick, key: string, hint?: boolean) => (
    <button key={key} className="chip1" onClick={() => pick(v)} aria-pressed={on(v)} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, background: on(v) ? 'var(--action)' : 'var(--color-neutral-100)', color: on(v) ? 'var(--action-ink)' : TEXT, fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
      <span className="chip1">{catLabel(v)}</span>{hint && v[1] && <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.7 }}>{v[0]}</span>}
    </button>
  );
  const head = (t: string) => <span style={{ margin: '6px 8px 0', fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{t}</span>;

  if (cat && !editing) {
    const h = catHue(cat);
    return (
      <div style={{ background: 'var(--surface)', borderRadius: compact ? 16 : 20, padding: compact ? 8 : 10, display: 'flex', alignItems: 'center', gap: 10 }}>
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
          placeholder="Search or create a category" aria-label="Search categories" autoFocus={!!cat}
          style={{ flex: 1, minWidth: 0, height: 42, border: 0, background: 'transparent', color: TEXT, fontSize: 17, outline: 'none' }} />
        {cat && <button onClick={() => { setEditing(false); setQ(''); setMaking(false); }} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 4 }}>Cancel</button>}
      </div>
      {!qs ? <>
        {recent.length > 0 && <>{head('Recent')}<div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 4px' }}>{recent.map(v => chip(v, 'r' + v.join('/')))}</div></>}
        {!browse && <button onClick={() => setBrowse(true)} style={{ alignSelf: 'flex-start', margin: '2px 4px 4px', height: 32, padding: '0 12px', borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>See folders</button>}
        {browse && head('Folders')}
        {browse && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 4px 4px' }}>
          {d.cats.map(k => {
            const isOpen = openF === k.name, h = catHue(k.name);
            return (
              <button key={k.name} className="chip1" onClick={() => (k.subs.length || needSub ? setOpenF(isOpen ? null : k.name) : pick([k.name, '']))} aria-expanded={k.subs.length || needSub ? isOpen : undefined}
                style={{ height: 34, padding: '0 12px 0 6px', borderRadius: 999, border: 0, background: isOpen ? ink(h) : tint(h), color: isOpen ? 'var(--on-text)' : ink(h), fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
                <FolderIcon hue={h} name={k.icon ? k.name : undefined} size={k.icon ? 28 : 22} plain={isOpen} /><span className="chip1">{k.name}</span>
              </button>
            );
          })}
        </div>}
        {browse && openF && (() => { const k = d.cats.find(x => x.name === openF); return k && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 8, margin: '0 4px', borderRadius: 14, background: tint(catHue(k.name)) }}>
            {!needSub && chip([k.name, ''], 'f', false)}
            {k.subs.map(s => chip([k.name, s], 's' + s))}
            {needSub && <span style={{ display: 'flex', alignItems: 'center', height: 34, borderRadius: 999, background: 'var(--surface)', padding: '0 4px 0 12px', gap: 4 }}>
              <input value={inner} onChange={e => setInner(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && inner.trim()) { e.preventDefault(); setData(x => addCat(x, k.name, inner)); pick([k.name, inner.trim()]); } }} placeholder={k.subs.length ? 'New' : `What goes in ${k.name}?`} aria-label={`New in ${k.name}`} style={{ width: k.subs.length ? 70 : 150, border: 0, background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 600, outline: 'none', padding: 0 }} />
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
