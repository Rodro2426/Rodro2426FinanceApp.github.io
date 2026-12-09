// Home loans (crédito hipotecario / leasing habitacional) as Colombian banks run them:
// - In pesos: the rate is fixed (% E.A.) and, with "cuota fija", the payment stays the same until the end.
//   With "abono constante a capital" the same slice of the loan is paid every month, so the payment starts high and goes down.
// - In UVR: the loan is counted in UVR, a unit that grows with inflation. The rate is lower, but the balance and the
//   payment in pesos go up every month with inflation (here estimated with the yearly inflation you type).
// - Each payment also carries insurance the bank requires: life (seguro de vida deudores) and fire and earthquake
//   (seguro de incendio y terremoto). They don't lower the loan.
// - FRECH / Mi Casa Ya "cobertura de tasa": for the first 7 years (84 payments) the government pays some points of
//   the rate, so you pay as if the rate were lower.
// - Extra payments (abonos extraordinarios) are allowed without penalty (Ley 546 de 1999). You choose to pay fewer
//   months (same payment) or a smaller payment (same months).
// Everything here works from the loan's terms; a balance from a bank statement corrects it from that day on.
import type { Data, Mortgage } from './types';
import { addMonthsISO, todayISO } from './dates';

/** Months of FRECH / Mi Casa Ya rate coverage. */
export const SUBSIDY_MONTHS = 84;
/** The 2026 UVT (DIAN Resolución 000238 de 2025) and the yearly cap on deductible home-loan interest: 1.200 UVT. */
export const UVT_2026 = 52374;
export const INTEREST_CAP_UVT = 1200;

export const mortgagesOf = (d: Data): Mortgage[] => d.investments.mortgages ?? [];

/** % E.A. → the monthly rate it means. */
export const monthlyRate = (ea: number) => Math.pow(1 + Math.max(0, ea) / 100, 1 / 12) - 1;
/** The fixed payment that pays `p` in `n` months at monthly rate `i`. */
export function annuity(p: number, i: number, n: number) {
  if (n <= 0) return p;
  return i === 0 ? p / n : (p * i) / (1 - Math.pow(1 + i, -n));
}

export interface MortgageRow {
  /** Payment number, from 1. */
  k: number; date: string;
  /** In pesos of that month: interest, the part that lowers the loan, the rate subsidy (FRECH) and the insurance. */
  interest: number; capital: number; relief: number; insurance: number;
  /** What you pay that month: interest + capital − relief + insurance. */
  pay: number;
  /** What's left of the loan after this payment, in pesos of that month. */
  balance: number;
}

/** UVR loans: how many pesos one "starting peso" of loan is worth `k` months later, with the inflation you expect. */
const uvrFactor = (m: Mortgage, k: number) => (m.mode === 'uvr' ? Math.pow(1 + (m.inflation ?? 5) / 100, k / 12) : 1);

/**
 * Every payment of the loan, from the first to the last. `extra` adds one more extra payment (to simulate it).
 * Extra payments and a statement balance apply from the first payment on or after their date.
 */
