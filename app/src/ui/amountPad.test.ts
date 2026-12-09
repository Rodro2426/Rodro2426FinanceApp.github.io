import { describe, expect, it } from 'vitest';
import { quickAdd } from './AmountPad';

describe('quickAdd (the keypad\'s quick + buttons)', () => {
  it('reads a short peso amount as thousands', () => {
    expect(quickAdd(1, 500, true)).toBe(1500);
    expect(quickAdd(45, 1000, true)).toBe(46000);
    expect(quickAdd(999, 500, true)).toBe(999500);
  });
  it('adds to an amount already in thousands', () => {
    expect(quickAdd(1000, 500, true)).toBe(1500);
    expect(quickAdd(1500, 500, true)).toBe(2000);
    expect(quickAdd(45900, 5000, true)).toBe(50900);
  });
  it('starts from the step when empty', () => {
    expect(quickAdd(0, 500, true)).toBe(500);
  });
  it('just adds for dollars and other units', () => {
    expect(quickAdd(1, 5, false)).toBe(6);
    expect(quickAdd(12.5, 1, false)).toBe(13.5);
  });
});
