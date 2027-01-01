import { payable } from '../lib/boxes';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cardCycle, cardDueLabel, payDayOf } from '../lib/cards';
import { openTripLink } from '../lib/tripNotify';
import { useApp, setData, flash, openSheet, closeSheet, getState } from '../lib/store';
import { HUES, TEXT, ink, tint, lively } from '../lib/constants';
import { curCode, fmt, isCOP, num, roundAmt, uid, curInfo } from '../lib/derive';
import { refreshUsdRate } from '../lib/invest';
import { addDays, prevMonthKey, relDay, shortDate, todayISO } from '../lib/dates';
import { ensureTrm, fmtUsd, latestRate, trmFor } from '../lib/trm';
import { KIND_LABEL, approxLocal, askDay, localAmount, askTitle, describeDay, dueDate, isIncome, liveNotifs, monthNames, ordinal, pendingAsks, saidNo, shortDue, whenText } from '../lib/schedule';
import { goalFor, lumpy, monthlyFor, startSaving, stopSaving } from '../lib/setAside';
import { MoneyInput } from '../ui/MoneyInput';
import { DEFAULT_BEFORE, DEFAULT_DAY, notifyTime } from '../lib/reminders';
import type { Bill, NotifKind, ScheduleKind } from '../lib/types';
import { BillBadge, PrimaryBtn, FieldLabel, GhostDanger, Segmented, SmallAmount, Toggle, textInput } from '../ui/bits';
import { pickPhoto } from '../lib/photo';
import { makeBackup } from '../lib/backup';
import { sayNotThisMonth, sayNotYet, sayYes } from '../ui/AskDue';
import { SheetFrame } from './Sheet';
import * as I from '../ui/icons';
import { tr } from '../lib/i18n';

const KIND_ITEMS: [ScheduleKind, string][] = [['Income', 'Income'], ['Bill', 'Bill'], ['Subscription', 'Subscription'], ['CardPayment', 'Card payment']];
const KIND_HINT: Record<ScheduleKind, string> = { Income: 'Money that comes in every month, like your pay', Bill: 'Rent, utilities, anything you pay each month', Subscription: 'Streaming, apps and other plans', CardPayment: 'Paying off a credit card each month' };
const NEW_TITLE: Record<ScheduleKind, string> = { Income: 'New income', Bill: 'New bill', Subscription: 'New subscription', CardPayment: 'New card payment' };
const PLACEHOLDER: Record<ScheduleKind, string> = { Income: 'Salary', Bill: 'Rent', Subscription: 'Netflix', CardPayment: 'Card payment' };
const DEFAULT_CAT: Record<ScheduleKind, string> = { Income: '', Bill: 'Utilities', Subscription: 'Subscriptions', CardPayment: '' };
/** "Nov 15" → 15 */
const chip = (on: boolean) => ({ background: on ? TEXT : 'var(--surface)', color: on ? 'var(--on-text)' : TEXT });

