import { describe, expect, it } from 'vitest';
import { sampleData } from './seed';
import { learnedNames, matchName, saveOwn, setForgot, setPinned, suggest, usable } from './autofill';
import type { Data, Expense } from './types';

const base = sampleData();
const P = base.pockets[0].id, P2 = base.pockets[1].id, A = base.accounts[0].id, C = base.cats[0].name, C2 = base.cats[1].name;
let n = 0;
const ex = (note: string, p = P, cat = C, extra: Partial<Expense> = {}): Expense =>
  ({ id: `t${n++}`, ts: n, p, a: A, amt: 18000, note, date: `2026-11-${String(10 + (n % 15)).padStart(2, '0')}`, tags: [], cat, sub: '', ...extra });
const data = (expenses: Expense[], settings: Partial<Data['settings']> = {}): Data => ({ ...base, expenses, settings: { ...base.settings, ...settings } });

describe('autofill', () => {
  const d = data([ex('Uber'), ex('Uber'), ex('uber '), ex('UBER 123'), ex('Uber Eats', P2, C2), ex('Uber Eats', P2, C2), ex('Almuerzo'), ex('Almuerzo'), ex('Almuerzo', P2, C2), ex('Almuerzo', P2, C2), ex('Almuerzo', P2, C), ex('Netflix')]);
  it('treats spelling variants as one name and counts them', () => {
    const u = learnedNames(d).find(l => l.key === 'uber')!;
    expect(u.count).toBe(4);
    expect(u.options).toHaveLength(1);
    expect(u.name).toBe('Uber');
  });
  it('suggests names starting with what is typed, the exact one first', () => {
    expect(suggest(d, 'ub').map(l => l.key)).toEqual(['uber', 'uber eats']);
    expect(suggest(d, 'u')).toEqual([]);
    expect(suggest(d, 'eats').map(l => l.key)).toEqual(['uber eats']);
  });
  it('fills alone only when a name was always filed the same way at least twice', () => {
    expect(matchName(d, 'Uber').sure?.options[0].p).toBe(P);
    expect(matchName(d, 'Almuerzo').choices?.options).toHaveLength(2);
    // Saved once, or a way used only once, isn't learned.
    expect(matchName(d, 'Netflix')).toEqual({});
    expect(learnedNames(d).find(l => l.key === 'almuerzo')!.count).toBe(5);
    expect(matchName(d, 'Nada')).toEqual({});
  });
  it('a pinned name always fills its pin; a forgotten one suggests nothing', () => {
    const l = learnedNames(d).find(x => x.key === 'almuerzo')!;
    const pinned = data(d.expenses, setPinned(d, { ...l, options: l.options.filter(o => o.cat === C2) }, true).settings);
    expect(matchName(pinned, 'almuerzo').sure?.options[0].p).toBe(P2);
    const gone = data(d.expenses, setForgot(d, 'uber', true).settings);
    expect(suggest(gone, 'ub').map(x => x.key)).toEqual(['uber eats']);
    expect(matchName(gone, 'Uber')).toEqual({});
  });
  it('skips split parts and keeps what no longer exists as it was', () => {
    expect(learnedNames(data([ex('Mercado', P, C, { split: 's1' })]))).toEqual([]);
    const now = { p: P, a: A, cat: C, sub: '', tags: [] };
    expect(usable(base, { p: 'gone', a: 'gone', cat: 'Nope', sub: 'x', tags: ['nope'] }, now)).toEqual(now);
  });
  it('a hand-made autofill fills on its own and can be renamed', () => {
    const f = { p: P2, a: A, cat: C2, sub: '', tags: [] };
    const made = data([], saveOwn(base, 'Gimnasio', f).settings);
    expect(learnedNames(made)).toMatchObject([{ key: 'gimnasio', name: 'Gimnasio', count: 0, pinned: true }]);
    expect(matchName(made, 'gimnasio ').sure?.options[0].p).toBe(P2);
    expect(suggest(made, 'gim').map(l => l.name)).toEqual(['Gimnasio']);
    const renamed = data([], saveOwn(made, 'Gym', f, 'gimnasio').settings);
    expect(learnedNames(renamed).map(l => l.key)).toEqual(['gym']);
  });
  it('a different pocket or account is still the same; different tags are not', () => {
    const t = data([ex('Wagon', P, C, { a: 'x', tags: ['viaje'] }), ex('Wagon', P2, C, { tags: ['viaje'] }), ex('Wagon', P, C)]);
    const w = learnedNames(t);
    expect(w).toHaveLength(1);
    expect(w[0].count).toBe(2);
    expect(w[0].options[0].tags).toEqual(['viaje']);
    expect(matchName(t, 'wagon').sure).toBeTruthy();
  });
});
