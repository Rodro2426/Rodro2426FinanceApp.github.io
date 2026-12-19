import 'fake-indexeddb/auto';
import { latestRate } from './trm';
import { describe, expect, it } from 'vitest';
import type { Bill, Data } from './types';
import { makeCtx } from './dates';
import { emptyData, sampleData } from './seed';
import { freeView } from './free';
import { billRows } from './bills';
import { amtOf, applyOccurrence, handledIn, offIn, runSchedule, undoOccurrence, whenText, yearAmt } from './schedule';
import { lumpy, monthlyFor, runSetAside, startSaving, stopSaving } from './setAside';
import { comingUp, leftForYear, planOut, planVsReal, yearMonths, yearTable } from './yearPlan';

const apply = (d: Data, p: Partial<Data> | null): Data => ({ ...d, ...(p ?? {}) });
const predial: Bill = { id: 'pred', name: 'Predial', kind: 'Bill', amt: 1200000, dueDay: 10, hue: 30, paidMonths: [], months: [2], acct: 'bank', auto: true, cat: 'Taxes', start: '2026-01-01' };
function base(bal = 5000000, bills: Bill[] = [predial]): Data {
  const e = emptyData(sampleData());
  return {
    ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '3000000',
    pockets: [{ id: 'food', name: 'Food', weeklyStr: '100000', hue: 60 }],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal, hue: 85 }],
    expenses: [], incomes: [], moves: [], bills, goals: [], monthIncome: undefined, notifications: []
  };
}

describe('items that fall in some months, or change every month', () => {
  it('happens only in its months', () => {
    expect(offIn(predial, '2026-02')).toBe(false);
    expect(offIn(predial, '2026-03')).toBe(true);
    expect(handledIn(predial, '2026-03')).toBe(true);
    expect(yearAmt(predial)).toBe(1200000);
    expect(whenText(predial)).toMatch(/^Only in /);
  });
  it('a month at 0 in a changing amount does not happen; the others use their own amount', () => {
    const b: Bill = { ...predial, months: undefined, amts: [100, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 300] };
    expect(amtOf(b, '2026-02')).toBe(200);
    expect(offIn(b, '2026-03')).toBe(true);
    expect(yearAmt(b)).toBe(600);
    expect(lumpy(b)).toBe(true);
    expect(lumpy({ ...predial, months: undefined })).toBe(false);
  });
  it('runs automatically in its month only', () => {
    const d = base();
    // Started after February's day: March and April have nothing to run.
    const late = base(5000000, [{ ...predial, start: '2026-02-11' }]);
    expect(runSchedule(late, '2026-04-15')?.expenses ?? []).toHaveLength(0);
    const feb = apply(d, runSchedule(d, '2026-02-15'));
    expect(feb.expenses.filter(e => e.ruleId === 'pred')).toHaveLength(1);
    expect(feb.expenses[0].amt).toBe(1200000);
  });
  it("isn't a bill to pay in the months it doesn't fall in", () => {
    const d = base();
    expect(billRows(d, makeCtx(4, '2026-03-05')).map(r => r.id)).not.toContain('pred');
    expect(billRows(d, makeCtx(4, '2026-02-05')).map(r => r.id)).toContain('pred');
    expect(freeView(d, makeCtx(4, '2026-03-05')).parts.some(p => p.ref === 'pred')).toBe(false);
  });
});

describe('saving for an item ("Save for this")', () => {
  it('sets aside a twelfth of the year each month, once a month', () => {
    const d = apply(base(), startSaving(base(), predial));
    expect(monthlyFor(d, predial)).toBe(100000);
    const g = d.goals[0];
    expect(g).toMatchObject({ bill: 'pred', monthly: 100000, saved: 0 });
    const d1 = apply(d, runSetAside(d, '2026-03-02'));
    expect(d1.goals[0].saved).toBe(100000);
    expect(runSetAside(d1, '2026-03-20')).toBeNull();
    const d2 = apply(d1, runSetAside(d1, '2026-04-01'));
    expect(d2.goals[0].saved).toBe(200000);
  });
  it('never sets aside more than a year of the item', () => {
    let d = apply(base(), startSaving(base(), predial));
    d = { ...d, goals: [{ ...d.goals[0], saved: 1150000 }] };
    d = apply(d, runSetAside(d, '2026-05-01'));
    expect(d.goals[0].saved).toBe(1200000);
  });
  it('the saved money pays the item, and undoing it gives it back', () => {
    let d = apply(base(), startSaving(base(), predial));
    d = { ...d, goals: [{ ...d.goals[0], saved: 1000000 }] };
    const paid = apply(d, applyOccurrence(d, predial, '2026-02', '2026-02-10'));
    expect(paid.goals[0].saved).toBe(0);
    expect(paid.goals[0].used?.['2026-02']).toBe(1000000);
    const undone = apply(paid, undoOccurrence(paid, paid.bills[0], '2026-02'));
    expect(undone.goals[0].saved).toBe(1000000);
  });
  it('the month it falls in only counts what the goal has not saved yet', () => {
    const c = makeCtx(4, '2026-02-05');
    const d0 = base();
    let d = apply(d0, startSaving(d0, predial));
    d = { ...d, goals: [{ ...d.goals[0], saved: 1000000 }] };
    const bill = freeView(d, c).parts.find(p => p.ref === 'pred');
    expect(bill?.amt).toBe(-200000);
    // The goal line and the bill line together still take the whole bill once.
    expect(freeView(d, c).left).toBe(freeView(d0, c).left);
  });
  it('stopping keeps money already saved as an ordinary goal', () => {
    let d = apply(base(), startSaving(base(), predial));
    expect(apply(d, stopSaving(d, 'pred')).goals).toHaveLength(0);
    d = { ...d, goals: [{ ...d.goals[0], saved: 5000 }] };
    const kept = apply(d, stopSaving(d, 'pred')).goals[0];
    expect(kept.saved).toBe(5000);
    expect(kept.bill).toBeUndefined();
  });
});

