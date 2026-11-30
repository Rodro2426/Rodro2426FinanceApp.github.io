import { expect, it } from 'vitest';
import { canRestore, currentStreak, restoresLeft, toggleRestore } from './achievements';
import type { Data } from './types';

const zero = (days: string[], restored: string[] = []) => ({ expenses: [], zeroDays: days, restoredDays: restored }) as unknown as Data;

it('a restored day joins the streak again, two per month, counted by the day\'s month', () => {
  const today = '2026-11-30';
  let d = zero(['2026-11-29', '2026-11-28', '2026-11-26', '2026-11-25']); // the 27th was missed
  expect(currentStreak(d, today)).toBe(2);
  expect(canRestore(d, '2026-11-27', today)).toBe(true);
  d = { ...d, ...toggleRestore(d, '2026-11-27') };
  expect(currentStreak(d, today)).toBe(5);
  expect(restoresLeft(d, '2026-11')).toBe(1);
  d = { ...d, ...toggleRestore(d, '2026-11-24') };
  expect(restoresLeft(d, '2026-11')).toBe(0);
  expect(canRestore(d, '2026-11-20', today)).toBe(false); // both used this month
  expect(canRestore(d, '2026-10-31', today)).toBe(true); // October has its own two
  expect(canRestore(d, '2026-11-28', today)).toBe(false); // already counts
  expect(canRestore(d, today, today)).toBe(false); // today can still be logged
  d = { ...d, ...toggleRestore(d, '2026-11-24') }; // undo gives it back
  expect(restoresLeft(d, '2026-11')).toBe(1);
});
