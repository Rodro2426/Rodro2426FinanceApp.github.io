// The iPhone widgets (lib/widgets.ts): what they show must be what the app shows, and what's touched on them is saved once.
// WIDGETS_OUT=<dir> also writes the snapshots there, for ios/HomeWidgets/check to draw.
import 'fake-indexeddb/auto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bill, Data, Expense } from './types';
import { ctxAt } from './dates';
import { emptyData, sampleData } from './seed';
import { allStats, fmtRound, liveStats } from './derive';
import { freeView } from './free';
import { netWorth } from './networth';
import { getData, replaceData } from './store';
import { bestStreak, currentStreak } from './achievements';
import { applyLeft, buildSnap, buildSnaps, usual, type Left, type Snap } from './widgets';

const TODAY = '2026-11-12';
let lang = 'en';
vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'pockets-lang' ? lang : null), setItem: () => {}, removeItem: () => {} });
vi.useFakeTimers({ now: new Date(2026, 10, 12, 10), toFake: ['Date'] });
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
beforeEach(() => { lang = 'en'; replaceData(sampleData()); });

const exp = (over: Partial<Expense>): Expense => ({ id: 'x' + Math.random(), ts: 1, p: 'dine', a: 'a1', amt: 9000, note: 'Tinto', date: TODAY, tags: [], cat: 'Food & dining', sub: 'Coffee', ...over });
const put = (p: Partial<Data>) => { replaceData({ ...getData(), ...p }); return getData(); };
const people = [{ key: 'a', name: 'Juan', net: 98000, note: 'Concert' }, { key: 'b', name: 'Mamá', net: -64000 }, { key: 'c', name: 'Even', net: 0 }];
/** Every share is from 0 to 1 and no text says NaN, undefined or Infinity. */
function sane(s: Snap) {
  const walk = (v: unknown, at: string): void => {
    if (typeof v === 'number') expect(isFinite(v), at).toBe(true);
    else if (typeof v === 'string') expect(v, at).not.toMatch(/NaN|undefined|Infinity|null/);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (['ratio', 'share', 'h', 'at', 'used', 'line', 'paid', 'size'].includes(k) && typeof x === 'number') { expect(x, at + k).toBeGreaterThanOrEqual(0); expect(x, at + k).toBeLessThanOrEqual(1); } walk(x, `${at}.${k}`); }
    else expect(v, at).not.toBeUndefined();
  };
  walk(s, 'snap');
}
const dump = (name: string, s: Snap) => { const o = process.env.WIDGETS_OUT; if (o) { mkdirSync(o, { recursive: true }); writeFileSync(`${o}/${name}.json`, JSON.stringify(s, null, 1)); } };

