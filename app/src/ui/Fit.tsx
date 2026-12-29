import { curInfo } from '../lib/derive';

const CENTS = /[.,]\d\d$/;
/** Whether an amount's text ends in cents, in the app's currency ("$1.234,50"). */
export const hasCents = (t: string) => CENTS.test(t) && t[t.length - 3] === curInfo().dec;
/** How many characters wide an amount is, for .fit-num: the small cents take less. */
export const fitN = (t: string) => t.length - (hasCents(t) ? 1 : 0);

/**
 * One line that gets smaller, never cut, when it doesn't fit its row (.fit-num in styles.css). An amount's cents are
 * smaller, so the pesos read first.
 */
export function Fit({ t }: { t: string }) {
  const c = hasCents(t);
  return <span className="fit-num" style={{ ['--n' as string]: fitN(t) }}>
    <span className="fit-t">{c ? <>{t.slice(0, -3)}<span className="cts">{t.slice(-3)}</span></> : t}</span>
  </span>;
}
