// Categories live inside pockets. You pick what an expense was ("Restaurants") and the pocket it comes out of
// ("Food") goes with it. A category with no pocket belongs to "Fixed & other": scheduled bills and anything that
// doesn't come out of a pocket.
//
// Until 2026-12 an expense had a pocket, a category and a subcategory, chosen separately. flattenCats (run by
// store.ts normalize on every load; it changes nothing once done) turns every subcategory into a category, and puts
// each category in the pocket that used it most. Every expense keeps the pocket it was saved with, so past months
// don't change.
import type { Bill, Category, Data, Expense } from './types';
import { POCKET_CAT } from './constants';

/** A (category, subcategory) pair as one category: the subcategory's name, unless it was a placeholder. */
export const leafOf = (cat: string, sub = '') => (sub && sub !== 'General' ? sub : cat);

/** An expense saved without picking a category; it isn't in the category list, so it can be sorted later. */
export const UNCAT = 'Uncategorized';
/** Your expenses still waiting for a category (Home shows how many). */
export const uncategorized = (d: Pick<Data, 'expenses'>) => d.expenses.filter(e => e.cat === UNCAT);

/** The group of categories that don't come out of a pocket. */
export const FIXED = 'Fixed & other';

// Balance adjustments keep their marker in `sub` (adjust.ts ADJUST_NOTE; not imported: adjust → derive → here).
const ADJUST = 'Balance adjustment';
const isAdjust = (e: Expense) => e.sub === ADJUST;
const listed = (n: string) => n !== UNCAT;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const rawPair = (e: Expense): [string, string] => (e.cat ? [e.cat, e.sub || ''] : POCKET_CAT[e.p] || ['Other', 'Other']);
const billPair = (b: Bill): [string, string] => [b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment'), b.sub || ''];
const spends = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment';

/**
 * Every subcategory becomes a category; each category goes in the pocket that used it most (or, if nothing used it
 * yet, the pocket its old siblings went to). Expenses, bills and autofill follow the new names. Data that is already
 * flat comes back unchanged (same object).
 */
export function flattenCats(d: Data): Data {
  const nested = d.cats.some(k => k.subs.length > 0) || d.expenses.some(e => !isAdjust(e) && (!e.cat || !!e.sub)) || d.bills.some(b => spends(b) && !!b.sub);
  const undecided = d.cats.some(k => k.pocket === undefined);
  if (!nested && !undecided) return d;

  // 1. The name each old (category, subcategory) pair gets. Two parents with a subcategory of the same name
  //    (Pets › Food, Groceries › Food) stay apart: the less used one becomes "Food (Pets)".
  const pairs = new Map<string, { cat: string; sub: string; n: number }>();
  const add = (cat: string, sub: string, n = 0) => { const k = cat + '\u0001' + sub; const x = pairs.get(k); if (x) x.n += n; else pairs.set(k, { cat, sub, n }); };
  d.cats.forEach(k => (k.subs.length ? k.subs.forEach(s => add(k.name, s)) : add(k.name, '')));
  d.expenses.forEach(e => { if (!isAdjust(e)) add(...rawPair(e), 1); });
  d.bills.filter(spends).forEach(b => add(...billPair(b), 1));
  const byLeaf = new Map<string, { cat: string; sub: string; n: number }[]>();
  pairs.forEach(x => { const l = leafOf(x.cat, x.sub).trim(), key = l.toLowerCase(); byLeaf.set(key, [...(byLeaf.get(key) ?? []), x]); });
  const nameOf = new Map<string, string>();
  byLeaf.forEach(list => {
    // A subcategory with the same name under two parents (Pets › Food, Groceries › Food): the most used keeps the
    // plain name. A category that is already flat with that name is the same category, not a clash.
    const subbed = list.filter(x => !same(leafOf(x.cat, x.sub), x.cat));
    const parents = [...new Set(subbed.map(x => x.cat))];
    const top = [...subbed].sort((a, b) => b.n - a.n)[0] ?? list[0];
    list.forEach(x => {
      const leaf = leafOf(x.cat, x.sub).trim();
      nameOf.set(x.cat + '\u0001' + x.sub, parents.length > 1 && x.cat !== top.cat && !same(leaf, x.cat) ? `${leaf} (${x.cat})` : leaf);
    });
  });
  const name = (cat: string, sub: string) => nameOf.get(cat + '\u0001' + sub) ?? leafOf(cat, sub);

  // 2. Expenses, bills and autofill use the new names.
  const expenses = nested ? d.expenses.map(e => { if (isAdjust(e)) return e; const [c, s] = rawPair(e), n = name(c, s); return e.cat === n && !e.sub ? e : { ...e, cat: n, sub: '' }; }) : d.expenses;
  const bills = nested ? d.bills.map(b => { if (!spends(b) || (!b.sub && b.cat)) return b; const n = name(...billPair(b)); return { ...b, cat: n, sub: '' }; }) : d.bills;
  const pinned = d.settings.autofill?.pinned;
  const autofill = nested && pinned ? { ...d.settings.autofill, pinned: Object.fromEntries(Object.entries(pinned).map(([k, v]) => [k, { ...v, cat: name(v.cat, v.sub), sub: '' }])) } : d.settings.autofill;

  // 3. The category list, in the old order, each name once; anything used but missing is added.
  const order: string[] = [], parentOf = new Map<string, string>(), kept = new Map<string, string | undefined>();
  const push = (n: string, parent: string) => { if (!order.some(x => same(x, n))) { order.push(n); parentOf.set(n, parent); } };
  d.cats.forEach(k => { (k.subs.length ? k.subs.map(s => name(k.name, s)) : [name(k.name, '')]).forEach(n => { push(n, k.name); if (k.pocket !== undefined) kept.set(n, k.pocket); }); });
  expenses.forEach(e => { if (!isAdjust(e) && listed(e.cat)) push(e.cat, ''); });
  bills.filter(spends).forEach(b => push(b.cat || billPair(b)[0], ''));

  // 4. Which pocket each one fills: already decided stays; else the pocket most of its expenses came out of;
  //    else the pocket most of its old siblings went to; else none (Fixed & other).
  const live = new Set(d.pockets.map(p => p.id));
  const billCats = new Set(bills.filter(spends).map(b => (b.cat || '').toLowerCase()));
  const usage = new Map<string, Map<string, number>>();
  expenses.forEach(e => { if (!e.p || !live.has(e.p) || isAdjust(e)) return; const m = usage.get(e.cat) ?? new Map(); m.set(e.p, (m.get(e.p) ?? 0) + 1); usage.set(e.cat, m); });
  const top = (m?: Map<string, number>) => (m && m.size ? [...m].sort((a, b) => b[1] - a[1])[0][0] : undefined);
  const pocketOf = new Map<string, string>();
  order.forEach(n => { const k = kept.get(n); if (k !== undefined) pocketOf.set(n, k); else { const t = top(usage.get(n)); if (t) pocketOf.set(n, t); } });
  order.forEach(n => {
    if (pocketOf.has(n)) return;
    const parent = parentOf.get(n);
    const sib = new Map<string, number>();
    if (parent && !billCats.has(n.toLowerCase())) order.forEach(m => { const p = pocketOf.get(m); if (m !== n && p && parentOf.get(m) === parent && kept.get(m) === undefined) sib.set(p, (sib.get(p) ?? 0) + 1); });
    pocketOf.set(n, top(sib) ?? '');
  });

  const cats: Category[] = order.map(n => ({ name: n, subs: [], pocket: pocketOf.get(n) ?? '' }));
  return { ...d, cats, expenses, bills, settings: autofill === d.settings.autofill ? d.settings : { ...d.settings, autofill } };
}

/** The pocket a category fills: '' when it has none, or its pocket was deleted or switched off. */
export function pocketOfCat(d: Pick<Data, 'cats' | 'pockets'>, cat: string): string {
  const id = d.cats.find(k => same(k.name, cat))?.pocket ?? '';
  const p = d.pockets.find(x => x.id === id);
  return p && !p.off ? p.id : '';
}

/** Puts a category in a pocket ('' = Fixed & other), creating it if it doesn't exist yet. */
export function setCatPocket(d: Pick<Data, 'cats'>, cat: string, pocket: string): Pick<Data, 'cats'> {
  const n = cat.trim();
  if (!n) return { cats: d.cats };
  const has = d.cats.find(k => same(k.name, n));
  return { cats: has ? d.cats.map(k => (k === has ? { ...k, pocket } : k)) : [...d.cats, { name: n, subs: [], pocket }] };
}

/** The categories of a pocket ('' = Fixed & other: also those whose pocket is off or gone), in list order. */
export const catsOfPocket = (d: Pick<Data, 'cats' | 'pockets'>, pocket: string) =>
  d.cats.filter(k => (pocket ? k.pocket === pocket : !d.pockets.some(p => p.id === k.pocket && !p.off))).map(k => k.name);

/* ---------- Ideas when creating a pocket ---------- */
/** Category ideas by kind of pocket (English names; the app shows them translated). `words` match the pocket's name. */
export const CAT_GROUPS: { words: RegExp; cats: string[] }[] = [
  { words: /groc|mercad|super|comida|food|aliment|despensa/i, cats: ['Supermarket', 'Bakery', 'Liquor store'] },
  { words: /food|comida|dining|eat|restaur|comer|almuerz|salid/i, cats: ['Restaurants', 'Delivery', 'Coffee', 'Snacks'] },
  { words: /transp|bus|carro|\bcar\b|moto|gas|uber|taxi|ride|movil/i, cats: ['Ride apps', 'Gas', 'Parking', 'Public transport'] },
  { words: /fun|entreten|ocio|salid|plan|party|rumba|diver|gust/i, cats: ['Bars', 'Movies', 'Events', 'Games'] },
  { words: /care|cuidado|personal|belle|beaut|salud|health/i, cats: ['Pharmacy', 'Beauty', 'Hair'] },
  { words: /salud|health|medic|gym|gimnas|deport/i, cats: ['Medical', 'Gym'] },
  { words: /shop|compra|ropa|cloth|antoj|gust/i, cats: ['Clothes', 'Tech', 'Gifts'] },
  { words: /educ|estud|school|colegio|univ|curso|study/i, cats: ['Courses', 'Books', 'Stationery'] },
  { words: /pet|mascot|perr|gat|dog|cat\b/i, cats: ['Pet food', 'Vet'] },
  { words: /travel|viaj|trip|vacac/i, cats: ['Flights', 'Hotels'] },
  { words: /home|casa|hogar|aseo/i, cats: ['Supplies'] }
];
/** Every idea, for the full list. */
export const ALL_CAT_IDEAS = [...new Set(CAT_GROUPS.flatMap(g => g.cats))];

/**
 * Ideas for a pocket called `name`: those its name suggests (ticked to start), then every other idea that isn't in
 * another pocket yet. Your own categories without a pocket come first among the others.
 */
export function catIdeasFor(d: Pick<Data, 'cats' | 'pockets'>, pocketId: string, name: string, tr: (s: string) => string = s => s) {
  const inOther = (n: string) => { const k = d.cats.find(x => same(x.name, n)); return !!k && !!k.pocket && k.pocket !== pocketId && d.pockets.some(p => p.id === k.pocket); };
  const sug = [...new Set(CAT_GROUPS.filter(g => g.words.test(name) || g.words.test(tr(name))).flatMap(g => g.cats))].filter(n => !inOther(n));
  const own = d.cats.filter(k => !k.pocket || !d.pockets.some(p => p.id === k.pocket)).map(k => k.name).filter(n => !ALL_CAT_IDEAS.includes(n) && n !== 'Other');
  const rest = [...own, ...ALL_CAT_IDEAS].filter((n, i, a) => a.indexOf(n) === i && !sug.includes(n) && !inOther(n));
  const taken = d.cats.filter(k => k.pocket && k.pocket !== pocketId && d.pockets.some(p => p.id === k.pocket)).map(k => ({ name: k.name, pocket: d.pockets.find(p => p.id === k.pocket)!.name }));
  return { suggested: sug, others: rest, taken };
}

/** Saves a pocket's categories: the ticked ones move into it, the ones it had and aren't ticked go to Fixed & other. */
export function setPocketCats(d: Pick<Data, 'cats'>, pocket: string, names: string[]): Pick<Data, 'cats'> {
  let cats = d.cats.map(k => (k.pocket === pocket && !names.some(n => same(n, k.name)) ? { ...k, pocket: '' } : k));
  names.forEach(n => { cats = setCatPocket({ cats }, n, pocket).cats; });
  return { cats };
}
