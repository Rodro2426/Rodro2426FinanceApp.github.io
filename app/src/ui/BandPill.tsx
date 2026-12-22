// Once the band has scrolled away, its number stays at the top in a small glass pill (tap it to go back up).
// BottomBar marks the shell with data-past; styles.css shows the pill then.
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

export function BandPill({ value, word }: { value: ReactNode; word: string }) {
  const main = document.querySelector('.shell:not(.desk) .main');
  return main && createPortal(
    <button className="band-pill lg" aria-label="Back to the top" onClick={() => document.querySelector('.main > .scroller:not([aria-hidden])')?.scrollTo({ top: 0, behavior: 'smooth' })}>
      <img src="./pockets-mark.svg" alt="" width={26} height={26} /><b>{value}</b><span>{word}</span>
    </button>, main);
}
