// A bank statement against an account (POCKETS Plus). The statement's own total rules: the account ends exactly there, plus what
// was bought after the cutoff. It is never reached by adding movements up, so nothing can be counted twice. What was missing takes
// the place of the balance adjustments that were standing in for it. Amounts decide what's the same; names only break ties.
//
// Everything here is in "balance" units: what moves `Account.bal`, so a purchase is + on a card (owes more) and - at the bank.
import type { Data, Expense, Income } from './types';
import { addDays } from './dates';
import { acctTxns, chargeAccount, roundAmt } from './derive';
import { ADJUST } from './folders';
import { expenseDebts } from './friendSplit';
import { deleteIncome, editIncomeAmount, isAdjustment } from './plan';
import { days, near, saveLines, words, type Line } from './scan';

export interface Hit { id: string; kind: 'expense' | 'income' | 'payment'; name: string; date: string; /** What the app has. */ amt: number; /** It says another amount. */ fix?: boolean; /** It was written down on this other account. */ from?: string }
export interface Extra { id: string; kind: Hit['kind']; name: string; date: string; amt: number; way: 'out' | 'in'; /** It can be taken out from here. */ plain: boolean; /** Close to the cutoff: it comes in the next statement. */ soon: boolean }
/** What the statement says of itself. `full`: it has every movement between `from` and `to`. */
export interface Paper { total?: number; from: string; to: string; full: boolean }
interface Known { ids: string[]; kind: Hit['kind']; way: 'out' | 'in'; name: string; date: string; amt: number; a: string; plain: boolean; rule: boolean; quiet?: boolean }

const isAdj = (e: Expense) => e.sub === ADJUST;
/** What was paid, whole: the cashback, the friends' part and every part of a split purchase are one amount at the bank. */
function known(d: Data, acct: string): Known[] {
  const by = new Map<string, Known>();
  for (const e of d.expenses) {
    if (!e.a || isAdj(e)) continue;
    const lent = expenseDebts(d, e.id).filter(x => x.dir === 'owed').reduce((a, x) => a + x.amt, 0), paid = e.amt + (e.cb ?? 0) + lent, k = e.split ? `s${e.split}${e.a}` : e.id, was = by.get(k);
    if (was) { was.ids.push(e.id); was.amt = roundAmt(was.amt + paid); was.plain = false; continue; }
    by.set(k, { ids: [e.id], kind: 'expense', way: paid < 0 ? 'in' : 'out', name: e.note, date: e.date, amt: Math.abs(roundAmt(paid)), a: e.a, plain: paid > 0 && !e.split && !e.cb && !expenseDebts(d, e.id).length, rule: !!e.ruleId });
  }
  for (const t of d.incomes) if (!isAdjustment(t)) by.set(t.id, { ids: [t.id], kind: 'income', way: 'in', name: t.note, date: t.date, amt: roundAmt(t.amt), a: t.a, plain: !t.interest, rule: !!t.ruleId, quiet: t.interest });
  // Card payments, transfers, CDTs, funds, and what was lent or paid back from this account.
  const t = acctTxns(d, acct);
  for (const p of t.list) if (p.kind === 'payment' && p.effect) by.set(p.id, { ids: [p.id], kind: 'payment', way: (p.effect > 0) === t.card ? 'out' : 'in', name: p.note, date: p.date, amt: Math.abs(roundAmt(p.effect)), a: acct, plain: false, rule: false });
  return [...by.values()];
}

