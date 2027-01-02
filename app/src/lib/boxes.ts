// Savings boxes ("cajitas", like Nu's): small accounts that live inside a bank or savings account, each with its own
// balance and annual return. They are accounts underneath (box = the account they're in), so daily interest
// (interest.ts), net worth and Investments count them like any account. Money goes in and out as transfers.
import type { Account, Data, Goal, Payment } from './types';
import { addTransfer, deleteTransfer } from './transfer';
import { inCur } from './acctCur';
import { roundAmt, uid } from './derive';
import { monthKey, todayISO } from './dates';

/** Accounts that can hold boxes. */
export const canHoldBoxes = (a: Account) => !a.box && (a.type === 'savings' || a.type === 'bank');
/** The boxes inside an account, biggest first. */
export const boxesOf = (d: Data, id: string) => d.accounts.filter(a => a.box === id).sort((x, y) => y.bal - x.bal);
/** A box whose account is still there: it's shown inside it, not in lists. A box left behind by a deleted account shows on its own. */
export const isInnerBox = (d: Data, a: Account) => !!a.box && d.accounts.some(x => x.id === a.box);

/** A box for `parent` that already holds `bal` (setup: the money was there before POCKETS). */
export function makeBox(parent: Account, f: { name: string; rate: number; hue: number }, bal = 0): Account {
  const rate = f.rate > 0 ? f.rate : undefined;
  return { id: uid('x'), name: f.name.trim(), kind: 'Box', type: 'savings', bal, hue: f.hue, photo: null, box: parent.id, notMine: parent.notMine,
    ...(rate ? { rate, accruedTo: todayISO(), earned: 0 } : {}) };
}
/** A new box in `parent`, moving `amt` into it from the account now (0 moves nothing). */
export function newBox(d: Data, parent: Account, f: { name: string; rate: number; amt: number; hue: number }): Partial<Data> {
  const plain = makeBox(parent, f);
  const box = parent.fx ? inCur(d, plain, parent.fx.cur, { bal: 0 }) : plain;
  const withBox = { ...d, accounts: [...d.accounts, box] };
  const amt = roundAmt(f.amt);
  if (!(amt > 0)) return { accounts: withBox.accounts };
  return addTransfer(withBox, { id: uid('tr'), ts: Date.now(), from: parent.id, to: box.id, amt, date: todayISO() });
}

/* ---------------- Goal money kept in boxes ---------------- */
/** Where a goal's money is, box by box. Never more than the goal has saved or than the box holds (goals sharing a box take turns). */
export function goalBoxes(d: Data, id: string): { box: Account; amt: number }[] {
  const room = new Map(d.accounts.filter(a => a.box).map(a => [a.id, Math.max(0, a.bal)]));
  for (const g of d.goals) {
    let rest = Math.max(0, g.saved);
    const out: { box: Account; amt: number }[] = [];
    for (const [k, v] of Object.entries(g.at ?? {})) {
      const amt = Math.min(v, rest, room.get(k) ?? 0);
      if (!(amt > 0.004)) continue;
      out.push({ box: d.accounts.find(a => a.id === k)!, amt });
      rest -= amt; room.set(k, room.get(k)! - amt);
    }
    if (g.id === id) return out;
  }
  return [];
}
const total = (xs: { amt: number }[]) => xs.reduce((t, x) => t + x.amt, 0);
/** How much of a goal's money is in boxes. */
export const inBoxes = (d: Data, id: string) => total(goalBoxes(d, id));
/** How much of a box is goal money: not to spend, and not to move out except through the goal. */
export const heldIn = (d: Data, box: string) => total(d.goals.flatMap(g => goalBoxes(d, g.id)).filter(x => x.box.id === box));
/** Accounts money can be paid from: all but the boxes that keep goal money. `keep`: the one already picked stays. */
export const payable = (d: Data, keep?: string) => d.accounts.filter(a => a.id === keep || !a.box || heldIn(d, a.id) <= 0.004);
/** An account's money without what its goals keep. */
export const freeBal = (d: Data, a: Account) => a.bal - (a.box ? heldIn(d, a.id) : 0);
/** The goals with money in boxes of account `acct`. */
export const goalsUnder = (d: Data, acct: string) => d.goals.map(g => ({ g, amt: total(goalBoxes(d, g.id).filter(x => x.box.box === acct)) })).filter(x => x.amt > 0.004);
/** Goal amounts keep their fractions (daily interest is often under a peso); this only drops floating-point dust. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
/** Notes that `amt` went into (or, negative, out of) a goal in month `m`: Insights' percentages count it as that month's savings. */
export const logPut = (g: Goal, amt: number, m = monthKey(todayISO())): Goal => ({ ...g, put: { ...(g.put?.m === m ? g.put : {}), m, amt: tidy((g.put?.m === m ? g.put.amt : 0) + amt) } });
const addAt = (g: Goal, box: string, amt: number): Goal => {
  const at = { ...g.at, [box]: tidy((g.at?.[box] ?? 0) + amt) };
  if (!(at[box] > 0)) delete at[box];
  return { ...g, at };
};

