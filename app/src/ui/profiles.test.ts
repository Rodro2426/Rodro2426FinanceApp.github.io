import { describe, expect, it } from 'vitest';
import { sampleData } from '../lib/seed';
import { arrange } from './Blocks';
import { CATALOG, SCREENS, idOn, isShown } from './blockCatalog';
import { PROFILES, layoutsOf, profileInUse } from './profiles';

describe('ready-made layouts', () => {
  const d = sampleData();
  for (const p of PROFILES) it(`${p.id}: every block exists and only its blocks show`, () => {
    const x = { ...d, settings: { ...d.settings, layouts: layoutsOf(p) } };
    for (const [s] of SCREENS) {
      const all = [...new Set(CATALOG.map(e => idOn(e, s)))];
      for (const id of p.screens[s]) expect(all, `${s}/${id}`).toContain(id);
      expect(all.filter(id => isShown(x, s, id)).sort()).toEqual([...p.screens[s]].sort());
      const extras = all.filter(id => !isShown({ ...d, settings: { ...d.settings, layouts: {} } }, s, id));
      expect(arrange(all, x.settings.layouts![s], extras).shown).toEqual(p.screens[s]);
    }
    expect(profileInUse(x)).toBe(p.id);
  });
  it('knows the original and a layout of your own', () => {
    expect(profileInUse({ ...d, settings: { ...d.settings, layouts: undefined } })).toBe('original');
    expect(profileInUse({ ...d, settings: { ...d.settings, layouts: { home: { order: ['recent'], hidden: [] } } } })).toBe(null);
  });
});
