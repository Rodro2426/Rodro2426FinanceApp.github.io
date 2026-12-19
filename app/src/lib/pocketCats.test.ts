import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { sampleData } from './seed';
import { catIdeasFor, catsOfPocket, flattenCats, pocketOfCat, setPocketCats } from './pocketCats';
import { monthSummary } from './plan';
import { ctxOf } from './derive';
import type { Data, Expense } from './types';

const exp = (id: string, p: string, cat: string, sub: string, amt = 1000): Expense => ({ id, ts: Number(id.slice(1)), p, a: 'a1', amt, note: '', date: '2026-12-10', tags: [], cat, sub });
const base = (): Data => {
  const d = sampleData();
  return {
    ...d,
    pockets: [{ ...d.pockets[0], id: 'food', name: 'Food' }, { ...d.pockets[1], id: 'go', name: 'Transport' }],
    cats: [
      { name: 'Groceries', subs: ['Supermarket', 'Bakery'] },
      { name: 'Food & dining', subs: ['Restaurants', 'Coffee'] },
      { name: 'Transport', subs: ['Ride apps'] },
      { name: 'Pets', subs: ['Food'] },
      { name: 'Treats', subs: ['General'] }
    ],
    expenses: [
      exp('e1', 'food', 'Groceries', 'Supermarket'), exp('e2', 'food', 'Groceries', 'Supermarket'), exp('e3', 'go', 'Groceries', 'Supermarket'),
      exp('e4', 'food', 'Food & dining', 'Restaurants'), exp('e5', 'go', 'Transport', 'Ride apps'),
      exp('e6', '', 'Pets', 'Food'), exp('e7', 'food', 'Groceries', 'Food'), exp('e8', 'food', 'Groceries', 'Food'), exp('e9', 'food', 'Treats', 'General')
    ],
    bills: [{ ...d.bills[0], kind: 'Bill', cat: 'Home', sub: 'Rent' }]
  };
};

describe('categories inside pockets: the move from subcategories', () => {
  it('turns every subcategory into a category, keeping each expense in its own pocket', () => {
    const d = base(), r = flattenCats(d);
    expect(r.cats.every(k => k.subs.length === 0)).toBe(true);
    expect(r.expenses.map(e => e.p)).toEqual(d.expenses.map(e => e.p));
    expect(r.expenses.map(e => e.amt)).toEqual(d.expenses.map(e => e.amt));
    expect(r.expenses.every(e => e.sub === '')).toBe(true);
    expect(r.expenses.find(e => e.id === 'e1')!.cat).toBe('Supermarket');
    expect(r.expenses.find(e => e.id === 'e9')!.cat).toBe('Treats'); // "General" was a placeholder
    expect(r.bills[0]).toMatchObject({ cat: 'Rent', sub: '' });
  });

  it('puts each category in the pocket that used it most, its unused siblings with it, bills in Fixed & other', () => {
    const r = flattenCats(base()), pk = (n: string) => r.cats.find(k => k.name === n)?.pocket;
    expect(pk('Supermarket')).toBe('food'); // 2 in Food, 1 in Transport
    expect(pk('Bakery')).toBe('food'); // never used: goes where Supermarket went
    expect(pk('Ride apps')).toBe('go');
    expect(pk('Rent')).toBe(''); // a bill's category
  });

  it('keeps two subcategories with the same name apart', () => {
    const r = flattenCats(base());
    expect(r.expenses.find(e => e.id === 'e7')!.cat).toBe('Food'); // the more used one keeps the name
    expect(r.expenses.find(e => e.id === 'e6')!.cat).toBe('Food (Pets)');
    expect(r.cats.filter(k => k.name === 'Food')).toHaveLength(1);
  });

  it("doesn't change the month's money", () => {
    const d = base(), r = flattenCats(d), c = ctxOf(d);
    const a = monthSummary(d, c), b = monthSummary(r, c);
    expect(b.toSpend).toBe(a.toSpend);
    expect(b.balance).toBe(a.balance);
  });

  it('leaves balance adjustments as they are (their marker stays)', () => {
    const d = base(); d.expenses.push({ ...exp('e50', '', 'Other', 'Balance adjustment'), note: 'Balance adjustment' });
    const r = flattenCats(d);
    expect(r.expenses.find(e => e.id === 'e50')).toEqual(d.expenses.find(e => e.id === 'e50'));
    expect(r.cats.some(k => k.name === 'Balance adjustment')).toBe(false);
    expect(flattenCats(r)).toBe(r);
  });

  it('keeps "Uncategorized" out of the category list', () => {
    const d = base(); d.expenses.push(exp('e60', 'food', 'Uncategorized', ''));
    const r = flattenCats(d);
    expect(r.expenses.find(e => e.id === 'e60')).toMatchObject({ cat: 'Uncategorized', p: 'food' });
    expect(r.cats.some(k => k.name === 'Uncategorized')).toBe(false);
  });

  it('runs once: flat data comes back as it is, and choices made later stay', () => {
    const r = flattenCats(base());
    expect(flattenCats(r)).toBe(r);
    const moved = { ...r, ...setPocketCats(r, 'go', ['Coffee']) };
    expect(flattenCats(moved).cats.find(k => k.name === 'Coffee')!.pocket).toBe('go');
  });

  it('an expense saved the old way later (category + subcategory) joins the same category', () => {
    const r = flattenCats(base());
    const later = { ...r, expenses: [...r.expenses, exp('e99', 'food', 'Groceries', 'Supermarket')] };
    const f = flattenCats(later);
    expect(f.expenses.find(e => e.id === 'e99')!.cat).toBe('Supermarket');
    expect(f.cats.filter(k => k.name.startsWith('Supermarket'))).toHaveLength(1);
  });
});

