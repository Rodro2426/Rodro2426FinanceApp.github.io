// An account kept in its own currency (a dollar account in an app in pesos). `bal` and `limit` stay in the app's currency, so
// every total, pocket and report adds them up as always; `fx` holds the real figures. Every save goes through `syncFx`
// (lib/store.ts): what moved `bal` moves `fx.bal`, and a new rate changes `bal`, never what the account really has.
import type { Account, Data, Expense, Income, Payment } from './types';
import { codeOf, type CurrencyCode } from './currency';
import { perUsd } from './invest';

const cents = (n: number) => Math.round(n * 100) / 100, tidy = (n: number) => Math.round(n * 1e6) / 1e6;
/** How much of the app's currency one unit of `cur` is worth now. */
export const rateOf = (d: Pick<Data, 'investments' | 'settings'>, cur: CurrencyCode) =>
  cur === codeOf(d.settings.currency) ? 1 : perUsd(d.investments, d.settings.currency) / perUsd(d.investments, cur);
/** The account's own currency, when it isn't the app's. */
export const ownCur = (d: Pick<Data, 'settings'>, a: Account | undefined): CurrencyCode | undefined =>
  (a?.fx && a.fx.cur !== codeOf(d.settings.currency) ? a.fx.cur : undefined);

const fromOwn = (a: Account, fx: NonNullable<Account['fx']>): Account => ({ ...a, fx, bal: cents(fx.bal * fx.rate), ...(fx.limit !== undefined ? { limit: cents(fx.limit * fx.rate) } : {}) });
/** The account with these figures, typed in `cur` (the app's currency: an account like any other). */
export function inCur(d: Data, a: Account, cur: CurrencyCode, own: { bal: number; limit?: number }): Account {
  if (cur === codeOf(d.settings.currency)) return { ...a, fx: undefined, ...own };
  return fromOwn(a, { cur, rate: rateOf(d, cur), ...own });
}

type Move = { id: string; amt: number; own?: Record<string, number>; orig?: Expense['orig']; interest?: boolean };
/** Which way a movement takes the account: + its `bal` goes up. 0: it isn't in it. */
const wayOf = (k: 'expenses' | 'incomes' | 'payments', t: Move, a: Account) => {
  const p = t as Payment, n = k === 'payments' ? (p.to === a.id ? 1 : 0) - (p.from === a.id ? 1 : 0) : (t as Expense | Income).a !== a.id ? 0 : k === 'incomes' ? 1 : -1;
  return a.type === 'card' ? -n : n;
};
const KINDS = ['expenses', 'incomes', 'payments'] as const;
/** What debts did to this account (+ its `bal` goes up): the loan and each payment back. Their figures are kept in `fx.own`: a debt is shared with friends, the account isn't. */
const debtMoves = (d: Data, a: Account) => new Map((d.debts ?? []).flatMap(x => {
  const way = (x.dir === 'owe' ? 1 : -1) * (a.type === 'card' ? -1 : 1);
  return [...(x.acct === a.id ? [[x.id, way * x.amt] as const] : []), ...x.pays.filter(p => p.acct === a.id).map(p => [p.id, -way * p.amt] as const)];
}));
/** An account changed currency: its movements' figures were in the old one, so they go. */
function dropOld(d: Data, prev: Data): Data {
  const was = new Map(prev.accounts.map(a => [a.id, a.fx?.cur])), ids = d.accounts.filter(a => was.get(a.id) && was.get(a.id) !== a.fx?.cur).map(a => a.id);
  if (!ids.length) return d;
  const clean = <T extends Move>(l: T[]): T[] => l.map(t => (ids.some(id => t.own?.[id] !== undefined) ? { ...t, own: Object.fromEntries(Object.entries(t.own!).filter(([id]) => !ids.includes(id))) } : t));
  return {
    ...d, expenses: clean(d.expenses), incomes: clean(d.incomes), payments: clean(d.payments),
    accounts: d.accounts.map(a => (ids.includes(a.id) && a.fixes?.some(f => f.own !== undefined) ? { ...a, fixes: a.fixes.map(({ date, amt }) => ({ date, amt })) } : a))
  };
}

