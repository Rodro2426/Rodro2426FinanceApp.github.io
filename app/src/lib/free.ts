import type { Data } from './types';
import { daysBetween, lastOfMonth, weekPart, type Ctx } from './dates';

export const nextMonthKey = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
import { livePockets, myAccounts, myExpenses, roundAmt } from './derive';
import { approxLocal, dueDate, handledIn, isCardPay, isIncome, notMine, offIn, pendingAsks, saidNo } from './schedule';
import { debtsOf, isOpen, leftOf } from './debts';
import { pocketToSpend } from './plan';
import { cardCycle, payAfter, payDayOf } from './cards';
import { salaryShare } from './salary';
import { heldIn, inBoxes } from './boxes';

export { livePockets };

/** The vacation, if today falls inside it and it isn't paused. */
export const vacationNow = (d: Data, today: string) => {
  const v = d.settings.vacation;
  return v && !v.paused && today >= v.from && today <= v.to ? v : undefined;
};

/** How Home counts: by pockets, by the whole month (every pocket switched off), or by the vacation. */
export function freeMode(d: Data, c: Ctx): 'pockets' | 'month' | 'trip' {
  if (vacationNow(d, c.today)) return 'trip';
  return livePockets(d).length ? 'pockets' : 'month';
}

/** What Home's big number counts: like freeMode, except that with Home's P button off it counts all your money ('month')
 *  while the pockets keep working in Budget. */
export function homeMode(d: Data, c: Ctx): 'pockets' | 'month' | 'trip' {
  const m = freeMode(d, c);
  return m === 'pockets' && d.settings.homeAll ? 'month' : m;
}

/**
 * One line of the money summary: an account, income still to come this month (`income`) or the next one after it
 * (`next`), a person who owes you, a card (with a cutoff day, split into this `statement` and the `later` one), a bill
 * still to pay, a person you owe, or a pocket. `amt` is signed (+ you have it, − it will leave); `due` is when it lands or
 * has to be paid, `cut` the card's cutoff. Lines count unless switched off (settings.freeOff); `next` lines are the
 * other way round, off unless switched on (settings.freeOn), so a future month never sneaks into this one.
 */
export interface FreePart { key: string; kind: 'acct' | 'income' | 'next' | 'owed' | 'card' | 'bill' | 'iowe' | 'goal' | 'pocket'; ref: string; name: string; amt: number; due?: string; cut?: string; stage?: 'statement' | 'later'; on: boolean }

/** Whether a line counts when nobody has touched it. */
export const onByDefault = (key: string) => !key.startsWith('next:');

export interface FreeView {
  kind: 'month' | 'trip'; from: string; to: string;
  /** Trip: the vacation budget. Month: 0 (a month starts from what you have, not from income). */
  income: number;
  /** Month: what's in your own bank, savings and cash accounts today, and what your own cards owe today. Trip: 0. */
  cash: number; cards: number;
  /** Month: each line of the summary, signed (+ money you have, − money that will leave), and whether it counts. Trip: none. */
  parts: FreePart[];
  /** Month: bills and subscriptions due this month (paid or not), and the part still to pay. Trip: 0. */
  bills: number; billsLeft: number;
  budget: number; spent: number; left: number; daysLeft: number;
  today: { budget: number; spent: number; left: number };
  /** This week (Mon–Sun, cut at the month's or the vacation's edges). */
  week: { budget: number; spent: number; left: number; from: string; to: string; daysLeft: number };
}

/**
 * What's free to spend. Month: what's in your accounts today − what your cards owe − this month's bills still to pay
 * and earlier ones with no answer − what you owe people + what people owe you; any of those lines can be switched off (settings.freeOff).
 * Spending is already in those balances (out of an account, or onto a card), so it isn't taken off again; `spent` is
 * shown, and `budget` (free + spent) is what you had for the month. Trip: the vacation budget − what you spent during it.
 * "Today" spreads what's left evenly over the days left, today included. "Week" does the same at the start of the week:
 * what was left then, times the week's share of the days left. Spending less one week leaves more for the next ones.
 */
