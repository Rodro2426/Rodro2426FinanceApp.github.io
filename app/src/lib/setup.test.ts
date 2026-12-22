import { setData } from './store';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { emptyData, sampleData } from './seed';
import { makeCtx } from './dates';
import { monthSummary } from './plan';
import { monthPlanOf, periodsInMonth } from './derive';
import { dueDate, runSchedule } from './schedule';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bankLogo, banksFor, leftFree, makeAccount, makeBills, makeCard, makeIncome, makePockets, roundBudget, suggestPockets, BILLS } from './setup';

const d = emptyData(sampleData());

describe('first-time setup', () => {
  it('rounds weekly budgets to $5.000', () => {
    expect(roundBudget(87400)).toBe(85000);
    expect(roundBudget(87600)).toBe(90000);
    expect(roundBudget(-10)).toBe(0);
  });

  it('suggests pockets from the income, four selected, none without income', () => {
    const s = suggestPockets(4_000_000);
    expect(s.filter(p => p.on).length).toBe(4);
    expect(s[0]).toMatchObject({ key: 'Groceries', monthly: 880000, on: true });
    expect(suggestPockets(0).every(p => p.monthly === 0)).toBe(true);
    const free = leftFree(4_000_000, s);
    expect(free).toBe(4_000_000 - (880000 + 400000 + 320000 + 240000));
    expect(free).toBeGreaterThan(0);
  });

  it('counts bills in what is left free, and can go below zero', () => {
    expect(leftFree(1_000_000, [{ on: true, monthly: 800000 }], [{ on: true, amt: 300000 }, { on: false, amt: 999 }])).toBe(-100000);
  });

  it('makes a known bank with its logo, a typed bank without, and cash as a wallet', () => {
    const a = makeAccount(d, 'Davivienda', 1_500_000.4);
    expect(a).toMatchObject({ name: 'Davivienda', type: 'bank', bal: 1500000, photo: bankLogo('Davivienda') });
    expect(a.photo).toContain('davivienda.com');
    const own = makeAccount(d, '  Banco   del Barrio ', -5);
    expect(own).toMatchObject({ name: 'Banco del Barrio', type: 'bank', bal: 0, photo: null });
    expect(makeAccount(d, 'Cash', 50000).type).toBe('cash');
  });

  it('offers each country its own banks, then cash, with a logo file for every bank that has a website', () => {
    expect(banksFor('MX').map(b => b.name)).toContain('Banorte');
    expect(banksFor('MX').at(-1)).toMatchObject({ name: 'Cash', cash: true });
    expect(banksFor('XX')).toEqual([{ name: 'Cash', cash: true }]);
    // Santander has a site per country: the country picked wins.
    expect(bankLogo('Santander', 'CL')).toBe('./banks/santander.cl.png');
    expect(makeAccount(d, 'Yape', 0, undefined, 'PE').photo).toBe('./banks/yape.com.pe.png');
    const files = new Set(readdirSync(join(__dirname, '../../public/banks')));
    for (const c of ['CO', 'AR', 'BO', 'BR', 'CL', 'CR', 'CU', 'EC', 'SV', 'GT', 'HN', 'MX', 'NI', 'PA', 'PY', 'PE', 'PR', 'DO', 'UY', 'VE', 'US', 'EU', 'GB'])
      for (const b of banksFor(c)) { const l = bankLogo(b.name, c); if (l) expect(files.has(l.slice(8))).toBe(true); }
  });

  it('makes a card and drops impossible days', () => {
    const c = makeCard(d, 'Visa Davivienda', 300000, 2_000_000, 25, 40);
    expect(c).toMatchObject({ type: 'card', bal: 300000, limit: 2000000, cutDay: 25, payDay: undefined });
  });

  it('splits a quincena income in two paydays that add up exactly', () => {
    const m = makeIncome(3_000_001, 'half', 0, 'a1', '2026-11-16');
    expect(m.incomeStr).toBe('3000001');
    expect(m.bills.map(b => [b.amt, b.dueDay])).toEqual([[1500000, 15], [1500001, 30]]);
    expect(m.bills.every(b => b.kind === 'Income' && b.auto && b.acct === 'a1' && b.start === '2026-11-17')).toBe(true);
    const one = makeIncome(2_000_000, 'month', 5, 'a1');
    expect(one.bills.map(b => b.dueDay)).toEqual([5]);
    expect(makeIncome(0, 'month', 5, 'a1').bills).toEqual([]);
  });

  it('keeps only chosen pockets and named bills with an amount', () => {
    const picks = suggestPockets(4_000_000).map((p, i) => (i === 5 ? { ...p, on: true, name: '  ' } : p));
    picks.push({ key: 'own', name: 'Plantas', emoji: 'pk:sprout', share: 0, on: true, monthly: 150000 });
    const ps = makePockets(picks, 4);
    expect(ps.map(p => p.name)).toEqual(['Groceries', 'Transport', 'Eating out', 'Fun', 'Plantas']);
    // A monthly amount becomes the budget of each week, and the pocket remembers it was typed per month.
    expect(ps[0].weeklyStr).toBe('220000');
    expect(ps[4]).toMatchObject({ weeklyStr: '37500', perMonth: true });
    expect(makePockets(picks, 5)[4].weeklyStr).toBe('30000');
    const bills = makeBills([
      { ...BILLS[0], on: true, amt: 1_200_000, day: 30 },
      { ...BILLS[1], on: true, amt: 0, day: 10 },
      { key: 'own', name: 'Parqueadero', kind: 'Bill', cat: 'Home', sub: 'Utilities', on: true, amt: 90000, day: 45 }
    ], 'a1');
    expect(bills.map(b => [b.name, b.amt, b.dueDay, b.auto])).toEqual([['Rent', 1200000, 30, false], ['Parqueadero', 90000, 31, false]]);
  });

  it('does not count the automatic salary twice, and leftFree is planGap minus the bills', () => {
    const c = makeCtx(4, '2026-11-20');
    const acct = makeAccount(d, 'Nequi', 100000);
    const inc = makeIncome(4_000_000, 'half', 0, acct.id, '2026-11-20');
    // November 2026 has 30/7 weeks: a pocket's monthly amount is typed once and spread over them.
    const ps = makePockets(suggestPockets(4_000_000), periodsInMonth({}, '2026-11'));
    const x = { ...emptyData(sampleData()), accounts: [acct], incomeStr: inc.incomeStr, bills: inc.bills, pockets: ps };
    // 20 Nov: both paydays (15, 30) are not due yet, so no income was added today.
    const run = runSchedule(x, '2026-11-20');
    const after = { ...x, ...(run || {}) };
    expect(after.incomes.length).toBe(0);
    // Salary lands on the 30th: an automatic income (ruleId) must not become "extra income".
    const later = { ...x, ...(runSchedule(x, '2026-11-30') || {}) };
    expect(later.incomes.length).toBe(1);
    const s = monthSummary(later, c);
    expect(s.extra).toBe(0);
    expect(s.income).toBe(4_000_000);
    // Hand-worked: the pockets' monthly amounts (880.000 + 400.000 + 320.000 + 240.000 = 1.840.000) are what November plans,
    // give or take the pesos lost rounding each weekly amount (and the pieces of Nov 1 and Nov 30).
    expect(s.plan).toBe(ps.reduce((a, p) => a + monthPlanOf(p, c), 0));
    expect(Math.abs(s.plan - 1_840_000)).toBeLessThan(10);
    expect(s.planGap).toBe(4_000_000 - s.plan);
    // leftFree works from the typed monthly amounts, the plan from the rounded weekly pieces: a few pesos apart at most.
    expect(Math.abs(leftFree(4_000_000, suggestPockets(4_000_000), [{ on: true, amt: 500000 }]) - (s.planGap - 500000))).toBeLessThan(10);
  });

  it('pays day 30 on the last day of February, and not on the 30th of a 31-day month early', () => {
    const b = makeIncome(1_000_000, 'half', 0, 'a1', '2027-02-01').bills;
    expect(dueDate(b[1], '2027-02')).toBe('2027-02-28');
    expect(dueDate(b[1], '2028-02')).toBe('2028-02-29');
    expect(dueDate(b[0], '2027-02')).toBe('2027-02-15');
  });

  it('does not add the salary on top of the balance typed on payday itself', () => {
    const acct = makeAccount(d, 'Nequi', 100000);
    const made = makeIncome(1_000_000, 'month', 15, acct.id, '2026-11-15');
    const x = { ...emptyData(sampleData()), accounts: [acct], incomeStr: made.incomeStr, bills: made.bills };
    expect(x.bills[0].start).toBe('2026-11-16');
    expect((runSchedule(x, '2026-11-15') || {}).incomes ?? []).toEqual([]);
    // the next payday arrives normally
    const dec = { ...x, ...(runSchedule(x, '2026-12-15') || {}) };
    expect(dec.accounts[0].bal).toBe(1_100_000);
  });
});

describe("cents in setup", () => {
  it("keeps cents in dollars and drops them in pesos", () => {
    const at = (currency: 'USD' | 'COP') => { const x = { ...d, settings: { ...d.settings, currency } }; setData(() => x); return [makeAccount(x, "Cash", 1250.755).bal, makeCard(x, "Visa", 99.99, 1500.5).bal, makeCard(x, "Visa", 99.99, 1500.5).limit]; };
    expect(at("USD")).toEqual([1250.76, 99.99, 1500.5]);
    expect(at("COP")).toEqual([1251, 100, 1501]);
  });
});
