import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { emptyData, sampleData } from './seed';
import { ctxAt } from './dates';
import { monthPlanOf, num } from './derive';
import { makeAccount, makeIncome } from './setup';
import { allDebts, applyMonthChange, applyRestOfMonth, daysLeft, moneyToDate, owedToYou, remainingAmounts, monthAmounts, needsMonthChange, perDayWeek, prevMonth, recommend, sliderStep } from './monthChange';
import { baseIncome, setMonthIncome } from './salary';

const world = (): Data => {
  const e = emptyData(sampleData());
  const acct = makeAccount(e, 'Bancolombia', 0);
  const made = makeIncome(4_200_000, 'month', 30, acct.id, '2026-11-01');
  return {
    ...e, settings: { ...e.settings, currency: 'COP' }, accounts: [acct], incomeStr: made.incomeStr, bills: made.bills,
    pockets: [
      { id: 'food', name: 'Food', weeklyStr: '450000', hue: 30, period: 'half' },
      { id: 'bus', name: 'Bus', weeklyStr: '300000', hue: 220, period: 'month' },
      { id: 'fun', name: 'Fun', weeklyStr: '100000', hue: 300 }
    ],
    expenses: [{ id: 'x', ts: 0, p: 'fun', a: acct.id, amt: 20_000, note: '', date: '2026-11-20', tags: [], cat: '', sub: '' }]
  };
};
const c = ctxAt('2026-12-01');

