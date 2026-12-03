import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { Data } from './types';
import { emptyData, sampleData } from './seed';
import { buildAiSheet } from './aiSheet';

describe('For AI sheet: pockets by their own period', () => {
  it('a monthly pocket shows one row for the month, with its starting amount', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 24, 12));
    const e = emptyData(sampleData());
    const d: Data = { ...e, settings: { ...e.settings, currency: 'COP' }, incomeStr: '0',
      pockets: [{ id: 'g', name: 'Gastos', weeklyStr: '240000', hue: 60, period: 'month', start: { from: '2026-11-01', amt: 112000 } }],
      accounts: [{ id: 'nu', name: 'Nu', kind: 'Checking', type: 'bank', bal: 0, hue: 1 }],
      expenses: [{ id: 'x', ts: 1, p: 'g', a: 'nu', amt: 363745, note: 'x', date: '2026-11-16', tags: [], cat: 'Other', sub: '' }],
      incomes: [], moves: [], bills: [] };
    const s = buildAiSheet(d, ['2026-11'], 'all');
    const byPeriod = s.sections.find(x => x.title === 'Pocket spending by period')!;
    expect(byPeriod.rows).toHaveLength(1);
    expect(byPeriod.rows[0].slice(2)).toEqual([{ v: 112000, fmt: 'money' }, { v: 363745, fmt: 'money' }, { v: -251745, fmt: 'money' }]);
    const pockets = s.sections.find(x => x.title === 'Pockets (budgets)')!;
    expect(pockets.rows[0][1]).toBe('Every month');
    vi.useRealTimers();
  });
});

describe('For AI sheet: debts with people', () => {
  it('lists each open debt with what is still owed, leaves paid-off ones out, and totals both ways', () => {
    const e = emptyData(sampleData());
    const d: Data = { ...e, debts: [
      { id: 'a', ts: 1, dir: 'owed', name: 'Juan', amt: 300000, date: '2026-11-20', due: '2026-12-15', note: 'Concierto', pays: [{ id: 'p1', ts: 1, amt: 100000, date: '2026-11-28' }] },
      { id: 'b', ts: 2, dir: 'owe', name: 'Ana', amt: 50000, date: '2026-12-01', pays: [] },
      { id: 'c', ts: 3, dir: 'owed', name: 'Paid off', amt: 20000, date: '2026-11-01', pays: [{ id: 'p2', ts: 2, amt: 20000, date: '2026-11-02' }] }
    ] };
    const s = buildAiSheet(d, ['2026-12'], 'all').sections.find(x => x.title === 'Debts with people (current)')!;
    expect(s.rows.map(r => [r[0], r[1], r[4]])).toEqual([
      ['Juan', 'Owes you', { v: 200000, fmt: 'money' }],
      ['Ana', 'You owe', { v: 50000, fmt: 'money' }],
      ['Total people owe you', '', { v: 200000, fmt: 'money' }],
      ['Total you owe', '', { v: 50000, fmt: 'money' }]
    ]);
    expect(s.rows[0].slice(5)).toEqual(['2026-11-20', '2026-12-15', 'Concierto']);
  });
});
