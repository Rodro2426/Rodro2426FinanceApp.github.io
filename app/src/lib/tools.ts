// What the thinking assistant can use (POCKETS Plus, lib/agent.ts): it decides what to look up, what to work out and what to
// draw; each tool runs here, on the phone, with the same functions as the screens. So it reasons, and the app does the sums.
import { acctsByUse, folderList, leftNow, renamed, withFolder, type Answer, type Draft } from './ask';
import { ahead, nextMonthEnd } from './ahead';
import { billRows } from './bills';
import { addMonthsISO, ctxAt, daysBetween, monthKey, prevMonthKey, shortDate, weekStart } from './dates';
import { catOf, liveStats, monthStats, myExpenses, weekdayOf, DAY_NAMES } from './derive';
import type { Drawing } from './draw';
import { counted } from './insights';
import { holdings } from './invest';
import { netWorth } from './networth';
import { monthSummary } from './plan';
import { cashflow, incCatOf, monthsIn, netWorthSeries, realIncomes } from './reports';
import { approxLocal } from './schedule';
import type { Person } from './shortcut';
import { tr } from './i18n';
import { runSim } from './sim';
import type { Data } from './types';

type Schema = Record<string, unknown>;
export interface ToolDef { name: string; description: string; input_schema: Schema }
const S = (description: string, more: Schema = {}) => ({ type: 'string', description, ...more }), N = (description: string) => ({ type: 'number', description }), LIST = (items: Schema, description: string) => ({ type: 'array', items, description });
const O = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: 'object', properties, required, additionalProperties: false });
/** How the app is used, for "how do I…". What's between [ ] is written on the screen: it goes out in the app's language, and the tests check it exists. */
export const GUIDE = `TABS: [Accounts], [Budget], [Calendar], [Insights], [Friends], and the first screen, with the summary of everything. The + button writes down an expense or an income.
EXPENSES: tap +, then the amount, category, pocket and account. At the top of it, [Say it] writes it down by voice and [Photo or statement] reads receipts, bank screenshots and statements. To edit or delete one, swipe it to the left or tap it. [Search], the magnifying glass on the first screen, finds any of them.
SPLIT WITH FRIENDS: turn on [Split it with friends?] while adding the expense; the debt is written down on its own.
POCKETS: the monthly income is split into pockets, each for one kind of spending. Each fills up again every week or every 15 days. Create one in [Budget] > [Add pocket]. Press and hold a pocket for [Move leftover] and [Edit pocket]. One in red: open it and [Cover it] takes money from others. Money left over doesn't carry on by itself.
SAFE TO SPEND, on the first screen, is what's left in the pockets for today, the week or the month: swipe it to change. The P button switches between counting only the pockets and counting all the money.
INCOME: the monthly one is in [Budget] > [Monthly income]. A month with a different one: [This month was different]. Extra money: + > [Income].
GOALS: [Budget] > [Add savings goal].
VACATION: [Budget] > [Vacation].
ACCOUNTS AND CARDS: [Accounts] has them all. Create one with [Add account or card]. Tap one to see [Move money], [Pay card], [Adjust balance] (when the bank shows something else), [See history] and [Edit]. An account that belongs to someone else can be marked so it doesn't count.
FIXED BILLS, SUBSCRIPTIONS, SALARY: [Calendar] > [Add income, bill or subscription]. They repeat every month and can move the money by themselves or only remind.
REPORTS: [Insights] has the categories, tags and [Reports]. The Excel file comes from [Accounts] > Excel.
INVESTMENTS: [Accounts] > [Investments]: stocks, CDTs, funds and home loans.
FRIENDS: [Friends] has shared trips, debts and friends added by their email. It needs an account.
SETTINGS: tap the photo on the first screen. There: [Notifications], Face ID lock, [Backup] (cloud or a file), [Currency], cents, language, light or dark, [How you use POCKETS] (simple or detailed), [Apple Pay purchases], [Shortcut to add expenses], [Autofill], [Account check-up] and [App tutorial].
MOVING BLOCKS: [Layout], at the end of each tab, changes what it shows and in what order.
THE APP CAN'T: connect to a bank, move real money, pay anything, or be shared by two people as one account.`;
const GROUPS = ['none', 'folder', 'subfolder', 'pocket', 'account', 'name', 'day', 'weekday', 'week', 'month'];

