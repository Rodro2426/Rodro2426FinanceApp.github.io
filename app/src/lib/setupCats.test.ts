import { describe, expect, it } from 'vitest';
import { catInUse, toggleCat, toggleSub } from './setup';
import type { Bill, Data, Expense } from './types';

const base = (over: Partial<Data> = {}) => ({ cats: [{ name: 'Groceries', subs: ['Supermarket', 'Bakery'] }, { name: 'Health', subs: ['Gym'] }, { name: 'Other', subs: ['Other'] }], expenses: [] as Expense[], bills: [] as Bill[], ...over });

describe('setup categories', () => {
  it('turns a category off and back on with its subcategories', () => {
    const off = toggleCat(base(), 'Groceries');
    expect(off.cats.map(k => k.name)).toEqual(['Health', 'Other']);
    const on = toggleCat({ ...base(), ...off }, 'Groceries');
    expect(on.cats.find(k => k.name === 'Groceries')?.subs).toEqual(['Supermarket', 'Bakery', 'Liquor store']);
  });
  it('adds an idea or a new name', () => {
    expect(toggleCat(base(), 'Pets').cats.at(-1)).toEqual({ name: 'Pets', subs: ['Pet food', 'Vet'] });
    expect(toggleCat(base(), 'Kids').cats.at(-1)).toEqual({ name: 'Kids', subs: ['General'] });
  });
  it('keeps Other and categories a bill or expense uses', () => {
    expect(toggleCat(base(), 'Other').cats).toHaveLength(3);
    const d = base({ bills: [{ id: 'b', name: 'Gym', kind: 'Subscription', cat: 'Health', sub: 'Gym' } as Bill] });
    expect(catInUse(d, 'Health')).toBe(true);
    expect(toggleCat(d, 'Health').cats).toHaveLength(3);
    expect(toggleSub(d, 'Health', 'Gym').cats[1].subs).toEqual(['Gym']);
  });
  it('toggles subcategories but never empties one', () => {
    const a = toggleSub(base(), 'Groceries', 'Bakery');
    expect(a.cats[0].subs).toEqual(['Supermarket']);
    expect(toggleSub({ ...base(), ...a }, 'Groceries', 'Supermarket').cats[0].subs).toEqual(['Supermarket']);
    expect(toggleSub({ ...base(), ...a }, 'Groceries', 'Deli').cats[0].subs).toEqual(['Supermarket', 'Deli']);
  });
});
