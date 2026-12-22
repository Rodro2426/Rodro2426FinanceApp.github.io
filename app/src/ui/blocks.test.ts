import { describe, expect, it } from 'vitest';
import { arrange } from './Blocks';

describe('edit layout: saved order', () => {
  const ids = ['safe', 'stats', 'pockets', 'coming', 'recent'];
  it('uses the default order when nothing is saved', () => {
    expect(arrange(ids)).toEqual({ shown: ids, hidden: [] });
  });
  it('applies a saved order and hides removed blocks', () => {
    const r = arrange(ids, { order: ['pockets', 'safe', 'stats', 'recent', 'coming'], hidden: ['coming'] });
    expect(r).toEqual({ shown: ['pockets', 'safe', 'stats', 'recent'], hidden: ['coming'] });
  });
  it('drops blocks that no longer exist and slots new ones after their default neighbour', () => {
    const r = arrange(['a', 'b', 'new', 'c'], { order: ['c', 'gone', 'a', 'b'], hidden: ['gone'] });
    expect(r).toEqual({ shown: ['c', 'a', 'b', 'new'], hidden: [] });
  });
  it('puts a new first block at the top', () => {
    expect(arrange(['x', 'a', 'b'], { order: ['b', 'a'], hidden: [] }).shown).toEqual(['x', 'b', 'a']);
  });
});

describe('arrange: optional blocks (Home catalog)', () => {
  it('start hidden, with or without a saved layout, and stay where they were added', () => {
    expect(arrange(['a', 'b', 'x'], undefined, ['x'])).toEqual({ shown: ['a', 'b'], hidden: ['x'] });
    expect(arrange(['a', 'b', 'x'], { order: ['b', 'a'], hidden: [] }, ['x'])).toEqual({ shown: ['b', 'a'], hidden: ['x'] });
    // Added: it's in the saved order and not hidden.
    expect(arrange(['a', 'b', 'x'], { order: ['x', 'a', 'b'], hidden: [] }, ['x'])).toEqual({ shown: ['x', 'a', 'b'], hidden: [] });
  });
});

describe('block store', async () => {
  const { CATALOG, STARTS_OFF, idOn, isShown, foreignBlocks } = await import('./blockCatalog');
  const e = (src: string, id: string) => CATALOG.find(x => x.src === src && x.id === id)!;
  const d = (layouts?: Record<string, { order: string[]; hidden: string[] }>) => ({ settings: { layouts } }) as never;
  it('uses a block’s own id on its screen, Home’s box for a twin, and from:… elsewhere', () => {
    expect(idOn(e('budget', 'income'), 'budget')).toBe('income');
    expect(idOn(e('budget', 'income'), 'social')).toBe('from:budget:income');
    expect(idOn(e('accounts', 'networth'), 'home')).toBe('networth');
    expect(idOn(e('accounts', 'networth'), 'budget')).toBe('from:home:networth');
  });
  it('offers each other block once, never the screen’s own', () => {
    const ids = foreignBlocks('accounts').map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.some(id => id.startsWith('from:accounts:'))).toBe(false);
    expect(ids).not.toContain('from:home:networth');
  });
  it('shows own blocks until hidden and others only once added', () => {
    expect(isShown(d(), 'budget', 'income')).toBe(true);
    expect(isShown(d(), 'budget', 'from:social:totals')).toBe(false);
    expect(isShown(d(), 'home', 'pace')).toBe(false);
    // Blocks that start in the store: off on a fresh screen, still on for someone who had arranged it.
    expect(isShown(d(), 'insights', 'notes')).toBe(false);
    for (const [s, ids] of Object.entries(STARTS_OFF)) for (const id of ids!) expect(CATALOG.some(e => e.src === s && e.id === id), `${s}:${id} in the store`).toBe(true);
    expect(isShown(d(), 'insights', 'percent')).toBe(true);
    expect(isShown(d(), 'accounts', 'investments')).toBe(true);
    expect(isShown(d({ insights: { order: ['where', 'notes'], hidden: [] } }), 'insights', 'notes')).toBe(true);
    expect(isShown(d({ budget: { order: ['from:social:totals'], hidden: [] } }), 'budget', 'from:social:totals')).toBe(true);
    expect(isShown(d({ budget: { order: ['income'], hidden: ['income'] } }), 'budget', 'income')).toBe(false);
  });
});