export const TOOLS: ToolDef[] = [
  { name: 'overview', description: "The person's money right now: what they can still spend, this month's income and plan, pockets, accounts, cards, goals, fixed bills, what is scheduled to come in and go out until the end of next month, debts with people, investments and net worth. Start here for any question about their situation.", input_schema: O({}) },
  { name: 'transactions', description: 'Search or add up what they spent or received. Use group_by to total by folder, place, month and so on; with "none" you get the single entries. Dates are YYYY-MM-DD, both included.', input_schema: O({ type: S('What to look at', { enum: ['expense', 'income'] }), from: S('First day'), to: S('Last day'), text: S('Words in the name, folder or tag'), folder: S('A folder or subfolder, by its name'), pocket: S('A pocket, by its name'), account: S('An account or card, by its name'), min: N('Only from this amount up'), group_by: S('How to add up', { enum: GROUPS }), limit: N('How many rows, 40 by default') }, ['type', 'group_by']) },
  { name: 'months', description: 'Month by month: income and spending written down, fixed bills apart from everyday spending, and net worth at the end. For trends, averages and "am I doing better".', input_schema: O({ count: N('How many months back, this one included. 12 by default') }) },
  { name: 'scheduled', description: "Everything scheduled from today to a date, in order: salary and other income coming in, bills, subscriptions and card payments going out, and the money left in their accounts after each. Use it for ANY question about their money on a later day or month (how do I start February, will I have enough, what's left after paying the cards).", input_schema: O({ to: S('Last day, YYYY-MM-DD. To know how a month starts, its first days; for how it ends, its last one') }, ['to']) },
  { name: 'calculate', description: 'Exact arithmetic. Use it for every sum, percentage, average or division you need, instead of doing it in your head. Operators: + - * / ^ and parentheses.', input_schema: O({ expressions: LIST({ type: 'string' }, 'For example "(3200000-1850000)/6"') }, ['expressions']) },
  { name: 'project', description: 'Money over time, month by month, with interest and any payments in or out. For investments, savings, retirement, moving out, "what if I save more". For several scenarios, call it once for each. It knows nothing of what they have scheduled: that is in scheduled.', input_schema: O({ start: N('What there is at the beginning'), annual_rate: N('Effective annual interest in %, 0 if none'), months: N('How many months, up to 600'), flows: LIST(O({ amount: N('Each time: positive goes in, negative goes out'), from_month: N('First month, 1 is next month'), to_month: N('Last month; leave out for until the end'), every: N('Every how many months, 1 by default') }, ['amount', 'from_month']), 'Money in or out') }, ['start', 'annual_rate', 'months']) },
  { name: 'loan', description: 'A loan, mortgage or card debt with a fixed payment. Give the number of months to get the payment, or the payment to get how long it takes.', input_schema: O({ amount: N('What is owed'), annual_rate: N('Effective annual interest in %'), months: N('Number of payments'), payment: N('What they pay each month') }, ['amount', 'annual_rate']) },
  { name: 'show_chart', description: 'Draws a chart under your answer. One chart per answer, and only when it helps. For numbers that came from another tool, pass its ref and the column instead of copying them: use "r1.balance" in values_from and "r1.labels" in labels_from.', input_schema: O({ title: S('A few words, in the language of your answer'), shape: S('bars for amounts per period, line for something that grows, pie for parts of a whole', { enum: ['bars', 'line', 'pie'] }), labels: LIST({ type: 'string' }, 'Short labels, when they come from no tool'), labels_from: S('For example "r1.labels"'), series: LIST(O({ name: S('What it is'), values: LIST({ type: 'number' }, 'When they come from no tool'), values_from: S('For example "r1.balance"') }, ['name']), 'One to three') }, ['title', 'shape', 'series']) },
  { name: 'note_expenses', description: "Prepares expenses or money lent that they say already happened, for them to check and save. It doesn't save anything. Never for hypothetical ones. It takes the place of everything prepared and NOT saved yet: to correct or add to it, send them all again, whole, with the change.", input_schema: O({ items: LIST(O({ name: S('What it was, short'), amount: N('The whole amount'), date: S('YYYY-MM-DD, today if not said'), folder: S('The closest of their folders, written the same'), account: S('Only if they said how they paid'), friend: S('Only if it was shared with someone'), friend_paid: { type: 'boolean', description: 'The friend paid' }, share: S('half if split, all if the other one owes everything', { enum: ['half', 'all'] }) }, ['name', 'amount', 'folder']), 'One for each purchase') }, ['items']) },
  { name: 'app_guide', description: 'How POCKETS works and where everything is, with the names of its buttons. Look here before explaining how to do anything in the app, or whether it can.', input_schema: O({}) },
  { name: 'earlier_chat', description: 'This whole conversation from the start. You only see its last 3 messages. Use it when they ask about the whole chat, or mention something that is not in what you see.', input_schema: O({}) }
];

