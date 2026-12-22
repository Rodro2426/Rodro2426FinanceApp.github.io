// "Your percentages" (Insights): where the month's income goes, against the 50/30/20 guide. Needs up to 50%, wants up to
// 30%, savings at least 20%. Everything comes from what's already in Data, so it changes with every expense.
// - Needs isn't "fixed amounts": it's what you can't stop paying, so groceries and transport count. Scheduled bills are
//   needs; subscriptions and everything else go by category (Category.need, or the defaults below).
// - Savings this month is money put away on purpose (goals, boxes, CDTs, funds, stocks). What's simply unspent is `free`
//   until the month closes; then it counts as saved.
import type { Bill, Category, Data } from './types';
import { ctxAt, lastOfMonth, monthKey, prevMonthKey, addDays, daysBetween, type Ctx } from './dates';
import { catOf, fmt, livePockets, myExpenses } from './derive';
import { ADJUST, UNCAT, allCats, catLabel } from './folders';
import { POCKET_CAT } from './constants';
import { coverView, freeView, monthBills } from './free';
import { goalPaid, putIn } from './setAside';
import { extraIncomes, isAdjustment, pocketToSpend } from './plan';
import { baseIncome } from './salary';
import { approxLocal, dueDate, handledIn, notMine } from './schedule';
import { debtsOf, isOpen, leftOf } from './debts';
import { mortgagesOf } from './mortgage';
import { convert } from './invest';
import { largestRemainder, unitsFor } from './split';
import { tr } from './i18n';

export type Part = 'need' | 'want' | 'save';
export const PARTS: Part[] = ['need', 'want', 'save'];
export const GUIDE: Record<Part, number> = { need: 50, want: 30, save: 20 };
export const PART_NAME: Record<Part, string> = { need: 'Needs', want: 'Wants', save: 'Savings' };

/* ---------------- What counts as a need ---------------- */
const NEED = new Set(['Groceries', 'Transport', 'Health', 'Home', 'Education', 'Pets', 'Financial']);
const EXCEPT: Record<string, boolean> = { 'Groceries/Liquor store': false, 'Health/Gym': false, 'Personal care/Pharmacy': true };
/** Your own choice for the subcategory, then for its folder, then the defaults. */
const needIn = (k: Pick<Category, 'name' | 'need'> | undefined, name: string, sub: string) =>
  k?.need?.[sub] ?? k?.need?.[''] ?? EXCEPT[`${name}/${sub}`] ?? NEED.has(name);
export const isNeed = (d: Pick<Data, 'cats'>, cat: string, sub = '') => needIn(d.cats.find(k => k.name === cat), cat, sub);
/** Marks a subcategory, or a whole folder with everything in it (`sub` empty). */
export const setNeed = (d: Pick<Data, 'cats'>, folder: string, sub: string, need: boolean): Pick<Data, 'cats'> => ({
  cats: d.cats.map(k => (k.name !== folder ? k : { ...k, need: sub ? { ...k.need, [sub]: need } : { '': need } }))
});
/** Writes down what a folder counts as today, so renaming it (or something in it) doesn't lose the defaults, which go by name. */
export const keepNeeds = (k: Category): Record<string, boolean> => Object.fromEntries(['', ...k.subs].map(s => [s, needIn(k, k.name, s)]));

const billNeed = (d: Data, b: Bill) => b.kind === 'Bill' || isNeed(d, b.cat || 'Entertainment', b.sub ?? '');

/* ---------------- The month ---------------- */
/** One line of a group: already paid (`fixed` = scheduled, `var` = the rest) or still to spend this month (`left`). */
export interface ShareItem { part: Part; kind: 'fixed' | 'var' | 'left'; name: string; note?: string; amt: number; n?: number }
export interface Share { now: number; left: number; total: number; pct: number; ok: boolean; /** What it's over the guide by (savings: what's missing). */ gap: number }
export interface Shares {
  month: string; closed: boolean; income: number; items: ShareItem[]; need: Share; want: Share; save: Share;
  /** Income with no use yet (a closed month: its balance adjustments). */ free: number; freePct: number;
  /** How far everything goes past the income. */ over: number;
  /** What can really be set aside now to reach the savings guide: free, and in your accounts. */ can: number;
}

