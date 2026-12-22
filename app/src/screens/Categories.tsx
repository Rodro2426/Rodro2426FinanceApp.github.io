// Categories hub: spending by category, and your categories: create, rename (or merge), delete, and move
// transactions between them.
import { flushSync } from 'react-dom';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getLang, tr } from '../lib/i18n';
import { SwipeRow } from '../ui/SwipeRow';
import { useApp, openSheet, setData, setUI, flash } from '../lib/store';
import { HUES, LINE, RED, TEXT, ink, mid, tint } from '../lib/constants';
import { byDateDesc, catName, catOf, ctxOf, fmt, initialOf, pctOf, plural, myExpenses } from '../lib/derive';
import type { Expense } from '../lib/types';
import { UNCAT } from '../lib/folders';
import { CategoryPicker, FolderIcon, catHue } from '../ui/CategoryPicker';
import { HuePicker } from '../ui/HuePicker';
import { POCKET_ICONS, glyph, lastEmoji } from '../ui/PocketIcons';
import { useDesk } from '../ui/Desk';
import { inRange, monthKey, relDay, monthName, prevMonthKey, shortDate } from '../lib/dates';
import { addCat, togglePin, expenseCatClash, incomeCatClash, moveExpenses, moveIncomes, renameExpenseCat, renameIncomeCat, renameSub, subClash } from '../lib/categories';
import { allIncomeCats, incCatOf, incomeCatList, realIncomes } from '../lib/reports';
import { Bar, ExpRow, Segmented, expView, textInput } from '../ui/bits';
import * as I from '../ui/icons';
import { ReportIcon, SubLayer, SubPage } from './Reports';

/** The side you were looking at, so coming back from a transaction returns to it. */
let lastKind: 'expense' | 'income' = 'expense';
export default function CategoriesPage() {
  const [kind, setKindState] = useState(lastKind);
  const setKind = (k: 'expense' | 'income') => { lastKind = k; setKindState(k); };
  // Leaving Categories and coming back starts at all the folders, on the year.
  useEffect(() => () => { lastFolder = null; lastSpan = 'all'; }, []);
  return (
    <SubPage title="Categories" icon={<ReportIcon icon="pie" tone="#e5484d" size={30} />} back={() => setUI({ page: null })} backLabel="Back to insights">
      <Segmented items={[['expense', 'Expenses'], ['income', getLang() === 'es' ? 'Ingresos' : 'Income']]} value={kind} onPick={setKind} mt={0} />
      {kind === 'expense' ? <Folders /> : <><CategoryTable kind="income" /><IncomeCategories /></>}
    </SubPage>
  );
}

/** A name box with Save; when the new name already exists, the button merges instead. */
function NameEditor({ name, clash, onSave }: { name: string; clash: (to: string) => string | null; onSave: (to: string) => void }) {
  // A built-in name shows in your language; saving it unchanged keeps the built-in one.
  const shown = tr(name);
  const [v, setV] = useState(shown);
  const changed = v.trim() !== '' && v.trim() !== shown && v.trim() !== name, into = changed ? clash(v) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && changed) onSave(v); }} aria-label={`Name of ${shown}`} style={{ ...textInput, flex: 1, padding: '9px 14px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
        {changed && <button onClick={() => onSave(v)} style={{ ...small, background: into ? 'var(--color-accent)' : TEXT, color: into ? '#fff' : 'var(--on-text)' }}>{into ? 'Merge' : 'Save'}</button>}
      </div>
      {into && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-accent-800)' }}>{`${tr(into)} already exists. Merging moves everything from ${shown} into it.`}</span>}
    </div>
  );
}

const small = { height: 34, padding: '0 14px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' as const };
const selectStyle = { flex: 1, minWidth: 0, height: 38, borderRadius: 14, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 600, padding: '0 10px' } as const;

/**
 * A category's transactions, newest first. Tick some, pick where they go, tap Move.
 * Tapping a transaction opens its full edit screen.
 */
function TxnMover({ rows, kind, targets, onMove, labelOf = t => t }: {
  rows: { id: string; date: string; ts: number; note: string; meta: string; amt: number }[];
  kind: 'expense' | 'income';
  targets: string[];
  onMove: (ids: string[], cat: string) => void;
  labelOf?: (t: string) => string;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [to, setTo] = useState(targets[0] ?? '');
  const list = [...rows].sort(byDateDesc);
  const shown = all ? list : list.slice(0, 15);
  const live = sel.filter(id => rows.some(r => r.id === id));
  const toggle = (id: string) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const move = () => { onMove(live, to); setSel([]); };
  if (!rows.length) return <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{kind === 'expense' ? 'No expenses in this category yet.' : 'No incomes in this category yet.'}</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{kind === 'expense' ? plural(rows.length, 'expense') : plural(rows.length, 'income')}</span>
        <button onClick={() => setSel(live.length === rows.length ? [] : rows.map(r => r.id))} style={{ border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{live.length === rows.length ? 'Select none' : 'Select all'}</button>
      </div>
      {live.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--color-neutral-100)', borderRadius: 14, padding: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{live.length === 1 ? 'Move 1 transaction to' : `Move ${live.length} transactions to`}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <select value={to} onChange={e => setTo(e.target.value)} aria-label="Move to category" style={{ ...selectStyle, background: 'var(--surface)' }}>
              {targets.map(t => <option key={t} value={t}>{labelOf(t)}</option>)}
            </select>
          </div>
          <button onClick={move} style={{ ...small, alignSelf: 'flex-start', background: 'var(--action)', color: 'var(--action-ink)' }}>Move</button>
        </div>
      )}
      <div>
        {shown.map((r, i) => {
          const on = live.includes(r.id);
          return (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i === shown.length - 1 ? 0 : `1px solid ${LINE}` }}>
              <button onClick={() => toggle(r.id)} aria-pressed={on} aria-label={`Select ${r.note}`} style={{ width: 26, height: 26, borderRadius: 999, border: `2px solid ${on ? 'var(--color-accent)' : 'var(--color-neutral-300)'}`, background: on ? 'var(--color-accent)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}>{on && <I.Check size={13} sw={3} />}</button>
              <button onClick={() => openSheet({ name: 'txn', kind, id: r.id })} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, border: 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', padding: 0, font: 'inherit' }}>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.note}</span>
                  <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.meta}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{kind === 'income' ? '+' : ''}{fmt(r.amt)}</span>
              </button>
            </div>
          );
        })}
      </div>
      {list.length > 15 && <button onClick={() => setAll(v => !v)} style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: '4px 0' }}>{all ? 'Show less' : `See all ${list.length}`}</button>}
    </div>
  );
}

