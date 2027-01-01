// The statement rules: whatever was written down before, the account ends at its total and nothing is counted twice.
import { describe, expect, it } from 'vitest';
import { adjustBalance } from './adjust';
import { ctxAt } from './dates';
import { acctTxns } from './derive';
import { lines, type Row } from './scan';
import { sampleData } from './seed';
import { compare, rematch, settle, wayBack, type Paper } from './statement';
import type { Account, Data, Expense } from './types';

const today = '2026-12-31', paper: Paper = { total: 0, from: '2026-11-21', to: '2026-12-20', full: true };
const row = (date: string, amt: number, name = 'Rappi', x: Partial<Row> = {}): Row => ({ date, name, amt, way: 'out', sort: 'normal', folder: '', ...x });
const acc = (id: string, type: Account['type'], bal: number): Account => ({ id, name: id, kind: '', type, bal, hue: 200 });
const exp = (id: string, date: string, amt: number, note = 'Rappi', x: Partial<Expense> = {}): Expense => ({ id, ts: 1, p: '', a: 'visa', amt, note, date, tags: [], cat: 'Other', sub: '', ...x });
const base = (visa: number, expenses: Expense[] = []): Data => ({ ...sampleData(today), accounts: [acc('visa', 'card', visa), acc('bank', 'bank', 1_000_000), acc('otra', 'card', 500_000)], expenses, incomes: [], payments: [], debts: [], moves: [] });
const bal = (d: Data, id = 'visa') => d.accounts.find(a => a.id === id)!.bal;
const run = (d: Data, rows: Row[], p: Partial<Paper> = {}, o: Parameters<typeof settle>[5] = {}, acct = 'visa') => { const q = { ...paper, ...p }, xs = rematch(d, lines(d, rows, today), acct, q); return { xs, r: settle(d, xs, acct, q, today, o) }; };
const adj = (amt: number, date: string) => exp(`adj${date}`, date, amt, 'Balance adjustment', { sub: 'Balance adjustment' });

describe('the account ends at the statement', () => {
  it('says when the numbers are the same, and touches nothing', () => {
    const d = base(80_000, [exp('a', '2026-12-10', 50_000), exp('b', '2026-12-12', 30_000, 'Uber')]), { r } = run(d, [row('2026-12-11', 50_000, 'Otro nombre'), row('2026-12-12', 30_000, 'Uber')], { total: 80_000 });
    expect(r).toMatchObject({ gap: 0, added: 0, changed: 0, swapped: 0, now: 80_000, odd: 0 }); expect(r.data.expenses).toEqual(d.expenses);
  });
  it('adds what was missing and lands on the total', () => {
    const { r } = run(base(50_000, [exp('a', '2026-12-10', 50_000)]), [row('2026-12-10', 50_000), row('2026-12-15', 20_000, 'Uber')], { total: 70_000 });
    expect(r).toMatchObject({ gap: 20_000, added: 1, now: 70_000, odd: 0 }); expect(bal(r.data)).toBe(70_000);
  });
  it('what was missing takes the place of the adjustment, and the balance does not move', () => {
    const d = base(150_000, [exp('a', '2026-12-10', 50_000), adj(100_000, '2026-12-18')]), { r } = run(d, [row('2026-12-10', 50_000), row('2026-12-12', 60_000, 'Uber'), row('2026-12-14', 40_000, 'D1')], { total: 150_000 });
    expect(r).toMatchObject({ gap: 0, added: 2, swapped: 100_000, now: 150_000, odd: 0 }); expect(r.data.expenses.some(e => e.sub === 'Balance adjustment')).toBe(false);
    const part = run(d, [row('2026-12-10', 50_000), row('2026-12-12', 60_000, 'Uber')], { total: 150_000 }).r; expect(part.data.expenses.find(e => e.sub === 'Balance adjustment')!.amt).toBe(40_000); expect(bal(part.data)).toBe(150_000);
  });
  it('an adjustment made after the cutoff shrinks too, and today stays as it was set', () => {
    let d = base(0, [exp('late', '2026-12-26', 10_000)]); d = { ...d, accounts: d.accounts.map(a => (a.id === 'visa' ? { ...a, bal: 10_000 } : a)) }; d = { ...d, ...adjustBalance(d, ctxAt('2026-12-28'), 'visa', 75_000) };
    const { r } = run(d, [row('2026-12-12', 60_000, 'Uber')], { total: 60_000 });
    expect(r).toMatchObject({ set: true, gap: 60_000, now: 75_000, later: 15_000, swapped: 60_000 }); expect(r.data.expenses.find(e => e.sub === 'Balance adjustment')!.amt).toBe(5_000);
  });
  it('a typed balance, with no adjustment behind it, is not added on top', () => {
    const { r } = run(base(90_000), [row('2026-12-12', 90_000, 'Uber')], { total: 90_000 }); expect(r).toMatchObject({ gap: 0, added: 1, now: 90_000 }); expect(bal(r.data)).toBe(90_000);
  });
  it('keeps what was bought after the cutoff, and what comes in the next statement', () => {
    const { r } = run(base(75_000, [exp('a', '2026-12-10', 50_000), exp('soon', '2026-12-19', 15_000, 'Cine'), exp('b', '2026-12-25', 10_000, 'Café')]), [row('2026-12-10', 50_000)], { total: 50_000 });
    expect(r).toMatchObject({ gap: 0, now: 75_000, later: 25_000 });
  });
  it('a card payment that is not in the app fixes the balance without making up an income', () => {
    const { r } = run(base(150_000, [exp('a', '2026-12-10', 50_000)]), [row('2026-12-10', 50_000), row('2026-12-05', 100_000, 'Gracias por su pago', { way: 'in', sort: 'own' })], { total: 50_000 });
    expect(r).toMatchObject({ gap: -100_000, now: 50_000, odd: 0, added: 0 }); expect(r.data.incomes).toEqual([]);
    const d = { ...base(50_000, [exp('a', '2026-12-10', 50_000)]), payments: [{ id: 'p', ts: 1, from: 'bank', to: 'visa', amt: 100_000, date: '2026-12-04' }] };
    expect(run(d, [row('2026-12-05', 100_000, 'Pago', { way: 'in', sort: 'own' }), row('2026-12-10', 50_000)], { total: 50_000 }).xs.every(x => x.hit)).toBe(true);
  });
  it('says what nobody can explain, without writing an expense for it', () => {
    const { r } = run(base(100_000), [row('2026-12-12', 20_000, 'Uber')], { total: 150_000 }); expect(r).toMatchObject({ gap: 50_000, now: 150_000, odd: 30_000, added: 1 }); expect(r.data.expenses).toHaveLength(1);
  });
  it('at a bank, with money in and a negative balance', () => {
    const { r } = run(base(0), [row('2026-12-12', 20_000, 'Uber'), row('2026-12-13', 5_000, 'Ana', { way: 'in' })], { total: 985_000 }, {}, 'bank'); expect(r).toMatchObject({ gap: -15_000, now: 985_000, odd: 0 });
    expect(run(base(0), [], { total: -4_000 }, {}, 'bank').r.now).toBe(-4_000);
  });
});