/** The month's income: what you typed plus extras, or what really came in if that's more. A closed month with a pay that arrived goes by what arrived. */
function incomeOf(d: Data, c: Ctx, closed: boolean) {
  const theirs = new Set(d.accounts.filter(a => a.notMine).map(a => a.id));
  const came = d.incomes.filter(t => monthKey(t.date) === c.month && !isAdjustment(t) && !theirs.has(t.a));
  const real = came.reduce((a, t) => a + t.amt, 0);
  if (closed && came.some(t => d.bills.some(b => b.salary && b.id === t.ruleId))) return real;
  // With a salary item, the typed income is the salary alone, so other scheduled incomes come on top: what arrived, or
  // what's still coming this month. Without one, the typed income may already include them.
  const others = !d.bills.some(b => b.salary) ? 0 : d.bills.filter(b => b.kind === 'Income' && !b.salary && !(b.acct && theirs.has(b.acct))).reduce((a, b) => {
    const due = dueDate(b, c.month), waiting = !closed && !handledIn(b, c.month) && !(b.start && due < b.start);
    return a + (waiting ? approxLocal(d, b, c.month) : came.filter(t => t.ruleId === b.id).reduce((x, t) => x + t.amt, 0));
  }, 0);
  return Math.max(real, baseIncome(d, c.month) + others + extraIncomes(d, c).reduce((a, t) => a + t.amt, 0));
}

/** Spending that isn't a balance adjustment nor a scheduled item, by category. */
const isVar = (e: Data['expenses'][number]) => !e.ruleId && catOf(e)[1] !== ADJUST;

/** Bills ticked as paid by hand: they leave no expense, so their amount comes from the bill. One you also wrote down yourself (same name or amount) is left to that expense. */
const paidByHand = (d: Data, month: string) => d.bills.filter(b => b.kind !== 'Income' && b.kind !== 'CardPayment' && !notMine(b) && b.paidMonths.includes(month)
  && !d.expenses.some(e => e.ruleId === b.id && e.ruleMonth === month)).map(b => ({ b, amt: approxLocal(d, b, month) }))
  .filter(({ b, amt }) => !d.expenses.some(e => !e.ruleId && monthKey(e.date) === month && (Math.abs(e.amt - amt) < 0.5 || e.note.trim().toLowerCase() === b.name.trim().toLowerCase())));

/** How much of a pocket goes to needs (0 to 1): by what it paid in the last 90 days, or by its name when it's new. */
function pocketNeed(d: Data, p: Data['pockets'][number], c: Ctx): number {
  let need = 0, all = 0;
  const from = addDays(c.today, -90);
  for (const e of myExpenses(d)) if (e.p === p.id && e.date >= from && isVar(e)) { all += e.amt; if (isNeed(d, ...catOf(e))) need += e.amt; }
  if (all > 0) return need / all;
  const n = p.name.trim().toLowerCase();
  const named = allCats(d).find(v => [catLabel(v), tr(catLabel(v))].some(x => x.toLowerCase() === n)) ?? POCKET_CAT[p.id];
  return named && isNeed(d, ...named) ? 1 : 0;
}

/** A loan whose money landed in your account this month. */
const cameIn = (x: { date: string; acct?: string }, month: string) => !!x.acct && monthKey(x.date) === month;

function spentItems(d: Data, month: string): ShareItem[] {
  const out: ShareItem[] = [], byCat = new Map<string, ShareItem>();
  for (const e of myExpenses(d)) {
    if (monthKey(e.date) !== month) continue;
    const [cat, sub] = catOf(e);
    if (sub === ADJUST) continue;
    const b = e.ruleId ? d.bills.find(x => x.id === e.ruleId) : undefined, part: Part = (b ? billNeed(d, b) : isNeed(d, cat, sub)) ? 'need' : 'want';
    if (e.ruleId) {
      // What a goal had saved for this bill was already counted as savings when it was put away.
      const used = e.ruleMonth ? goalPaid(d, e.ruleId, e.ruleMonth) : 0;
      out.push({ part, kind: 'fixed', name: e.note || catLabel([cat, sub]), amt: Math.max(0, e.amt - used), note: used > 0 ? 'The rest came from its goal' : undefined });
      continue;
    }
    // A subcategory shows on its own only when it counts differently from its folder.
    const name = isNeed(d, cat) === (part === 'need') ? cat : catLabel([cat, sub]), key = `${part}:${name}`, was = byCat.get(key);
    if (was) { was.amt += e.amt; was.n!++; } else byCat.set(key, { part, kind: 'var', name, amt: e.amt, n: 1 });
  }
  for (const { b, amt } of paidByHand(d, month)) {
    const used = goalPaid(d, b.id, month);
    out.push({ part: billNeed(d, b) ? 'need' : 'want', kind: 'fixed', name: b.name, amt: Math.max(0, amt - used), note: used > 0 ? 'The rest came from its goal' : undefined });
  }
  // Paying back what you owe and extra payments on a home loan aren't expenses, but that money is spoken for. A loan that
  // came in this same month is taken off: it isn't income, so paying it back isn't spending either.
  const paid = debtsOf(d).filter(x => x.dir === 'owe').reduce((a, x) => a + Math.max(0, x.pays.filter(p => monthKey(p.date) === month).reduce((s, p) => s + p.amt, 0) - (cameIn(x, month) ? x.amt : 0)), 0);
  if (paid > 0) out.push({ part: 'need', kind: 'fixed', name: 'Paying back what you owe', amt: paid });
  const extra = mortgagesOf(d).flatMap(m => m.extras ?? []).filter(x => monthKey(x.date) === month).reduce((a, x) => a + x.amt, 0);
  if (extra > 0) out.push({ part: 'need', kind: 'fixed', name: 'Extra home loan payment', amt: extra });
  return [...out, ...byCat.values()];
}

