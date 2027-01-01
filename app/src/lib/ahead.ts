// What's scheduled, put in order on the calendar: salary and other income, bills, subscriptions and card payments, and the
// money there would be after each one. The assistant (lib/tools.ts) looks here for anything about the days and months ahead.
import { cardCycle, cutOnOrBefore, payDayOf } from './cards';
import { addDays, monthKey } from './dates';
import { roundAmt } from './derive';
import { approxLocal, dueDate, handledIn, isAsk, isAuto, isCardPay, isIncome, notMine, pendingAsks } from './schedule';
import type { Account, Bill, Data } from './types';

/** `cash`: what it does to the money in the accounts. Something charged to a card is 0 there: it goes out when the card is paid. */
export interface Coming { date: string; name: string; kind: 'income' | 'bill' | 'card'; amt: number; cash: number; /** Its day went by with no answer: counted today. */ late?: boolean; onCard?: string; after: number }
export interface Ahead { start: number; items: Coming[]; end: number; /** The least there would be, and when. */ low: { date: string; bal: number }; /** What the cards would still owe. */ cards: { name: string; owed: number }[]; /** Income whose day passed and that only reminds: it may be in the accounts already, so it isn't counted. */ unsure: { name: string; date: string; amt: number }[] }

const pad = (n: number) => String(n).padStart(2, '0');
const nextMonth = (m: string) => { const [y, k] = m.split('-').map(Number); return k === 12 ? `${y + 1}-01` : `${y}-${pad(k + 1)}`; };
const monthsTo = (from: string, to: string) => { const out: string[] = []; for (let m = monthKey(from); m <= monthKey(to); m = nextMonth(m)) out.push(m); return out; };

/** From today to `to`, both included. */
export function ahead(d: Data, today: string, to: string): Ahead {
  const acct = (id?: string) => d.accounts.find(a => a.id === id), mine = d.accounts.filter(a => !a.notMine);
  const start = roundAmt(mine.filter(a => a.type !== 'card').reduce((t, a) => t + a.bal, 0)), unsure: Ahead['unsure'] = [];
  type Step = { date: string; b?: Bill; m?: string; card?: Account; late?: boolean };
  const steps: Step[] = [], asked = pendingAsks(d, today);
  for (const b of d.bills) {
    if (notMine(b) || acct(b.acct)?.notMine || (isCardPay(b) && !mine.some(a => a.id === b.toCard))) continue;
    for (const p of asked) if (p.b.id === b.id) steps.push({ date: today, b, m: p.m, late: p.due < today });
    for (const m of monthsTo(today, to)) {
      const date = dueDate(b, m); if (date > to || handledIn(b, m) || (b.start && date < b.start) || (isAsk(b, d) && date <= today)) continue;
      if (date >= today) { steps.push({ date, b, m }); continue; }
      if (isAuto(b, d)) continue; // an automatic one added after its day starts next month
      if (isIncome(b)) unsure.push({ name: b.name, date, amt: roundAmt(approxLocal(d, b, m)) }); else steps.push({ date: today, b, m, late: true });
    }
  }
  // Each card: what it owes by date. The statement is already closed; what came later goes on the next one.
  const owe = new Map(mine.filter(a => a.type === 'card').map(a => { const cy = cardCycle(d, a, today); return [a.id, { a, paid: 0, buys: [{ date: cy.lastCut ?? today, amt: cy.statement }, { date: today, amt: cy.later }] }]; }));
  // A card nobody scheduled a payment for still has to be paid on its day.
  for (const { a } of owe.values()) {
    if (d.bills.some(b => isCardPay(b) && b.toCard === a.id) || !payDayOf(a)) continue;
    const cy = cardCycle(d, a, today), day = { dueDay: payDayOf(a) } as Bill;
    if (cy.overdue) steps.push({ date: today, card: a, late: true });
    for (const m of monthsTo(today, to)) { const date = dueDate(day, m); if (date >= today && date <= to) steps.push({ date, card: a }); }
  }
  // On the same day, what comes in goes first.
  const rank = (s: Step) => (s.b && isIncome(s.b) ? 0 : s.card || isCardPay(s.b!) ? 2 : 1);
  steps.sort((x, y) => x.date.localeCompare(y.date) || rank(x) - rank(y));
  let bal = start; const items: Coming[] = [], low = { date: today, bal: start };
  for (const s of steps) {
    const b = s.b, card = s.card ?? (b && isCardPay(b) ? acct(b.toCard) : undefined); let item: Omit<Coming, 'after'>;
    if (card) {
      const o = owe.get(card.id)!, cut = card.cutDay && payDayOf(card) ? cutOnOrBefore(card.cutDay, s.date) : s.date, all = o.buys.reduce((t, x) => t + x.amt, 0) - o.paid;
      const due = Math.max(0, o.buys.filter(x => x.date <= cut).reduce((t, x) => t + x.amt, 0) - o.paid), amt = roundAmt(b?.payMode === 'fixed' ? Math.min(b.amt, all) : due);
      if (!(amt > 0)) continue;
      o.paid += amt; item = { date: s.date, name: card.name, kind: 'card', amt, cash: -amt };
    } else {
      const amt = roundAmt(approxLocal(d, b!, s.m)), on = owe.get(b!.acct ?? ''), into = isIncome(b!);
      if (!(amt > 0)) continue;
      if (on) on.buys.push({ date: s.date, amt: into ? -amt : amt });
      item = { date: s.date, name: b!.name, kind: into ? 'income' : 'bill', amt, cash: on ? 0 : into ? amt : -amt, ...(on ? { onCard: on.a.name } : {}) };
    }
    bal = roundAmt(bal + item.cash); items.push({ ...item, ...(s.late ? { late: true } : {}), after: bal });
    if (bal < low.bal) { low.bal = bal; low.date = s.date; }
  }
  return { start, items, end: bal, low, unsure, cards: [...owe.values()].map(o => ({ name: o.a.name, owed: roundAmt(o.buys.reduce((t, x) => t + x.amt, 0) - o.paid) })).filter(x => x.owed > 0) };
}

/** The last day of the month after this one: what the assistant always sees. */
export const nextMonthEnd = (today: string) => addDays(`${nextMonth(nextMonth(monthKey(today)))}-01`, -1);
