// Simple mode (settings.simple): two screens instead of six. Home says what you've spent (or what's left of your limit)
// with the expenses under it, and Summary says where it went. The same expenses the detailed app uses.
import { AskDue } from '../ui/AskDue';
import { useState } from 'react';
import { openSheet, useApp, setUI } from '../lib/store';
import { ctxOf, fmt, myExpenses, catOf } from '../lib/derive';
import { addDays, fmtDay, monthKey, monthName, prevMonthKey, weekStart } from '../lib/dates';
import { byFolder, limitState, shortCat, spentBetween, spentIn, versusBefore } from '../lib/simple';
import { lively, vivid } from '../lib/constants';
import type { Expense } from '../lib/types';
import { ScreenBand } from '../ui/ScreenBand';
import { RollingMoney } from '../ui/RollingMoney';
import { catHue, catMark } from '../ui/CategoryPicker';
import { Fill, ListCard, SectionHead } from '../ui/bits';
import { glyph } from '../ui/PocketIcons';
import { GoldRing, plusOn } from '../ui/AskBubble';
import * as I from '../ui/icons';

const METER = { blue: '#8dbdff', yellow: '#FCD116', red: '#ff5a5f' };
const dayName = (s: string, today: string) => { const t = s === today ? 'Today' : s === addDays(today, -1) ? 'Yesterday' : fmtDay(s, { weekday: 'long', day: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function SimpleHome() {
  const { data: d } = useApp();
  const today = ctxOf(d).today, month = monthKey(today), st = d.settings, photo = st.profilePhoto;
  const spent = spentIn(d, month), lim = st.limit ? limitState(spent, st.limit) : null;
  const shown = lim ? Math.abs(lim.left) : spent;
  const word = !lim ? `In ${monthName(month)} you've spent` : lim.over ? `In ${monthName(month)} you went over by` : `In ${monthName(month)} you have left`;
  const list = myExpenses(d).filter(e => monthKey(e.date) === month).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
  const days = [...new Set(list.map(e => e.date))], older = d.expenses.some(e => monthKey(e.date) < month);
  const pill = { minHeight: 44, border: 0, borderRadius: 999, padding: '0 16px', background: 'rgba(255,255,255,.16)', color: '#fff', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start' } as const;
  return (
    <div className="has-band simple">
      <ScreenBand tab="home" pill={{ value: fmt(shown), word: lim ? (lim.over ? 'over the limit' : 'left to spend') : 'spent' }}
        foot={lim && <span className="simple-meter"><i style={{ transform: `scaleX(${lim.used})`, background: METER[lim.tone] }} /></span>} />
      <div className="on-band simple-top">
        <img src="./pockets-mark-dark.svg" alt="" width={36} height={36} className="desk-hide" />
        <b>{st.name.trim() ? `Hi, ${st.name.trim()}` : 'Hi'}</b>
        <button onClick={() => setUI({ page: 'settings' })} aria-label="Profile and settings" className="desk-hide"
          style={{ width: 44, height: 44, borderRadius: 999, background: 'rgba(255,255,255,.16)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 17, border: 0, padding: 0, cursor: 'pointer', position: 'relative', isolation: 'isolate' }}>
          {plusOn(st.plusOff) && <GoldRing />}
          {photo ? <span style={{ position: 'relative', width: '100%', height: '100%', display: 'block', borderRadius: 999, overflow: 'hidden' }}><Fill src={photo} /></span> : <span>{st.name.trim().charAt(0).toUpperCase() || 'P'}</span>}
        </button>
      </div>
      <div className="on-band" style={{ display: 'flex', flexDirection: 'column', padding: lim ? '0 4px 10px' : '0 4px 2px' }}>
        <span style={{ fontSize: 15, fontWeight: 500 }}>{word}</span>
        <span className="simple-num" data-long={fmt(shown).length > 11 || undefined}><RollingMoney value={shown} chip={false} /></span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 22px', marginTop: 12, fontSize: 15 }}>
          <span className="simple-pair"><span>Today</span><b>{fmt(spentBetween(d, today, today))}</b></span>
          <span className="simple-pair"><span>This week</span><b>{fmt(spentBetween(d, weekStart(today), today))}</b></span>
        </div>
        <button onClick={() => openSheet({ name: 'limit' })} className="pr97" style={{ ...pill, marginTop: 12 }}>
          {lim ? <span>{`You've spent ${fmt(spent)} of ${fmt(st.limit!)}`}</span> : <><span style={{ fontSize: 16, display: 'inline-flex' }}>{glyph('pk:target')}</span><span>Set a limit for the month</span></>}
        </button>
      </div>
      <AskDue />
      {days.map(day => {
        const of = list.filter(e => e.date === day);
        return (
          <section key={day}>
            <div className="simple-day"><h2>{dayName(day, today)}</h2><span>{fmt(of.reduce((a, e) => a + e.amt, 0))}</span></div>
            <ListCard pad="4px 16px">{of.map(e => <Row key={e.id} e={e} />)}</ListCard>
          </section>
        );
      })}
      {!days.length && <div className="simple-empty"><b>Nothing written down yet</b><span>Tap + each time you spend. It’s two steps: how much, and on what.</span></div>}
      {older && <button onClick={() => openSheet({ name: 'search' })} className="pr97 simple-more">See earlier expenses</button>}
    </div>
  );
}

function Row({ e }: { e: Expense }) {
  const folder = catOf(e)[0], named = !!e.note && e.note !== folder;
  return (
    <button onClick={() => openSheet({ name: 'txn', kind: 'expense', id: e.id })} className="simple-row">
      <span aria-hidden="true" className="ic" style={{ background: vivid(catHue(folder)) }}>{catMark(folder)}</span>
      <span className="tx"><span translate={named ? 'no' : undefined}>{named ? e.note : shortCat(folder)}</span>{named && <small>{shortCat(folder)}</small>}</span>
      <em>{fmt(e.amt)}</em>
    </button>
  );
}

/** Rows of blocks: the biggest alone, then two, two, and the rest. Each block is as wide as its share of the row. */
const HEIGHTS = [132, 112, 92, 78];
export function SimpleSummary() {
  const { data: d } = useApp();
  const today = ctxOf(d).today, now = monthKey(today);
  const [month, setMonth] = useState(now);
  const total = spentIn(d, month), diff = versusBefore(d, month, today), by = byFolder(d, month);
  const rows = [by.slice(0, 1), by.slice(1, 3), by.slice(3, 5)];
  for (let i = 5; i < by.length; i += 3) rows.push(by.slice(i, i + 3));
  const first = d.expenses.reduce((m, e) => (e.date < m ? e.date : m), today).slice(0, 7);
  const next = (m: string) => { const [y, n] = m.split('-').map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`; };
  const step = (to: string, off: boolean, label: string, icon: React.ReactNode) => (
    <button onClick={() => setMonth(to)} disabled={off} aria-label={label} style={{ width: 44, height: 44, borderRadius: 999, border: 0, background: 'rgba(255,255,255,.16)', color: '#fff', display: 'grid', placeItems: 'center', cursor: off ? 'default' : 'pointer', opacity: off ? 0.35 : 1, padding: 0 }}>{icon}</button>
  );
  const upTo = month === now ? 'last month by this day' : 'the month before';
  return (
    <div className="has-band simple">
      <ScreenBand tab="insights" pill={{ value: fmt(total), word: 'spent' }} />
      <div className="on-band simple-top">
        <b style={{ fontSize: 24 }}>{cap(month.slice(0, 4) === now.slice(0, 4) ? monthName(month) : fmtDay(month + '-15', { month: 'long', year: 'numeric' }))}</b>
        {step(prevMonthKey(month), month <= first, 'Previous month', <I.ChevronLeft size={20} />)}
        {step(next(month), month >= now, 'Next month', <I.Chevron size={20} />)}
      </div>
      <div className="on-band" style={{ display: 'flex', flexDirection: 'column', padding: '0 4px 4px' }}>
        <span className="simple-num" data-long={fmt(total).length > 11 || undefined}><RollingMoney value={total} chip={false} /></span>
        {diff !== null && <span style={{ marginTop: 8, fontSize: 15, fontWeight: 500, lineHeight: 1.4, textWrap: 'balance' }}>{Math.abs(diff) < 1 ? `The same as ${upTo}` : diff < 0 ? `${fmt(-diff)} less than ${upTo}` : `${fmt(diff)} more than ${upTo}`}</span>}
      </div>
      {by.length > 0 ? <>
        <SectionHead title="Where it went" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rows.filter(r => r.length).map((r, i) => (
            <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {r.map(x => (
                <button key={x.name} onClick={() => openSheet({ name: 'search', cat: x.name, from: month + '-01', to: month + '-31' })} className={`glow simple-blk${i ? '' : ' big'}${i > 2 ? ' sm' : ''}`} style={{ ...lively(catHue(x.name)), flexGrow: x.amt, height: HEIGHTS[Math.min(i, 3)] }}>
                  <span className="hd"><span aria-hidden="true" className="mk">{catMark(x.name)}</span><span className="nm">{shortCat(x.name)}</span></span>
                  <b>{fmt(x.amt)}</b>
                </button>
              ))}
            </div>
          ))}
        </div>
      </> : <div className="simple-empty"><b>Nothing written down this month</b><span>When you add expenses, here you'll see what they went on.</span></div>}
    </div>
  );
}
