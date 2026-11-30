import { describe, expect, it } from 'vitest';
import { bandOf } from './band';

describe('safe-to-spend colour (Home band and status bar)', () => {
  it('green above 30% left, yellow down to $0, red past it', () => {
    expect(bandOf(0.5, 100)).toBe('green');
    expect(bandOf(0.2, 20)).toBe('yellow');
    expect(bandOf(0, 0)).toBe('yellow');
    expect(bandOf(-0.1, -10)).toBe('red');
  });
  it('red whenever what is left is below $0, even if the budget itself went negative', () => {
    // Budget −117.827, left −117.827: the share left can't be computed, but it's still over.
    expect(bandOf(0, -117827)).toBe('red');
  });
});
