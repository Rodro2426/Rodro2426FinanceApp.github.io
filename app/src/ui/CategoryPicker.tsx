// "What was it?": your recent categories, then each pocket with its categories, then Fixed & other (no pocket).
// The search finds a category or creates one (asking which pocket it comes out of). Once chosen, it shows as one row.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { setData, useApp } from '../lib/store';
import { catOf, ctxOf, fmt, initialOf, livePockets, pocketStats } from '../lib/derive';
import { catsOfPocket, pocketOfCat, setCatPocket } from '../lib/pocketCats';
import { tr } from '../lib/i18n';
import { PocketDot } from './bits';
import { TEXT, ink, tint } from '../lib/constants';
import * as I from './icons';
import { INCOME_CATS } from '../lib/reports';

export type CatPick = [string, string];
/** A steady color per category name, so the same category always looks the same. */
export const catHue = (name: string) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

/** The last categories used (newest first, no repeats). */
export function recentCats(expenses: { ts: number; cat: string; sub: string; p: string }[], n = 3): CatPick[] {
  const out: CatPick[] = [], seen = new Set<string>();
  for (const e of [...expenses].sort((a, b) => b.ts - a.ts)) {
    const [c, s] = catOf(e as Parameters<typeof catOf>[0]);
    if (!c || seen.has(c)) continue;
    seen.add(c); out.push([c, s]);
    if (out.length >= n) break;
  }
  return out;
}

export function CategoryPicker({ value, onChange, compact }: { value: CatPick; onChange: (v: CatPick) => void; compact?: boolean }) {
  const { data: d } = useApp();
  const [cat] = value;
  const [editing, setEditing] = useState(!cat);
  // A value set from outside (autofill, undo) shows as chosen, or reopens the list when cleared.
  useEffect(() => setEditing(!cat), [cat]);
  const [q, setQ] = useState('');
  const [making, setMaking] = useState(false);
  const c = ctxOf(d);
  const pockets = livePockets(d).map(p => pocketStats(d, p.id, c)!);
  const recent = useMemo(() => recentCats(d.expenses, 4).map(v => v[0]).filter(n => d.cats.some(k => k.name === n)), [d.expenses, d.cats]);
  const qs = q.trim().toLowerCase();
  const matches = qs ? d.cats.filter(k => tr(k.name).toLowerCase().includes(qs) || k.name.toLowerCase().includes(qs)).map(k => k.name).slice(0, 12) : [];
  const exact = d.cats.find(k => k.name.toLowerCase() === qs || tr(k.name).toLowerCase() === qs);
  const pick = (n: string) => { onChange([n, '']); setEditing(false); setQ(''); setMaking(false); };
  const create = (pocket: string) => {
    const n = q.trim(); if (!n) return;
    setData(x => setCatPocket(x, n, pocket));
    pick(n);
  };
  const noPockets = pockets.length === 0;
  const where = (n: string) => { const id = pocketOfCat(d, n); return id ? pockets.find(x => x.id === id)?.name ?? '' : ''; };

  const chip = (n: string, key: string) => {
    const on = n === cat;
    return <button key={key} onClick={() => pick(n)} aria-pressed={on} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, background: on ? 'var(--action)' : 'var(--color-neutral-100)', color: on ? 'var(--action-ink)' : TEXT, fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{n}</button>;
  };
  const group = (title: string, note: string, names: string[], icon: ReactNode, key: string) => names.length > 0 && (
    <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {icon}
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
        {note && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{note}</span>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{names.map(n => chip(n, key + n))}</div>
    </div>
  );
  const fixedIcon = <span style={{ width: 24, height: 24, borderRadius: 8, background: 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, flex: 'none' }}>📌</span>;

  if (cat && !editing) {
    const h = catHue(cat), from = where(cat);
    return (
      <div style={{ background: 'var(--surface)', borderRadius: compact ? 16 : 20, padding: compact ? 8 : 10, display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ width: 36, height: 36, borderRadius: 14, background: tint(h), color: ink(h), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800, flex: 'none' }}>{initialOf(cat)}</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cat}</span>
          {!noPockets && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{from ? `From ${from}` : 'Fixed & other · no pocket'}</span>}
        </span>
        <button onClick={() => setEditing(true)} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Change</button>
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--surface)', borderRadius: compact ? 16 : 20, padding: compact ? 8 : 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '0 12px' }}>
        <I.Search size={16} color="var(--color-neutral-600)" />
        <input value={q} onChange={e => { setQ(e.target.value); setMaking(false); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (exact) pick(exact.name); else if (matches.length) pick(matches[0]); else if (qs) { if (noPockets) create(''); else setMaking(true); } } }}
          placeholder="Search or create a category" aria-label="Search categories" autoFocus={!!cat}
          style={{ flex: 1, minWidth: 0, height: 42, border: 0, background: 'transparent', color: TEXT, fontSize: 17, outline: 'none' }} />
        {cat && <button onClick={() => { setEditing(false); setQ(''); setMaking(false); }} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 4 }}>Cancel</button>}
      </div>
      {!qs ? <>
        {group('Recent', '', recent, null, 'r')}
        {pockets.map(st => group(st.name, st.left >= 0 ? `${fmt(st.left)} left` : `${fmt(-st.left)} over`, catsOfPocket(d, st.id), <PocketDot st={st} size={24} fs={12} bg={tint(st.hue)} color={ink(st.hue)} radius={8} />, st.id))}
        {noPockets ? group('Your categories', '', catsOfPocket(d, ''), null, 'all') : group('Fixed & other', 'no pocket', catsOfPocket(d, ''), fixedIcon, 'fixed')}
      </> : <>
        {matches.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 4px' }}>{matches.map(n => chip(n, 'm' + n))}</div>}
        {!exact && (!making ? (
          <button onClick={() => (noPockets ? create('') : setMaking(true))} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 8px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ width: 30, height: 30, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Plus size={14} sw={2.5} /></span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Create “{q.trim()}”</span>
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 4px' }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{`Which pocket does “${q.trim()}” come out of?`}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {pockets.map(st => <button key={st.id} onClick={() => create(st.id)} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, background: tint(st.hue), color: ink(st.hue), fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{st.name}</button>)}
              <button onClick={() => create('')} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Fixed & other</button>
            </div>
          </div>
        ))}
      </>}
    </div>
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
        <span style={{ margin: '4px 8px 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>Recent</span>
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
