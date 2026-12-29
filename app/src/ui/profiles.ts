// Ready-made layouts for the five main screens, offered at the top of the block store. Each is only a choice and order
// of blocks that already exist (ids as saved in `settings.layouts`), so using one never touches the person's data.
import type { Data } from '../lib/types';
import { CATALOG, SCREENS, isNative, type Screen } from './blockCatalog';

export interface Profile { id: string; name: string; desc: string; hue: number; screens: Record<Screen, string[]> }
export const PROFILES: Profile[] = [
  { id: 'day', name: 'Day to day', desc: "What you can spend today and what's due soon", hue: 250, screens: {
    home: ['pockets', 'pace', 'last7', 'coming', 'recent'], accounts: ['cash', 'cards'], budget: ['pockets', 'income', 'cover'], insights: ['weekcheck', 'week', 'hubs'], social: ['totals', 'lists'] } },
  { id: 'save', name: 'Saver', desc: 'Your goals first, spending after', hue: 150, screens: {
    home: ['goals', 'summary', 'pace', 'streak', 'pockets'], accounts: ['networth', 'cash', 'investments'], budget: ['goals', 'income', 'pockets'], insights: ['tip', 'percent', 'month', 'hubs'], social: ['totals', 'lists'] } },
  { id: 'worth', name: 'Your wealth', desc: 'How everything you own is growing', hue: 195, screens: {
    home: ['networth', 'invest', 'cashflow', 'summary'], accounts: ['networth', 'investments', 'cash', 'cards'], budget: ['income', 'goals', 'cover'], insights: ['flow', 'months', 'hubs'], social: ['totals', 'lists'] } },
  { id: 'pay', name: 'On top of payments', desc: 'Cards, bills and their dates', hue: 25, screens: {
    home: ['coming', 'bills', 'cards', 'summary', 'recent'], accounts: ['cards', 'cash', 'networth'], budget: ['income', 'cover', 'from:home:bills'], insights: ['hubs', 'month', 'flow'], social: ['totals', 'lists'] } },
  { id: 'friends', name: 'With friends', desc: 'Trips and shared expenses', hue: 300, screens: {
    home: ['friends', 'pockets', 'recent', 'tags'], accounts: ['cash', 'cards'], budget: ['income', 'pockets', 'from:social:totals'], insights: ['tags', 'month', 'hubs'], social: ['totals', 'lists'] } },
  { id: 'simple', name: 'The basics', desc: 'Few things, very clear', hue: 80, screens: {
    home: ['pockets', 'recent'], accounts: ['cash'], budget: ['income', 'pockets'], insights: ['month', 'hubs'], social: ['totals', 'lists'] } }
];

type Layouts = NonNullable<Data['settings']['layouts']>;
/** The layouts a profile saves: its blocks in order, and the screen's other own blocks hidden. */
export const layoutsOf = (p: Profile): Layouts => Object.fromEntries(SCREENS.map(([s]) => {
  const shown = p.screens[s], hidden = CATALOG.filter(e => e.src === s && isNative(e.id) && !shown.includes(e.id)).map(e => e.id);
  return [s, { order: [...shown, ...hidden], hidden }];
}));
/** The profile in use, 'original' with nothing saved, or null once someone has moved things around. */
export function profileInUse(d: Data): string | null {
  const now = d.settings.layouts ?? {};
  if (!SCREENS.some(([s]) => now[s])) return 'original';
  return PROFILES.find(p => { const l = layoutsOf(p); return SCREENS.every(([s]) => JSON.stringify(now[s]) === JSON.stringify(l[s])); })?.id ?? null;
}
