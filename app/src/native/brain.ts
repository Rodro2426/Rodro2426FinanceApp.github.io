// The money logic of the iPhone app. The screens in `ios/` are Apple's own (SwiftUI); every number comes from the same
// tested files the web app uses, packed into one file (`npm run native`) that Swift runs with Apple's JavaScriptCore.
// Swift calls POCKETS.<name>(…) with text and gets JSON back; it also keeps the data file, so nothing is saved here.
import { billRows, monthFixed } from '../lib/bills';
import { runCdts } from '../lib/cdt';
import { ctxAt, daysBetween, fmtDay, lastOfMonth, monthName, relDay, todayISO } from '../lib/dates';
import { deleteDebt } from '../lib/debts';
import { catOf, chargeAccount, curInfo, dayStats, fmt, liveStats, livePockets, monthAhead, monthExpenses, roundAmt, uid, weekShare } from '../lib/derive';
import { UNCAT, catLabel } from '../lib/folders';
import { expenseDebts } from '../lib/friendSplit';
import { byDay } from '../lib/homeBoxes';
import { tr } from '../lib/i18n';
import { runInterest } from '../lib/interest';
import { netWorth } from '../lib/networth';
import { monthSummary } from '../lib/plan';
import { applyOccurrence, approxLocal, isIncome, runSchedule } from '../lib/schedule';
import { sampleData } from '../lib/seed';
import { runSetAside } from '../lib/setAside';
import { getData, normalize, setData } from '../lib/store';
import { hexOfColor, isCustomColor, textOn } from '../lib/constants';
import type { Data } from '../lib/types';

