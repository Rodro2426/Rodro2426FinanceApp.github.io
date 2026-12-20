// Tags hub, the twin of Categories: what each tag adds up to, and your tags: create, open one to see its expenses by
// category, rename (or join) it, delete it, or take it off some expenses. A tag marks an occasion (a night out, a trip),
// so an expense counts once in its category and also shows up in every tag it has.
import { useEffect, useState, type ReactNode } from 'react';
import { useApp, openSheet, setData, setUI, flash } from '../lib/store';
import { HUES, LINE, RED, TEXT, ink, mid, tint } from '../lib/constants';
import { byDateDesc, catName, catOf, ctxOf, fmt, initialOf, pctOf, plural, myExpenses } from '../lib/derive';
import type { Expense } from '../lib/types';
import { catHue } from '../ui/CategoryPicker';
import { inRange, monthKey, monthName, relDay } from '../lib/dates';
import { cleanTag, deleteTag, renameTag } from '../lib/tags';
import { Bar, Segmented, textInput } from '../ui/bits';
import { tr } from '../lib/i18n';
import * as I from '../ui/icons';
import { SubPage } from './Reports';

type Span = 'week' | 'month' | 'year';
/** Opens on the whole year, like Categories. */
let lastSpan: Span = 'year';
/** The tag that was open, so coming back from an expense returns to it. */
let lastTag: string | null = null;
/** Opens the Tags page on one tag. */
export const openTag = (t: string) => { lastTag = t; setUI({ page: 'tags', sheet: null }); };

const small = { height: 34, padding: '0 14px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' as const };
const link = { border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 } as const;

/** A tag's color: the same one it has everywhere else in the app. */
export const tagHueOf = (tags: string[], t: string) => HUES[Math.max(0, tags.indexOf(t)) % HUES.length];

/** The tag mark used as this page's icon. */
export function TagIcon({ size = 30, tone = '#8e4ec6' }: { size?: number; tone?: string }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.28, background: tone, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.8 7.8a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.8-7.8a1 1 0 0 1-.3-.7z" /><circle cx="8.5" cy="8.5" r="1.4" />
      </svg>
    </span>
  );
}

export default function TagsPage() {
  // Leaving Tags and coming back starts at all the tags, on the year.
  useEffect(() => () => { lastTag = null; lastSpan = 'year'; }, []);
  return (
    <SubPage title="Tags" icon={<TagIcon />} back={() => setUI({ page: null })} backLabel="Back to insights">
      <AllTags />
    </SubPage>
  );
}

