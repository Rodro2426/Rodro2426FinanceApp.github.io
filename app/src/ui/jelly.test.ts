import { describe, expect, it } from 'vitest';
import { WOBBLE, lean } from './jelly';

describe('lean', () => {
  it('follows the finger both ways, less and less, and never runs away', () => {
    expect(lean(0)).toBe(0);
    expect(lean(-20)).toBe(-lean(20));
    expect(lean(40)).toBeGreaterThan(lean(20));
    expect(lean(5000)).toBeLessThanOrEqual(12);
  });
});

describe('WOBBLE', () => {
  it('starts where the finger left it, swings less each time and ends still', () => {
    expect(WOBBLE[0]).toEqual([1, 0]);
    expect(WOBBLE.at(-1)).toEqual([0, 1]);
    for (let i = 1; i < WOBBLE.length; i++) { expect(Math.abs(WOBBLE[i][0])).toBeLessThan(Math.abs(WOBBLE[i - 1][0])); expect(WOBBLE[i][1]).toBeGreaterThan(WOBBLE[i - 1][1]); }
  });
});