describe('the snapshot', () => {
  it("says the same as the app's own screens", () => {
    const d = getData(), c = ctxAt(TODAY), s = buildSnap(d, TODAY, people);
    sane(s);
    const week = liveStats(d, c).filter(p => p.period === 'week');
    if (week.length === d.pockets.length) expect(s.safe.week.left).toBe(fmtRound(week.reduce((a, p) => a + p.left, 0)));
    expect(s.worth.total).toBe(fmtRound(netWorth(d).total));
    expect(s.pockets.map(p => p.left)).toEqual(allStats(d, c).map(p => fmtRound(p.left)));
    expect(s.people.rows.map(p => [p.name, p.mine])).toEqual([['Juan', true], ['Mamá', false]]);
    expect(s.people.owed).toBe(fmtRound(98000));
    dump('en', s);
  });
  it('without pockets counts like Home without pockets', () => {
    const d = put({ pockets: getData().pockets.map(p => ({ ...p, off: true })) }), s = buildSnap(d, TODAY), v = freeView(d, ctxAt(TODAY));
    sane(s);
    expect(s.safe.day.left).toBe(fmtRound(v.today.left)); expect(s.safe.month.left).toBe(fmtRound(v.left)); expect(s.pockets).toEqual([]);
  });
  it.each(['COP', 'USD', 'EUR', 'MXN', 'BRL', 'CLP', 'PEN', 'ARS', 'GBP'] as const)('is sane in %s, in both languages', cur => {
    for (const l of ['en', 'es']) { lang = l; put({ settings: { ...getData().settings, currency: cur } }); buildSnaps(getData(), TODAY, people).forEach(sane); }
  });
  it('is sane with nothing in it, with huge amounts, and over budget', () => {
    lang = 'es';
    const s = buildSnap(put(emptyData(getData())), TODAY); sane(s); dump('empty', s);
    expect(s.pay.total).toBe(0); expect(s.safe.verdict).toBe('');
    replaceData(sampleData());
    const k = 1370, big = put({ accounts: getData().accounts.map(a => ({ ...a, bal: a.bal * k + 0.45 })), expenses: getData().expenses.map(e => ({ ...e, amt: e.amt * k })), pockets: getData().pockets.map(p => ({ ...p, weeklyStr: String(Number(p.weeklyStr) * k) })), goals: getData().goals.map(g => ({ ...g, saved: g.saved * k, target: g.target * k })), bills: getData().bills.map(b => ({ ...b, amt: b.amt * k })), settings: { ...getData().settings, cents: true } });
    const b = buildSnap(big, TODAY, people.map(p => ({ ...p, net: p.net * k }))); sane(b); dump('big', b);
    replaceData(sampleData());
    const over = buildSnap(put({ expenses: [...getData().expenses, ...getData().pockets.map(p => exp({ id: 'o' + p.id, p: p.id, amt: 400000 }))] }), TODAY, people); sane(over); dump('over', over);
    expect(over.safe.day.tone).toBe('over'); expect(over.safe.verdict).toMatch(/por encima/);
    lang = 'en'; replaceData(sampleData());
    const u = 1 / 3700, usd = put({ settings: { ...getData().settings, currency: 'USD' }, incomeStr: '1300', accounts: getData().accounts.map(a => ({ ...a, bal: Math.round(a.bal * u * 100) / 100 })), expenses: getData().expenses.map(e => ({ ...e, amt: Math.round(e.amt * u * 100) / 100 })), pockets: getData().pockets.map(p => ({ ...p, weeklyStr: (Number(p.weeklyStr) * u).toFixed(2) })), goals: getData().goals.map(g => ({ ...g, saved: g.saved * u, target: g.target * u })), bills: getData().bills.map(b => ({ ...b, amt: b.amt * u })) });
    const e = buildSnap(usd, TODAY, people.map(p => ({ ...p, net: p.net * u }))); sane(e); dump('usd', e);
    expect(e.quick.cents).toBe(true);
  });
  it('hides every amount when asked, but not the names', () => {
    const s = buildSnap(getData(), TODAY, people, true), all = JSON.stringify({ ...s, quick: { ...s.quick, symbol: '' } });
    expect(all).not.toMatch(/\$\d/); expect(s.hidden).toBe(true); expect(s.pockets[0].name).toBe('Groceries');
  });
  it('leaves a week ready, each day on its own', () => {
    const days = buildSnaps(getData(), TODAY);
    expect(days.map(s => s.date)).toEqual(['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18']);
    expect(days[1].safe.bars.findIndex(b => b.when === 'today')).toBe(4);
    expect(days[1].pay.days).toBe(days[0].pay.days - 1);
  });
  it("shows next month's bills when this month has none left", () => {
    const d = put({ bills: getData().bills.map(b => ({ ...b, paidMonths: ['2026-11'] })) }), s = buildSnap(d, TODAY);
    expect(s.bills.rows.length).toBeGreaterThan(0); expect(s.bills.rows.every(r => r.month === 'Dec')).toBe(true); expect(s.bills.left).toBe(fmtRound(0)); expect(s.bills.paid).toBe(1);
  });
  it('counts to the next payday, past one that already came', () => {
    const s = buildSnap(getData(), TODAY);
    expect(s.pay.days).toBe(19); expect(s.pay.total).toBe(30); expect(s.pay.real).toHaveLength(12);
    const early = buildSnap(put({ bills: getData().bills.map(b => (b.kind === 'Income' ? { ...b, dueDay: 15, paidMonths: ['2026-11'] } : b)) }), TODAY);
    expect(early.pay.days).toBe(33);
  });
});

