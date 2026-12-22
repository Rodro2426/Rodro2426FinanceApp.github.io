import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { makeCtx } from './dates';
import { emptyData, sampleData } from './seed';
import { coverView, freeView } from './free';
import { monthSummary } from './plan';
import { offerGoal, saveToGoal, setAsideIn } from './goals';
import { deleteAccount, goalBoxes, goalsUnder, heldIn, inBoxes, payable, takeFromGoal, undoMove } from './boxes';
import { moneyToDate } from './monthChange';
import { runInterest } from './interest';
import { applyOccurrence, undoOccurrence } from './schedule';

const c = makeCtx(4, '2026-11-04');
const go = (d: Data, p: Partial<Data>): Data => ({ ...d, ...p });
function base(saved = 0): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '1000000', pockets: [{ id: 'food', name: 'Food', weeklyStr: '60000', hue: 60 }],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 2000000, hue: 85 }], expenses: [], incomes: [], payments: [], moves: [], bills: [], monthIncome: undefined,
    goals: [{ id: 'trip', name: 'Trip', saved, target: 1000000, months: 6, hue: 30 }, { id: 'sos', name: 'SOS', saved: 0, target: 1000000, months: 6, hue: 90 }] };
}
const put = (d: Data, amt = 300000, goal = 'trip', id?: string) => go(d, setAsideIn(d, c, { goal, amt, acct: 'bank', box: id ? { id } : { name: 'Trip', rate: 9 } }));
const bal = (d: Data, id: string) => d.accounts.find(a => a.id === id)!.bal;

