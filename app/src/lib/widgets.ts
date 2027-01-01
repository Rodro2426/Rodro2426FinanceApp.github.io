// What the iPhone's Home Screen widgets show (ios/HomeWidgets). The app writes every amount and works out every share
// here, with the same functions its own screens use, so a widget can never say something different from the app.
// `Snap` mirrors ios/HomeWidgets/Snap.swift: change both together.
import type { Account, Bill, Data, Expense } from './types';
import { addDays, addMonthsISO, ctxAt, daysBetween, daysInMonth, fmtDay, lastOfMonth, monthName, prevMonthKey, shortDate, weekPart, weekStart, type Ctx } from './dates';
import { catOf, chargeAccount, curInfo, curSymbol, dayStats, fmtRound, isMonthly, isHalf, isSpan, livePockets, liveStats, monthAhead, monthExpenses, myAccounts, myExpenses, roundAmt, weekShare, yearRate } from './derive';
import { billRows, startedBy } from './bills';
import { bandOf } from './band';
import { cardCycle, cashbackOn, cashbackPct } from './cards';
import { freeBal } from './boxes';
import { debtsOf } from './debts';
import { quickAccount } from './quickadd';
import { catHue } from './catHue';
import { oldBills, freeView, homeMode } from './free';
import { expenseCats, monthsIn, netWorthAt, netWorthSeries } from './reports';
import { groupValue, investmentsValue, netWorth } from './networth';
import { applyOccurrence, approxLocal, cardPayAmount, dueDate, isAuto, isCardPay, offIn, saidNo, runSchedule } from './schedule';
import { getLang, tr } from './i18n';
import { iso } from './dates';
import { hueOf } from './people';
import { STARS, moneyHidden } from './privacy';
import { STREAK_GOALS, bestStreak, sealedDays, spendDays } from './achievements';

type Tone = 'fine' | 'careful' | 'over';
interface Face { left: string; of: string; ratio: number; tone: Tone; note: string }
interface Bar { day: string; h: number; when: 'past' | 'today' | 'next'; over: boolean; amt: string }
interface PocketS { id: string; name: string; icon: string; hue: number; left: string; of: string; ratio: number; tone: Tone; today: string; ends: string }
interface BillS { id: string; name: string; amt: string; hue: number; icon: string; day: string; weekday: string; month: string; when: string; soon: boolean; late: boolean; auto: boolean; canPay: boolean }
interface Row { id: string; name: string; sub: string; amt: string; hue: number; icon: string }
export interface Snap {
  date: string; lang: 'en' | 'es'; hidden: boolean;
  safe: { title: string; day: Face; week: Face; month: Face; bars: Bar[]; line: number; verdict: string };
  pockets: PocketS[];
  bills: { left: string; paid: number; paidCount: number; count: number; rows: BillS[]; month: { name: string; first: number; days: number; today: number; marks: { day: number; hue: number; paid: boolean; pay: boolean }[] } };
  quick: { often: { id: string; name: string; amt: string; hue: number; icon: string }[]; last: Row[]; symbol: string; group: string; dec: string; cents: boolean };
  pay: { days: number; total: number; on: string; name: string; amt: string; perDay: string; left: string; real: number[]; even: number[]; tone: Tone; note: string; before: string; from: string; marks: { at: number; hue: number }[]; rows: BillS[] };
  cards: { id: string; name: string; hue: number; pay: string; due: string; dueIn: string; soon: boolean; late: boolean; clear: boolean; owes: string; later: string; used: number; free: string; from: string; to: string; at: number }[];
  goals: { id: string; name: string; icon: string; hue: number; saved: string; target: string; left: string; ratio: number; month: string; when: string; step: string }[];
  people: { owed: string; owe: string; net: string; share: number; rows: { id: string; name: string; hue: number; amt: string; mine: boolean; size: number; note: string }[] };
  worth: { total: string; change: string; up: boolean; line: number[]; labels: string[]; have: string; owe: string; share: number; rows: Row[]; parts: { name: string; share: number; hue: number }[] };
  spend: { month: string; total: string; cats: { id: string; name: string; icon: string; hue: number; amt: string; share: number; pct: string; change: string; less: boolean }[]; than: string; less: boolean; heat: number[]; first: number; today: number };
  /** The last marked day and how many in a row end on it: a widget adds the days marked on it since (Streak in Snap.swift). */
  streak: { last: string; run: number; best: number; zero: boolean; week: { date: string; day: string }[]; marked: string[]; month: { name: string; key: string; first: number; days: number; today: number }; goals: number[] };
}
/** Someone you share money with: + they owe you, − you owe them (lib/people.ts adds up debts and trips). */
export interface Owes { key: string; name: string; net: number; note?: string }