/** What the tools leave for the screen, and their tables by ref so a chart doesn't copy numbers by hand. */
/** The small, cheap model answers first, with these. What needs judgement it hands over before answering: on its own it mixed figures up in plans. */
export const QUICK: ToolDef[] = [
  { name: 'hand_over', description: "Passes the question to a colleague who reasons better. Use it FIRST, alone and before any other tool, whenever the answer takes judgement: a plan, advice, an opinion or a decision (can I afford it, what should I do, what do I cut, is it worth it, pay or save), anything hypothetical or about the future (what if, a new salary, a roommate, moving, buying something big, a loan), anything that builds on a plan or advice from earlier in the conversation, or whenever you aren't sure. Don't use it to look something up, add up, draw a chart, write down expenses, say whether they went over a pocket, explain what something is, say how the app is used, say no to what isn't about their money or the app, or chat.", input_schema: O({}) },
  ...TOOLS.filter(t => t.name !== 'loan')
];

export interface Desk { d: Data; today: string; people: { name: string; net: number }[]; friends: Person[]; tables: Record<string, Record<string, (string | number)[]>>; n: number; chart?: Drawing; drafts?: Draft[]; /** Prepared before and not saved: a new card takes their place. */ pending: Draft[]; /** The whole conversation, for when the last messages aren't enough. */ past: string }
export const newDesk = (d: Data, today: string, people: Desk['people'], friends: Person[]): Desk => ({ d, today, people, friends, tables: {}, n: 0, pending: [], past: '' });

const r2 = (n: number) => Math.round(n * 100) / 100, sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
const same = (s: string) => [...s].map(ch => ch.normalize('NFD')[0].toLowerCase()).join('').trim();
const some = <T,>(l: T[]) => (l.length ? l : undefined);