describe('goal money in boxes', () => {
  it('a new box takes the money out of the account, and it stops counting everywhere exactly once', () => {
    const d0 = base(), d = put(d0), box = d.accounts[1];
    expect(box).toMatchObject({ name: 'Trip', box: 'bank', bal: 300000, rate: 9, hue: 30 });
    expect(bal(d, 'bank')).toBe(1700000);
    expect(d.goals[0].saved).toBe(300000);
    expect(freeView(d, c).left).toBe(freeView(d0, c).left - 300000);
    expect(coverView(d, c).left).toBe(coverView(d0, c).left - 300000);
    expect(monthSummary(d, c).real).toBe(monthSummary(d0, c).real + 300000);
    expect(freeView(d, c).parts.some(p => p.ref === box.id || p.kind === 'goal')).toBe(false);
    // Same as saving it without a box, and leaving the goal's line out can't make it spendable.
    expect(freeView(d, c).left).toBe(freeView(go(d0, saveToGoal(d0, c, 'trip', 300000)), c).left);
    const off = go(d, { settings: { ...d.settings, freeOff: ['goal:trip'] } });
    expect(freeView(off, c).left).toBe(freeView(d, c).left);
    expect(monthSummary(off, c).real).toBe(monthSummary(d, c).real);
  });

  it('a box with its own money and two goals keeps each part apart', () => {
    const d1 = put(base()), id = d1.accounts[1].id;
    const d = put(go(d1, { accounts: d1.accounts.map(a => (a.id === id ? { ...a, bal: a.bal + 50000 } : a)) }), 100000, 'sos', id);
    expect(bal(d, id)).toBe(450000);
    expect(heldIn(d, id)).toBe(400000);
    expect(goalsUnder(d, 'bank').map(x => x.amt)).toEqual([300000, 100000]);
    expect(freeView(d, c).parts.find(p => p.ref === id)!.amt).toBe(50000);
  });

  it('taking it out goes back to the account; money in no box goes first', () => {
    const d0 = put(base(100000)), id = d0.accounts[1].id, d = go(d0, takeFromGoal(d0, 'trip', 150000));
    expect([d.goals[0].saved, bal(d, id), bal(d, 'bank')]).toEqual([250000, 250000, 1750000]);
    const e = go(d0, takeFromGoal(d0, 'trip', 999999999, 'bank'));
    expect([e.goals[0].saved, bal(e, id), bal(e, 'bank'), inBoxes(e, 'trip')]).toEqual([100000, 0, 2000000, 0]);
  });

  it('money the goal already had can be placed in a box without saving it again', () => {
    const d0 = base(400000), d = go(d0, setAsideIn(d0, c, { goal: 'trip', amt: 400000, acct: 'bank', box: { name: 'T', rate: 0 }, kept: true }));
    expect(d.goals[0].saved).toBe(400000);
    expect(freeView(d, c).left).toBe(freeView(d0, c).left);
    const u = go(d, undoMove(d, d.payments[0].id));
    expect([u.goals[0].saved, inBoxes(u, 'trip'), bal(u, 'bank')]).toEqual([400000, 0, 2000000]);
  });

  it('interest on goal money is the goal\'s, shared by how much of the box is its, and stays out of what you can spend', () => {
    const d1 = put(base()), id = d1.accounts[1].id, on = (d: Data) => go(d, { accounts: d.accounts.map(a => (a.id === id ? { ...a, accruedTo: '2026-11-04' } : a)) });
    const d0 = on(d1), d = go(d0, runInterest(d0, '2026-11-14')!), gain = bal(d, id) - 300000;
    expect(gain).toBeGreaterThan(700);
    expect(d.goals[0].saved).toBeCloseTo(300000 + gain, 4);
    expect(freeView(d, c).left).toBeCloseTo(freeView(d0, c).left, 4);
    // A third of the box is a goal's: a third of the interest too, and the other goal gets nothing.
    const s0 = on(go(d1, { accounts: d1.accounts.map(a => (a.id === id ? { ...a, bal: 900000 } : a)) })), s = go(s0, runInterest(s0, '2026-11-14')!);
    expect(s.goals[0].saved - 300000).toBeCloseTo((bal(s, id) - 900000) / 3, 4);
    expect(s.goals[1].saved).toBe(0);
    // Day by day adds the same as all at once: no pesos lost to rounding.
    let day = d0; for (let i = 5; i <= 14; i++) day = go(day, runInterest(day, `2026-11-${String(i).padStart(2, '0')}`)!);
    expect(day.goals[0].saved).toBeCloseTo(d.goals[0].saved, 4);
    // Taking out all of it, as shown, leaves nothing behind.
    const e = go(d, takeFromGoal(d, 'trip', Math.round(d.goals[0].saved)));
    expect([e.goals[0].saved, e.goals[0].at]).toEqual([0, {}]);
    expect(bal(e, id)).toBeCloseTo(0, 1);
  });

  it('two goals and loose money in one box over a whole month: partial take-out and its undo keep every peso', () => {
    const d1 = put(base()), id = d1.accounts[1].id;
    let d = put(go(d1, { accounts: d1.accounts.map(a => (a.id === id ? { ...a, bal: a.bal + 100000 } : a)) }), 200000, 'sos', id);
    d = go(d, { accounts: d.accounts.map(a => (a.id === id ? { ...a, accruedTo: '2027-01-31' } : a)) });
    for (let i = 1; i <= 28; i++) d = go(d, runInterest(d, `2027-02-${String(i).padStart(2, '0')}`)!);
    // 600.000 in the box: 300.000 trip, 200.000 sos, 100.000 free, so 3 : 2 : 1 after February too.
    const b = bal(d, id), [trip, sos] = d.goals.map(g => g.saved);
    expect([trip / b, sos / b]).toEqual([expect.closeTo(1 / 2, 8), expect.closeTo(1 / 3, 8)]);
    expect([inBoxes(d, 'trip'), inBoxes(d, 'sos')]).toEqual([expect.closeTo(trip, 4), expect.closeTo(sos, 4)]);
    const e = go(d, takeFromGoal(d, 'trip', 1000)), u = go(e, undoMove(e, e.payments[e.payments.length - 1].id));
    expect([e.goals[0].saved, bal(e, id)]).toEqual([expect.closeTo(trip - 1000, 4), expect.closeTo(b - 1000, 1)]);
    expect([u.goals[0].saved, bal(u, id)]).toEqual([expect.closeTo(trip, 4), expect.closeTo(b, 1)]);
  });

  it('paying a linked item with a goal that has fractions, then undoing it, gives back exactly what it had', () => {
    const bill = { id: 'soat', name: 'SOAT', kind: 'Bill' as const, amt: 500000, dueDay: 5, acct: 'bank', hue: 30, paidMonths: [] as string[], auto: true };
    const d1 = put(base()), id = d1.accounts[1].id;
    // Interest left the goal with 300.000,4 and the whole box is its.
    const d = go(d1, { bills: [bill], accounts: d1.accounts.map(a => (a.id === id ? { ...a, bal: 300000.4 } : a)), goals: d1.goals.map(g => (g.id === 'trip' ? { ...g, bill: 'soat', saved: 300000.4, at: { [id]: 300000.4 } } : g)) });
    const paid = go(d, applyOccurrence(d, bill, '2026-11', '2026-11-05')), u = go(paid, undoOccurrence(paid, paid.bills[0], '2026-11'));
    expect(u.goals[0].saved).toBeCloseTo(300000.4, 4);
    expect(bal(u, id)).toBeCloseTo(300000.4, 4);
  });

  it('undoing the move, or deleting the box, takes it out of the goal', () => {
    const d = put(base()), u = go(d, undoMove(d, d.payments[0].id));
    expect([u.goals[0].saved, bal(u, 'bank'), goalBoxes(u, 'trip').length]).toEqual([0, 2000000, 0]);
    const t = go(d, takeFromGoal(d, 'trip', 100000)), back = go(t, undoMove(t, t.payments[1].id));
    expect([back.goals[0].saved, inBoxes(back, 'trip'), bal(back, 'bank')]).toEqual([300000, 300000, 1700000]);
    const x = go(d, deleteAccount(d, d.accounts[1].id));
    expect([x.goals[0].saved, x.goals[0].at, x.accounts.length]).toEqual([0, {}, 1]);
  });

  it('paying the item a goal saves for brings the money back to the account it is paid from', () => {
    const b = { id: 'soat', name: 'SOAT', amt: 200000, dueDay: 4, kind: 'Bill' as const, auto: true, acct: 'bank', hue: 1, paidMonths: [] };
    const d0 = put(base()), d1 = go(d0, { bills: [b], goals: d0.goals.map(g => (g.id === 'trip' ? { ...g, bill: 'soat' } : g)) });
    const d = go(d1, applyOccurrence(d1, b, '2026-11', '2026-11-04'));
    expect([d.goals[0].saved, bal(d, 'bank'), bal(d, d.accounts[1].id)]).toEqual([100000, 1700000, 100000]);
    expect(d.goals[0].used).toEqual({ '2026-11': 200000 });
  });

  it('asks after an income only when a goal still needs money', () => {
    const inc = { id: 'i1', ts: 1, a: 'bank', amt: 500000, note: 'Pay', date: '2026-11-04' };
    const d = go(base(), { incomes: [inc] });
    expect(offerGoal(d, 'i1').settings?.goalOffer).toBe('i1');
    expect(offerGoal(go(d, { goals: [] }), 'i1')).toEqual({});
    expect(offerGoal(go(d, { accounts: d.accounts.map(a => ({ ...a, notMine: true })) }), 'i1')).toEqual({});
  });
});

