import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Data } from './types';
import { emptyData, sampleData } from './seed';
import { addPaidByFriend, followPart, otherAmounts } from './friendSplit';
import { addSimple, versusBefore } from './simple';

const blank = (): Data => emptyData(sampleData());
const add = (d: Data, amt: number, date: string): Data => ({ ...d, ...addSimple(d, { amt, date, note: '', cat: 'Home', acct: '', every: false }).patch });

describe('money edges', () => {
  it('31 March compares with all of February, not into March', () => {
    // Feb 28 = 5000; March 1 = 7000. 7000 - 5000 = 2000.
    const d = add(add(blank(), 5000, '2026-02-28'), 7000, '2026-03-01');
    expect(versusBefore(d, '2026-03', '2026-03-31')).toBe(2000);
  });
  it('what you owe follows your part on an expense a friend paid', () => {
    const d = addPaidByFriend(blank(), { id: 'e1', ts: 1, p: '', amt: 30000, note: 'x', date: '2026-02-28', tags: [], cat: 'Other', sub: '' }, { name: 'Ana' }, 'd1');
    const edited = { ...d, expenses: d.expenses.map(e => ({ ...e, amt: 20000, date: '2026-03-01' })) };
    expect(followPart(edited, d.expenses[0]).debts![0]).toMatchObject({ amt: 20000, date: '2026-03-01' });
  });
  it('a friend paid and your part was typed: the payer covers the rest', () => {
    // 100000, you 30000, the other friend 25000, payer 45000.
    expect(otherAmounts(100000, { me: 30000, them: [undefined, 25000] }, 0)).toEqual({ mine: 30000, owed: [45000, 25000] });
  });
});