export function freeView(d: Data, c: Ctx): FreeView {
  const v = vacationNow(d, c.today);
  const from = v ? v.from : c.month + '-01', to = v ? v.to : lastOfMonth(c.today);
  // Expenses created by a scheduled bill carry its ruleId; they're counted in `bills` instead (unless that bill was deleted).
  const billIds = new Set(d.bills.map(b => b.id));
  // Days the vacation was paused belong to your pockets, not to the vacation budget.
  const mine = myExpenses(d).filter(e => !(e.ruleId && billIds.has(e.ruleId)) && e.date >= from && e.date <= to && !(v?.pauses ?? []).some(([a, b]) => e.date >= a && e.date <= b));
  const spent = mine.reduce((a, e) => a + e.amt, 0);
  const spentToday = mine.filter(e => e.date === c.today).reduce((a, e) => a + e.amt, 0);
  const accts = v ? [] : myAccounts(d);
  const cash = accts.filter(a => a.type !== 'card').reduce((x, a) => x + a.bal, 0);
  const cards = accts.filter(a => a.type === 'card').reduce((x, a) => x + Math.max(0, a.bal), 0);
  const income = v ? v.amt : 0;
  const bl = v ? { bills: 0, billsLeft: 0 } : monthBills(d, c), { bills, billsLeft } = bl;
  const parts: FreePart[] = v ? [] : moneyParts(d, c);
  const left = v ? income - spent : parts.filter(x => x.on).reduce((a, x) => a + x.amt, 0), budget = left + spent;
  const daysLeft = Math.max(1, daysBetween(c.today, to) + 1);
  const todayBudget = Math.max(0, (left + spentToday) / daysLeft);
  const [w0, w1] = weekPart(c.today), wFrom = w0 < from ? from : w0, wTo = w1 > to ? to : w1;
  const spentBefore = mine.filter(e => e.date < wFrom).reduce((a, e) => a + e.amt, 0);
  const spentWeek = mine.filter(e => e.date >= wFrom && e.date <= wTo).reduce((a, e) => a + e.amt, 0);
  const weekBudget = Math.max(0, budget - spentBefore) * (daysBetween(wFrom, wTo) + 1) / (daysBetween(wFrom, to) + 1);
  return { kind: v ? 'trip' : 'month', from, to, income, cash, cards, parts, bills, billsLeft, budget, spent, left, daysLeft,
    today: { budget: todayBudget, spent: spentToday, left: todayBudget - spentToday },
    week: { budget: weekBudget, spent: spentWeek, left: weekBudget - spentWeek, from: wFrom, to: wTo, daysLeft: daysBetween(c.today, wTo) + 1 } };
}

/**
 * With next month's pay switched on: how much this month went over without it, so the number is really what's left for
 * next month. 0 when no next pay is counted or this month alone still isn't negative.
 */
export function overWithoutNext(v: FreeView) {
  const next = v.parts.filter(p => p.kind === 'next' && p.on).reduce((a, p) => a + p.amt, 0);
  return next > 0.004 && v.left - next < -0.5 ? next - v.left : 0;
}

/** Switches one line of the summary on or off (a `next` line is kept in freeOn, every other one in freeOff). */
export const toggleFreePart = (d: Data, key: string): Partial<Data> => {
  const k = onByDefault(key) ? 'freeOff' : 'freeOn', list = d.settings[k] ?? [];
  return { settings: { ...d.settings, [k]: list.includes(key) ? list.filter(x => x !== key) : [...list, key] } };
};
/** Every line back as it comes: counted, except the next month's income. */
export const resetFreeParts = (d: Data): Partial<Data> => ({ settings: { ...d.settings, freeOff: [], freeOn: [] } });

/** This month's unpaid bills tied to a pocket: the summary counts that pocket at least at this much. */
export const tiedBills = (d: Data, c: Ctx, id: string) => monthBills(d, c).unpaid.filter(b => b.pocket === id).reduce((a, b) => a + b.amt, 0);
/** What a goal saved for bill `id`. */
const savedFor = (d: Data, id: string) => Math.max(0, d.goals.find(g => g.bill === id)?.saved ?? 0);
/** Bills of earlier months that asked and have no answer yet, oldest first: still to pay until the person says otherwise.
 *  A card's payment is the card's own line, and an income that never came isn't counted. */
