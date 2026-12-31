import { learnedNames } from './autofill';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { sampleData } from './seed';
import { livePockets } from './derive';
import { UNCAT } from './folders';
import { addDays } from './dates';
import { allSteps, askedSteps, isPayAsked, payMenu, paySteps, readAmount, saveAnswers, savePurchase, savedReply, shortcutPeople, togglePayAsk, toggleQuestion, type Answers } from './shortcut';

const base = sampleData(), d: typeof base = { ...base, settings: { ...base.settings, askOff: [] } }, ana = [{ name: 'Ana' }], ts = new Date(2026, 11, 29, 12).getTime(), day = '2026-12-29';
const bank = d.accounts.find(a => a.type === 'bank')!, pocket = livePockets(d)[0], folder = d.cats.find(k => k.subs.length)!;
const save = (x: Answers, from = d) => saveAnswers(from, { amount: '18000', ...x }, 'es-1', ts)!;
const bal = (y: typeof d, id = bank.id) => y.accounts.find(a => a.id === id)!.bal;

describe('the questions', () => {
  it('asks everything until one is taken out, and never loses how much', () => {
    expect(askedSteps(d, ana).map(s => s.id)).toEqual(['amount', 'name', 'cat', 'pocket', 'friend', 'acct', 'date', 'tags']);
    const off = { ...d, ...toggleQuestion(d, 'tags') };
    expect(askedSteps(off, ana).map(s => s.id)).not.toContain('tags');
    expect({ ...off, ...toggleQuestion(off, 'tags') }.settings.askOff).toEqual([]);
    expect(toggleQuestion(d, 'amount')).toEqual({});
  });
  it('who paid and which day are out until you add them', () => {
    expect(askedSteps(base, ana).map(s => s.id)).toEqual(['amount', 'name', 'cat', 'pocket', 'friend', 'acct', 'tags']);
    const inside = (x: typeof base) => askedSteps(x, ana).find(s => s.id === 'friend')!.options![1].next![0].id;
    expect(inside(base)).toBe('share'); expect(inside({ ...base, ...toggleQuestion(base, 'payer') })).toBe('payer');
    expect(toggleQuestion(base, 'date').settings!.askOff).toEqual(['payer']);
    expect(save({ friend: '|Ana', share: 'half', acct: bank.id }, base).data.debts![0]).toMatchObject({ dir: 'owed', amt: 9000 });
    const noFriend = { ...base, ...toggleQuestion(base, 'friend') }; expect(allSteps(noFriend, ana).map(s => s.id)).not.toContain('payer');
  });
  it('leaves out what has nothing to choose from', () => {
    const bare = { ...d, pockets: [], tags: [], debts: [] };
    expect(allSteps(bare, shortcutPeople(bare, [])).map(s => s.id)).toEqual(['amount', 'name', 'cat', 'acct', 'date']);
    expect(allSteps({ ...d, settings: { ...d.settings, simple: true } }, ana).map(s => s.id)).toEqual(['amount', 'name', 'cat', 'acct', 'date']);
  });
});

