// Money between you and one person: what people owe you (you lent, or paid for them) and what you owe (you borrowed).
// Lending and borrowing move account balances, but they are never spending or income: they don't touch your
// categories, pockets or month income. They change two things: net worth (with the "count what people owe me"
// switch) and the pockets' real shortfall, depending on whether the money comes back before you need it.
import type { Account, Data, Debt, DebtPay, Expense } from './types';
import { daysInMonth, shortDate } from './dates';
import { cardDueFor } from './cards';

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const EPS = 0.004;

export const debtsOf = (d: Data): Debt[] => d.debts ?? [];
/** What no longer has to be paid: paid back, or taken on by you. */
export const paidOf = (x: Debt) => sum(x.pays.map(p => p.amt));
/** The part you took on because they won't pay it (it's an expense of yours). */
export const lostOf = (x: Debt) => sum(x.pays.filter(p => p.lost).map(p => p.amt));
/** Who took the debt on instead of it being paid, in words ("You took it on", "Ana took it on"), or null. */
export const tookOnText = (x: Debt) => (x.pays.some(p => p.lost) ? 'You took it on' : x.pays.some(p => p.off) ? `${x.name} took it on` : null);
/** What is still owed (never below 0). */
export const leftOf = (x: Debt) => Math.max(0, Math.round((x.amt - paidOf(x)) * 100) / 100);
export const isOpen = (x: Debt) => leftOf(x) > EPS;
/** Paid back in full: the date of the last payment. */
export const settledOn = (x: Debt) => (isOpen(x) ? null : x.pays.map(p => p.date).sort().pop() ?? x.date);

/** Totals of what's still open: people owe you, and you owe. */
export function debtTotals(d: Data) {
  const open = debtsOf(d).filter(isOpen);
  return {
    owedToMe: sum(open.filter(x => x.dir === 'owed').map(leftOf)),
    iOwe: sum(open.filter(x => x.dir === 'owe').map(leftOf)),
    owedCount: open.filter(x => x.dir === 'owed').length,
    oweCount: open.filter(x => x.dir === 'owe').length
  };
}

/* ---------------- Account balances ---------------- */
/** Money coming into an account (`amt` > 0) or leaving it (`amt` < 0): banks hold more, cards owe less. */
const moneyIn = (accts: Account[], id: string | undefined, amt: number) =>
  !id || !amt ? accts : accts.map(a => (a.id !== id ? a : { ...a, bal: Math.round((a.type === 'card' ? a.bal - amt : a.bal + amt) * 100) / 100 }));
/** Lending is money out; borrowing is money in. Paying back goes the other way. */
const startFlow = (x: Debt) => (x.dir === 'owe' ? 1 : -1);

/** Applies (k = 1) or undoes (k = −1) everything a debt did to your accounts: the loan itself and every payment. */
function applyDebt(accts: Account[], x: Debt, k: 1 | -1) {
  let out = moneyIn(accts, x.acct, k * startFlow(x) * x.amt);
  for (const p of x.pays) out = moneyIn(out, p.acct, -k * startFlow(x) * p.amt);
  return out;
}

/** The most the part you took on can be: the debt minus what was really paid. */
export const lostRoom = (x: Debt, expId: string) => Math.max(0, Math.round((x.amt - sum(x.pays.filter(p => p.lost !== expId).map(p => p.amt))) * 100) / 100);
/** The part you took on never goes past what wasn't paid: if they pay after all, or the debt gets smaller, it shrinks or goes away. */
export function capLost(x: Debt): Debt {
  if (!x.pays.some(p => p.lost)) return x;
  const pays = x.pays.flatMap(p => {
    if (!p.lost) return [p];
    const amt = x.dir === 'owed' ? Math.min(p.amt, lostRoom(x, p.lost)) : 0;
    return amt > EPS ? [amt === p.amt ? p : { ...p, amt }] : [];
  });
  return { ...x, pays };
}
/** The expenses after a debt changed: the one you took on is never more than its part of the debt, and goes away with it. */
function matchLost(expenses: Expense[], old: Debt | undefined, x: Debt): Expense[] {
  const now = new Map(x.pays.filter(p => p.lost).map(p => [p.lost!, p.amt])), gone = new Set((old?.pays ?? []).map(p => p.lost).filter(id => id && !now.has(id)));
  if (!expenses.some(e => gone.has(e.id) || e.amt > (now.get(e.id) ?? Infinity) + EPS)) return expenses;
  return expenses.filter(e => !gone.has(e.id)).map(e => (e.amt > (now.get(e.id) ?? Infinity) + EPS ? { ...e, amt: now.get(e.id)! } : e));
}
/** Takes the friends' versions of shared debts as they are: no account moves, and the expenses you took on follow. */
export function replaceDebts(d: Data, list: Debt[]): Partial<Data> {
  const by = new Map(list.map(y => [y.id, y]));
  const expenses = debtsOf(d).reduce((l, y) => (by.has(y.id) ? matchLost(l, y, by.get(y.id)!) : l), d.expenses);
  return { debts: debtsOf(d).map(y => by.get(y.id) ?? y), ...(expenses === d.expenses ? {} : { expenses }) };
}

