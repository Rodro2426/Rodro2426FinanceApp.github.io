import { describe, expect, it } from 'vitest';
import { sampleData } from '../lib/seed';
import { CATALOG, idOn } from './blockCatalog';
import { SHELVES, entryOf, keyOf, picksFor, relatedTo, searchBlocks } from './shelves';

describe('the block store', () => {
  it('has every block on exactly one shelf, and nothing that does not exist', () => {
    const on = SHELVES.flatMap(s => s.blocks);
    expect([...on].sort()).toEqual(CATALOG.map(keyOf).sort());
  });
  it('picks only blocks this screen does not have, with no repeats', () => {
    const d = sampleData(), first = picksFor(d, 'home', 0);
    expect(first.length).toBeGreaterThan(2); expect(new Set(first.map(p => p.key)).size).toBe(first.length);
    const id = idOn(entryOf(first[0].key)!, 'home');
    const after = picksFor({ ...d, settings: { ...d.settings, layouts: { home: { order: [id], hidden: [] } } } }, 'home', 0);
    expect(after.map(p => p.key)).not.toContain(first[0].key);
  });
  it('finds by any word, with or without accents', () => {
    const es = (s: string) => ({ 'Credit cards': 'Tarjetas de crédito' })[s] ?? s;
    expect(searchBlocks('credito', es)[0].id).toBe('cards'); expect(searchBlocks('  ', es)).toEqual([]); expect(searchBlocks('zzz', es)).toEqual([]);
  });
  it('never relates a block to itself', () => { for (const e of CATALOG) expect(relatedTo(e)).not.toContain(e); });
});