/** Plain arithmetic, read by hand: the page's security policy doesn't allow running text as code. */
export function calc(text: string): number {
  const t = text.replace(/\s+/g, '').replace(/[×x]/g, '*').replace(/÷/g, '/'); let i = 0;
  const atom = (): number => {
    if (t[i] === '-') { i++; return -power(); } if (t[i] === '+') { i++; return power(); }
    if (t[i] === '(') { i++; const v = add(); if (t[i++] !== ')') throw new Error('missing )'); return v; }
    const m = /^\d+(\.\d+)?(e[+-]?\d+)?/i.exec(t.slice(i)); if (!m) throw new Error(`can't read "${t.slice(i, i + 12) || 'the end'}"; only numbers with a point for decimals, + - * / ^ ( )`);
    i += m[0].length; if (t[i] === '%') { i++; return Number(m[0]) / 100; } return Number(m[0]);
  };
  const power = (): number => { const b = atom(); if (t[i] === '^') { i++; return b ** power(); } return b; };
  const times = (): number => { let v = power(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * power() : v / power(); return v; };
  const add = (): number => { let v = times(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + times() : v - times(); return v; };
  const v = add(); if (i < t.length) throw new Error(`can't read "${t.slice(i, i + 12)}"`); if (!isFinite(v)) throw new Error('not a number'); return v;
}

/** Spending of one month, the fixed bills apart: they're only there when the app wrote them down by itself. */
const split = (d: Data, m: string) => { const l = myExpenses(d).filter(e => monthKey(e.date) === m), bills = sum(l.filter(e => e.ruleId).map(e => e.amt)); return { bills: r2(bills), everyday: r2(sum(l.map(e => e.amt)) - bills) }; };
/** What's really free: the income, less the fixed bills, less the average of everything else in the last three full months. */
function usualMonth(d: Data, c: ReturnType<typeof ctxAt>, bills: number) {
  const income = monthSummary(d, c).base, past: number[] = [];
  for (let m = prevMonthKey(c.month), i = 0; i < 3; i++, m = prevMonthKey(m)) { const x = split(d, m).everyday; if (x > 0) past.push(x); }
  if (!(income > 0) || !past.length) return undefined;
  const everyday = sum(past) / past.length;
  return { income: r2(income), fixed_bills: bills, everyday_spending: r2(everyday), free: r2(income - bills - everyday), months_averaged: past.length };
}

/** Folders, pockets and accounts go out named as the screens show them. */
export const shown = (s: string) => s.split(' > ').map(tr).join(' > ');
/** Lists go as short lines: the same numbers in half the words, and every word sent is paid for. */
function overview({ d, today, people }: Desk) {
  const c = ctxAt(today), m = monthSummary(d, c), w = netWorth(d), mine = d.accounts.filter(a => !a.notMine), left = leftNow(d, c);
  const fixed = billRows(d, c).filter(b => !b.others).map(b => ({ name: b.name, amount: r2(approxLocal(d, b, c.month) ?? 0), due: b.due, paid: b.paid, kind: b.kind }));
  return {
    today, can_spend_now: left, simple_mode: d.settings.simple || undefined,
    this_month: { income: r2(m.income), planned_in_pockets: r2(m.plan), unplanned: r2(m.planGap), spent: r2(sum(myExpenses(d).filter(e => monthKey(e.date) === c.month && counted(e)).map(e => e.amt))), still_in_pockets: r2(m.toSpend), short_by: m.real > 0 ? r2(m.real) : undefined, days_left: c.daysLeft },
    usual_month: usualMonth(d, c, r2(sum(fixed.map(b => b.amount)))),
    pockets: some(liveStats(d, c).map(p => { const t = monthStats(d, p.id, c); return `${shown(p.name)}: ${r2(p.left)} left of ${r2(p.budget)} until ${p.to}; whole month ${r2(t.spent)} spent of ${r2(t.budget)}`; })),
    accounts: some(mine.filter(a => a.type !== 'card').map(a => `${shown(a.name)} (${a.type}): ${r2(a.bal)}${a.rate ? `, ${a.rate}% a year` : ''}`)),
    cards: some(mine.filter(a => a.type === 'card').map(a => `${shown(a.name)}: owes ${r2(a.bal)}${a.limit ? ` of a ${a.limit} limit` : ''}, ${a.rate ? `${a.rate}% a year` : 'rate not written down'}`)),
    goals: some(d.goals.map(g => `${g.name}: ${r2(g.saved)} saved of ${g.target}, ${r2(Math.max(0, g.target - g.saved))} missing, planned in ${g.months} months`)),
    fixed_bills: some(fixed.map(b => `${shown(b.name)} (${b.kind}): ${b.amount}, ${b.paid ? 'paid this month' : `due ${b.due}`}`)),
    scheduled: scheduled({ d, today } as Desk, nextMonthEnd(today)),
    // Who owes whom is said whole: with "they" in the name, it was once read backwards.
    people_who_must_pay_the_user: some(people.filter(p => p.net >= 0.01).map(p => ({ name: p.name, amount: r2(p.net) }))),
    people_the_user_must_pay: some(people.filter(p => p.net <= -0.01).map(p => ({ name: p.name, amount: r2(-p.net) }))),
    investments: w.investments ? { total: r2(w.investments), stocks: some(holdings(d).map(h => ({ name: h.ticker, value: r2(h.valueLocal), gain: r2(h.gainLocal) }))) } : undefined,
    net_worth: { in_accounts: r2(w.accounts), other_things_owned: w.others > 0.004 ? r2(w.others) : undefined, owe: r2(w.debts), total: r2(w.total) }
  };
}

/** Average everyday spending in the last full months, by the day. */
const aDay = (d: Data, c: ReturnType<typeof ctxAt>) => { const l: number[] = []; for (let m = prevMonthKey(c.month), i = 0; i < 3; i++, m = prevMonthKey(m)) { const x = split(d, m).everyday; if (x > 0) l.push(x); } return l.length ? sum(l) / l.length / 30.4 : 0; };
/** What's scheduled, income and payments together, with the balance after each: answers about next month used to leave the salary out. */
function scheduled({ d, today }: Desk, to: string) {
  const c = ctxAt(today), a = ahead(d, today, to), cash = d.accounts.some(x => !x.notMine && x.type !== 'card'), ins = a.items.filter(x => x.kind === 'income'), base = monthSummary(d, c).base, daily = aDay(d, c) * daysBetween(today, to);
  const line = (x: typeof a.items[number]) => `${x.date} ${x.kind === 'income' ? '+' : '-'}${r2(x.amt)} ${shown(x.name)}${x.kind === 'card' ? ' (card payment)' : ''}${x.late ? ' (its day passed, not confirmed yet)' : ''}${x.onCard ? ` (charged to ${shown(x.onCard)}, paid with that card's bill)` : ''}${cash ? ` => ${r2(x.after)}` : ''}`;
  return {
    until: to, in_accounts_today: cash ? a.start : undefined, in_order: a.items.map(line),
    comes_in: r2(sum(ins.map(x => x.amt))), goes_out: r2(-sum(a.items.filter(x => x.cash < 0).map(x => x.cash))),
    ...(cash ? { left_at_the_end: a.end, lowest: `${a.low.bal} on ${a.low.date}`, everyday_spending_until_then: daily > 0 ? r2(daily) : undefined, left_after_everyday_spending: daily > 0 ? r2(a.end - daily) : undefined } : {}),
    cards_still_owe: some(a.cards.map(x => `${shown(x.name)}: ${x.owed}`)),
    not_counted: some(a.unsure.map(x => `${shown(x.name)} ${x.amt}, expected ${x.date}: it may be in the accounts already`)),
    income_not_scheduled: !d.bills.some(b => b.kind === 'Income') && base > 0 ? `${r2(base)} a month, with no date: it is NOT in these balances, add it` : undefined
  };
}

interface Find { type: 'expense' | 'income'; from?: string; to?: string; text?: string; folder?: string; pocket?: string; account?: string; min?: number; group_by?: string; limit?: number }
function transactions({ d }: Desk, q: Find) {
  const pocket = (id: string) => d.pockets.find(p => p.id === id)?.name ?? '', acct = (id: string) => d.accounts.find(a => a.id === id)?.name ?? '';
  const all = q.type === 'income'
    ? realIncomes(d).filter(t => !d.accounts.find(a => a.id === t.a)?.notMine).map(t => ({ date: t.date, name: t.note, amount: t.amt, folder: shown(incCatOf(d, t)), subfolder: '', pocket: '', account: shown(acct(t.a)), tags: '' }))
    : myExpenses(d).filter(counted).map(e => { const [f, s] = catOf(e); return { date: e.date, name: e.note || '', amount: e.amt, folder: shown(f), subfolder: shown(s), pocket: shown(pocket(e.p)), account: shown(acct(e.a)), tags: (e.tags ?? []).join(' ') }; });
  const has = (x: string, y?: string) => !y || same(x).includes(same(y));
  const rows = all.filter(x => (!q.from || x.date >= q.from) && (!q.to || x.date <= q.to) && has(`${x.name} ${x.folder} ${x.subfolder} ${x.tags}`, q.text) && (!q.folder || q.folder.split('>').some(f => f.trim() && [x.folder, x.subfolder].some(y => same(y) === same(shown(f.trim()))))) && has(x.pocket, q.pocket && shown(q.pocket)) && has(x.account, q.account && shown(q.account)) && x.amount >= (q.min ?? -Infinity)).sort((a, b) => b.date.localeCompare(a.date));
  const total = r2(sum(rows.map(x => x.amount))), most = Math.min(150, Math.max(1, q.limit ?? 40)), head = { total, count: rows.length, first: rows[rows.length - 1]?.date, last: rows[0]?.date };
  if (!q.group_by || q.group_by === 'none') return { ...head, rows: rows.slice(0, most).map(({ subfolder, tags, ...x }) => ({ ...x, folder: subfolder || x.folder, amount: r2(x.amount), ...(tags ? { tags } : {}) })), ...(rows.length > most ? { not_shown: rows.length - most } : {}) };
  const by = q.group_by, key = (x: typeof rows[number]) => (by === 'month' ? monthKey(x.date) : by === 'week' ? weekStart(x.date) : by === 'day' ? x.date : by === 'weekday' ? DAY_NAMES[weekdayOf(x.date)] : by === 'subfolder' ? x.subfolder || x.folder : String(x[by as 'name'] || '(none)'));
  const m = new Map<string, { total: number; count: number; name: string }>();
  for (const x of rows) { const k = key(x), at = m.get(same(k)) ?? { total: 0, count: 0, name: k }; at.total += x.amount; at.count++; m.set(same(k), at); }
  const timed = ['day', 'week', 'month'].includes(by), list = [...m.values()].sort((a, b) => (timed ? a.name.localeCompare(b.name) : b.total - a.total)).slice(timed ? -most : 0, timed ? undefined : most);
  return { ...head, table: { labels: list.map(x => x.name), total: list.map(x => r2(x.total)), count: list.map(x => x.count) }, ...(m.size > list.length ? { not_shown: m.size - list.length } : {}) };
}

interface Flow { amount: number; from_month: number; to_month?: number; every?: number }
export function project(p: { start: number; annual_rate: number; months: number; flows?: Flow[] }, today: string) {
  const n = Math.min(600, Math.max(1, Math.round(p.months))), i = (1 + p.annual_rate / 100) ** (1 / 12) - 1, balance = [p.start], put = [p.start], labels = [monthKey(today)]; let gained = 0, taken = 0, broke = 0;
  for (let k = 1; k <= n; k++) {
    const won = balance[k - 1] > 0 ? balance[k - 1] * i : 0, moved = (p.flows ?? []).filter(f => k >= f.from_month && k <= (f.to_month ?? n) && (k - f.from_month) % Math.max(1, Math.round(f.every ?? 1)) === 0).map(f => f.amount);
    gained += won; taken += sum(moved.filter(x => x < 0)); put.push(put[k - 1] + sum(moved)); balance.push(balance[k - 1] + won + sum(moved)); labels.push(monthKey(addMonthsISO(today.slice(0, 8) + '01', k)));
    if (!broke && balance[k] < -0.5) broke = k;
  }
  return { labels, balance: balance.map(r2), put_in: put.map(r2), interest: balance.map((b, k) => r2(b - put[k])), end: r2(balance[n]), total_interest: r2(gained), total_out: r2(-taken), runs_out: broke ? labels[broke] : undefined };
}
/** Long ones go to the AI thinned out; the whole thing stays here for the chart. */
const thin = (t: Record<string, (string | number)[]>) => { const n = t.labels.length, step = n <= 26 ? 1 : n <= 80 ? 3 : 12, on = (_: unknown, k: number) => k % step === 0 || k === n - 1; return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.filter(on)])); };

