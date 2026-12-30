// How the block store is arranged: every block sits on one shelf, named by the question it answers (nobody looks for
// "a block from Insights"), and the first page picks a few with a reason taken from the person's own data.
import type { Data } from '../lib/types';
import { livePockets, myAccounts } from '../lib/derive';
import { isOpen } from '../lib/debts';
import { CATALOG, idOn, isShown, type Entry, type Screen } from './blockCatalog';

export interface Shelf { id: string; name: string; hue: number; blocks: string[] }
export const SHELVES: Shelf[] = [
  { id: 'today', name: 'Can I spend today?', hue: 250, blocks: ['home:pockets', 'home:pace', 'home:last7', 'insights:weekcheck', 'home:compare', 'insights:week', 'budget:free'] },
  { id: 'due', name: 'What do I have to pay?', hue: 25, blocks: ['home:bills', 'home:coming', 'accounts:cards', 'home:summary', 'budget:cover'] },
  { id: 'where', name: 'Where does my money go?', hue: 300, blocks: ['home:catpie', 'insights:where', 'insights:stores', 'insights:percent', 'insights:tags', 'insights:month', 'home:recent', 'insights:notes'] },
  { id: 'grow', name: 'Am I getting ahead?', hue: 150, blocks: ['accounts:networth', 'budget:goals', 'accounts:investments', 'home:cashflow', 'insights:months', 'insights:flow', 'insights:tip'] },
  { id: 'friends', name: 'Who owes whom?', hue: 195, blocks: ['home:friends', 'social:totals', 'social:lists'] },
  { id: 'order', name: 'Everything in its place', hue: 80, blocks: ['accounts:cash', 'budget:income', 'budget:pockets', 'home:streak', 'insights:hubs'] }
];
export const keyOf = (e: Entry) => `${e.src}:${e.id}`;
export const entryOf = (key: string) => CATALOG.find(e => keyOf(e) === key);
export const shelfOf = (e: Entry) => SHELVES.find(s => s.blocks.includes(keyOf(e))) ?? SHELVES[0];
/** The other blocks of its shelf, for "Goes well with". */
export const relatedTo = (e: Entry) => shelfOf(e).blocks.map(entryOf).filter((x): x is Entry => !!x && x !== e);

export interface Pick { key: string; why: string; line: string }
/**
 * What to put on the front page: only blocks not yet on this screen, each because of something true in this person's
 * data. The last three need no reason, so the page is never empty while there's something left to add.
 */
export function picksFor(d: Data, page: Screen, friends: number): Pick[] {
  const cards = myAccounts(d).filter(a => a.type === 'card').length, bills = d.bills.filter(b => b.kind !== 'Income' && b.kind !== 'CardPayment').length;
  const tags = new Set(d.expenses.flatMap(e => e.tags)).size, owe = d.debts?.filter(isOpen).length ?? 0;
  const all: (Pick | false)[] = [
    cards > 0 && { key: 'accounts:cards', why: cards === 1 ? 'You have a credit card' : `You have ${cards} credit cards`, line: 'What to pay, and by when' },
    owe + friends > 0 && { key: 'home:friends', why: 'You share money with friends', line: 'Who owes you, at a glance' },
    d.goals.length > 0 && { key: 'budget:goals', why: d.goals.length === 1 ? 'You have a goal' : `You have ${d.goals.length} goals`, line: 'See every goal get closer' },
    bills > 2 && { key: 'home:bills', why: `You have ${bills} bills and subscriptions`, line: 'Know what is still to be paid' },
    d.expenses.length > 20 && { key: 'home:pace', why: 'You write down what you spend', line: 'How your month will end' },
    tags > 2 && { key: 'insights:tags', why: `You use ${tags} tags`, line: 'What each tag costs you' },
    livePockets(d).length > 0 && page !== 'home' && { key: 'home:pockets', why: 'You use pockets', line: 'What is left in each one' },
    { key: 'home:catpie', why: 'To start', line: 'Where your money goes' },
    { key: 'home:last7', why: 'To start', line: 'Your week, day by day' },
    { key: 'accounts:networth', why: 'To start', line: 'Everything you have, in one number' }
  ];
  return all.filter((p): p is Pick => !!p && !isShown(d, page, idOn(entryOf(p.key)!, page))).slice(0, 5);
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Blocks whose name, description or shelf has every word typed, in the language on screen (accents don't matter). */
export function searchBlocks(q: string, say: (s: string) => string): Entry[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = (e: Entry) => { const name = plain(say(e.name)), all = plain([e.name, e.desc, shelfOf(e).name].map(say).join(' ')); return words.every(w => all.includes(w)) ? (words.every(w => name.includes(w)) ? 2 : 1) : 0; };
  return CATALOG.map(e => ({ e, s: score(e) })).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.e);
}
