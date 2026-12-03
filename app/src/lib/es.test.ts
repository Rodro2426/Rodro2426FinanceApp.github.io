import { describe, expect, it, vi } from 'vitest';
import { ES_PATTERNS } from './es';
import { tr } from './i18n';

describe('Spanish patterns', () => {
  it('use each placeholder only once on the English side (a repeat crashes the app in Spanish)', () => {
    const bad = ES_PATTERNS.split('\n').map(l => l.split('|')[0]).filter(en => {
      const seen = en.match(/\{\d+\}/g) ?? [];
      return new Set(seen).size !== seen.length;
    });
    expect(bad).toEqual([]);
  });
  it('the most specific line wins, wherever it sits in es.ts', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'es' });
    expect(tr('Arrives in Bancolombia on day 1')).toBe('Llega a Bancolombia el día 1');
    expect(tr('Take it from Nu (it has $3.000 left)')).toBe('Quitarlo de Nu (le quedan $3.000)');
    expect(tr('Over your income by $50.000 a month')).toBe('Te pasas de tu ingreso por $50.000 al mes');
    expect(tr('12 days left')).toBe('Quedan 12 días');
    expect(tr('1 day left')).toBe('Queda 1 día');
    expect(tr('Arrives Dec 5')).toBe('Llega el Dec 5');
    vi.unstubAllGlobals();
  });
});