/** A chart's columns: thinned to what fits on a phone, the last one always there. */
function drawn(desk: Desk, x: { title: string; shape: Drawing['shape']; labels?: string[]; labels_from?: string; series: { name: string; values?: number[]; values_from?: string }[] }): string | undefined {
  const from = (ref?: string) => { const [t, c] = (ref ?? '').split('.'); return desk.tables[t]?.[c]; };
  let labels = (x.labels_from ? from(x.labels_from) : x.labels)?.map(String); const series = x.series.slice(0, 3).map(s => ({ name: s.name, values: (s.values_from ? from(s.values_from) : s.values)?.map(Number) }));
  if (!labels?.length || series.some(s => !s.values?.length)) return `Nothing to draw: check the refs. There are: ${Object.entries(desk.tables).map(([k, t]) => Object.keys(t).map(c => `${k}.${c}`).join(', ')).join(', ') || 'none yet'}.`;
  if (series.some(s => s.values!.length !== labels!.length || !s.values!.every(isFinite))) return 'Every series needs one number for each label.';
  const most = x.shape === 'line' ? 61 : x.shape === 'bars' ? 24 : 8, step = Math.ceil(labels.length / most), on = (_: unknown, k: number) => (labels!.length - 1 - k) % step === 0;
  if (x.shape === 'pie' && labels.length > most) return 'A pie takes up to 8 parts: group the small ones.';
  const full = series.map(s => ({ name: s.name, values: s.values!.filter(on) })); labels = labels.filter(on);
  desk.chart = { title: x.title, shape: x.shape, labels: labels.map(monthly), series: full };
}
let nameMonth = (m: string) => m;
/** The screen's own way of writing a month; set by agent.ts. */
export const setMonthName = (f: typeof nameMonth) => { nameMonth = f; };
const monthly = (l: string) => (/^\d{4}-\d{2}$/.test(l) ? nameMonth(l) : l);

