import { describe, expect, it } from 'vitest';
import { sampleData } from './seed';
import { boxesOf, canHoldBoxes, isInnerBox, newBox } from './boxes';
import { netWorth } from './networth';

describe('savings boxes', () => {
  const d = sampleData();
  const acct = d.accounts.find(a => a.type === 'bank' || a.type === 'savings')!;
  it('moves money from the account into a new box; net worth stays the same', () => {
    const patch = newBox(d, acct, { name: 'Viaje', rate: 9.5, amt: 100000, hue: 1 });
    const after = { ...d, ...patch };
    const box = boxesOf(after, acct.id)[0];
    expect(box).toMatchObject({ name: 'Viaje', bal: 100000, rate: 9.5, box: acct.id });
    expect(after.accounts.find(a => a.id === acct.id)!.bal).toBe(acct.bal - 100000);
    expect(netWorth(after).assets).toBeCloseTo(netWorth(d).assets);
    expect(isInnerBox(after, box)).toBe(true);
    expect(canHoldBoxes(box)).toBe(false);
  });
  it('a box with no rate and no money is just an empty box', () => {
    const after = { ...d, ...newBox(d, acct, { name: 'Emergencias', rate: 0, amt: 0, hue: 1 }) };
    const box = boxesOf(after, acct.id)[0];
    expect(box.rate).toBeUndefined();
    expect(after.payments).toEqual(d.payments);
    // Its account deleted: it shows on its own.
    expect(isInnerBox({ ...after, accounts: after.accounts.filter(a => a.id !== acct.id) }, box)).toBe(false);
  });
});
