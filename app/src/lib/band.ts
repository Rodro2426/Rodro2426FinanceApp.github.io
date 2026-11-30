// Home's top band and the iPhone status bar above it: green, yellow or red, from the safe-to-spend card.
import type { Data } from './types';
import { allStats, ctxOf, dayStats, monthAhead, safeLevel, weekShare } from './derive';

export type Band = 'green' | 'yellow' | 'red';
/** A card's colour: by the share still left, but always red once what's left is below $0. */
export const bandOf = (ratio: number, left: number): Band => (left < -0.004 ? 'red' : safeLevel(ratio));

/** The colour of each safe-to-spend card: today, this week, this month (the same numbers Home shows). */
export function safeBands(d: Data): [Band, Band, Band] {
  const c = ctxOf(d), all = allStats(d, c);
  const days = all.map(p => dayStats(d, p.id, c, p)), active = days.filter(x => x.active);
  const todayBudget = active.reduce((a, x) => a + x.allowance, 0), todayLeft = days.reduce((a, x) => a + x.left, 0);
  const todaySpent = days.reduce((a, x) => a + x.spentToday, 0);
  const shares = all.map(x => weekShare(d, x.id, c, x));
  const weekBudget = shares.reduce((a, x) => a + x.budget, 0), weekLeft = shares.reduce((a, x) => a + x.left, 0);
  const months = all.map(p => monthAhead(d, p.id, c));
  const monthBudget = months.reduce((a, x) => a + x.budget, 0), monthLeft = months.reduce((a, x) => a + x.left, 0);
  return [
    bandOf(todayBudget > 0 ? todayLeft / todayBudget : todaySpent > 0 ? -1 : 1, todayLeft),
    bandOf(weekBudget > 0 ? weekLeft / weekBudget : 0, weekLeft),
    bandOf(monthBudget > 0 ? monthLeft / monthBudget : 0, monthLeft)
  ];
}

/** The band Home opens with: the pinned card's colour, or always green with "App color". */
export const homeBand = (d: Data): Band =>
  (d.settings.headerTone ?? 'card') === 'app' ? 'green' : safeBands(d)[d.settings.homeFaces?.safe ?? 1] ?? 'green';

const KEY = 'pockets-band', RELOADED = 'pockets-band-reload';
/**
 * Home-screen app on start-up, before anything shows: iOS paints the status bar with the colour index.html set
 * (from the band saved last time) and won't change it while the app runs. If Home's band is a different colour now,
 * save it and reload once, so the status bar and the band match. Returns true when it reloads.
 */
export function fixBandOnStart(d: Data): boolean {
  const band = homeBand(d);
  try {
    localStorage.setItem(KEY, band);
    if (document.documentElement.dataset.band === band) return false;
    const last = Number(sessionStorage.getItem(RELOADED) || 0);
    if (Date.now() - last < 60000) return false; // reloaded a moment ago: never loop
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch { return false; }
  location.reload();
  return true;
}