export function oldBills(d: Data, c: Ctx) {
  const saved = new Map<string, number>();
  return pendingAsks(d, c.today).filter(p => p.m < c.month && !isIncome(p.b) && !isCardPay(p.b)).map(({ b, m, due }) => {
    const all = approxLocal(d, b, m), have = saved.get(b.id) ?? savedFor(d, b.id), use = Math.min(all, have);
    saved.set(b.id, have - use);
    return { b, m, due, all, amt: all - use, saved: use };
  });
}
/** This month's bills and subscriptions (yours): all of them (paid at what was charged) and the ones still to pay. */
export function monthBills(d: Data, c: Ctx) {
  let bills = 0, billsLeft = 0;
  const old = oldBills(d, c);
  const unpaid: { id: string; name: string; amt: number; due: string; pocket?: string }[] = [];
  for (const b of d.bills) {
    if (b.kind === 'Income' || b.kind === 'CardPayment' || notMine(b)) continue;
    const due = dueDate(b, c.month), paid = b.paidMonths.includes(c.month);
    if (saidNo(b, c.month) || (b.start && due < b.start && !paid) || (offIn(b, c.month) && !paid)) continue;
    // A paid bill counts what was really charged (a dollar bill's TRM may differ from today's).
    const charged = myExpenses(d).filter(e => e.ruleId === b.id && e.ruleMonth === c.month);
    const amt = paid && charged.length ? charged.reduce((a, e) => a + e.amt, 0) : approxLocal(d, b, c.month);
    bills += amt;
    // What a goal already saved for it ("Save for this") is set aside for this bill: only the rest is still to find.
    const saved = paid ? 0 : savedFor(d, b.id) - old.filter(x => x.b.id === b.id).reduce((a, x) => a + x.saved, 0);
    if (!paid && amt - saved > 0.004) { billsLeft += amt - saved; unpaid.push({ id: b.id, name: b.name, amt: amt - saved, due, pocket: b.pocket }); }
  }
  return { bills, billsLeft, unpaid };
}

/**
 * The lines of the money summary, each on its own: your accounts, people who owe you, your cards, bills still to pay,
 * people you owe. With `pockets`, also what each pocket that's on still has to spend this month; a bill tied to one of
 * those pockets is left out of the bills, because its pocket already holds that money.
 */
function moneyParts(d: Data, c: Ctx, pockets = false): FreePart[] {
  const accts = myAccounts(d), off = new Set(d.settings.freeOff ?? []), on = new Set(d.settings.freeOn ?? []), open = debtsOf(d).filter(isOpen);
  const live = new Set(pockets ? livePockets(d).map(p => p.id) : []), unpaid = monthBills(d, c).unpaid;
  // A bill tied to a pocket that's on is paid out of it, but it can be bigger than what the pocket has left: count the bigger.
  const owed = (id: string) => Math.max(pocketToSpend(d, id, c), unpaid.filter(b => b.pocket === id).reduce((a, b) => a + b.amt, 0));
  const debt = (dir: 'owed' | 'owe') => open.filter(x => x.dir === dir).map(x => ({ key: 'debt:' + x.id, kind: dir === 'owed' ? 'owed' as const : 'iowe' as const, ref: x.id, name: x.name, amt: dir === 'owed' ? leftOf(x) : -leftOf(x), due: x.due }));
  return [
    ...accts.filter(a => a.type !== 'card').map(a => ({ key: 'acct:' + a.id, kind: 'acct' as const, ref: a.id, name: a.name, amt: a.bal - (a.box ? heldIn(d, a.id) : 0), full: a.box && heldIn(d, a.id) > 0 })).filter(x => !(x.full && !(roundAmt(x.amt) > 0))).map(({ full: _full, ...x }) => x),
    ...incomeParts(d, c),
    ...debt('owed'),
    ...accts.filter(a => a.type === 'card' && a.bal > 0.004).flatMap(a => cardParts(d, a, c.today)),
    // An earlier month's bill is on top of what its pocket has for this month.
    ...oldBills(d, c).filter(x => x.amt > 0.004).map(x => ({ key: `bill:${x.b.id}:${x.m}`, kind: 'bill' as const, ref: x.b.id, name: x.b.name, amt: -x.amt, due: x.due })),
    ...unpaid.filter(b => !(b.pocket && live.has(b.pocket))).sort((a, b) => (a.due < b.due ? -1 : 1)).map(b => ({ key: 'bill:' + b.id, kind: 'bill' as const, ref: b.id, name: b.name, amt: -b.amt, due: b.due })),
    ...debt('owe'),
    // Goal money in a box is already out of the lines above. The rest is still in your accounts, but it isn't free to spend.
    ...d.goals.map(g => ({ key: 'goal:' + g.id, kind: 'goal' as const, ref: g.id, name: g.name, amt: -(g.saved - inBoxes(d, g.id)) })).filter(x => roundAmt(x.amt) < 0),
    ...(pockets ? livePockets(d).map(p => ({ key: 'pocket:' + p.id, kind: 'pocket' as const, ref: p.id, name: p.name, amt: -owed(p.id), due: lastOfMonth(c.today) })).filter(x => x.amt < -0.004) : [])
  ].map((x: Omit<FreePart, 'on'>) => ({ ...x, on: onByDefault(x.key) ? !off.has(x.key) : on.has(x.key) }));
}

