// Expenses the assistant understood, to look over before saving: in the chat and in the + ("Say it", sheets/SaySheet.tsx).
import { useState, type CSSProperties, type ReactNode } from 'react';
import { acctsByUse, draftAnswers, leftNow, myPart, type Draft } from '../lib/ask';
import { catHue } from '../lib/catHue';
import { ink, lively } from '../lib/constants';
import { ctxAt, relDay, todayISO } from '../lib/dates';
import { curSymbol, fmt, fmtRound, livePockets, roundAmt, uid } from '../lib/derive';
import { tr } from '../lib/i18n';
import { saveAnswers } from '../lib/shortcut';
import type { Data } from '../lib/types';
import { getData, setData, useApp } from '../lib/store';
import { deleteTxn } from '../sheets/EditTxn';
import { AmountField } from './AmountPad';
import { Fill, Segmented } from './bits';
import { CategoryPicker, FolderIcon } from './CategoryPicker';
import { haptic } from './haptic';
import * as I from './icons';
import { FitText, PocketSquares } from './PickSquares';

/* ---------------- Expenses to review ---------------- */
/** `onEdit`: the chat makes room for the whole card. */
export function Drafts({ t, put, onEdit }: { onEdit?: () => void; t: { drafts?: Draft[]; saved?: string[] }; put: (p: { drafts?: Draft[]; saved?: string[] }) => void }) {
  const { data: d } = useApp();
  const xs = t.drafts!, [open, setOpen] = useState(-1), [field, setField] = useState(''), today = todayISO();
  const set = (i: number, p: Partial<Draft>) => put({ drafts: xs.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  // Nobody said what it was paid with: asked once for all of them, with the one you use most already chosen.
  const many = !d.settings.simple && acctsByUse(d, today).length > 1, asks = xs.filter(x => many && !x.paid && !x.theirs);
  const edit = (i: number) => { haptic(); setField(''); setOpen(open === i ? -1 : i); if (open !== i) onEdit?.(); };
  const mine = roundAmt(xs.reduce((a, x) => a + myPart(x), 0));
  const save = () => {
    const ids: string[] = [], ts = Date.now();
    xs.forEach((x, i) => { const id = uid('e'), r = saveAnswers(getData(), draftAnswers(x), id, ts + i); if (r) { setData(x.split && xs.filter(y => y.split === x.split).length > 1 ? { ...r.data, expenses: r.data.expenses.map(e => (e.id === id ? { ...e, split: x.split } : e)) } : r.data); ids.push(id); } });
    if (!ids.length) return;
    haptic('success'); setOpen(-1); put({ saved: ids });
  };
  // Undone here or erased somewhere else: back to a draft.
  const kept = t.saved?.some(id => d.expenses.some(e => e.id === id)), left = kept ? leftNow(d, ctxAt(today)) : undefined;
  return (
    <div className="ch-ans drafts" data-saved={kept || undefined} data-one={xs.length === 1 || undefined}>
      {!kept && <i className="glint" aria-hidden="true" />}
      {xs.map((x, i) => {
        const pocket = d.pockets.find(p => p.id === x.p)?.name, acct = d.accounts.find(a => a.id === x.a)?.name, part = myPart(x), ed = open === i && !kept;
        const line = (id: string, name: string, has: string, inside: ReactNode) => <>
          <button className="ln" aria-expanded={field === id} onClick={() => { haptic(); setField(field === id ? '' : id); }}><span>{name}</span><b translate="no">{has}</b><I.Chevron size={15} /></button>
          {field === id && <div className="in" data-f={id} ref={show}>{inside}</div>}
        </>;
        return (
          <div key={i} className="dr" style={{ '--i': i } as CSSProperties}>
            {ed ? <div className="hd">
              <FolderIcon hue={x.cat ? catHue(x.cat) : 260} name={x.cat || undefined} size={40} />
              <input className="nm" aria-label="Name" value={x.name} placeholder="What was it?" onChange={e => set(i, { name: e.target.value })} />
              <button className="pen" data-on onClick={() => edit(i)} aria-label="Done"><I.Check size={18} sw={3} /></button>
            </div> : <button className="hd" disabled={kept} onClick={() => edit(i)} aria-label={kept ? undefined : tr(`Edit ${x.name || tr('Expense')}`)}>
              <FolderIcon hue={x.cat ? catHue(x.cat) : 260} name={x.cat || undefined} size={40} />
              <span className="t"><b translate="no">{x.split && x.cat ? tr(x.sub || x.cat) : x.name || tr('Expense')}</b><small translate="no">{[...new Set([x.split && x.cat ? x.name : x.cat ? tr(x.sub || x.cat) : tr('Choose a category'), !x.split && pocket && tr(pocket), (kept || !asks.includes(x)) && !x.theirs && acct && tr(acct), x.date !== today && tr(relDay(x.date, today))].filter(Boolean))].join(' · ')}</small></span>
              {xs.length > 1 ? <b className="am" translate="no">{fmt(x.amt)}</b> : !kept && <span className="pen" aria-hidden="true"><I.Pencil size={17} /></span>}
            </button>}
            {ed ? <AmountField value={String(x.amt || '')} onChange={v => set(i, { amt: Number(v) || 0 })} title="Amount" symbol={curSymbol()} ariaLabel="Amount" style={{ display: 'block' }}><strong className="am" translate="no">{fmt(x.amt)}</strong></AmountField>
              : xs.length === 1 && <strong className="am" translate="no">{fmt(x.amt)}</strong>}
            {x.who && x.share !== 'none' && <p className="who"><i translate="no">{x.who.name.slice(0, 1)}</i><span translate="no">{tr(x.theirs ? `${x.who.name} paid. You owe ${fmt(part)}` : `${x.who.name} owes you ${fmt(roundAmt(x.amt - part))}`)}</span></p>}
            {ed && <div className="ed">
              {/* One thing at a time: each line says what it has, and a tap opens only that one. */}
              <div className="lines">
                {line('cat', 'Category', x.cat ? tr(x.sub || x.cat) : tr('Choose'), <CategoryPicker key={field} compact start needSub={!d.settings.simple} value={[x.cat, x.sub]} onChange={([cat, sub]) => { set(i, { cat, sub }); if (sub || d.settings.simple) setField(''); }} />)}
                {!d.settings.simple && livePockets(d).length > 0 && line('pocket', 'Pocket', tr(pocket ?? 'No pocket'), <PocketSquares d={d} at={ctxAt(today)} value={x.p} onChange={p => { set(i, { p }); setField(''); }} />)}
                {many && !x.theirs && line('acct', 'Paid with', tr(acct ?? ''), <Cards d={d} value={x.a} on={a => { set(i, { a, paid: true }); setField(''); }} />)}
                {x.who && line('who', 'Split', tr(x.share === 'none' ? 'Only mine' : x.share === 'half' ? 'Half each' : x.theirs ? 'I owe it all' : 'They owe it all'), <>
                  <Segmented items={[['none', 'Only mine'], ['half', 'Half each'], ['all', x.theirs ? 'I owe it all' : 'They owe it all']]} value={x.share} onPick={share => set(i, { share })} mt={0} />
                  <Segmented items={[['me', 'I paid'], ['them', 'They paid']]} value={x.theirs ? 'them' : 'me'} onPick={v => set(i, { theirs: v === 'them', ...(x.share === 'none' && v === 'them' ? { share: 'half' as const } : {}) })} mt={8} /></>)}
                {/* The phone's own calendar, unseen over the line. */}
                <label className="ln"><span>Date</span><b translate="no">{tr(relDay(x.date, today))}</b><I.Chevron size={15} /><input type="date" aria-label="Date" value={x.date} onChange={e => set(i, { date: e.target.value || today })} /></label>
              </div>
              {xs.length > 1 && <button className="del" onClick={() => { setOpen(-1); put({ drafts: xs.filter((_, k) => k !== i) }); }}>Don't save this one</button>}
            </div>}
          </div>
        );
      })}
      {!kept && asks.length > 0 && open < 0 && <div className="with"><b>What did you pay with?</b>
        <Cards d={d} value={asks.every(x => x.a === asks[0].a) ? asks[0].a : ''} on={a => put({ drafts: xs.map(x => (asks.includes(x) ? { ...x, a } : x)) })} /></div>}
      {kept ? <div className="ok" role="status">
        <span className="ck" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M15 27l8 8 15-17" /></svg></span>
        <span className="t"><b>{xs.length === 1 ? 'Written down' : 'All written down'}</b>{left?.today !== undefined ? <small>{left.today < 0 ? `You went over today by ${fmt(-left.today)}` : `${fmt(left.today)} left for today`}</small> : left?.month !== undefined && <small>{`${fmt(left.month)} left this month`}</small>}</span>
        <button onClick={() => { t.saved!.forEach(id => deleteTxn('expense', id)); put({ saved: undefined }); }}>Undo</button>
      </div> : <button className="save" onClick={save} disabled={xs.some(x => !(x.amt > 0))}>{xs.length === 1 ? 'Save expense' : `Save the ${xs.length} · ${fmt(mine)} is yours`}</button>}
    </div>
  );
}
/** What a line opens is seen whole, above the box you write in. */
const show = (el: HTMLElement | null) => { el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
/** Your accounts as little cards to slide through, the one you use most first. */
export function Cards({ d, value, on }: { d: Data; value: string; on: (id: string) => void }) {
  return <div className="cards noscroll" data-noswipe role="group" aria-label="Paid with">{acctsByUse(d, todayISO()).map(a => {
    const k = a.cardImg ? (a.cardText === 'dark' ? '#141414' : '#fff') : ink(a.hue), sel = a.id === value;
    return <button key={a.id} type="button" className={a.cardImg ? undefined : 'glow'} aria-pressed={sel} onClick={() => { haptic(); on(a.id); }} style={{ ...(a.cardImg ? {} : lively(a.hue)), color: k }}>
      {a.cardImg && <><Fill src={a.cardImg} /><i className="shade" data-dark={a.cardText === 'dark' || undefined} /></>}
      <b translate="no">{tr(a.name)}</b><FitText className="sm" max={12.5} text={a.type === 'card' ? `${fmtRound((a.limit || 0) - a.bal)} available` : fmtRound(a.bal)} />
      <span className="tick" aria-hidden="true"><I.Check size={13} sw={3.4} /></span>
    </button>;
  })}</div>;
}