const clamp = (n: number) => (isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
/** Four decimals are plenty for a bar, and keep the file small. */
const r4 = (n: number) => Math.round(clamp(n) * 1e4) / 1e4;
const toneOf = (ratio: number, left: number): Tone => ({ green: 'fine', yellow: 'careful', red: 'over' } as const)[bandOf(ratio, left)];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The built-in folders wear a letter in the app; at a widget's size an icon says it faster. */
const FOLDER_ICONS: Record<string, string> = { Groceries: 'pk:cart', 'Food & dining': 'pk:plate', Transport: 'pk:bus', Entertainment: 'pk:ticket', 'Personal care': 'pk:bottle', Health: 'pk:pill', Home: 'pk:home', Shopping: 'pk:shirt', Education: 'pk:book', Pets: 'pk:paw', Travel: 'pk:plane', Financial: 'pk:receipt', Other: 'pk:tag' };
const letter = (s: string) => tr(s.trim()).charAt(0).toUpperCase() || '·';
const catIconOf = (d: Data, name: string) => d.cats.find(k => k.name === name)?.icon ?? FOLDER_ICONS[name] ?? letter(name);

/** The widgets for one day. `hide` writes every amount as dots (the eye, or the lock). */
export function buildSnap(d: Data, today: string, people: Owes[] = [], hide = moneyHidden()): Snap {
  const c = ctxAt(today), lang = getLang(), t = (en: string, es: string) => (lang === 'es' ? es : en);
  const m = (n: number) => (hide ? (n < 0 ? '−' : '') + curSymbol() + STARS : fmtRound(Math.abs(n) < 0.005 ? 0 : n));
  const when = (date: string) => { const n = daysBetween(today, date); return n < 0 ? t(n === -1 ? 'yesterday' : `${-n} days late`, n === -1 ? 'era ayer' : `hace ${-n} días`) : n === 0 ? t('today', 'hoy') : n === 1 ? t('tomorrow', 'mañana') : t(`in ${n} days`, `en ${n} días`); };
  const weekday = (date: string) => fmtDay(date, { weekday: 'short' }).replace('.', '');
  const monthShort = (date: string) => fmtDay(date, { month: 'short' }).replace('.', '');

  /* 1. Safe to spend: the same three numbers as Home. */
  const all = liveStats(d, c), days = all.map(p => dayStats(d, p.id, c, p)), mode = homeMode(d, c);
  // With no budget to divide by, Home calls today and this week fine until something is spent (`none` = 1), and the month not (0).
  const face = (left: number, of: number, spent: number, note: string, none = 1): Face => { const ratio = of > 0 ? left / of : spent > 0 && none ? -1 : none; return { left: m(left), of: m(of), ratio: r4(ratio), tone: toneOf(ratio, left), note }; };
  const add = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
  let safe: Pick<Snap['safe'], 'title' | 'day' | 'week' | 'month'>;
  // What makes up the week: each budget, the days of this week it covers, and what it counts as spent.
  let lines: { budget: number; from: string; to: string; mine: (e: Expense) => boolean }[];
  const [w0, w1] = weekPart(today);
  if (mode === 'pockets') {
    const shares = all.map(x => weekShare(d, x.id, c, x)), months = all.map(p => monthAhead(d, p.id, c));
    const db = add(days.filter(x => x.active), x => x.allowance), dl = add(days, x => x.left);
    const wb = add(shares, x => x.budget), wl = add(shares, x => x.left), mb = add(months, x => x.budget), ml = add(months, x => x.left);
    // A quincena that starts or ends inside the week only has money for its own days of it.
    lines = all.map((p, i) => { const span = isSpan(d.pockets.find(x => x.id === p.id)); return { budget: shares[i].budget, from: span && p.from > w0 ? p.from : w0, to: span && p.to < w1 ? p.to : w1, mine: (e: Expense) => e.p === p.id }; });
    safe = { title: t('Safe to spend', 'Puedes gastar'), day: face(dl, db, add(days, x => x.spentToday), days.some(x => x.active) ? t(`of ${m(db)} for today`, `de ${m(db)} para hoy`) : t('Not a spending day', 'Hoy no es día de gasto')),
      week: face(wl, wb, add(shares, x => x.spent), t(`of ${m(wb)}`, `de ${m(wb)}`)), month: face(ml, mb, 0, t(`of ${m(mb)}`, `de ${m(mb)}`), 0) };
  } else {
    const v = freeView(d, c); lines = [{ budget: v.week.budget, from: v.week.from, to: v.week.to, mine: () => true }];
    safe = { title: v.kind === 'trip' ? t('For your vacation', 'Para tus vacaciones') : t('Safe to spend', 'Puedes gastar'), day: face(v.today.left, v.today.budget, v.today.spent, t(`of ${m(v.today.budget)} for today`, `de ${m(v.today.budget)} para hoy`)),
      week: face(v.week.left, v.week.budget, v.week.spent, t(`of ${m(v.week.budget)}`, `de ${m(v.week.budget)}`)), month: face(v.left, v.budget, v.spent, t(`of ${m(v.budget)}`, `de ${m(v.budget)}`), 0) };
  }
  // The week's bars count what Home counts: with pockets, what came out of them; without, everything but scheduled bills.
  const billIds = new Set(d.bills.map(b => b.id)), live = new Set(livePockets(d).map(p => p.id));
  const counts = (e: Expense) => (mode === 'pockets' ? live.has(e.p) : !(e.ruleId && billIds.has(e.ruleId)));
  const mine = myExpenses(d), free = mine.filter(counts), spentOn = (date: string, xs = free) => add(xs.filter(e => e.date === date), e => e.amt);
  const ws = weekStart(today), perDayOn = (date: string) => Math.max(0, add(lines.filter(l => date >= l.from && date <= l.to), l => l.budget / (daysBetween(l.from, l.to) + 1))), perDay = perDayOn(today);
  const wk = Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map(date => ({ date, spent: Math.max(0, spentOn(date)) }));
  const top = Math.max(perDay * 1.6, ...wk.map(x => x.spent), 1), letters = lang === 'es' ? 'LMMJVSD' : 'MTWTFSS';
  const bars: Bar[] = wk.map((x, i) => ({ day: letters[i], h: r4(x.spent / top), when: x.date < today ? 'past' : x.date === today ? 'today' : 'next', over: perDayOn(x.date) > 0 && x.spent > perDayOn(x.date) * 1.005, amt: m(x.spent) }));
  const soFar = wk.filter(x => x.date >= w0 && x.date <= today);
  const gap = add(soFar, x => perDayOn(x.date)) - add(lines, l => Math.max(0, add(free.filter(e => l.mine(e) && e.date >= l.from && e.date >= w0 && e.date <= l.to && e.date <= today), e => e.amt)));
  const verdict = perDay <= 0 ? '' : Math.abs(gap) < perDay * 0.05 ? t('This week you are right on track', 'Esta semana vas justo a tu ritmo') : gap > 0 ? t(`This week you're ${m(gap)} under`, `Esta semana vas ${m(gap)} por debajo`) : t(`This week you're ${m(-gap)} over`, `Esta semana vas ${m(-gap)} por encima`);

  /* 2. Pockets, in the order you keep them. */
  const pockets: PocketS[] = all.slice(0, 8).map((p, i) => {
    const raw = d.pockets.find(x => x.id === p.id)!, ratio = p.budget > 0 ? p.left / p.budget : p.left < 0 ? -1 : 0;
    return { id: p.id, name: tr(raw.name), icon: raw.emoji || letter(raw.name), hue: raw.hue, left: m(p.left), of: m(p.budget), ratio: r4(ratio), tone: toneOf(ratio, p.left),
      today: days[i].active ? t(`today ${m(days[i].left)}`, `hoy ${m(days[i].left)}`) : t('not today', 'hoy no'),
      ends: isMonthly(raw) ? t('this month', 'este mes') : isHalf(raw) ? t(`until ${shortDate(p.to)}`, `hasta el ${shortDate(p.to)}`) : t('this week', 'esta semana') };
  });

  /* 3. Bills: this month's still to pay, then next month's first ones, so the end of the month isn't empty. */
  const nextFirst = addDays(lastOfMonth(today), 1), nc = ctxAt(nextFirst);
  const rowsNow = billRows(d, c, false, true).filter(b => !b.others && startedBy(b)), open = rowsNow.filter(b => !b.paid).sort((a, b) => a.inDays - b.inDays);
  const rowsNext = billRows(d, nc, false, true).filter(b => !b.others && !b.paid && startedBy(b)).sort((a, b) => a.due.localeCompare(b.due));
  const amtOf = (b: Bill, date: string) => Math.max(0, isCardPay(b) ? cardPayAmount(d, b, today) : approxLocal(d, b, date.slice(0, 7)));
  // A card's minimum payment reads like Home's "Coming up": the whole statement, even if the paying account holds less.
  const shownAmt = (b: Bill, date: string) => (isCardPay(b) && b.payMode !== 'fixed' ? Math.round(cardPayAmount({ ...d, accounts: d.accounts.map(x => (x.id === b.acct ? { ...x, bal: Infinity } : x)) }, b, today)) : amtOf(b, date));
  // A paid one counts what was really charged (a card's statement is $0 once paid).
  const paidAmt = (b: Bill & { due: string }) => { const xs = isCardPay(b) ? d.payments.filter(p => p.ruleId === b.id && p.ruleMonth === c.month) : myExpenses(d).filter(e => e.ruleId === b.id && e.ruleMonth === c.month); return xs.length ? add<{ amt: number }>(xs, x => x.amt) : amtOf(b, b.due); };
  const billS = (b: Bill, due: string): BillS => { const n = daysBetween(today, due), auto = isAuto(b, d), icon = b.kind === 'CardPayment' ? 'pk:card' : b.cat ? catIconOf(d, b.cat) : 'pk:receipt';
    return { id: b.id, name: tr(b.name), amt: m(shownAmt(b, due)), hue: b.hue, icon, day: String(Number(due.slice(8))), weekday: weekday(due), month: monthShort(due), when: when(due), soon: n >= 0 && n <= 3, late: n < 0, auto, canPay: !auto && due.slice(0, 7) === c.month }; };
  const rows = [...open.map(b => billS(b, b.due)), ...rowsNext.map(b => billS(b, b.due))].slice(0, 6);
  const toPay = add(open, b => amtOf(b, b.due)), done = add(rowsNow.filter(b => b.paid), paidAmt);
  const incomes = d.bills.filter(b => b.kind === 'Income');
  const marks = [...rowsNow.map(b => ({ day: Number(b.due.slice(8)), hue: b.hue, paid: b.paid, pay: false })), ...incomes.filter(b => !saidNo(b, c.month) && !offIn(b, c.month) && (!b.start || dueDate(b, c.month) >= b.start)).map(b => ({ day: Number(dueDate(b, c.month).slice(8)), hue: b.hue, paid: false, pay: true }))]
    // One mark a day: what's still to pay first, then a payday, then what's paid.
    .sort((a, b) => a.day - b.day || Number(a.paid) - Number(b.paid) || Number(a.pay) - Number(b.pay)).filter((x, i, xs) => !i || xs[i - 1].day !== x.day);
  const bills: Snap['bills'] = { left: m(toPay), paid: r4(toPay + done > 0 ? done / (toPay + done) : 0), paidCount: rowsNow.filter(b => b.paid).length, count: rowsNow.length, rows,
    month: { name: cap(monthName(c.month)), first: mondayIndex(c.month + '-01'), days: daysInMonth(c.month), today: Number(today.slice(8)), marks } };

  /* 4. Write it down: what you buy again and again, and the last few. */
  const info = curInfo();
  const often = usual(d, today).slice(0, 6).map(e => ({ id: e.id, name: tr(e.note || catOf(e)[1] || catOf(e)[0]), amt: m(e.amt), hue: pocketHue(d, e), icon: pocketIcon(d, e) }));
  const last: Row[] = [...mine].filter(e => e.date <= today && !isAdjust(e) && !(e.ruleId && billIds.has(e.ruleId))).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts).slice(0, 3)
    .map(e => ({ id: e.id, name: tr(e.note || catOf(e)[0]), sub: `${tr(d.pockets.find(p => p.id === e.p)?.name ?? catOf(e)[0])} · ${daysBetween(e.date, today) < 2 ? (e.date === today ? t('today', 'hoy') : t('yesterday', 'ayer')) : shortDate(e.date)}`, amt: m(e.amt), hue: pocketHue(d, e), icon: pocketIcon(d, e) }));

  return {
    date: today, lang, hidden: hide, safe: { ...safe, bars, line: r4(perDay / top), verdict }, pockets, bills,
    quick: { often, last, symbol: info.symbol, group: info.group, dec: info.dec, cents: info.decimals > 0 },
    pay: payday(d, c, m, t, billS, [...oldBills(d, c), ...open.map(b => ({ b: b as Bill, due: b.due })), ...rowsNext.map(b => ({ b: b as Bill, due: b.due }))]),
    cards: cards(d, today, m, t, when),
    goals: [...d.goals].sort((a, b) => Number(a.saved >= a.target) - Number(b.saved >= b.target)).slice(0, 3).map(g => {
      const rem = Math.max(0, g.target - g.saved), n = Math.max(1, g.months), each = m(rem / n), done = rem <= 0;
      return { id: g.id, name: tr(g.name), icon: 'pk:target', hue: g.hue, saved: m(g.saved), target: m(g.target), left: m(rem), ratio: r4(g.target > 0 ? g.saved / g.target : 0),
        month: done ? t('You made it. Well done!', '¡Lo lograste!') : t(`${each} a month and you're there in ${n === 1 ? '1 month' : `${n} months`}`, `Con ${each} al mes llegas en ${n === 1 ? '1 mes' : `${n} meses`}`),
        when: done ? t('Done', 'Lista') : t(`${n === 1 ? '1 month' : `${n} months`} to go`, `${n === 1 ? 'falta 1 mes' : `faltan ${n} meses`}`), step: t('Save', 'Guardar') };
    }),
    people: friends(people, m),
    worth: worth(d, c, m, t),
    spend: spend(d, c, m, t),
    streak: streak(d, today)
  };
}