/** In the folder the AI named, if it's one of theirs: written as the screens show it, whole or only its last part. */
export function fileIn(d: Data, x: Draft, said: string): Draft {
  const all = folderList(d), t = same(shown(said || '-')), f = all.find(k => same(shown(k)) === t) ?? all.find(k => same(shown(k.split('>').pop()!.trim())) === t);
  return x.cat || !f ? x : withFolder(d, x, f);
}

interface Item { name: string; amount: number; date?: string; folder?: string; account?: string; friend?: string; friend_paid?: boolean; share?: 'half' | 'all' }
function noted(desk: Desk, items: Item[]): string {
  const { d, today } = desk, ok = items.filter(x => x.amount > 0 && x.name); if (!ok.length) return 'Each one needs a name and an amount over 0.';
  const usual = acctsByUse(d, today)[0]?.id ?? '', known = new Set(desk.friends.map(p => same(p.name))), lost = ok.find(x => x.friend && ![...known].some(k => k === same(x.friend!) || k.split(' ')[0] === same(x.friend!).split(' ')[0]))?.friend;
  desk.drafts = ok.map(x => {
    const who = d.settings.simple || !x.friend ? undefined : desk.friends.find(p => same(p.name) === same(x.friend!)) ?? desk.friends.find(p => same(p.name).split(' ')[0] === same(x.friend!).split(' ')[0]) ?? { name: x.friend };
    const a = x.account ? d.accounts.find(y => !y.notMine && same(shown(y.name)).includes(same(shown(x.account!)))) : undefined, date = x.date && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date <= today ? x.date : today;
    const base: Draft = { p: '', a: a?.id ?? usual, paid: !!a, cat: '', sub: '', tags: [], amt: x.amount, name: x.name, date, who, theirs: !!who && !!x.friend_paid, share: who ? x.share ?? 'half' : 'none', sure: false };
    return fileIn(d, renamed(d, base, x.name), x.folder ?? '');
  });
  const lostOnes = desk.pending.filter(p => !ok.some(x => x.amount === p.amt || same(x.name) === same(p.name)));
  return `Shown to them to check and save: ${ok.length}.${lost ? ` ${lost} isn't a friend in the app yet; it will be written down as a debt with that name.` : ''} ${lostOnes.length ? ` This took the place of ${lostOnes.map(p => `${p.name} ${p.amt}`).join(', ')}, which you didn't send: unless they wanted that gone, call it again with all of them.` : ''} Say it in one short sentence, they aren't saved yet.`;
}