export function schedule(m: Mortgage, extra?: { date: string; amt: number; keep: 'payment' | 'term' }): MortgageRow[] {
  const i = monthlyRate(m.rate), iSub = m.subsidy ? monthlyRate(Math.max(0, m.rate - m.subsidy)) : i;
  const extras = [...(m.extras ?? []), ...(extra && extra.amt > 0 ? [{ id: '_sim', ...extra }] : [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const n0 = Math.max(1, Math.round(m.months));
  let b = Math.max(0, m.amount); // in starting pesos (UVR: UVR units × the UVR of the start)
  let left = n0, pay = annuity(b, i, n0), slice = b / n0, stmtDone = !m.statement, e = 0;
  const rows: MortgageRow[] = [];
  let prev = addMonthsISO(m.start, -1);
  for (let k = 1; k <= n0 + 600 && b > 0.5; k++) {
    const date = addMonthsISO(m.start, k - 1), f = uvrFactor(m, k - 1);
    // The bank's balance from a statement: from then on the loan follows it, over the months it still has.
    if (!stmtDone && m.statement && m.statement.date <= date) {
      stmtDone = true;
      if (m.statement.date > prev) { b = Math.max(0, m.statement.amt / f); pay = annuity(b, i, left); slice = b / Math.max(1, left); }
    }
    // Extra payments made since the last one.
    for (; e < extras.length && extras[e].date <= date; e++) {
      const x = extras[e];
      if (x.date <= prev) continue;
      b = Math.max(0, b - x.amt / f);
      if (x.keep === 'payment') { pay = annuity(b, i, left); slice = b / Math.max(1, left); }
    }
    if (b <= 0.5) break;
    const interest = b * i;
    let capital = m.system === 'capital' ? slice : pay - interest;
    if (capital > b || left <= 1) capital = b;
    const relief = k <= SUBSIDY_MONTHS && m.subsidy ? b * (i - iSub) : 0;
    b -= capital; left--;
    const insurance = (m.lifeIns ?? 0) + (m.homeIns ?? 0);
    rows.push({ k, date, interest: interest * f, capital: capital * f, relief: relief * f, insurance, pay: (interest + capital - relief) * f + insurance, balance: Math.max(0, b) * f });
    prev = date;
  }
  return rows;
}

export interface MortgageView {
  m: Mortgage; rows: MortgageRow[];
  /** Payments already due (on or before today). */
  paid: MortgageRow[]; next?: MortgageRow;
  /** What you still owe today, and how much of the home is yours. */
  balance: number; equity: number; owned: number;
  /** Interest still to pay until the end (after the subsidy), and the last payment's date. */
  interestLeft: number; end: string; monthsLeft: number;
  /** Interest you paid this calendar year (after the subsidy): what the income-tax deduction is based on, and its cap. */
  interestYear: number; deductible: number;
  /** What the loan was in total (all payments) and how much of that is interest. */
  totalInterest: number;
}

export function mortgageView(m: Mortgage, today = todayISO()): MortgageView {
  const rows = schedule(m);
  const paid = rows.filter(r => r.date <= today), next = rows.find(r => r.date > today);
  const last = paid[paid.length - 1];
  // Before the first payment the whole loan is owed (in UVR, already grown with inflation up to today's month).
  const balance = last ? last.balance : (m.statement && m.statement.date <= today ? m.statement.amt : m.amount);
  const equity = Math.max(0, (m.homeValue || 0) - balance);
  const year = today.slice(0, 4);
  const interestYear = paid.filter(r => r.date.startsWith(year)).reduce((a, r) => a + r.interest - r.relief, 0);
  const future = rows.filter(r => r.date > today);
  return {
    m, rows, paid, next, balance, equity, owned: m.homeValue > 0 ? Math.min(1, equity / m.homeValue) : 0,
    interestLeft: future.reduce((a, r) => a + r.interest - r.relief, 0), end: rows.length ? rows[rows.length - 1].date : m.start, monthsLeft: future.length,
    interestYear, deductible: Math.min(interestYear, INTEREST_CAP_UVT * UVT_2026),
    totalInterest: rows.reduce((a, r) => a + r.interest - r.relief, 0)
  };
}

/** What one extra payment today would do: interest saved, and months fewer (same payment) or the new payment (same months). */
export function simulateExtra(m: Mortgage, amt: number, keep: 'payment' | 'term', today = todayISO()) {
  const base = mortgageView(m, today);
  const after = schedule(m, { date: today, amt, keep });
  const future = after.filter(r => r.date > today);
  const interestLeft = future.reduce((a, r) => a + r.interest - r.relief, 0);
  return {
    saved: Math.max(0, base.interestLeft - interestLeft),
    monthsFewer: Math.max(0, base.monthsLeft - future.length),
    newPay: future[0]?.pay ?? 0, oldPay: base.next?.pay ?? 0,
    end: future.length ? future[future.length - 1].date : today
  };
}

/** Home value and loan balance of the loans counted in net worth. */
export function mortgageTotals(d: Data, today = todayISO()) {
  const vs = mortgagesOf(d).filter(m => m.inNetWorth).map(m => mortgageView(m, today));
  return { homes: vs.reduce((a, v) => a + (v.m.homeValue || 0), 0), owed: vs.reduce((a, v) => a + v.balance, 0) };
}

/** The share of a monthly income the payment takes. Banks lend for housing up to 30% of income (40% with leasing). */
export const payShare = (pay: number, income: number) => (income > 0 ? pay / income : 0);
