import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { emptyData, sampleData } from './seed';
import { catOf } from './derive';
import { incCatOf } from './reports';
import { moveExpenses, moveIncomes, renameExpenseCat, renameIncomeCat, unusedIdeas } from './categories';
import type { Data } from './types';

const apply = (d: Data, p: Partial<Data> | null) => ({ ...d, ...p });

describe('organizing categories', () => {
  it('counts as untouched only the built-in folders with nothing in them', () => {
    const e = emptyData(sampleData());
    expect(unusedIdeas(e)).toHaveLength(e.cats.length - 1);
    expect(unusedIdeas(e)).not.toContain('Other');
    const bill = { id: 'b', name: 'Rent', kind: 'Bill', amt: 1, dueDay: 1, hue: 1, paidMonths: [], cat: 'Home' } as unknown as Data['bills'][number];
    const d = { ...e, bills: [bill], cats: [...e.cats.map(k => (k.name === 'Pets' ? { ...k, hue: 9 } : k)), { name: 'Mine', subs: [] }] };
    for (const n of ['Home', 'Pets', 'Mine']) expect(unusedIdeas(d)).not.toContain(n);
    expect(unusedIdeas(d)).toContain('Travel');
  });
  it('renames a category in the list, its expenses and its bills', () => {
    const d = sampleData();
    const from = catOf(d.expenses[0])[0];
    const n = d.expenses.filter(e => catOf(e)[0] === from).length;
    const r = apply(d, renameExpenseCat(d, from, '  Comida  '));
    expect(r.cats.some(k => k.name === from)).toBe(false);
    expect(r.cats.some(k => k.name === 'Comida')).toBe(true);
    expect(r.expenses.filter(e => catOf(e)[0] === 'Comida')).toHaveLength(n);
    expect(r.expenses.filter(e => catOf(e)[0] === from)).toHaveLength(0);
  });

  it('merges into an existing category with the same name (any capitals)', () => {
    const d = sampleData();
    const [a, b] = d.cats;
    const total = d.expenses.filter(e => [a.name, b.name].includes(catOf(e)[0])).length;
    const r = apply(d, renameExpenseCat(d, a.name, b.name.toUpperCase()));
    expect(r.cats).toHaveLength(d.cats.length - 1);
    expect(r.cats.find(k => k.name === b.name)!.pocket).toBe(b.pocket);
    expect(r.expenses.filter(e => catOf(e)[0] === b.name)).toHaveLength(total);
  });

  it('renames bills that rely on the default category', () => {
    const d = sampleData();
    d.bills = [{ ...d.bills[0], kind: 'Bill', cat: undefined }];
    if (!d.cats.some(k => k.name === 'Home')) d.cats.push({ name: 'Home', subs: ['General'] });
    const r = apply(d, renameExpenseCat(d, 'Home', 'Casa'));
    expect(r.bills[0].cat).toBe('Casa');
  });

  it('does nothing for an empty or unchanged name', () => {
    const d = sampleData();
    expect(renameExpenseCat(d, d.cats[0].name, '   ')).toBeNull();
    expect(renameExpenseCat(d, d.cats[0].name, d.cats[0].name)).toBeNull();
  });

  it('renames income categories, including incomes that got theirs automatically', () => {
    const d = sampleData();
    d.incomes = [...d.incomes, { id: 'in-x1', ts: 1, a: d.accounts[0].id, amt: 1000, note: 'x', date: '2026-11-01' }];
    const auto = incCatOf(d, d.incomes[d.incomes.length - 1]);
    const r = apply(d, renameIncomeCat(d, auto, 'Varios'));
    expect(r.incCats).toContain('Varios');
    expect(r.incCats).not.toContain(auto);
    expect(incCatOf(r, r.incomes.find(t => t.id === 'in-x1')!)).toBe('Varios');
  });

  it('moves chosen transactions to another category', () => {
    const d = sampleData();
    const ids = d.expenses.slice(0, 2).map(e => e.id);
    const r = apply(d, moveExpenses(d, ids, ['Home', 'Supplies']));
    for (const id of ids) { const e = r.expenses.find(x => x.id === id)!; const was = d.expenses.find(x => x.id === id)!; expect(catOf(e)).toEqual(['Home', 'Supplies']); expect(e.p).toBe(was.p); }
    expect(r.expenses[2]).toEqual(d.expenses[2]);
    d.incomes = [{ id: 'in-y', ts: 1, a: d.accounts[0].id, amt: 5, note: 'y', date: '2026-11-01' }];
    expect(apply(d, moveIncomes(d, ['in-y'], 'Gift')).incomes[0].cat).toBe('Gift');
  });
});