/** Money put away on purpose this month, less what was taken back out. */
function savedItems(d: Data, c: Ctx): ShareItem[] {
  const item = (name: string, amt: number): ShareItem => ({ part: 'save', kind: 'var', name, amt });
  const goals = d.goals.map(g => item(g.name, putIn(d, g, c.month)));
  const theirs = new Set(d.accounts.filter(a => a.notMine).map(a => a.id));
  let boxes = 0, cdts = 0, funds = 0;
  const box = (id: string) => d.accounts.some(a => a.id === id && a.box && !a.notMine);
  for (const p of d.payments) {
    if (monthKey(p.date) !== c.month || theirs.has(p.from) || theirs.has(p.to)) continue;
    if (p.cdt) cdts += p.to.startsWith('cdt:') ? p.amt : -p.amt;
    if (p.fund) funds += p.to.startsWith('fund:') ? p.amt : -p.amt;
    // A goal's boxes are already in the goal. From a box into a CDT the money only changes place.
    if (!p.goal) boxes += (box(p.to) ? p.amt : 0) - (box(p.from) ? p.amt : 0);
  }
  const stocks = d.investments.trades.filter(t => monthKey(t.date) === c.month)
    .reduce((a, t) => a + convert(d.investments, t.side === 'buy' ? t.qty * t.price + t.fee : -(t.qty * t.price - t.fee), t.currency, d.settings.currency), 0);
  return [...goals, item('Boxes', boxes), item('CDTs', cdts), item('Investment funds', funds), item('Stocks', stocks)];
}

/** A vacation with a budget, running or later this month: what's `left` of it, the part of that for this month's days
 *  (`month`), and the share of the month's remaining days outside it (`awake`), when pockets don't rest. */
function tripAhead(d: Data, c: Ctx) {
  const v = d.settings.vacation, end = lastOfMonth(c.today);
  if (!v || v.paused || v.to < c.today || v.from > end) return null;
  const days = (a: string, b: string) => daysBetween(a, b) + 1, from = v.from > c.today ? v.from : c.today, here = days(from, v.to < end ? v.to : end);
  const left = Math.max(0, v.from > c.today ? v.amt : freeView(d, c).left);
  return { left, month: left * here / days(from, v.to), awake: 1 - here / days(c.today, end) };
}

/** What this month still has ahead: bills to pay, debts due, and what each pocket still has (or, without pockets, what
 *  you usually spend). On vacation days its budget takes the pockets' place; `rested` is what they don't spend then. */