const mondayIndex = (date: string) => daysBetween(weekStart(date), date);
const pocketOf = (d: Data, e: Expense) => d.pockets.find(p => p.id === e.p);
const pocketHue = (d: Data, e: Expense) => pocketOf(d, e)?.hue ?? catHue(catOf(e)[0]);
const pocketIcon = (d: Data, e: Expense) => { const p = pocketOf(d, e); return p ? p.emoji || letter(p.name) : catIconOf(d, catOf(e)[0]); };

/** A balance typed by hand (lib/adjust.ts) isn't a purchase. */
const isAdjust = (e: Expense) => e.sub === 'Balance adjustment';

/**
 * What you buy again and again: the same note from the same pocket, twice or more in the last 60 days, most often first.
 * Each comes as its latest purchase (that amount, that account), which is what one touch repeats.
 */
export function usual(d: Data, today: string): Expense[] {
  const shared = new Set(debtsOf(d).flatMap(x => [x.exp, ...x.pays.map(p => p.lost)]));
  const from = addDays(today, -60), bills = new Set(d.bills.map(b => b.id)), seen = new Map<string, { e: Expense; n: number }>();
  for (const e of [...myExpenses(d)].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts)) {
    // A purchase shared with friends can't be repeated by one touch: it would save your part and nobody's debt.
    if (e.date < from || e.date > today || e.split || shared.has(e.id) || isAdjust(e) || !(e.amt > 0) || !e.note.trim() || (e.ruleId && bills.has(e.ruleId))) continue;
    const k = `${e.note.trim().toLowerCase()}|${e.p}`, x = seen.get(k);
    if (x) x.n++; else seen.set(k, { e, n: 1 });
  }
  return [...seen.values()].filter(x => x.n > 1).sort((a, b) => b.n - a.n || b.e.ts - a.e.ts).map(x => x.e);
}