describe('month change', () => {
  it('opens on its own early in a new month, once, only for someone who used the app before', () => {
    const d = world();
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(needsMonthChange(d, '2026-12-01')).toBe(true);
    expect(needsMonthChange(d, '2026-12-11')).toBe(false); // later in the month it's only from Budget
    expect(needsMonthChange({ ...d, settings: { ...d.settings, monthChange: '2026-12' } }, '2026-12-02')).toBe(false);
    expect(needsMonthChange({ ...d, expenses: [] }, '2026-12-01')).toBe(false); // started this month
  });

  it('the recommendation leaves the debt out of the pockets, cutting each in proportion, in whole pesos', () => {
    const d = world();
    const amounts = { food: 900_000, bus: 300_000, fun: 400_000 };
    expect(recommend(d, 3_000_000, amounts, 1_000_000)).toEqual(amounts); // already fits
    const r = recommend(d, 2_000_000, amounts, 1_000_000);
    expect(r.food + r.bus + r.fun).toBe(1_000_000);
    expect(r.food).toBeGreaterThan(r.fun);
    expect(Object.values(r).every(v => Number.isInteger(v) && v >= 0)).toBe(true);
    expect(Object.values(recommend(d, 500_000, amounts, 1_000_000)).every(v => v === 0)).toBe(true); // owes more than comes in
  });

  it('saving sets each pocket so this month plans exactly the chosen amount, and only this month gets the income', () => {
    const d = world();
    const amounts = { ...monthAmounts(d, c), food: 1_200_000, bus: 350_000 };
    const after = { ...d, ...applyMonthChange(d, c, { income: 6_300_000, normal: false, amounts }) } as Data;
    expect(baseIncome(after, '2026-12')).toBe(6_300_000);
    expect(baseIncome(after, '2027-01')).toBe(4_200_000); // the prima month doesn't become the normal income
    expect(after.incomeStr).toBe(d.incomeStr);
    const plan = (id: string) => monthPlanOf(after.pockets.find(p => p.id === id)!, c);
    expect(plan('food')).toBe(1_200_000);
    expect(plan('bus')).toBe(350_000);
    expect(after.pockets.find(p => p.id === 'fun')).toBe(d.pockets.find(p => p.id === 'fun')); // untouched
    expect(after.settings.monthChange).toBe('2026-12');
  });

  it('a new normal income moves the salary too; the same income as normal leaves no month entry', () => {
    const d = world();
    const after = { ...d, ...applyMonthChange(d, c, { income: 5_000_000, normal: true }) } as Data;
    expect(num(after.incomeStr)).toBe(5_000_000);
    expect(after.bills.find(b => b.salary)?.amt).toBe(5_000_000);
    expect(after.monthIncome?.['2026-12']).toBeUndefined();
  });

  it('lists every debt carried into the month, soonest first, also ones due later', () => {
    const d = world();
    const card = { id: 'v', name: 'Visa', kind: 'Visa', type: 'card' as const, bal: 1_500_000, hue: 0, payDay: 15 };
    const mine = { ...d, accounts: [...d.accounts, card, { ...card, id: 'n', name: 'Not mine', notMine: true }],
      debts: [{ id: 'o', ts: 0, dir: 'owe' as const, name: 'Ana', amt: 200_000, date: '2026-11-10', due: '2026-12-20', pays: [] },
        { id: 'l', ts: 0, dir: 'owe' as const, name: 'Later', amt: 90_000, date: '2026-11-10', due: '2027-02-01', pays: [] }] };
    const due = allDebts(mine, '2026-12-01');
    expect(due.map(x => [x.name, x.amt])).toEqual([['Visa', 1_500_000], ['Ana', 200_000], ['Later', 90_000]]);
  });

  it('per day and per week, and a slider step that suits the income', () => {
    const d = world();
    expect(perDayWeek(d, 1_240_000, '2026-12')).toEqual({ day: 40_000, week: 280_000 });
    expect(sliderStep('COP')).toBe(500);
    expect(sliderStep('USD')).toBe(0.5);
    expect(sliderStep('EUR')).toBe(0.5);
  });

  it('a weekly pocket plans the chosen month amount to the peso (rounded per-week amount)', () => {
    const d = world();
    for (const v of [137_000, 1_000_001, 333_333]) {
      const after = { ...d, ...applyMonthChange(d, c, { income: 4_200_000, normal: false, amounts: { fun: v } }) } as Data;
      expect(Math.abs(monthPlanOf(after.pockets.find(p => p.id === 'fun')!, c) - v)).toBeLessThanOrEqual(2); // weeks are 4.43 of a peso-rounded amount
    }
  });

  it('a pocket created mid-month (start) still plans exactly the chosen amount', () => {
    const d = world();
    const withStart = { ...d, pockets: d.pockets.map(p => p.id === 'food' ? { ...p, start: { from: '2026-12-01', amt: 100_000 } } : p) };
    const after = { ...withStart, ...applyMonthChange(withStart, c, { income: 4_200_000, normal: false, amounts: { food: 1_000_000 } }) } as Data;
    expect(monthPlanOf(after.pockets.find(p => p.id === 'food')!, c)).toBe(1_000_000);
  });

  it('keeps the "came in different" adjustments and the set day of the month entry', () => {
    const d = world();
    const withAdj = { ...d, ...setMonthIncome(d, '2026-12', 5_000_000, { fun: 50_000 }, '2026-12-10') } as Data;
    const after = { ...withAdj, ...applyMonthChange(withAdj, c, { income: 5_500_000, normal: false }) } as Data;
    expect(after.monthIncome?.['2026-12']).toEqual({ amt: 5_500_000, from: '2026-12-10', adj: { fun: 50_000 } });
  });

  it('salary already paid this month follows the new income and its account', () => {
    const d = world();
    const sal = d.bills.find(b => b.salary)!;
    const paid = { id: 'i1', ts: 0, a: d.accounts[0].id, amt: 4_200_000, note: '', date: '2026-12-01', ruleId: sal.id, ruleMonth: '2026-12' } as unknown as Data['incomes'][number];
    const w = { ...d, incomes: [paid], accounts: [{ ...d.accounts[0], bal: 4_200_000 }] };
    const after = { ...w, ...applyMonthChange(w, c, { income: 5_000_000, normal: false }) } as Data;
    expect(after.incomes[0].amt).toBe(5_000_000);
    expect(after.accounts[0].bal).toBe(5_000_000);
  });
});

