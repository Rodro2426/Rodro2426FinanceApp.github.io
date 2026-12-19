// Security checks: what the notification server accepts, what the app shows from other people, encrypted backups.
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module of the Cloudflare Worker
import { LINK, buildNotice, cleanSub, parseThread } from '../../../cloudflare/pockets-push.js';
import { cleanMsg, cleanTrip, safeImg } from './social';
import { lockJson, unlockJson } from './backup';
import { newDebtDoc, planDebtSync } from './debtShare';
import type { Debt } from './types';

const A = 'aaaaaaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbbbbbb';

describe('notification server', () => {
  it('only accepts threads that name one of our documents', () => {
    expect(parseThread(`dm:${A}_${B}`)).toMatchObject({ kind: 'dm', path: `dms/${A}_${B}` });
    expect(parseThread('trip123456789012345')).toMatchObject({ kind: 'trip' });
    expect(parseThread('../users/x')).toBeNull();
    expect(parseThread(`dm:${A}/../${B}`)).toBeNull();
  });
  it('only sends to real push services over https', () => {
    const keys = { p256dh: 'k', auth: 'a' };
    expect(cleanSub({ endpoint: 'https://web.push.apple.com/abc', keys })).not.toBeNull();
    expect(cleanSub({ endpoint: 'https://evil.example/abc', keys })).toBeNull();
    expect(cleanSub({ endpoint: 'http://web.push.apple.com/abc', keys })).toBeNull();
  });
  it('builds titles and links itself, so a sender cannot fake them', () => {
    const doc = { fields: { name: { stringValue: 'Cartagena' }, emoji: { stringValue: '🏖' } } };
    const n = buildNotice(parseThread('trip123456789012345'), doc, A, { body: 'x'.repeat(500), url: 'https://bank.example', title: 'Your bank' }, 'es');
    expect(n.title).toBe('🏖 Cartagena');
    expect(n.url).toBe('#trip:trip123456789012345');
    expect(n.body.length).toBeLessThanOrEqual(140);
    expect(LINK.test('javascript:alert(1)')).toBe(false);
  });
});

describe('what friends send', () => {
  it('shows only pictures carried in the message, or GIPHY', () => {
    expect(safeImg('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(safeImg('https://evil.example/track.gif')).toBeNull();
    expect(safeImg('https://media2.giphy.com/media/x/giphy.gif', true)).not.toBeNull();
    expect(safeImg('https://media2.giphy.com/media/x/giphy.gif')).toBeNull();
    expect(safeImg('data:text/html;base64,AAAA')).toBeNull();
  });
  it('drops bad fields from a message and a trip', () => {
    const m = cleanMsg({ uid: A, createdAt: 1, name: { x: 1 }, text: 'hi', img: { thumb: 'https://evil.example/a.png' }, gif: { url: 'https://evil.example/a.gif' } }, 'm1');
    expect(m).toMatchObject({ name: 'Friend', text: 'hi' });
    expect(m?.img).toBeUndefined();
    expect(m?.gif).toBeUndefined();
    expect(cleanMsg({ text: 'no sender' }, 'm2')).toBeNull();
    const t = cleanTrip('t1', { name: 'n'.repeat(500), members: [A, 5, B], names: { [A]: 7 } });
    expect(t.name).toHaveLength(60);
    expect(t.members).toEqual([A, B]);
    expect(t.names[A]).toBe('Friend');
  });
});

describe('backup password', () => {
  it('opens with the right password and refuses a wrong one', async () => {
    const f = await lockJson('{"secret":1}', 'clave123', 1000);
    expect(f.data).not.toContain('secret');
    expect(await unlockJson(f, 'clave123')).toBe('{"secret":1}');
    await expect(unlockJson(f, 'otra')).rejects.toThrow('Wrong password');
  });
});

describe('shared debts', () => {
  it("never takes someone else's copy that reused your debt's id", () => {
    const mine: Debt = { id: 'debt1', ts: 1, dir: 'owed', name: 'Beto', friend: B, amt: 50000, date: '2026-11-10', pays: [], share: 'accepted' };
    const squat = { ...newDebtDoc({ ...mine, friend: 'cccccccccccccccccccc', amt: 1 }, A, 'Ana', 'Mallory', 100), status: 'accepted' as const };
    const p = planDebtSync([mine], [squat], A, 'Ana', [{ uid: B, name: 'Beto' }], 200);
    expect(p.updates).toHaveLength(0);
    expect(p.local.find(x => x.id === 'debt1')?.amt ?? 50000).toBe(50000);
  });
});