describe('the year', () => {
  it('plans each month with its pockets and the bills that fall in it', () => {
    const d = base();
    expect(planOut(d, '2026-02')).toBeGreaterThan(planOut(d, '2026-03'));
  });
  it('left for the year: real months before, plan after', () => {
    const d = { ...base(), expenses: [{ id: 'e', ts: 1, p: 'food', a: 'bank', amt: 50000, note: '', date: '2026-01-10', tags: [], cat: 'Supermarket', sub: '' }] };
    const ms = yearMonths(d, '2026', '2026-02-05');
    expect(ms[0]).toMatchObject({ past: true, outReal: 50000 });
    expect(ms[1].now).toBe(true);
    const left = leftForYear(ms);
    const expect0 = (0 - 50000) + (ms[1].inPlan - ms[1].outPlan) + ms.slice(2).reduce((a, m) => a + m.inPlan - m.outPlan, 0);
    expect(left).toBeCloseTo(expect0, 0);
  });
  it('the table plans the bill in its month and greys the months ahead', () => {
    const g = yearTable(base(), '2026', '2026-01-15').find(x => x.id === '_fixed')!;
    const row = g.rows.find(r => r.name === 'Taxes')!;
    expect(row.cells[1]).toMatchObject({ v: 1200000, future: true });
    expect(row.cells[2].v).toBe(0);
    expect(row.total).toBe(1200000);
  });
  it('coming up lists the item with what is saved for it', () => {
    let d = apply(base(), startSaving(base(), predial));
    d = { ...d, goals: [{ ...d.goals[0], saved: 300000 }] };
    expect(comingUp(d, '2026-01-15')[0]).toMatchObject({ month: '2026-02', amt: 1200000, saved: 300000 });
  });
});

describe('dollar items and the goal', () => {
  it('a dollar item saves in your own money, not in dollars', () => {
    const d0 = base(5000000, [{ ...predial, amt: 300, currency: 'USD' }]);
    const rate = latestRate(d0);
    const usd = d0.bills[0];
    expect(monthlyFor(d0, usd)).toBe(Math.ceil((300 * rate) / 12));
    const d = apply(d0, startSaving(d0, usd));
    expect(d.goals[0].target).toBe(Math.round(300 * rate));
  });
  it('a month at 0 and the rest of the year still add up to the yearly cost', () => {
    const b: Bill = { ...predial, months: undefined, amts: [0, 100000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 200000] };
    expect(yearAmt(b)).toBe(300000);
    expect(monthlyFor(base(5000000, [b]), b)).toBe(25000);
  });
});

describe('plan against real for the year', () => {
  const m = (month: string, past: boolean, now: boolean, outReal: number, outPlan: number, inReal = 0, inPlan = 0) => ({ month, past, now, outReal, outPlan, inReal, inPlan });
  const ms = [m('2026-01', true, false, 900, 1000, 2000, 2000), m('2026-02', true, false, 1200, 1000, 2000, 2000), m('2026-03', false, true, 300, 1000, 0, 2000), m('2026-04', false, false, 0, 1000, 0, 2500)];
  it('counts past months whole and only the part of this month gone by', () => {
    const r = planVsReal(ms, 'out', 0.5);
    expect(r).toEqual({ realToDate: 2400, planToDate: 2500, diff: -100, yearPlan: 4000, expected: 900 + 1200 + 1000 + 1000 });
  });
  it('works for income too', () => {
    const r = planVsReal(ms, 'in', 1);
    expect([r.realToDate, r.planToDate, r.diff, r.yearPlan, r.expected]).toEqual([4000, 6000, -2000, 8500, 2000 + 2000 + 2000 + 2500]);
  });
});
