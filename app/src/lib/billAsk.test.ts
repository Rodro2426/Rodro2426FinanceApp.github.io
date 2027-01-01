import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data } from './types';
import { emptyData, sampleData } from './seed';
import { applyOccurrence, askDay, askNow, askTomorrow, isAsk, liveNotifs, pendingAsks, eventsOn, runSchedule, skipMonth, undoOccurrence } from './schedule';
import { upcomingReminders } from './reminders';
import { addDays, ctxAt, monthKey, todayISO } from './dates';
import { coverView, freeView, monthBills, monthRoom, toggleFreePart } from './free';
import { planIn, planOut } from './yearPlan';

const bill = (extra: Partial<Bill> = {}): Bill => ({ id: 'net', name: 'Netflix', kind: 'Subscription', amt: 44900, dueDay: 8, hue: 1, paidMonths: [], acct: 'bank', ...extra });
function world(b: Bill): Data {
  const e = emptyData(sampleData());
  return { ...e, settings: { ...e.settings, currency: 'COP' }, pockets: [], expenses: [], incomes: [], moves: [], goals: [], payments: [], notifications: [], bills: [b],
    accounts: [{ id: 'bank', name: 'Bank', kind: 'Checking', type: 'bank', bal: 1000000, hue: 85 }] };
}

describe('a scheduled item that asks on its day', () => {
  it('moves nothing on its own; asks in a notification on the day', () => {
    const d = world(bill({ ask: true }));
    expect(isAsk(d.bills[0], d)).toBe(true);
    const p = runSchedule(d, '2026-12-08')!;
    expect(p.accounts![0].bal).toBe(1000000);
    const n = p.notifications!.find(x => x.id.startsWith('ask:'))!;
    expect(n.bill).toBe('net');
    expect(n.title).toBe('Did you pay Netflix?');
  });
  it('a yes takes the amount typed this month from the account and marks the month paid', () => {
    const d = world(bill({ ask: true }));
    const p = applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08', 52000);
    expect(p.accounts![0].bal).toBe(948000);
    expect(p.expenses![0].amt).toBe(52000);
    expect(p.bills![0].paidMonths).toEqual(['2026-12']);
    // The usual amount stays for next month.
    expect(p.bills![0].amt).toBe(44900);
  });
  it('an income that asks adds what arrived', () => {
    const d = world(bill({ kind: 'Income', name: 'Salary', ask: true }));
    const p = applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08', 50000);
    expect(p.accounts![0].bal).toBe(1050000);
  });
  it('"just remind me" still only ticks it off', () => {
    const d = world(bill());
    const p = applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08');
    expect(p.accounts).toBeUndefined();
    expect(p.bills![0].paidMonths).toEqual(['2026-12']);
  });
});