function leftItems(d: Data, c: Ctx, spent: ShareItem[], trip: ReturnType<typeof tripAhead>): { items: ShareItem[]; rested: number } {
  const awake = trip?.awake ?? 1;
  let rested = 0;
  const out: ShareItem[] = [], add = (part: Part, name: string, note: string, amt: number) => out.push({ part, kind: 'left', name, note, amt });
  const unpaid = monthBills(d, c).unpaid, end = lastOfMonth(c.today);
  for (const u of unpaid) add(billNeed(d, d.bills.find(b => b.id === u.id)!) ? 'need' : 'want', u.name, 'Still to pay', u.amt);
  for (const x of debtsOf(d)) if (x.dir === 'owe' && isOpen(x) && x.due && x.due <= end && !cameIn(x, c.month)) add('need', x.name, 'You owe them', leftOf(x));
  if (trip) add('want', 'Vacation', 'Left for the vacation', trip.month);
  const live = livePockets(d), hand = paidByHand(d, c.month);
  for (const p of live) {
    // A bill tied to the pocket comes out of it, and it's already counted (still to pay, or ticked as paid by hand).
    const rest = Math.max(0, pocketToSpend(d, p.id, c) - unpaid.filter(u => u.pocket === p.id).reduce((a, u) => a + u.amt, 0) - hand.filter(x => x.b.pocket === p.id).reduce((a, x) => a + x.amt, 0)), k = pocketNeed(d, p, c);
    rested += rest * (1 - awake);
    add('need', p.name, 'Left in the pocket', rest * awake * k);
    add('want', p.name, 'Left in the pocket', rest * awake * (1 - k));
  }
  if (!live.length) {
    const months: string[] = [];
    for (let m = prevMonthKey(c.month); months.length < 3; m = prevMonthKey(m)) months.push(m);
    const past = months.map(m => spentItems(d, m).filter(x => x.kind === 'var')).filter(x => x.length);
    for (const part of ['need', 'want'] as const) {
      const sum = (xs: ShareItem[]) => xs.filter(x => x.part === part && x.kind === 'var').reduce((a, x) => a + x.amt, 0);
      if (past.length) add(part, 'What you usually spend', 'Going by your last months', Math.max(0, past.reduce((a, x) => a + sum(x), 0) / past.length - sum(spent)) * awake);
    }
  }
  return { items: out, rested };
}

/** The month's shares, or null when there's no income to measure against. `month` earlier than today's is a closed month. */
export function sharesOf(d: Data, today: Ctx, month = today.month): Shares | null {
  const closed = month < today.month, c = closed ? ctxAt(lastOfMonth(month + '-01')) : today, income = incomeOf(d, c, closed);
  if (!(income > 0)) return null;
  const trip = closed ? null : tripAhead(d, c), spent = spentItems(d, month), ahead = closed ? { items: [], rested: 0 } : leftItems(d, c, spent, trip);
  const items = [...spent, ...(closed ? [] : savedItems(d, c)), ...ahead.items].filter(x => Math.abs(x.amt) > 0.004);
  const sum = (part: Part, left: boolean) => Math.max(0, items.filter(x => x.part === part && (x.kind === 'left') === left).reduce((a, x) => a + x.amt, 0));
  const used = sum('need', false) + sum('want', false);
  // A closed month's adjustments are money that left without a reason: neither spending nor savings.
  const adj = closed ? Math.min(Math.max(0, income - used), myExpenses(d).filter(e => monthKey(e.date) === month && catOf(e)[1] === ADJUST).reduce((a, e) => a + e.amt, 0)) : 0;
  if (closed && income - used - adj > 0.004) items.push({ part: 'save', kind: 'var', name: "What you didn't spend", amt: income - used - adj });
  const totals = PARTS.map(p => sum(p, false) + sum(p, true)), all = totals.reduce((a, x) => a + x, 0);
  const over = Math.max(0, all - income), free = closed ? adj : Math.max(0, income - all);
  // Whole percentages that add up to 100, unless the month goes past the income.
  const pcts = over > 0 ? [...totals.map(t => Math.round(t / income * 100)), 0] : largestRemainder(100, [...totals, Math.max(0, income - all)]);
  const share = (p: Part, i: number): Share => {
    const ok = p === 'save' ? pcts[i] >= GUIDE.save : pcts[i] <= GUIDE[p];
    return { now: sum(p, false), left: sum(p, true), total: totals[i], pct: pcts[i], ok, gap: ok ? 0 : Math.abs(totals[i] - income * GUIDE[p] / 100) };
  };
  const [need, want, save] = PARTS.map(share), u = unitsFor(d.settings.currency);
  // Your accounts also hold the vacation's money: what its budget needs beyond what the pockets leave unused.
  const inHand = () => coverView(d, c).left - Math.max(0, (trip?.left ?? 0) - ahead.rested);
  const can = closed || save.ok ? 0 : Math.max(0, Math.floor(Math.min(save.gap, free, inHand()) * u) / u);
  return { month, closed, income, items, need, want, save, free, freePct: pcts[3], over, can };
}

/** Whether there's an earlier month to look back at. */
export const hasBefore = (d: Data, month: string) => d.expenses.some(e => monthKey(e.date) < month);

