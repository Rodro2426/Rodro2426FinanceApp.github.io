// A photo of a receipt or a bank statement, read and ready to check (POCKETS Plus, lib/scan.ts). A receipt ends in the same
// card as the chat; a statement is compared with the account by its amounts, and leaves it at the statement's total (lib/statement.ts).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usualPocket, type Draft } from '../lib/ask';
import { catHue } from '../lib/catHue';
import { codeOf } from '../lib/currency';
import { ownCur } from '../lib/acctCur';
import { relDay, shortDate, todayISO } from '../lib/dates';
import { fmt, num, roundAmt } from '../lib/derive';
import { tr } from '../lib/i18n';
import { accountOf, already, comesTo, filesOk, lines, near, pieces, read, receiptDrafts, saveLines, setFilesOk, type Found, type Line } from '../lib/scan';
import { compare, rematch, settle, wayBack, type Paper } from '../lib/statement';
import { closeSheet, flash, getData, setData, useApp } from '../lib/store';
import { Segmented } from '../ui/bits';
import { CategoryPicker, FolderIcon } from '../ui/CategoryPicker';
import { Cards, Drafts } from '../ui/Drafts';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import { MoneyInput } from '../ui/MoneyInput';
import { PickPapers, takeChosen } from '../ui/PickPapers';
import { askPeople } from '../ui/shortcutFeed';
import { SheetFrame } from './Sheet';

const WRONG: Record<string, string> = {
  kind: "I can't read that kind of file. Use a photo, a PDF or a CSV.", many: 'That’s too much at once. Up to 4 photos, or a statement of 20 pages.', big: 'That file is too big. Try a lighter one.',
  none: "I couldn't find purchases in it. Try a photo with more light, flat and with the whole receipt.", 'month used up': "You've used this month's Claude. It starts again next month.", ai: "I couldn't read it right now. Check your internet and try again."
};
type Two = { one: Draft; parts?: Draft[]; was?: { name: string; date: string }; odd?: string };