/* ---------------- Add / edit scheduled income, bill or subscription ---------------- */
export function ScheduleSheet({ id, day, kind: kind0, seed, card: card0 }: { card?: string; id: string | null; day?: number; kind?: ScheduleKind; /** A new one started from a suggestion (setup): its name and category. */ seed?: { name: string; cat?: string; sub?: string; /** Starts on Some months (a once-a-year idea, a bonus). */ when?: 'some' } }) {
  const { data: d } = useApp();
  const close = closeSheet, hosted = !!getState().ui.setup;
  const base = id ? d.bills.find(b => b.id === id) : undefined;
  // In the setup the pay comes from the income step, so a new item there is never income.
  // Nor a card payment while there's no card to pay.
  const kinds = hosted && base?.kind !== 'Income' ? KIND_ITEMS.filter(([k]) => k !== 'Income' && (k !== 'CardPayment' || d.accounts.some(a => a.type === 'card'))) : KIND_ITEMS;
  const [kind, setKind] = useState<ScheduleKind>(base?.kind ?? kind0 ?? 'Bill');
  // The kind is fixed by where you came from; a new item opened without one asks it first, then shows only that kind.
  const [chosen, setChosen] = useState(!!base || !!kind0);
  const [name, setName] = useState(base?.name ?? seed?.name ?? '');
  const [amt, setAmt] = useState(base ? String(base.amt) : '');
  const [currency, setCurrency] = useState<'USD' | 'COP'>(base?.currency ?? 'COP');
  const canUsd = curCode() !== 'USD';
  const usd = canUsd && currency === 'USD';
  const todayTrm = trmFor(d, todayISO());
  useEffect(() => { if (usd && isCOP()) ensureTrm([todayISO()]); else if (usd) refreshUsdRate(); }, [usd]);
  const rate = (isCOP() ? todayTrm : undefined) ?? latestRate(d);
  const [dueDay, setDueDay] = useState(base?.dueDay ?? day ?? 1);
  const [acct, setAcct] = useState(base?.acct ?? (d.accounts.find(a => a.type === 'bank') || d.accounts.find(a => a.type !== 'card') || d.accounts[0])?.id ?? '');
  const [auto, setAuto] = useState(base ? !!base.auto : d.accounts.length > 0); // with no account to move it, a reminder
  // Not automatic: ask on the day (a yes moves the money) or only remind.
  const [ask, setAsk] = useState(base ? !!base.ask : true);
  const [others, setOthers] = useState(!!base?.notMine);
  const [pocket, setPocket] = useState(base?.pocket ?? '');
  const [cat, setCat] = useState(base?.cat ?? seed?.cat ?? DEFAULT_CAT[base?.kind ?? kind0 ?? 'Bill']);
  const [confirmDel, setConfirmDel] = useState(false);
  const [photo, setPhoto] = useState<string | null>(base?.photo ?? null);
  const cards = d.accounts.filter(a => a.type === 'card');
  const [toCard, setToCard] = useState(base?.toCard ?? card0 ?? cards[0]?.id ?? '');
  const [payMode, setPayMode] = useState<'full' | 'fixed'>(base?.payMode === 'fixed' ? 'fixed' : 'full');
  // Lock-screen notifications for this event: the day before and on the day, each at its own time (or off).
  const [before, setBefore] = useState<string | null>(base ? notifyTime(base, 'before') : DEFAULT_BEFORE);
  const [onDay, setOnDay] = useState<string | null>(base ? notifyTime(base, 'day') : DEFAULT_DAY);
  // A new item opens on its amount; an existing one starts with every row closed.
  const [open, setOpen] = useState<string | null>(base ? null : 'amt');
  // When it falls: every month, only some months, or a different amount each month.
  const [when, setWhen] = useState<'every' | 'some' | 'vary'>(base?.amts ? 'vary' : base?.months?.length || seed?.when ? 'some' : 'every');
  const [months, setMonths] = useState<number[]>(base?.months ?? []);
  const [amts, setAmts] = useState<string[]>(base?.amts ? base.amts.map(x => (x > 0 ? String(x) : '')) : Array(12).fill(''));
  const [saveFor, setSaveFor] = useState(base ? !!goalFor(d, base.id) : true);
  const dayStrip = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open === 'day') dayStrip.current?.querySelector('[data-on]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [open]);

  const income = kind === 'Income', cardPay = kind === 'CardPayment';
  const accounts = income || cardPay ? payable(d, base?.acct).filter(a => a.type !== 'card') : payable(d, base?.acct);
  const acctOk = accounts.some(a => a.id === acct);
  const card = cards.find(c => c.id === toCard);
  const varied = amts.map(num), vary = when === 'vary', some = when === 'some' && months.length > 0 && months.length < 12;
  const v = vary ? varied.reduce((a, x) => a + x, 0) / 12 : num(amt);
  const notMineOn = others && !income && !cardPay;
  const cy = card ? cardCycle(d, card, todayISO()) : null;
  const cant = cardPay ? !card || !acctOk || (payMode === 'fixed' && !(v > 0)) : !name.trim() || !(v > 0) || (auto && !notMineOn && !acctOk);
  const acctName = accounts.find(a => a.id === acct)?.name;
  const hue = base?.hue ?? (income ? 150 : HUES[d.bills.length % HUES.length]);

  const pickKind = (k: ScheduleKind) => {
    setKind(k);
    if (!base) setCat(DEFAULT_CAT[k]);
    if ((k === 'Income' || k === 'CardPayment') && !d.accounts.some(a => a.id === acct && a.type !== 'card')) setAcct(d.accounts.find(a => a.type !== 'card')?.id ?? '');
    if (k === 'CardPayment' && !base && card) setDueDay(payDayOf(card) || dueDay);
  };

  const save = () => {
    if (cant) return;
    const today = todayISO();
    // Only start moving money from today on, so nothing is charged retroactively.
    const restart = !base || (auto && (!base.auto || base.acct !== acct || base.toCard !== toCard));
    // One that starts asking now asks from this month on, not about months you never ticked.
    const month1 = `${today.slice(0, 7)}-01`, start = restart ? today : !auto && ask && !base!.ask && (base!.start ?? '') < month1 ? month1 : base!.start;
    const subs = d.cats.find(c => c.name === cat)?.subs || [];
    const own = !cardPay && !base?.salary;
    const patch: Partial<Bill> = cardPay ? {
      name: `${card!.name} payment`, hue: card!.hue, kind, amt: payMode === 'fixed' ? roundAmt(v) : 0, currency: undefined, dueDay, photo: card!.photo ?? null, acct, toCard, payMode, auto, ask: !auto && ask ? true : undefined,
      pocket: undefined, cat: undefined, sub: undefined, start
    } : {
      name: name.trim(), kind, amt: base?.salary ? base.amt : usd ? Math.round(v * 100) / 100 : roundAmt(v), currency: usd ? 'USD' : undefined, dueDay, photo, acct: acctOk && !notMineOn ? acct : undefined, auto: auto && acctOk && !notMineOn, ask: !auto && ask && acctOk && !notMineOn ? true : undefined, notMine: notMineOn || undefined,
      pocket: income || notMineOn ? undefined : pocket || undefined, cat: income ? undefined : cat, sub: income ? undefined : base && base.cat === cat ? base.sub : (seed?.cat === cat && seed.sub) || subs[0] || '',
      start,
      months: own && some ? [...months].sort((a, b) => a - b) : undefined,
      amts: own && vary ? varied.map(x => (usd ? Math.round(x * 100) / 100 : roundAmt(Math.max(0, x)))) : undefined
    };
    if (own && vary) patch.amt = usd ? Math.round(v * 100) / 100 : roundAmt(v);
    patch.notify = before === DEFAULT_BEFORE && onDay === DEFAULT_DAY ? undefined : { before, day: onDay };
    const bid = base?.id ?? uid('b');
    if (base) setData(x => ({ bills: x.bills.map(b => (b.id === base.id ? { ...b, ...patch } : b)) }));
    else setData(x => ({ bills: [...x.bills, { id: bid, hue, paidMonths: [], ...patch } as Bill] }));
    // "Save for this": a goal sets aside a twelfth of the year's cost every month.
    setData(x => { const b = x.bills.find(y => y.id === bid)!; return lumpy(b) && saveFor && !b.notMine ? startSaving(x, b) : stopSaving(x, bid); });
    close(); flash(base ? `${patch.name} updated` : `${patch.name} scheduled`);
  };
  const notifRow = (label: string, sub: string, v: string | null, set: (x: string | null) => void, def: string) => (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0' }}>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{v ? sub : 'Off'}</span>
              </span>
              {v && <input type="time" value={v} onChange={e => set(e.target.value || def)} aria-label={`${label}: time`} style={{ height: 40, borderRadius: 14, border: 0, background: 'var(--color-neutral-100)', color: TEXT, padding: '0 10px', fontSize: 17, fontWeight: 700, fontFamily: 'inherit' }} />}
              <Toggle on={!!v} onChange={on => set(on ? def : null)} label={label} />
            </div>
          );
  const remove = () => {
    if (!confirmDel) return setConfirmDel(true);
    setData(x => ({ bills: x.bills.filter(b => b.id !== base!.id) }));
    close(); flash(`${base!.name} deleted`);
  };

  // Option B: the item as it will look on top, then a row per setting that opens right where it is.
  const whenNow = whenText({ amts: vary ? varied : undefined, months: some ? months : undefined } as Bill);
  const lumpyNow = !income && !cardPay && !notMineOn && !base?.salary && (some || (vary && varied.some(x => !(x > 0))));
  const perMonth = lumpyNow ? monthlyFor(d, { kind, amt: v, amts: vary ? varied : undefined, months: some ? months : undefined } as Bill) : 0;
  const amtText = cardPay ? (payMode === 'full' ? 'Minimum payment' : fmt(v)) : usd ? fmtUsd(v) : fmt(v);
  const bigText = base?.salary ? fmt(base.amt) : amtText;
  const howText = notMineOn ? 'Someone else pays it · just a reminder'
    : auto && acctName ? (income ? `Arrives on its own in ${acctName}` : `Paid automatically from ${acctName}`) : ask && acctName ? 'Asks me on the day' : "Just remind me, I'll tick it off myself";
  const notifText = before && onDay ? 'The day before and on the day' : before ? 'The day before' : onDay ? 'On the day' : 'Off';
  const group: CSSProperties = { marginTop: 12, background: 'var(--surface)', borderRadius: 24, overflow: 'hidden' };
  const sep = <div style={{ height: 1, background: 'var(--color-neutral-200)', margin: '0 14px' }} />;
  const row = (k: string, label: string, value: string, body: ReactNode) => <>
    <button onClick={() => setOpen(o => (o === k ? null : k))} aria-expanded={open === k} style={{ width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', border: 0, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
      <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '55%' }}>{value}</span>
      <span aria-hidden="true" style={{ display: 'flex', color: 'var(--color-neutral-500)', transform: open === k ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }}><I.Chevron size={16} /></span>
    </button>
    {open === k && <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column' }}>{body}</div>}
  </>;
  const toggleLine = (title: string, sub: string, on: boolean, set: (x: boolean) => void) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
        <span style={{ fontSize: 12, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>{sub}</span>
      </div>
      <Toggle on={on} onChange={set} label={title} />
    </div>
  );
  const note = (t: string) => <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{t}</span>;
  const strip = { display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -14px', padding: '0 14px' } as const;

  const amountBody = cardPay ? <>
    <Segmented items={[['full', 'Minimum payment'], ['fixed', 'Fixed amount']]} value={payMode} onPick={setPayMode} mt={0} />
    {payMode === 'fixed' && <div style={{ marginTop: 8 }}><SmallAmount value={amt} onChange={setAmt} /></div>}
    {note(payMode === 'full' ? (cy?.cycle ? `Pays what you bought up to the cutoff and haven't paid yet (now ${fmt(cy.statement)}). What you buy after the cutoff waits for the next cycle.` : `Pays whatever the card owes that day${card ? ` (now ${fmt(card.bal)})` : ''}. Add the card's cutoff day to leave out what you buy after it.`) : 'Never more than the card owes.')}
    {note("If the account doesn't have enough, it pays what's there.")}
  </> : <>
    {canUsd && <div style={{ display: 'flex', gap: 2, background: 'var(--color-neutral-200)', borderRadius: 999, padding: 3, alignSelf: 'flex-start', marginBottom: 8 }}>
      {(['COP', 'USD'] as const).map(c => (
        <button key={c} onClick={() => { if (c !== currency) { setCurrency(c); setAmt(''); } }} style={{ height: 28, padding: '0 12px', borderRadius: 999, border: 0, background: currency === c ? 'var(--surface)' : 'transparent', boxShadow: currency === c ? 'var(--shadow-sm)' : 'none', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{c === 'COP' ? curCode() : 'USD'}</button>
      ))}
    </div>}
    {usd ? (
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--color-neutral-100)', borderRadius: 14, padding: '13px 18px' }}>
        <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>US$</span>
        <input type="text" inputMode="decimal" placeholder={`0${curInfo().dec}00`} aria-label="Amount in dollars" value={amt.replace('.', curInfo().dec)} onChange={e => setAmt(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{2}).+/, '$1'))}
          style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
      </div>
    ) : <SmallAmount value={amt} onChange={setAmt} />}
    {usd && note(`${isCOP() && todayTrm ? `Today's TRM is ${fmt(todayTrm)}` : `About ${fmt(rate)} per dollar`}${v > 0 ? `, so ${fmtUsd(v)} ≈ ${fmt(v * rate)}` : ''}. ${auto ? (isCOP() ? 'On the day it runs, it uses that day\'s official TRM.' : 'On the day it runs, it uses that day\'s rate.') : ''}`)}
  </>;

  return (
    !chosen ? <SheetFrame title="What do you want to add?">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
        {kinds.map(([k, label]) => (
          <button key={k} onClick={() => { pickKind(k); setChosen(true); }} className="hv-n200" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 20, border: 0, background: 'var(--surface)', color: TEXT, textAlign: 'left', cursor: 'pointer' }}>
            <BillBadge b={{ name: label, hue: k === 'Income' ? 150 : HUES[KIND_ITEMS.findIndex(x => x[0] === k) % HUES.length], kind: k, photo: null }} size={42} radius={14} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{label}</span>
              <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{KIND_HINT[k]}</span>
            </span>
            <I.Chevron size={14} color="var(--color-neutral-600)" />
          </button>
        ))}
      </div>
    </SheetFrame> :
    <SheetFrame title={base ? `Edit ${KIND_LABEL[base.kind].toLowerCase()}` : NEW_TITLE[kind]} action={{ label: base ? 'Save' : 'Add', onClick: save, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {/* How it will look. */}
        <div className="glow" style={{ marginTop: 6, padding: 18, borderRadius: 26, ...lively(cardPay && card ? card.hue : hue), color: ink(cardPay && card ? card.hue : hue), display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* On the card's own colour the badge sits on a plain tile, or its letter would vanish into it. */}
            {(cardPay ? card?.photo : photo) ? <BillBadge b={cardPay && card ? { name: card.name, hue: card.hue, kind, photo: card.photo ?? null } : { name, hue, kind, photo }} size={48} radius={16} />
              : <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 16, flex: 'none', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 800 }}>{((cardPay ? card?.name : name.trim()) || tr(PLACEHOLDER[kind])).charAt(0).toUpperCase()}</span>}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cardPay ? (card ? `${card.name} payment` : 'Card payment') : name.trim() || PLACEHOLDER[kind]}</span>
              <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.8 }}>{when === 'every' || cardPay ? `Every ${ordinal(dueDay)}` : `${tr(whenNow)} · ${ordinal(dueDay)}`}</span>
            </div>
          </div>
          <span style={{ fontSize: `min(34px, calc((min(100vw, 480px) - 76px) / ${tr(bigText).length * 0.6}))`, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}>{bigText}</span>
          <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.85 }}>{howText}</span>
        </div>


        {cardPay ? <>
          <FieldLabel m="14px 4px 6px">Card to pay</FieldLabel>
          <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
            {cards.map(c => (
              <button key={c.id} onClick={() => { setToCard(c.id); if (!base) setDueDay(payDayOf(c) || dueDay); }} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${c.id === toCard ? ink(c.hue) : 'var(--surface)'}`, background: c.id === toCard ? tint(c.hue) : 'var(--surface)', cursor: 'pointer', textAlign: 'left', color: c.id === toCard ? ink(c.hue) : TEXT }}>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{c.name}</span>
                <span style={{ fontSize: 12, color: 'inherit', opacity: 0.75, whiteSpace: 'nowrap' }}>{cardDueLabel(d, c, todayISO()) ? `${fmt(c.bal)} owed · due ${cardDueLabel(d, c, todayISO())}` : `${fmt(c.bal)} owed`}</span>
              </button>
            ))}
            {cards.length === 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '6px 0' }}>Add a credit card first, in the Accounts tab.</span>}
          </div>
        </> : <>
          <FieldLabel m="14px 4px 6px">Name</FieldLabel>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input value={name} placeholder={PLACEHOLDER[kind]} onChange={e => setName(e.target.value)} aria-label="Name" style={{ ...textInput, flex: 1, minWidth: 0 }} />
            <button onClick={() => pickPhoto().then(p => p && setPhoto(p))} style={{ flex: 'none', height: 44, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-200)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
              <I.Image size={14} />{photo ? 'Change logo' : 'Add logo'}
            </button>
          </div>
          {photo && <button onClick={() => setPhoto(null)} style={{ alignSelf: 'flex-end', marginTop: 4, padding: '4px', border: 0, background: 'transparent', color: 'var(--color-accent-700)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Remove logo</button>}
        </>}

        <div style={group}>
          {base?.salary ? <span style={{ display: 'block', padding: '14px', fontSize: 13, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>The amount comes from your monthly income in Budget.</span>
            : !vary && row('amt', cardPay ? 'How much' : 'Amount', v > 0 || (cardPay && payMode === 'full') ? amtText : '—', amountBody)}
          {sep}
          {row('day', 'Day of the month', ordinal(dueDay), <>
            <div className="noscroll" ref={dayStrip} style={strip}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map(n => (
                <button key={n} data-on={n === dueDay || undefined} onClick={() => setDueDay(n)} aria-pressed={n === dueDay} style={{ flex: 'none', width: 42, height: 50, borderRadius: 14, border: 0, background: n === dueDay ? ink(hue) : 'var(--color-neutral-100)', color: n === dueDay ? 'var(--on-text)' : TEXT, fontSize: 16, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{n}</button>
              ))}
            </div>
            {dueDay > 28 && note('In shorter months it happens on the last day.')}
          </>)}
          {!cardPay && !base?.salary && <>
            {sep}
            {row('when', 'When it falls', tr(whenNow), <>
              <Segmented items={[['every', 'Every month'], ['some', 'Some months'], ['vary', 'Changes']]} value={when} onPick={setWhen} mt={0} />
              {when === 'some' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, marginTop: 10 }}>
                {monthNames().map((m, i) => { const on = months.includes(i + 1); return (
                  <button key={m} aria-pressed={on} onClick={() => setMonths(xs => (on ? xs.filter(x => x !== i + 1) : [...xs, i + 1]))} style={{ height: 40, borderRadius: 12, border: 0, background: on ? ink(hue) : 'var(--color-neutral-100)', color: on ? 'var(--on-text)' : TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{m.slice(0, 3)}</button>
                ); })}
              </div>}
              {when === 'vary' && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 10 }}>
                {monthNames().map((m, i) => (
                  <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-neutral-100)', borderRadius: 12, padding: '0 10px', height: 44 }}>
                    <span style={{ width: 30, fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{m.slice(0, 3)}</span>
                    <MoneyInput value={amts[i]} onChange={x => setAmts(a => a.map((y, j) => (j === i ? x : y)))} ariaLabel={m} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 15, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
                  </label>
                ))}
              </div>}
              {note(when === 'every' ? 'It happens every month on its day.' : when === 'some' ? 'Pick the months it falls in, like the predial in February or the SOAT in its month.' : 'Type what it costs each month. Leave a month empty if it doesn\'t happen that month.')}
            </>)}
          </>}
          {!notMineOn && <>
            {sep}
            {row('acct', income ? 'Goes into' : 'Paid from', acctName ?? '—', <div className="noscroll" style={strip}>
              {accounts.map(a => (
                <button key={a.id} onClick={() => setAcct(a.id)} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${a.id === acct ? ink(a.hue) : 'transparent'}`, background: a.id === acct ? tint(a.hue) : 'var(--color-neutral-100)', cursor: 'pointer', textAlign: 'left', color: a.id === acct ? ink(a.hue) : TEXT }}>
                  <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: 'inherit', opacity: 0.75, whiteSpace: 'nowrap' }}>{a.type === 'card' ? `${fmt((a.limit || 0) - a.bal)} available` : fmt(a.bal)}</span>
                </button>
              ))}
              {accounts.length === 0 && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', padding: '6px 0' }}>Add {income ? 'a bank or cash account' : 'an account'} first, in the Accounts tab.</span>}
            </div>)}
            {sep}
            {acctName && <div style={{ padding: '12px 14px' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>When the day comes</span>
              <Segmented<'ask' | 'auto' | 'tell'> mt={10} h={44} value={auto ? 'auto' : ask ? 'ask' : 'tell'} onPick={k => { setAuto(k === 'auto'); setAsk(k === 'ask'); }} items={[['ask', 'Ask me'], ['auto', 'Automatic'], ['tell', 'Remind me']]} />
              {note(auto ? (cardPay ? `${payMode === 'full' ? 'Minimum payment' : fmt(v)} from ${acctName} to ${card?.name || 'the card'} on the ${ordinal(dueDay)}` : `${income ? '+' : '−'}${usd ? fmtUsd(v) + ' in pesos' : fmt(v)} ${income ? 'into' : 'from'} ${acctName} on the ${ordinal(dueDay)}`)
                : ask ? (income ? 'Asks if it arrived, and again every day until you say yes.' : 'Asks if you paid it, and again every day until you say yes.') : "Just remind me, I'll tick it off myself")}
            </div>}
          </>}
        </div>

        {lumpyNow && <div style={group}>
          {toggleLine('Save for this', saveFor ? `Sets aside ${fmt(perMonth)} every month in a goal, so the months it falls in are already covered.` : 'Turn on to set aside a little every month instead of paying it all at once.', saveFor, setSaveFor)}
        </div>}

        {!income && !cardPay && <div style={group}>
          {toggleLine('Not paid by me', others ? 'Someone else pays it. It stays on your list and you still get reminders, but no money is taken and it isn’t counted in your totals.' : 'Turn on for things you use but someone else pays, like a shared family plan.', others, setOthers)}
        </div>}

        <div style={group}>
          {!income && !cardPay && !notMineOn && <>
            {row('pocket', 'Pocket', d.pockets.find(p => p.id === pocket)?.name ?? 'No pocket', <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[{ id: '', name: 'No pocket' }, ...d.pockets].map(p => (
                  <button key={p.id} onClick={() => setPocket(p.id)} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, ...chip(p.id === pocket), fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: 'inset 0 0 0 1px var(--color-neutral-200)' }}>{p.name}</button>
                ))}
              </div>
              {note(pocket ? "It will count toward this pocket's weekly budget." : "It won't take money from your weekly pockets.")}
            </>)}
            {sep}
            {row('cat', 'Category', cat || '—', <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {d.cats.map(k => (
                <button key={k.name} onClick={() => setCat(k.name)} style={{ height: 34, padding: '0 13px', borderRadius: 999, border: 0, ...chip(k.name === cat), fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: 'inset 0 0 0 1px var(--color-neutral-200)' }}>{k.name}</button>
              ))}
            </div>)}
            {sep}
          </>}
          {row('notif', 'Notifications', notifText, <>
            {notifRow('The day before', income ? 'A reminder that it arrives tomorrow' : 'A reminder that it\'s due tomorrow', before, setBefore, DEFAULT_BEFORE)}
            <div style={{ height: 1, background: 'var(--color-neutral-200)' }} />
            {notifRow('On the day', income ? 'When it arrives' : auto && !notMineOn ? 'When it\'s charged' : 'When it\'s due', onDay, setOnDay, DEFAULT_DAY)}
            {note('Lock-screen notifications (turn them on in Settings). They arrive within a few minutes of the time you pick.')}
          </>)}
        </div>

        {base && <GhostDanger onClick={remove}>{confirmDel ? 'Tap again to delete' : `Delete ${KIND_LABEL[base.kind].toLowerCase()}`}</GhostDanger>}
        {base && <span style={{ margin: '4px 4px 0', fontSize: 12, color: 'var(--color-neutral-600)', textAlign: 'center' }}>{describeDay(base)}. Past transactions stay in your history.</span>}
      </div>
    </SheetFrame>
  );
}

/* ---------------- Notifications ---------------- */
export const NOTIF_TONE: Record<NotifKind, { bg: string; fg: string }> = {
  bill: { bg: 'var(--color-accent-100)', fg: 'var(--color-accent-700)' },
  income: { bg: 'oklch(0.95 0.045 155)', fg: 'oklch(0.42 0.09 155)' },
  budget: { bg: 'oklch(0.96 0.055 92)', fg: 'oklch(0.46 0.09 75)' },
  card: { bg: 'oklch(0.94 0.04 250)', fg: 'oklch(0.42 0.1 250)' },
  backup: { bg: 'var(--color-neutral-200)', fg: 'var(--color-neutral-800)' },
  trip: { bg: 'oklch(0.94 0.045 300)', fg: 'oklch(0.42 0.11 300)' },
  dm: { bg: 'oklch(0.94 0.04 240)', fg: 'oklch(0.42 0.11 240)' },
  reminder: { bg: 'oklch(0.95 0.05 60)', fg: 'oklch(0.45 0.1 55)' },
  applepay: { bg: 'var(--color-neutral-200)', fg: 'var(--color-neutral-800)' },
  applecard: { bg: 'oklch(0.94 0.04 250)', fg: 'oklch(0.42 0.1 250)' }
};
export const NotifIcon = ({ kind, size = 18 }: { kind: NotifKind; size?: number }) =>
  kind === 'reminder' ? <I.Bell size={size} /> : kind === 'income' ? <I.Plus size={size} /> : kind === 'budget' ? <I.Alert size={size} /> : kind === 'card' || kind === 'applepay' || kind === 'applecard' ? <I.Card size={size} /> : kind === 'backup' ? <I.Download size={size} /> : kind === 'dm' ? <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg> : kind === 'trip' ? <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><circle cx="17" cy="9" r="2.6" /><path d="M16.5 14.6c2.6.2 4.5 1.9 5 4.9" /></svg> : <I.Calendar size={size} />;

/** One tap: opens the share sheet with the backup file, then clears the reminder. */
export function BackupNowButton({ id }: { id: string }) {
  return (
    <button onClick={async e => {
      e.stopPropagation();
      const r = await makeBackup();
      if (r === 'cancelled') return;
      setData(x => ({ notifications: x.notifications.map(n => (n.id === id ? { ...n, dismissed: true, bannered: true } : n)) }));
      flash(r === 'shared' ? 'Backup saved' : 'Backup downloaded to Files');
    }} style={{ alignSelf: 'flex-start', marginTop: 8, height: 34, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
      <I.Download size={14} />Back up now
    </button>
  );
}

export function NotificationsSheet() {
  const { data: d } = useApp();
  const today = todayISO();
  const list = liveNotifs(d);
  useEffect(() => {
    if (d.notifications.some(n => !n.read)) setData(x => ({ notifications: x.notifications.map(n => ({ ...n, read: true, bannered: true })) }));
  }, [d.notifications]);
  const dismiss = (id: string) => setData(x => ({ notifications: x.notifications.map(n => (n.id === id ? { ...n, dismissed: true } : n)) }));
  return (
    <SheetFrame title="Notifications">
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 320 }}>
        {list.length > 0 && (
          <button onClick={() => setData(x => ({ notifications: x.notifications.map(n => ({ ...n, dismissed: true })) }))} className="hit" style={{ alignSelf: 'flex-end', margin: '0 4px 8px', padding: '6px 0', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Dismiss all</button>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map(n => (
            <div key={n.id} onClick={n.kind === 'reminder' ? () => { dismiss(n.id); openSheet({ name: 'add' }); } : n.card ? () => openSheet({ name: 'cardLink', card: n.card! }) : n.bill ? () => openSheet({ name: 'billAsk', id: n.bill! }) : n.txn ? () => { dismiss(n.id); openSheet({ name: 'txn', kind: 'expense', id: n.txn!, back: { name: 'notifications' } }); } : n.link ? () => { dismiss(n.id); openTripLink(n.link!); } : undefined} style={{ background: 'var(--surface)', borderRadius: 24, padding: '12px 10px 12px 14px', display: 'flex', alignItems: 'flex-start', gap: 12, cursor: n.link ? 'pointer' : 'default' }}>
              <div style={{ width: 38, height: 38, borderRadius: 999, background: NOTIF_TONE[n.kind].bg, color: NOTIF_TONE[n.kind].fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><NotifIcon kind={n.kind} /></div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{n.title}</span>
                <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', lineHeight: 1.35 }}>{n.body}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)', marginTop: 2 }}>{relDay(n.date, today)}{n.link ? ' · Tap to see it' : ''}</span>
                {n.kind === 'backup' && <BackupNowButton id={n.id} />}
              </div>
              <button onClick={e => { e.stopPropagation(); dismiss(n.id); }} aria-label="Dismiss" className="hit" style={{ width: 30, height: 30, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.X size={14} /></button>
            </div>
          ))}
          {list.length === 0 && (
            <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
              <div style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-500)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I.Bell size={20} /></div>
              <span style={{ fontSize: 15, fontWeight: 700 }}>You're all caught up</span>
              <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Bills due tomorrow, money that arrives or leaves automatically, budget warnings and news from your shared trips show up here.</span>
            </div>
          )}
        </div>
      </div>
    </SheetFrame>
  );
}

/* ---------------- "Did you pay it?": a scheduled item that asks on its day ---------------- */
export function BillAskSheet({ id, month }: { id: string; month?: string }) {
  const { data: d } = useApp();
  const close = closeSheet;
  const b = d.bills.find(x => x.id === id);
  const today = todayISO(), yesterday = addDays(today, -1);
  // The time it's asking about: the oldest one with no answer; otherwise this month's, or last month's if this month's day hasn't come yet.
  const m0 = today.slice(0, 7), [m] = useState(() => month ?? pendingAsks(d).find(p => p.b.id === id)?.m ?? (b && dueDate(b, m0) > today && !(b.start && dueDate(b, prevMonthKey(m0)) < b.start) ? prevMonthKey(m0) : m0));
  const due = b ? dueDate(b, m) : today, late = due < today;
  // Written down on its own day, or today when it really came later ("Not yet"); you can change it.
  const [day, setDay] = useState(() => (b && late ? askDay({ b, m, due }) : today));
  const [first] = useState(() => (b ? String(roundAmt(localAmount(d, b, day, m)?.amt ?? approxLocal(d, b, m))) : ''));
  const [amt, setAmt] = useState(first);
  if (!b) return <SheetFrame title="Scheduled"><span style={{ fontSize: 14, color: 'var(--color-neutral-700)' }}>This item was deleted.</span></SheetFrame>;
  const income = isIncome(b), acctName = d.accounts.find(a => a.id === b.acct)?.name ?? 'your account';
  const done = b.paidMonths.includes(m), no = !month && saidNo(b, m);
  const answer = (yes: boolean) => { if (yes) sayYes(id, m, day, amt === first ? undefined : num(amt)); else sayNotYet(id); close(); };
  return (
    <SheetFrame title={askTitle(b, d)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {done || no ? <span style={{ fontSize: 15, lineHeight: 1.4 }}>{no ? 'You said not this month, so there is nothing to answer.' : income ? 'Already marked as received this month.' : 'Already marked as paid this month.'}</span> : <>
          <span style={{ fontSize: 14, color: 'var(--color-neutral-700)', margin: '0 4px' }}>{`${shortDue(b, m)} · ${income ? `Goes into ${acctName}` : `Comes out of ${acctName}`}`}</span>
          <div style={{ background: 'var(--surface)', borderRadius: 22, padding: '14px 18px' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{income ? 'Amount received' : 'Amount paid'}</span>
            <MoneyInput value={amt} onChange={setAmt} ariaLabel={income ? 'Amount received' : 'Amount paid'} style={{ fontSize: 34, fontWeight: 800, width: '100%', border: 0, background: 'transparent', color: TEXT, padding: 0 }} />
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Different this month? Change it here. Next month goes back to the usual amount.</span>
          </div>
          {late && <Segmented<string> mt={0} h={44} value={day} onPick={setDay} items={[[due, shortDate(due)], ...(due < yesterday ? [[yesterday, 'Yesterday'] as [string, string]] : []), [today, 'Today']]} />}
          <PrimaryBtn onClick={() => answer(true)} disabled={!(num(amt) > 0)} haptic>{income ? 'Yes, it arrived' : 'Yes, I paid it'}</PrimaryBtn>
          <button onClick={() => answer(false)} style={{ height: 50, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Not yet</button>
          <button onClick={() => sayNotThisMonth(id, m)} style={{ height: 44, border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Not this month</button>
        </>}
      </div>
    </SheetFrame>
  );
}
