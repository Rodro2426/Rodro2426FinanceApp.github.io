// "Add expense", the iPhone shortcut (ios/Pockets/AddExpense.swift). The app writes down the questions with their
// answers ready to pick; the iPhone only shows them, one after another, and hands back what was chosen.
import { learnedNames, matchName, usable, type Fill, type Learned } from './autofill';
import { isInnerBox } from './boxes';
import { cardAccount, importInbox, linkCard, storeKey } from './quickadd';
import { cashbackOn, cashbackPct } from './cards';
import { addDays, ctxAt, iso, todayISO } from './dates';
import { debtsOf } from './debts';
import { allStats, chargeAccount, fmt, fmtRound, livePockets, roundAmt, uid } from './derive';
import { UNCAT, catLabel } from './folders';
import { addPaidByFriend, addYouPaid, splitShares } from './friendSplit';
import { addSimple, simpleCats } from './simple';
import { tr } from './i18n';
import type { Data, Expense } from './types';

export const QUESTIONS = ['amount', 'name', 'cat', 'pocket', 'friend', 'payer', 'acct', 'date', 'tags'] as const;
export type Question = typeof QUESTIONS[number];
/** `of`: whose colour and icon it wears. `next`: what it asks right after. `skip`: what it no longer needs to ask. */
export interface Choice { id: string; name: string; sub?: string; of?: ['pocket' | 'cat' | 'acct' | 'none', string]; next?: Step[]; skip?: Question[] }
/** `text` with options: writing the name of one counts as picking it.
 *  `many`: asks again (`again`) until the first choice, which is "none" and then `done`. */
export interface Step { id: string; kind: 'amount' | 'text' | 'date' | 'list' | 'many'; ask: string; again?: string; done?: string; options?: Choice[] }
export interface Person { name: string; friend?: string }
/** What came back: one answer for each step that was asked. */
export type Answers = Record<string, string | string[]>;

const step = (id: string, kind: Step['kind'], ask: string, options?: Choice[]): Step => ({ id, kind, ask: tr(ask), ...(options ? { options } : {}) });
const pick = (id: string, name: string, more: Partial<Choice> = {}): Choice => ({ id, name: tr(name), ...more });

/** Friends with an account first, then whoever you already have debts with. */
export function shortcutPeople(d: Data, friends: Person[]): Person[] {
  const names = [...new Set(debtsOf(d).filter(x => !x.friend).map(x => x.name))];
  return [...friends, ...names.map(name => ({ name }))].slice(0, 12);
}

const wayId = (f: Fill) => `${f.cat}|${f.sub}`;
/** The ways a name is filed, most used first. When only the tags change it's one way, with the tags they share. */
/** "Uncategorized" twice (Apple Pay's questions closed, say) teaches nothing. */
const known = (d: Data) => learnedNames(d).filter(l => l.name !== UNCAT && ways(l).length);
function ways(l: Learned): Fill[] {
  const by = new Map<string, Fill>();
  for (const { count: _, ...o } of l.options.filter(o => o.cat !== UNCAT)) { const was = by.get(wayId(o)); by.set(wayId(o), was ? { ...was, tags: was.tags.filter(t => o.tags.includes(t)) } : o); }
  return [...by.values()];
}

/** What a name fills in: its only way, or the one that was picked. */
function filedAs(d: Data, note: string, as?: string): Fill | undefined {
  const m = note ? matchName(d, note) : {}, l = m.sure ?? m.choices, all = l ? ways(l) : [];
  return all.length === 1 ? all[0] : all.find(o => wayId(o) === as);
}

/** A name you've used before already knows the rest, so only what you paid with is asked, since that changes. Also what
 *  it can't fill any more (a deleted pocket), or which one it was when you file it in different categories. */