/** A colour of the app as #rrggbb: Swift has no oklch. */
export function hex(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map(x => x ** 3);
  return '#' + [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
    .map(x => { const v = Math.max(0, Math.min(1, x)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('');
}
// Same values as --viv-* and .glow's --ink-* in styles.css.
const colors = (h: number) => (isCustomColor(h) ? { bg: hexOfColor(h), ink: textOn(hexOfColor(h)) } : { bg: hex(0.86, 0.095, h), ink: hex(0.27, 0.075, h) });

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
const part = (left: number, budget: number) => (budget > 0 ? Math.max(0, Math.min(1, left / budget)) : 0);

/** Interest, scheduled items, CDTs and set-asides that are due, in the web app's order (App.tsx). */
function catchUp() {
  for (const run of [runInterest, runSchedule, runCdts, runSetAside] as ((d: Data) => Partial<Data> | null)[]) { const p = run(getData()); if (p) setData(p); }
}

function safe(d: Data) {
  const c = ctxAt(), all = liveStats(d, c);
  const days = all.map(p => dayStats(d, p.id, c, p)), weeks = all.map(p => weekShare(d, p.id, c, p)), months = all.map(p => monthAhead(d, p.id, c));
  const left = (n: number) => tr(n === 1 ? 'last day' : `${n} days left`);
  const face = (id: string, title: string, l: number, b: number, tail = '') => ({ id, title: tr(title), amount: fmt(l), sub: tr(`of ${fmt(b)}`) + (tail && ' · ' + tail.toLowerCase()), part: part(l, b), over: l < 0 });
  return [
    face('day', 'Today', sum(days.map(x => x.left)), sum(days.filter(x => x.active).map(x => x.allowance))),
    face('week', 'Week', sum(weeks.map(x => x.left)), sum(weeks.map(x => x.budget)), left(c.daysLeft + 1)),
    face('month', 'Month', sum(months.map(x => x.left)), sum(months.map(x => x.budget)), left(daysBetween(c.today, lastOfMonth(c.today)) + 1))
  ];
}

/** Everything the screens show, already worded and formatted. */
function view() {
  const d = getData(), c = ctxAt(), nw = netWorth(d), s = monthSummary(d, c), fixed = monthFixed(d, c);
  const acct = (id: string) => d.accounts.find(a => a.id === id)?.name ?? '';
  const pocket = (id: string) => d.pockets.find(p => p.id === id)?.name;
  const recent = byDay([
    ...d.expenses.map(e => ({ date: e.date, ts: e.ts, id: e.id, title: e.note === UNCAT ? tr(UNCAT) : e.note, sub: [tr(pocket(e.p) ?? catLabel(catOf(e))), acct(e.a)].filter(Boolean).join(' · '), amount: fmt(-e.amt), income: false })),
    ...d.incomes.filter(t => !t.interest).map(t => ({ date: t.date, ts: t.ts, id: t.id, title: t.note, sub: acct(t.a), amount: fmt(t.amt, true), income: true }))
  ], 14);
  const row = (b: ReturnType<typeof billRows>[number]) => ({
    id: b.id, name: b.name, when: b.dueLabel.split(' · ').map(tr).join(' · '), amount: fmt(Math.round(approxLocal(d, b, c.month))), income: isIncome(b),
    paid: b.paid, late: !b.paid && !b.others && b.inDays < 0, day: Number(b.due.slice(8)), ...colors(b.hue)
  });
  const groups = ([['Bank and savings', ['bank', 'savings']], ['Cash', ['cash']], ['Cards', ['card']]] as const).map(([title, types]) => {
    const list = d.accounts.filter(a => (types as readonly string[]).includes(a.type));
    return { id: title, title: tr(title), total: fmt(sum(list.filter(a => !a.notMine).map(a => a.bal))), rows: list.map(a => ({ id: a.id, name: a.name, kind: tr(a.kind), amount: fmt(a.bal), card: a.type === 'card', part: a.type === 'card' && a.limit ? part(a.bal, a.limit) : null, ...colors(a.hue) })) };
  }).filter(g => g.rows.length);
  return {
    name: d.settings.name, date: fmtDay(c.today, { weekday: 'long', month: 'long', day: 'numeric' }), month: monthName(c.month), symbol: curInfo().symbol, decimals: curInfo().decimals,
    safe: safe(d), worth: fmt(nw.total), have: fmt(nw.assets), owe: fmt(nw.debts), spent: fmt(sum(monthExpenses(d, c).map(e => e.amt))),
    pockets: liveStats(d, c).map(p => ({ id: p.id, name: p.name, icon: p.emoji, letter: p.initial, left: fmt(p.left), sub: tr(`of ${fmt(p.budget)}`), spent: fmt(p.spent), part: part(p.left, p.budget), over: p.left < 0, ...colors(p.hue) })),
    coming: fixed.due.map(row), fixed: fixed.groups.map(g => ({ id: g.kind, title: tr({ Bill: 'Bills', Subscription: 'Subscriptions', CardPayment: 'Card payments', Income: 'Income' }[g.kind]), total: fmt(g.total), rows: g.rows.map(row) })), toPay: fmt(fixed.left),
    recent: recent.days.map(x => ({ id: x.date, title: tr(relDay(x.date, c.today)), rows: x.rows.map(({ id, title, sub, amount, income }) => ({ id, title, sub, amount, income })) })),
    accounts: groups, income: fmt(s.income), plan: fmt(s.plan), free: fmt(s.planGap), planPart: part(s.plan, s.income), freeUnder: s.planGap < 0,
    goals: d.goals.map(g => ({ id: g.id, name: g.name, saved: fmt(g.saved), target: tr(`of ${fmt(g.target)}`), part: part(g.saved, g.target), ...colors(g.hue) }))
  };
}

/** The sample with its bills, goals and purchases named in the phone's language (on the web the page translates them). */
function sample(): Data {
  const d = sampleData();
  return { ...d, bills: d.bills.map(b => ({ ...b, name: tr(b.name) })), goals: d.goals.map(g => ({ ...g, name: tr(g.name) })), expenses: d.expenses.map(e => ({ ...e, note: tr(e.note) })) };
}

/** Loads the saved data (or the sample, with an empty text) and applies what fell due. */
export function start(json: string) { setData(normalize(json ? JSON.parse(json) as Data : sample())); catchUp(); return JSON.stringify(view()); }
export const save = () => JSON.stringify(getData());
export const words = (s: string) => tr(s);

/** A backup made in the web app (Profile → Backup). Throws a readable message when the file can't be used. */
export function restore(text: string) {
  let b: { app?: string; format?: number; data?: Data };
  try { b = JSON.parse(text); } catch { throw new Error(tr("That file isn't a Pockets backup.")); }
  if (b?.app === 'pockets' && b.format === 2) throw new Error(tr('This backup has a password. Make one without a password to bring it here.'));
  const d = b?.app === 'pockets' ? b.data : undefined;
  if (!d || d.version !== 1 || !Array.isArray(d.accounts) || !Array.isArray(d.expenses) || !d.settings) throw new Error(tr("That file isn't a Pockets backup."));
  return start(JSON.stringify(d));
}

/** Same shape the web app saves (PocketSheets.tsx). */
export function addExpense(amt: number, pocket: string, acct: string, note: string) {
  const d = getData(), n = roundAmt(amt);
  if (!(n > 0) || !d.accounts.some(a => a.id === acct) || (pocket && !livePockets(d).some(p => p.id === pocket))) throw new Error('bad expense');
  setData({ expenses: [{ id: uid('e'), ts: Date.now(), p: pocket, a: acct, amt: n, note: note.trim() || UNCAT, date: todayISO(), tags: [], cat: UNCAT, sub: '' }, ...d.expenses], accounts: chargeAccount(d.accounts, acct, n) });
  return JSON.stringify(view());
}
export function deleteExpense(id: string) {
  const e = getData().expenses.find(x => x.id === id);
  if (e) setData(x => expenseDebts(x, id).reduce((y, z) => ({ ...y, ...deleteDebt(y, z.id) }), { ...x, accounts: chargeAccount(x.accounts, e.a, -e.amt), expenses: x.expenses.filter(y => y.id !== id) }));
  return JSON.stringify(view());
}
/** A bill paid (or an income that arrived) today: ticks this month, and moves the money unless it is only a reminder. */
export function markPaid(id: string) {
  const d = getData(), c = ctxAt(), b = d.bills.find(x => x.id === id);
  if (b && !b.paidMonths.includes(c.month)) setData(applyOccurrence(d, b, c.month, c.today));
  return JSON.stringify(view());
}
