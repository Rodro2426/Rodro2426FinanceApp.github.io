import { refillGoal, takeFromGoal } from './boxes';
import { getLang } from './i18n';
import { ringingToday } from './customReminders';
// Scheduled income, bills and subscriptions, plus the notifications they produce.
// `runSchedule` is idempotent: it can run any number of times a day and only
// applies or notifies what hasn't been handled yet.
import type { Account, Bill, Data, Expense, FxOrig, Income, Notif, NotifKind } from './types';
import { ctxOf, fmt, liveStats, roundAmt, uid } from './derive';
import { freeMode } from './free';
import { addDays, daysInMonth, monthKey, monthName, prevMonthKey, shortDate, todayISO } from './dates';
import { fmtUsd, isUsd, latestRate, trmFor, usesTrm } from './trm';
import { cardCycle } from './cards';
import { reopenLost } from './debts';
import { salaryShare } from './salary';
import { getData } from './store';

/**
 * Local amount for one occurrence. Dollar items use the TRM of `date`; if that
 * lookup failed, the newest known rate. Returns null while the TRM is still loading.
 */
/**
 * Whether the monthly backup reminder may ring on `day`: it's on, there's something to back up, and someone who never
 * backed up has used Pockets for a week first (on day one it only nagged a person who had just finished the setup).
 */
export function backupDue(d: Data, day: string): boolean {
  if (d.settings.backupReminder === false || !(d.expenses.length || d.accounts.length)) return false;
  if (d.settings.lastBackup) return true;
  const first = d.expenses.reduce((m, e) => (e.date < m ? e.date : m), '9999');
  return first !== '9999' && addDays(first, 7) <= day;
}

/** `m`: the month it belongs to, when it's paid in another one. */
export function localAmount(d: Data, b: Bill, date: string, m = monthKey(date)): { amt: number; orig?: FxOrig } | null {
  if (isCardPay(b)) return { amt: roundAmt(cardPayAmount(d, b, date)) };
  if (b.salary) return { amt: salaryShare(d, b, m) };
  const own = amtOf(b, m);
  if (!isUsd(b)) return { amt: own };
  if (!usesTrm()) { const rate = latestRate(d); return { amt: roundAmt(own * rate), orig: { amt: own, cur: 'USD', rate, official: false } }; }
  const trm = trmFor(d, date);
  if (!trm && !d.fx?.tried[date]) return null;
  const rate = trm ?? latestRate(d);
  return { amt: roundAmt(own * rate), orig: { amt: own, cur: 'USD', rate, official: !!trm } };
}
/** Text for a bill's amount: "$44.900" or "US$20,00". */
export const billAmount = (b: Bill, month = todayISO().slice(0, 7)) => (isCardPay(b) && b.payMode !== 'fixed' ? 'Minimum payment' : b.salary ? fmt(salaryShare(getData(), b, month)) : isUsd(b) ? fmtUsd(amtOf(b, month)) : fmt(amtOf(b, month)));
/** Approximate local value for totals and previews. */
export const approxLocal = (d: Data, b: Bill, m = todayISO().slice(0, 7)) => (isCardPay(b) ? cardPayAmount(d, b) : b.salary ? salaryShare(d, b, m) : isUsd(b) ? amtOf(b, m) * latestRate(d) : amtOf(b, m));