describe('categories inside pockets: day to day', () => {
  it('a category gives its pocket, or none when that pocket is off or gone', () => {
    const r = flattenCats(base());
    expect(pocketOfCat(r, 'Supermarket')).toBe('food');
    expect(pocketOfCat({ ...r, pockets: r.pockets.map(p => (p.id === 'food' ? { ...p, off: true } : p)) }, 'Supermarket')).toBe('');
    expect(pocketOfCat({ ...r, pockets: r.pockets.filter(p => p.id !== 'food') }, 'Supermarket')).toBe('');
    expect(pocketOfCat(r, 'Rent')).toBe('');
  });

  it("saving a pocket's categories moves the ticked ones in and the rest out", () => {
    const r = flattenCats(base());
    const s = { ...r, ...setPocketCats(r, 'food', ['Supermarket', 'Pizza']) };
    expect(catsOfPocket(s, 'food')).toEqual(['Supermarket', 'Pizza']);
    expect(s.cats.find(k => k.name === 'Bakery')!.pocket).toBe('');
    expect(catsOfPocket(s, '')).toContain('Bakery');
    // A pocket switched off: its categories show with Fixed & other (and come back when it's on again).
    const off = { ...s, pockets: s.pockets.map(p => (p.id === 'food' ? { ...p, off: true } : p)) };
    expect(catsOfPocket(off, '')).toEqual(expect.arrayContaining(['Supermarket', 'Pizza', 'Bakery']));
    expect(off.cats.find(k => k.name === 'Pizza')!.pocket).toBe('food');
  });

  it('suggests categories from the pocket name, leaving out those in another pocket', () => {
    const r = flattenCats(base());
    const ideas = catIdeasFor(r, 'new', 'Comida');
    expect(ideas.suggested).toContain('Delivery');
    expect(ideas.suggested).not.toContain('Supermarket'); // already in Food
    expect(ideas.taken.map(t => t.name)).toContain('Supermarket');
    expect(catIdeasFor(r, 'x', 'Mascotas').suggested).toEqual(['Pet food', 'Vet']);
  });
});

describe('categories inside pockets: review cases', () => {
  it('moveExpenses moves the pocket with the category, and to none when that pocket is off', async () => {
    const { moveExpenses } = await import('./categories');
    const r = flattenCats(base());
    expect(moveExpenses(r, ['e5'], 'Supermarket').expenses!.find(e => e.id === 'e5')).toMatchObject({ p: 'food', cat: 'Supermarket', amt: 1000 });
    const off = { ...r, pockets: r.pockets.map(p => (p.id === 'food' ? { ...p, off: true } : p)) };
    expect(moveExpenses(off, ['e5'], 'Supermarket').expenses!.find(e => e.id === 'e5')!.p).toBe('');
  });

  it('a balance adjustment keeps its marker and is not shown as a new category', async () => {
    const { catOf } = await import('./derive');
    const adj = { ...exp('e50', '', 'Other', 'Balance adjustment') };
    // Editing it (EditTxn starts from catOf and saves cat/sub back) must not lose sub 'Balance adjustment'.
    expect(catOf(adj)).toEqual(['Other', 'Balance adjustment']);
  });

  it('flattening twice with a deleted pocket leaves expenses in that pocket id (history kept)', () => {
    const d = base(); d.pockets = d.pockets.filter(p => p.id !== 'go');
    const r = flattenCats(d);
    expect(r.expenses.find(e => e.id === 'e5')!.p).toBe('go');
    expect(r.cats.find(k => k.name === 'Ride apps')!.pocket).toBe('');
  });
});
