// Savings boxes ("cajitas", like Nu's): small accounts that live inside a bank or savings account, each with its own
// balance and annual return. They are accounts underneath (box = the account they're in), so daily interest
// (interest.ts), net worth and Investments count them like any account. Money goes in and out as transfers.
import type { Account, Data } from './types';
import { addTransfer } from './transfer';
import { roundAmt, uid } from './derive';
import { todayISO } from './dates';

/** Accounts that can hold boxes. */
export const canHoldBoxes = (a: Account) => !a.box && (a.type === 'savings' || a.type === 'bank');
/** The boxes inside an account, biggest first. */
export const boxesOf = (d: Data, id: string) => d.accounts.filter(a => a.box === id).sort((x, y) => y.bal - x.bal);
/** A box whose account is still there: it's shown inside it, not in lists. A box left behind by a deleted account shows on its own. */
export const isInnerBox = (d: Data, a: Account) => !!a.box && d.accounts.some(x => x.id === a.box);

/** A new box in `parent`, moving `amt` into it from the account now (0 moves nothing). */
export function newBox(d: Data, parent: Account, f: { name: string; rate: number; amt: number; hue: number }): Partial<Data> {
  const rate = f.rate > 0 ? f.rate : undefined;
  const box: Account = { id: uid('x'), name: f.name.trim(), kind: 'Box', type: 'savings', bal: 0, hue: f.hue, photo: null, box: parent.id, notMine: parent.notMine,
    ...(rate ? { rate, accruedTo: todayISO(), earned: 0 } : {}) };
  const withBox = { ...d, accounts: [...d.accounts, box] };
  const amt = roundAmt(f.amt);
  if (!(amt > 0)) return { accounts: withBox.accounts };
  return addTransfer(withBox, { id: uid('tr'), ts: Date.now(), from: parent.id, to: box.id, amt, date: todayISO() });
}
