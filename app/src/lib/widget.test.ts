import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { emptyData, sampleData } from './seed';
import { ctxAt } from './dates';
import { dayStats, fmt, fmtRound, livePockets, liveStats } from './derive';
import { widgetDays, widgetSquares } from './widget';

it('shows the same number as Home, and turns the page at midnight', () => {
  const d = sampleData(), today = ctxAt().today, sq = widgetSquares(d, today), days = widgetDays(d, sq, today);
  expect(sq).toHaveLength(Math.min(4, livePockets(d).length));
  expect(sq[0].go).toBe('#add:' + livePockets(d)[0].id);
  const c = ctxAt(today);
  expect(days[0]).toMatchObject({ word: 'Safe to spend today', amount: fmtRound(liveStats(d, c).reduce((a, p) => a + dayStats(d, p.id, c, p).left, 0)) });
  expect(days).toHaveLength(7);
  expect(new Date(days[1].at).getHours()).toBe(0);
  expect(days[1].at).toBeGreaterThan(days[0].at);
  expect(days.every(x => x.squares.length === sq.length)).toBe(true);
});
it('an expense changes the number right away', () => {
  const d = sampleData(), p = livePockets(d)[0], today = ctxAt().today, sq = widgetSquares(d, today);
  const more = { ...d, expenses: [...d.expenses, { id: 'x', amt: 5000, p: p.id, a: d.accounts[0].id, note: 'x', date: today, ts: 1, tags: [] }] } as typeof d;
  expect(widgetDays(more, sq, today)[0].amount).not.toBe(widgetDays(d, sq, today)[0].amount);
});
it('without pockets the squares are folders; in simple mode the number is the limit', () => {
  const d = emptyData(sampleData()), s = { ...d, settings: { ...d.settings, simple: true, limit: 100000 } };
  const sq = widgetSquares(s, '2026-12-29');
  expect(sq).toHaveLength(4);
  expect(sq.every(x => x.folder && x.go === '#add')).toBe(true);
  expect(widgetDays(s, sq, '2026-12-29')[0]).toMatchObject({ word: 'In December you have left', amount: fmt(100000) });
  // A new month starts with the whole limit again.
  const x = { ...s, expenses: [{ id: 'x', amt: 30000, p: '', a: '', note: '', cat: 'Transport', date: '2026-12-29', ts: 1, tags: [] }] } as unknown as typeof s;
  expect(widgetDays(x, sq, '2026-12-29').map(y => y.amount)).toEqual([...Array(3).fill(fmt(70000)), ...Array(4).fill(fmt(100000))]);
});
