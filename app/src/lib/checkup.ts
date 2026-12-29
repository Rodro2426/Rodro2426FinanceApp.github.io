// "Account check-up" (cuadre): an optional test for when you think your pockets got out of step with your money.
// It looks for the usual mistakes and, if the pockets promise more than you have, offers a clean way back.
import type { Data, Expense } from './types';
import { monthKey, prevMonthKey, type Ctx } from './dates';
import { catOf, livePockets, myExpenses } from './derive';
import { billRows, startedBy } from './bills';
import { findMismatches, monthSummary, pocketToSpend, shortfallNow } from './plan';
import { applyRestOfMonth } from './monthChange';
import { ADJUST_NOTE } from './adjust';
import { unitsFor } from './split';

export type FindingKind = 'dup' | 'future' | 'noPocket' | 'bill' | 'big' | 'twice' | 'short';
export interface Finding { id: string; kind: FindingKind; /** Expenses or the bill it is about. */ ids: string[]; amt: number }

const key = (e: Expense) => `${e.date}|${e.a}|${Math.round(e.amt * 100)}|${(e.note || '').trim().toLowerCase()}`;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Everything the check-up flags, most important first. Findings in `ok` were marked fine before and stay quiet. */
export function findings(d: Data, c: Ctx): Finding[] {
  const ok = new Set(d.settings.checkupOk ?? []);
  const out: Finding[] = [];
  const recent = d.expenses.filter(e => e.date >= prevMonthKey(c.month) + '-01');
  // The same purchase twice: same day, account, amount and name, saved within 10 minutes of each other.
  const groups = new Map<string, Expense[]>();
  for (const e of recent) { if (e.split || e.ruleId) continue; const k = key(e); groups.set(k, [...(groups.get(k) ?? []), e]); }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const s = [...g].sort((a, b) => a.ts - b.ts);
    for (let i = 1; i < s.length; i++) if (Math.abs(s[i].ts - s[i - 1].ts) <= 10 * 60 * 1000) out.push({ id: `dup:${s[i].id}`, kind: 'dup', ids: [s[i - 1].id, s[i].id], amt: s[i].amt });
  }
  // Bills of this month whose day passed without being marked paid.
  for (const r of billRows(d, c)) if (!r.paid && !r.others && !r.auto && r.inDays < 0 && startedBy(r)) out.push({ id: `bill:${r.id}:${c.month}`, kind: 'bill', ids: [r.id], amt: r.amt });
  // Expenses dated after today (a typo in the date moves money out of the wrong week).
  for (const e of d.expenses) if (e.date > c.today && !e.ruleId) out.push({ id: `future:${e.id}`, kind: 'future', ids: [e.id], amt: e.amt });
  // Expenses of a pocket that no longer exists: they count for nothing.
  const pockets = new Set(d.pockets.map(p => p.id));
  for (const e of d.expenses) if (e.p && !pockets.has(e.p) && monthKey(e.date) === c.month) out.push({ id: `nopocket:${e.id}`, kind: 'noPocket', ids: [e.id], amt: e.amt });
  // A much bigger amount than usual for its category (an extra zero?): 5 times the category's usual, with some history.
  const mine = myExpenses(d).filter(e => e.sub !== ADJUST_NOTE && !e.ruleId);
  for (const e of mine.filter(x => monthKey(x.date) === c.month)) {
    const same = mine.filter(x => x.id !== e.id && catOf(x)[0] === catOf(e)[0]).map(x => x.amt);
    if (same.length >= 5 && e.amt > 5 * median(same) && e.amt - median(same) > 0) out.push({ id: `big:${e.id}`, kind: 'big', ids: [e.id], amt: e.amt });
  }
  // Pocket money from an income that's missing or already counted in the monthly income.
  const mm = findMismatches(d, c), twice = [...mm.orphan, ...mm.included];
  if (twice.length) out.push({ id: `twice:${twice.map(m => m.id).join(',')}`, kind: 'twice', ids: twice.map(m => m.id), amt: twice.reduce((a, m) => a + m.amt, 0) });
  const short = shortfallNow(d, c);
  if (short > 0) out.push({ id: 'short', kind: 'short', ids: [], amt: short });
  return out.filter(f => f.kind === 'short' || !ok.has(f.id));
}

/** Marks a finding as fine, so the check-up doesn't ask again. */
export const markOk = (d: Data, id: string): Partial<Data> => ({ settings: { ...d.settings, checkupOk: [...new Set([...(d.settings.checkupOk ?? []), id])].slice(-200) } });

/**
 * Start clean from today: lowers what each pocket still has for the rest of this month, in proportion to what it has,
 * until the pockets promise no more than your accounts hold. Next month is back to normal. Null when nothing is short.
 */
export function restOfMonthCut(d: Data, c: Ctx): { before: Record<string, number>; after: Record<string, number>; cut: number } | null {
  const need = shortfallNow(d, c);
  if (!(need > 0)) return null;
  const before = Object.fromEntries(livePockets(d).map(p => [p.id, Math.max(0, pocketToSpend(d, p.id, c))]));
  const total = Object.values(before).reduce((a, x) => a + x, 0);
  if (!(total > 0)) return null;
  const cut = Math.min(need, total);
  // Whole pesos (or cents), biggest remainders first, so the cuts add up to exactly `cut`.
  const ids = Object.keys(before), u = unitsFor(d.settings), raw = ids.map(id => (before[id] / total) * cut * u);
  const base = raw.map(Math.floor); let rest = Math.round(cut * u) - base.reduce((a, x) => a + x, 0);
  ids.map((_, i) => i).sort((a, b) => (raw[b] - base[b]) - (raw[a] - base[a])).forEach(i => { if (rest > 0 && base[i] < before[ids[i]] * u) { base[i]++; rest--; } });
  const after = Object.fromEntries(ids.map((id, i) => [id, Math.max(0, before[id] - base[i] / u)]));
  return { before, after, cut: base.reduce((a, x) => a + x, 0) / u };
}
export function applyCut(d: Data, c: Ctx): Partial<Data> | null {
  // An adjustment already set this month is spread again from today with the new one, which can leave a few pesos
  // (or thousands) short; cut again from the result until nothing is short (it settles in a step or two).
  let cur = d, patch: Partial<Data> | null = null;
  for (let i = 0; i < 6; i++) {
    const x = restOfMonthCut(cur, c);
    if (!x) break;
    const next = applyRestOfMonth(cur, c, x.after, x.before);
    patch = { ...(patch ?? {}), ...next }; cur = { ...cur, ...next };
  }
  return patch;
}

/** The numbers the check-up starts from. */
export const checkupSummary = (d: Data, c: Ctx) => monthSummary(d, c);
