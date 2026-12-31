import { describe, expect, it } from 'vitest';
import { tripNotifs, friendNotifs } from './tripNotify';
import type { Trip } from './social';

const trip: Trip = { id: 't1', name: 'Cartagena', emoji: '🏖️', owner: 'me', members: ['me', 'ana', 'juan'], guests: [], names: { me: 'Santi', ana: 'Ana', juan: 'Juan' }, createdAt: 0, updatedAt: 0 };
const exp = { id: 'e1', kind: 'expense' as const, desc: 'Dinner', amount: 300000, date: '2026-11-05', createdBy: 'ana', createdAt: 1, paidBy: 'ana', split: { mode: 'equal' as const, among: ['me', 'ana', 'juan'] } };
const pay = { id: 'p1', kind: 'payment' as const, desc: 'Payment', amount: 50000, date: '2026-11-05', createdBy: 'juan', createdAt: 2, paidBy: 'juan', to: 'me' };

describe('trip notifications', () => {
  it('describes expenses with your share, and payments to you', () => {
    const n = tripNotifs([{ trip, items: [exp, pay] }], 'me', '2026-11-05');
    expect(n.map(x => x.body)).toEqual(['Ana added Dinner · $300.000 · your share $100.000', 'Juan paid you $50.000']);
    expect(n[0].link).toEqual({ trip: 't1', item: 'e1' });
    expect(n[0].title).toBe('🏖️ Cartagena');
  });
});

describe('being added to a trip', () => {
  it('says so and opens the trip', () => {
    const n = tripNotifs([{ trip, items: [], joined: true }], 'me', '2026-11-05');
    expect(n[0].body).toMatch(/^You were added to this trip · 3 people/);
    expect(n[0].link).toEqual({ trip: 't1' });
  });
});

describe('friendNotifs', () => {
  const req = { id: 'a_b', uid: 'b', name: 'Ana', email: '', status: 'pending' as const, incoming: true };
  const mine = { id: 'a_c', uid: 'c', name: 'Juan', email: '', status: 'pending' as const, incoming: false };
  it('tells you once about a request sent to you, even the first time', () => {
    const r = friendNotifs([req, mine], null, '2026-12-09', 1);
    expect(r.notifs.map(n => n.id)).toEqual(['fr:a_b']);
    expect(r.notifs[0].link).toEqual({ friends: true });
    expect(friendNotifs([req, mine], r.seen, '2026-12-09', 2).notifs).toEqual([]);
  });
  it('tells you when your request is accepted, but not about old friendships the first time', () => {
    const old = { ...mine, id: 'a_d', status: 'accepted' as const };
    const first = friendNotifs([mine, old], null, '2026-12-09', 1);
    expect(first.notifs).toEqual([]);
    const later = friendNotifs([{ ...mine, status: 'accepted' }, old], first.seen, '2026-12-10', 2);
    expect(later.notifs.map(n => n.id)).toEqual(['fra:a_c']);
    expect(later.notifs[0].title).toBe('Juan accepted your request');
  });
  it('does not tell you about a request you accepted yourself', () => {
    const r = friendNotifs([req], null, '2026-12-09', 1);
    expect(friendNotifs([{ ...req, status: 'accepted' }], r.seen, '2026-12-09', 2).notifs).toEqual([]);
  });
});