/** The biggest lines of a group that are already spent, one per name. */
const biggest = (s: Shares, part: Part, kind?: ShareItem['kind']) => s.items.filter(x => x.part === part && x.name !== UNCAT && (kind ? x.kind === kind : x.kind !== 'left')).sort((a, b) => b.amt - a.amt);

/** What to tell someone about each group: why it's fine, or what to change. Plain rules over their own numbers. */
export function advice(s: Shares): Record<Part, string> {
  const { need, want, save } = s;
  // One scheduled item (usually the rent) that takes so much of the income that cutting groceries won't fix it.
  const big = need.ok ? undefined : heavy(s), wants = biggest(s, 'want');
  if (s.closed) return {
    need: need.ok ? 'That was good because the basics took half of your income or less.' : big ? `${big.name} alone was ${Math.round(big.amt / s.income * 100)}% of your income.` : biggest(s, 'need')[0] ? `What weighed the most was ${biggest(s, 'need')[0].name} (${fmt(biggest(s, 'need')[0].amt)}).` : 'The basics took more than half of your income.',
    want: want.ok ? 'That was good because no more than 30% went to treats.' : wants[0] ? `What weighed the most was ${wants[0].name} (${fmt(wants[0].amt)}).` : 'More than 30% went to treats.',
    save: save.ok ? `That was good because you kept ${fmt(save.total)}, the 20% of the guide or more.` : save.total > 0 ? `You kept ${fmt(save.total)}. ${fmt(save.gap)} more would have reached the guide.` : 'Everything that came in was spent.'
  };
  const months = save.total > 0 ? Math.ceil(need.total / save.total) : 0;
  return {
    need: need.ok ? (want.ok ? 'That\'s good because the basics use half of your income or less. If you earn less one month, you have room to adjust.' : 'That\'s good: the basics aren\'t what\'s squeezing you this month.')
      : big ? `${big.name} alone is ${Math.round(big.amt / s.income * 100)}% of your income, and that doesn't change from one month to the next. Keep it in mind when you can renegotiate it.`
      : need.left > 0 ? `What you can still adjust is what's left to spend: ${fmt(need.left)}.`
      : biggest(s, 'need')[0] ? `What weighs the most is ${biggest(s, 'need')[0].name} (${fmt(biggest(s, 'need')[0].amt)}). Start there.` : 'The basics take more than half of your income.',
    want: !want.ok ? (wants[1] ? `Most of it goes to ${wants[0].name} (${fmt(wants[0].amt)}) and ${wants[1].name} (${fmt(wants[1].amt)}). Start there.` : wants[0] ? `Most of it goes to ${wants[0].name} (${fmt(wants[0].amt)}). Start there.` : s.items.some(x => x.note === 'Left for the vacation') ? 'It\'s mostly what your vacation still has to spend. Lower its budget to get there.' : 'It\'s what your pockets still plan to spend. Lower one of them to get there.')
      : !need.ok ? 'That\'s good, and it matters: spending less here makes up for what the basics take.'
      : !save.ok ? 'That\'s good because it stays within 30%. That room is what lets you save more.'
      : 'That\'s good because you treat yourself without taking money from your savings.',
    save: save.ok ? (months > 1 ? `That's good because you reach the 20%. At this pace you put away a month of basics every ${months} months.` : 'That\'s good because you reach the 20%. You put away as much as a month of basics.')
      : s.over > 0 ? `This month goes ${fmt(s.over)} past your income. Bring that down first, then save.`
      : s.can >= save.gap - 1 && s.can > 0 ? `You have ${fmt(s.free)} free this month: enough to reach the guide.`
      : s.can > 0 ? (want.ok ? `You can set aside ${fmt(s.can)} now. It's a good step toward the guide.` : `You can set aside ${fmt(s.can)} now. The rest comes from lowering your wants.`)
      : !want.ok ? 'Lower your wants first: that\'s where this money can come from.'
      : save.pct > 0 ? `You're not there yet, but ${save.pct}% is a good step. Try one point more each month.`
      : 'Start small: even 1% of what you earn counts.'
  };
}
/** The scheduled need that takes 30% of the income or more by itself. */
export const heavy = (s: Shares) => s.items.filter(x => x.part === 'need' && (x.kind === 'fixed' || x.note === 'Still to pay')).sort((a, b) => b.amt - a.amt).find(x => x.amt >= s.income * 0.3);
