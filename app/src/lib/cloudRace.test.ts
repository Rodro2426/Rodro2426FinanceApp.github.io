import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Data } from './types';

// A tiny cloud: documents by path, with a transaction that starts over when what it read has changed (as Firestore does).
const cloud = new Map<string, Record<string, unknown>>();
let meanwhile: (() => void) | null = null;
const snap = (p: string) => ({ exists: () => cloud.has(p), data: () => cloud.get(p) });
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}), doc: (_db: unknown, ...p: string[]) => p.join('/'), getDoc: async (p: string) => snap(p),
  runTransaction: async (_db: unknown, f: (tx: unknown) => Promise<unknown>) => {
    for (;;) {
      const seen = new Map<string, unknown>(), writes: [string, Record<string, unknown>][] = [];
      const out = await f({ get: async (p: string) => { seen.set(p, cloud.get(p)); return snap(p); }, set: (p: string, v: Record<string, unknown>) => writes.push([p, v]) });
      meanwhile?.(); meanwhile = null;
      if ([...seen].some(([p, v]) => cloud.get(p) !== v)) continue;
      writes.forEach(([p, v]) => cloud.set(p, v));
      return out;
    }
  }
}));
vi.mock('firebase/auth', () => ({ getAuth: () => ({}), onAuthStateChanged: (_a: unknown, f: (u: unknown) => void) => f({ uid: 'me', email: 'a@b.co' }) }));

const META = 'users/me/meta/state', PART = 'users/me/chunks/0';
beforeEach(() => { cloud.clear(); vi.stubGlobal('navigator', { onLine: true }); vi.stubGlobal('document', { addEventListener() {} }); vi.stubGlobal('window', { addEventListener() {} }); });

it('two phones saving at the same moment: the second asks instead of erasing the first', async () => {
  const c = await import('./cloud');
  const mine = { accounts: [{}], expenses: [], incomes: [], pockets: [] } as unknown as Data;
  await c.startCloud({ getData: () => mine, replace: () => {}, canSync: () => true });
  await c.firstSync;
  expect(c.getSync().status).toBe('synced');
  expect(cloud.get(PART)?.data).toBe(JSON.stringify(mine));

  c.markDirty();
  meanwhile = () => { cloud.set(META, { updatedAt: Date.now() + 1000, chunks: 1, summary: 'other phone' }); cloud.set(PART, { i: 0, data: 'other' }); };
  await c.flushNow();
  expect(c.getSync().status).toBe('conflict');
  expect(cloud.get(PART)?.data).toBe('other');
});