describe('what you touch on a widget', () => {
  it('finds what you buy again and again, with its latest price', () => {
    const d = put({ expenses: [exp({ id: 'a', ts: 5, amt: 9500 }), exp({ id: 'b', ts: 4, date: '2026-11-10' }), exp({ id: 'c', ts: 3, note: 'Once' }), exp({ id: 'd', ts: 1, date: '2026-07-01', note: 'Once' })] });
    expect(usual(d, TODAY).map(e => e.id)).toEqual(['a']);
  });
  it('saves a typed amount once, charging the account', () => {
    const d = getData(), left: Left = { id: '1', kind: 'expense', amt: 18500, pocket: 'groc', ts: Date.now() };
    const r = applyLeft(d, [left]), next = { ...d, ...r.patch };
    expect(r.added).toBe(1);
    const e = next.expenses.find(x => x.id === 'ew-1')!;
    expect(e).toMatchObject({ p: 'groc', amt: 18500, date: TODAY });
    const was = d.accounts.find(a => a.id === e.a)!, now = next.accounts.find(a => a.id === e.a)!;
    expect(now.bal - was.bal).toBe(was.type === 'card' ? 18500 : -18500);
    expect(applyLeft(next, [left])).toEqual({ patch: null, added: 0 });
  });
  it('repeats a usual one, and marks a bill as paid', () => {
    const d = getData(), like = d.expenses[0], bill = d.bills.find(b => b.id === 'b4') as Bill;
    const r = applyLeft(d, [{ id: '2', kind: 'often', ref: like.id, ts: Date.now() }, { id: '3', kind: 'paid', ref: bill.id, ts: Date.now() }]);
    expect(r.added).toBe(2);
    expect(r.patch!.expenses!.find(e => e.id === 'ew-2')).toMatchObject({ amt: like.amt, note: like.note, p: like.p, a: like.a });
    expect(r.patch!.bills!.find(b => b.id === 'b4')!.paidMonths).toContain('2026-11');
  });
  it("leaves out what no longer exists or isn't an amount", () => {
    const d = getData();
    expect(applyLeft(d, [{ id: '4', kind: 'often', ref: 'gone', ts: 1 }, { id: '5', kind: 'expense', amt: -5, ts: 1 }, { id: '6', kind: 'paid', ref: 'gone', ts: 1 }, { id: '7', kind: 'expense', amt: NaN, ts: 1 }]).patch).toBeNull();
    expect(applyLeft(d, [{ id: '8', kind: 'expense', amt: 100, pocket: 'gone', ts: Date.now() }]).patch!.expenses![0].p).toBe('');
  });
});

