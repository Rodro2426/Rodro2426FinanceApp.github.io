import { expect, it } from 'vitest';
import { finnhubKey, holdings } from './invest';
import type { Data } from './types';

const day = 864e5;
const withPrice = (at: number) => ({ settings: { currency: 'USD' }, investments: { usdRate: 1, trades: [{ id: 't', ts: 1, date: '2026-01-02', ticker: 'AAPL', side: 'buy', qty: 2, price: 100, currency: 'USD' }], quotes: { AAPL: { price: 110, change: 3, changePct: 2, at } } } }) as unknown as Data;

it('a price that stopped updating keeps its value but no longer counts as today\'s change', () => {
  expect(holdings(withPrice(Date.now() - day))[0].dayChange).toBe(6);
  const old = holdings(withPrice(Date.now() - 30 * day))[0];
  expect(old.value).toBe(220);
  expect(old.dayChange).toBe(0);
});
it('has no key of its own', () => expect(finnhubKey({ settings: {} })).toBeUndefined());