function knownName(d: Data, l: Learned): Choice {
  const skip = (f: Fill): Question[] => ['friend', 'payer', 'date', 'tags',
    ...(d.cats.some(k => k.name === f.cat) ? ['cat' as const] : []), ...(f.p === '' || d.pockets.some(p => p.id === f.p && !p.off) ? ['pocket' as const] : [])];
  const all = ways(l);
  if (all.length === 1) return { id: l.name, name: l.name, skip: skip(all[0]) };
  return { id: l.name, name: l.name, next: [step('as', 'list', 'Which one was it?', all.map(o => pick(wayId(o), catLabel([o.cat, o.sub]), {
    sub: tr(d.pockets.find(p => p.id === o.p)?.name ?? 'No pocket'), of: ['cat', o.cat], skip: skip(o) })))] };
}

/** Every question that makes sense with this data, also the ones taken out. */
export function allSteps(d: Data, people: Person[], today = todayISO()): Step[] {
  const simple = !!d.settings.simple, pockets = simple ? [] : livePockets(d), stats = new Map(allStats(d, ctxAt(today)).map(x => [x.id, x.left]));
  const folders = simple ? (({ first, more }) => [...first, ...more])(simpleCats(d)) : [];
  const cats: Choice[] = simple ? folders.map(n => pick(n, n, { of: ['cat', n] }))
    // As in the form: an expense goes in something inside a folder, or stays uncategorized.
    : d.cats.filter(k => k.subs.length && k.name !== UNCAT).map(k => pick(k.name, k.name, { of: ['cat', k.name], next: [step('sub', 'list', `Which one in ${tr(k.name)}?`, k.subs.map(s => pick(s, s, { of: ['cat', k.name] })))] }));
  const accounts = d.accounts.filter(a => !isInnerBox(d, a)), names = known(d).map(l => ({ key: l.key, choice: knownName(d, l) }));
  const out: Step[] = [
    step('amount', 'amount', 'How much did you spend?'),
    step('name', 'list', 'What did you buy?', [
      pick('+', 'Type it', { next: [step('text', 'text', 'What did you buy?', names.map(k => ({ ...k.choice, id: k.key })))] }), pick('', 'No name'),
      ...names.slice(0, 6).map(k => k.choice)]),
    step('cat', 'list', 'Which category?', [...cats, ...(simple ? [] : [pick('', 'No category', { of: ['none', ''] })])])
  ];
  if (pockets.length) out.push(step('pocket', 'list', 'Which pocket?', [
    ...pockets.map(p => { const left = stats.get(p.id) ?? 0; return pick(p.id, p.name, { sub: tr(left < 0 ? `${fmtRound(-left)} over` : `${fmtRound(left)} left`), of: ['pocket', p.id] }); }), pick('', 'No pocket', { of: ['none', ''] })]));
  if (!simple && people.length) { out.push(step('friend', 'list', 'Is it shared?', [pick('', "No, it's all mine"),
    ...people.map((x): Choice => {
      const share = (other: string): Step[] => [step('share', 'list', 'How do you split it?', [
        pick('half', 'Half each'), pick('all', other === 'owed' ? `${x.name} owes me all of it` : `I owe ${x.name} all of it`),
        pick('other', 'Other amount', { next: [step('part', 'amount', other === 'owed' ? `How much does ${x.name} owe you?` : `How much do you owe ${x.name}?`)] })])];
      return { id: `${x.friend ?? ''}|${x.name}`, name: x.name, next: isAsked(d, 'payer') ? [step('payer', 'list', 'Who paid?', [pick('me', 'Me', { next: share('owed') }), ({ id: 'them', name: x.name, next: share('owe'), skip: ['acct'] as Question[] })])] : share('owed') };
    })]));
    // Here only for the settings: it's asked inside the one before.
    if (isAsked(d, 'friend')) out.push(step('payer', 'list', 'Who paid?', [pick('me', 'Me')]));
  }
  if (accounts.length) out.push(step('acct', 'list', 'What did you pay with?', accounts.map(a => pick(a.id, a.name, { sub: a.type === 'card' ? tr(`${fmtRound((a.limit || 0) - a.bal)} available`) : fmtRound(a.bal), of: ['acct', a.id] }))));
  out.push(step('date', 'list', 'What day was it?', [pick('today', 'Today'), pick('yesterday', 'Yesterday'), pick('+', 'Another day', { next: [step('day', 'date', 'What day was it?')] })]));
  if (!simple && d.tags.length) out.push({ ...step('tags', 'many', 'Does it have a tag?', [pick('', 'No tags'), ...d.tags.map(t => ({ id: t, name: '#' + t }))]), again: tr('Another tag?'), done: tr('Done') });
  return out;
}