describe('the streak', () => {
  const on = (day: string) => exp({ date: day, ts: new Date(day + 'T12:00').getTime() });
  const days = (...xs: string[]) => put({ expenses: xs.map(on), zeroDays: [], restoredDays: [] });
  it('is the Calendar\'s, with today still to mark', () => {
    const d = days('2026-11-05', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'), s = buildSnap(d, TODAY).streak;
    expect(s).toMatchObject({ last: '2026-11-11', run: 4, best: 4, zero: true, marked: ['2026-11-05', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'] });
    expect(s.run).toBe(currentStreak(d, TODAY)); expect(s.best).toBe(bestStreak(d, TODAY));
    expect(s.week.map(x => x.day).join('')).toBe('FSSMTWT'); expect(s.week[6].date).toBe(TODAY);
    expect(s.month).toMatchObject({ key: '2026-11', first: 6, days: 30, today: 12 });
  });
  it("doesn't count an expense noted on a later day, nor offer \"nothing spent\" on a day with one", () => {
    const d = put({ expenses: [on('2026-11-10'), exp({ date: '2026-11-11', ts: new Date(2026, 10, 12, 9).getTime() }), exp({ date: TODAY, ts: new Date(2026, 10, 9).getTime() })], zeroDays: [], restoredDays: [] });
    expect(buildSnap(d, TODAY).streak).toMatchObject({ last: '2026-11-10', run: 1, zero: false });
  });
  it("isn't marked ahead of time by a payment that will be automatic", () => {
    const d = days('2026-11-11', TODAY), next = buildSnaps({ ...d, bills: d.bills.map(b => ({ ...b, auto: true })) }, TODAY);
    expect(next.map(x => x.streak.last)).toEqual(Array(7).fill(TODAY)); expect(next[1].streak.run).toBe(2); expect(next[1].streak.zero).toBe(true);
  });
  it('starts empty', () => { expect(buildSnap(days(), TODAY).streak).toMatchObject({ last: '', run: 0, best: 0, marked: [], zero: true }); });
  it('marks a day as nothing spent from the widget, once, and only if it is empty', () => {
    const d = days('2026-11-11'), z: Left = { id: 'z', kind: 'zero', ts: Date.now() }, r = applyLeft(d, [z]), next = { ...d, ...r.patch };
    expect(r).toEqual({ patch: { zeroDays: [TODAY] }, added: 1 }); expect(currentStreak(next, TODAY)).toBe(2);
    expect(applyLeft(next, [{ ...z, id: 'z2' }]).patch).toBeNull(); expect(applyLeft(days(TODAY), [z]).patch).toBeNull();
  });
});

// Cases where a widget used to say something the app doesn't.
const plain = (p: Partial<Data> = {}): Data => put({ ...emptyData(getData()), debts: [], accounts: [{ id: 'a1', name: 'Bank', kind: '', type: 'bank', bal: 1000000, hue: 1 }], ...p });
const bill = (p: Partial<Bill>): Bill => ({ id: 'r', name: 'Rent', kind: 'Bill', amt: 300000, dueDay: 20, hue: 1, paidMonths: [], acct: 'a1', ...p });
const salary = bill({ id: 's', name: 'Salary', kind: 'Income', amt: 2000000, dueDay: 30 });

describe('the same as the app', () => {
  it("doesn't call a quincena's first days over because of the last one", () => {
    // 700.000 a quincena. Wed Dec 16: the week is Dec 14–20, this quincena covers 16–20. Spent on the 14th and 15th belongs to the one before.
    const d = plain({ pockets: [{ id: 'p', name: 'Food', emoji: '', weeklyStr: '700000', hue: 1, period: 'half' }], expenses: [exp({ id: '1', p: 'p', date: '2026-12-14', amt: 300000 }), exp({ id: '2', p: 'p', date: '2026-12-15', amt: 300000 })] });
    const s = buildSnap(d, '2026-12-16');
    expect(s.safe.verdict).toMatch(/under/);
    expect(s.safe.bars.every(b => !b.over || b.when !== 'today')).toBe(true);
  });
  it('is fine, not careful, with nothing budgeted for today and nothing spent', () => {
    const s = buildSnap(plain({ pockets: [{ id: 'p', name: 'Food', emoji: '', weeklyStr: '70000', hue: 1, days: [0] }] }), TODAY);
    expect(s.safe.day.tone).toBe('fine');
  });
  it('counts a paid card payment at what was paid', () => {
    // 300.000 card payment already made and 100.000 bill still to pay: 75 % paid.
    const d = plain({ accounts: [...plain().accounts, { id: 'c', name: 'Visa', kind: '', type: 'card', bal: 0, hue: 1 }], bills: [bill({ id: 'cp', kind: 'CardPayment', toCard: 'c', amt: 0, dueDay: 5, paidMonths: ['2026-11'] }), bill({ amt: 100000 })], payments: [{ id: 'y', ts: 1, from: 'a1', to: 'c', amt: 300000, date: '2026-11-05', ruleId: 'cp', ruleMonth: '2026-11' }] });
    expect(buildSnap(d, TODAY).bills.paid).toBe(0.75);
  });
  it('takes off payday only what a goal has not saved for the bill', () => {
    // 1.000.000 in the bank, 200.000 of it saved for a 300.000 bill: 1.000.000 − 200.000 − 100.000 = 700.000.
    const d = plain({ bills: [salary, bill({})], goals: [{ id: 'g', name: 'Rent', hue: 1, saved: 200000, target: 300000, months: 1, bill: 'r' }] });
    const s = buildSnap(d, TODAY);
    expect(s.pay.left).toBe(fmtRound(700000)); expect(s.pay.before).toBe(fmtRound(100000));
  });
  it('gives the monthly amount for a goal as Budget does, with cents', () => {
    const d = plain({ settings: { ...getData().settings, currency: 'EUR' }, goals: [{ id: 'g', name: 'Trip', hue: 1, saved: 0, target: 100, months: 3 }] });
    expect(buildSnap(d, TODAY).goals[0].month.startsWith(fmtRound(100 / 3) + ' ')).toBe(true);
  });
  it('totals the whole month, as Home does', () => {
    const d = plain({ expenses: [exp({ amt: 5000 }), exp({ date: '2026-11-30', amt: 7000 })] });
    expect(buildSnap(d, TODAY).spend.total).toBe(fmtRound(12000));
  });
  it('puts the small folders and the real "Other" in one row, compared with the same folders', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'Other', 'H'];
    const d = plain({ expenses: names.flatMap((cat, i) => [exp({ cat, sub: '', amt: 8000 - i * 100 }), exp({ cat, sub: '', amt: 8000 - i * 100, date: '2026-10-05' })]) });
    const cats = buildSnap(d, TODAY).spend.cats;
    expect(cats.filter(x => x.id === 'Other')).toHaveLength(1); expect(cats).toHaveLength(7);
    expect(cats[6]).toMatchObject({ amt: fmtRound(7400 + 7300), change: '' });
  });
  it('has automatic payments made on the days they fall on', () => {
    const d = plain({ bills: [bill({ auto: true, dueDay: 14, start: '2026-11-01' })] }), days = buildSnaps(d, TODAY);
    expect(days[0].bills.paidCount).toBe(0);
    expect(days[3]).toMatchObject({ date: '2026-11-15' }); expect(days[3].bills.paidCount).toBe(1); expect(days[3].worth.total).toBe(fmtRound(700000));
  });
});

describe('what is saved from a widget', () => {
  const typed: Left = { id: 'w', kind: 'expense', amt: 10000, pocket: 'p', ts: Date.now() };
  it("never copies a balance adjustment or someone else's account", () => {
    const d = plain({ accounts: [...plain().accounts, { id: 'n', name: 'Mum', kind: '', type: 'card', bal: 0, hue: 1, notMine: true }], pockets: [{ id: 'p', name: 'Food', emoji: '', weeklyStr: '70000', hue: 1 }], expenses: [exp({ id: 'adj', p: '', ts: 9, sub: 'Balance adjustment', note: 'Balance adjustment' }), exp({ id: 'nm', p: 'p', a: 'n', ts: 8 })] });
    const e = applyLeft(d, [typed]).patch!.expenses![0];
    expect(e.a).toBe('a1'); expect(e.sub).not.toBe('Balance adjustment');
    expect(usual({ ...d, expenses: [exp({ id: '1', sub: 'Balance adjustment' }), exp({ id: '2', sub: 'Balance adjustment' })] }, TODAY)).toEqual([]);
  });
  it('takes off the cashback of a card that always gives it', () => {
    const d = plain({ accounts: [{ id: 'c', name: 'Visa', kind: '', type: 'card', bal: 0, hue: 1, cashback: { pct: 2, all: true } } as Data['accounts'][number]] });
    const r = applyLeft(d, [typed]);
    expect(r.patch!.expenses![0]).toMatchObject({ amt: 9800, cb: 200 }); expect(r.patch!.accounts![0].bal).toBe(9800);
  });
  it('books a late bill that asks on its own day, and puts its question away', () => {
    const d = plain({ bills: [bill({ ask: true, dueDay: 5 })], notifications: [{ id: 'ask:r:2026-11-05', bill: 'r', date: '2026-11-05', ts: 1, kind: 'bill', title: '', body: '', read: false, dismissed: false, bannered: false }] });
    const r = applyLeft(d, [{ id: 'p', kind: 'paid', ref: 'r', ts: Date.now() }]);
    expect(r.patch!.expenses![0].date).toBe('2026-11-05'); expect(r.patch!.notifications![0].dismissed).toBe(true); expect(r.patch!.accounts![0].bal).toBe(700000);
  });
});
