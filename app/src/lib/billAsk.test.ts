import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Bill, Data } from './types';
import { emptyData, sampleData } from './seed';
import { applyOccurrence, isAsk, liveNotifs, runSchedule, undoOccurrence } from './schedule';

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
    expect(runSchedule(u, '2026-12-20')?.accounts).toBeUndefined(); // no catch-up for an ask item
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
  it('asks only on the due day, not before start or once paid', () => {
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