type M = (n: number) => string;
type T = (en: string, es: string) => string;

/** From the last payday to the next one: what you can use until then, and how it has gone. */
function payday(d: Data, c: Ctx, m: M, t: T, billS: (b: Bill, due: string) => BillS, ahead: { b: Bill; due: string }[]): Snap['pay'] {
  // Pay into an account that isn't yours never reaches you.
  const today = c.today, dates = d.bills.filter(b => b.kind === 'Income' && !d.accounts.some(a => a.id === b.acct && a.notMine)).flatMap(b => [-1, 0, 1, 2].map(k => { const mo = addMonthsISO(c.month + '-01', k).slice(0, 7); return { b, mo, date: dueDate(b, mo) }; })).filter(x => !saidNo(x.b, x.mo) && !offIn(x.b, x.mo)).sort((a, b) => a.date.localeCompare(b.date));
  // A salary that already came (paid early) isn't the next one.
  const next = dates.find(x => x.date > today && !x.b.paidMonths.includes(x.mo) && (!x.b.start || x.date >= x.b.start));
  const none: Snap['pay'] = { days: 0, total: 0, on: '', name: '', amt: m(0), perDay: m(0), left: m(0), real: [], even: [1, 0], tone: 'fine', note: '', before: m(0), from: '', marks: [], rows: [] };
  if (!next) return none;
  const prev = [...dates].reverse().find(x => x.date <= today)?.date ?? addDays(next.date, -30);
  const days = daysBetween(today, next.date), total = daysBetween(prev, next.date), out = ahead.filter(x => x.due < next.date);
  // The month's summary (lib/free.ts) without the vacation, less what's still to be paid before payday instead of all the month's bills.
  const parts = freeView({ ...d, settings: { ...d.settings, vacation: undefined } }, c).parts.filter(p => p.on);
  const have = parts.filter(p => p.kind === 'acct' || p.kind === 'goal' || p.kind === 'iowe' || (p.kind === 'card' && (!p.due || p.due < next.date))).reduce((a, p) => a + p.amt, 0);
  // A scheduled card payment is the card's own line already.
  // Like the summary: what a goal saved for a bill is already set aside (the 'goal' lines), and a line switched off doesn't count.
  const goes = out.filter(x => x.b.kind !== 'CardPayment'), off = new Set(d.settings.freeOff ?? []), saved = new Map(d.goals.filter(g => g.bill).map(g => [g.bill!, Math.max(0, g.saved)]));
  const bills = goes.filter(x => !off.has('bill:' + x.b.id + (x.due.slice(0, 7) < c.month ? ':' + x.due.slice(0, 7) : ''))).reduce((a, x) => { const amt = Math.max(0, approxLocal(d, x.b, x.due.slice(0, 7))), use = Math.min(amt, saved.get(x.b.id) ?? 0); if (use) saved.set(x.b.id, saved.get(x.b.id)! - use); return a + amt - use; }, 0), left = have - bills;
  const ids = new Set(d.bills.map(b => b.id)), spent = myExpenses(d).filter(e => !(e.ruleId && ids.has(e.ruleId)) && e.date >= prev && e.date <= today);
  const start = Math.max(left, 0) + Math.max(0, spent.reduce((a, e) => a + e.amt, 0)), gone = daysBetween(prev, today);
  const real = Array.from({ length: gone + 1 }, (_, i) => { const day = addDays(prev, i); return r4(start > 0 ? (left + spent.filter(e => e.date > day).reduce((a, e) => a + e.amt, 0)) / start : 0); });
  const pace = real[real.length - 1] - (1 - gone / total), tone: Tone = left < -0.004 ? 'over' : pace < -0.08 ? 'careful' : 'fine';
  return { days, total, on: `${fmtDay(next.date, { weekday: 'short' }).replace('.', '')} ${shortDate(next.date)}`, name: tr(next.b.name), amt: m(approxLocal(d, next.b, next.mo)), perDay: m(Math.max(0, left) / Math.max(1, days)), left: m(left), real, even: [1, 0], tone,
    note: left < -0.004 ? t(`You're ${m(-left)} short of payday.`, `Te faltan ${m(-left)} para llegar.`) : t('Spend that each day and you get there.', 'Si gastas eso cada día, llegas justo.'),
    before: m(bills), from: shortDate(prev), marks: goes.filter(x => x.due > today).map(x => ({ at: r4(daysBetween(prev, x.due) / total), hue: x.b.hue })), rows: goes.slice(0, 4).map(x => billS(x.b, x.due)) };
}

