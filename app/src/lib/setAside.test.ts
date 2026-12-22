import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { emptyData, sampleData } from './seed';
import { startSaving } from './setAside';
import type { Bill } from './types';

describe('saving for a bill', () => {
  it('the goal target is the biggest amount, with cents only where the currency has them', () => {
    const b = { id: 'b1', name: 'Domain', kind: 'bill', amt: 12.99, amts: [12.99, 15.49], hue: 0, dueDay: 28 } as unknown as Bill;
    const target = (currency: 'USD' | 'COP') => { const d = emptyData(sampleData('2027-02-28')); return startSaving({ ...d, settings: { ...d.settings, currency } }, b).goals![0].target; };
    expect(target('USD')).toBe(15.49);
    expect(target('COP')).toBe(15);
  });
});