/** Keeps the accounts with their own currency true after a change. `prev` missing: data just loaded. */
export function syncFx(next: Data, prev?: Data): Data {
  const out = syncOwn(next, prev);
  return prev && next.accounts !== prev.accounts ? dropOld(out, prev) : out;
}
function syncOwn(next: Data, prev?: Data): Data {
  if (!next.accounts.some(a => a.fx)) return next;
  if (prev && KINDS.every(k => next[k] === prev[k]) && next.debts === prev.debts && next.accounts === prev.accounts && next.investments === prev.investments && next.settings.currency === prev.settings.currency) return next;
  let out = next;
  // What each new, edited or deleted movement did, in the account's own money. A movement keeps that figure (`own`), so
  // undoing a US$20 purchase gives back US$20 whatever the dollar is worth by then.
  const did = new Map(next.accounts.filter(a => a.fx).map(a => [a.id, { app: 0, own: 0 }]));
  if (prev) for (const k of KINDS) {
    if (next[k] === prev[k]) continue;
    const was = new Map<string, Move>(prev[k].map(t => [t.id, t])), now: Move[] = [];
    let stamped = false;
    for (const t of next[k] as Move[]) {
      const old = was.get(t.id);
      was.delete(t.id);
      if (old === t) { now.push(t); continue; }
      const own: Record<string, number> = {};
      for (const a of next.accounts) {
        const s = did.get(a.id); if (!s || !a.fx) continue;
        const way = wayOf(k, t, a), before = old ? wayOf(k, old, a) : 0, had = old?.own?.[a.id];
        if (way) {
          const mine = t.own?.[a.id], kept = mine !== undefined && (!old || old.own !== t.own || old.amt === t.amt);
          own[a.id] = kept ? mine : had !== undefined && old!.amt ? tidy(t.interest ? had + (t.amt - old!.amt) / a.fx.rate : had * (t.amt / old!.amt)) // the month's interest grows day by day, each at its own rate
           
            : t.orig?.cur === a.fx.cur && Math.abs(t.orig.amt * t.orig.rate - t.amt) <= 0.01 + t.amt * 0.001 ? t.orig.amt : tidy(t.amt / a.fx.rate);
          s.app += way * t.amt; s.own += way * own[a.id];
        }
        if (before) { s.app -= before * old!.amt; s.own -= before * (had ?? old!.amt / a.fx.rate); }
      }
      if (JSON.stringify(own) === JSON.stringify(t.own ?? {})) now.push(t);
      else { stamped = true; const { own: _, ...rest } = t; now.push(Object.keys(own).length ? { ...rest, own } : rest); }
    }
    for (const old of was.values()) for (const a of next.accounts) {
      const s = did.get(a.id), way = s && a.fx ? wayOf(k, old, a) : 0;
      if (way) { s!.app -= way * old.amt; s!.own -= way * (old.own?.[a.id] ?? old.amt / a.fx!.rate); }
    }
    if (stamped) out = { ...out, [k]: now };
  }
  let moved = false;
  const accounts = next.accounts.map(a => {
    if (!a.fx) return a;
    const fx = { ...a.fx, rate: rateOf(next, a.fx.cur) }, gap = a.bal - cents(a.fx.bal * a.fx.rate), s = did.get(a.id)!;
    const before = prev?.accounts.find(x => x.id === a.id)?.fx;
    fx.own = prev ? (before?.cur === fx.cur ? before.own : undefined) : fx.own;
    if (prev && next.debts !== prev.debts) {
      const was = debtMoves(prev, a), now = debtMoves(next, a), had = fx.own ?? {}, own: Record<string, number> = {};
      let app = 0, mine = 0;
      for (const [id, n] of now) { const o = was.get(id); own[id] = had[id] !== undefined && o ? tidy(had[id] * (n / o)) : tidy(n / a.fx.rate); app += n; mine += own[id]; }
      for (const [id, n] of was) { app -= n; mine -= had[id] ?? n / a.fx.rate; }
      // A friend's change to a shared debt moves no account: then it isn't what moved `bal`.
      if (Math.abs(gap - s.app - app) <= Math.abs(gap - s.app) + 0.005) { s.app += app; s.own += mine; }
      if (JSON.stringify(own) !== JSON.stringify(had)) fx.own = Object.keys(own).length ? own : undefined;
    }
    const typed = !!prev && Math.abs(gap) < 0.005 && before !== a.fx;
    // Typed by hand in its own currency: that figure is the truth. Otherwise what moved `bal` moves it too: each movement by its
    // own figure, the rest (interest, a friend's part, a balance set by hand) at the rate `bal` was worked out with.
    if (!typed && (Math.abs(gap) >= 0.005 || Math.abs(s.own) > 1e-6)) fx.bal = Math.abs(a.bal) < 0.005 ? 0 : tidy(a.fx.bal + s.own + (gap - s.app) / a.fx.rate);
    const same = fx.own === a.fx.own;
    if (same && fx.bal === a.fx.bal && fx.rate === a.fx.rate && a.bal === cents(fx.bal * fx.rate)) return a;
    // Under a cent (a day's interest), it waits in `bal` until it's worth one.
    if (fx.bal === a.fx.bal && fx.rate === a.fx.rate && Math.abs(gap) < 0.005) { if (same) return a; moved = true; return { ...a, fx }; }
    moved = true;
    return fromOwn(a, fx);
  });
  return moved ? { ...out, accounts } : out;
}
