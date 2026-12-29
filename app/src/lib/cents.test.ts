import 'fake-indexeddb/auto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Data } from './types';
import { sampleData } from './seed';
import { getData, normalize, setData } from './store';
import { fmt, noDust, pocketStats, roundAmt, sliderStep, tripScale } from './derive';
import { localAmount } from './schedule';
import { applyCut } from './checkup';
import { shortfallNow } from './plan';
import { makeCtx } from './dates';
import { quickAdd } from '../ui/AmountPad';

const before = getData().settings;
const cents = (on: boolean) => setData(x => ({ settings: { ...x.settings, currency: 'COP', cents: on } }));
beforeEach(() => cents(true));
afterAll(() => setData({ settings: before }));

describe('Settings → Show cents, in pesos', () => {
  it('is on for data saved before it existed, and stays off once switched off', () => {
    expect(normalize(sampleData()).settings.cents).toBe(true);
    const d = sampleData();
    expect(normalize({ ...d, settings: { ...d.settings, cents: false } }).settings.cents).toBe(false);
  });
  it('on: 2 decimals shown and kept; off: whole pesos, as always', () => {
    expect(fmt(229285.714)).toBe('$229.285,71'); expect(roundAmt(229285.714)).toBe(229285.71);
    cents(false);
    expect(fmt(229285.714)).toBe('$229.286'); expect(roundAmt(229285.714)).toBe(229286);
  });
  it('what adding cents leaves behind is zero, never "−$0,00" or over budget', () => {
    expect(fmt(-2.9e-11)).toBe('$0,00'); expect(fmt(-0.004, true)).toBe('$0,00');
    expect(noDust(-2.9e-11)).toBe(0);
    const d = sampleData('2026-11-11'), c = makeCtx(4, '2026-11-11'), p = d.pockets[0];
    const x: Data = { ...d, moves: [], expenses: [0.1, 0.2].map((amt, i) => ({ ...d.expenses[0], id: 'e' + i, p: p.id, amt, date: '2026-11-11' })), pockets: [{ ...p, weeklyStr: '0.3', start: undefined, carry: undefined }] };
    expect(pocketStats(x, p.id, c)!.left).toBe(0); // 0.1 + 0.2 is 0.30000000000000004
  });
  it('a dollar bill at that day\'s TRM keeps its cents', () => {
    const d = getData(), b = { id: 'b', name: 'App', kind: 'Subscription', amt: 9.99, currency: 'USD' } as never;
    const x = { ...d, fx: { trm: { '2026-12-29': 4123.45 }, tried: {} } } as Data;
    expect(localAmount(x, b, '2026-12-29')!.amt).toBe(41193.27);
  });
  it('the check-up cut reaches zero with cents in the accounts', () => {
    const d = sampleData('2026-11-11'), c = makeCtx(4, '2026-11-11');
    const poor: Data = { ...d, settings: { ...d.settings, cents: true }, goals: [], accounts: d.accounts.map((a, i) => (a.type === 'card' ? { ...a, bal: 0 } : { ...a, bal: i ? 0 : 200000.37 })) };
    expect(shortfallNow(poor, c)).toBeGreaterThan(0);
    expect(shortfallNow({ ...poor, ...applyCut(poor, c)! }, c)).toBe(0);
  });
  it('shared trips and sliders do not change with it: everyone in a trip sees the same shares', () => {
    expect(tripScale()).toBe(1); expect(sliderStep()).toBe(500);
  });
  it('"1" then +500 is still 1.500, but 1,50 is not read as thousands', () => {
    expect(quickAdd(1, 500, true)).toBe(1500); expect(quickAdd(1.5, 500, true)).toBe(501.5);
  });
});