// Cases that once lost or doubled money.
describe('goal money in boxes: undo edges', () => {
  // 100k loose + 300k boxed; taking 300k out leaves 100k, all in the box. Undoing the first move can't pull 300k from it.
  it('undoing a set-aside after part was taken out never leaves a box negative', () => {
    const d1 = put(base(100000)), box = d1.accounts[1].id;
    const d2 = go(d1, takeFromGoal(d1, 'trip', 300000)), d = go(d2, undoMove(d2, d2.payments[0].id));
    expect([bal(d, box), bal(d, 'bank'), d.goals[0].saved]).toEqual([100000, 1900000, 100000]); // refused: nothing changed
  });

  // 300k boxed pays a 200k bill on the 4th; the bill is undone, then the automatic take-out too: the goal still has 300k.
  it('undoing a bill and its take-out does not count the goal money twice', () => {
    const b = { id: 'soat', name: 'SOAT', amt: 200000, dueDay: 4, kind: 'Bill' as const, auto: true, acct: 'bank', hue: 1, paidMonths: [] };
    const d0 = put(base()), d1 = go(d0, { bills: [b], goals: d0.goals.map(g => (g.id === 'trip' ? { ...g, bill: 'soat' } : g)) });
    const d2 = go(d1, applyOccurrence(d1, b, '2026-11', '2026-11-04'));
    const d3 = go(d2, undoOccurrence(d2, d2.bills[0], '2026-11'));
    expect([d3.goals[0].saved, inBoxes(d3, 'trip'), bal(d3, 'bank'), d3.payments.length]).toEqual([300000, 300000, 1700000, 1]);
    // While the item is still paid, its take-out can't be undone on its own.
    expect(undoMove(d2, d2.payments[1].id)).toEqual({});
  });

  // bank 2.000.000, goal 400k with its 400k in a box marked "isn't mine": counted money is 1.600.000, not reduced again.
  it('goal money in a box that is not yours is not subtracted a second time', () => {
    const d0 = put(base(), 400000), d = go(d0, { accounts: d0.accounts.map(a => (a.box ? { ...a, notMine: true } : a)) });
    const s = monthSummary(d, c);
    expect(s.balance - s.goals).toBe(1600000);
  });

  it('a box with goal money is not offered to pay with, and the plan does not hand it out', () => {
    const d = put(base()), id = d.accounts[1].id;
    expect(payable(d).map(a => a.id)).toEqual(['bank']);
    expect(payable(d, id).length).toBe(2);
    expect(moneyToDate(d)).toBe(1700000);
  });
});