describe('the amount decides', () => {
  it('another amount is corrected, another account is moved, and only one of two equal ones is used', () => {
    const d = base(44_000, [exp('n', '2026-12-02', 44_000, 'Netflix'), exp('o', '2026-12-03', 33_000, 'Farmatodo', { a: 'otra' })]), { r, xs } = run(d, [row('2026-12-02', 45_500, 'Netflix'), row('2026-12-03', 33_000, 'Farmatodo'), row('2026-12-03', 33_000, 'Farmatodo')], { total: 111_500 });
    expect(xs.map(x => [!!x.hit?.fix, !!x.hit?.from, x.on]).sort()).toEqual([[false, false, true], [false, true, true], [true, false, true]]);
    expect(r).toMatchObject({ changed: 2, added: 1, now: 111_500, odd: 0 }); expect(r.data.expenses.find(e => e.id === 'n')!.amt).toBe(45_500); expect(r.data.expenses.find(e => e.id === 'o')!.a).toBe('visa'); expect(bal(r.data, 'otra')).toBe(467_000);
  });
  it('a balance set by hand on the other account stays', () => {
    const d = base(0, [exp('o', '2026-12-03', 33_000, 'Farmatodo', { a: 'otra' })]), e = { ...d, accounts: d.accounts.map(a => (a.id === 'otra' ? { ...a, fixes: [{ date: '2026-12-15', amt: 1 }] } : a)) };
    expect(bal(run(e, [row('2026-12-03', 33_000, 'Farmatodo')], { total: 33_000 }).r.data, 'otra')).toBe(500_000);
  });
  it('money lent from the account is not a new expense', () => {
    const d = { ...base(78_000), debts: [{ id: 'j', ts: 1, dir: 'owed' as const, name: 'Juan', amt: 78_000, date: '2026-12-09', acct: 'visa', pays: [] }] };
    expect(run(d, [row('2026-12-10', 78_000, 'Transferencia')], { total: 78_000 }).r).toMatchObject({ gap: 0, added: 0, now: 78_000 });
  });
  it('a split purchase is one amount, and a duplicate can be taken out', () => {
    const d = base(90_000, [exp('s1', '2026-12-05', 10_000, 'Éxito', { split: 's' }), exp('s2', '2026-12-05', 20_000, 'Éxito', { split: 's' }), exp('x', '2026-12-08', 30_000, 'Zara'), exp('y', '2026-12-08', 30_000, 'Zara')]), rows = [row('2026-12-06', 30_000, 'Exito'), row('2026-12-08', 30_000, 'Zara')];
    const { extras } = compare(d, 'visa', lines(d, rows, today), { ...paper, total: 60_000 }); expect(extras).toHaveLength(1);
    const { r } = run(d, rows, { total: 60_000 }, { drop: [extras[0].id] }); expect(r).toMatchObject({ now: 60_000, odd: 0, changed: 1, added: 0 }); expect(r.data.expenses).toHaveLength(3);
  });
});

