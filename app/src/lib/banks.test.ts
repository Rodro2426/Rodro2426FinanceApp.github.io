import { expect, it } from 'vitest';
import { bankLook } from './banks';

it('finds banks by name, and wallets before the bank that owns them', () => {
  expect(bankLook('Bancolombia ahorros')?.bg).toBe('#FDDA24');
  expect(bankLook('Nu Cajita')?.bg).toBe('#820AD1');
  expect(bankLook('Daviplata')?.bg).toBe('#E30613');
  expect(bankLook('Banco de Bogotá')?.bg).toBe('#00377B');
  expect(bankLook('Efectivo')).toBeNull();
  expect(bankLook('Menu')).toBeNull(); // "nu" only as a whole word
});