/** Out until someone adds them in the settings: you paid, and it was today. */
const OFF: Question[] = ['payer', 'date'];
export const isAsked = (d: Data, q: string) => q === 'amount' || !(d.settings.askOff ?? OFF).includes(q as Question);
export const askedSteps = (d: Data, people: Person[], today?: string) => allSteps(d, people, today).filter(s => s.id !== 'payer' && isAsked(d, s.id));
/** Takes a question out, or puts it back. How much is always asked. */
export const toggleQuestion = (d: Data, q: Question): Partial<Data> => {
  const off = d.settings.askOff ?? OFF;
  return q === 'amount' ? {} : { settings: { ...d.settings, askOff: off.includes(q) ? off.filter(x => x !== q) : [...off, q] } };
};

/**
 * Saves it the same way as the form. What wasn't asked: a name always filed the same way brings its category, pocket,
 * account and tags; without one it's today, uncategorized, in no pocket, on the last account used.
 * Undefined: no valid amount, or it was already saved (the iPhone hands it over again until it hears it was).
 */
export function saveAnswers(d: Data, x: Answers, id: string, ts: number, from?: Fill): { data: Data; expense: Expense } | undefined {
  const s = (k: string) => (typeof x[k] === 'string' ? x[k] as string : undefined), total = roundAmt(Number(s('amount')));
  if (!(total > 0) || !Number.isFinite(total) || d.expenses.some(e => e.id === id)) return;
  const has = (a?: string) => a !== undefined && d.accounts.some(y => y.id === a), day = iso(new Date(ts));
  const note = (s('name') === '+' ? s('text') ?? '' : s('name') ?? '').trim().slice(0, 80), date = s('date') === '+' ? s('day') ?? day : s('date') === 'yesterday' ? addDays(day, -1) : day;
  const last = [...d.expenses].sort((a, b) => b.ts - a.ts).find(e => has(e.a) && !e.ruleId)?.a ?? d.accounts.find(a => !a.notMine)?.id ?? d.accounts[0]?.id ?? '';
  const none = { p: '', a: last, cat: '', sub: '', tags: [] as string[] }, way = from ?? filedAs(d, note, s('as')), fill = way ? usable(d, way, none) : none;
  const a = has(s('acct')) ? s('acct')! : fill.a, card = d.accounts.find(y => y.id === a);
  if (d.settings.simple) {
    const { patch, id: made } = addSimple(d, { amt: total, date, note, cat: s('cat') || fill.cat || 'Other', acct: a, every: false });
    const expenses = patch.expenses!.map(e => (e.id === made ? { ...e, id, ts } : e));
    return { data: { ...d, ...patch, expenses }, expense: expenses.find(e => e.id === id)! };
  }
  const p = s('pocket') === undefined ? fill.p : d.pockets.some(y => y.id === s('pocket') && !y.off) ? s('pocket')! : '';
  const asked = s('cat') !== undefined, sub = asked ? s('sub') ?? '' : fill.sub, cat = sub ? (asked ? s('cat')! : fill.cat) : UNCAT;
  const tags = Array.isArray(x.tags) ? x.tags.filter(t => d.tags.includes(t)) : fill.tags;
  const base = { id, ts, p, note: note || (asked && s('cat')) || UNCAT, date, tags, cat, sub };
  const [uidOf, ...rest] = (s('friend') ?? '').split('|'), who: Person | undefined = rest.length ? { name: rest.join('|'), ...(uidOf ? { friend: uidOf } : {}) } : undefined, theirs = s('payer') === 'them';
  // What one owes the other: them to you when you paid, you to them when they did.
  const part = !who ? 0 : s('share') === 'all' ? total : s('share') === 'other' ? Math.min(total, Math.max(0, roundAmt(Number(s('part')) || 0))) : (h => (theirs ? h.mine : h.owed[0]))(splitShares(total, [0], true));
  let data: Data;
  if (who && theirs && part > 0) data = addPaidByFriend(d, { ...base, amt: part }, who, uid('debt'));
  else {
    const mine = roundAmt(total - part), cb = card?.cashback?.all ? Math.min(cashbackOn(total, cashbackPct(card)), mine) : 0;
    const e: Expense = { ...base, a, amt: mine - cb, ...(cb > 0 ? { cb } : {}) };
    data = who && part > 0 ? addYouPaid(d, e, [who], [part]) : { ...d, expenses: [e, ...d.expenses], accounts: chargeAccount(d.accounts, a, e.amt) };
  }
  return { data, expense: data.expenses.find(e => e.id === id)! };
}

