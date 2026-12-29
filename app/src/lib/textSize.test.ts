import { expect, it } from 'vitest';
import { layoutWidth, viewportFor } from './textSize';
it('keeps the normal layout at the normal size or smaller', () => {
  expect(layoutWidth(393, 17)).toBe(393);
  expect(layoutWidth(393, 14)).toBe(393);
  expect(layoutWidth(393, NaN)).toBe(393);
  expect(viewportFor(393, 17)).toBe('width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover');
});
it('grows with the text size, never narrower than the smallest phone', () => {
  expect(layoutWidth(393, 19)).toBe(352);
  expect(layoutWidth(393, 53)).toBe(320);
  expect(layoutWidth(320, 23)).toBe(320);
  expect(viewportFor(393, 19)).toContain('width=352, initial-scale=1.1165');
});