/** Saves a new or edited debt, moving the account balances to match. */
export function saveDebt(d: Data, x0: Debt): Partial<Data> {
  const old = debtsOf(d).find(y => y.id === x0.id), x = capLost(x0), expenses = matchLost(d.expenses, old, x);
  const accounts = applyDebt(old ? applyDebt(d.accounts, old, -1) : d.accounts, x, 1);
  return { accounts, debts: old ? debtsOf(d).map(y => (y.id === x.id ? x : y)) : [x, ...debtsOf(d)], ...(expenses === d.expenses ? {} : { expenses }) };
}
/** Takes out the expenses that were the part of a debt you took on. */
function dropLostExpenses(d: Data, pays: DebtPay[]): Data {
  const ids = new Set(pays.map(p => p.lost).filter(Boolean));
  if (!ids.size) return d;
  const gone = d.expenses.filter(e => ids.has(e.id));
  return { ...d, expenses: d.expenses.filter(e => !ids.has(e.id)), accounts: gone.reduce((a, e) => moneyIn(a, e.a, e.amt), d.accounts) };
}
/** Deletes a debt and undoes what it did: your accounts, and the expense if you had taken it on. */
export function deleteDebt(d: Data, id: string): Partial<Data> {
  const old = debtsOf(d).find(y => y.id === id);
  if (!old) return {};
  const x = dropLostExpenses(d, old.pays);
  return { expenses: x.expenses, accounts: applyDebt(x.accounts, old, -1), debts: debtsOf(d).filter(y => y.id !== id) };
}
/** Records a payment back (never more than what's left). */
export function addDebtPay(d: Data, id: string, p: DebtPay): Partial<Data> | null {
  const old = debtsOf(d).find(y => y.id === id);
  if (!old || !(p.amt > 0) || p.amt > leftOf(old) + EPS) return null;
  return saveDebt(d, { ...old, pays: [...old.pays, p] });
}
export function deleteDebtPay(d: Data, id: string, payId: string): Partial<Data> {
  const old = debtsOf(d).find(y => y.id === id);
  if (!old) return {};
  const x = dropLostExpenses(d, old.pays.filter(p => p.id === payId));
  return { expenses: x.expenses, ...saveDebt(x, { ...old, pays: old.pays.filter(p => p.id !== payId) }) };
}

/* ---------------- They won't pay it ---------------- */
/**
 * They won't pay you back, so what's left becomes your own expense and the debt closes. The expense is on no account:
 * that money already left when you lent it, and taking it out again would count it twice.
 */
export function takeOnDebt(d: Data, id: string, e: Omit<Expense, 'a' | 'amt'>, payId: string): Partial<Data> | null {
  const x = debtsOf(d).find(y => y.id === id);
  if (!x || x.dir !== 'owed' || !isOpen(x)) return null;
  const amt = leftOf(x);
  return { expenses: [{ ...e, a: '', amt }, ...d.expenses], ...saveDebt(d, { ...x, pays: [...x.pays, { id: payId, ts: e.ts, amt, date: e.date, lost: e.id }] }) };
}
/** The debt an expense came from, when it's one you took on. */
export const lostDebt = (d: Pick<Data, 'debts'>, expId: string) => (d.debts ?? []).find(x => x.pays.some(p => p.lost === expId));
/** That expense was deleted: the debt is open again. */
export function reopenLost(d: Data, expId: string): Partial<Data> {
  const x = lostDebt(d, expId);
  return x ? saveDebt(d, { ...x, pays: x.pays.filter(p => p.lost !== expId) }) : {};
}
/** That expense changed: the debt follows its day and amount (a smaller one leaves the rest still owed, a bigger one stops at the debt). */
export function followLost(d: Data, expId: string): Data {
  const x = lostDebt(d, expId), e = d.expenses.find(y => y.id === expId);
  if (!x || !e) return d;
  return { ...d, ...saveDebt(d, { ...x, pays: x.pays.map(p => (p.lost === expId ? { ...p, amt: e.amt, date: e.date } : p)) }) };
}