/* ---------------- Apple Pay on the iPhone: Wallet's automation runs "Add purchase" with the amount, the store and the card ---------------- */
export const PAY_ASKS = ['cat', 'pocket', 'friend', 'tags'] as const;
export type PayAsk = typeof PAY_ASKS[number];
const payOff = (d: Data): PayAsk[] => d.settings.payOff ?? ['friend', 'tags'];
export const isPayAsked = (d: Data, q: string) => !payOff(d).includes(q as PayAsk);
export const togglePayAsk = (d: Data, q: PayAsk): Partial<Data> => ({ settings: { ...d.settings, payOff: isPayAsked(d, q) ? [...payOff(d), q] : payOff(d).filter(x => x !== q) } });
/** Its questions, also the ones taken out: you paid, today, and the store and the amount are known. */
export function paySteps(d: Data, people: Person[], today?: string): Step[] {
  const mine = { ...d, settings: { ...d.settings, askOff: ['payer' as const] } };
  return allSteps(mine, people, today).filter(s => (PAY_ASKS as readonly string[]).includes(s.id));
}
/** Stores you've already paid in with Apple Pay, filed as the last time: the second visit asks nothing. From then on the
 *  autofill has it as one more name. Not the ones you took out of the autofill, nor the ones left uncategorized. */
function storesBefore(d: Data): Map<string, Learned> {
  const out = new Map<string, Learned>(), forgot = new Set(d.settings.autofill?.forgot ?? []);
  // Without a pocket the questions may have been closed halfway: it takes two the same, like any name.
  const pockets = !d.settings.simple && isPayAsked(d, 'pocket') && livePockets(d).length > 0;
  for (const e of [...d.expenses].sort((a, b) => b.ts - a.ts)) {
    const key = e.store ? storeKey(e.store) : '';
    if (!key || out.has(key) || (pockets && !e.p) || e.split || !e.cat || e.cat === UNCAT || forgot.has(storeKey(e.note))) continue;
    out.set(key, { key, name: e.note, count: 1, lastAmt: e.amt, pinned: false, options: [{ p: e.p, a: e.a, cat: e.cat, sub: e.sub || '', tags: e.tags ?? [], count: 1 }] });
  }
  return out;
}
/** What the iPhone needs to know while you pay. `stores`: the ones that fill themselves in. `acct`: only for a card it hasn't seen. */
export function payMenu(d: Data, people: Person[], today?: string) {
  const names = new Map(known(d).map(l => [l.key, knownName(d, l)])), stores = new Map(names), named = d.settings.quickAdd?.names ?? {};
  // As Wallet writes them ("EXITO CL 80"): by the name you gave them, or by what you answered the last time.
  for (const [key, l] of storesBefore(d)) stores.set(key, names.get(storeKey(l.name)) ?? knownName(d, l));
  for (const [key, note] of Object.entries(named)) { const k = names.get(storeKey(note)); if (k) stores.set(key, k); }
  const accounts = d.accounts.filter(a => !a.notMine);
  return {
    home: d.settings.currency, steps: paySteps(d, people, today).filter(s => isPayAsked(d, s.id)), stores: [...stores].map(([id, c]) => ({ ...c, id })),
    acct: allSteps(d, people, today).find(s => s.id === 'acct'),
    cards: Object.entries(d.settings.quickAdd?.cards ?? {}).filter(([, a]) => accounts.some(x => x.id === a)).map(([name]) => name), names: accounts.map(a => a.name.trim()).filter(Boolean),
    test: tr('It works. Your next Apple Pay purchase is written down on its own.'), foreign: tr('It was in another currency: add it by hand in POCKETS.')
  };
}
/** "$ 25.000", "COP 25,000", "25.000,50" → a number. The last separator is the decimal one, unless it repeats or has 3 digits after it. */
export function readAmount(text: string): number {
  const s = text.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, ''), at = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (at < 0) return Number(s);
  const whole = s.slice(0, at).replace(/[.,]/g, ''), rest = s.slice(at + 1), both = s.includes('.') && s.includes(',');
  return Number(!both && (s.indexOf(s[at]) !== at || rest.length === 3) ? whole + rest : `${whole}.${rest}`);
}
/**
 * A purchase from Wallet. Nothing answered (the window was closed) or a card nobody said whose it is: it's saved the way
 * the old inbox does, with its notices, and uncategorized unless you've filed that store before. The card you picked an account for goes there from now on.
 */
