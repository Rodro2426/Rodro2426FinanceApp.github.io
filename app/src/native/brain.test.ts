import { describe, expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'pockets-lang' ? 'es' : null), setItem: () => {} });
const b = await import('./brain');
const { getData } = await import('../lib/store');

describe('the money logic the iPhone app runs', () => {
  it('starts with the sample, in Spanish', () => {
    const v = JSON.parse(b.start(''));
    expect(v.safe).toHaveLength(3);
    expect(v.pockets[0].name).toBe('Mercado');
    expect(v.pockets[0].bg).toMatch(/^#[0-9a-f]{6}$/);
    expect(JSON.stringify(v)).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('adding an expense takes it from the account, deleting it puts it back', () => {
    b.start('');
    const bal = () => getData().accounts.find(a => a.id === 'a1')!.bal, before = bal(), n = getData().expenses.length;
    b.addExpense(20000, 'groc', 'a1', 'Pan');
    expect(bal()).toBe(before - 20000);
    expect(JSON.parse(b.addExpense(1, 'groc', 'a1', '')).recent[0].rows[0].title).toBe('Sin categoría');
    b.deleteExpense(getData().expenses[0].id);
    b.deleteExpense(getData().expenses[0].id);
    expect(bal()).toBe(before);
    expect(getData().expenses).toHaveLength(n);
  });
  it('refuses a bad amount or account, and a file that is not a backup', () => {
    expect(() => b.addExpense(0, 'groc', 'a1', '')).toThrow();
    expect(() => b.addExpense(5, 'groc', 'nope', '')).toThrow();
    expect(() => b.restore('hola')).toThrow();
    expect(() => b.restore('{"app":"pockets","format":1,"data":{}}')).toThrow();
  });
  it('restores a backup and saves the same data', () => {
    b.start(''); const saved = b.save();
    b.restore(JSON.stringify({ app: 'pockets', format: 1, data: JSON.parse(saved) }));
    expect(JSON.parse(b.save())).toEqual(JSON.parse(saved));
  });
  it('marking a bill that asks as paid moves the money once', () => {
    b.start(''); setUnpaid();
    const bal = () => getData().accounts.find(a => a.id === 'a1')!.bal, before = bal();
    b.markPaid('b4'); b.markPaid('b4');
    expect(bal()).toBe(before - 55000);
  });
});
function setUnpaid() { const d = getData(); d.bills = d.bills.map(x => (x.id === 'b4' ? { ...x, paidMonths: [], ask: true } : x)); }