it('without a total, what is added counts only if the balance did not have it', () => {
  const p = { total: undefined, full: false, to: today }; expect(run(base(10_000), [row('2026-12-12', 5_000)], p).r.now).toBe(15_000); expect(run(base(10_000), [row('2026-12-12', 5_000)], p, { keep: true }).r.now).toBe(10_000);
  const r = run(base(10_000, [adj(10_000, '2026-12-15')]), [row('2026-12-12', 5_000)], p).r; expect(r).toMatchObject({ now: 10_000, swapped: 5_000 });
});

it('400 messy histories: always the statement, never twice, the same when read again, and undo leaves it all as it was', () => {
  let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), some = (p: number) => rnd() < p, names = ['Rappi', 'Uber', 'Carulla', 'Netflix', 'Terpel', 'Farmatodo'];
  for (let k = 0; k < 400; k++) {
    const acct = some(0.5) ? 'visa' : 'bank', card = acct === 'visa', dir = (x: Row) => ((x.way === 'out') === card ? x.amt : -x.amt), rows: Row[] = [], open = int(0, 40) * 25_000; let d = base(0), n = 0, total = open;
    for (let i = int(0, 14); i > 0; i--) { const way = some(0.2) ? 'in' as const : 'out' as const, x = row(`2026-12-${String(int(1, 20)).padStart(2, '0')}`, int(1, 30) * 1_500 + int(0, 3), names[int(0, 5)], { way, sort: way === 'in' && some(0.4) ? 'own' : 'normal' }); rows.push(x); total += dir(x); }
    const put = (e: Expense) => { d = { ...d, expenses: [e, ...d.expenses] }; };
    for (const x of rows) if (some(0.6)) { const day = Math.max(1, Number(x.date.slice(8)) + int(-2, 1)), date = `2026-12-${String(day).padStart(2, '0')}`; if (x.way === 'out') put(exp(`e${n++}`, date, some(0.1) ? x.amt + 500 : x.amt, x.name, { a: some(0.1) ? 'otra' : acct })); else if (x.sort === 'normal') d = { ...d, incomes: [{ id: `i${n++}`, ts: 1, a: acct, amt: x.amt, note: x.name, date: x.date }, ...d.incomes] }; }
    for (let i = int(0, 3); i > 0; i--) put(exp(`l${n++}`, `2026-12-${int(18, 31)}`, int(1, 9) * 7_000, 'Cine', { a: acct }));
    d = { ...d, accounts: d.accounts.map(a => (a.id === acct ? { ...a, bal: some(0.3) ? int(-20, 40) * 10_000 : open + acctTxns(d, acct).list.reduce((m, t) => m + t.effect, 0) } : a)) };
    for (const day of ['2026-12-10', '2026-12-19', '2026-12-29']) if (some(0.35)) d = { ...d, ...adjustBalance(d, ctxAt(day), acct, int(-5, 40) * 10_000) };
    const p = { total, from: '2026-12-01' }, o = some(0.3) ? { keep: some(0.5) } : {}, { r } = run(d, rows, p, o, acct), again = run(r.data, rows, p, {}, acct), why = `history ${k}`;
    expect(Math.abs(again.r.app - total), why).toBeLessThan(0.01); expect(again.r, why).toMatchObject({ gap: 0, added: 0, changed: 0, swapped: 0, now: r.now }); expect(r.later, why).toBeCloseTo(r.now - total, 2);
    if (o.keep || (o.keep === undefined && r.set)) expect(r.now, why).toBe(bal(d, acct));
    expect(r.data.expenses.every(e => e.amt > 0), why).toBe(true); const u = wayBack(d, r.data)(r.data);
    for (const key of ['expenses', 'incomes', 'moves'] as const) expect([...u[key]].sort((a, b) => a.id.localeCompare(b.id)), why).toEqual([...d[key]].sort((a, b) => a.id.localeCompare(b.id))); expect(u.accounts, why).toEqual(d.accounts);
  }
}, 30_000);