export function savePurchase(d: Data, x: Answers, id: string, ts: number): { data: Data; expense: Expense } | undefined {
  const s = (k: string) => (typeof x[k] === 'string' ? (x[k] as string).trim() : ''), amt = readAmount(s('paid')), card = s('card').slice(0, 60), store = s('store').slice(0, 80);
  if (!(amt > 0) || d.expenses.some(e => e.id === id || e.id === `eq-${id}`)) return;
  let now: Data = { ...d, settings: { ...d.settings, quickAdd: d.settings.quickAdd ?? { key: '' } } };
  const said = now.accounts.find(a => a.id === s('acct'));
  if (card && said) now = { ...now, ...linkCard(now, card, said.id) };
  const key = storeKey(store), note = now.settings.quickAdd!.names?.[key] ?? now.expenses.find(e => e.store && storeKey(e.store) === key)?.note ?? learnedNames(now).find(l => l.key === key)?.name ?? store;
  const a = said?.id ?? cardAccount(now, card), taught = known(now).some(l => l.key === storeKey(note)), before = taught ? undefined : storesBefore(now).get(key);
  const way = filedAs(now, note, s('as')) ?? (before && ways(before)[0]), answered = x.cat !== undefined || x.pocket !== undefined || !!way;
  if (!a || !answered) {
    const { patch } = importInbox(now, [{ id, amt, note: store, card, account: said?.name, ts }]), seen = now.expenses.some(e => (e.store ? storeKey(e.store) === key : storeKey(e.note) === key));
    const was = patch?.expenses?.find(e => e.id === `eq-${id}`); if (!was) return;
    const expense = store && seen ? was : { ...was, cat: UNCAT, sub: '' };
    return { data: { ...now, ...patch, expenses: patch!.expenses!.map(e => (e === was ? expense : e)) }, expense };
  }
  const r = saveAnswers(now, { ...x, amount: String(amt), name: note, acct: a }, id, ts, way); if (!r) return;
  const expense = { ...r.expense, ...(store ? { store } : {}), ...(card ? { card } : {}) };
  return { data: { ...r.data, expenses: r.data.expenses.map(e => (e.id === id ? expense : e)) }, expense };
}

/** What the iPhone says once it's saved. */
export function savedReply(d: Data, e: Expense): { title: string; amount: string; line: string; say: string } {
  const p = d.pockets.find(x => x.id === e.p), left = p && !d.settings.simple ? allStats(d, ctxAt(todayISO())).find(x => x.id === p.id)?.left : undefined;
  const line = left === undefined ? tr(catLabel([e.cat ?? '', e.sub ?? ''])) : `${tr(p!.name)} · ${tr(left < 0 ? `${fmtRound(-left)} over` : `${fmtRound(left)} left`)}`;
  return { title: tr('Expense saved'), amount: '−' + fmt(e.amt), line, say: `${tr('Expense saved')}: ${fmt(e.amt)}. ${line}.` };
}