function AllTags() {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [span, setSpanState] = useState<Span>(lastSpan);
  const setSpan = (k: Span) => { lastSpan = k; setSpanState(k); };
  const [openT, setOpenState] = useState<string | null>(lastTag);
  const setOpen = (t: string | null) => { lastTag = t; setOpenState(t); window.scrollTo?.({ top: 0 }); };
  const [adding, setAdding] = useState<string | null>(null);
  const year = c.month.slice(0, 4);
  const inSpan = (date: string) => span === 'week' ? inRange(date, c.weekStart, c.weekEnd) : span === 'month' ? monthKey(date) === c.month : date.startsWith(year);
  const exps = myExpenses(d).filter(e => inSpan(e.date));
  const tagged = exps.filter(e => e.tags?.length);
  const when = { week: 'this week', month: monthName(c.month), year }[span];
  const sums = new Map<string, { sum: number; n: number }>();
  d.tags.forEach(t => sums.set(t, { sum: 0, n: 0 }));
  tagged.forEach(e => e.tags.forEach(t => { const x = sums.get(t) ?? { sum: 0, n: 0 }; x.sum += e.amt; x.n++; sums.set(t, x); }));
  const rows = [...sums].map(([t, x]) => ({ t, ...x })).sort((a, b) => b.sum - a.sum || a.t.localeCompare(b.t));
  const total = tagged.reduce((a, e) => a + e.amt, 0), top = rows[0]?.sum || 1;
  const hue = (t: string) => tagHueOf(d.tags, t);
  const spanPick = <Segmented items={[['week', 'Week'], ['month', monthName(c.month)], ['year', year]]} value={span} onPick={setSpan} mt={0} />;
  if (openT && sums.has(openT)) return <>{spanPick}<TagPage tag={openT} exps={exps} when={when} onBack={() => setOpen(null)} onRenamed={setOpen} /></>;
  const addTag = () => {
    const t = cleanTag(adding ?? '');
    if (t && !d.tags.includes(t)) { setData(x => ({ tags: [...x.tags, t] })); flash(`#${t} created`); }
    setAdding(null);
  };
  return (
    <>
      {spanPick}
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{`Tagged in ${when}`}</span>
        <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(total)}</span>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{`${plural(rows.filter(r => r.n > 0).length, 'tag')} · ${plural(tagged.length, 'expense')}`}</span>
        {total > 0 && <div aria-hidden="true" style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', gap: 2, marginTop: 8 }}>
          {rows.filter(r => r.sum > 0).map(r => <span key={r.t} style={{ flex: r.sum, background: mid(hue(r.t)) }} />)}
        </div>}
        <span style={{ marginTop: 8, fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Each expense counts once in its category. Tags show it again by occasion, so an expense with two tags is in both.</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
        {rows.map(r => {
          const h = hue(r.t);
          return (
            <button key={r.t} onClick={() => setOpen(r.t)} aria-label={`#${r.t}, ${fmt(r.sum)}`} className="hv-n100"
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: 14, borderRadius: 22, border: 0, background: 'var(--surface)', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit', opacity: r.n > 0 ? 1 : 0.72, minWidth: 0 }}>
              <span translate="no" style={{ maxWidth: '100%', padding: '5px 11px', borderRadius: 999, background: tint(h), color: ink(h), fontSize: 14, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>#{r.t}</span>
              <span style={{ marginTop: 10, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmt(r.sum)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{plural(r.n, 'expense')}</span>
              <span style={{ alignSelf: 'stretch', marginTop: 8 }}><Bar h={5} pct={pctOf(r.sum, top)} track="var(--color-neutral-100)" fill={mid(h)} /></span>
            </button>
          );
        })}
        {adding === null
          ? <button onClick={() => setAdding('')} style={{ minHeight: 120, borderRadius: 22, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Plus size={18} sw={2.5} />New tag</button>
          : <div style={{ borderRadius: 22, background: 'var(--surface)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
            <input autoFocus value={adding} onChange={e => setAdding(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addTag(); if (e.key === 'Escape') setAdding(null); }} placeholder="Name, like night out" aria-label="New tag" style={{ ...textInput, padding: '9px 12px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
            <button onClick={addTag} style={{ ...small, background: TEXT, color: 'var(--on-text)' }}>Add</button>
          </div>}
      </div>
      {rows.length === 0 && <span style={{ margin: '0 4px', fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>No tags yet. Create one here, or add one when you save an expense.</span>}
    </>
  );
}

/** An opened tag: its total, what it went on by category, its expenses, and editing it (name, delete). */
function TagPage({ tag, exps, when, onBack, onRenamed }: { tag: string; exps: Expense[]; when: string; onBack: () => void; onRenamed: (to: string) => void }) {
  const { data: d } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag);
  const [confirm, setConfirm] = useState(false);
  const h = tagHueOf(d.tags, tag);
  const mine = exps.filter(e => e.tags?.includes(tag));
  const sum = mine.reduce((a, e) => a + e.amt, 0);
  const byCat = new Map<string, { sum: number; n: number }>();
  mine.forEach(e => { const f = catOf(e)[0], x = byCat.get(f) ?? { sum: 0, n: 0 }; x.sum += e.amt; x.n++; byCat.set(f, x); });
  const catRows = [...byCat].sort((a, b) => b[1].sum - a[1].sum);
  const others = d.tags.filter(t => t !== tag);
  const to = cleanTag(name), joins = to && to !== tag && d.tags.includes(to);
  const rename = () => {
    if (!to || to === tag) return;
    setData(x => renameTag(x, tag, to));
    onRenamed(to); setName(to);
    flash(joins ? `#${tag} joined #${to}` : `#${tag} is now #${to}`);
  };
  const del = (into?: string) => {
    if (!into && !confirm) { setConfirm(true); return; }
    setData(x => deleteTag(x, tag, into));
    onBack(); flash(into ? `#${tag} deleted · its expenses moved to #${into}` : `#${tag} deleted`);
  };
  const head = (t: string, right?: ReactNode) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 4px 0' }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--color-neutral-700)' }}>{t}</span>{right}
    </div>
  );
  return (
    <>
      <button onClick={onBack} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 4, height: 34, padding: '0 12px 0 6px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}><I.ChevronLeft size={16} />All tags</button>
      <div style={{ background: tint(h), color: ink(h), borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span translate="no" style={{ flex: 1, minWidth: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}>#{tag}</span>
          <button onClick={() => { setEditing(!editing); setConfirm(false); setName(tag); }} aria-pressed={editing} aria-label="Edit tag" style={{ height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: editing ? ink(h) : 'rgba(255,255,255,0.55)', color: editing ? tint(h) : ink(h), fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>{editing ? 'Done' : <><I.Pencil size={13} />Edit</>}</button>
        </div>
        <span style={{ marginTop: 8, fontSize: 13, fontWeight: 600, opacity: 0.85 }}>{`Spent in ${when}`}</span>
        <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(sum)}</span>
        <span style={{ fontSize: 13, opacity: 0.85 }}>{`${plural(mine.length, 'expense')} · ${plural(catRows.length, 'category', 'categories')}`}</span>
      </div>
      {editing && (
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Name</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') rename(); }} aria-label={`Name of ${tag}`} style={{ ...textInput, flex: 1, padding: '9px 14px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
            {to && to !== tag && <button onClick={rename} style={{ ...small, background: joins ? 'var(--color-accent)' : TEXT, color: joins ? '#fff' : 'var(--on-text)' }}>{joins ? 'Join' : 'Save'}</button>}
          </div>
          {joins && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-accent-800)' }}>{`#${to} already exists. Joining moves the #${tag} expenses into it.`}</span>}
          <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Renaming changes it on every expense, not only the ones you see here.</span>
          <button onClick={() => del()} style={{ ...small, alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-accent-100)', color: RED }}>
            <I.Trash size={14} />{confirm ? 'Tap again to delete' : 'Delete tag'}
          </button>
          {confirm && <>
            <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>The expenses stay; they just lose this tag. Or move them to another tag:</span>
            {others.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {others.map(o => <button key={o} onClick={() => del(o)} style={{ ...small, background: tint(tagHueOf(d.tags, o)), color: ink(tagHueOf(d.tags, o)) }}>#{o}</button>)}
            </div>}
          </>}
        </div>
      )}
      {catRows.length > 0 && <>
        {head('By category')}
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: '2px 16px' }}>
          {catRows.map(([f, x], i) => (
            <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
              <span style={{ width: 10, height: 10, borderRadius: 999, background: mid(catHue(f)), flex: 'none' }} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tr(f)}</span>
              <span style={{ width: 56 }}><Bar h={5} pct={pctOf(x.sum, sum || 1)} track="var(--color-neutral-100)" fill={mid(catHue(f))} /></span>
              <span style={{ minWidth: 88, textAlign: 'right', display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{fmt(x.sum)}</span>
                <span style={{ fontSize: 11.5, color: 'var(--color-neutral-700)' }}>{plural(x.n, 'expense')}</span>
              </span>
            </div>
          ))}
        </div>
      </>}
      <TagExpenses list={mine} tag={tag} when={when} head={head} />
    </>
  );
}

/** A tag's expenses, newest first. "Select" lets you take the tag off several at once. */
function TagExpenses({ list: raw, tag, when, head }: { list: Expense[]; tag: string; when: string; head: (t: string, right?: ReactNode) => ReactNode }) {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const list = [...raw].sort(byDateDesc), shown = all ? list : list.slice(0, 60);
  const live = sel.filter(id => list.some(e => e.id === id));
  const stop = () => { setSelecting(false); setSel([]); };
  const toggle = (id: string) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const untag = () => {
    const ids = new Set(live);
    setData(x => ({ expenses: x.expenses.map(e => (ids.has(e.id) ? { ...e, tags: e.tags.filter(t => t !== tag) } : e)) }));
    flash(live.length === 1 ? `#${tag} taken off 1 expense` : `#${tag} taken off ${live.length} expenses`);
    stop();
  };
  return <>
    {head('Expenses', list.length > 0 && (selecting
      ? <span style={{ display: 'flex', gap: 14 }}><button onClick={() => setSel(live.length === list.length ? [] : list.map(e => e.id))} style={link}>{live.length === list.length ? 'Select none' : 'Select all'}</button><button onClick={stop} style={link}>Cancel</button></span>
      : <button onClick={() => setSelecting(true)} style={link}>Select</button>))}
    <div style={{ background: 'var(--surface)', borderRadius: 22, padding: '2px 16px' }}>
      {shown.map((e, i) => {
        const on = live.includes(e.id), h = catHue(catOf(e)[0]);
        const more = e.tags.filter(t => t !== tag);
        return (
          <button key={e.id} onClick={() => (selecting ? toggle(e.id) : openSheet(e.split ? { name: 'splitBuy', id: e.split } : { name: 'txn', kind: 'expense', id: e.id }))} aria-pressed={selecting ? on : undefined}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
            {selecting ? <span aria-hidden="true" style={{ width: 26, height: 26, margin: 2, borderRadius: 999, border: `2px solid ${on ? 'var(--brand)' : 'var(--color-neutral-300)'}`, background: on ? 'var(--brand)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{on && <I.Check size={13} sw={3} />}</span>
              : <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 10, background: tint(h), color: ink(h), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flex: 'none' }}>{initialOf(catName(e))}</span>}
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span translate="no" style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.note || catName(e)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[catName(e), relDay(e.date, c.today), ...more.map(t => '#' + t)].join(' · ')}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(e.amt)}</span>
          </button>
        );
      })}
      {list.length === 0 && <span style={{ display: 'block', padding: '14px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>{`No expenses with this tag in ${when}.`}</span>}
      {list.length > 60 && <button onClick={() => setAll(v => !v)} style={{ ...link, display: 'block', padding: '10px 0' }}>{all ? 'Show less' : `See all ${list.length}`}</button>}
    </div>
    {selecting && (
      <div style={{ position: 'sticky', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 100px)', zIndex: 5, background: 'var(--surface)', borderRadius: 22, padding: 12, display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 10px 30px rgba(0,0,0,0.18), 0 0 0 1px var(--color-neutral-200)' }}>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 700, paddingLeft: 4 }}>{live.length ? plural(live.length, 'selected', 'selected') : 'Tap expenses to select them'}</span>
        <button onClick={untag} disabled={!live.length} style={{ ...small, height: 40, background: 'var(--color-accent-100)', color: RED, opacity: live.length ? 1 : 0.4 }}>{`Remove #${tag}`}</button>
      </div>
    )}
  </>;
}
