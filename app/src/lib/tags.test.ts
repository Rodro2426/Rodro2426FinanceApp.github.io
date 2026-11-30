import { describe, expect, it } from 'vitest';
import { deleteTag, renameTag, tagUses } from './tags';
import type { Expense } from './types';

const ex = (id: string, tags: string[]) => ({ id, tags }) as unknown as Expense;
const d = { tags: ['friends', 'home', 'date'], expenses: [ex('a', ['friends', 'date']), ex('b', ['home']), ex('c', [])] };

describe('tags', () => {
  it('renames in the list and on expenses, keeping the order', () => {
    const r = renameTag(d, 'friends', '  #Amigos ');
    expect(r.tags).toEqual(['amigos', 'home', 'date']);
    expect(r.expenses[0].tags).toEqual(['amigos', 'date']);
    expect(r.expenses[1]).toBe(d.expenses[1]);
  });
  it('renaming onto an existing tag merges them without doubles', () => {
    const r = renameTag(d, 'date', 'friends');
    expect(r.tags).toEqual(['friends', 'home']);
    expect(r.expenses[0].tags).toEqual(['friends']);
  });
  it('an empty or unchanged name changes nothing', () => {
    expect(renameTag(d, 'home', '  ').tags).toBe(d.tags);
    expect(renameTag(d, 'home', 'Home').expenses).toBe(d.expenses);
  });
  it('deletes, or moves its expenses to another tag', () => {
    const gone = deleteTag(d, 'friends');
    expect(gone.tags).toEqual(['home', 'date']);
    expect(gone.expenses[0].tags).toEqual(['date']);
    const moved = deleteTag(d, 'home', 'date');
    expect(moved.tags).toEqual(['friends', 'date']);
    expect(moved.expenses[1].tags).toEqual(['date']);
    expect(tagUses(moved, 'date')).toBe(2);
  });
});
