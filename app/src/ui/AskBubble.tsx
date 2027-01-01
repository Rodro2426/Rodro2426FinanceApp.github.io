// The blue bubble that opens the assistant (POCKETS Plus). It floats over the bar on the left; when the bar folds it
// stretches into the gap between the tab and the +, like a notice. With a notice there, it stays where it was.
// Everything moves with transforms only, so the phone's graphics chip does it at full speed: the pill's width is the
// overlap of two rounded boxes sliding over each other, never a real width.
import { useEffect } from 'react';
import '../plus.css';
import { setUI, useApp } from '../lib/store';
import { hasAssistant } from '../lib/brain';
import { haptic } from './haptic';

export const plusOn = (off?: boolean) => !off && hasAssistant();

/** The living skin of everything Plus: a gold thread around it and two lights inside. */
export const Alive = () => <span className="pl-alive" aria-hidden="true"><i className="rim" /><i className="skin"><i className="g1" /><i className="g2" /><i className="sheen" /></i></span>;

/** Your photo with Plus on: a ring of gold that turns and changes shape. Goes behind the photo, inside a box with position. */
export const GoldRing = () => <span className="pl-ring" aria-hidden="true"><i /><b /></span>;

export function AskBubble({ mini, notice }: { mini: boolean; notice: boolean }) {
  const { ui, data } = useApp(), on = plusOn(data.settings.plusOff) && !ui.guide && !ui.welcome && !ui.setup;
  // The chat's 3D coin, made while the screen is quiet: made on opening, it cost the first opening two frames.
  useEffect(() => { if (!on) return; const t = setTimeout(() => import('./coin').then(m => m.coin()).catch(() => {}), 900); return () => clearTimeout(t); }, [on]);
  if (!on) return null;
  const at = mini && !notice ? 'bar' : notice && !mini ? 'up' : 'free';
  return (
    <div className="ask" data-at={at} data-open={ui.ask !== undefined || undefined}>
      <div className="ask-y"><div className="ask-b">
        <button onClick={() => { haptic(); setUI({ ask: '' }); }} aria-label="Ask me">
          <span className="a1"><span className="a2"><i className="rim" /></span></span>
          <span className="a1 in"><span className="a2"><i className="skin"><i className="g1" /><i className="g2" /><i className="sheen" /></i></span></span>
          <svg className="tail" viewBox="0 0 34 30" aria-hidden="true">
            <defs><linearGradient id="ask-tail" gradientUnits="userSpaceOnUse" x1="9" y1="22" x2="23" y2="10"><stop offset=".42" stopColor="#2c43d2" /><stop offset=".95" stopColor="#2c43d2" stopOpacity="0" /></linearGradient><radialGradient id="ask-gold" gradientUnits="userSpaceOnUse" cx=".6" cy="28.4" r="23"><stop offset=".3" stopColor="#c9a94a" /><stop offset="1" stopColor="#c9a94a" stopOpacity="0" /></radialGradient></defs>
            <path d="M7.4 4C8 14 6 23 .6 28.4 9 29.4 17 28 23 23.4L26 8Z" fill="url(#ask-tail)" />
            <path d="M7.4 4C8 14 6 23 .6 28.4 9 29.4 17 28 23 26.6" fill="none" stroke="url(#ask-gold)" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span className="tx" aria-hidden="true"><b>Ask me{[0, 1, 2].map(i => <i key={i} className="dot3" style={{ '--i': i } as React.CSSProperties}>.</i>)}</b><small>How much do I have left?</small></span>
        </button>
      </div></div>
    </div>
  );
}