const pad = (n: number) => String(n).padStart(2, '0');
/** Month number 1–12 of "YYYY-MM". */
const monthNo = (m: string) => Number(m.slice(5, 7));
/** The item doesn't happen in month `m`: it only falls in some months, or its amount that month is 0. */
export const offIn = (b: Bill, m: string) => (!!b.months?.length && !b.months.includes(monthNo(m))) || (!!b.amts && !(b.amts[monthNo(m) - 1] > 0));
/** One that asks and was answered "Not this month" for `m`: it isn't owed or expected. (An automatic one undone is also in skipMonths, but still owed.) */
export const saidNo = (b: Bill, m: string) => !b.auto && !!b.ask && !!b.skipMonths?.includes(m) && !b.paidMonths.includes(m);
/** Paid, undone or not happening in month `m`: nothing to run, remind or count. */
export const handledIn = (b: Bill, m: string) => b.paidMonths.includes(m) || (b.skipMonths || []).includes(m) || offIn(b, m);
/** The amount in month `m` (in the item's own currency): the month's own amount when it changes every month. */
export const amtOf = (b: Bill, m: string) => (b.amts ? b.amts[monthNo(m) - 1] ?? 0 : b.amt);
/** What the item costs in a whole year, and per month on average (12 months for one that falls every month). */
export const yearAmt = (b: Bill) => (b.amts ? b.amts.reduce((a, x) => a + (x > 0 ? x : 0), 0) : b.amt * (b.months?.length || 12));
/** "Every month", "Only in February", "June and December", "Changes every month". */
export function whenText(b: Bill): string {
  if (b.amts) return 'Changes every month';
  if (!b.months?.length || b.months.length === 12) return 'Every month';
  const all = monthNames(), names = [...b.months].sort((x, y) => x - y).map(n => all[n - 1]);
  return names.length === 1 ? `Only in ${names[0]}` : names.length === 2 ? `${names[0]} and ${names[1]}` : names.join(', ');
}
/** The 12 month names in the app's language (January … December). */
export const monthNames = () => Array.from({ length: 12 }, (_, i) => monthName(`2026-${pad(i + 1)}`));
/** Date of the item in month `m`; days past the month's end fall on its last day. */
export const dueDate = (b: Bill, m: string) => `${m}-${pad(Math.min(b.dueDay, daysInMonth(m)))}`;
export const isIncome = (b: Bill) => b.kind === 'Income';
export const isCardPay = (b: Bill) => b.kind === 'CardPayment';
export const KIND_LABEL: Record<Bill['kind'], string> = { Income: 'Income', Bill: 'Bill', Subscription: 'Subscription', CardPayment: 'Card payment' };
/** Bills or subscriptions someone else pays. */
export const notMine = (b: Bill) => !!b.notMine && b.kind !== 'Income' && b.kind !== 'CardPayment';
/** Asks on its day ("Did you pay it?"); a yes moves the money like an automatic one. */
export const isAsk = (b: Bill, d: Data) => !b.auto && !!b.ask && isAuto({ ...b, auto: true }, d);
/** Repeats in simple mode with no account behind it: it writes the expense down and moves no money. */
export const loose = (b: Bill) => !!b.simple && !b.acct && !isIncome(b) && !isCardPay(b);
export const isAuto = (b: Bill, d: Data) => !notMine(b) && !!(b.auto && (loose(b) || b.acct && d.accounts.some(a => a.id === b.acct) && (!isCardPay(b) || d.accounts.some(a => a.id === b.toCard && a.type === 'card'))));
/** How much a card payment would pay on `date`: the minimum payment (what was bought up to the cutoff and isn't paid yet), or the fixed amount. Never more than owed or than the account has. */
export function cardPayAmount(d: Data, b: Bill, date = todayISO()) {
  const card = d.accounts.find(a => a.id === b.toCard), from = d.accounts.find(a => a.id === b.acct);
  if (!card) return 0;
  // Pays the minimum payment: what was bought up to the last cutoff and isn't paid yet. Later purchases wait for the next cycle.
  const cy = cardCycle(d, card, date);
  const want = b.payMode === 'fixed' ? Math.min(b.amt, Math.max(0, card.bal)) : cy.statement;
  return Math.max(0, Math.min(want, from ? Math.max(0, from.bal) : want));
}
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${pad(mo + 1)}`; };

/** Balance change for money in (+) or out (−) of an account; cards owe less when money comes in. */
function move(accts: Account[], id: string, amt: number, incoming: boolean) {
  return accts.map(a => (a.id !== id ? a : { ...a, bal: a.type === 'card' ? a.bal + (incoming ? -amt : amt) : a.bal + (incoming ? amt : -amt) }));
}

export interface PendingAsk { b: Bill; m: string; due: string }
/** What already had its day and still has no answer, oldest first. It stays here, month after month, until the person says
 *  it arrived (or was paid), or that it won't happen that month. A card's payment covers all it owes, so only its latest counts. */
export function pendingAsks(d: Data, today = todayISO()): PendingAsk[] {
  const out: PendingAsk[] = [];
  for (const b of d.bills) {
    if (!isAsk(b, d)) continue;
    const start = b.start || `${monthKey(today)}-01`, mine: PendingAsk[] = [];
    for (let m = monthKey(start); m <= monthKey(today); m = nextMonth(m)) {
      const due = dueDate(b, m);
      if (due >= start && due <= today && !offIn(b, m)) mine.push({ b, m, due });
    }
    out.push(...(isCardPay(b) ? mine.slice(-1) : mine).filter(p => !handledIn(b, p.m)));
  }
  return out.sort((x, y) => x.due.localeCompare(y.due));
}
/** The ones to ask about today: not the ones answered "Not yet" today. */
export const askNow = (d: Data, today = todayISO()) => pendingAsks(d, today).filter(p => !(p.b.askLater && p.b.askLater > today));
/** "Not yet": it stays pending and asks again tomorrow. */
export const askTomorrow = (d: Data, id: string, today = todayISO()): Partial<Data> => ({ bills: d.bills.map(b => (b.id === id ? { ...b, askLater: addDays(today, 1) } : b)) });
/** It won't happen this month: nothing moves and it stops asking about it. */
export const skipMonth = (d: Data, id: string, m: string): Partial<Data> => ({ bills: d.bills.map(b => (b.id === id ? { ...b, skipMonths: [...(b.skipMonths || []).filter(x => x !== m), m] } : b)) });
/** The day to write it down on: its own day, or today when you had said "Not yet" (it really came later). */
export const askDay = (p: PendingAsk, today = todayISO()) => (p.b.askLater && p.b.askLater > p.due ? today : p.due);

/** Applies one occurrence of `b` for month `m`, dated `date`. Returns the data patch. */
/** `amt`: what was actually paid this time, when it was different (an item that asks lets you change it). */
export function applyOccurrence(d: Data, b: Bill, m: string, date: string, amtNow?: number): Partial<Data> {
  const p = occur(d, b, m, date, amtNow);
  if (!p.bills) return p;
  const exp = p.expenses?.find(e => e.ruleId === b.id && e.ruleMonth === m);
  return goalPays(d, b, m, p, exp ? exp.amt : amtNow ?? approxLocal(d, b, m));
}

/** A goal saving for this item ("Save for this") pays what it has of the payment; undoing the payment gives it back. */
function goalPays(d: Data, b: Bill, m: string, patch: Partial<Data>, paid: number): Partial<Data> {
  const g = d.goals.find(x => x.bill === b.id);
  if (!g || isIncome(b) || isCardPay(b)) return patch;
  const take = roundAmt(Math.min(Math.max(0, g.saved), Math.max(0, paid)));
  if (!(take > 0)) return patch;
  // What it has in boxes goes back to its account, where the payment comes out.
  // `used` is what really left the goal: taking all of it includes the fractions its interest left.
  const out = takeFromGoal({ ...d, ...patch }, g.id, take, undefined, { id: b.id, month: m });
  return { ...patch, ...out, goals: out.goals!.map(x => (x.id !== g.id ? x : { ...x, used: { ...(x.used ?? {}), [m]: g.saved - x.saved } })) };
}

function occur(d: Data, b: Bill, m: string, date: string, amtNow?: number): Partial<Data> {
  const markPaid = (x: Bill) => (x.id !== b.id ? x : { ...x, paidMonths: [...x.paidMonths.filter(y => y !== m), m], skipMonths: (x.skipMonths || []).filter(y => y !== m) });
  if (notMine(b)) return {};
  if (!isAuto(b, d) && !isAsk(b, d)) return { bills: d.bills.map(markPaid) };
  const ts = Date.now();
  const local = localAmount(d, b, date, m) ?? { amt: isUsd(b) ? roundAmt(b.amt * latestRate(d)) : b.amt };
  // A typed card payment never pays more than the card owes (the automatic one is capped the same way).
  const owed = isCardPay(b) ? Math.max(0, d.accounts.find(a => a.id === b.toCard)?.bal ?? 0) : Infinity;
  const { amt, orig } = amtNow !== undefined && Math.abs(amtNow - local.amt) > 0.004 ? { amt: Math.min(owed, roundAmt(Math.max(0, amtNow))), orig: undefined } : local;
  if (isCardPay(b)) {
    if (!(amt > 0)) return { bills: d.bills.map(markPaid) };
    const pay = { id: uid('pay'), ts, from: b.acct!, to: b.toCard!, amt, date, ruleId: b.id, ruleMonth: m };
    return { payments: [...d.payments, pay], accounts: d.accounts.map(a => (a.id === b.acct || a.id === b.toCard ? { ...a, bal: a.bal - amt } : a)), bills: d.bills.map(markPaid) };
  }
  if (isIncome(b)) {
    const inc: Income = { id: uid('in'), ts, a: b.acct!, amt, note: b.name, date, ruleId: b.id, ruleMonth: m, orig };
    return { incomes: [inc, ...d.incomes], accounts: move(d.accounts, b.acct!, amt, true), bills: d.bills.map(markPaid) };
  }
  const exp: Expense = { id: uid('e'), ts, p: b.pocket && d.pockets.some(p => p.id === b.pocket) ? b.pocket : '', a: b.acct ?? '', amt, note: b.name, date, tags: [], cat: b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment'), sub: b.sub || '', ruleId: b.id, ruleMonth: m, orig };
  return { expenses: [exp, ...d.expenses], accounts: move(d.accounts, b.acct ?? '', amt, false), bills: d.bills.map(markPaid) };
}

/** Reverses a handled month: removes the money it moved and stops it from running again. */
export function undoOccurrence(d: Data, b: Bill, m: string): Partial<Data> {
  const p = unoccur(d, b, m), g = d.goals.find(x => x.bill === b.id && x.used?.[m]);
  if (!g) return p;
  const { [m]: back, ...used } = g.used!;
  const r = refillGoal({ ...d, ...p }, b.id, m);
  return { ...p, ...r.patch, goals: r.patch.goals!.map(x => (x.id !== g.id ? x : { ...x, saved: x.saved + back - r.amt, used })) };
}
function unoccur(d: Data, b: Bill, m: string): Partial<Data> {
  const bills = d.bills.map(x => (x.id !== b.id ? x : { ...x, paidMonths: x.paidMonths.filter(y => y !== m), skipMonths: [...(x.skipMonths || []).filter(y => y !== m), ...(isAsk(x, d) ? [] : [m])], ...(x.goalPaid ? { goalPaid: Object.fromEntries(Object.entries(x.goalPaid).filter(([y]) => y !== m)) } : {}) }));
  const pay = d.payments.find(t => t.ruleId === b.id && t.ruleMonth === m);
  if (pay) return { bills, payments: d.payments.filter(t => t !== pay), accounts: d.accounts.map(a => (a.id === pay.from || a.id === pay.to ? { ...a, bal: a.bal + pay.amt } : a)) };
  const inc = d.incomes.find(t => t.ruleId === b.id && t.ruleMonth === m);
  if (inc) return { bills, incomes: d.incomes.filter(t => t !== inc), accounts: move(d.accounts, inc.a, inc.amt, false) };
  const exp = d.expenses.find(t => t.ruleId === b.id && t.ruleMonth === m);
  if (exp) {
    const p = { expenses: d.expenses.filter(t => t !== exp), accounts: move(d.accounts, exp.a, exp.amt, true) };
    return { bills, ...p, ...reopenLost({ ...d, ...p }, exp.id) };
  }
  return { bills };
}

/** "Nov 15" → ISO date in the current or next year (whichever is not in the past). */
export function parseShortDate(s: string | undefined, today: string): string | null {
  const m = /^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\s*$/.exec(s || '');
  if (!m) return null;
  const mi = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase());
  if (mi < 0) return null;
  let y = Number(today.slice(0, 4));
  let iso = `${y}-${pad(mi + 1)}-${pad(Math.min(Number(m[2]), 31))}`;
  if (iso < addDays(today, -1)) { y++; iso = `${y}-${pad(mi + 1)}-${pad(Math.min(Number(m[2]), 31))}`; }
  return iso;
}

/** The notifications to show: not dismissed, and not a "due tomorrow" or "due today" for something already paid. Undoing the payment brings it back. */
export const liveNotifs = (d: Data) => d.notifications.filter(n => !n.dismissed && !alreadyPaid(d, n.id));
function alreadyPaid(d: Data, notif: string): boolean {
  const [, kind, id, due] = /^(soon|today|ask|card0?):(.+?):(\d{4}-\d\d-\d\d)(?::\d{4}-\d\d-\d\d)?$/.exec(notif) ?? [];
  if (!kind) return false;
  if (kind === 'ask') { const b = d.bills.find(x => x.id === id); return !!b && handledIn(b, monthKey(due)); }
  if (!kind.startsWith('card')) return !!d.bills.find(b => b.id === id)?.paidMonths.includes(monthKey(due));
  const a = d.accounts.find(x => x.id === id);
  return !!a && cardCycle(d, a, due).statement <= 0.004;
}

export function runSchedule(d0: Data, today = todayISO()): Partial<Data> | null {
  let d = d0;
  let changed = false;
  const apply = (patch: Partial<Data>) => { d = { ...d, ...patch }; changed = true; };
  const fresh: Notif[] = [];
  const known = new Set(d.notifications.map(n => n.id));
  const notify = (id: string, date: string, kind: NotifKind, title: string, body: string) => {
    if (known.has(id)) return;
    known.add(id);
    fresh.push({ id, date, ts: Date.now() + fresh.length, kind, title, body, read: false, dismissed: false, bannered: false, ...(id.startsWith('ask:') ? { bill: id.split(':')[1] } : {}) });
  };
  const acctName = (id?: string) => d.accounts.find(a => a.id === id)?.name || 'your account';

  // 1. Run automatic items whose day has come (catching up on missed months).
  for (const b0 of d0.bills) {
    if (!isAuto(b0, d)) continue;
    const start = b0.start || today;
    for (let m = monthKey(start); m <= monthKey(today); m = nextMonth(m)) {
      const b = d.bills.find(x => x.id === b0.id)!;
      const due = dueDate(b, m);
      if (due < start || due > today || handledIn(b, m)) continue;
      const local = localAmount(d, b, due);
      if (!local) continue; // waiting for that day's TRM; runs again once it arrives
      apply(applyOccurrence(d, b, m, due));
      const how = local.orig ? ` (${fmtUsd(b.amt)} at ${local.orig.official ? 'TRM' : 'about'} ${fmt(local.orig.rate)})` : '';
      if (isCardPay(b)) {
        const card = acctName(b.toCard);
        if (local.amt > 0) notify(`ran:${b.id}:${m}`, due, 'card', `${card} paid`, `−${fmt(local.amt)} from ${acctName(b.acct)} to your card.`);
        else notify(`ran:${b.id}:${m}`, due, 'card', `${card} payment skipped`, d.accounts.find(a => a.id === b.toCard)?.bal ? `${acctName(b.acct)} didn't have enough money.` : 'Nothing was owed on the card.');
      } else if (isIncome(b)) notify(`ran:${b.id}:${m}`, due, 'income', `${b.name} received`, `+${fmt(local.amt)}${how} added to ${acctName(b.acct)}.`);
      else notify(`ran:${b.id}:${m}`, due, 'bill', `${b.name} paid`, loose(b) ? `${fmt(local.amt)}, like every month.` : `−${fmt(local.amt)}${how} from ${acctName(b.acct)}.`);
    }
  }

  // Items that ask: one with no start date begins this month (so it isn't forgotten when the month ends), and a card
  // that owes nothing has nothing to ask about.
  for (const b of d.bills) if (isAsk(b, d) && !b.start) apply({ bills: d.bills.map(x => (x.id === b.id ? { ...x, start: `${monthKey(today)}-01` } : x)) });
  for (const p of pendingAsks(d, today)) {
    if (isCardPay(p.b) && !(cardPayAmount({ ...d, accounts: d.accounts.map(a => (a.id === p.b.acct ? { ...a, bal: Infinity } : a)) }, p.b, today) > 0.004)) apply({ bills: d.bills.map(x => (x.id === p.b.id ? { ...x, paidMonths: [...x.paidMonths, p.m] } : x)) });
  }
  // It asks on its day and again every day until there's an answer; yesterday's question makes room for today's.
  const old = new Set<string>();
  for (const { b, m, due } of askNow(d, today)) {
    const id = `ask:${b.id}:${due}${due === today ? '' : `:${today}`}`;
    for (const n of d.notifications) if (n.id !== id && n.id.startsWith(`ask:${b.id}:${due}`)) old.add(n.id);
    notify(id, today, isIncome(b) ? 'income' : isCardPay(b) ? 'card' : 'bill', askTitle(b, d), `${billAmount(b, m)}. Tap to answer. You can change the amount.`);
  }

  // 2. Reminders for tomorrow and for manual bills due today.
  const tomorrow = addDays(today, 1);
  for (const b of d.bills) {
    const handled = (m: string) => handledIn(b, m);
    const tm = monthKey(tomorrow);
    if (!loose(b) && dueDate(b, tm) === tomorrow && !handled(tm) && (!b.start || tomorrow >= b.start)) {
      const auto = isAuto(b, d);
      if (isCardPay(b)) notify(`soon:${b.id}:${tomorrow}`, today, 'card', `${acctName(b.toCard)} payment tomorrow`, `${b.payMode === 'fixed' ? fmt(b.amt) : `The minimum payment (now ${fmt(cardPayAmount({ ...d, accounts: d.accounts.map(x => (x.id === b.acct ? { ...x, bal: Infinity } : x)) }, b, tomorrow))})`}${auto ? ` will be paid from ${acctName(b.acct)}` : ''}.`);
      else if (isIncome(b)) notify(`soon:${b.id}:${tomorrow}`, today, 'income', `${b.name} arrives tomorrow`, `+${billAmount(b, tm)}${auto ? ` will be added to ${acctName(b.acct)}` : ''}.`);
      else if (notMine(b)) notify(`soon:${b.id}:${tomorrow}`, today, 'bill', `${b.name} is due tomorrow`, `${billAmount(b, tm)}, paid by someone else. Nothing is taken from your accounts.`);
      else notify(`soon:${b.id}:${tomorrow}`, today, 'bill', `${b.name} is due tomorrow`, `${billAmount(b, tm)}${isUsd(b) ? (usesTrm() ? ' (converted with that day\'s TRM)' : ' (converted at that day\'s rate)') : ''}${auto ? ` will be paid automatically from ${acctName(b.acct)}` : '. Remember to pay it'}.`);
    }
    const m = monthKey(today);
    if (!isAuto(b, d) && !isAsk(b, d) && !isIncome(b) && dueDate(b, m) === today && !handled(m)) notify(`today:${b.id}:${today}`, today, 'bill', `${b.name} is due today`, notMine(b) ? `${billAmount(b, tm)}, paid by someone else. Nothing is taken from your accounts.` : `${billAmount(b, tm)}. Tick it off in Insights once it's paid.`);
  }

  // 3. Credit card payment dates.
  for (const a of d.accounts) {
    if (a.type !== 'card' || a.bal <= 0) continue;
    const cy = cardCycle(d, a, today), due = cy.due;
    if (cy.statement <= 0.004) continue; // nothing from the last statement is left to pay
    if (due === tomorrow) notify(`card:${a.id}:${due}`, today, 'card', `${a.name} payment is due tomorrow`, `You owe ${fmt(cy.statement)}.`);
    if (due === today) notify(`card0:${a.id}:${due}`, today, 'card', `${a.name} payment is due today`, `You owe ${fmt(cy.statement)}.`);
  }

  // 4. Budget warnings for this week.
  const c = ctxOf(d);
  const stats = freeMode(d, c) === 'pockets' ? liveStats(d, c) : [];
  for (const s of stats) {
    if (s.budget > 0 && s.left < 0) notify(`over:${s.id}:${c.weekStart}`, today, 'budget', `${s.name} is over budget`, `You've spent ${fmt(-s.left)} more than planned this week.`);
  }
  const budget = stats.reduce((a, s) => a + s.budget, 0), left = stats.reduce((a, s) => a + s.left, 0);
  if (budget > 0 && left / budget < 0.3 && c.daysLeft >= 2) {
    notify(`low:${c.weekStart}`, today, 'budget', 'Running low this week', `Only ${fmt(Math.max(0, left))} (${Math.round(Math.max(0, left) / budget * 100)}%) is safe to spend, with ${c.daysLeft} days to go.`);
  }

  // 5. Monthly backup reminder on the chosen day, unless a backup was made since that day.
  const last = d.settings.lastBackup, bday = Math.min(28, Math.max(1, d.settings.backupDay || 1));
  const due = `${monthKey(today)}-${pad(bday)}`;
  if (backupDue(d, due) && today >= due && (!last || last < due)) {
    notify(`backup:${monthKey(today)}`, today, 'backup', 'Time for your monthly backup', `${last ? `Last backup: ${shortDate(last)}.` : "You haven't made a backup yet."} Tap Back up now and save it to your folder in Files.`);
  }

  // 6. Your own reminders whose time has come today.
  for (const r of ringingToday(d, today)) notify(`rem:${r.id}:${today}`, today, 'reminder', r.title, r.body);

  // Keep the last ~2 months of notifications.
  const cutoff = prevMonthKey(prevMonthKey(monthKey(today))) + '-01';
  const kept = [...fresh, ...d.notifications].filter(n => n.date >= cutoff && !old.has(n.id));
  if (fresh.length || kept.length !== d.notifications.length) changed = true;
  if (!changed) return null;
  return { incomes: d.incomes, expenses: d.expenses, payments: d.payments, accounts: d.accounts, bills: d.bills, goals: d.goals, notifications: kept.sort((x, y) => (y.date > x.date ? 1 : y.date < x.date ? -1 : y.ts - x.ts)) };
}

