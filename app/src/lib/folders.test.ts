import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data, Expense } from './types';
import { sampleData } from './seed';
import { UNCAT, nestCats, searchCats } from './folders';
import { addCat, catItems, joinSplit, removeCat, togglePin, renameExpenseCat, renameSub } from './categories';
import { catOf } from './derive';

const exp = (id: string, cat: string, p = 'p1', amt = 100, x: Partial<Expense> = {}): Expense => ({ id, ts: 1, p, a: 'a1', amt, note: id, date: '2026-12-10', tags: [], cat, sub: '', ...x });
/** Data as it was while categories lived inside pockets: flat categories with a pocket each. */
function flat(): Data {
  const d = sampleData();
  return {
    ...d, settings: { ...d.settings, catFolders: undefined, autofill: { pinned: { exito: { p: 'p1', a: 'a1', cat: 'Supermarket', sub: '', tags: [] } } }, quickAdd: { key: 'k', pins: ['Supermarket', 'Bakery', 'Pizza'] } },
    cats: [{ name: 'Supermarket', subs: [], pocket: 'p1' }, { name: 'Bakery', subs: [], pocket: 'p1' }, { name: 'Pizza', subs: [], pocket: 'p2' }, { name: 'Transport', subs: [], pocket: '' }, { name: 'Other', subs: [], pocket: '' }],
    expenses: [exp('e1', 'Supermarket'), exp('e2', 'Pizza', 'p2'), exp('e3', UNCAT), exp('e4', 'Transport', ''), exp('e5', 'Gym', 'p3'), exp('adj', 'Other', '', 5, { sub: 'Balance adjustment' })],
    bills: [{ id: 'b1', name: 'Rent', kind: 'Bill', amt: 1, dueDay: 1, hue: 1, paidMonths: [], cat: 'Rent', sub: '' }, { id: 'b2', name: 'Pay', kind: 'Income', amt: 1, dueDay: 1, hue: 1, paidMonths: [] }] as Data['bills']
  };
}

describe('categories back in folders', () => {
  it('puts built-in categories in their folder and your own in Other, keeping every pocket and amount', () => {
    const d = flat(), r = nestCats(d);
    const pair = (id: string) => catOf(r.expenses.find(e => e.id === id)!);
    expect(pair('e1')).toEqual(['Groceries', 'Supermarket']);
    expect(pair('e2')).toEqual(['Other', 'Pizza']);
    expect(pair('e3')).toEqual([UNCAT, '']);
    expect(pair('e4')).toEqual(['Transport', '']);
    expect(pair('e5')).toEqual(['Health', 'Gym']);
    expect(r.expenses.find(e => e.id === 'adj')).toBe(d.expenses.find(e => e.id === 'adj'));
    r.expenses.forEach((e, i) => { expect(e.p).toBe(d.expenses[i].p); expect(e.amt).toBe(d.expenses[i].amt); });
    expect(r.cats.map(k => k.name)).toEqual(['Groceries', 'Transport', 'Health', 'Home', 'Other']);
    expect(r.cats.find(k => k.name === 'Groceries')!.subs).toEqual(['Supermarket', 'Bakery']);
    expect(r.cats.find(k => k.name === 'Other')!.subs).toEqual(['Pizza']);
    expect(r.cats.some(k => k.name === UNCAT)).toBe(false);
  });

  it('moves bills, autofill and Shortcut pins too, and leaves incomes alone', () => {
    const r = nestCats(flat());
    expect([r.bills[0].cat, r.bills[0].sub]).toEqual(['Home', 'Rent']);
    expect(r.bills[1].cat).toBeUndefined();
    expect(r.settings.autofill?.pinned?.exito).toMatchObject({ cat: 'Groceries', sub: 'Supermarket' });
    expect(r.settings.quickAdd?.pins).toEqual(['Supermarket', 'Bakery', 'Pizza']);
  });

  it('runs once', () => {
    const r = nestCats(flat());
    expect(r.settings.catFolders).toBe(true);
    expect(nestCats(r)).toBe(r);
  });

  it('keeps folders that are already there (new data, or a backup from before)', () => {
    const d = sampleData();
    const r = nestCats({ ...d, settings: { ...d.settings, catFolders: undefined } });
    expect(r.cats.find(k => k.name === 'Groceries')?.subs).toEqual(['Supermarket', 'Bakery', 'Liquor store']);
    expect(r.expenses.filter(e => !e.sub || e.sub !== 'Balance adjustment').every(e => r.cats.some(k => k.name === e.cat) || e.cat === UNCAT)).toBe(true);
  });

  it('finds subcategories by name or by their folder', () => {
    const d = sampleData();
    expect(searchCats(d, 'bake')).toEqual([['Groceries', 'Bakery']]);
    expect(searchCats(d, 'grocer')[0]).toEqual(['Groceries', '']);
    expect(searchCats(d, 'grocer')).toContainEqual(['Groceries', 'Supermarket']);
  });
});

