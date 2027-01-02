// Security checks: what the notification server accepts, what the app shows from other people, encrypted backups.
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module of the Cloudflare Worker
import { LINK, askClaude, buildNotice, cleanSub, parseThread, sendNews } from '../../../cloudflare/pockets-push.js';
import { cleanTrip, safeImg } from './social';
import { lockJson, unlockJson } from './backup';
import { newDebtDoc, planDebtSync } from './debtShare';
import type { Debt } from './types';

const A = 'aaaaaaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbbbbbb';

describe('the message to everyone', () => {
  const news = (id: string) => JSON.stringify({ id, es: ['Hola', 'texto'], en: ['Hi', 'text'] });
  const world = (at: Record<string, string>) => ({ SCHED: { get: async (k: string) => at[k] ?? null, put: async (k: string, v: string) => { at[k] = v; }, list: async ({ prefix }: { prefix: string }) => ({ keys: Object.keys(at).filter(k => k.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }) } });
  const person = (lang: string | undefined, n: number) => JSON.stringify({ lang, subs: Object.fromEntries(Array.from({ length: n }, (_, i) => ['d' + i, { endpoint: `${lang}${i}` }])) });
  it('reaches every device once, in its language, a few people at a time', async () => {
    const at: Record<string, string> = { news: news('a'), 'p:1': person('en', 2), 'p:2': person('es', 2), 'p:3': person(undefined, 1), 's:1:x': '{}' }, got: string[] = [];
    const env = world(at), push = async (_: unknown, s: { endpoint: string }, m: { title: string }) => { got.push(`${s.endpoint} ${m.title}`); return { ok: true }; };
    await sendNews(env, push, 3); expect(got).toEqual(['en0 Hi', 'en1 Hi']);
    for (let i = 0; i < 4; i++) await sendNews(env, push, 3);
    expect(got).toEqual(['en0 Hi', 'en1 Hi', 'es0 Hola', 'es1 Hola', 'undefined0 Hola']);
    at.news = news('b'); await sendNews(env, push); expect(got).toHaveLength(10);
  });
  it('also reaches phones known only by their reminders, and can go on with just those', async () => {
    const old = (endpoint: string) => JSON.stringify({ sub: { endpoint }, items: [] }), got: string[] = [];
    const at: Record<string, string> = { news: news('a'), 'p:1': person('en', 1), 's:1:x': old('same person'), 's:2:x': old('old phone'), 's:2:y': old('old laptop'), 's:3:x': old('another') };
    const env = world(at), push = async (_: unknown, s: { endpoint: string }, m: { title: string }) => { got.push(`${s.endpoint} ${m.title}`); return { ok: true }; };
    for (let i = 0; i < 5; i++) await sendNews(env, push, 2);
    expect(got).toEqual(['en0 Hi', 'old phone Hola', 'old laptop Hola', 'another Hola']);
    at['news:at'] = JSON.stringify({ id: 'a', after: 'p:~' }); got.length = 0;
    for (let i = 0; i < 3; i++) await sendNews(env, push);
    expect(got).toEqual(['old phone Hola', 'old laptop Hola', 'another Hola']);
  });
  it('sends nothing without a message, or with one written wrong', async () => {
    const push = async () => { throw new Error('should not send'); };
    for (const n of [undefined, '{oops', '{"id":"x","es":["Hola"]}']) await sendNews(world({ ...(n ? { news: n } : {}), 'p:1': person('es', 1) }), push);
  });
});

describe('Claude, for POCKETS Plus', () => {
  const kv = (at: Record<string, string>) => ({ at, get: async (k: string) => at[k] ?? null, put: async (k: string, v: string) => { at[k] = v; } });
  const sse = (...l: object[]) => new Response(l.map(x => `data: ${JSON.stringify(x)}\n\n`).join('')), ask = { system: 's', messages: [{ role: 'user', content: 'hola' }], tools: [] };
  const answer = async () => sse({ type: 'message_start', message: { usage: { input_tokens: 1000, output_tokens: 1 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hola' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 100 } }, { type: 'message_stop' });
  const env = (at: Record<string, string>, more = {}) => ({ ANTHROPIC_API_KEY: 'test', AI_CAP_USD: '0.05', SCHED: kv(at), ...more });
  const never = async () => { throw new Error('should not ask'); }, now = (p: Promise<unknown>) => p;
  it('is off without a key, and only for people with Plus', async () => {
    expect(await askClaude(env({ [`plus:${A}`]: '1' }, { ANTHROPIC_API_KEY: '' }), A, ask, now, never)).toMatchObject({ status: 404 });
    expect(await askClaude(env({}), A, ask, now, never)).toMatchObject({ status: 403 });
  });
  it('answers, counts what it cost and stops at the month limit', async () => {
    const at: Record<string, string> = { [`plus:${A}`]: '1' }, e = env(at); let counted: Promise<unknown> = Promise.resolve();
    const got = await askClaude(e, A, ask, (p: Promise<unknown>) => { counted = p; }, answer);
    expect(await new Response(got.stream).text()).toContain('Hola'); await counted;
    const k = Object.keys(at).find(x => x.startsWith('ai:'))!; expect(+at[k]).toBeCloseTo(0.003);
    at[k] = '0.04'; expect(await askClaude(e, A, ask, now, never)).toMatchObject({ status: 402 });
  });
  it('sends the easy ones to the small model, at its price, and nothing but `quick: true` does', async () => {
    const sent: { model: string; fallbacks?: string; system: { cache_control?: object }[] }[] = [], spy = async (_: string, o: { body: string }) => { sent.push(JSON.parse(o.body)); return answer(); };
    const at: Record<string, string> = { [`plus:${A}`]: '1' }; let counted: Promise<unknown> = Promise.resolve();
    await askClaude(env(at), A, { ...ask, quick: true, about: 'x' }, (p: Promise<unknown>) => { counted = p; }, spy as never); await counted;
    expect(+at[Object.keys(at).find(x => x.startsWith('ai:'))!]).toBeLessThan(0.0005);
    await askClaude(env({ [`plus:${A}`]: '1' }), A, { ...ask, quick: 'yes' }, now, spy as never);
    expect(sent.map(x => [x.model.split('-')[1], x.fallbacks])).toEqual([['haiku', undefined], ['sonnet', 'default']]); expect(sent[0].system.map(x => !!x.cache_control)).toEqual([true, false]);
  });
  it('takes up to four photos, sets aside their cost, and nothing heavier or from a link', async () => {
    const pic = (data = 'x', type = 'base64') => ({ type: 'image', source: { type, media_type: 'image/jpeg', data } }), go = (at: Record<string, string>, content: unknown[]) => askClaude(env(at, { AI_CAP_USD: '1' }), A, { ...ask, messages: [{ role: 'user', content }] }, now, answer), at: Record<string, string> = { [`plus:${A}`]: '1' };
    expect((await go(at, [pic('x'.repeat(2e6)), pic()])).stream).toBeTruthy();
    for (const bad of [Array(5).fill(pic()), [pic('x'.repeat(3.1e6))], [pic('http://x', 'url')]]) expect(await go({ [`plus:${A}`]: '1' }, bad)).toMatchObject({ status: 413 });
  });
  it('keeps what it set aside when the answer is cut, and takes only the app\'s own kind of tools', async () => {
    const at: Record<string, string> = { [`plus:${A}`]: '1' }; let counted: Promise<unknown> = Promise.resolve();
    await askClaude(env(at), A, ask, (p: Promise<unknown>) => { counted = p; }, async () => sse({ type: 'message_start', message: {} })); await counted;
    expect(+at[Object.keys(at).find(x => x.startsWith('ai:'))!]).toBeGreaterThan(0.039);
    expect(await askClaude(env({ [`plus:${A}`]: '1' }), A, { ...ask, tools: [{ type: 'web_search_20260318', name: 'web_search' }] }, now, never)).toMatchObject({ status: 400 });
    expect(await askClaude(env({ [`plus:${A}`]: '1' }), A, { ...ask, system: 'x'.repeat(300000) }, now, never)).toMatchObject({ status: 413 });
  });
});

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
  it('shows only pictures carried in the data, never a link', () => {
    expect(safeImg('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(safeImg('https://evil.example/track.gif')).toBeNull();
    expect(safeImg('https://media2.giphy.com/media/x/giphy.gif')).toBeNull();
    expect(safeImg('data:text/html;base64,AAAA')).toBeNull();
  });
  it('drops bad fields from a trip', () => {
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
