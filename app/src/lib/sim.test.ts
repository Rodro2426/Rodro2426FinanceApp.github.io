import { describe, expect, it } from 'vitest';
import { readSim, runSim, simAnswer, type Sim } from './sim';

const r = (s: Sim) => runSim(s), T = '2026-12-31';
describe('what if', () => {
  it('reads an investment, in both languages', () => {
    for (const q of ['Haz una gráfica donde me muestre mes a mes si invierto 10 millones al 10% efectivo anual en un año', 'If I invest 10 million at 10% a year for 1 year, how much do I get?', 'un CDT de 10 millones al 10% a 360 días'])
      expect(readSim(q)).toEqual({ kind: 'grow', start: 1e7, each: undefined, rate: 10, months: 12 });
    expect(readSim('si pongo 5 millones y meto 200 mil al mes al 9,5% por dos años')).toEqual({ kind: 'grow', start: 5e6, each: 2e5, rate: 9.5, months: 24 });
    expect(readSim('cuánto tengo si guardo 200 mil al mes por un año y medio')).toMatchObject({ each: 2e5, rate: 0, months: 18 });
  });
  it('reads a loan, and a monthly rate as the year it adds up to', () => {
    expect(readSim('un préstamo de 20 millones al 24% a 36 cuotas')).toMatchObject({ kind: 'loan', start: 2e7, rate: 24, months: 36 });
    expect(readSim('debo 2 millones al 28% y pago 200 mil al mes')).toMatchObject({ kind: 'loan', start: 2e6, each: 2e5, rate: 28 });
    expect(readSim('crédito de 1 millón al 2% mensual en 12 meses')!.rate).toBeCloseTo(26.82, 2);
    expect(readSim('cuánto debo invertir, 10 millones al 10% en un año?')!.kind).toBe('grow');
  });
  it('leaves everything else alone', () => {
    for (const q of ['gasté 30 mil en almuerzo', 'compré un cdt de 5 millones al 10%', 'cuánto es el 10% de mi sueldo', 'quiero ahorrar 5 millones en un año', 'un descuento del 20% en una camisa de 100 mil', 'pagué 50 mil de intereses', 'cuánto debo', 'invertí 2 millones', 'me alcanza para unos tenis de 300 mil', 'hazme una gráfica de lo que gasto cada mes'])
      expect(readSim(q), q).toBeUndefined();
  });
  it('goes on with the last one, and asks for what is missing', () => {
    const was = readSim('si invierto 10 millones al 10% en un año')!;
    expect(readSim('¿y en dos años?', was)).toMatchObject({ start: 1e7, rate: 10, months: 24 });
    expect(readSim('¿y al 12%?', was)).toMatchObject({ rate: 12, months: 12 });
    expect(readSim('y si además meto 200 mil al mes', was)).toMatchObject({ start: 1e7, each: 2e5 });
    expect(readSim('y taxi 12 mil', was)).toBeUndefined();
    const half = readSim('si invierto 10 millones en un año')!;
    expect(simAnswer(half, T).big).toBeUndefined();
    expect(readSim('10', half)).toMatchObject({ start: 1e7, rate: 10 });
    expect(readSim('almuerzo 20 mil', half)).toBeUndefined();
  });
  it('compounds: the year is the whole rate, and no month is a twelfth of it', () => {
    const x = r({ kind: 'grow', start: 1e7, rate: 10, months: 12 });
    expect(x.balance[12]).toBeCloseTo(1.1e7, 4); expect(x.balance[1] - 1e7).toBeCloseTo(79741.4, 1); expect(x.balance).toHaveLength(13);
    expect(r({ kind: 'grow', each: 2e5, rate: 0, months: 12 }).balance[12]).toBe(2.4e6);
  });
  it('pays a loan off to exactly zero, and says when it never ends', () => {
    const x = r({ kind: 'loan', start: 1e6, rate: 26.824179, months: 12 });
    expect(x.each).toBeCloseTo(94559.6, 0); expect(x.balance[12]).toBe(0); expect(x.put[12]).toBeCloseTo(x.each * 12, 2);
    const y = r({ kind: 'loan', start: 2e6, each: 2e5, rate: 0 }); expect([y.months, y.balance[10]]).toEqual([10, 0]);
    expect(r({ kind: 'loan', start: 1e7, each: 1e5, rate: 28 }).never).toBe(true);
  });
});