/** Income categories: open one to rename it, see and move its incomes, or delete it. */
function IncomeCategories() {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [name, setName] = useState('');
  const list = incomeCatList(d);
  const got = (k: string) => realIncomes(d).filter(t => monthKey(t.date) === c.month && incCatOf(d, t) === k).reduce((a, t) => a + t.amt, 0);
  const acct = (id: string) => d.accounts.find(a => a.id === id)?.name ?? '';
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (list.some(k => k.toLowerCase() === n.toLowerCase())) { flash(`${n} already exists`); return; }
    setData(x => ({ incCats: [...incomeCatList(x), n] }));
    setName(''); setOpen(n); flash(`${n} created`);
  };
  const del = (k: string) => {
    if (confirm !== k) { setConfirm(k); return; }
    setData(x => ({ incCats: incomeCatList(x).filter(y => y !== k) }));
    setConfirm(null); setOpen(null); flash(`${k} deleted`);
  };
  const rename = (k: string, to: string) => {
    const into = incomeCatClash(d, k, to), target = into ?? to.trim();
    setData(x => renameIncomeCat(x, k, to) ?? {});
    setOpen(target); flash(into ? `${k} merged into ${into}` : `Renamed to ${target}`);
  };
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 4px 0', gap: 8 }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Income categories</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{plural(list.length, 'category', 'categories')}</span>
      </div>
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
        {list.map((k, i) => {
          const g = got(k), isOpen = open === k;
          const rows = d.incomes.filter(t => incCatOf(d, t) === k && !t.interest).map(t => ({ id: t.id, date: t.date, ts: t.ts, note: t.note || k, meta: [shortDate(t.date), acct(t.a)].filter(Boolean).join(' · '), amt: t.amt }));
          return (
            <div key={k} style={{ borderBottom: i === list.length - 1 ? 0 : `1px solid ${LINE}` }}>
              <button onClick={() => { setOpen(isOpen ? null : k); setConfirm(null); }} aria-expanded={isOpen}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', border: 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
                <span style={{ width: 12, height: 12, borderRadius: 999, background: 'oklch(0.62 0.12 160)', flex: 'none' }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k}</span>
                {g > 0 && <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--ok-ink)' }}>+{fmt(g)}</span>}
                <span style={{ display: 'flex', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: 'var(--color-neutral-500)' }}><I.Chevron size={16} /></span>
              </button>
              {isOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 0 14px 22px' }}>
                  <NameEditor key={k} name={k} clash={to => incomeCatClash(d, k, to)} onSave={to => rename(k, to)} />
                  <TxnMover rows={rows} kind="income" targets={list.filter(x => x !== k)} onMove={(ids, to) => { setData(x => moveIncomes(x, ids, to)); flash(ids.length === 1 ? `Moved 1 income to ${to}` : `Moved ${ids.length} incomes to ${to}`); }} />
                  <button onClick={() => del(k)} style={{ ...small, alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-accent-100)', color: RED }}>
                    <I.Trash size={14} />{confirm === k ? 'Tap again to delete' : 'Delete category'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {list.length === 0 && <span style={{ display: 'block', padding: '12px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>Create at least one so you can file your incomes.</span>}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="New category, like Rent" aria-label="New income category" style={{ ...textInput, flex: 1 }} />
        <button onClick={add} disabled={!name.trim()} style={{ ...small, height: 50, padding: '0 18px', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--action)', color: 'var(--action-ink)', opacity: name.trim() ? 1 : 0.4 }}><I.Plus size={16} />Create</button>
      </div>
      <span style={{ margin: '0 4px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Deleting a category only removes it from these lists. Expenses and incomes already in it keep their category, so your history doesn't change.</span>
    </>
  );
}

type Span = 'month' | 'year' | 'all';
export const ALL_TIME = 'all time';
/** "Spent in May", or "Spent, all time" when the span has no end. */
export const inWhen = (what: string, when: string) => when === ALL_TIME ? `${what}, all time` : `${what} in ${when}`;
/** Opens on the whole year; a tap on the month or the week sticks while you move around inside Categories. */
let lastSpan: Span = 'all';
/** The folder you had open (while you stay in Categories). */
let lastFolder: string | null = null;

/**
 * Expense categories as folders: a grid of folders with what each one took in the week, month or year. Tapping one
 * opens it: what's inside (its subcategories), its expenses, and the tools to rename, add, move and delete.
 */
function Folders() {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [span, setSpanState] = useState<Span>(lastSpan);
  const setSpan = (k: Span) => { lastSpan = k; setSpanState(k); };
  const [openF, setOpenState] = useState<string | null>(lastFolder);
  const setOpen = (f: string | null) => { lastFolder = f; setOpenState(f); window.scrollTo?.({ top: 0 }); };
  const [adding, setAdding] = useState<string | null>(null);
  const year = c.month.slice(0, 4);
  const inSpan = (date: string) => span === 'all' || (span === 'month' ? monthKey(date) === c.month : date.startsWith(year));
  const exps = myExpenses(d).filter(e => inSpan(e.date) && catOf(e)[1] !== 'Balance adjustment');
  const when = { month: monthName(c.month), year, all: ALL_TIME }[span];
  const sums = new Map<string, { sum: number; n: number }>();
  exps.forEach(e => { const f = catOf(e)[0], x = sums.get(f) ?? { sum: 0, n: 0 }; x.sum += e.amt; x.n++; sums.set(f, x); });
  const names = [...new Set([...d.cats.map(k => k.name), ...sums.keys()])];
  const total = exps.reduce((a, e) => a + e.amt, 0);
  const rows = names.map(f => ({ f, ...(sums.get(f) ?? { sum: 0, n: 0 }), subs: d.cats.find(k => k.name === f)?.subs.length ?? 0 }))
    .sort((a, b) => b.sum - a.sum || names.indexOf(a.f) - names.indexOf(b.f));
  const top = rows[0]?.sum || 1;
  const spanPick = <Segmented items={[['month', 'Month'], ['year', 'Year'], ['all', 'All-time']]} value={span} onPick={setSpan} mt={0} />;
  const addFolder = () => {
    const n = (adding ?? '').trim();
    if (n && !d.cats.some(k => k.name.toLowerCase() === n.toLowerCase())) { setData(x => addCat(x, n)); flash(`${n} created`); }
    setAdding(null);
  };
  return (
    <>
      {spanPick}
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{inWhen('Spent', when)}</span>
        <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(total)}</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{`${plural(rows.filter(r => r.sum > 0).length, 'folder')} · ${plural(exps.length, 'expense')}`}</span>
        {total > 0 && <div aria-hidden="true" style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', gap: 2, marginTop: 8 }}>
          {rows.filter(r => r.sum > 0).map(r => <span key={r.f} style={{ flex: r.sum, background: r.f === UNCAT ? 'var(--color-neutral-300)' : mid(catHue(r.f)) }} />)}
        </div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
        {rows.map(r => {
          const h = catHue(r.f), unc = r.f === UNCAT;
          return (
            <button key={r.f} onClick={() => setOpen(r.f)} aria-label={`${tr(r.f)}, ${fmt(r.sum)}`} className="hv-n100"
              style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: 14, borderRadius: 22, border: 0, background: 'var(--surface)', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit', opacity: r.sum > 0 ? 1 : 0.72 }}>
              {unc ? <span aria-hidden="true" style={{ width: 44, height: 35, borderRadius: 10, border: '2px dashed var(--color-neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-neutral-600)', fontSize: 16, fontWeight: 800 }}>?</span>
                : <FolderIcon hue={h} name={r.f} size={44} />}
              {r.subs > 0 && <span style={{ position: 'absolute', top: 16, right: 14, fontSize: 11.5, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{`${r.subs} inside`}</span>}
              <span style={{ marginTop: 8, fontSize: 15, fontWeight: 700, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.f}</span>
              <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmt(r.sum)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{plural(r.n, 'expense')}</span>
              <span style={{ alignSelf: 'stretch', marginTop: 8 }}><Bar h={5} pct={pctOf(r.sum, top)} track="var(--color-neutral-100)" fill={unc ? 'var(--color-neutral-400)' : mid(h)} /></span>
            </button>
          );
        })}
        {adding === null
          ? <button onClick={() => setAdding('')} style={{ minHeight: 120, borderRadius: 22, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Plus size={18} sw={2.5} />New folder</button>
          : <div style={{ borderRadius: 22, background: 'var(--surface)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
            <input autoFocus value={adding} onChange={e => setAdding(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addFolder(); if (e.key === 'Escape') setAdding(null); }} placeholder="Name, like Pets" aria-label="New folder" style={{ ...textInput, padding: '9px 12px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
            <button onClick={addFolder} style={{ ...small, background: TEXT, color: 'var(--on-text)' }}>Add</button>
          </div>}
      </div>
      {openF && names.includes(openF) && (
        <SubLayer title={tr(openF)} back={() => setOpen(null)} backLabel="All folders">
          {spanPick}
          <FolderPage name={openF} exps={exps} total={total} when={when} onBack={() => setOpen(null)} onRenamed={setOpen} />
        </SubLayer>
      )}
    </>
  );
}

/** The ways to sort what's inside a folder. */
const SORTS: ['high' | 'low' | 'az', string][] = [['high', 'High to low'], ['low', 'Low to high'], ['az', 'A to Z']];

/** What a folder shows: the first letter of its name, one of our icons, or any emoji. Three folders to choose from, each drawn as it would look. */
function FolderIconPicker({ name, hue, value, onChange }: { name: string; hue: number; value?: string; onChange: (icon?: string) => void }) {
  const desk = useDesk();
  const saved = !value ? 'letter' : value.startsWith('pk:') ? 'icon' : 'emoji';
  const [mode, setMode] = useState<'letter' | 'icon' | 'emoji'>(saved);
  const box = useRef<HTMLInputElement>(null);
  const pick = (m: typeof mode) => {
    // Shown right away so the phone's keyboard opens with this same tap.
    flushSync(() => setMode(m));
    if (m === 'letter') onChange(undefined);
    if (m === 'emoji') box.current?.focus();
  };
  const opts: [typeof mode, string, string][] = [['letter', 'Letter', ''], ['icon', 'Icon', saved === 'icon' ? value! : 'pk:cart'], ['emoji', 'Emoji', saved === 'emoji' ? value! : '😀']];
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        {opts.map(([m, label, icon]) => (
          <button key={m} onClick={() => pick(m)} aria-pressed={mode === m} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '12px 6px 10px', borderRadius: 18, border: 0, boxShadow: mode === m ? `inset 0 0 0 2px ${mid(hue)}` : 'none', background: mode === m ? tint(hue) : 'var(--color-neutral-100)', color: mode === m ? ink(hue) : TEXT, font: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <FolderIcon hue={hue} name={name} icon={icon} size={44} />{label}
          </button>
        ))}
      </div>
      {mode === 'letter' && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>The first letter of its name. It's what a folder shows if you don't pick anything.</span>}
      {mode === 'icon' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(38px,1fr))', gap: 4 }}>
        {POCKET_ICONS.map(i => <button key={i.code} aria-label={i.name} aria-pressed={value === i.code} onClick={() => onChange(i.code)} style={{ height: 40, borderRadius: 14, border: 0, background: value === i.code ? tint(hue) : 'transparent', color: value === i.code ? ink(hue) : 'var(--brand)', fontSize: 21, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{glyph(i.code)}</button>)}
      </div>}
      {mode === 'emoji' && <>
        <input ref={box} aria-label="Type or choose an emoji" placeholder="Type or choose an emoji" autoComplete="off" enterKeyHint="done" value={saved === 'emoji' ? value : ''}
          onChange={e => { const m = lastEmoji(e.target.value); if (m) { onChange(m); e.target.blur(); } }}
          style={{ ...textInput, padding: '9px 14px', fontSize: 17, background: 'var(--color-neutral-100)' }} />
        <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{desk ? 'To open the emojis: Control + Command + Space on a Mac, or Windows + period on Windows.' : "Pick any emoji from your phone's keyboard."}</span>
      </>}
    </>
  );
}

/** An opened folder: its total, what's inside (tap one to see its expenses), its expenses, and editing it (name, color, delete). */
function FolderPage({ name, exps, total, when, onBack, onRenamed }: { name: string; exps: Expense[]; total: number; when: string; onBack: () => void; onRenamed: (to: string) => void }) {
  const { data: d } = useApp();
  const [sub, setSubState] = useState<string | null>(null);
  const setSub = (s: string | null) => { setSubState(s); setSubEdit(false); window.scrollTo?.({ top: 0 }); };
  const [sorting, setSorting] = useState(false);
  const [subEdit, setSubEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [newSub, setNewSub] = useState<string | null>(null);
  const k = d.cats.find(x => x.name === name), unc = name === UNCAT, h = catHue(name);
  const mine = exps.filter(e => catOf(e)[0] === name);
  const sum = mine.reduce((a, e) => a + e.amt, 0);
  const bySub = new Map<string, { sum: number; n: number; last?: Expense }>();
  (k?.subs ?? []).forEach(s => bySub.set(s, { sum: 0, n: 0 }));
  mine.forEach(e => { const s = catOf(e)[1], x = bySub.get(s) ?? { sum: 0, n: 0 }; x.sum += e.amt; x.n++; if (!x.last || byDateDesc(e, x.last) < 0) x.last = e; bySub.set(s, x); });
  const today = ctxOf(d).today;
  const order = d.settings.catSort ?? 'high', pinned = (s: string) => !!k?.pins?.includes(s);
  const subRows = [...bySub].filter(([s]) => s).sort((a, b) => Number(pinned(b[0])) - Number(pinned(a[0]))
    || (order === 'az' ? 0 : order === 'low' ? a[1].sum - b[1].sum : b[1].sum - a[1].sum) || tr(a[0]).localeCompare(tr(b[0]), getLang()));
  const rename = (to: string) => {
    const into = expenseCatClash(d, name, to), target = into ?? to.trim();
    // A folder keeps its color when renamed (the color comes from the name otherwise).
    setData(x => { const r = renameExpenseCat(x, name, to); return r && !into ? { ...r, cats: r.cats!.map(y => (y.name === target && y.hue === undefined ? { ...y, hue: h } : y)) } : r ?? {}; });
    onRenamed(target); flash(into ? `${name} merged into ${into}` : `Renamed to ${target}`);
  };
  const recolor = (hue: number) => setData(x => ({ cats: x.cats.map(y => (y.name === name ? { ...y, hue } : y)) }));
  const reicon = (icon?: string) => setData(x => ({ cats: x.cats.map(y => (y.name === name ? { ...y, icon } : y)) }));
  const del = (x?: string) => openSheet({ name: 'deleteCat', folder: name, sub: x });
  const pin = (x: string) => setData(y => togglePin(y, name, x));
  const addSub = () => { const n = (newSub ?? '').trim(); if (n) setData(x => addCat(x, name, n)); setNewSub(null); };
  // The total drawn as a folder: a tab and back in the folder's color, papers peeking out (what's inside, or the latest
  // expenses), and the front with a label holding its name and the total, big.
  const hero = (title: string, kicker: string | null, amt: number, line: string, papers: string[], edit?: ReactNode, pct?: number) => {
    const back = unc ? 'var(--color-neutral-400)' : mid(h), front = unc ? 'var(--surface)' : tint(h), fg = unc ? TEXT : ink(h);
    const top = papers.length ? 60 : 30;
    const shade = 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(0,0,0,0.12))';
    return (
      <div className="folder-hero" style={{ position: 'relative', paddingTop: top, filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.12)) drop-shadow(0 2px 3px rgba(0,0,0,0.08))' }}>
        {/* tab and back of the folder */}
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: 'min(40%, 230px)', height: 34, borderRadius: '18px 22px 0 0', background: `${shade}, ${back}`, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)' }} />
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 16, bottom: 30, borderRadius: '0 26px 26px 26px', background: `${shade}, ${back}`, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3)' }} />
        {/* papers: ruled sheets with a folded corner */}
        {papers.slice(0, 3).map((t, i, all) => (
          <span key={t + i} aria-hidden="true" translate="no" style={{ position: 'absolute', top: 24 + (all.length - 1 - i) * 5, left: `calc(6% + ${i} * min(${all.length > 1 ? 84 / all.length - 2 : 0}%, 150px))`, width: `min(${all.length > 1 ? 84 / all.length + 6 : 70}%, 180px)`, height: 60, borderRadius: '8px 14px 8px 8px', background: 'repeating-linear-gradient(180deg, transparent 0 25px, rgba(120,130,160,0.16) 25px 26px), var(--paper)', boxShadow: '0 2px 6px rgba(0,0,0,0.16), inset 0 0 0 1px rgba(0,0,0,0.04)', transform: `rotate(${[-3.5, 2, -1.2][i]}deg)`, padding: '7px 10px', fontSize: 12.5, fontWeight: 800, color: 'var(--paper-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <span style={{ position: 'absolute', top: 0, right: 0, width: 12, height: 12, background: 'linear-gradient(225deg, var(--paper-fold) 50%, transparent 50%)', borderBottomLeftRadius: 4 }} />
            {tr(t)}
          </span>
        ))}
        {/* front */}
        <div style={{ position: 'relative', background: `linear-gradient(180deg, rgba(255,255,255,var(--fold-gloss)), rgba(255,255,255,0) 40%), ${front}`, color: fg, borderRadius: 26, padding: '16px 18px 18px', display: 'flex', flexDirection: 'column', gap: 2, boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.55), 0 -6px 14px rgba(0,0,0,0.10)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', background: 'var(--surface)', color: TEXT, borderRadius: 10, padding: '6px 12px', boxShadow: '0 1px 2px rgba(0,0,0,0.12), inset 0 0 0 1px rgba(0,0,0,0.05)' }}>
              {kicker && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{kicker}</span>}
              <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
            </span>
            {!kicker && k?.icon && <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1, display: 'flex', flex: 'none' }}>{glyph(k.icon)}</span>}
            <span style={{ flex: 1 }} />
            {edit}
          </div>
          <span style={{ marginTop: 14, fontSize: 13, fontWeight: 700, opacity: 0.8 }}>{inWhen('Spent', when)}</span>
          <span style={{ fontSize: 46, fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1.02 }}>{fmt(amt)}</span>
          <span style={{ marginTop: 8, fontSize: 13, fontWeight: 600, opacity: 0.85 }}>{line}</span>
          {pct !== undefined && <span aria-hidden="true" style={{ marginTop: 10, height: 6, borderRadius: 999, background: 'rgba(0,0,0,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.min(100, Math.max(2, pct))}%`, borderRadius: 999, background: unc ? 'var(--color-neutral-500)' : fg, opacity: 0.75 }} /></span>}
        </div>
      </div>
    );
  };
  const head = (t: string, right?: ReactNode) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 4px 0' }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--color-neutral-700)' }}>{t}</span>{right}
    </div>
  );

  const editBtn = (label: string, on: boolean, tap: () => void) => <button onClick={tap} aria-pressed={on} aria-label={label} style={{ height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: on ? TEXT : 'var(--surface)', color: on ? 'var(--on-text)' : TEXT, boxShadow: '0 1px 2px rgba(0,0,0,0.12)', fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>{on ? 'Done' : <><I.Pencil size={13} />Edit</>}</button>;

  let subView: ReactNode = null;
  // Once deleted (or merged) there's nothing to show, so it goes back to the folder.
  if (sub !== null && (!sub || bySub.has(sub))) {
    const list = mine.filter(e => catOf(e)[1] === sub), sSum = list.reduce((a, e) => a + e.amt, 0);
    subView = <>
      {hero(sub || `Just ${name}`, sub ? `In ${name}` : null, sSum, `${sum ? Math.round(sSum / sum * 100) : 0}% of ${name} · ${plural(list.length, 'expense')}`, [...new Set([...list].sort(byDateDesc).map(e => e.note).filter(Boolean))].slice(0, 3), k && sub ? editBtn('Edit category', subEdit, () => setSubEdit(!subEdit)) : undefined, sum ? sSum / sum * 100 : 0)}
      {subEdit && k && sub && (
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Name</span>
          <NameEditor key={sub} name={sub} clash={to => subClash(d, name, sub, to)} onSave={to => { const t = subClash(d, name, sub, to) ?? to.trim(); setData(y => renameSub(y, name, sub, to) ?? {}); setSub(t); flash(`Renamed to ${t}`); }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button onClick={() => pin(sub)} aria-pressed={pinned(sub)} style={{ ...small, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-neutral-100)', color: TEXT }}><I.Pin size={14} />{pinned(sub) ? 'Unpin' : 'Pin to the top'}</button>
            <button onClick={() => del(sub)} style={{ ...small, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-accent-100)', color: RED }}><I.Trash size={14} />Delete category</button>
          </div>
        </div>
      )}
      <ExpenseList list={list} folder={name} hue={h} unc={unc} when={when} head={head} />
    </>;
  }
  return (
    <>
      {sub !== null && subView && <SubLayer title={sub || tr(name)} back={() => setSub(null)} backLabel={tr(name)}>{subView}</SubLayer>}
      {hero(name, null, sum, `${total ? Math.round(sum / total * 100) : 0}% of what you spent · ${plural(mine.length, 'expense')}`, subRows.filter(([x]) => x).map(([x]) => x),
        k && editBtn('Edit folder', editing, () => setEditing(!editing)), total ? sum / total * 100 : 0)}
      {editing && k && (
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Name</span>
          <NameEditor key={name} name={name} clash={to => expenseCatClash(d, name, to)} onSave={rename} />
          <span style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>What the folder shows</span>
          <FolderIconPicker name={name} hue={h} value={k.icon} onChange={reicon} />
          <span style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>Color</span>
          <div style={{ margin: '-4px -12px 0' }}><HuePicker value={h} onChange={recolor} label="Folder color" /></div>
          <button onClick={() => del()} style={{ ...small, alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-accent-100)', color: RED }}>
            <I.Trash size={14} />Delete folder
          </button>
        </div>
      )}
      {unc && mine.length > 0 && <button onClick={() => openSheet({ name: 'sort' })} style={{ ...small, height: 44, alignSelf: 'flex-start', background: 'var(--action)', color: 'var(--action-ink)' }}>Sort them now</button>}

      {!unc && <>
        {head('Inside', <button onClick={() => setSorting(!sorting)} aria-expanded={sorting} aria-label="Sort categories" style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ display: 'flex', transform: 'rotate(90deg)' }}><I.Swap size={14} /></span>{SORTS.find(x => x[0] === order)![1]}</button>)}
        {sorting && <Segmented items={SORTS} value={order} onPick={v => { setData(x => ({ settings: { ...x.settings, catSort: v } })); setSorting(false); }} mt={0} />}
        <div className="folder-hero sub-cards" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {subRows.map(([s, x]) => <SwipeRow key={s} pins={{ pinned: pinned(s), pin: () => pin(s), del: () => del(s) }}><SubCard pinned={pinned(s)} name={s} sum={x.sum} n={x.n} pct={sum ? Math.round(x.sum / sum * 100) : 0} last={x.last && `last: ${x.last.note || catName(x.last)}, ${relDay(x.last.date, today).replace(/^Today$/, 'today')}`} hue={h} onOpen={() => setSub(s)} /></SwipeRow>)}
          {newSub === null
            ? <button onClick={() => setNewSub('')} style={{ height: 52, borderRadius: 18, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Plus size={16} sw={2.5} />New category</button>
            : <div style={{ display: 'flex', gap: 6, padding: 10, borderRadius: 18, background: 'var(--surface)' }}>
              <input autoFocus value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSub(); if (e.key === 'Escape') setNewSub(null); }} placeholder={`Add inside ${name}`} aria-label={`Add inside ${name}`} style={{ ...textInput, flex: 1, minWidth: 0, padding: '9px 14px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
              <button onClick={addSub} style={{ ...small, height: 40, background: TEXT, color: 'var(--on-text)' }}>{newSub.trim() ? 'Add' : 'Cancel'}</button>
            </div>}
        </div>
      </>}

      <ExpenseList list={mine} folder={name} hue={h} unc={unc} when={when} head={head} />
    </>
  );
}

/** A folder's (or subcategory's) expenses, newest first. "Select" lets you pick several and move them to another folder. */
function ExpenseList({ list: raw, folder, hue: h, unc, when, head }: { list: Expense[]; folder: string; hue: number; unc: boolean; when: string; head: (t: string, right?: ReactNode) => ReactNode }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);
  const [all, setAll] = useState(false);
  const list = [...raw].sort(byDateDesc), shown = all ? list : list.slice(0, 60);
  const live = sel.filter(id => list.some(e => e.id === id));
  const pocketName = (id: string) => d.pockets.find(p => p.id === id)?.name ?? 'No pocket';
  const stop = () => { setSelecting(false); setSel([]); setMoving(false); };
  const toggle = (id: string) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const move = ([f, s]: [string, string]) => {
    if (!f) return;
    setData(x => moveExpenses(x, live, [f, s]));
    flash(live.length === 1 ? `Moved 1 expense to ${s || f}` : `Moved ${live.length} expenses to ${s || f}`);
    stop();
  };
  const link = { border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 } as const;
  return <>
    {head('Expenses', list.length > 0 && (selecting
      ? <span style={{ display: 'flex', gap: 14 }}><button onClick={() => setSel(live.length === list.length ? [] : list.map(e => e.id))} style={link}>{live.length === list.length ? 'Select none' : 'Select all'}</button><button onClick={stop} style={link}>Cancel</button></span>
      : <button onClick={() => setSelecting(true)} style={link}>Select</button>))}
    {selecting && (
      <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: 'inset 0 0 0 2px var(--brand)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 700, paddingLeft: 4 }}>{live.length ? plural(live.length, 'selected', 'selected') : 'Tap expenses to select them'}</span>
          <button onClick={() => setMoving(!moving)} disabled={!live.length} style={{ ...small, height: 40, background: 'var(--action)', color: 'var(--action-ink)', opacity: live.length ? 1 : 0.4, display: 'flex', alignItems: 'center', gap: 6 }}>{moving ? 'Close' : 'Move to…'}</button>
        </div>
      </div>
    )}
    {selecting && moving && live.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {head(live.length === 1 ? 'Move 1 expense to' : `Move ${live.length} expenses to`)}
      <CategoryPicker key={live.join()} needSub value={['', '']} onChange={move} />
    </div>}
    <div style={{ background: 'var(--surface)', borderRadius: 22, padding: '2px 16px' }}>
      {shown.map((e, i) => {
        const parts = e.split ? d.expenses.filter(x => x.split === e.split) : [];
        const whole = parts.reduce((a, x) => a + x.amt, 0), others = [...new Set(parts.filter(x => catOf(x)[0] !== folder).map(x => catOf(x)[0]))];
        const on = live.includes(e.id);
        return (
          <button key={e.id} onClick={() => (selecting ? toggle(e.id) : openSheet(e.split ? { name: 'splitBuy', id: e.split } : { name: 'txn', kind: 'expense', id: e.id }))} aria-pressed={selecting ? on : undefined}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
            {selecting ? <span aria-hidden="true" style={{ width: 26, height: 26, margin: 2, borderRadius: 999, border: `2px solid ${on ? 'var(--brand)' : 'var(--color-neutral-300)'}`, background: on ? 'var(--brand)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{on && <I.Check size={13} sw={3} />}</span>
              : e.split ? <SplitRing parts={parts.map(x => ({ amt: x.amt, hue: catHue(catOf(x)[0]) }))} />
              : <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 10, background: unc ? 'var(--color-neutral-100)' : tint(h), color: unc ? 'var(--color-neutral-700)' : ink(h), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flex: 'none' }}>{initialOf(catName(e))}</span>}
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span translate="no" style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.note || catName(e)}</span>
                {e.split && <span style={{ flex: 'none', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 999, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }}>In parts</span>}
              </span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[catOf(e)[1], relDay(e.date, c.today), e.split ? `part of ${fmt(whole)}` : pocketName(e.p)].filter(Boolean).join(' · ')}</span>
              {others.length > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`Also in ${others.map(tr).join(', ')}`}</span>}
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(e.amt)}</span>
          </button>
        );
      })}
      {list.length === 0 && <span style={{ display: 'block', padding: '14px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>{when === ALL_TIME ? 'No expenses here.' : `No expenses here in ${when}.`}</span>}
      {list.length > 60 && <button onClick={() => setAll(v => !v)} style={{ ...link, display: 'block', padding: '10px 0' }}>{all ? 'Show less' : `See all ${list.length}`}</button>}
    </div>
  </>;
}


/** One subcategory inside a folder (or one tag), drawn as a file divider: a tab in its color with its share, cut from the
 *  card like a coupon (a round notch top and bottom), and a card with a folded corner holding the name, total, how
 *  many expenses and the latest one, and a bar. Colors: .sub-cards in styles.css. */
export function SubCard({ pinned, name, sum, n, pct, last, hue: h, onOpen }: { name: string; sum: number; n: number; pct: number; last?: string; hue: number; onOpen: () => void; pinned?: boolean }) {
  const off = !n;
  return (
    <button onClick={onOpen} aria-label={`${tr(name)}, ${fmt(sum)}`} style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', color: 'var(--sc-text)', textAlign: 'left', cursor: 'pointer', font: 'inherit', filter: 'drop-shadow(0 5px 10px rgba(0,0,0,0.08))' }}>
     <span className="sc-cut" style={{ display: 'flex', alignItems: 'stretch' }}>
      <span className={off ? 'sc-tab off' : 'sc-tab'} style={{ '--tab-l': ink(h), '--tab-d': mid(h), width: 40, flex: 'none', borderRadius: '14px 0 0 14px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' } as CSSProperties}>
        <span style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: 14, fontWeight: 800 }}>{pct}%</span>
      </span>
      <span style={{ position: 'relative', flex: 1, minWidth: 0, borderRadius: '0 18px 18px 0', padding: '13px 16px 12px 14px', background: 'var(--sc-paper)', display: 'flex', flexDirection: 'column' }}>
        <span aria-hidden="true" style={{ position: 'absolute', right: 0, top: 0, width: 18, height: 18, borderRadius: '0 18px 0 4px', background: `linear-gradient(225deg, var(--page) 50%, ${tint(h)} 50%)` }} />
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          {pinned && <span role="img" aria-label="Pinned" style={{ display: 'flex', alignSelf: 'center', marginRight: -3, color: ink(h), flex: 'none' }}><I.Pin size={14} /></span>}
          <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
          <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color: off ? 'var(--sc-mute)' : 'var(--sc-text)' }}>{fmt(sum)}</span>
        </span>
        <span style={{ fontSize: 12.5, color: 'var(--sc-sub)', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{off ? 'No expenses yet' : [plural(n, 'expense'), last].filter(Boolean).join(' · ')}</span>
        {!off && <span style={{ display: 'block', marginTop: 10 }}><Bar h={6} pct={`${pct}%`} track="var(--sc-track)" fill={ink(h)} /></span>}
      </span>
     </span>
    </button>
  );
}

/** A small ring split in the colors of a purchase's parts. */
function SplitRing({ parts }: { parts: { amt: number; hue: number }[] }) {
  const total = parts.reduce((a, x) => a + x.amt, 0) || 1;
  let at = 0;
  const stops = parts.map(x => { const from = at; at += x.amt / total * 100; return `${mid(x.hue)} ${from}% ${at}%`; }).join(', ');
  return <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 999, flex: 'none', background: `conic-gradient(${stops})`, WebkitMask: 'radial-gradient(circle 8px, #0000 98%, #000)', mask: 'radial-gradient(circle 8px, #0000 98%, #000)' }} />;
}

/* ---------------- Spending (or income) by category: the main table, filterable ---------------- */
type Period = 'week' | 'month' | 'last' | 'all';
export function CategoryTable({ kind = 'expense' }: { kind?: 'expense' | 'income' }) {
  const { data: d } = useApp();
  const inc = kind === 'income';
  const c = ctxOf(d);
  const [period, setPeriod] = useState<Period>('month');
  const [sel, setSel] = useState<string[]>([]);
  const inPeriod = (date: string) => period === 'week' ? inRange(date, c.weekStart, c.weekEnd)
    : period === 'month' ? monthKey(date) === c.month : period === 'last' ? monthKey(date) === prevMonthKey(c.month) : true;
  const exps = inc ? [] : myExpenses(d).filter(e => inPeriod(e.date));
  const incs = inc ? realIncomes(d).filter(t => inPeriod(t.date)) : [];
  // One shape for both: amount, category and subcategory (incomes have no subcategories).
  const items = inc ? incs.map(t => ({ amt: t.amt, k: incCatOf(d, t), sub: '' })) : exps.map(e => ({ amt: e.amt, k: catOf(e)[0], sub: catOf(e)[1] || '—' }));
  const total = items.reduce((a, e) => a + e.amt, 0);
  const order = inc ? allIncomeCats(d) : d.cats.map(k => k.name);
  const hueOf = (k: string) => HUES[(order.indexOf(k) < 0 ? order.length : order.indexOf(k)) % HUES.length];
  const groups = new Map<string, { n: number; sum: number; subs: Map<string, { n: number; sum: number }> }>();
  items.forEach(({ amt, k, sub }) => {
    const g = groups.get(k) ?? { n: 0, sum: 0, subs: new Map() };
    g.n++; g.sum += amt;
    if (sub) { const sg = g.subs.get(sub) ?? { n: 0, sum: 0 }; sg.n++; sg.sum += amt; g.subs.set(sub, sg); }
    groups.set(k, g);
  });
  const rows = [...groups.entries()].map(([k, g]) => ({ k, ...g })).sort((a, b) => b.sum - a.sum);
  const active = sel.filter(k => groups.has(k));
  const shownRows = active.length ? rows.filter(r => active.includes(r.k)) : rows;
  const shownTotal = shownRows.reduce((a, r) => a + r.sum, 0), shownN = shownRows.reduce((a, r) => a + r.n, 0);
  const list = active.length ? exps.filter(e => active.includes(catOf(e)[0])).sort(byDateDesc) : [];
  const incList = active.length ? incs.filter(t => active.includes(incCatOf(d, t))).sort(byDateDesc) : [];
  const acctName = (id: string) => d.accounts.find(a => a.id === id)?.name ?? '';
  const toggle = (k: string) => setSel(s0 => (s0.includes(k) ? s0.filter(x => x !== k) : [...s0, k]));
  const label = { week: 'this week', month: monthName(c.month), last: monthName(prevMonthKey(c.month)), all: 'all time' }[period];
  const th = { fontSize: 11, fontWeight: 700, color: 'var(--color-neutral-600)', textTransform: 'uppercase' as const, letterSpacing: '.04em' };
  const chip = (on: boolean) => ({ flex: 'none' as const, height: 34, padding: '0 12px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' as const });

  return (
    <div aria-label={inc ? 'Income by category' : 'Spending by category'} style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>By category</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{label}</span>
      </div>
      <div style={{ display: 'flex', background: 'var(--color-neutral-100)', borderRadius: 999, padding: 3, gap: 2 }}>
        {([['week', 'Week'], ['month', monthName(c.month).slice(0, 3)], ['last', monthName(prevMonthKey(c.month)).slice(0, 3)], ['all', 'All']] as [Period, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setPeriod(k)} style={{ flex: 1, height: 32, borderRadius: 999, border: 0, background: period === k ? 'var(--surface)' : 'transparent', boxShadow: period === k ? 'var(--shadow-sm)' : 'none', color: 'var(--color-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{l}</button>
        ))}
      </div>
      <div className="noscroll" aria-label="Filter categories" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -18px', padding: '0 18px' }}>
        <button onClick={() => setSel([])} style={{ ...chip(!active.length), background: !active.length ? 'var(--color-text)' : 'var(--color-neutral-100)', color: !active.length ? 'var(--on-text)' : 'var(--color-text)' }}>All</button>
        {rows.map(r => {
          const on = active.includes(r.k), h = hueOf(r.k);
          return <button key={r.k} onClick={() => toggle(r.k)} aria-pressed={on} style={{ ...chip(on), background: on ? ink(h) : tint(h), color: on ? 'var(--on-text)' : ink(h) }}>{r.k}</button>;
        })}
      </div>

      <div role="table" style={{ display: 'flex', flexDirection: 'column' }}>
        <div role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 34px 96px 40px', gap: 8, padding: '0 0 6px', borderBottom: `1px solid ${LINE}` }}>
          <span role="columnheader" style={th}>Category</span><span role="columnheader" style={{ ...th, textAlign: 'right' }}>#</span><span role="columnheader" style={{ ...th, textAlign: 'right' }}>Total</span><span role="columnheader" style={{ ...th, textAlign: 'right' }}>%</span>
        </div>
        {shownRows.map(r => {
          const h = hueOf(r.k), open = active.includes(r.k);
          const subs = [...r.subs.entries()].sort((a, b) => b[1].sum - a[1].sum);
          return (
            <div key={r.k} style={{ borderBottom: `1px solid ${LINE}` }}>
              <div role="row" onClick={() => toggle(r.k)} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 34px 96px 40px', gap: 8, alignItems: 'center', padding: '10px 0 6px', cursor: 'pointer', fontSize: 15 }}>
                <span role="cell" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 999, background: mid(h), flex: 'none' }} />
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.k}</span>
                </span>
                <span role="cell" style={{ textAlign: 'right', color: 'var(--color-neutral-700)' }}>{r.n}</span>
                <span role="cell" style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(r.sum)}</span>
                <span role="cell" style={{ textAlign: 'right', color: 'var(--color-neutral-700)' }}>{total ? Math.round(r.sum / total * 100) : 0}%</span>
              </div>
              <div style={{ paddingBottom: open ? 4 : 10 }}><Bar h={6} pct={pctOf(r.sum, rows[0]?.sum || 1)} track="var(--color-neutral-100)" fill={mid(h)} /></div>
              {open && subs.map(([sn, sg]) => (
                <div key={sn} role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 34px 96px 40px', gap: 8, padding: '5px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>
                  <span role="cell" style={{ paddingLeft: 18, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sn}</span>
                  <span role="cell" style={{ textAlign: 'right' }}>{sg.n}</span>
                  <span role="cell" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{fmt(sg.sum)}</span>
                  <span role="cell" style={{ textAlign: 'right' }}>{r.sum ? Math.round(sg.sum / r.sum * 100) : 0}%</span>
                </div>
              ))}
              {open && <div style={{ height: 6 }} />}
            </div>
          );
        })}
        {rows.length === 0 && <span style={{ padding: '14px 0', fontSize: 15, color: 'var(--color-neutral-700)' }}>{inc ? (period === 'all' ? 'No income yet.' : `No income in ${label}.`) : (period === 'all' ? 'No expenses yet.' : `No expenses in ${label}.`)}</span>}
        {rows.length > 0 && (
          <div role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 34px 96px 40px', gap: 8, padding: '10px 0 0', fontSize: 15, fontWeight: 800 }}>
            <span role="cell">{active.length ? 'Selected' : 'Total'}</span>
            <span role="cell" style={{ textAlign: 'right' }}>{shownN}</span>
            <span role="cell" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{fmt(shownTotal)}</span>
            <span role="cell" style={{ textAlign: 'right' }}>{total ? Math.round(shownTotal / total * 100) : 0}%</span>
          </div>
        )}
      </div>
      {!active.length && rows.length > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>{inc ? 'Tap a category to see its incomes. You can pick several.' : 'Tap a category to see its transactions. You can pick several.'}</span>}

      {active.length > 0 && <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{plural(inc ? incList.length : list.length, 'transaction')}</span>
          {!inc && active.length === 1 && <span onClick={() => openSheet({ name: 'search', cat: active[0] })} style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 700, cursor: 'pointer' }}>Search in {active[0]}</span>}
        </div>
        <div style={{ margin: '-4px 0 0' }}>
          {list.slice(0, 40).map((e, i) => <SwipeRow key={e.id} kind="expense" id={e.id}><ExpRow v={expView(d, e, c)} size={36} last={i === Math.min(list.length, 40) - 1} onClick={() => openSheet({ name: 'txn', kind: 'expense', id: e.id })} /></SwipeRow>)}
          {incList.slice(0, 40).map((t, i) => (
            <SwipeRow key={t.id} kind="income" id={t.id}>
              <div onClick={() => openSheet({ name: 'txn', kind: 'income', id: t.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${i === Math.min(incList.length, 40) - 1 ? 'transparent' : LINE}`, cursor: 'pointer' }}>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span translate="no" style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.note || incCatOf(d, t)}</span>
                  <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[incCatOf(d, t), acctName(t.a), shortDate(t.date)].filter(Boolean).join(' · ')}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>+{fmt(t.amt)}</span>
              </div>
            </SwipeRow>
          ))}
          {(inc ? incList.length : list.length) > 40 && <span style={{ display: 'block', padding: '10px 0 0', fontSize: 12, color: 'var(--color-neutral-600)' }}>Showing the latest 40.</span>}
        </div>
      </>}
    </div>
  );
}
