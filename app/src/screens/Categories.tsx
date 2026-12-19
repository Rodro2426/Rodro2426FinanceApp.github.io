// Categories hub: spending by category, and your categories: create, rename (or merge), delete, and move
// transactions between them.
import { useState, type ReactNode } from 'react';
import { getLang } from '../lib/i18n';
import { SwipeRow } from '../ui/SwipeRow';
import { useApp, openSheet, setData, setUI, flash } from '../lib/store';
import { HUES, LINE, RED, TEXT, ink, mid, tint } from '../lib/constants';
import { monthSummary } from '../lib/plan';
import { byDateDesc, catOf, ctxOf, fmt, livePockets, monthPlanOf, monthStats, pctOf, plural, myExpenses, pocketStats, weekShare } from '../lib/derive';
import { catsOfPocket, setCatPocket } from '../lib/pocketCats';
import { catHue } from '../ui/CategoryPicker';
import { daysBetween, inRange, lastOfMonth, monthKey, monthName, prevMonthKey, shortDate } from '../lib/dates';
import { expenseCatClash, incomeCatClash, moveExpenses, moveIncomes, renameExpenseCat, renameIncomeCat } from '../lib/categories';
import { allIncomeCats, incCatOf, incomeCatList } from '../lib/reports';
import { Bar, ExpRow, PocketDot, Segmented, expView, textInput } from '../ui/bits';
import * as I from '../ui/icons';
import { ReportIcon, SubPage } from './Reports';

/** The side you were looking at, so coming back from a transaction returns to it. */
let lastKind: 'expense' | 'income' = 'expense';
export default function CategoriesPage() {
  const [kind, setKindState] = useState(lastKind);
  const setKind = (k: 'expense' | 'income') => { lastKind = k; setKindState(k); };
  return (
    <SubPage title="Categories" icon={<ReportIcon icon="pie" tone="#e5484d" size={30} />} back={() => setUI({ page: null })} backLabel="Back to insights">
      <Segmented items={[['expense', 'Expenses'], ['income', getLang() === 'es' ? 'Ingresos' : 'Income']]} value={kind} onPick={setKind} mt={0} />
      {kind === 'expense' ? <PocketCategories /> : <><CategoryTable kind="income" /><IncomeCategories /></>}
    </SubPage>
  );
}

/** A name box with Save; when the new name already exists, the button merges instead. */
function NameEditor({ name, clash, onSave }: { name: string; clash: (to: string) => string | null; onSave: (to: string) => void }) {
  const [v, setV] = useState(name);
  const changed = v.trim() !== '' && v.trim() !== name, into = changed ? clash(v) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && changed) onSave(v); }} aria-label={`Name of ${name}`} style={{ ...textInput, flex: 1, padding: '9px 14px', fontSize: 15, fontWeight: 600, background: 'var(--color-neutral-100)' }} />
        {changed && <button onClick={() => onSave(v)} style={{ ...small, background: into ? 'var(--color-accent)' : TEXT, color: into ? '#fff' : 'var(--on-text)' }}>{into ? 'Merge' : 'Save'}</button>}
      </div>
      {into && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-accent-800)' }}>{`${into} already exists. Merging moves everything from ${name} into it.`}</span>}
    </div>
  );
}

const small = { height: 34, padding: '0 14px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' as const };
const selectStyle = { flex: 1, minWidth: 0, height: 38, borderRadius: 14, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 600, padding: '0 10px' } as const;

/**
 * A category's transactions, newest first. Tick some, pick where they go, tap Move.
 * Tapping a transaction opens its full edit screen.
 */