/** Your credit cards: the ones to pay first, soonest first, then the clear ones. */
function cards(d: Data, today: string, m: M, t: T, when: (date: string) => string): Snap['cards'] {
  return myAccounts(d).filter(a => a.type === 'card').map(a => ({ a, y: cardCycle(d, a, today) }))
    .sort((p, q) => Number(p.y.statement <= 0.004) - Number(q.y.statement <= 0.004) || (p.y.due ?? '9999').localeCompare(q.y.due ?? '9999')).slice(0, 3)
    .map(({ a, y }) => {
      const clear = y.statement <= 0.004, n = y.due ? daysBetween(today, y.due) : 99, late = !clear && (y.overdue || n < 0), to = clear ? y.nextCut : y.due, span = y.lastCut && to ? daysBetween(y.lastCut, to) : 0;
      const limit = a.limit ?? 0, room = Math.max(0, limit - Math.max(0, a.bal));
      return { id: a.id, name: tr(a.name), hue: a.hue, pay: m(Math.max(0, y.statement)), clear, late, soon: !clear && !late && n <= 3, owes: m(a.bal), later: m(Math.max(0, y.later)),
        due: clear || !y.due ? '' : late ? t(`it was due ${shortDate(y.due)}`, `era para el ${shortDate(y.due)}`) : t(`before ${shortDate(y.due)}`, `antes del ${shortDate(y.due)}`),
        dueIn: clear ? t('up to date', 'al día') : y.due ? when(y.due) : t('no date', 'sin fecha'),
        used: r4(limit > 0 ? a.bal / limit : 0), free: limit > 0 ? t(`${m(room)} free`, `${m(room)} libres`) : '',
        from: y.lastCut ? t(`Closed ${shortDate(y.lastCut)}`, `Cortó el ${shortDate(y.lastCut)}`) : '',
        to: !to ? '' : clear ? t(`Closes ${shortDate(to)}`, `Corta el ${shortDate(to)}`) : t(`Pay by ${shortDate(to)}`, `Paga antes del ${shortDate(to)}`),
        at: r4(late ? 1 : span > 0 ? daysBetween(y.lastCut!, today) / span : 0) };
    });
}

