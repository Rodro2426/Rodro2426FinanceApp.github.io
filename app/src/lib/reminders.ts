// The reminders a phone hands to the notification server, so they arrive even when Pockets is closed:
// the same "due tomorrow" messages as the in-app notifications, at 9:00 the day before.
import { cardCycle } from './cards';
import { tr } from './i18n';
import type { Bill, Data } from './types';
import { addDays, monthKey, todayISO } from './dates';
import { askTitle, backupDue, billAmount, dueDate, handledIn, isAsk, isAuto, loose, isCardPay, isIncome, notMine, pendingAsks } from './schedule';
import { fmt } from './derive';
import { customLockReminders } from './customReminders';

export interface Reminder { at: number; title: string; body: string; url: string; tag: string }
/** A time of day (local) on this date. */
const at = (iso: string, h: number, min = 0) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h, min, 0).getTime(); };
export const DEFAULT_BEFORE = '09:00', DEFAULT_DAY = '08:00';
/** The time chosen for this event's notification ("HH:MM"), the default, or null when it's turned off. */
export function notifyTime(b: Bill, which: 'before' | 'day'): string | null {
  const v = b.notify?.[which];
  return v === null ? null : v || (which === 'before' ? DEFAULT_BEFORE : DEFAULT_DAY);
}
const atTime = (iso: string, hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return at(iso, h || 0, m || 0); };
const nineAm = (iso: string) => at(iso, 9);

export function upcomingReminders(d: Data, today = todayISO(), days = 35): Reminder[] {
  const out: Reminder[] = [];
  const now = Date.now();
  const acct = (id?: string) => d.accounts.find(a => a.id === id)?.name ?? 'your account';
  for (let k = 1; k <= days; k++) {
    const due = addDays(today, k), remind = nineAm(addDays(due, -1)), m = monthKey(due);
    for (const b of d.bills) {
      const t = notifyTime(b, 'before'), when = t ? atTime(addDays(due, -1), t) : 0;
      if (!t || when < now || loose(b)) continue;
      if (dueDate(b, m) !== due || handledIn(b, m) || (b.start && due < b.start)) continue;
      const auto = isAuto(b, d);
      const r = isCardPay(b) ? { title: `${acct(b.toCard)} payment tomorrow`, body: b.payMode === 'fixed' ? `${fmt(b.amt)} from ${acct(b.acct)}.` : `The minimum payment, from ${acct(b.acct)}.` }
        : isIncome(b) ? { title: `${b.name} arrives tomorrow`, body: `+${billAmount(b, m)}${auto ? ` to ${acct(b.acct)}` : ''}.` }
        : notMine(b) ? { title: `${b.name} is due tomorrow`, body: `${billAmount(b, m)}, paid by someone else.` }
        : { title: `${b.name} is due tomorrow`, body: `${billAmount(b, m)}${auto ? ` will be paid automatically from ${acct(b.acct)}` : '. Remember to pay it'}.` };
      out.push({ at: when, ...r, url: '#calendar', tag: `soon:${b.id}:${due}` });
    }
    for (const a of d.accounts) {
      if (remind < now || a.type !== 'card' || a.bal <= 0) continue;
      const cy = cardCycle(d, a, due);
      if (cy.due !== due || cy.statement <= 0.004) continue;
      out.push({ at: remind, title: `${a.name} payment is due tomorrow`, body: `You owe ${fmt(cy.statement)}.`, url: '#accounts', tag: `card:${a.id}:${due}` });
    }
  }
  // On the day itself, at 8:00: every scheduled event in the calendar (what arrives, what's charged, what to pay).
  for (let k = 0; k <= days; k++) {
    const day = addDays(today, k), eight = at(day, 8), m = monthKey(day);
    for (const b of d.bills) {
      const t = notifyTime(b, 'day'), when = t ? atTime(day, t) : 0;
      if (!t || when < now || loose(b)) continue;
      if (dueDate(b, m) !== day || handledIn(b, m) || (b.start && day < b.start)) continue;
      const auto = isAuto(b, d);
      const r = isCardPay(b) ? { title: `${acct(b.toCard)} payment is today`, body: b.payMode === 'fixed' ? `${fmt(b.amt)}${auto ? ` from ${acct(b.acct)}` : '. Remember to pay it'}.` : `The minimum payment${auto ? `, from ${acct(b.acct)}` : '. Remember to pay it'}.` }
        : isIncome(b) ? { title: `💰 ${b.name} arrives today`, body: `+${billAmount(b, m)}${b.acct ? ` to ${acct(b.acct)}` : ''}.` }
        : notMine(b) ? { title: `${b.name} is due today`, body: `${billAmount(b, m)}, paid by someone else.` }
        : auto ? { title: `${b.name} is charged today`, body: `−${billAmount(b, m)} from ${acct(b.acct)}.` }
        : { title: `${b.name} is due today`, body: `${billAmount(b, m)}. Remember to pay it.` };
      // An item that asks: the notification opens "Did you pay it?" (a web app's notification can't carry buttons).
      if (isAsk(b, d)) out.push({ at: when, title: askTitle(b, d), body: `${billAmount(b, m)}. Tap to mark it paid or not.`, url: `#bill:${b.id}`, tag: `day:${b.id}:${day}` });
      else out.push({ at: when, ...r, url: '#calendar', tag: `day:${b.id}:${day}` });
    }
    for (const a of d.accounts) {
      if (eight < now || a.type !== 'card' || a.bal <= 0) continue;
      const cy = cardCycle(d, a, day);
      if (cy.due !== day || cy.statement <= 0.004) continue;
      out.push({ at: eight, title: `${a.name} payment is due today`, body: `You owe ${fmt(cy.statement)}.`, url: '#accounts', tag: `card0:${a.id}:${day}` });
    }
  }
  // One with no answer asks again every day, for a week ahead; opening the app keeps it going.
  for (const { b, m, due } of [...pendingAsks(d, today), ...pendingAsks(d, addDays(today, days)).filter(p => p.due > today)]) {
    const t = notifyTime(b, 'day'), from = due > today ? due : today;
    if (t && !loose(b)) for (let k = 0; k <= 7; k++) {
      const day = addDays(from, k), when = atTime(day, t);
      // On its own day the loop above already asks; after "Not yet", not again today.
      if (day === due || when < now || (b.askLater && day < b.askLater)) continue;
      out.push({ at: when, title: askTitle(b, d), body: `${billAmount(b, m)}. Tap to mark it paid or not.`, url: `#bill:${b.id}`, tag: `day:${b.id}:${due}:${day}` });
    }
  }
  // Monthly backup reminder on the chosen day, at 9:00 (only when there's something to back up).
  {
    const day = Math.min(28, Math.max(1, d.settings.backupDay || 1));
    for (let k = 0; k < 2; k++) {
      const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + k);
      const iso = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (nineAm(iso) > now && backupDue(d, iso) && (!d.settings.lastBackup || d.settings.lastBackup < iso)) { out.push({ at: nineAm(iso), title: 'Time for your monthly backup', body: 'Open Pockets and tap Back up now.', url: '#backup', tag: `backup:${iso.slice(0, 7)}` }); break; }
    }
  }
  // Your own reminders ("Add today's expenses" and so on), two weeks ahead.
  out.push(...customLockReminders(d, today, 14, now));
  return out.sort((a, b) => a.at - b.at).slice(0, 60).map(r => ({ ...r, title: tr(r.title), body: tr(r.body) }));
}