describe('saving the answers', () => {
  it('everything answered', () => {
    const r = save({ name: '+', text: ' Almuerzo ', cat: folder.name, sub: folder.subs[0], pocket: pocket.id, friend: '', acct: bank.id, date: 'yesterday', tags: [d.tags[0], 'nope'] });
    expect(r.expense).toMatchObject({ id: 'es-1', amt: 18000, note: 'Almuerzo', cat: folder.name, sub: folder.subs[0], p: pocket.id, a: bank.id, date: addDays(day, -1), tags: [d.tags[0]] });
    expect(bal(r.data)).toBe(bal(d) - 18000);
    expect(savedReply(r.data, r.expense).amount).toContain('18');
    // The iPhone hands it over again: nothing is doubled.
    expect(saveAnswers(r.data, { amount: '18000' }, 'es-1', ts)).toBeUndefined();
  });
  it('only how much: today, uncategorized and in no pocket', () => {
    const r = save({}); expect(r.expense).toMatchObject({ amt: 18000, p: '', cat: UNCAT, note: UNCAT, date: day, tags: [] });
    expect(d.accounts.some(a => a.id === r.expense.a)).toBe(true);
  });
  it('a name always filed the same way brings the rest', () => {
    const e = { id: 'a', ts: 1, amt: 1, p: pocket.id, a: bank.id, note: 'Zzz', cat: folder.name, sub: folder.subs[0], date: day, tags: [] };
    const known = { ...d, expenses: [e, { ...e, id: 'b' }, ...d.expenses] };
    expect(save({ name: 'Zzz' }, known).expense).toMatchObject({ p: pocket.id, a: bank.id, cat: folder.name, sub: folder.subs[0] });
    // What was answered wins.
    expect(save({ name: 'Zzz', pocket: '', cat: '' }, known).expense).toMatchObject({ p: '', cat: UNCAT });
  });
  it('a known name only asks what you paid with, picked or typed', () => {
    const e = { id: 'a', ts: 1, amt: 1, p: pocket.id, a: bank.id, note: 'Zzz', cat: folder.name, sub: folder.subs[0], date: day, tags: [] }, only = (es: typeof d.expenses) => ({ ...d, expenses: es });
    const names = (x: typeof d) => { const o = askedSteps(x, ana).find(s => s.id === 'name')!.options!; return { listed: o[2], typed: o[0].next![0].options![0] }; };
    const sure = names(only([e, { ...e, id: 'b' }])), all = ['cat', 'date', 'friend', 'payer', 'pocket', 'tags'];
    expect([...sure.listed.skip!].sort()).toEqual(all); expect(sure.typed).toMatchObject({ id: 'zzz', name: 'Zzz', skip: sure.listed.skip });
    // A deleted pocket is asked again.
    expect(names({ ...only([e, { ...e, id: 'b' }]), pockets: d.pockets.filter(x => x.id !== pocket.id) }).listed.skip).not.toContain('pocket');
    // Only the tags change: nothing to ask, and it keeps the ones they share.
    const [t1, t2] = d.tags, tagged = only([{ ...e, tags: [t1] }, { ...e, id: 'b', tags: [t1] }, { ...e, id: 'c', tags: [t1, t2] }, { ...e, id: 'd', tags: [t1, t2] }]);
    expect([...names(tagged).listed.skip!].sort()).toEqual(all); expect(save({ name: 'Zzz' }, tagged).expense).toMatchObject({ p: pocket.id, cat: folder.name, tags: [t1] });
    // Filed in two categories: only which one.
    const f = { ...e, sub: folder.subs[1], p: '' }, two = only([e, { ...e, id: 'b' }, { ...f, id: 'c' }, { ...f, id: 'd' }]), ask = names(two).listed;
    expect(ask.skip).toBeUndefined(); expect(ask.next!.map(s => s.id)).toEqual(['as']);
    const other = ask.next![0].options!.find(o => o.id.includes(folder.subs[1]))!; expect([...other.skip!].sort()).toEqual(all);
    expect(save({ name: 'Zzz', as: other.id }, two).expense).toMatchObject({ cat: folder.name, sub: folder.subs[1], p: '', a: bank.id, date: day });
  });
  it('shared: you paid', () => {
    const half = save({ friend: '|Ana', payer: 'me', share: 'half', acct: bank.id });
    expect(half.expense.amt).toBe(9000); expect(half.data.debts![0]).toMatchObject({ dir: 'owed', name: 'Ana', amt: 9000, exp: 'es-1' });
    expect(bal(half.data)).toBe(bal(d) - 18000);
    const all = save({ friend: '|Ana', payer: 'me', share: 'all', acct: bank.id });
    expect(all.expense.amt).toBe(0); expect(all.data.debts![0].amt).toBe(18000); expect(bal(all.data)).toBe(bal(d) - 18000);
    // Never more than the total.
    expect(save({ friend: '|Ana', payer: 'me', share: 'other', part: '50000', acct: bank.id }).data.debts![0].amt).toBe(18000);
  });
  it('shared: they paid, so no account of yours moves', () => {
    const r = save({ friend: '|Ana', payer: 'them', share: 'other', part: '5000' });
    expect(r.expense).toMatchObject({ amt: 5000, a: '' }); expect(r.data.debts![0]).toMatchObject({ dir: 'owe', name: 'Ana', amt: 5000 });
    expect(r.data.accounts).toEqual(d.accounts);
  });
  it('simple mode, and amounts that are not one', () => {
    const s = { ...d, settings: { ...d.settings, simple: true } };
    expect(save({ cat: folder.name, acct: bank.id }, s).expense).toMatchObject({ id: 'es-1', cat: folder.name, date: day, amt: 18000 });
    for (const amount of ['0', '-5', 'x', 'Infinity']) expect(saveAnswers(d, { amount }, 'z', ts)).toBeUndefined();
  });
});

