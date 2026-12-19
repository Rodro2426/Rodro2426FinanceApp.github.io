// Backup to a single .json file (everything, including photos) and restore from it.
import type { Data } from './types';
import { getData, normalize, replaceData, setData } from './store';
import { todayISO } from './dates';

interface BackupFile { app: 'pockets'; format: 1; exportedAt: string; data: Data }
/** A backup protected with a password: the same file, encrypted with AES-GCM and a key made from the password (PBKDF2). */
interface LockedFile { app: 'pockets'; format: 2; exportedAt: string; kdf: 'PBKDF2-SHA256'; iter: number; salt: string; iv: string; data: string }

const ITER = 600_000;
const b64 = (u: Uint8Array) => { let s = ''; u.forEach(x => { s += String.fromCharCode(x); }); return btoa(s); };
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function keyFrom(pass: string, salt: Uint8Array<ArrayBuffer>, iter: number, use: KeyUsage) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function lockJson(json: string, pass: string, iter = ITER): Promise<Omit<LockedFile, 'exportedAt'>> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt, iter, 'encrypt'), new TextEncoder().encode(json)));
  return { app: 'pockets', format: 2, kdf: 'PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), data: b64(ct) };
}
export async function unlockJson(f: Pick<LockedFile, 'iter' | 'salt' | 'iv' | 'data'>, pass: string): Promise<string> {
  try {
    const key = await keyFrom(pass, unb64(f.salt), f.iter, 'decrypt');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.data)));
  } catch { throw new Error('Wrong password for this backup.'); }
}
/** What goes in a backup: everything except the Apple Pay key (someone with the file could add purchases with it). */
export const forBackup = (d: Data): Data => (d.settings.quickAdd ? { ...d, settings: { ...d.settings, quickAdd: { ...d.settings.quickAdd, key: '' } } } : d);

export function backupFileName(date = todayISO()) { return `Pockets backup ${date}.json`; }

/**
 * Opens the share sheet with the backup file (so it can go to iCloud Drive via
 * "Save to Files"); falls back to a normal download where sharing files isn't supported.
 * Returns 'shared' | 'downloaded' | 'cancelled'.
 */
export async function makeBackup(pass = ''): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const exportedAt = new Date().toISOString();
  const plain = JSON.stringify({ app: 'pockets', format: 1, exportedAt, data: forBackup(getData()) } satisfies BackupFile);
  const json = pass ? JSON.stringify({ ...(await lockJson(plain, pass)), exportedAt }) : plain;
  const name = backupFileName();
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Pockets backup' });
      markBackedUp();
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // Some browsers refuse; fall through to a download.
    }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  markBackedUp();
  return 'downloaded';
}

function markBackedUp() { setData(x => ({ settings: { ...x.settings, lastBackup: todayISO() } })); }

export interface BackupSummary { exportedAt: string; name: string; accounts: number; expenses: number; pockets: number; scheduled: number; trades: number }

/** Reads and checks a backup file (asking for its password if it has one). Throws a readable message if it isn't one. */
export async function readBackup(f: File, ask: () => string | null = () => prompt('This backup has a password. Type it to open it:')): Promise<{ data: Data; summary: BackupSummary }> {
  let parsed: unknown;
  try { parsed = JSON.parse(await f.text()); } catch { throw new Error("That file isn't a Pockets backup."); }
  const locked = parsed as Partial<LockedFile>;
  if (locked && locked.app === 'pockets' && locked.format === 2 && locked.salt && locked.iv && locked.data && locked.iter) {
    const pass = ask();
    if (!pass) throw new Error('This backup needs its password.');
    try { parsed = JSON.parse(await unlockJson(locked as LockedFile, pass)); } catch (e) { throw e instanceof SyntaxError ? new Error("That file isn't a Pockets backup.") : e; }
  }
  const b = parsed as Partial<BackupFile>;
  const d = b && b.app === 'pockets' ? b.data : undefined;
  if (!d || d.version !== 1 || !Array.isArray(d.accounts) || !Array.isArray(d.expenses) || !d.settings) throw new Error("That file isn't a Pockets backup.");
  const data = normalize(d);
  // Backups leave out the Apple Pay key: keep this device's own Apple Pay setup (or none), not a broken one.
  if (data.settings.quickAdd && !data.settings.quickAdd.key) data.settings = { ...data.settings, quickAdd: getData().settings.quickAdd };
  return {
    data,
    summary: {
      exportedAt: b.exportedAt || '', name: data.settings.name, accounts: data.accounts.length, expenses: data.expenses.length,
      pockets: data.pockets.length, scheduled: data.bills.length, trades: data.investments.trades.length
    }
  };
}

/** Replaces everything on this device with the backup (keeps the restored "last backup" date). */
export function restoreBackup(data: Data) { replaceData(data); }

/** Lets the person pick a file from Files / iCloud Drive. */
export function pickBackupFile(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.onchange = () => resolve(input.files && input.files[0] ? input.files[0] : null);
    input.click();
  });
}