/** Moves `amt` from account `from` into box `box` and notes it's goal `id`'s. The goal's `saved` isn't touched here. */
export function putInBox(d: Data, id: string, from: string, box: string, amt: number, kept = false): Partial<Data> {
  const p = addTransfer(d, { id: uid('tr'), ts: Date.now(), from, to: box, amt, date: todayISO(), goal: id, ...(kept ? { kept } : {}) });
  return { ...p, goals: d.goals.map(g => (g.id === id ? addAt(g, box, amt) : g)) };
}

/** Takes `amt` out of goal `id`: what isn't in any box first, then its boxes, each back to its account. With `acct`, only from that account's boxes. */
export function takeFromGoal(d: Data, id: string, amt: number, acct?: string, billPaid?: Payment['billPaid']): Partial<Data> {
  const g = d.goals.find(x => x.id === id);
  if (!g) return {};
  const at = goalBoxes(d, id).filter(x => !acct || x.box.box === acct), loose = acct ? 0 : Math.max(0, g.saved - total(at));
  // Asking for all of it, as shown, takes the fractions too.
  const max = loose + total(at), all = amt >= roundAmt(max) ? max : Math.max(0, amt);
  let x = d, rest = tidy(Math.max(0, all - loose));
  for (const { box, amt: has } of at) {
    const t = tidy(Math.min(rest, has));
    if (!(t > 0)) break;
    // A box whose account was deleted has nowhere to go back to: its money just stops being the goal's.
    if (d.accounts.some(a => a.id === box.box)) x = { ...x, ...addTransfer(x, { id: uid('tr'), ts: Date.now(), from: box.id, to: box.box!, amt: t, date: todayISO(), goal: id, ...(billPaid ? { billPaid } : {}) }) };
    x = { ...x, goals: x.goals.map(y => (y.id === id ? addAt(y, box.id, -t) : y)) };
    rest = tidy(rest - t);
  }
  return { accounts: x.accounts, payments: x.payments, goals: x.goals.map(y => (y.id === id ? { ...(billPaid ? y : logPut(y, -all)), saved: tidy(Math.max(0, y.saved - all)) } : y)) };
}

/** Whether a move that touches a box can be undone: the money has to be still there, and what a goal keeps in a box isn't touched by undoing another move. */
export function canUndoMove(d: Data, p: Payment): boolean {
  const from = d.accounts.find(a => a.id === p.from), to = d.accounts.find(a => a.id === p.to);
  if (!from?.box && !to?.box) return true;
  if (!from || !to || to.type === 'card') return !p.goal;
  const has = !to.box ? to.bal : p.goal && d.goals.some(g => g.id === p.goal) ? goalBoxes(d, p.goal).find(x => x.box.id === to.id)?.amt ?? 0 : to.bal - heldIn(d, to.id);
  return p.amt <= has + 0.004;
}
/** Undoes a move between accounts; if it was goal money, the goal goes back too. Nothing happens when it can't be undone. */
export function undoMove(d: Data, id: string): Partial<Data> {
  const p = d.payments.find(x => x.id === id);
  return p && !p.billPaid && canUndoMove(d, p) ? reverse(d, p) : {};
}
/** After a scheduled item's payment is undone, what a goal gave for it goes back in its boxes. Returns the patch and how much went back. */
export function refillGoal(d: Data, bill: string, month: string): { patch: Partial<Data>; amt: number } {
  let x = d, amt = 0;
  for (const p of d.payments) {
    if (p.billPaid?.id !== bill || p.billPaid.month !== month) continue;
    // The box or the account is gone: the money stays where it is, and the goal has it without a box.
    if (!d.accounts.some(a => a.id === p.from) || !d.accounts.some(a => a.id === p.to)) continue;
    x = { ...x, ...reverse(x, p) }; amt += p.amt;
  }
  return { patch: { accounts: x.accounts, payments: x.payments, goals: x.goals }, amt };
}
function reverse(d: Data, p: Payment): Partial<Data> {
  const patch = deleteTransfer(d, p.id);
  if (!p.goal) return patch;
  const into = d.accounts.find(a => a.id === p.to)?.box === p.from, box = into ? p.to : p.from, n = into ? -p.amt : p.amt;
  return { ...patch, goals: d.goals.map(g => (g.id === p.goal ? { ...addAt(p.kept || p.billPaid || g.put?.m !== monthKey(p.date) ? g : logPut(g, n, g.put.m), box, n), saved: p.kept ? g.saved : tidy(Math.max(0, g.saved + n)) } : g)) };
}

/** Deletes an account. A deleted box takes its goal money with it, so the goal doesn't count money that's gone. */
export function deleteAccount(d: Data, id: string): Partial<Data> {
  const lost = new Map(d.goals.map(g => [g.id, total(goalBoxes(d, g.id).filter(x => x.box.id === id))]));
  return { accounts: d.accounts.filter(a => a.id !== id), goals: d.goals.map(g => (lost.get(g.id) ? { ...addAt(g, id, -Infinity), saved: tidy(g.saved - lost.get(g.id)!) } : g)) };
}
