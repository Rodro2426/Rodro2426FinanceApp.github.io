// Inside the iPhone app the phone keeps the reminders and asks for Face ID: no account, no server.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Data } from './types';

const asked: { ask: string; items?: unknown[] }[] = [], answers: Record<string, unknown> = {};
const kept = new Map<string, string>();
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  g.window = { pocketsPhone: { bio: 'Face ID', google: false }, webkit: { messageHandlers: {} } };
});
vi.mock('./cloud', () => ({ auth: { currentUser: null } }));
vi.mock('./store', () => ({ getData: () => ({ settings: {} }) }));
vi.mock('./reminders', () => ({ upcomingReminders: () => [{ at: 1, title: 'a', body: 'b', url: '#calendar', tag: 't' }] }));
import { disablePush, enablePush, pushOn, syncReminders } from './push';
import { enableLock, lockOn, unlockWithBiometrics } from './lock';

const legacy = { save: vi.fn(), remove: vi.fn() }, d = {} as Data;
beforeEach(() => {
  asked.length = 0; kept.clear();
  Object.assign(answers, { allow: true, remind: 1, canLock: true, unlock: true });
  Object.assign(globalThis.localStorage, { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  (window as unknown as { webkit: { messageHandlers: object } }).webkit.messageHandlers = { phone: { postMessage: async (m: { ask: string }) => { asked.push(m); return answers[m.ask]; } } };
});

it('turns reminders on and off without an account', async () => {
  expect(await enablePush(legacy, d)).toBeNull();
  expect(pushOn()).toBe(true);
  expect(asked.at(-1)).toMatchObject({ ask: 'remind', items: [{ tag: 't' }] });
  await disablePush(legacy);
  expect(pushOn()).toBe(false);
  expect(asked.at(-1)).toMatchObject({ ask: 'remind', items: [] });
});
it('stays off when the phone says no, and goes off when they are turned off in Settings', async () => {
  answers.allow = false;
  expect(await enablePush(legacy, d)).toMatch(/blocked/);
  expect(pushOn()).toBe(false);
  answers.allow = true; await enablePush(legacy, d);
  answers.remind = -1; await syncReminders(d);
  expect(pushOn()).toBe(false);
});
it('locks only after Face ID passes, and opens only with it', async () => {
  answers.unlock = false;
  expect(await enableLock()).toMatch(/cancelled/);
  expect(lockOn()).toBe(false);
  answers.unlock = true; await enableLock();
  expect(lockOn()).toBe(true);
  answers.unlock = false;
  expect(await unlockWithBiometrics()).toBe(false);
});
