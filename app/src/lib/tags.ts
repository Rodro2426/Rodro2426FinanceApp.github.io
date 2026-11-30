// Renaming and deleting tags. A tag lives in two places: the list you pick from (`tags`) and on each expense.
import type { Data } from './types';

/** Same clean-up as when a tag is typed: trimmed, lower case, no leading #. */
export const cleanTag = (s: string) => s.trim().toLowerCase().replace(/^#+/, '');

/** Puts `to` where `from` was, in the list and on every expense (null removes it). Landing on a tag that already
 *  exists merges the two, so nothing ends up with the same tag twice. */
function swapTag(d: Pick<Data, 'tags' | 'expenses'>, from: string, to: string | null): Pick<Data, 'tags' | 'expenses'> {
  const swap = (list: string[]) => {
    if (!list.includes(from)) return list;
    const out: string[] = [];
    for (const t of list) { const v = t === from ? to : t; if (v && !out.includes(v)) out.push(v); }
    return out;
  };
  return { tags: swap(d.tags), expenses: d.expenses.map(e => (e.tags?.includes(from) ? { ...e, tags: swap(e.tags) } : e)) };
}

export const renameTag = (d: Pick<Data, 'tags' | 'expenses'>, from: string, to: string) => {
  const t = cleanTag(to);
  return !t || t === from ? { tags: d.tags, expenses: d.expenses } : swapTag(d, from, t);
};

/** Deletes a tag. With `into`, its expenses get that tag instead; without it, they just lose the tag. */
export const deleteTag = (d: Pick<Data, 'tags' | 'expenses'>, tag: string, into?: string) => swapTag(d, tag, into ?? null);

/** How many expenses carry this tag. */
export const tagUses = (d: Pick<Data, 'expenses'>, tag: string) => d.expenses.filter(e => e.tags?.includes(tag)).length;
