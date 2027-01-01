// Receipts and statements: what's already written down isn't added twice, invented amounts are caught, and the totals hold.
import { describe, expect, it } from 'vitest';
import { accountOf, already, checked, joined, lines, masked, receiptDrafts, sane, type Row } from './scan';
import { sampleData } from './seed';
import type { Data } from './types';

const today = '2026-12-31', row = (x: Partial<Row>): Row => ({ date: today, name: 'Rappi', amt: 45900, way: 'out', sort: 'normal', folder: '', ...x });
const plain = (): Data => ({ ...sampleData(today), expenses: [], incomes: [], debts: [] });
const spent = (d: Data, id: string, amt: number, more: object = {}) => ({ ...sampleData(today).expenses[0], id, amt, date: today, note: 'Rappi', a: d.accounts[0].id, cb: undefined, split: undefined, ruleId: undefined, ...more });

describe('what the AI hands over', () => {
  it('drops what has no name, amount or possible date', () => {
    const f = sane({ receipts: [{ store: 'Éxito', date: '2026-12-30', total: '45900', items: 'x' }, { total: 0 }], movements: [{ date: '2026-12-30', name: 'A', amount: -500, way: 'out' }, { date: '2027-05-01', name: 'B', amount: 5 }, { date: 'x', name: 'C', amount: 5 }, null] }, today);
    expect(f.receipts).toHaveLength(1); expect(f.receipts[0].items).toEqual([]); expect(f.rows.map(r => [r.name, r.amt, r.sort])).toEqual([['A', 500, 'normal']]);
    expect(sane(undefined, today).rows).toEqual([]);
  });
  it('marks amounts that are not in the document, and counts missing lines', () => {
    const t = '30/12 RAPPI $ 45.900,00\n29/12 UBER 12.500\n28 dic NETFLIX 26.900\nSaldo total 1.000.000', f = checked({ receipts: [], bank: '', missed: 0, rows: [row({}), row({ amt: 12500 }), row({ amt: 99999 })] }, t);
    expect(f.rows.map(r => !!r.doubt)).toEqual([false, false, true]); expect(f.missed).toBe(0);
    expect(checked({ ...f, rows: [row({})] }, t).missed).toBe(2); expect(checked({ ...f, rows: [row({ amt: 45.9 })] }, '30/12 X 45.90').rows[0].doubt).toBeUndefined();
  });
  it('hides long numbers and emails, never an amount', () => {
    expect(masked('Cuenta 0123 4567 8901 ana@correo.com')).toBe('Cuenta ••8901 •••');
    for (const x of ['$ 1.234.567.890,00', '45.900,00 1.200.000,00', '30/12/2026 45900', '2026-12-30']) expect(masked(x)).toBe(x);
  });
});

describe('what was already there', () => {
  it('finds it a few days apart, once each, by the whole price', () => {
    const d = plain(); d.expenses = [spent(d, 'e1', 45900, { date: '2026-12-29' }), spent(d, 'e2', 9000, { cb: 1000, note: 'Café' }), spent(d, 'e3', 30000, { split: 's' }), spent(d, 'e4', 20000, { split: 's' })];
    const got = already(d, [row({}), row({}), row({ amt: 10000 }), row({ amt: 50000 }), row({ amt: 30000 }), row({ amt: 45900, way: 'in' })]);
    expect(got.map(Boolean)).toEqual([true, false, true, true, false, false]);
    expect(already(d, [row({ date: '2026-12-20' })])[0]).toBeUndefined();
  });
});

describe('a statement', () => {
  it('leaves out transfers, old installments and other currencies', () => {
    const ls = lines(plain(), [row({}), row({ sort: 'own' }), row({ sort: 'old' }), row({ cur: 'USD' }), row({ doubt: true })], today);
    expect(ls.filter(l => l.on)).toHaveLength(1);
  });
  it('takes its totals only from what is written, and the one that adds up', () => {
    const f = sane({ movements: [], opening: 1000, closing: -50, period_to: '2026-12-20', period_from: 'x' }, today); expect(f).toMatchObject({ start: 1000, total: -50, to: '2026-12-20' }); expect(f.from).toBeUndefined();
    expect(checked({ ...f, start: 1000, total: 777 }, 'Saldo anterior 1.000,00').total).toBeUndefined(); expect(checked({ ...f, total: -50 }, 'Saldo a favor 50,00').total).toBe(-50);
    const part = (x: object) => ({ receipts: [], rows: [], bank: '', missed: 0, ...x });
    expect(joined([part({ start: 1000, card: false, rows: [row({ amt: 300 })], total: 9000 }), part({ total: 700 }), part({ total: 650 })]).total).toBe(700);
    expect(joined([part({ total: 9000, card: true }), part({ total: 700 })]).total).toBe(9000); expect(joined([part({ total: 9000 }), part({ total: 700 })]).total).toBe(700);
  });
});

describe('receipts', () => {
  it('splits by category to exactly what was paid, or not at all when it does not add up', () => {
    const d = plain(), items = [{ name: 'Leche', amt: 10000, folder: 'Groceries > Supermarket' }, { name: 'Taxi', amt: 5000, folder: 'Transport > Ride apps' }], got = (total: number) => receiptDrafts(d, { store: 'Éxito', date: '2026-12-30', total, items }, today);
    const x = got(15500); expect(x.parts).toHaveLength(2); expect(x.parts!.reduce((a, p) => a + p.amt, 0)).toBe(15500); expect(x.parts![0].split).toBe(x.parts![1].split); expect(x.one.amt).toBe(15500);
    expect(got(40000).parts).toBeUndefined();
  });
});

it('guesses the account only when it is clear', () => {
  const d = plain(), a = { ...d.accounts[0], type: 'bank' as const, notMine: undefined, box: undefined };
  const e = { ...d, accounts: [{ ...a, id: 'x', name: 'Bancolombia' }, { ...a, id: 'y', name: 'Nequi' }] };
  expect(accountOf(e, { bank: 'Bancolombia S.A.' })).toBe('x'); expect(accountOf(e, { bank: 'Davivienda' })).toBe(''); expect(accountOf(e, { bank: '' })).toBe('');
});