/** Which movement is which. Each one is used once: first the same amount, then the same place with another amount, then another account. */
export function compare(d: Data, acct: string, rows: Pick<Line, 'date' | 'amt' | 'way' | 'name' | 'sort' | 'other'>[], p: Paper): { hits: (Hit | undefined)[]; extras: Extra[] } {
  const pool = known(d, acct), pairs: [number, number, number][] = [];
  rows.forEach((x, i) => { if (x.sort === 'old' || x.other) return; pool.forEach((k, j) => {
    if (k.way !== x.way) return;
    const far = days(k.date, x.date), same = near(k.amt, x.amt), named = words(k.name).some(w => words(x.name).includes(w));
    if (k.a === acct) { if (same && far <= 10) pairs.push([far + (named ? 0 : 0.5), i, j]); else if (named && far <= (k.rule ? 6 : 4) && Math.abs(k.amt - x.amt) <= x.amt * 0.15) pairs.push([20 + far, i, j]); }
    else if (same && far <= 4 && (named || far <= 1)) pairs.push([40 + far + (named ? 0 : 5), i, j]);
  }); });
  const hits: (Hit | undefined)[] = rows.map(() => undefined), used = new Set<number>();
  for (const [, i, j] of pairs.sort((a, b) => a[0] - b[0])) if (!hits[i] && !used.has(j)) {
    used.add(j); const k = pool[j];
    hits[i] = { id: k.ids[0], kind: k.kind, name: k.name, date: k.date, amt: k.amt, ...(k.a !== acct ? { from: k.a } : !near(k.amt, rows[i].amt) && k.plain ? { fix: true } : {}) };
  }
  const extras = !p.full ? [] : pool.flatMap((k, j) => (used.has(j) || k.a !== acct || k.quiet || k.date < p.from || k.date > p.to ? [] : [{ id: k.ids[0], kind: k.kind, name: k.name, date: k.date, amt: k.amt, way: k.way, plain: k.plain, soon: k.date >= addDays(p.to, -3) }]));
  return { hits, extras };
}
/** The same list against another account: what was chosen by hand in each row (its folder) stays. */
export function rematch(d: Data, xs: Line[], acct: string, p: Paper): Line[] {
  const { hits } = compare(d, acct, xs, p), plain = new Map(known(d, acct).map(k => [k.ids[0], k.plain]));
  return xs.map((x, i) => { const h = hits[i], can = !!h && (!!h.fix || (!!h.from && !!plain.get(h.id))); return { ...x, hit: h, was: h ? { name: h.name, date: h.date } : undefined, on: h ? can && !x.doubt : !x.other && !x.doubt && x.sort === 'normal' }; });
}