function friends(people: Owes[], m: M): Snap['people'] {
  const rows = people.filter(p => Math.abs(p.net) > 0.009).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  const owed = rows.filter(p => p.net > 0).reduce((a, p) => a + p.net, 0), owe = -rows.filter(p => p.net < 0).reduce((a, p) => a + p.net, 0), top = Math.abs(rows[0]?.net ?? 1);
  return { owed: m(owed), owe: m(owe), net: m(owed - owe), share: r4(owed + owe > 0 ? owed / (owed + owe) : 0),
    rows: rows.slice(0, 6).map(p => ({ id: p.key, name: p.name, hue: hueOf(p.name), amt: m(Math.abs(p.net)), mine: p.net > 0, size: r4(Math.abs(p.net) / top), note: p.note ?? '' })) };
}

/** Everything you have less what you owe, month by month, and where it is. */
function worth(d: Data, c: Ctx, m: M, t: T): Snap['worth'] {
  const w = netWorth(d), months = Array.from({ length: 6 }, (_, i) => addMonthsISO(c.month + '-01', i - 5).slice(0, 7));
  const first = [...d.expenses, ...d.incomes, ...d.payments].reduce((a, x) => (x.date < a ? x.date : a), c.today).slice(0, 7), used = months.filter(x => x >= first);
  const at = used.map(x => (x === c.month ? w.total : netWorthAt(d, lastOfMonth(x + '-01')))), lo = Math.min(...at), hi = Math.max(...at);
  // "Up this month" as Home's net worth box works it out.
  const series = netWorthSeries(d, monthsIn(d, c, 6), c), change = series[series.length - 1] - series[series.length - 2];
  const mine = myAccounts(d).filter(a => a.type !== 'card' && Math.abs(a.bal) > 0.004), inv = investmentsValue(d).total, sum = (k: string) => mine.filter(a => a.type === k).reduce((a, x) => a + Math.max(0, x.bal), 0);
  const things = (d.groups ?? []).filter(g => g.inNetWorth).reduce((a, g) => a + Math.max(0, groupValue(g)), 0) + w.homes;
  const parts = ([[t('Savings', 'Ahorros'), sum('savings'), 300], [t('Bank', 'Banco'), sum('bank'), 80], [t('Investments', 'Inversiones'), w.includeInvestments ? inv : 0, 195], [t('Cash', 'Efectivo'), sum('cash'), 150], [t('Other', 'Otros'), things, 25]] as [string, number, number][]).filter(p => p[1] > 0.004), whole = parts.reduce((a, p) => a + p[1], 0);
  const kind = { savings: t('Savings', 'Ahorros'), bank: t('Bank', 'Banco'), cash: t('Cash', 'Efectivo') } as Record<string, string>, icon = { savings: 'pk:sprout', bank: 'pk:bank', cash: 'pk:money' } as Record<string, string>;
  const shownIn = (a: Account) => freeBal(d, a), listed = mine.filter(a => !(a.box && a.bal > 0.004 && shownIn(a) <= 0.004));
  const rows = [...listed.map(a => ({ v: shownIn(a), r: { id: a.id, name: tr(a.name), sub: a.rate ? `${kind[a.type]} · ${yearRate(a.rate)}` : kind[a.type], amt: m(shownIn(a)), hue: a.hue, icon: icon[a.type] } })), ...(inv > 0.004 && w.includeInvestments ? [{ v: inv, r: { id: 'investments', name: t('Investments', 'Inversiones'), sub: '', amt: m(inv), hue: 195, icon: 'pk:chart' } }] : [])]
    .sort((a, b) => b.v - a.v).slice(0, 5).map(x => x.r);
  return { total: m(w.total), change: Math.abs(change) < 0.5 ? '' : t(`${m(Math.abs(change))} this month`, `${m(Math.abs(change))} este mes`), up: change >= 0,
    line: at.map(v => r4(hi > lo ? (v - lo) / (hi - lo) : 0.5)), labels: used.map(x => fmtDay(x + '-15', { month: 'short' }).replace('.', '')),
    have: m(w.accounts), owe: m(w.debts), share: r4(w.assets + w.debts > 0 ? w.assets / (w.assets + w.debts) : 0), rows, parts: parts.map(([name, v, hue]) => ({ name, share: r4(v / whole), hue })) };
}