/** What happens on a given day of a month, for the calendar. */
export function eventsOn(d: Data, date: string) {
  const m = monthKey(date);
  return d.bills.filter(b => dueDate(b, m) === date && !saidNo(b, m) && (!offIn(b, m) || b.paidMonths.includes(m)) && (!b.start || date >= b.start || b.paidMonths.includes(m))).map(b => {
    const paid = b.paidMonths.includes(m);
    return { b, paid, auto: isAuto(b, d), past: date < todayISO() };
  });
}

/** "Did you pay Netflix?" / "Did Salary arrive?" / "Did you pay the Visa?" */
export const askTitle = (b: Bill, d: Data) => (isIncome(b) ? `Did ${b.name} arrive?` : isCardPay(b) ? `Did you pay ${d.accounts.find(a => a.id === b.toCard)?.name || 'the card'}?` : `Did you pay ${b.name}?`);
export const describeDay = (b: Bill) => `Every month on the ${ordinal(b.dueDay)}${b.dueDay > 28 ? ' (or the last day)' : ''}`;
export function ordinal(n: number) { if (getLang() === 'es') return `día ${n}`; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
export const shortDue = (b: Bill, m: string) => shortDate(dueDate(b, m));

/** Dates whose TRM is needed: today, plus any dollar item waiting to run. */
export function trmNeeded(d: Data, today = todayISO()): string[] {
  if (!usesTrm() || !d.bills.some(isUsd)) return [];
  const out = [today];
  for (const b of d.bills) {
    if (!isUsd(b) || !isAuto(b, d)) continue;
    const start = b.start || today;
    for (let m = monthKey(start); m <= monthKey(today); m = nextMonth(m)) {
      const due = dueDate(b, m);
      if (due >= start && due <= today && !handledIn(b, m)) out.push(due);
    }
  }
  return out;
}
