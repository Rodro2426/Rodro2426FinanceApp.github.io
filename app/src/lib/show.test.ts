import { expect, it } from 'vitest';
import { amount, pieces, settled } from './show';

it('reads amounts however they are written, and never guesses', () => {
  expect(['1200000', '$1.200.000', '1,200,000.50', '10%', '6,5', '−$45.714', 'US$20'].map(amount)).toEqual([1200000, 1200000, 1200000.5, 10, 6.5, -45714, 20]);
  expect([amount('3 millones'), amount(''), amount('a lot')].every(Number.isNaN)).toBe(true);
});
it('turns tagged lines into pieces, neighbours together', () => {
  const r = pieces('BIG!: No del todo | al mes\nTe aprieta, pero **cabe**.\nLEFT: Mercado | 165000 | 200000\nBAR: Taxi | $48.000\nSTEP: Enero | Paga la Visa | $1.240.000\nSTEP: Toca Presupuesto\nPLAN: Viaje | 6000000 | 12 | -200000\nGROW: 10000000 | 0 | 10 | 5\nMORE: Porque sí.\nASK: ¿Y en 18 meses?');
  expect(r.list).toEqual([{ k: 'big', value: 'No del todo', label: 'al mes', bad: true }, { k: 'text', text: 'Te aprieta, pero **cabe**.' }, { k: 'bars', list: [{ name: 'Mercado', value: 165000, of: 200000 }, { name: 'Taxi', value: 48000 }] },
    { k: 'steps', list: [{ at: 'Enero', name: 'Paga la Visa', value: '$1.240.000' }, { at: '', name: 'Toca Presupuesto', value: '' }] }, { k: 'plan', name: 'Viaje', target: 6000000, months: 12, free: -200000 }, { k: 'grow', start: 10000000, each: 0, rate: 10, years: 5 }, { k: 'more', text: 'Porque sí.' }]);
  expect(r.asks).toEqual(['¿Y en 18 meses?']);
});
it('leaves one number when the sliders have their own', () => { expect(pieces('BIG: $16.105.100 | en 5 años\nGROW: 10000000 | 0 | 10 | 5').list.map(p => p.k)).toEqual(['grow']); });
it('a pocket that went over is still a bar', () => { expect(pieces('LEFT: Mercado | -45000 | 200000').list).toEqual([{ k: 'bars', list: [{ name: 'Mercado', value: -45000, of: 200000 }] }]); });
it('shows as text what it cannot draw, and old answers as they were', () => {
  expect(pieces('PLAN: Viaje | 6 millones | pronto').list).toEqual([{ k: 'text', text: 'Viaje · 6 millones · pronto' }]);
  expect(pieces('Hola.\n- Uno\n- Dos').list).toEqual([{ k: 'text', text: 'Hola.\n- Uno\n- Dos' }]);
});
it('holds back the line that is still being written', () => {
  expect([settled('BIG: $50'), settled('BIG: $500.000 | al mes\nBA'), settled('BIG: $500.000\nVas bien')]).toEqual(['', 'BIG: $500.000 | al mes', 'BIG: $500.000\nVas bien']);
});