describe('Apple Pay', () => {
  const pay = (x: Answers, from = d) => savePurchase(from, { paid: '$ 25.000', store: 'EXITO CL 80 0123', card: 'Visa Oro', ...x }, 'es-9', ts)!;
  it('reads the amount the way each phone writes it', () => {
    expect(['$\u00a025.000', 'COP 25,000', '25.000,50', '1,234,567', '$12.50', 'S/. 40.00', 'US$ 1.250,5'].map(readAmount)).toEqual([25000, 25000, 25000.5, 1234567, 12.5, 40, 1250.5]);
  });
  it('asks only what it cannot know, and each one can be taken out', () => {
    expect(paySteps(d, ana).map(s => s.id)).toEqual(['cat', 'pocket', 'friend', 'tags']);
    expect(payMenu(d, ana).steps.map(s => s.id)).toEqual(['cat', 'pocket']);
    const off = { ...d, ...togglePayAsk(d, 'cat') }; expect(isPayAsked(off, 'cat')).toBe(false); expect(isPayAsked({ ...off, ...togglePayAsk(off, 'cat') }, 'cat')).toBe(true);
    expect(paySteps(d, ana).find(s => s.id === 'friend')!.options![1].next![0].id).toBe('share');
  });
  it('a new card is asked once and goes there from then on', () => {
    const r = pay({ acct: bank.id, cat: folder.name, sub: folder.subs[0], pocket: pocket.id });
    expect(r.expense).toMatchObject({ id: 'es-9', amt: 25000, a: bank.id, p: pocket.id, cat: folder.name, store: 'EXITO CL 80 0123', card: 'Visa Oro', date: day });
    expect(bal(r.data)).toBe(bal(d) - 25000); expect(r.data.expenses[0]).toEqual(r.expense);
    expect(payMenu(r.data, ana).cards).toEqual(['Visa Oro']);
    const next = savePurchase(r.data, { paid: '$ 5.000', store: 'Otra', card: 'Visa Oro', cat: folder.name, sub: folder.subs[0], pocket: '' }, 'es-10', ts)!;
    expect(next.expense.a).toBe(bank.id); expect(savePurchase(r.data, { paid: '$ 25.000' }, 'es-9', ts)).toBeUndefined();
  });
  it('closed without answering: saved anyway, and a card nobody named moves no account', () => {
    const r = pay({}); expect(r.expense).toMatchObject({ amt: 25000, a: '', card: 'Visa Oro' }); expect(r.data.accounts).toEqual(d.accounts);
    expect(r.data.notifications.some(n => n.kind === 'applecard' && n.card === 'Visa Oro')).toBe(true);
    // Twice without answering isn't something learned: it still asks next time.
    const two = savePurchase(r.data, { paid: '$ 25.000', store: 'EXITO CL 80 0123', card: 'Visa Oro' }, 'es-8', ts)!.data;
    expect(two.expenses[0].cat).toBe('Uncategorized'); expect(payMenu(two, ana).stores.some(s => s.id === 'exito cl')).toBe(false);
    // Handed over again, answered or not: nothing is doubled.
    expect(savePurchase(r.data, { paid: '$ 25.000', acct: bank.id, cat: folder.name }, 'es-9', ts)).toBeUndefined();
    // The card named and then closed: it does go to its account.
    const half = pay({ acct: bank.id }); expect(half.expense.a).toBe(bank.id); expect(bal(half.data)).toBe(bal(d) - 25000);
  });
  it('a known store fills itself in, by the name you gave it', () => {
    const e = { id: 'a', ts: 1, amt: 1, p: pocket.id, a: bank.id, note: 'Zzz', cat: folder.name, sub: folder.subs[0], date: day, tags: [], store: 'EXITO CL 80 9' };
    const known = { ...d, expenses: [e, { ...e, id: 'b' }], settings: { ...d.settings, quickAdd: { key: '', cards: { 'Visa Oro': bank.id } } } };
    expect(payMenu(known, ana).stores.find(s => s.id === 'exito cl')?.skip).toContain('pocket');
    expect(pay({}, known).expense).toMatchObject({ note: 'Zzz', p: pocket.id, a: bank.id, cat: folder.name, sub: folder.subs[0], store: 'EXITO CL 80 0123' });
  });
  it('the second visit to a store asks nothing, and the autofill has it from then on', () => {
    const one = pay({ acct: bank.id, cat: folder.name, sub: folder.subs[0], pocket: pocket.id }).data;
    expect(payMenu(one, ana).stores.find(s => s.id === 'exito cl')).toMatchObject({ skip: expect.arrayContaining(['cat', 'pocket', 'tags']) });
    const two = savePurchase(one, { paid: '$ 9.000', store: 'EXITO CL 80 0777', card: 'Visa Oro' }, 'es-10', ts + 1)!;
    expect(two.expense).toMatchObject({ id: 'es-10', amt: 9000, cat: folder.name, sub: folder.subs[0], p: pocket.id, a: bank.id });
    expect(learnedNames(two.data).some(l => l.key === 'exito cl' && l.count === 2)).toBe(true);
    // Closed after the category: the pocket was never answered, so it isn't learned yet.
    const half = pay({ acct: bank.id, cat: folder.name, sub: folder.subs[0] }).data;
    expect(payMenu(half, ana).stores.some(s => s.id === 'exito cl')).toBe(false);
    // Taken out of the autofill: it asks again.
    const out = { ...one, settings: { ...one.settings, autofill: { forgot: ['exito cl'] } } };
    expect(payMenu(out, ana).stores.some(s => s.id === 'exito cl')).toBe(false);
  });
  it('amounts that are not one', () => { for (const paid of ['', '$ 0', 'x']) expect(savePurchase(d, { paid, store: 'A' }, 'z', ts)).toBeUndefined(); });
});