export function ScanSheet() {
  const [files, setFiles] = useState<File[]>(takeChosen), [may, setMay] = useState(filesOk), [step, setStep] = useState<[number, number]>(), [err, setErr] = useState('');
  const [locked, setLocked] = useState<'locked' | 'wrong'>(), [pass, setPass] = useState(''), [found, setFound] = useState<Found>(), [bought, setBought] = useState<Two[]>(), [pic, setPic] = useState('');
  const stop = useRef<AbortController>(null), today = todayISO();
  const go = async (fs: File[], password?: string) => {
    stop.current?.abort(); const me = stop.current = new AbortController(), gone = () => me.signal.aborted;
    setErr(''); setLocked(undefined); setFound(undefined); setBought(undefined); setStep([0, 0]);
    try {
      const ps = await pieces(fs, password); if (gone()) return;
      const d = getData(), f = await read(ps, d, askPeople(), today, (a, b) => { if (!gone()) setStep([a, b]); }, me.signal); if (gone()) return;
      if (!f.rows.length && !f.receipts.length) throw new Error('none');
      haptic('success'); setStep(undefined); setPass('');
      if (f.rows.length) return setFound(f);
      const was = already(d, f.receipts.map(r => ({ date: r.date || today, amt: r.total, way: 'out' as const, name: r.store })));
      setBought(f.receipts.map((r, i) => ({ ...receiptDrafts(d, r, today), was: was[i], odd: r.cur && r.cur !== codeOf(d.settings.currency) ? r.cur : undefined })));
    } catch (e) {
      if (gone()) return; const why = (e as Error).message; setStep(undefined);
      if (why === 'locked' || why === 'wrong') return setLocked(why);
      if (import.meta.env.DEV) console.warn('scan:', why); setErr(WRONG[why] ?? WRONG.ai);
    }
  };
  const pick = (f: File[]) => { setFiles(f); if (may) void go(f); };
  useEffect(() => { if (may && (files.length || (import.meta.env.DEV && '__scan' in window))) void go(files); return () => stop.current?.abort(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = files.find(x => /^image\//.test(x.type)); if (!f) return setPic(''); const u = URL.createObjectURL(f); setPic(u); return () => URL.revokeObjectURL(u); }, [files]);
  const again = (label: string, main?: boolean) => <PickPapers className={main ? 'sc-main' : 'sc-more'} label={label} onPick={pick}><I.Receipt size={19} sw={2.1} /><span>{label}</span></PickPapers>;
  const ask = !may && !step;
  return (
    <SheetFrame title={found ? 'Your statement' : bought ? 'Your receipt' : 'Photo or statement'}>
      <div className="say scan">
        {ask ? <div className="ch-ans ch-may">
          <b>Can Claude read it?</b>
          <p>The photo or the statement is sent to Claude, by Anthropic, only to read it. From a PDF or a CSV, long numbers and emails are hidden first. A photo goes as it is.</p>
          <button className="save" onClick={() => { haptic('success'); setFilesOk(true); setMay(true); if (files.length) void go(files); }}>Yes, read it</button>
          <button className="no" onClick={closeSheet}>Not now</button>
        </div> : step ? <div className="sc-read" role="status">
          <span className="sc-paper" aria-hidden="true">{pic ? <img src={pic} alt="" /> : <span className="ls">{[82, 58, 74, 46, 66].map(w => <i key={w} style={{ width: `${w}%` }} />)}</span>}<u /></span>
          <b>{step[1] > 1 ? `Reading part ${Math.min(step[0] + 1, step[1])} of ${step[1]}…` : 'Reading it…'}</b>
        </div> : locked ? <form className="sc-lock" onSubmit={e => { e.preventDefault(); if (pass) void go(files, pass); }}>
          <p className="hint">{locked === 'wrong' ? "That's not the password. Try again." : 'This PDF has a password. Banks usually use your ID number.'}</p>
          <span><input type="password" autoComplete="off" value={pass} onChange={e => setPass(e.target.value)} placeholder="PDF password" aria-label="PDF password" /><button aria-label="Open it" disabled={!pass}><I.ArrowUp size={22} sw={2.6} /></button></span>
          <p className="sc-note">It opens on your iPhone. The password isn't sent or kept.</p>
        </form> : bought ? <Receipts xs={bought} more={again('Read another one')} />
          : found ? <Statement f={found} /> : <>
            <p className="hint" role={err ? 'alert' : undefined}>{err || 'A receipt, a screenshot of your bank or a statement in PDF or CSV.'}</p>
            {again(err ? 'Try another one' : 'Choose it', true)}
          </>}
      </div>
    </SheetFrame>
  );
}

/* ---------------- Receipts ---------------- */
function Receipts({ xs, more }: { xs: Two[]; more: ReactNode }) {
  const [saved, setSaved] = useState(0);
  return <>{xs.map((x, i) => <OneReceipt key={i} x={x} onSaved={v => setSaved(n => n + (v ? 1 : -1))} />)}{saved === xs.length && more}</>;
}
function OneReceipt({ x, onSaved }: { x: Two; onSaved: (v: boolean) => void }) {
  const today = todayISO(), [how, setHow] = useState<'one' | 'parts'>(x.parts && !x.was ? 'parts' : 'one'), [t, setT] = useState<{ drafts?: Draft[]; saved?: string[] }>({ drafts: x.parts && !x.was ? x.parts : [x.one] });
  return <div className="sc-one">
    {x.was && !t.saved && <p className="sc-warn" role="status"><I.Bulb size={18} /><span translate="no">{tr(`You may already have it: ${x.was.name}, ${relDay(x.was.date, today)}. If it's the same one, don't save it.`)}</span></p>}
    {x.odd && !t.saved && <p className="sc-warn" role="status"><I.Bulb size={18} /><span>{`This receipt is in ${x.odd}. Write the amount in your currency.`}</span></p>}
    {x.parts && !t.saved && <Segmented items={[['parts', 'By category'], ['one', 'One expense']]} value={how} onPick={v => { setHow(v); setT({ drafts: v === 'parts' ? x.parts : [x.one] }); }} mt={0} />}
    <Drafts key={how} t={t} put={p => { setT(y => ({ ...y, ...p })); if ('saved' in p) onSaved(!!p.saved); }} />
  </div>;
}

/* ---------------- Statements ---------------- */
function Statement({ f }: { f: Found }) {
  const { data: d } = useApp(), today = todayISO(), simple = !!d.settings.simple;
  const [acct, setAcct] = useState(() => accountOf(getData(), f) || (simple ? d.accounts.find(a => !a.notMine)?.id ?? '' : '')), a = d.accounts.find(y => y.id === acct), card = a?.type === 'card';
  // The total that was read can be corrected, or typed when the document doesn't say it.
  const [typed, setTyped] = useState(f.total === undefined ? '' : String(Math.abs(f.total))), total = typed === '' ? undefined : num(typed) * (f.total !== undefined && f.total < 0 ? -1 : 1);
  const ds = f.rows.filter(x => x.sort !== 'old').map(x => x.date).sort(), last = ds[ds.length - 1] ?? today, end = f.to ?? (f.total !== undefined ? last : today);
  const paper: Paper = { total, from: f.from ?? ds[0] ?? end, to: end < last ? last : end, full: f.total !== undefined && f.missed <= 2 };
  const match = (l: Line[], id: string) => (simple || !id ? l : rematch(getData(), l, id, paper));
  const [xs, setXs] = useState(() => match(lines(getData(), f.rows, today), acct)), [keep, setKeep] = useState<boolean>(), [open, setOpen] = useState(-1), [drop, setDrop] = useState<string[]>([]);
  const on = xs.filter(x => x.on), spent = roundAmt(on.reduce((n, x) => n + (x.way === 'out' && !x.hit ? x.amt : 0), 0));
  const r = useMemo(() => (a && !simple ? settle(d, xs, acct, paper, today, { keep, drop }) : undefined), [d, xs, acct, typed, keep, drop]); // eslint-disable-line react-hooks/exhaustive-deps
  const extras = useMemo(() => (a && !simple ? compare(d, acct, xs, paper).extras : []), [d, xs, acct]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (i: number, p: Partial<Line>) => setXs(l => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  // One Rappi filed is all of them: the rest with the same name follow.
  const file = (i: number, cat: string, sub: string) => setXs(l => l.map((x, k) => (k === i || (x.name === l[i].name && x.way === 'out') ? { ...x, cat, sub, p: simple ? '' : usualPocket(d, cat, sub) || x.p } : x)));
  const idle = !on.length && !drop.length && !r?.gap;
  const save = () => {
    if (idle) return closeSheet();
    const was = getData(), now = simple ? saveLines(was, on, acct, today).data : settle(was, xs, acct, paper, today, { keep, drop }).data;
    setData(now); haptic('success'); closeSheet(); const back = wayBack(was, now);
    flash(simple || total === undefined ? (on.length === 1 ? 'Saved 1 movement' : `Saved ${on.length} movements`) : 'It matches your statement', () => setData(back));
  };
  const tick = (label: string, is: boolean, go: () => void, off?: boolean) => <button className="sk" role="checkbox" aria-checked={is} disabled={off} aria-label={label} translate="no" onClick={() => { haptic(); go(); }}><I.Check size={15} sw={3.4} /></button>;
  const row = (x: Line, i: number, why?: string) => <div key={i} className="sc-row" data-on={x.on || undefined}>
    <div className="ln2">
      {tick(`${x.name}, ${fmt(x.amt)}`, x.on, () => change(i, { on: !x.on }), x.other || (!!x.hit && !x.hit.fix && !x.hit.from))}
      <button className="bd" disabled={x.way === 'in' || x.other || !!x.hit} aria-expanded={open === i} onClick={() => { haptic(); setOpen(open === i ? -1 : i); }}>
        {x.way === 'in' ? <span className="inc" aria-hidden="true"><I.ArrowUp size={18} sw={2.6} /></span> : <FolderIcon hue={x.cat ? catHue(x.cat) : 260} name={x.cat || undefined} size={36} />}
        <span className="t"><b translate="no">{x.name}</b><small translate="no">{[shortDate(x.date), why ? tr(why) : x.way === 'in' ? tr('Money in') : tr(x.sub || x.cat || 'Choose a category')].join(' · ')}</small></span>
        <b className="am" translate="no">{x.other && x.cur ? `${x.cur} ${x.amt.toLocaleString()}` : (x.way === 'in' ? '+' : '') + fmt(x.amt)}</b>
      </button>
    </div>
    {open === i && <div className="in"><CategoryPicker compact start needSub={!simple} value={[x.cat, x.sub]} onChange={([cat, sub]) => { file(i, cat, sub); if (sub || simple) setOpen(-1); }} /></div>}
  </div>;
  const idx = xs.map((x, i) => [x, i] as const), why = (x: Line) => (x.doubt ? 'Check this amount' : undefined), nameOf = (id?: string) => d.accounts.find(y => y.id === id)?.name ?? '';
  const fresh = idx.filter(([x]) => !x.was && !x.other && x.sort === 'normal'), fixed = idx.filter(([x]) => x.hit?.fix), moved = idx.filter(([x]) => x.hit?.from), had = idx.filter(([x]) => x.was && !x.hit?.fix && !x.hit?.from), out = idx.filter(([x]) => !x.was && (x.other || x.sort !== 'normal'));
  const reason = (x: Line) => (x.other ? (x.way === 'in' ? 'Money in' : 'In another currency') : x.sort === 'own' ? 'Between your accounts' : 'From an earlier purchase');
  const all = fresh.every(([x]) => x.on), odd = extras.filter(e => !e.soon), soon = extras.filter(e => e.soon), sum = comesTo(f);
  const extra = (e: typeof extras[number]) => <div key={e.id} className="sc-row" data-on={drop.includes(e.id) || undefined}><div className="ln2">
    {tick(`${e.name}, ${fmt(e.amt)}`, drop.includes(e.id), () => setDrop(l => (l.includes(e.id) ? l.filter(z => z !== e.id) : [...l, e.id])), !e.plain || e.soon)}
    <span className="bd"><span className="t"><b translate="no">{e.name}</b><small translate="no">{[shortDate(e.date), tr(drop.includes(e.id) ? 'It will be taken out' : e.soon ? 'Close to the cutoff' : 'Not in the statement')].join(' · ')}</small></span><b className="am" translate="no">{(e.way === 'in' ? '+' : '') + fmt(e.amt)}</b></span>
  </div></div>;
  const which = <section ref={seen}><h3>Which account is it from?</h3><Cards d={d} value={acct} on={id => { setAcct(id); setKeep(undefined); setDrop([]); setOpen(-1); setXs(l => match(l, id)); }} /></section>;
  // shortcut: the match works in the app's currency, so a statement in another one is refused; convert its lines if someone needs it.
  if (!simple && ownCur(d, a)) return <>{which}<p className="sc-warn" role="status"><I.Bulb size={18} /><span>{`This account is in ${ownCur(d, a)}. For now I can only compare statements of accounts in your currency. To match it, use Adjust balance.`}</span></p></>;
  return <>
    {f.missed > 2 && <p className="sc-warn" role="status"><I.Bulb size={18} /><span>{`I may have missed some: ${f.missed} more lines look like movements. Compare the total with your statement.`}</span></p>}
    {f.missed <= 2 && f.card === false && f.start !== undefined && f.total !== undefined && !near(sum, f.total) && <p className="sc-warn" role="status"><I.Bulb size={18} /><span>{`What I read adds up to ${fmt(sum)}, not to the final balance. Something may be missing or misread.`}</span></p>}
    {!simple && which}
    {a && r && <section className="sc-sum" data-ok={(total !== undefined && !r.gap) || undefined}>
      <h4 role="status">{total === undefined ? (card ? 'How much do you owe, says the bank?' : 'How much is there, says the bank?') : r.gap ? 'The numbers are not the same' : <><I.Check size={20} sw={3} /><span>The numbers are the same</span></>}</h4>
      <dl>
        <div><dt>{total === undefined ? 'The bank' : tr(`Statement, ${shortDate(paper.to)}`)}</dt><dd><MoneyInput value={typed} onChange={setTyped} placeholder="Type it" ariaLabel="Total of the statement" style={{ height: 44, padding: '0 14px', borderRadius: 22, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-text)', fontSize: 17, fontWeight: 800, textAlign: 'right', fontFamily: 'inherit' }} /></dd></div>
        {total !== undefined && <div><dt>The app, that day</dt><dd translate="no">{fmt(roundAmt(r.app))}</dd></div>}
        {total !== undefined && r.gap !== 0 && <div className="off"><dt>Difference</dt><dd translate="no">{fmt(Math.abs(r.gap))}</dd></div>}
      </dl>
      {total === undefined && <p>With that total I can check that the app and the bank are the same.</p>}
      {!idle && <ul>
        {r.added > 0 && <li>{r.added === 1 ? 'Adds the movement that was missing' : `Adds the ${r.added} movements that were missing`}</li>}
        {r.changed > 0 && <li>{r.changed === 1 ? 'Corrects 1 that was different' : `Corrects ${r.changed} that were different`}</li>}
        {r.swapped > 0 && <li>{`They replace ${fmt(r.swapped)} of balance adjustments`}</li>}
        {r.odd !== 0 && total !== undefined && r.gap !== 0 && <li>{`${fmt(Math.abs(r.odd))} has no movement behind it: only the balance is corrected`}</li>}
      </ul>}
      {!idle && <div className="end"><span>{card ? 'You will owe' : 'You will have'}</span><b translate="no">{fmt(r.now)}</b>{total !== undefined && r.later !== 0 && <small>{r.later > 0 ? `The statement plus ${fmt(r.later)} after ${shortDate(paper.to)}` : `The statement less ${fmt(-r.later)} after ${shortDate(paper.to)}`}</small>}</div>}
    </section>}
    {a && r && (total === undefined ? on.length > 0 : paper.to < today && r.gap !== 0) && <section><h3>{card ? 'And how much do you owe today?' : 'And how much do you have today?'}</h3>
      <div className="sc-bal" role="radiogroup" aria-label="Balance">{([[false, total === undefined ? settle(d, xs, acct, paper, today, { keep: false, drop }).now : a.bal + r.gap, total === undefined ? 'These movements were missing' : 'The statement and what came after'], [true, a.bal, 'The balance was already right']] as const).map(([k, n, t]) => <button key={t} role="radio" aria-checked={near(r.now, n)} onClick={() => { haptic(); setKeep(k); }}><b translate="no">{fmt(roundAmt(n))}</b><small>{t}</small></button>)}</div></section>}
    <section><h3><span>{fresh.length ? (simple || !a ? `New (${fresh.length})` : `Missing in the app (${fresh.length})`) : 'Nothing is missing'}</span>{fresh.length > 1 && <button onClick={() => { haptic(); setXs(l => l.map((x, k) => (fresh.some(([, j]) => j === k) ? { ...x, on: !all } : x))); }}>{all ? 'None' : 'All'}</button>}</h3>
      {fresh.length ? <div className="sc-list">{fresh.map(([x, i]) => row(x, i, why(x)))}</div> : <p className="sc-note">Everything in it was already written down.</p>}</section>
    {fixed.length > 0 && <section><h3>{`With another amount (${fixed.length})`}</h3><div className="sc-list">{fixed.map(([x, i]) => row(x, i, tr(`You had ${fmt(x.hit!.amt)}`)))}</div></section>}
    {moved.length > 0 && <section><h3>{`They were in another account (${moved.length})`}</h3><div className="sc-list">{moved.map(([x, i]) => row(x, i, tr(`You had it in ${tr(nameOf(x.hit!.from))}`)))}</div></section>}
    {odd.length > 0 && <section><h3>{`In the app, not in the statement (${odd.length})`}</h3><p className="sc-note">Mark the repeated ones and they are taken out.</p><div className="sc-list">{odd.map(extra)}</div></section>}
    {had.length > 0 && <Fold title={`You already had them (${had.length})`}>{had.map(([x, i]) => row(x, i, tr(`It’s ${x.was!.name}, ${shortDate(x.was!.date)}`)))}</Fold>}
    {soon.length > 0 && <Fold title={`For the next statement (${soon.length})`}>{soon.map(extra)}</Fold>}
    {out.length > 0 && <Fold title={`Left out (${out.length})`}>{out.map(([x, i]) => row(x, i, reason(x)))}</Fold>}
    <button className="sc-main" data-rest={open >= 0 || undefined} disabled={!acct} onClick={save}>{!acct ? 'Choose the account' : idle ? 'Done' : simple || total === undefined ? `Save ${on.length} · ${fmt(spent)} spent` : on.length ? `Save ${on.length} and make it match` : 'Make it match'}</button>
  </>;
}
/** The account guessed from the bank's name is in sight, not cut at the edge. */
const seen = (el: HTMLElement | null) => { const c = el?.querySelector<HTMLElement>('[aria-pressed="true"]'), row = c?.parentElement; if (c && row) row.scrollLeft = c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2; };
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <section><button className="sc-fold" aria-expanded={open} onClick={() => { haptic(); setOpen(!open); }}><span>{title}</span><I.Chevron size={17} /></button>{open && <div className="sc-list">{children}</div>}</section>;
}