/** The month by folder, each against the same days of last month, and how heavy each day was. */
function spend(d: Data, c: Ctx, m: M, t: T): Snap['spend'] {
  const prev = prevMonthKey(c.month), day = Math.min(Number(c.today.slice(8)), daysInMonth(prev)), mine = myExpenses(d);
  // The month's total is Home's "Spent in": the whole month. Against last month it's so far against the same days.
  const now = monthExpenses(d, c), before = mine.filter(e => e.date >= prev + '-01' && e.date <= `${prev}-${String(day).padStart(2, '0')}`);
  const cats = expenseCats({ ...d, expenses: now }, c, 'month').filter(x => x.sum > 0.004), total = cats.reduce((a, x) => a + x.sum, 0), was = before.reduce((a, e) => a + e.amt, 0), soFar = now.filter(e => e.date <= c.today).reduce((a, e) => a + e.amt, 0);
  // The smallest folders go together under "Other", with the real "Other" folder if there is one.
  const big = cats.filter(x => x.name !== 'Other').slice(0, 6), rest = cats.filter(x => !big.includes(x));
  const shown = cats.length > 7 ? [...big.map(x => ({ ...x, of: [x.name] })), { name: 'Other', sum: rest.reduce((a, x) => a + x.sum, 0), of: rest.map(x => x.name) }] : cats.map(x => ({ ...x, of: [x.name] }));
  const diff = was > 0 ? Math.round(((soFar - was) / was) * 100) : 0, n = daysInMonth(c.month);
  const heat = Array.from({ length: n }, (_, i) => Math.max(0, now.filter(e => Number(e.date.slice(8)) === i + 1).reduce((a, e) => a + e.amt, 0))), top = Math.max(...heat, 1);
  return { month: monthName(c.month), total: m(total),
    cats: shown.map(x => { const sumOf = (es: Expense[]) => es.filter(e => x.of.includes(catOf(e)[0])).reduce((a, e) => a + e.amt, 0), b = sumOf(before), p = b > 0 ? Math.round(((sumOf(now.filter(e => e.date <= c.today)) - b) / b) * 100) : 0;
      return { id: x.name, name: tr(x.name), icon: catIconOf(d, x.name), hue: catHue(x.name), amt: m(x.sum), share: r4(x.sum / total), pct: `${Math.round((x.sum / total) * 100)}%`, change: b > 0 && p && Math.abs(p) <= 300 ? `${p > 0 ? '+' : '−'}${Math.abs(p)}%` : '', less: p <= 0 }; }),
    than: diff && Math.abs(diff) <= 300 ? diff < 0 ? t(`${-diff}% less than in ${monthName(prev)}`, `${-diff}% menos que en ${monthName(prev)}`) : t(`${diff}% more than in ${monthName(prev)}`, `${diff}% más que en ${monthName(prev)}`) : '', less: diff <= 0,
    // The square root keeps rent day from washing out every other day.
    heat: heat.map(v => r4(Math.sqrt(v / top))), first: mondayIndex(c.month + '-01'), today: Number(c.today.slice(8)) };
}

/** The streak of the Calendar (lib/achievements.ts): a day counts when something was noted that same day, or it was marked as nothing spent. */
function streak(d: Data, today: string): Snap['streak'] {
  const s = sealedDays(d), week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)), mo = today.slice(0, 7), first = mo + '-01', from = week[0] < first ? week[0] : first;
  const marked = [...s].filter(x => x <= today).sort(), last = marked[marked.length - 1] ?? '';
  let run = 0;
  for (let day = last; day && s.has(day); day = addDays(day, -1)) run++;
  return { last, run, best: bestStreak(d, today), zero: !s.has(today) && !spendDays(d).has(today),
    week: week.map(date => ({ date, day: (getLang() === 'es' ? 'LMMJVSD' : 'MTWTFSS')[mondayIndex(date)] })), marked: marked.filter(x => x >= from),
    month: { name: cap(monthName(mo)), key: mo, first: mondayIndex(first), days: daysInMonth(mo), today: Number(today.slice(8)) }, goals: STREAK_GOALS };
}