/** Runs one tool. Whatever goes wrong comes back as words, so the AI can put it right. */
export function useTool(desk: Desk, name: string, input: unknown): { text: string; bad?: boolean } {
  const x = (input ?? {}) as never, keep = (t: Record<string, (string | number)[]>) => { const ref = `r${++desk.n}`; desk.tables[ref] = t; return ref; };
  const say = (v: unknown) => ({ text: typeof v === 'string' ? v : JSON.stringify(v) });
  try {
    switch (name) {
      case 'overview': return say(overview(desk));
      case 'transactions': { const r = transactions(desk, x); return say('table' in r && r.table ? { ref: keep(r.table), ...r } : r); }
      case 'months': {
        const c = ctxAt(desk.today), n = Math.min(36, Math.max(1, Math.round((x as { count?: number }).count ?? 12))), list = monthsIn(desk.d, c, 0).slice(-n), flow = cashflow(desk.d, list), t = { labels: list, income: flow.map(f => r2(f.income)), spending: flow.map(f => r2(f.expenses)), fixed_bills_in_spending: list.map(m => split(desk.d, m).bills), everyday_spending: list.map(m => split(desk.d, m).everyday), net_worth: netWorthSeries(desk.d, list, c).map(r2) };
        return say({ ref: keep(t), note: 'The last month is not over yet. Income 0 means it was not written down, not that nothing came in: use the income in the overview. Fixed bills 0 means they were not written down that month either.', ...t });
      }
      case 'scheduled': {
        const to = String((x as { to?: string }).to ?? ''), last = addMonthsISO(desk.today, 24); if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to < desk.today) return { text: 'Give a day from today on, as YYYY-MM-DD.', bad: true };
        const end = to > last ? last : to, a = ahead(desk.d, desk.today, end), s = scheduled(desk, end), t = { labels: ['today', ...a.items.map(i => shortDate(i.date))], balance: [a.start, ...a.items.map(i => i.after)] };
        // Many months: month by month instead of one by one.
        if (a.items.length <= 60) return say({ ref: keep(t), ...s });
        const ms = [...new Set(a.items.map(i => monthKey(i.date)))], of = (m: string) => a.items.filter(i => monthKey(i.date) === m), by = { labels: ms, comes_in: ms.map(m => r2(sum(of(m).filter(i => i.kind === 'income').map(i => i.amt)))), goes_out: ms.map(m => r2(-sum(of(m).filter(i => i.cash < 0).map(i => i.cash)))), balance: ms.map(m => of(m)[of(m).length - 1].after) };
        return say({ ref: keep(by), ...s, in_order: undefined, ...by });
      }
      case 'calculate': return say((x as { expressions: string[] }).expressions.map(e => { try { return String(r2(calc(e))); } catch (err) { return (err as Error).message; } }).map((v, i) => `${i + 1}: ${v}`).join('\n'));
      case 'project': { const { labels, balance, put_in, interest, ...r } = project(x, desk.today), t = { labels, balance, put_in, interest }; return say({ ref: keep(t), ...r, ...thin(t) }); }
      case 'loan': {
        const q = x as { amount: number; annual_rate: number; months?: number; payment?: number }; if (!q.months && !q.payment) return { text: 'Give the number of months or the payment.', bad: true };
        const s = runSim({ kind: 'loan', start: q.amount, rate: q.annual_rate, each: q.months ? undefined : q.payment, months: q.months }); if (s.never) return say('With that payment it never ends: it only covers the interest, or less.');
        const t = { labels: s.balance.map((_, k) => monthKey(addMonthsISO(desk.today.slice(0, 8) + '01', k))), owed: s.balance.map(r2), paid: s.put.map(r2) }, paid = s.put[s.put.length - 1];
        return say({ ref: keep(t), payment: r2(s.each), months: s.months, total_paid: r2(paid), total_interest: r2(paid - q.amount), ...thin(t) });
      }
      case 'show_chart': { const wrong = drawn(desk, x); return wrong ? { text: wrong, bad: true } : say('It will be under your answer.'); }
      case 'earlier_chat': return say(desk.past || 'There is nothing before this.');
      case 'app_guide': return say(GUIDE.replace(/\[([^\]]+)\]/g, (_, l: string) => `"${tr(l)}"`) + (desk.d.settings.simple ? '\nThey use the SIMPLE mode: only expenses and a monthly limit, with two tabs, the first screen and a summary. Pockets, accounts, budget, calendar and friends appear when they change to detailed in the settings.' : ''));
      case 'note_expenses': return say(noted(desk, (x as { items: Item[] }).items));
    }
    return { text: `There is no tool called ${name}.`, bad: true };
  } catch (e) { return { text: `That didn't work: ${(e as Error).message}`, bad: true }; }
}
/** What goes under the words. */
export const deskCard = (k: Desk): Answer | undefined => (k.chart ? { ask: 'sim', line: '', chart: k.chart } : undefined);