/** Lines for an account's history: the loan and each payment back, with their effect on the balance. */
export function debtAcctLines(d: Data, acctId: string) {
  const card = d.accounts.find(a => a.id === acctId)?.type === 'card';
  const out: { id: string; debt: string; ts: number; date: string; note: string; show: number; effect: number }[] = [];
  for (const x of debtsOf(d)) {
    // A debt made by splitting an expense on this account shows inside that expense's row (lib/derive.ts acctTxns).
    if (x.acct === acctId && !(x.exp && d.expenses.some(e => e.id === x.exp && e.a === acctId))) {
      const flow = startFlow(x) * x.amt;
      out.push({ id: x.id, debt: x.id, ts: x.ts, date: x.date, note: x.dir === 'owed' ? `Lent to ${x.name}` : `Borrowed from ${x.name}`, show: flow, effect: card ? -flow : flow });
    }
    for (const p of x.pays) if (p.acct === acctId) {
      const flow = -startFlow(x) * p.amt;
      out.push({ id: p.id, debt: x.id, ts: p.ts, date: p.date, note: x.dir === 'owed' ? `${x.name} paid you back` : `You paid ${x.name} back`, show: flow, effect: card ? -flow : flow });
    }
  }
  return out;
}

/* ---------------- Net worth ---------------- */
/** What a debt is still worth on a date: + people owe you, − you owe (0 before it existed). */
export function debtValueAt(x: Debt, date: string) {
  if (x.date > date) return 0;
  const left = Math.max(0, x.amt - sum(x.pays.filter(p => p.date <= date).map(p => p.amt)));
  return x.dir === 'owed' ? left : -left;
}
/** Debts' part of net worth on a date. What you owe always counts; what people owe you only with the switch on. */
export const debtsWorthAt = (d: Data, date: string) =>
  sum(debtsOf(d).filter(x => x.dir === 'owe' || d.settings.owedInNetWorth).map(x => debtValueAt(x, date)));

/* ---------------- Pockets ---------------- */
const pad = (n: number) => String(n).padStart(2, '0');
export const monthEndOf = (today: string) => `${today.slice(0, 7)}-${pad(daysInMonth(today.slice(0, 7)))}`;

/**
 * The day you need the money you lent: the card's next payment date if you paid with a card,
 * otherwise the end of this month (the money already left your account).
 */
export function neededBy(d: Data, x: Debt, today: string) {
  const a = d.accounts.find(y => y.id === x.acct);
  return (a?.type === 'card' ? cardDueFor(d, a, x.date, today) : null) ?? monthEndOf(today);
}

export interface DebtOutlook {
  /** People who pay you back before you need the money: counted as yours. */ backInTime: number;
  /** People who pay back later (or with no date): your pockets have to cover it for now. */ late: number;
  /** What you have to pay back this month (or with no date): it isn't yours to spend. */ oweSoon: number;
  /** backInTime − oweSoon: added to your account money in the pockets' shortfall check. */ net: number;
}
/** How open debts change the money your pockets can count on this month. */
export function debtOutlook(d: Data, today: string): DebtOutlook {
  const end = monthEndOf(today);
  let backInTime = 0, late = 0, oweSoon = 0;
  for (const x of debtsOf(d).filter(isOpen)) {
    const left = leftOf(x);
    if (x.dir === 'owed') { if (x.due && x.due >= today && x.due <= neededBy(d, x, today)) backInTime += left; else late += left; }
    else if (!x.due || x.due <= end) oweSoon += left;
  }
  return { backInTime, late, oweSoon, net: backInTime - oweSoon };
}
/** One debt in words, for its row and screen: whether it changes your pockets. */
export function debtTiming(d: Data, x: Debt, today: string): { tone: 'ok' | 'warn' | 'none'; text: string } {
  if (!isOpen(x)) return { tone: 'none', text: '' };
  const a = d.accounts.find(y => y.id === x.acct), card = a?.type === 'card' ? a : null, need = neededBy(d, x, today);
  if (x.dir === 'owe') {
    if (x.due && x.due > monthEndOf(today)) return { tone: 'ok', text: 'Due after this month, so your pockets don\'t change yet.' };
    return { tone: 'warn', text: x.due ? 'Due this month: your pockets count it as money that isn\'t yours.' : 'No date to pay back: your pockets count it as money that isn\'t yours.' };
  }
  if (!x.due) return { tone: 'warn', text: `No pay-back date: your pockets cover it until ${x.name} pays.` };
  if (x.due < today) return { tone: 'warn', text: `${x.name} was due to pay you back on ${shortDate(x.due)}: your pockets cover it until ${x.name} pays.` };
  if (x.due <= need) return { tone: 'ok', text: card ? `Comes back before ${card.name} is due, so your pockets don't change.` : 'Comes back this month, so your pockets don\'t change.' };
  return { tone: 'warn', text: card ? `Comes back after ${card.name} is due: your pockets cover it for now.` : 'Comes back after this month: your pockets cover it for now.' };
}