export interface Settled {
  data: Data; /** The statement, and the app on that day. */ total: number; app: number; /** How much the app was off that day. 0: the numbers are the same. */ gap: number;
  /** The balance from now on, and what moved it since the cutoff. */ now: number; later: number;
  /** Adjustments that what was missing takes the place of. */ swapped: number; /** What nobody can explain: it comes from before the statement. */ odd: number;
  /** The balance was set by hand after the cutoff, so today's is right as it is. */ set: boolean; added: number; changed: number;
}
/** `keep`: today's balance is right as it is. `drop`: what's in the app and isn't in the statement, and should go. With no total: `keep` says whether the balance already had it all. */
export function settle(d: Data, xs: Line[], acct: string, p: Paper, today: string, o: { keep?: boolean; drop?: string[]; ts?: number } = {}): Settled {
  const acc = (y: Data) => y.accounts.find(a => a.id === acct)!, a = acc(d), card = a.type === 'card', sign = (x: { way: 'out' | 'in'; amt: number }) => ((x.way === 'out') === card ? x.amt : -x.amt);
  const { hits, extras } = compare(d, acct, xs, p), mine = known(d, acct).filter(k => k.a === acct), all = (id: string) => mine.find(k => k.ids[0] === id)?.ids ?? [id];
  // What the account was on the day of the cutoff: today's balance without what came later. What's in the statement was there, whatever date it has here.
  const seenIds = new Set(hits.flatMap(h => (h && !h.from ? all(h.id) : []))), soon = new Set(extras.filter(x => x.soon).flatMap(x => all(x.id)));
  const list = acctTxns(d, acct).list, after = list.filter(t => !seenIds.has(t.id) && (t.date > p.to || soon.has(t.id))), fixes = a.fixes ?? [], laterFix = fixes.filter(f => f.date > p.to);
  const later = after.reduce((n, t) => n + t.effect, 0) + laterFix.reduce((n, f) => n + f.amt, 0), app = a.bal - later;
  const adj = new Map<string, number>([...d.expenses.filter(e => e.a === acct && isAdj(e)).map(e => [e.id, card ? e.amt : -e.amt] as const), ...d.incomes.filter(t => t.a === acct && isAdjustment(t)).map(t => [t.id, card ? -t.amt : t.amt] as const)]), when = new Map(list.map(t => [t.id, t.date]));
  const marks = [...laterFix.map(f => f.date), ...[...adj.keys()].map(id => when.get(id)!).filter(x => x > p.to)].sort(), set = marks.length > 0;

  // 1. The movements: corrected, moved here from another account, taken out, and the ones that were missing.
  let data = d; const on = xs.map((x, i) => ({ x, h: hits[i] })).filter(y => y.x.on);
  const fresh = on.filter(y => !y.h || (!y.h.fix && !y.h.from)).map(y => y.x); let changed = 0;
  for (const { x, h } of on) {
    if (!h || (!h.fix && !h.from)) continue; changed++;
    if (h.from) data = anchored(data, h.from, h.date, y => put(y, h, x.amt, acct)); else data = put(data, h, x.amt, acct);
  }
  for (const e of extras) if (o.drop?.includes(e.id) && e.plain && !e.soon) { changed++; data = e.kind === 'income' ? { ...data, ...deleteIncome(data, e.id) } : { ...data, accounts: chargeAccount(data.accounts, acct, -e.amt), expenses: data.expenses.filter(y => y.id !== e.id) }; }
  const r = saveLines(data, fresh, acct, today, o.ts); data = r.data;
  const m = acc(data).bal - a.bal;
  // What the statement has and was left out on purpose: money between their accounts, and what was unticked.
  const left = xs.reduce((n, x, i) => n + (x.on || x.other || x.sort === 'old' ? 0 : !hits[i] ? sign(x) : hits[i]!.from ? sign(x) : hits[i]!.fix ? sign(x) - sign({ way: x.way, amt: hits[i]!.amt }) : 0), 0);
  const gap = p.total === undefined ? (o.keep ?? [...adj.keys()].some(id => when.get(id)! >= p.from) ? 0 : m) : p.total - app;

  // 2. The adjustments that stood in for them go, as much as the numbers allow and never more.
  const lo = Math.min(m - gap, m + left - gap), hi = Math.max(m - gap, m + left - gap), want = lo > 0 ? lo : hi < 0 ? hi : 0;
  const a1 = shrink(data, [...adj].filter(([id]) => when.get(id)! >= p.from && when.get(id)! <= p.to).sort((x, y) => when.get(y[0])!.localeCompare(when.get(x[0])!)), want); data = a1.data;
  const quiet = gap - m + a1.gone, odd = quiet > Math.max(0, left) ? quiet - Math.max(0, left) : quiet < Math.min(0, left) ? quiet - Math.min(0, left) : 0;

  // 3. The balance. If it was set by hand after the cutoff it stays, and what stood in for this from then on shrinks too.
  const keep = p.total === undefined ? true : o.keep ?? set, now = p.total === undefined ? a.bal + gap : keep ? a.bal : a.bal + gap; let swapped = Math.abs(a1.gone);
  const notes = [...fixes.filter(f => f.amt || f.date !== p.to), { date: p.to, amt: roundAmt(quiet) }];
  if (keep && p.total !== undefined && !near(gap, 0)) {
    const at = marks[0] ?? today, a2 = shrink(data, [...adj].filter(([id]) => when.get(id) === at), gap); data = a2.data; swapped += Math.abs(a2.gone);
    if (!near(gap - a2.gone, 0)) notes.push({ date: at, amt: roundAmt(a2.gone - gap) });
  }
  data = { ...data, accounts: data.accounts.map(y => (y.id === acct ? { ...y, bal: now, fixes: notes.sort((x, y) => x.date.localeCompare(y.date)).slice(-20) } : y)) };
  return { data, total: p.total ?? app + gap, app, gap: near(gap, 0) ? 0 : roundAmt(gap), now: roundAmt(now), later: roundAmt(now - (app + gap)), swapped: roundAmt(swapped), odd: near(odd, 0) ? 0 : roundAmt(odd), set, added: r.ids.length, changed };
}