/** Today and the six days after it, so the widgets are right each morning even if Pockets isn't opened. */
export const buildSnaps = (d: Data, today: string, people: Owes[] = [], hide = moneyHidden()) => Array.from({ length: 7 }, (_, i) => {
  const day = addDays(today, i);
  // A later day has had its automatic payments and pay by then, as the app will when it's opened that morning.
  // The streak looks at what's really noted: a payment that hasn't happened yet marks no day.
  return i ? { ...buildSnap({ ...d, ...runSchedule(d, day) }, day, people, hide), streak: streak(d, day) } : buildSnap(d, day, people, hide);
});

/** Something touched on a widget, waiting for the app (ios/HomeWidgets/Store.swift). */
export interface Left { id: string; kind: 'expense' | 'often' | 'paid' | 'zero' | string; amt?: number; pocket?: string; ref?: string; ts: number }

/**
 * Saves what was touched on the widgets, each exactly once: an amount typed on the keypad, a usual expense repeated, or
 * a bill marked as paid, or a day marked as nothing spent. Anything that no longer exists (a deleted pocket, a bill already paid) is left out quietly.
 */
export function applyLeft(d0: Data, items: Left[]): { patch: Partial<Data> | null; added: number } {
  let d = d0, added = 0;
  for (const x of [...items].sort((a, b) => a.ts - b.ts)) {
    const id = `ew-${x.id}`, date = iso(new Date(x.ts));
    if (x.kind === 'paid') {
      const b = d.bills.find(y => y.id === x.ref), mo = date.slice(0, 7);
      if (b && !b.paidMonths.includes(mo)) {
        // As "Did you pay it?" does: booked on its own day (or today if that's earlier), and its question goes away.
        const due = dueDate(b, mo);
        d = { ...d, ...applyOccurrence(d, b, mo, due < date ? due : date) };
        d = { ...d, notifications: d.notifications.some(n => n.bill === b.id && !n.dismissed) ? d.notifications.map(n => (n.bill === b.id ? { ...n, read: true, dismissed: true } : n)) : d.notifications };
        added++;
      }
      continue;
    }
    if (x.kind === 'zero') {
      if (!spendDays(d).has(date) && !sealedDays(d).has(date)) { d = { ...d, zeroDays: [...(d.zeroDays ?? []), date].sort() }; added++; }
      continue;
    }
    if (d.expenses.some(e => e.id === id)) continue;
    // Never copied from a bill, a split part, a balance adjustment or someone else's account.
    const by = myExpenses(d).filter(e => !e.ruleId && !e.split && !isAdjust(e)).sort((a, b) => b.ts - a.ts);
    // A usual one repeats its last purchase; a typed one takes the account and folder last used in that pocket.
    const like = x.kind === 'often' ? d.expenses.find(e => e.id === x.ref) : by.find(e => e.p === x.pocket) ?? by[0];
    const typed = x.kind === 'often' ? like?.amt ?? 0 : roundAmt(Number(x.amt));
    if (!(typed > 0) || (x.kind !== 'often' && x.kind !== 'expense')) continue;
    const p = x.kind === 'often' ? like!.p : d.pockets.some(y => y.id === x.pocket) ? x.pocket! : '', a = like && (d.accounts.some(y => y.id === like.a) || (x.kind === 'often' && !like.a)) ? like.a : quickAccount(d);
    // A card that always gives cashback takes it off, as adding the expense in the app does. A repeat keeps its own.
    const card = d.accounts.find(y => y.id === a), cb = x.kind === 'often' ? like!.cb ?? 0 : card?.cashback?.all && cashbackPct(card) > 0 ? cashbackOn(typed, cashbackPct(card)) : 0;
    const amt = x.kind === 'often' ? typed : typed - cb;
    const [cat, sub] = like ? catOf(like) : [d.cats[0]?.name ?? 'Other', ''];
    const e: Expense = { id, ts: x.ts, p, a, amt, note: x.kind === 'often' ? like!.note : tr(d.pockets.find(y => y.id === p)?.name ?? cat), date, tags: x.kind === 'often' ? [...like!.tags] : [], cat, sub, ...(cb > 0 ? { cb } : {}) };
    d = { ...d, expenses: [e, ...d.expenses], accounts: a ? chargeAccount(d.accounts, a, amt) : d.accounts };
    added++;
  }
  if (d === d0) return { patch: null, added };
  const patch: Partial<Data> = {};
  for (const k of Object.keys(d) as (keyof Data)[]) if (d[k] !== d0[k]) (patch as Record<string, unknown>)[k] = d[k];
  return { patch, added };
}
