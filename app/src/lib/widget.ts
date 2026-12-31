// What the iPhone's widgets show (ios/Widget). The app does the counting, for today and the six days after: at midnight
// the widget turns the page by itself, even if the app hasn't been opened.
import type { Data } from './types';
import { addDays, ctxAt, monthKey, monthName, todayISO } from './dates';
import { allStats, dayStats, fmtRound, livePockets, liveStats } from './derive';
import { freeView, homeMode } from './free';
import { byFolder, limitState, shortCat, simpleCats, spentIn } from './simple';

/** A coloured square: a pocket, or a folder of expenses when there are no pockets. `go`: what a tap opens. */
export interface WidgetSquare { id: string; name: string; go: string; folder?: boolean }
/** One day: from its midnight, the number, its words and what each square says, in the same order. */
export interface WidgetDay { at: number; word: string; amount: string; squares: string[] }

const DAYS = 7, SQUARES = 4;

export function widgetSquares(d: Data, today = todayISO()): WidgetSquare[] {
  const on = d.settings.simple ? [] : livePockets(d).slice(0, SQUARES);
  if (on.length) return on.map(p => ({ id: p.id, name: p.name, go: '#add:' + p.id }));
  const used = byFolder(d, monthKey(today)).map(x => x.name), { first, more } = simpleCats(d);
  return [...new Set([...used, ...first, ...more])].slice(0, SQUARES).map(name => ({ id: name, name: shortCat(name), go: '#add', folder: true }));
}

/** The same number as Home's: what's left of the limit in simple mode, what can be spent today in the detailed app. */
function dayNumber(d: Data, today: string): Pick<WidgetDay, 'word' | 'amount'> {
  const c = ctxAt(today), month = monthName(c.month);
  if (d.settings.simple) {
    const spent = spentIn(d, c.month), lim = d.settings.limit ? limitState(spent, d.settings.limit) : null;
    return { word: !lim ? `In ${month} you've spent` : lim.over ? `In ${month} you went over by` : `In ${month} you have left`, amount: fmtRound(lim ? Math.abs(lim.left) : spent) };
  }
  if (homeMode(d, c) !== 'pockets') return { word: 'Free today', amount: fmtRound(freeView(d, c).today.left) };
  return { word: 'Safe to spend today', amount: fmtRound(liveStats(d, c).reduce((a, p) => a + dayStats(d, p.id, c, p).left, 0)) };
}

export function widgetDays(d: Data, squares: WidgetSquare[], today = todayISO()): WidgetDay[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const day = addDays(today, i), [y, m, n] = day.split('-').map(Number);
    const folders = squares[0]?.folder, left = new Map(folders ? byFolder(d, monthKey(day)).map(x => [x.name, x.amt]) : allStats(d, ctxAt(day)).map(x => [x.id, x.left]));
    return { at: new Date(y, m - 1, n).getTime(), ...dayNumber(d, day), squares: squares.map(s => fmtRound(left.get(s.id) ?? 0)) };
  });
}