describe('ask edge cases', () => {
  it('no amount typed on a USD item keeps that day\'s conversion and its original dollars', () => {
    const d = world(bill({ ask: true, currency: 'USD', amt: 10 }));
    const p = applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08');
    expect(p.accounts![0].bal).toBe(1000000 - p.expenses![0].amt);
  });
  it('money moves once: undo restores the balance and a second yes moves it again once', () => {
    const d = world(bill({ ask: true }));
    const a = { ...d, ...applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08', 50000) };
    expect(a.accounts[0].bal).toBe(950000);
    const u = { ...a, ...undoOccurrence(a, a.bills[0], '2026-12') };
    expect(u.accounts[0].bal).toBe(1000000);
    expect(u.expenses.length).toBe(0);
    expect(runSchedule(u, '2026-12-20')!.accounts![0].bal).toBe(1000000); // it asks again, but moves nothing
    const b = { ...u, ...applyOccurrence(u, u.bills[0], '2026-12', '2026-12-09', 50000) };
    expect(b.accounts[0].bal).toBe(950000);
  });
  it('card payment asks: a yes with the amount typed pays that to the card', () => {
    const e = world(bill());
    const d: Data = { ...e, accounts: [...e.accounts, { id: 'visa', name: 'Visa', kind: 'Credit', type: 'card', bal: 300000, hue: 1 } as any],
      bills: [bill({ kind: 'CardPayment', ask: true, toCard: 'visa', payMode: 'fixed', amt: 100000 })] };
    const p = applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08', 120000);
    expect(p.accounts!.find(a => a.id === 'visa')!.bal).toBe(180000);
    expect(p.accounts!.find(a => a.id === 'bank')!.bal).toBe(880000);
  });
  it('"just remind me" with an account and notMine never move money; ask off stops moving', () => {
    const d = world(bill({ ask: true, notMine: true }));
    expect(isAsk(d.bills[0], d)).toBe(false);
    expect(applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08', 5)).toEqual({});
    const off = world(bill({ ask: false }));
    expect(applyOccurrence(off, off.bills[0], '2026-12', '2026-12-08', 5).accounts).toBeUndefined();
  });
  it('does not ask before start or once paid', () => {
    const d = world(bill({ ask: true, start: '2027-01-01' }));
    expect(runSchedule(d, '2026-12-08')?.notifications?.some(n => n.id.startsWith('ask:')) ?? false).toBe(false);
    const p = world(bill({ ask: true, paidMonths: ['2026-12'] }));
    expect(runSchedule(p, '2026-12-08')?.notifications?.some(n => n.id.startsWith('ask:')) ?? false).toBe(false);
  });
});

describe('a notice for something already paid', () => {
  it('"due tomorrow" goes away when the bill is paid early, and comes back if that is undone', () => {
    const d = world(bill()), due = { ...d, ...runSchedule(d, '2026-12-07')! };
    expect(liveNotifs(due).map(n => n.id)).toEqual(['soon:net:2026-12-08']);
    const paid = { ...due, ...applyOccurrence(due, due.bills[0], '2026-12', '2026-12-07') };
    expect(liveNotifs(paid)).toEqual([]);
    expect(liveNotifs({ ...paid, ...undoOccurrence(paid, paid.bills[0], '2026-12') })).toHaveLength(1);
  });
  it('due on the 1st: paying last month does not hide it', () => {
    const d = world(bill({ dueDay: 1, paidMonths: ['2026-12'] })), due = { ...d, ...runSchedule(d, '2026-12-31')! };
    expect(liveNotifs(due).map(n => n.id)).toEqual(['soon:net:2027-01-01']);
  });
  it('a card payment notice goes away once the statement is paid', () => {
    const d: Data = { ...world(bill()), bills: [], accounts: [{ id: 'visa', name: 'Visa', kind: 'Credit card', type: 'card', bal: 300000, limit: 5000000, hue: 250, cutDay: 25, payDay: 10 }],
      expenses: [{ id: 'tv', ts: 1, p: '', a: 'visa', amt: 300000, note: 'tv', date: '2026-11-20', tags: [], cat: 'Other', sub: '' }] };
    const due = { ...d, ...runSchedule(d, '2026-12-09')! }, isCard = (x: Data) => liveNotifs(x).filter(n => n.id.startsWith('card:')).length;
    expect(isCard(due)).toBe(1);
    expect(isCard({ ...due, payments: [{ id: 'p', ts: 2, from: 'bank', to: 'visa', amt: 300000, date: '2026-12-09' }], accounts: due.accounts.map(a => ({ ...a, bal: 0 })) })).toBe(0);
  });
});

describe('no answer yet: it waits and asks again', () => {
  const at = (d: Data, day: string) => ({ ...d, ...(runSchedule(d, day) ?? {}) }), asks = (d: Data) => liveNotifs(d).filter(n => n.id.startsWith('ask:'));
  const due = (d: Data, day: string) => pendingAsks(d, day).map(p => p.due);

  it('asks every day until the yes, one question at a time, and never moves money on its own', () => {
    let d = world(bill({ ask: true, start: '2026-12-01' }));
    expect(asks(at(d, '2026-12-07'))).toEqual([]);
    d = at(d, '2026-12-08'); d = at(d, '2026-12-08'); d = at(d, '2026-12-09'); d = at(d, '2026-12-12');
    expect(asks(d).map(n => n.date)).toEqual(['2026-12-12']);
    expect(d.accounts[0].bal).toBe(1000000);
    d = { ...d, ...applyOccurrence(d, d.bills[0], '2026-12', '2026-12-12') };
    expect(asks(d)).toEqual([]);
    expect(asks(at(d, '2026-12-13'))).toEqual([]);
  });
  it('"Not yet" is quiet today, asks tomorrow, and the yes is written down on the day it really came', () => {
    let d = world(bill({ kind: 'Income', name: 'Salary', ask: true, dueDay: 30, start: '2026-11-01' }));
    expect(askDay(askNow(d, '2026-11-30')[0], '2026-11-30')).toBe('2026-11-30');
    d = { ...d, ...askTomorrow(d, 'net', '2026-11-30') };
    expect(askNow(d, '2026-11-30')).toEqual([]);
    // December has begun: November's salary is still the one it asks about.
    const p = askNow(d, '2026-12-02')[0];
    expect([p.m, askDay(p, '2026-12-02')]).toEqual(['2026-11', '2026-12-02']);
    d = { ...d, ...applyOccurrence(d, p.b, p.m, '2026-12-02') };
    expect([d.incomes[0].date, d.incomes[0].ruleMonth, d.bills[0].paidMonths, d.accounts[0].bal]).toEqual(['2026-12-02', '2026-11', ['2026-11'], 1044900]);
    expect(due(d, '2026-12-29')).toEqual([]);
    expect(due(d, '2026-12-30')).toEqual(['2026-12-30']);
  });
  it('the amount is the one of its own month, even when it is paid in the next', () => {
    const d = world(bill({ ask: true, start: '2026-11-01', amts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 70000, 90000] }));
    expect(applyOccurrence(d, d.bills[0], '2026-11', '2026-12-02').expenses![0].amt).toBe(70000);
  });
  it('two months with no answer are two questions, oldest first', () => {
    const d = world(bill({ ask: true, start: '2026-11-01' }));
    expect(due(d, '2026-12-10')).toEqual(['2026-11-08', '2026-12-08']);
    expect(due({ ...d, ...skipMonth(d, 'net', '2026-11') }, '2026-12-10')).toEqual(['2026-12-08']);
  });
  it('a yes by mistake can be undone and it asks again', () => {
    const d = world(bill({ ask: true, start: '2026-12-01' })), y = { ...d, ...applyOccurrence(d, d.bills[0], '2026-12', '2026-12-08') }, u = { ...y, ...undoOccurrence(y, y.bills[0], '2026-12') };
    expect([u.accounts[0].bal, due(u, '2026-12-09')]).toEqual([1000000, ['2026-12-08']]);
  });
  it('with no start date it is still remembered when the month ends', () => {
    const d = at(world(bill({ ask: true })), '2026-12-10');
    expect(due(d, '2027-01-03')).toEqual(['2026-12-08']);
  });
  it('a card: only its latest payment, and nothing when nothing is owed', () => {
    const e = world(bill()), card = (bal: number): Data => ({ ...e, accounts: [...e.accounts, { id: 'visa', name: 'Visa', kind: 'Credit', type: 'card', bal, hue: 1 } as Data['accounts'][number]],
      bills: [bill({ kind: 'CardPayment', ask: true, toCard: 'visa', payMode: 'fixed', amt: 100000, start: '2026-10-01' })] });
    expect(due(card(300000), '2026-12-10')).toEqual(['2026-12-08']);
    const none = at(card(0), '2026-12-10');
    expect([due(none, '2026-12-10'), asks(none), none.payments]).toEqual([[], [], []]);
  });
  it('the phone keeps asking with the app closed: every day for a week, once a day', () => {
    const today = todayISO(), yest = addDays(today, -1);
    const d = world(bill({ ask: true, start: yest, dueDay: Number(yest.slice(8)), askLater: addDays(today, 1) }));
    const mine = upcomingReminders(d).filter(r => r.tag.startsWith(`day:net:${yest}:`)).map(r => r.tag.slice(-10));
    expect(mine).toEqual([1, 2, 3, 4, 5, 6, 7].map(k => addDays(today, k)));
    expect(upcomingReminders({ ...d, ...applyOccurrence(d, d.bills[0], monthKey(yest), today) }).some(r => r.tag.startsWith(`day:net:${yest}:`))).toBe(false);
  });
});

describe('"Not this month"', () => {
  it('counts nowhere: not owed, not in the plan, not on the calendar; an undone automatic one is still owed', () => {
    const c = ctxAt('2026-12-05'), d = world(bill({ ask: true })), s = { ...d, ...skipMonth(d, 'net', '2026-12') }, out = (x: Data) => [monthBills(x, c).billsLeft, monthRoom(x, c).available, planOut(x, '2026-12'), eventsOn(x, '2026-12-08').length];
    expect(out(d)).toEqual([44900, 955100, 44900, 1]);
    expect(out(s)).toEqual([0, 1000000, 0, 0]);
    expect(planOut(s, '2027-01')).toBe(44900);
    expect(monthBills(world(bill({ auto: true, skipMonths: ['2026-12'] })), c).billsLeft).toBe(44900);
    const pay = world(bill({ kind: 'Income', ask: true })); expect([planIn(pay, '2026-12'), planIn({ ...pay, ...skipMonth(pay, 'net', '2026-12') }, '2026-12')]).toEqual([44900, 0]);
  });
});

describe('earlier months with no answer', () => {
  it('come out of what is free, one line each, until answered; paying one changes nothing', () => {
    const c = ctxAt('2027-01-03'), d = world(bill({ ask: true, start: '2026-11-01' })), left = (x: Data) => [freeView(x, c).left, coverView(x, c).left];
    expect(left(d)).toEqual([1000000 - 3 * 44900, 1000000 - 3 * 44900]);
    expect(freeView(d, c).parts.filter(p => p.kind === 'bill').map(p => p.due)).toEqual(['2026-11-08', '2026-12-08', '2027-01-08']);
    expect(left({ ...d, ...applyOccurrence(d, d.bills[0], '2026-11', '2026-11-08') })).toEqual(left(d));
    expect(left({ ...d, ...skipMonth(d, 'net', '2026-11') })[0]).toBe(1000000 - 2 * 44900);
    expect(left({ ...d, ...toggleFreePart(d, 'bill:net:2026-11') })[0]).toBe(1000000 - 2 * 44900);
    expect(monthBills(d, c).billsLeft).toBe(44900); // this month's own number stays as it was
  });
  it('a goal saved for it covers the oldest first, once; income and ones that only remind are left out', () => {
    const c = ctxAt('2027-01-03'), d = world(bill({ ask: true, start: '2026-12-01' }));
    const g = { ...d, goals: [{ id: 'g', name: 'Net', target: 90000, saved: 50000, hue: 1, bill: 'net' } as Data['goals'][number]] };
    expect(freeView(g, c).left).toBe(1000000 - 2 * 44900);
    expect(freeView(world(bill({ start: '2026-11-01' })), c).left).toBe(1000000 - 44900);
    expect(freeView(world(bill({ kind: 'Income', ask: true, start: '2026-11-01' })), c).left).toBe(1000000 + 44900);
  });
});

describe('earlier month\'s bill tied to a pocket', () => {
  it('is on top of what the pocket has; paid on its own day (Dec 29, before January) the total stays', () => {
    const c = ctxAt('2027-01-03'), b = bill({ ask: true, dueDay: 29, start: '2026-12-01', pocket: 'fun' });
    const d = { ...world(b), pockets: [{ id: 'fun', name: 'Fun', hue: 1, weeklyStr: '100000', budgetStr: '' } as Data['pockets'][number]] };
    const without = coverView({ ...d, bills: [] }, c).left;
    expect(coverView(d, c).left).toBeCloseTo(without - 44900);
    expect(coverView({ ...d, ...applyOccurrence(d, b, '2026-12', '2026-12-29') }, c).left).toBeCloseTo(without - 44900);
  });
});

describe('asking across February and the new year', () => {
  it('due on the 31st asks on the month\'s last day; skipping one month leaves the others', () => {
    const d = world(bill({ ask: true, dueDay: 31, start: '2026-12-01' }));
    expect(pendingAsks(d, '2027-02-28').map(p => p.due)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    const s = { ...d, ...skipMonth(d, 'net', '2027-01') };
    expect(pendingAsks(s, '2027-02-28').map(p => p.m)).toEqual(['2026-12', '2027-02']);
    // A later yes for the skipped month charges it once and clears the skip.
    const y = applyOccurrence(s, s.bills[0], '2027-01', '2027-02-28');
    expect([y.accounts![0].bal, y.bills![0].skipMonths, y.bills![0].paidMonths]).toEqual([955100, [], ['2027-01']]);
  });
});
