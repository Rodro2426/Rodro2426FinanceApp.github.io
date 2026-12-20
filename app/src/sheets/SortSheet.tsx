// Sorting expenses saved without a category (Home's "You have N expenses without a category"): one at a time, newest
// first. The search finds folders, subcategories and #tags. A tag is added and you stay; a category files the expense (its
// pocket doesn't change) and the next one shows. Skip leaves it for later.
import { useState } from 'react';
import { useApp, setData, flash } from '../lib/store';
import { TEXT, HUES, ink, tint } from '../lib/constants';
import { byDateDesc, fmt } from '../lib/derive';
import { shortDate } from '../lib/dates';
import { tr } from '../lib/i18n';
import { UNCAT, catLabel, findCat, searchCats, uncategorized } from '../lib/folders';
import { addCat } from '../lib/categories';
import { recentCats } from '../ui/CategoryPicker';
import { SheetFrame, useSheetClose } from './Sheet';
import * as I from '../ui/icons';

export function SortSheet() {
  const { data: d } = useApp();
  const close = useSheetClose();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const all = uncategorized(d).sort(byDateDesc);
  const left = all.filter(e => !skipped.includes(e.id));
  const e = left[0];
  const qs = q.trim().toLowerCase().replace(/^#/, '');
  const has = (s: string) => s.toLowerCase().includes(qs) || tr(s).toLowerCase().includes(qs);
  const recent = recentCats(d.expenses, 6).filter(v => d.cats.some(k => k.name === v[0] && (!v[1] || k.subs.includes(v[1]))));
  const cats: [string, string][] = qs ? searchCats(d, q, tr) : recent.length ? recent : d.cats.slice(0, 6).map(k => [k.name, '']);
  // Tags show as "#name" in the app's language, so match that too.
  const tags = qs ? d.tags.filter(t => has(t) || tr('#' + t).toLowerCase().includes(qs)) : d.tags;
  const exact = !!findCat(d, qs) || d.cats.some(k => tr(k.name).toLowerCase() === qs || k.subs.some(s => tr(s).toLowerCase() === qs)) || d.tags.includes(qs);
  const pocketName = (id: string) => d.pockets.find(p => p.id === id)?.name ?? 'No pocket';

  if (!e) return (
    <SheetFrame title="Sort expenses">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '30px 10px', textAlign: 'center' }}>
        <span style={{ fontSize: 40 }}>✓</span>
        <span style={{ fontSize: 20, fontWeight: 800 }}>{all.length ? 'Only the skipped ones are left' : 'All sorted'}</span>
        <span style={{ fontSize: 14, color: 'var(--color-neutral-700)' }}>{all.length ? 'You can sort them later from Home.' : 'Every expense has a category.'}</span>
        <button onClick={close} style={{ marginTop: 10, height: 48, padding: '0 28px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Done</button>
      </div>
    </SheetFrame>
  );

  const file = ([cat, sub]: [string, string]) => {
    setData(x => ({ expenses: x.expenses.map(y => (y.id === e.id ? { ...y, cat, sub } : y)) }));
    setQ(''); flash(`${e.note || 'Expense'} → ${catLabel([cat, sub])}`);
  };
  const create = () => {
    const n = q.trim().replace(/^#/, ''); if (!n) return;
    // A new category goes in Other; it can be moved to its folder from Insights → Categories.
    setData(x => addCat(x, 'Other', n));
    file(['Other', n]);
  };
  const flipTag = (t: string) => setData(x => ({ expenses: x.expenses.map(y => (y.id === e.id ? { ...y, tags: y.tags.includes(t) ? y.tags.filter(z => z !== t) : [...y.tags, t] } : y)) }));
  const chip = (label: string, on: boolean, onClick: () => void, key: string, hue?: number) => (
    <button key={key} onClick={onClick} aria-pressed={on} style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: on ? (hue === undefined ? 'var(--action)' : ink(hue)) : hue === undefined ? 'var(--color-neutral-100)' : tint(hue), color: on ? 'var(--on-text)' : hue === undefined ? TEXT : ink(hue), fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>
  );
  const head = (t: string) => <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)', margin: '6px 4px 0' }}>{t}</span>;

  return (
    <SheetFrame title="Sort expenses">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)', margin: '0 4px' }}>{`${all.length - left.length + 1} of ${all.length}`}</span>
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span translate="no" style={{ fontSize: 18, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.note || UNCAT}</span>
            <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{[shortDate(e.date), pocketName(e.p), ...e.tags.map(t => '#' + t)].join(' · ')}</span>
          </span>
          <span style={{ fontSize: 20, fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(e.amt)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', borderRadius: 16, padding: '0 14px' }}>
          <I.Search size={16} color="var(--color-neutral-600)" />
          <input value={q} onChange={x => setQ(x.target.value)} onKeyDown={x => { if (x.key === 'Enter' && qs) { if (cats.length) file(cats[0]); else if (!exact) create(); } }}
            placeholder="Search a category or #tag" aria-label="Search a category or tag" autoComplete="off"
            style={{ flex: 1, minWidth: 0, height: 46, border: 0, background: 'transparent', color: TEXT, fontSize: 17, outline: 'none' }} />
        </div>
        {head(qs ? 'Categories' : 'Recent categories')}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {cats.map(v => chip(catLabel(v), false, () => file(v), 'c' + v.join('/')))}
          {qs && !exact && <button onClick={create} style={{ height: 36, padding: '0 14px', borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><I.Plus size={13} sw={2.5} />{`Create “${q.trim().replace(/^#/, '')}”`}</button>}
          {qs && !cats.length && exact && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>No categories match.</span>}
        </div>
        {tags.length > 0 && <>
          {head('Tags')}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{tags.map(t => chip('#' + t, e.tags.includes(t), () => flipTag(t), 't' + t, HUES[Math.max(0, d.tags.indexOf(t)) % HUES.length]))}</div>
        </>}
        <button onClick={() => { setSkipped(s => [...s, e.id]); setQ(''); }} style={{ alignSelf: 'center', marginTop: 8, height: 44, padding: '0 22px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Skip for now</button>
      </div>
    </SheetFrame>
  );
}
