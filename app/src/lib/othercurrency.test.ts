// What the app says and does when it runs in a currency other than Colombian pesos.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plainNum, yearRate } from './derive';
import { setData } from './store';
import { compactNum } from '../ui/charts';
import type { Currency } from './types';

const use = (currency: Currency) => setData(d => ({ settings: { ...d.settings, currency } }));
const setLang = (l: 'en' | 'es') => vi.stubGlobal('localStorage', { getItem: () => l, setItem: () => {}, removeItem: () => {} });
beforeEach(() => setLang('en'));
afterEach(() => { use('COP'); vi.unstubAllGlobals(); });

describe('plain numbers and yearly rates', () => {
  it("use your currency's separators and drop zeros at the end", () => {
    use('COP');
    expect(plainNum(9.25, 2)).toBe('9,25');
    expect(plainNum(9.5, 2)).toBe('9,5');
    expect(plainNum(10, 2)).toBe('10');
    expect(plainNum(1200)).toBe('1.200');
    expect(plainNum(1200, 2)).toBe('1.200');
    use('USD');
    expect(plainNum(9.25, 2)).toBe('9.25');
    expect(plainNum(1200.5, 4)).toBe('1,200.5');
    expect(plainNum(100, 2)).toBe('100');
  });
  it('keep the minus sign, but not on nothing', () => {
    use('COP');
    expect(plainNum(-3.5, 2)).toBe('-3,5');
    expect(plainNum(-0.0001, 2)).toBe('0');
  });
  it('say E.A. only in Colombia', () => {
    use('COP'); expect(yearRate(11.8)).toBe('11,8% E.A.');
    use('EUR'); expect(yearRate(3.5)).toBe('3,5% a year');
    use('USD'); expect(yearRate(undefined)).toBe('0% a year');
  });
});

describe('short numbers on the charts', () => {
  it('follow the currency, and never round up to 1000K', () => {
    use('COP');
    expect(compactNum(1500000)).toBe('1,5M');
    expect(compactNum(999800)).toBe('1M');
    use('USD');
    expect(compactNum(1500000)).toBe('1.5M');
    expect(compactNum(-2500)).toBe('−3K');
  });
  it('do not call a thousand millions "B" in Spanish', () => {
    use('COP');
    expect(compactNum(1.5e9)).toBe('1,5B');
    setLang('es');
    expect(compactNum(1.5e9)).toBe('1.500M');
  });
});