/**
 * Income items (the salary, a monthly freelance…): one that hasn't arrived yet this month is money still to come;
 * one that already arrived shows its next payment (next month), off unless switched on, to try how that month would look.
 */
function incomeParts(d: Data, c: Ctx): Omit<FreePart, 'on'>[] {
  const next = nextMonthKey(c.month);
  const amtIn = (b: Data['bills'][number], m: string) => (b.salary ? salaryShare(d, b, m) : approxLocal(d, b, m));
  // Income paid into an account that isn't yours never reaches the summary.
  return d.bills.filter(b => b.kind === 'Income' && !d.accounts.some(a => a.id === b.acct && a.notMine)).sort((a, b) => a.dueDay - b.dueDay).flatMap((b): Omit<FreePart, 'on'>[] => {
    const due = dueDate(b, c.month), counts = !b.start || due >= b.start;
    if (counts && !handledIn(b, c.month)) return [{ key: 'income:' + b.id, kind: 'income', ref: b.id, name: b.name, amt: amtIn(b, c.month), due }];
    const nd = dueDate(b, next);
    return (b.start && nd < b.start) || offIn(b, next) ? [] : [{ key: 'next:' + b.id, kind: 'next', ref: b.id, name: b.name, amt: amtIn(b, next), due: nd }];
  }).filter(x => x.amt > 0.004);
}

/** A card with both a cutoff and a pay-by day is two lines: this statement (pay by its day) and what goes on the next one. */
function cardParts(d: Data, a: Data['accounts'][number], today: string): Omit<FreePart, 'on'>[] {
  const cy = cardCycle(d, a, today);
  if (!cy.cycle) return [{ key: 'acct:' + a.id, kind: 'card', ref: a.id, name: a.name, amt: -a.bal, due: cy.due ?? undefined }];
  const laterDue = payAfter(payDayOf(a), cy.nextCut!);
  return [
    ...(cy.statement > 0.004 ? [{ key: 'acct:' + a.id, kind: 'card' as const, ref: a.id, name: a.name, amt: -cy.statement, due: cy.due ?? undefined, cut: cy.lastCut ?? undefined, stage: 'statement' as const }] : []),
    ...(cy.later > 0.004 ? [{ key: 'later:' + a.id, kind: 'card' as const, ref: a.id, name: a.name, amt: -cy.later, due: laterDue, cut: cy.nextCut ?? undefined, stage: 'later' as const }] : [])
  ];
}

/**
 * With pockets: what's left over at the end of the month after paying what's still due and spending what every pocket
 * still has this month. Negative: your pockets promise more than you have.
 */
/**
 * Room left this month for a pocket being created or edited, as of today and counting what you owe: what you have
 * (accounts, pay still to come, people who owe you) minus cards, bills to pay and debts — the lines of "{Month} with
 * your pockets", leaving out the ones switched off — and what each other pocket that's on still has to spend.
 */
export function monthRoom(d: Data, c: Ctx, except?: string | null) {
  const parts = coverView(d, c).parts.filter(p => p.on), money = parts.filter(p => p.kind !== 'pocket');
  const have = money.filter(p => p.kind === 'acct').reduce((a, p) => a + Math.max(0, p.amt), 0), coming = money.filter(p => p.kind !== 'acct').reduce((a, p) => a + Math.max(0, p.amt), 0), owe = money.reduce((a, p) => a + Math.max(0, -p.amt), 0);
  const pockets = parts.filter(p => p.kind === 'pocket' && p.ref !== except).map(p => ({ id: p.ref, left: -p.amt }));
  return { have, coming, owe, available: have + coming - owe, pockets };
}
export function coverView(d: Data, c: Ctx) {
  const parts = moneyParts(d, c, true);
  return { parts, left: parts.filter(p => p.on).reduce((a, p) => a + p.amt, 0), to: lastOfMonth(c.today) };
}