describe('organizing folders', () => {
  const base = (): Data => ({ ...sampleData(), cats: [{ name: 'Groceries', subs: ['Supermarket', 'Bakery'] }, { name: 'Food', subs: ['Bakery', 'Coffee'] }, { name: 'Other', subs: [] }], expenses: [exp('e1', 'Groceries', 'p1', 100, { sub: 'Bakery' }), exp('e2', 'Food', 'p1', 50, { sub: 'Coffee' })] });

  it('merges a folder into one with the same name, joining what is inside', () => {
    const d = base(), r = { ...d, ...renameExpenseCat(d, 'Food', 'groceries')! };
    expect(r.cats.map(k => k.name)).toEqual(['Groceries', 'Other']);
    expect(r.cats[0].subs).toEqual(['Supermarket', 'Bakery', 'Coffee']);
    expect(catOf(r.expenses[1])).toEqual(['Groceries', 'Coffee']);
  });

  it('renames subcategories with their expenses', () => {
    const d = base();
    const r = { ...d, ...renameSub(d, 'Groceries', 'Bakery', 'Bread')! };
    expect(r.cats[0].subs).toEqual(['Supermarket', 'Bread']);
    expect(catOf(r.expenses[0])).toEqual(['Groceries', 'Bread']);
    expect(r.cats[1].subs).toEqual(['Bakery', 'Coffee']);
  });

  it('deleting a category or a folder moves everything it has, and nothing goes while no place is picked', () => {
    const b = { id: 'b', name: 'Bread plan', amt: 10, dueDay: 1, kind: 'Subscription' as const, auto: true, acct: 'a1', hue: 1, paidMonths: [], cat: 'Groceries', sub: 'Bakery' };
    const d0 = base(), pinned = { panes: { p: 'p1', a: 'a1', cat: 'Groceries', sub: 'Bakery', tags: [] } };
    const d: Data = { ...d0, ...togglePin(d0, 'Groceries', 'Bakery'), bills: [b], settings: { ...d0.settings, autofill: { pinned } }, expenses: [...d0.expenses, exp('adj', 'Groceries', 'p1', 5, { sub: 'Balance adjustment' })] };
    expect(d.cats[0].pins).toEqual(['Bakery']);
    expect(catItems(d, 'Groceries', 'Bakery').expenses.map(e => e.id)).toEqual(['e1']);
    expect(removeCat(d, 'Groceries', 'Bakery', ['', ''])).toEqual({});
    const r = { ...d, ...removeCat(d, 'Groceries', 'Bakery', ['Food', 'Coffee']) };
    expect([r.cats[0].subs, r.cats[0].pins, r.cats[1].subs]).toEqual([['Supermarket'], [], ['Bakery', 'Coffee']]);
    expect([catOf(r.expenses[0]), r.bills[0].sub, r.settings.autofill!.pinned!.panes.cat]).toEqual([['Food', 'Coffee'], 'Coffee', 'Food']);
    // The whole folder: the balance adjustment keeps its marker, so it doesn't turn into spending.
    const f = { ...d, ...removeCat(d, 'Groceries', undefined, ['Food', 'Bakery']) };
    expect(f.cats.map(k => k.name)).toEqual(['Food', 'Other']);
    expect(f.expenses.map(e => e.sub)).toEqual(['Bakery', 'Coffee', 'Balance adjustment']);
    // Empty: goes without asking for a place. Renaming keeps the pin.
    expect(removeCat(d, 'Groceries', 'Supermarket', ['', '']).cats![0].subs).toEqual(['Bakery']);
    expect(renameSub(d, 'Groceries', 'Bakery', 'Bread')!.cats![0].pins).toEqual(['Bread']);
  });

  it('adds a new folder before Other, and a subcategory once', () => {
    const d = base();
    expect(addCat(d, 'Pets').cats.map(k => k.name)).toEqual(['Groceries', 'Food', 'Pets', 'Other']);
    expect(addCat(d, 'Groceries', 'bakery').cats).toBe(d.cats);
    expect(addCat(d, 'Groceries', 'Fruit').cats[0].subs).toEqual(['Supermarket', 'Bakery', 'Fruit']);
  });
});

describe('a purchase split across folders', () => {
  it('joins back into one expense with the whole amount, in the biggest part\'s folder and pocket', () => {
    const d: Data = { ...sampleData(), expenses: [exp('s1', 'Groceries', 'p1', 214000, { split: 'g', sub: 'Supermarket', cb: 2000 }), exp('s2', 'Home', '', 66000, { split: 'g', sub: 'Supplies' }), exp('s3', 'Health', 'p2', 30000, { split: 'g', cb: 300 }), exp('x', 'Other')] };
    const r = { ...d, ...joinSplit(d, 'g')! };
    expect(r.expenses).toHaveLength(2);
    const one = r.expenses.find(e => e.id === 's1')!;
    expect(one).toMatchObject({ amt: 310000, cb: 2300, cat: 'Groceries', sub: 'Supermarket', p: 'p1' });
    expect(one.split).toBeUndefined();
    expect(joinSplit(r, 'g')).toBeNull();
  });
});