it('a pocket given a new amount loses its "came in different" adjustment, so it is not counted twice', () => {
  const e = emptyData(sampleData());
  const d: Data = { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '4000000',
    pockets: [{ id: 'a', name: 'A', weeklyStr: '500000', hue: 1, period: 'month' }, { id: 'b', name: 'B', weeklyStr: '300000', hue: 2, period: 'month' }],
    monthIncome: { '2026-12': { amt: 4_500_000, from: '2026-12-01', adj: { a: 200_000, b: 100_000 } } } };
  const cc = ctxAt('2026-12-01');
  const after = { ...d, ...applyMonthChange(d, cc, { income: 4_500_000, normal: false, amounts: { a: 900_000 } }) } as Data;
  expect(after.monthIncome?.['2026-12']?.adj).toEqual({ b: 100_000 });
  const all = { ...d, ...applyMonthChange(d, cc, { income: 4_000_000, normal: false, amounts: { a: 900_000, b: 300_000 } }) } as Data;
  expect(all.monthIncome?.['2026-12']).toBeUndefined();
});

describe('any day of the month', () => {
  const base = (): Data => {
    const e = emptyData(sampleData());
    return { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '4000000', expenses: [], moves: [],
      accounts: [
        { id: 'b', name: 'Bank', kind: '', type: 'bank', bal: 2_000_000, hue: 1 },
        { id: 'c', name: 'Cash', kind: '', type: 'cash', bal: 100_000, hue: 1 },
        { id: 'x', name: 'Not mine', kind: '', type: 'bank', bal: 999_000, hue: 1, notMine: true },
        { id: 'v', name: 'Visa', kind: '', type: 'card', bal: 700_000, hue: 1, cutDay: 30, payDay: 15 }
      ],
      debts: [{ id: 'o', ts: 0, dir: 'owe', name: 'Ana', amt: 300_000, date: '2026-11-01', due: '2026-12-10', pays: [] }],
      pockets: [{ id: 'f', name: 'Food', weeklyStr: '930000', hue: 1, period: 'month' }, { id: 'g', name: 'Fun', weeklyStr: '310000', hue: 2, period: 'month' }] };
  };
  const cc = ctxAt('2026-12-20');

  it('what people owe you: open ones only, what is still owed, soonest pay-back first; counting it shrinks the pockets less', () => {
    const d = { ...base(), debts: [...base().debts!,
      { id: 'j', ts: 1, dir: 'owed' as const, name: 'Juan', amt: 500_000, date: '2026-11-20', pays: [{ id: 'p', ts: 2, amt: 100_000, date: '2026-12-01' }] },
      { id: 'm', ts: 2, dir: 'owed' as const, name: 'Mia', amt: 200_000, date: '2026-12-01', due: '2026-12-28', pays: [] },
      { id: 'z', ts: 3, dir: 'owed' as const, name: 'Paid', amt: 50_000, date: '2026-11-01', pays: [{ id: 'q', ts: 4, amt: 50_000, date: '2026-11-05' }] }] };
    expect(owedToYou(d).map(x => [x.name, x.amt])).toEqual([['Mia', 200_000], ['Juan', 400_000]]); // no date goes last
    // 2.1M today, 1M owed, pockets want 1.24M: short by 140k, so the pockets give it up. Counting the 600k people owe you, they fit.
    const start = remainingAmounts(d, cc), owe = allDebts(d, '2026-12-20').reduce((a, x) => a + x.amt, 0), theyOwe = owedToYou(d).reduce((a, x) => a + x.amt, 0);
    const without = recommend(d, moneyToDate(d), start, owe), withIt = recommend(d, moneyToDate(d) + theyOwe, start, owe);
    expect(Object.values(without).reduce((a, v) => a + v, 0)).toBe(1_100_000);
    expect(withIt).toEqual(start);
  });

  it('money to date counts your own accounts, not cards; debts are listed soonest first', () => {
    const d = base();
    expect(moneyToDate(d)).toBe(2_100_000);
    expect(allDebts(d, '2026-12-20').map(x => x.name)).toEqual(['Ana', 'Visa']); // Ana is due Dec 10, the Visa Dec 15
    expect(allDebts(d, '2026-12-20').reduce((a, x) => a + x.amt, 0)).toBe(1_000_000);
  });

  it('changing what is left only changes the rest of this month, by exactly that much', () => {
    const d = base();
    const before = remainingAmounts(d, cc);
    expect(before).toEqual({ f: 930_000, g: 310_000 });
    const after = { ...d, ...applyRestOfMonth(d, cc, { f: 800_000, g: 310_000 }, before) } as Data;
    expect(remainingAmounts(after, cc)).toEqual({ f: 800_000, g: 310_000 });
    expect(remainingAmounts(after, ctxAt('2027-01-05')).f).toBe(930_000); // next month is back to normal
    expect(after.pockets).toBe(d.pockets);
    expect(after.settings.monthChange).toBe('2026-12');
  });

  it('per day and per week use the days left', () => {
    const d = base();
    expect(daysLeft('2026-12-20')).toBe(12);
    expect(perDayWeek(d, 1_200_000, '2026-12', 12)).toEqual({ day: 100_000, week: 700_000 });
  });

  it('a pocket created mid-month joins with exactly what it has: saving it unmoved changes nothing, moving it adds only the difference', () => {
    const d = base();
    const mk = (extra: object) => ({ ...d, pockets: [...d.pockets, { id: 'n', name: 'New', weeklyStr: '310000', hue: 3, period: 'month', ...extra }] }) as Data;
    for (const extra of [{}, { start: { from: '2026-12-01', amt: 100_000 } }]) {
      const n = mk(extra), now = remainingAmounts(n, cc), old = remainingAmounts(d, cc);
      expect(now.f).toBe(old.f); expect(now.n).toBeGreaterThan(0);
      // unmoved: no adjustment at all
      const same = { ...n, ...applyRestOfMonth(n, cc, now, now) } as Data;
      expect(same.monthIncome?.[cc.month]?.adj ?? {}).toEqual({});
      expect(remainingAmounts(same, cc)).toEqual(now);
      // moved by -50k: the pocket has exactly 50k less, nothing counted twice
      const less = { ...n, ...applyRestOfMonth(n, cc, { ...now, n: now.n - 50_000 }, now) } as Data;
      expect(remainingAmounts(less, cc).n).toBe(now.n - 50_000);
    }
  });

  it('start of month: a new pocket given its own month amount changes nothing; an off pocket is not in the amounts', () => {
    const d = { ...base(), pockets: [...base().pockets, { id: 'n', name: 'New', weeklyStr: '200000', hue: 3, period: 'month' as const }, { id: 'o', name: 'Off', weeklyStr: '50000', hue: 4, period: 'month' as const, off: true }] } as Data;
    const m = monthAmounts(d, c);
    expect(m).toEqual({ f: 930_000, g: 310_000, n: 200_000 });
    expect(applyMonthChange(d, c, { income: 4_000_000, normal: false, amounts: m }).pockets).toEqual(d.pockets);
  });
});

it('saving the rest of the month with nothing changed leaves no month entry behind', () => {
  const e = emptyData(sampleData());
  const d: Data = { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '4000000', expenses: [], moves: [], monthIncome: undefined,
    pockets: [{ id: 'f', name: 'Food', weeklyStr: '930000', hue: 1, period: 'month' }] };
  const cc = ctxAt('2026-12-20');
  const before = remainingAmounts(d, cc);
  const after = { ...d, ...applyRestOfMonth(d, cc, before, before) } as Data;
  expect(after.monthIncome?.['2026-12']).toBeUndefined();
});