function TxnMover({ rows, kind, targets, onMove }: {
  rows: { id: string; date: string; ts: number; note: string; meta: string; amt: number }[];
  kind: 'expense' | 'income';
  targets: string[];
  onMove: (ids: string[], cat: string) => void;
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
              {targets.map(t => <option key={t} value={t}>{t}</option>)}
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
  const got = (k: string) => d.incomes.filter(t => monthKey(t.date) === c.month && incCatOf(d, t) === k).reduce((a, t) => a + t.amt, 0);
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

/** Spending (or income) by category for a period: a table you can filter; tap a category to see its transactions. */
type Span = 'week' | 'month' | 'year';
let lastSpan: Span = 'month';
/**
 * Expense categories by pocket: each pocket is a card with what it had and spent in the week, month or year, and
 * opens into its categories. "Fixed & other" holds scheduled bills and anything that doesn't come out of a pocket.
 */
function PocketCategories() {
  const { data: d } = useApp();
  const c = ctxOf(d);
  const [span, setSpanState] = useState<Span>(lastSpan);
  const setSpan = (k: Span) => { lastSpan = k; setSpanState(k); };
  const [open, setOpen] = useState<string | null>(livePockets(d)[0]?.id ?? null);
  const [cat, setCat] = useState<string | null>(null);
  const year = c.month.slice(0, 4);
  const inSpan = (date: string) => span === 'week' ? inRange(date, c.weekStart, c.weekEnd) : span === 'month' ? monthKey(date) === c.month : date.startsWith(year);
  const exps = myExpenses(d).filter(e => inSpan(e.date));
  const live = livePockets(d), isLive = (id: string) => live.some(p => p.id === id);
  const stats = live.map(p => {
    const st = pocketStats(d, p.id, c)!;
    const spent = exps.filter(e => e.p === p.id).reduce((a, e) => a + e.amt, 0);
    // The year assumes the same income every month: this month's plan × 12.
    const budget = span === 'week' ? weekShare(d, p.id, c, st).budget : span === 'month' ? monthStats(d, p.id, c).budget : monthPlanOf(p, c) * 12;
    return { st, spent, budget, left: budget - spent };
  });
  const fixed = exps.filter(e => !isLive(e.p)).reduce((a, e) => a + e.amt, 0);
  const noPockets = live.length === 0;
  // Without pockets: what you spent against your income (the year assumes this month's income × 12).
  const income = monthSummary(d, c).income * (span === 'year' ? 12 : 1);
  const spent = stats.reduce((a, x) => a + x.spent, 0), budget = stats.reduce((a, x) => a + x.budget, 0);
  const end = span === 'week' ? c.weekEnd : span === 'month' ? lastOfMonth(c.today) : `${year}-12-31`;
  const daysLeft = daysBetween(c.today, end) + 1;
  const when = { week: 'this week', month: 'this month', year: 'this year' }[span];

  // A pocket's categories: the ones it holds, plus any its expenses used in this span (an old expense keeps its pocket).
  const rowsOf = (id: string) => {
    const mine = id ? exps.filter(e => e.p === id) : exps.filter(e => !isLive(e.p));
    const sums = new Map<string, number>();
    catsOfPocket(d, id).forEach(n => sums.set(n, 0));
    mine.forEach(e => { const k = catOf(e)[0]; sums.set(k, (sums.get(k) ?? 0) + e.amt); });
    return [...sums].sort((a, b) => b[1] - a[1]);
  };
  const card = (id: string, head: ReactNode, rows: [string, number][], note?: string) => {
    const isOpen = open === id;
    return (
      <div key={id || 'fixed'} style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px' }}>
        <button onClick={() => { setOpen(isOpen ? null : id); setCat(null); }} aria-expanded={isOpen} style={{ width: '100%', border: 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit', padding: '12px 0' }}>{head}</button>
        {isOpen && <div style={{ borderTop: `1px solid ${LINE}`, paddingBottom: 10 }}>
          {note && <span style={{ display: 'block', padding: '10px 0 2px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{note}</span>}
          {rows.map(([k, amt], i) => <CatRow key={k} name={k} amt={amt} pocket={id} noPockets={noPockets} last={i === rows.length - 1} open={cat === k} onToggle={() => setCat(cat === k ? null : k)} onRenamed={setCat} />)}
          {rows.length === 0 && <span style={{ display: 'block', padding: '12px 0', fontSize: 13, color: 'var(--color-neutral-700)' }}>No categories here yet.</span>}
          <NewCat pocket={id} label={id ? `New category in ${live.find(p => p.id === id)?.name ?? ''}` : noPockets ? 'New category' : 'New category in Fixed & other'} />
        </div>}
      </div>
    );
  };

  if (noPockets) {
    const withIncome = span !== 'week' && income > 0;
    return (
      <>
        <Segmented items={[['week', 'Week'], ['month', monthName(c.month)], ['year', year]]} value={span} onPick={setSpan} mt={0} />
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{`Spent ${when}`}</span>
          <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>{withIncome ? `${fmt(fixed)} of ${fmt(income)}` : fmt(fixed)}</span>
          {withIncome && <Bar h={8} pct={pctOf(fixed, income)} track="var(--color-neutral-100)" fill={fixed > income ? RED : 'var(--brand)'} />}
          {withIncome && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{fixed > income ? `${fmt(fixed - income)} more than your income` : `${fmt(income - fixed)} of your income left`}</span>}
        </div>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', padding: '6px 4px 0' }}>Your categories</span>
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 16px 10px' }}>
          {rowsOf('').map(([k, amt], i, all) => <CatRow key={k} name={k} amt={amt} pocket="" noPockets last={i === all.length - 1} open={cat === k} onToggle={() => setCat(cat === k ? null : k)} onRenamed={setCat} />)}
          <NewCat pocket="" label="New category" />
        </div>
      </>
    );
  }

  return (
    <>
      <Segmented items={[['week', 'Week'], ['month', monthName(c.month)], ['year', year]]} value={span} onPick={setSpan} mt={0} />
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>Spent in your pockets</span>
        <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>{`${fmt(spent)} of ${fmt(budget)}`}</span>
        <Bar h={8} pct={pctOf(spent, budget || 1)} track="var(--color-neutral-100)" fill={spent > budget ? RED : 'var(--brand)'} />
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{spent > budget ? `${fmt(spent - budget)} over ${when}` : `${fmt(budget - spent)} left for the next ${plural(daysLeft, 'day')}`}</span>
      </div>
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', padding: '6px 4px 0' }}>Your pockets</span>
      {stats.map(({ st, spent: sp, budget: b, left }) => card(st.id, (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PocketDot st={st} size={40} fs={18} bg={tint(st.hue)} color={ink(st.hue)} radius={14} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{st.name}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: left < 0 ? RED : 'var(--color-neutral-700)' }}>{left < 0 ? `${fmt(-left)} over ${when}` : `${fmt(left)} left ${when}`}</span>
            </span>
            <span style={{ display: 'flex', transform: open === st.id ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: 'var(--color-neutral-500)' }}><I.Chevron size={16} /></span>
          </div>
          <Bar h={6} pct={pctOf(sp, b || 1)} track="var(--color-neutral-100)" fill={left < 0 ? RED : mid(st.hue)} />
          <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Spent ${fmt(sp)} of ${fmt(b)}`}</span>
        </div>
      ), rowsOf(st.id)))}
      {card('', (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 40, height: 40, borderRadius: 14, background: 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flex: 'none' }}>📌</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>Fixed & other</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Not part of what's safe to spend</span>
          </span>
          {fixed > 0 && <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(fixed)}</span>}
          <span style={{ display: 'flex', transform: open === '' ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: 'var(--color-neutral-500)' }}><I.Chevron size={16} /></span>
        </div>
      ), rowsOf(''), 'Scheduled bills and spending with no pocket. They count in your month, but not in your pockets.')}
      <button onClick={() => openSheet({ name: 'editPocket', id: null })} className="hv-n200" style={{ height: 50, borderRadius: 999, border: '2px dashed var(--color-neutral-300)', background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I.Plus size={16} />New pocket</button>
    </>
  );
}

/** "+ New category in Food": a dashed row that turns into a name box. */
function NewCat({ pocket, label }: { pocket: string; label: string }) {
  const { data: d } = useApp();
  const [v, setV] = useState<string | null>(null);
  const add = () => {
    const n = (v ?? '').trim();
    if (!n) { setV(null); return; }
    const had = d.cats.find(k => k.name.toLowerCase() === n.toLowerCase());
    setData(x => setCatPocket(x, n, pocket));
    flash(had ? `${had.name} moved here` : `${n} created`); setV(null);
  };
  if (v === null) return <button onClick={() => setV('')} style={{ display: 'flex', alignItems: 'center', gap: 6, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: '10px 0 4px' }}><I.Plus size={14} sw={2.5} />{label}</button>;
  return (
    <div style={{ display: 'flex', gap: 6, paddingTop: 8 }}>
      <input autoFocus value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setV(null); }} placeholder="Name, like Pizza" aria-label={label} style={{ ...textInput, flex: 1, padding: '9px 14px', fontSize: 15, background: 'var(--color-neutral-100)' }} />
      <button onClick={add} disabled={!v.trim()} style={{ ...small, height: 40, background: TEXT, color: 'var(--on-text)', opacity: v.trim() ? 1 : 0.4 }}>Add</button>
    </div>
  );
}

/** One category inside a pocket card: tap to rename it, move it to another pocket, see and move its expenses, or delete it. */
function CatRow({ name, amt, pocket, noPockets, last, open, onToggle, onRenamed }: { name: string; amt: number; pocket: string; noPockets?: boolean; last: boolean; open: boolean; onToggle: () => void; onRenamed: (to: string) => void }) {
  const { data: d } = useApp();
  const [confirm, setConfirm] = useState(false);
  const h = catHue(name), k = d.cats.find(x => x.name === name);
  const pocketName = (id: string) => d.pockets.find(p => p.id === id)?.name ?? '';
  const rows = open ? myExpenses(d).filter(e => catOf(e)[0] === name).map(e => ({ id: e.id, date: e.date, ts: e.ts, note: e.note || name, meta: [shortDate(e.date), pocketName(e.p) || 'No pocket'].join(' · '), amt: e.amt })) : [];
  const rename = (to: string) => {
    const into = expenseCatClash(d, name, to), target = into ?? to.trim();
    setData(x => renameExpenseCat(x, name, to) ?? {});
    onRenamed(target); flash(into ? `${name} merged into ${into}` : `Renamed to ${target}`);
  };
  const del = () => {
    if (!confirm) { setConfirm(true); return; }
    setData(x => ({ cats: x.cats.filter(y => y.name !== name) }));
    flash(`${name} deleted`);
  };
  return (
    <div style={{ borderBottom: last ? 0 : `1px solid ${LINE}` }}>
      <button onClick={() => { onToggle(); setConfirm(false); }} aria-expanded={open} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', border: 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
        <span style={{ width: 10, height: 10, borderRadius: 999, background: mid(h), flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
        <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', color: amt ? TEXT : 'var(--color-neutral-500)' }}>{fmt(amt)}</span>
        <span style={{ display: 'flex', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: 'var(--color-neutral-500)' }}><I.Chevron size={14} /></span>
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 0 14px 20px' }}>
          {k && <NameEditor key={name} name={name} clash={to => expenseCatClash(d, name, to)} onSave={rename} />}
          {!noPockets && k && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, flex: 'none' }}>Comes out of</span>
            <select value={k && d.pockets.some(p => p.id === k.pocket) ? k.pocket : ''} onChange={e => { setData(x => setCatPocket(x, name, e.target.value)); flash(e.target.value ? `${name} now comes out of ${pocketName(e.target.value)}` : `${name} moved to Fixed & other`); }} aria-label={`Pocket for ${name}`} style={selectStyle}>
              {livePockets(d).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="">Fixed & other</option>
            </select>
          </div>}
          {!noPockets && k && pocket !== (k.pocket ?? '') && amt > 0 && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Some of these expenses came out of this pocket before. They stay where they were, so past weeks don't change.</span>}
          <TxnMover rows={rows} kind="expense" targets={d.cats.map(x => x.name).filter(n => n !== name)}
            onMove={(ids, to) => { setData(x => moveExpenses(x, ids, to)); flash(ids.length === 1 ? `Moved 1 expense to ${to}` : `Moved ${ids.length} expenses to ${to}`); }} />
          {k && <button onClick={del} style={{ ...small, alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--color-accent-100)', color: RED }}>
            <I.Trash size={14} />{confirm ? 'Tap again to delete' : 'Delete category'}
          </button>}
        </div>
      )}
    </div>
  );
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
  const incs = inc ? d.incomes.filter(t => inPeriod(t.date)) : [];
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
