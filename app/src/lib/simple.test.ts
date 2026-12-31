import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Account, Data } from './types';
import { emptyData, sampleData } from './seed';
import { runSchedule, isAuto } from './schedule';
import { addSimple, byFolder, dropSimple, editSimple, limitState, putBack, ruleOf, simpleCats, spentIn, versusBefore, type SimpleDraft } from './simple';

const blank = (): Data => emptyData(sampleData());
const draft = (p: Partial<SimpleDraft> = {}): SimpleDraft => ({ amt: 18000, date: '2026-12-10', note: '', cat: 'Food & dining', acct: '', every: false, ...p });
const add = (d: Data, p: Partial<SimpleDraft> = {}) => { const r = addSimple(d, draft(p)); return { d: { ...d, ...r.patch } as Data, id: r.id }; };
const bank = { id: 'b1', name: 'Bank', type: 'bank', bal: 100000 } as unknown as Account;

describe('simple mode', () => {
  it('offers the five usual folders and hides the rest behind More', () => {
    const { first, more } = simpleCats(blank());
    expect(first).toHaveLength(5);
    expect(first.slice(0, 2)).toEqual(['Food & dining', 'Groceries']);
    expect([...first, ...more].sort()).toEqual(blank().cats.map(k => k.name).sort());
    expect(simpleCats({ cats: [{ name: 'Mine', subs: [] }, { name: 'Home', subs: [] }] })).toEqual({ first: ['Home', 'Mine'], more: [] });
  });

  it('the limit: blue, yellow from 80%, red only once over it', () => {
    expect(limitState(790, 1000)).toMatchObject({ left: 210, over: false, tone: 'blue' });
    expect(limitState(800, 1000).tone).toBe('yellow');
    expect(limitState(1000, 1000)).toMatchObject({ left: 0, over: false, tone: 'yellow', used: 1 });
    expect(limitState(1200, 1000)).toMatchObject({ left: -200, over: true, tone: 'red', used: 1 });
  });

  it('compares this month with the same days of last month, and a past month whole', () => {
    let d = blank();
    for (const [date, amt] of [['2026-10-05', 700], ['2026-11-05', 100], ['2026-11-25', 1000], ['2026-12-03', 40]] as const) d = add(d, { date, amt }).d;
    expect(versusBefore(d, '2026-12', '2026-12-10')).toBe(40 - 100);
    expect(versusBefore(d, '2026-11', '2026-12-10')).toBe(1100 - 700);
    expect(versusBefore(d, '2026-10', '2026-12-10')).toBeNull();
  });

  it('moves the account when there is one, and gives it back', () => {
    const d0 = { ...blank(), accounts: [bank] };
    const a = add(d0, { acct: 'b1' });
    expect(a.d.accounts[0].bal).toBe(82000);
    const e = { ...a.d, ...editSimple(a.d, a.id, draft({ acct: 'b1', amt: 20000 })) } as Data;
    expect(e.accounts[0].bal).toBe(80000);
    const gone = dropSimple(e, a.id).patch;
    expect(gone.accounts![0].bal).toBe(100000);
    expect(({ ...gone, ...putBack({ ...e, ...gone }, e.expenses[0]) }).accounts![0].bal).toBe(80000);
  });

  it('every month: writes the next ones on their own, without any account', () => {
    const { d, id } = add(blank(), { date: '2026-10-31', every: true, note: 'Gym', cat: 'Health' });
    expect(isAuto(d.bills[0], d)).toBe(true);
    const after = { ...d, ...runSchedule(d, '2026-12-10') } as Data;
    expect(after.expenses.map(e => e.date).sort()).toEqual(['2026-10-31', '2026-11-30']);
    expect(after.expenses.every(e => e.cat === 'Health' && e.note === 'Gym' && e.a === '')).toBe(true);
    // Run again: nothing twice.
    expect(({ ...after, ...runSchedule(after, '2026-12-10') } as Data).expenses).toHaveLength(2);
    // Deleting an old one leaves it repeating; deleting the latest stops it, and Undo brings both back.
    expect(dropSimple(after, id).stopped).toBeUndefined();
    const last = after.expenses.find(e => e.date === '2026-11-30')!, r = dropSimple(after, last.id);
    expect(r.patch.bills).toEqual([]);
    expect(putBack({ ...after, ...r.patch } as Data, last, r.stopped).bills).toHaveLength(1);
  });

  it('a bill made in the detailed app survives deleting its expense here', () => {
    const { d, id } = add({ ...blank(), accounts: [bank] }, { acct: 'b1', every: true });
    const d2 = { ...d, bills: d.bills.map(b => ({ ...b, simple: undefined })) };
    expect(dropSimple(d2, id)).toMatchObject({ stopped: undefined });
    expect(dropSimple(d2, id).patch.bills).toBeUndefined();
  });

  it('editing: the latest one changes what comes next, an older one only itself, and the switch stops it', () => {
    const { d, id } = add(blank(), { date: '2026-11-05', every: true });
    const d2 = { ...d, ...runSchedule(d, '2026-12-10') } as Data, last = d2.expenses.find(e => e.date === '2026-12-05')!;
    expect(editSimple(d2, id, draft({ date: '2026-11-05', amt: 5, every: true })).bills![0].amt).toBe(18000);
    expect(editSimple(d2, last.id, draft({ date: '2026-12-05', amt: 5, every: true })).bills![0].amt).toBe(5);
    expect(editSimple(d2, last.id, draft({ date: '2026-12-05', every: false })).bills).toEqual([]);
    expect(ruleOf(d2, last)?.id).toBe(d.bills[0].id);
  });

  it('editing keeps the subcategory and the name while the folder is the same', () => {
    const a = add(blank()), d = { ...a.d, expenses: a.d.expenses.map(e => ({ ...e, sub: 'Coffee', note: 'Juan' })) } as Data;
    expect(editSimple(d, a.id, draft({ note: 'Juan', amt: 9 })).expenses![0]).toMatchObject({ sub: 'Coffee', note: 'Juan', amt: 9 });
    expect(editSimple(d, a.id, draft({ note: '', cat: 'Home' })).expenses![0]).toMatchObject({ cat: 'Home', sub: '', note: 'Home' });
  });

  it('adds up each folder, most first', () => {
    let d = add(blank(), { amt: 10 }).d; d = add(d, { amt: 30, cat: 'Home' }).d; d = add(d, { amt: 5 }).d;
    expect(byFolder(d, '2026-12')).toEqual([{ name: 'Home', amt: 30 }, { name: 'Food & dining', amt: 15 }]);
    expect(spentIn(d, '2026-12')).toBe(45);
  });

  it('every month on an old expense starts from the next one, without filling in the months gone by', () => {
    const { d } = add(blank(), { date: '2026-10-10', every: true, today: '2026-12-31' });
    expect(({ ...d, ...runSchedule(d, '2026-12-31') } as Data).expenses).toHaveLength(1);
    expect(({ ...d, ...runSchedule(d, '2027-01-10') } as Data).expenses.map(e => e.date)).toContain('2027-01-10');
  });

  it('turning off every month keeps a bill made in Detailed mode', () => {
    const { d, id } = add(blank(), { every: true });
    const detailed = { ...d, bills: d.bills.map(b => ({ ...b, simple: undefined })) } as Data;
    expect(editSimple(detailed, id, draft()).bills).toMatchObject([{ auto: false }]);
    expect(editSimple(d, id, draft()).bills).toEqual([]);
  });
});
