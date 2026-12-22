// Code that isn't needed to draw the first screen comes in its own file, asked for right after the app appears.
// By the time you tap something it's usually there and opens at once; if not, it opens as soon as it lands.
import { lazy, Suspense, useState, type ComponentType } from 'react';

/** `load` fetches the file. Asked twice before giving up (a weak signal); after a failure the next opening tries again. */
export function later<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | null = null, going: Promise<ComponentType<P>> | null = null;
  const get = () => (going ??= load().catch(() => new Promise(r => setTimeout(r, 1200)).then(load))
    .then(c => (ready = c), e => { going = null; Waiting = make(); throw e; }));
  const make = () => lazy(() => get().then(c => ({ default: c })));
  let Waiting = make();
  function Later(p: P) {
    // Chosen once per opening: switching halfway would close and reopen the screen and lose what was typed.
    const [C] = useState(() => ready ?? Waiting);
    return <Suspense fallback={null}><C {...(p as P & React.JSX.IntrinsicAttributes)} /></Suspense>;
  }
  Later.load = get;
  return Later;
}
