import { describe, expect, it } from 'vitest';
import type { Mortgage } from './types';
import { annuity, monthlyRate, mortgageView, schedule, simulateExtra, INTEREST_CAP_UVT, UVT_2026 } from './mortgage';
import { addMonthsISO } from './dates';

const loan = (p: Partial<Mortgage> = {}): Mortgage => ({ id: 'h', ts: 0, name: 'Apartamento', bank: 'Bancolombia', hue: 30, mode: 'pesos', system: 'fixed', amount: 200_000_000, rate: 12, months: 240, start: '2026-01-15', homeValue: 300_000_000, extras: [], inNetWorth: true, ...p });
const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

describe('dates', () => {
  it('adds months keeping the day, or the month\'s last day', () => {
    expect(addMonthsISO('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsISO('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonthsISO('2026-03-15', -3)).toBe('2025-12-15');
  });
});

describe('home loan in pesos, cuota fija', () => {
  const rows = schedule(loan());
  it('pays the whole loan in its months with the same payment', () => {
    expect(rows).toHaveLength(240);
    expect(sum(rows.map(r => r.capital))).toBeCloseTo(200_000_000, 0);
    expect(rows[239].balance).toBeCloseTo(0, 0);
    const p = annuity(200_000_000, monthlyRate(12), 240);
    expect(rows[0].pay).toBeCloseTo(p, 0);
    expect(rows[200].pay).toBeCloseTo(p, 0);
    // 12% E.A. is about 0,949% a month: the first month's interest.
    expect(rows[0].interest).toBeCloseTo(200_000_000 * monthlyRate(12), 0);
    expect(rows[0].date).toBe('2026-01-15');
    expect(rows[1].date).toBe('2026-02-15');
  });
  it('early on most of the payment is interest; at the end most of it lowers the loan', () => {
    expect(rows[0].interest).toBeGreaterThan(rows[0].capital);
    expect(rows[239].capital).toBeGreaterThan(rows[239].interest);
  });
  it('insurance is added to the payment but doesn\'t lower the loan', () => {
    const r2 = schedule(loan({ lifeIns: 60_000, homeIns: 40_000 }));
    expect(r2[0].pay - rows[0].pay).toBeCloseTo(100_000, 0);
    expect(r2[10].balance).toBeCloseTo(rows[10].balance, 0);
  });
});

describe('abono constante a capital', () => {
  it('lowers the loan by the same amount every month, so the payment goes down', () => {
    const rows = schedule(loan({ system: 'capital' }));
    expect(rows).toHaveLength(240);
    expect(rows[0].capital).toBeCloseTo(200_000_000 / 240, 0);
    expect(rows[100].capital).toBeCloseTo(200_000_000 / 240, 0);
    expect(rows[0].pay).toBeGreaterThan(rows[100].pay);
    // It pays less interest in total than cuota fija.
    expect(sum(rows.map(r => r.interest))).toBeLessThan(sum(schedule(loan()).map(r => r.interest)));
  });
});

describe('UVR', () => {
  it('the payment and the balance in pesos grow with inflation', () => {
    const rows = schedule(loan({ mode: 'uvr', rate: 7, inflation: 5 }));
    expect(rows[12].pay).toBeCloseTo(rows[0].pay * 1.05, -2);
    // A year in, it still owes more pesos than with the same loan in pesos at a 7% rate.
    expect(rows[11].balance).toBeGreaterThan(schedule(loan({ rate: 7 }))[11].balance);
    expect(rows[239].balance).toBeCloseTo(0, 0);
  });
});

describe('FRECH / Mi Casa Ya', () => {
  it('pays some rate points for the first 84 payments', () => {
    const plain = schedule(loan()), sub = schedule(loan({ subsidy: 4 }));
    expect(sub[0].relief).toBeGreaterThan(0);
    expect(sub[0].pay).toBeLessThan(plain[0].pay);
    expect(sub[83].relief).toBeGreaterThan(0);
    expect(sub[84].relief).toBe(0);
    expect(sub[84].pay).toBeCloseTo(plain[84].pay, 0);
    // The loan itself goes down the same way: the government pays the difference.
    expect(sub[100].balance).toBeCloseTo(plain[100].balance, 0);
  });
});

describe('extra payments', () => {
  it('"fewer months" keeps the payment and ends sooner; "smaller payment" keeps the months', () => {
    const term = schedule(loan({ extras: [{ id: 'x', date: '2027-01-01', amt: 30_000_000, keep: 'term' }] }));
    const pay = schedule(loan({ extras: [{ id: 'x', date: '2027-01-01', amt: 30_000_000, keep: 'payment' }] }));
    const plain = schedule(loan());
    expect(term.length).toBeLessThan(240);
    expect(term[20].pay).toBeCloseTo(plain[20].pay, 0);
    expect(pay).toHaveLength(240);
    expect(pay[20].pay).toBeLessThan(plain[20].pay);
    // The extra lands on the first payment after its date (Jan 15 2027 is payment 13).
    expect(term[11].balance).toBeCloseTo(plain[11].balance, 0);
    expect(term[12].balance).toBeLessThan(plain[12].balance - 29_000_000);
    // Fewer months saves more interest than a smaller payment.
    expect(sum(term.map(r => r.interest))).toBeLessThan(sum(pay.map(r => r.interest)));
  });
  it('the simulator says what an extra payment saves', () => {
    const s = simulateExtra(loan(), 10_000_000, 'term', '2026-06-20');
    expect(s.saved).toBeGreaterThan(10_000_000);
    expect(s.monthsFewer).toBeGreaterThan(10);
    const p = simulateExtra(loan(), 10_000_000, 'payment', '2026-06-20');
    expect(p.monthsFewer).toBe(0);
    expect(p.newPay).toBeLessThan(p.oldPay);
  });
});

describe('what you owe today', () => {
  it('counts the payments already due, what part of the home is yours and this year\'s interest', () => {
    const v = mortgageView(loan(), '2026-06-20');
    expect(v.paid).toHaveLength(6);
    expect(v.next?.date).toBe('2026-07-15');
    expect(v.balance).toBeLessThan(200_000_000);
    expect(v.equity).toBeCloseTo(300_000_000 - v.balance, 0);
    expect(v.interestYear).toBeCloseTo(sum(v.paid.map(r => r.interest)), 0);
    expect(v.monthsLeft).toBe(234);
  });
  it('before the first payment the whole loan is owed', () => {
    expect(mortgageView(loan(), '2025-12-20').balance).toBe(200_000_000);
  });
  it('the deductible interest is capped at 1.200 UVT a year', () => {
    const big = mortgageView(loan({ amount: 2_000_000_000, homeValue: 2_500_000_000 }), '2026-12-20');
    expect(big.interestYear).toBeGreaterThan(INTEREST_CAP_UVT * UVT_2026);
    expect(big.deductible).toBe(INTEREST_CAP_UVT * UVT_2026);
  });
  it('a balance from a statement corrects the loan from that day', () => {
    const v = mortgageView(loan({ statement: { date: '2026-06-01', amt: 190_000_000 } }), '2026-06-20');
    // June 15's payment is the first after the statement: it starts from 190M.
    expect(v.balance).toBeLessThan(190_000_000);
    expect(v.balance).toBeGreaterThan(189_000_000);
    expect(v.rows).toHaveLength(240);
  });
});