/** One that was there, with the statement's amount and on this account. */
function put(d: Data, h: Hit, amt: number, acct: string): Data {
  if (h.kind === 'income') return { ...d, ...editIncomeAmount(d, h.id, amt, acct) };
  const e = d.expenses.find(x => x.id === h.id); if (!e) return d;
  return { ...d, accounts: chargeAccount(chargeAccount(d.accounts, e.a, -e.amt), acct, amt), expenses: d.expenses.map(x => (x.id === e.id ? { ...x, a: acct, amt } : x)) };
}
/** A change on another account whose balance was set by hand later: that balance stays. */
function anchored(d: Data, id: string, date: string, f: (d: Data) => Data): Data {
  const was = d.accounts.find(a => a.id === id), y = f(d), is = y.accounts.find(a => a.id === id); if (!was || !is) return y;
  const marks = [...(was.fixes ?? []).map(x => x.date), ...d.expenses.filter(e => e.a === id && isAdj(e)).map(e => e.date), ...d.incomes.filter(t => t.a === id && isAdjustment(t)).map(t => t.date)].filter(x => x >= date).sort();
  return marks.length ? { ...y, accounts: y.accounts.map(a => (a.id === id ? { ...a, bal: was.bal, fixes: [...(was.fixes ?? []), { date: marks[0], amt: roundAmt(was.bal - is.bal) }].slice(-20) } : a)) } : y;
}
/** Takes up to `want` out of these adjustments, only from the ones that go the same way. */
function shrink(d: Data, adj: [string, number][], want: number): { data: Data; gone: number } {
  let data = d, rest = want;
  for (const [id, n] of adj) {
    if (Math.sign(n) !== Math.sign(rest) || near(rest, 0)) continue;
    const cut = Math.min(Math.abs(n), Math.abs(rest)), stays = roundAmt(Math.abs(n) - cut), some = !near(stays, 0);
    const e = data.expenses.find(x => x.id === id);
    if (e) data = { ...data, expenses: some ? data.expenses.map(x => (x.id === id ? { ...x, amt: stays } : x)) : data.expenses.filter(x => x.id !== id) };
    else data = { ...data, ...(some ? editIncomeAmount(data, id, stays) : deleteIncome(data, id)) };
    rest -= Math.sign(n) * (some ? cut : Math.abs(n));
  }
  return { data, gone: want - rest };
}

/** How to go back from `after` to `before` without touching what was done in between. */
export function wayBack(before: Data, after: Data): (x: Data) => Data {
  const list = <T extends { id: string }>(b: T[], a: T[]) => { const was = new Map(b.map(t => [t.id, t])), is = new Map(a.map(t => [t.id, t])); return (xs: T[]) => [...b.filter(t => !is.has(t.id)), ...xs.filter(t => was.has(t.id) || !is.has(t.id)).map(t => { const w = was.get(t.id); return w && is.get(t.id) !== w ? w : t; })]; };
  const ex = list(before.expenses, after.expenses), inc = list<Income>(before.incomes, after.incomes), mv = list(before.moves, after.moves);
  return x => ({ ...x, expenses: ex(x.expenses), incomes: inc(x.incomes), moves: mv(x.moves), accounts: x.accounts.map(a => { const b = before.accounts.find(y => y.id === a.id), c = after.accounts.find(y => y.id === a.id); return b && c && b !== c ? { ...a, bal: a.bal === c.bal ? b.bal : a.bal - c.bal + b.bal, fixes: b.fixes } : a; }) });
}
