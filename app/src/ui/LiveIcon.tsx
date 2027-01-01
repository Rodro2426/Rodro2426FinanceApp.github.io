// The icons in Settings that act out what you change: the bell rings, the lock closes, the cloud ticks, the coin turns.
// They move only when their state changes while you look (settings.css), never just because the screen opened.
import { useRef } from 'react';

const DRAW = {
  bell: <><g className="li-bell"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /></g><path className="li-clap" d="M10 20.5a2 2 0 0 0 4 0" /><path className="li-off" d="M4 4l16 16.5" pathLength={1} /></>,
  lock: <><path className="li-shackle" d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M12 14.5v2" /></>,
  cloud: <><path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1-.5 8z" /><path className="li-tick" d="m9.2 13.8 2.1 2.1 3.8-4" pathLength={1} /></>,
  coin: <g className="li-coin"><circle cx="12" cy="12" r="8.5" /><path d="M14.6 9.4c-.5-.9-1.5-1.3-2.6-1.3-1.500 0-2.600.7-2.600 1.900 0 2.700 5.300 1.300 5.300 4 0 1.200-1.200 1.900-2.700 1.900-1.200 0-2.300-.5-2.800-1.400M12 6.700v10.600" /></g>
};

/** `on`: the state it shows. A new `turn` plays the coin again. */
export function LiveIcon({ kind, on, turn = '', size = 24 }: { kind: keyof typeof DRAW; on: boolean; turn?: string; size?: number }) {
  const now = `${on}${turn}`, was = useRef(now), live = useRef(0);
  if (was.current !== now) { was.current = now; live.current++; }
  return (
    <svg key={kind === 'coin' ? live.current : undefined} className="li" data-on={on || undefined} data-live={live.current ? '' : undefined} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{DRAW[kind]}</svg>
  );
}
