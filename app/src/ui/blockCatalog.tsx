// The block store's list: every block of the five main screens, grouped by the screen it comes from, so any screen can
// show any of them. A block added to another screen is saved in that screen's layout as `from:<screen>:<id>` and drawn
// by asking its own screen for just that one block (each screen takes `only`).
import type { ReactNode } from 'react';
import type { Data } from '../lib/types';
import { HOME_BOXES } from './HomeBoxes';
import type { Block } from './Blocks';

export type Screen = 'home' | 'accounts' | 'budget' | 'insights' | 'social';
export const SCREENS: [Screen, string][] = [['home', 'Home screen'], ['accounts', 'Accounts'], ['budget', 'Budget'], ['insights', 'Insights'], ['social', 'Friends']];
/** `twin`: the same idea as one of Home's boxes. The store lists it once; Home and third screens use Home's compact box. */
/** `wide`: a big block that gets a double-width card in the store. */
export interface Entry { src: Screen; id: string; name: string; desc: string; wide?: boolean; twin?: string }

const box = (id: string, wide?: boolean): Entry => { const b = HOME_BOXES.find(x => x.id === id)!; return { src: 'home', id, name: b.name, desc: b.desc, wide }; };
export const CATALOG: Entry[] = [
  { src: 'home', id: 'pockets', name: 'Your pockets', desc: 'What is left in each pocket', wide: true },
  { src: 'home', id: 'coming', name: 'Coming up', desc: 'Bills due soon', wide: true },
  { src: 'home', id: 'recent', name: 'Recent', desc: 'Latest expenses and income', wide: true },
  { src: 'home', id: 'friends', name: 'Friends & trips', desc: 'Who owes you, what you owe, and shared trips' },
  box('pace'), box('catpie'), box('last7'), box('compare'), box('summary'), box('cashflow'), box('bills'), box('streak'),
  { src: 'accounts', id: 'networth', name: 'Net worth', desc: 'Total you have and owe', twin: 'networth' },
  { src: 'accounts', id: 'cash', name: 'Debit and Cash', desc: 'Every bank, savings and cash balance', twin: 'accounts', wide: true },
  { src: 'accounts', id: 'cards', name: 'Credit cards', desc: 'What to pay on each card, and by when', twin: 'cards' },
  { src: 'accounts', id: 'investments', name: 'Investments', desc: 'Stocks, CDTs and funds', twin: 'invest' },
  { src: 'budget', id: 'income', name: 'Income', desc: 'Your monthly income' },
  { src: 'budget', id: 'free', name: 'Without pockets', desc: "What's free this month" },
  { src: 'budget', id: 'pockets', name: 'Income split', desc: 'How your income is split, and each pocket', wide: true },
  { src: 'budget', id: 'cover', name: 'Your month with pockets', desc: 'What the pockets take from your month' },
  { src: 'budget', id: 'goals', name: 'Savings goals', desc: 'How close you are to each goal', twin: 'goals' },
  { src: 'insights', id: 'percent', name: 'Your percentages', desc: 'Needs, wants and savings against the 50/30/20 guide', wide: true },
  { src: 'insights', id: 'tip', name: 'Savings tip', desc: 'Move leftovers to a goal' },
  { src: 'insights', id: 'month', name: 'Spent this month', desc: 'Month total by pocket' },
  { src: 'insights', id: 'flow', name: 'Money in and out', desc: 'What came in, went out and is left this month' },
  { src: 'insights', id: 'notes', name: 'What we noticed', desc: 'Short notes with your own numbers' },
  { src: 'insights', id: 'when', name: 'When you spend', desc: 'Days of the month and of the week', wide: true },
  { src: 'insights', id: 'stores', name: 'Where you spend most', desc: 'Top places this month' },
  { src: 'insights', id: 'months', name: 'Last 6 months', desc: 'In and out, month by month', wide: true },
  { src: 'insights', id: 'where', name: 'Where it went', desc: 'This month by category', wide: true },
  { src: 'insights', id: 'hubs', name: 'Categories and reports', desc: 'Your categories, reports and payments', wide: true },
  { src: 'insights', id: 'weekcheck', name: 'How this week is going', desc: 'This week against your plan' },
  { src: 'insights', id: 'tags', name: 'Spending by tag', desc: 'What each tag cost this month', twin: 'tags' },
  { src: 'insights', id: 'week', name: 'This week vs last week', desc: 'Spending so far against last week' },
  { src: 'social', id: 'totals', name: 'Who owes whom', desc: 'People owe you and you owe' },
  { src: 'social', id: 'lists', name: 'Trips and people', desc: 'Requests, your trips, and everyone you share money with', wide: true }
];

/** Each screen's own blocks that start in the store instead of on the screen, so a new screen shows only the basics.
 *  Anyone who already arranged a screen keeps it as it is (their saved order lists every block). */
export const STARTS_OFF: Partial<Record<Screen, string[]>> = {
  home: ['friends'],
  budget: ['free'],
  insights: ['tip', 'flow', 'notes', 'month', 'stores', 'months', 'weekcheck', 'tags', 'week']
};

/** The id this entry has in `page`'s layout: its own id on its own screen, Home's box for a twin, else `from:…`. */
export function idOn(e: Entry, page: string) {
  if (e.src === page) return e.id;
  if (e.twin) return page === 'home' ? e.twin : `from:home:${e.twin}`;
  return `from:${e.src}:${e.id}`;
}
export const isNative = (id: string) => !id.startsWith('from:');

// The screens register themselves from App (importing them here would loop back through Blocks).
type ScreenC = (p: { only?: string }) => ReactNode;
const SCREEN_C: Partial<Record<Screen, ScreenC>> = {};
export const registerScreens = (m: Record<Screen, ScreenC>) => { Object.assign(SCREEN_C, m); };

export function Foreign({ src, id }: { src: Screen; id: string }) {
  const B = src === 'home' ? HOME_BOXES.find(b => b.id === id)?.C : undefined;
  if (B) return <B />;
  const S = SCREEN_C[src];
  return S ? <S only={id} /> : null;
}

/** Blocks from the other screens that `page` can show (hidden until added in the store). */
export function foreignBlocks(page: string): Block[] {
  const seen = new Set<string>();
  return CATALOG.flatMap(e => {
    const id = idOn(e, page);
    if (isNative(id) || seen.has(id)) return [];
    seen.add(id);
    const [, src, own] = id.split(':') as [string, Screen, string];
    return [{ id, name: e.name, desc: e.desc, node: <Foreign src={src} id={own} /> }];
  });
}

/** Whether `id` shows on `page` (the same rule as `arrange`): natives show unless hidden; extras only once added. */
export function isShown(d: Data, page: string, id: string) {
  const l = d.settings.layouts?.[page];
  const extra = !isNative(id) || (page === 'home' && HOME_BOXES.some(b => b.id === id)) || !!STARTS_OFF[page as Screen]?.includes(id);
  if (l?.hidden.includes(id)) return false;
  return !extra || !!l?.order.includes(id);
}
