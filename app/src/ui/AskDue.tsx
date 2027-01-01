import { closeSheet, flash, getData, openSheet, setData, useApp } from '../lib/store';
import { fmt } from '../lib/derive';
import { daysBetween, shortDate, todayISO } from '../lib/dates';
import { applyOccurrence, askDay, askNow, askTitle, askTomorrow, billAmount, isAsk, isCardPay, isIncome, localAmount, skipMonth, undoOccurrence, type PendingAsk } from '../lib/schedule';
import { offerGoal } from '../lib/goals';
import { BillBadge } from './bits';
import { haptic } from './haptic';

const answered = (id: string) => ({ notifications: getData().notifications.map(n => (n.bill === id ? { ...n, read: true, dismissed: true } : n)) });

/** Yes: it's written down on `date` and the account moves. `amt` only when it was different this time. */
export function sayYes(id: string, m: string, date: string, amt?: number) {
  const x = getData(), b = x.bills.find(y => y.id === id);
  if (!b || b.paidMonths.includes(m)) return;
  const p = applyOccurrence(x, b, m, date, amt), came = isIncome(b) ? p.incomes?.[0] : undefined;
  setData({ ...p, ...(came ? offerGoal({ ...x, ...p }, came.id) : {}), ...answered(id) });
  const moved = came?.amt ?? (p.payments?.find(t => t.ruleId === id && t.ruleMonth === m) ?? p.expenses?.find(t => t.ruleId === id && t.ruleMonth === m))?.amt;
  const acct = x.accounts.find(a => a.id === b.acct)?.name;
  const undo = () => setData(y => { const now = y.bills.find(z => z.id === id); return now?.paidMonths.includes(m) ? undoOccurrence(y, now, m) : {}; });
  flash(!isAsk(b, x) || !moved || !acct ? `${b.name} marked as paid` : came ? `${fmt(moved)} added to ${acct}` : `${b.name} paid · −${fmt(moved)} from ${acct}`, undo);
}
export function sayNotYet(id: string) {
  setData(x => ({ ...askTomorrow(x, id), ...answered(id) }));
  flash("Okay, I'll ask again tomorrow");
}
export function sayNotThisMonth(id: string, m: string) {
  setData(x => ({ ...skipMonth(x, id, m), ...answered(id) }));
  flash("Okay, it doesn't count this month");
  closeSheet();
}

/** Home's question for what already had its day: "Did Salary arrive?" with Yes and Not yet. Three at most; the rest follow. */
export function AskDue() {
  const { data: d } = useApp();
  const today = todayISO(), list = askNow(d, today).slice(0, 3);
  if (!list.length) return null;
  const late = (due: string) => { const n = daysBetween(due, today); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : shortDate(due); };
  // A card's amount moves with what it owes, and a dollar one may still wait for its rate: those are checked first.
  const yes = (p: PendingAsk) => { haptic(); if (isCardPay(p.b) || !localAmount(d, p.b, askDay(p, today), p.m)) openSheet({ name: 'billAsk', id: p.b.id, month: p.m }); else sayYes(p.b.id, p.m, askDay(p, today)); };
  return (
    <section className="ask-due" aria-label="Waiting for your answer">
      {list.map(p => (
        <div key={p.b.id + p.m} className="ask-row">
          <button className="what" onClick={() => openSheet({ name: 'billAsk', id: p.b.id, month: p.m })}>
            <BillBadge b={p.b} />
            <span><b>{askTitle(p.b, d)}</b><small>{`${billAmount(p.b, p.m)} · ${late(p.due)}`}</small></span>
          </button>
          <div className="say">
            <button className="yes" onClick={() => yes(p)}>{isIncome(p.b) ? 'Yes, it arrived' : 'Yes, I paid it'}</button>
            <button className="no" onClick={() => { haptic(); sayNotYet(p.b.id); }}>Not yet</button>
          </div>
        </div>
      ))}
    </section>
  );
}
