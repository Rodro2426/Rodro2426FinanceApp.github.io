// Inside the iPhone app (ios/) this page draws everything except what floats: the bar at the bottom, today's notice and
// the number that stays on top are Apple's own glass, over the page. The page tells it what they say and where they go;
// taps come back as clicks on our own hidden ones, so both do exactly the same.
interface Port { postMessage(m: unknown): void }
interface Facts { bio: string; google: boolean; /** Apple's AI on this phone: ready, turned off, still downloading, or it can't. */ ai?: 'ready' | 'off' | 'wait' | 'no'; /** It has Home Screen widgets (ios/HomeWidgets). */ widgets?: boolean; firebase?: { apiKey: string; appId: string } }
const w = typeof window === 'undefined' ? undefined : window as unknown as { pocketsPhone?: Facts; webkit?: { messageHandlers?: { pockets?: Port; phone?: { postMessage(m: unknown): Promise<unknown> } } } };
const port = w?.webkit?.messageHandlers?.pockets;

/** What the iPhone app told the page when it opened (ios/Pockets/Phone.swift). Undefined on the web. */
export const phoneFacts = w?.pocketsPhone;
/** Asks the iPhone for something only it can do, and waits for the answer. */
export const phone = <T>(ask: 'canLock' | 'unlock' | 'allow' | 'remind' | 'waiting' | 'test' | 'google' | 'inbox' | 'inboxDone' | 'shortcuts' | 'shortcut' | 'widgets' | 'widgetsLeft' | 'widgetsTook' | 'ai' | 'aiState' | 'aiWarm' | 'listen' | 'listenEnd' | 'pdf', more: object = {}) => w!.webkit!.messageHandlers!.phone!.postMessage({ ask, ...more }) as Promise<T>;
/** With the lock on, the app hides your money while you switch apps. */
export const nativeLock = (on: boolean) => port?.postMessage({ lock: on });

/** The phone's own vibration. False outside the app. */
export function nativeHaptic(kind: 'tap' | 'success'): boolean { port?.postMessage({ haptic: kind }); return !!port; }
/** While a finger swipes between tabs: where the bar's mark is (1.4 = between the second and the third). -1: back to the open tab. */
export const nativeSlide = (at: number, ms = 0) => port?.postMessage({ slide: at, ms });

/** What the Home Screen widgets show (lib/widget.ts), as text. Null: nothing yet. */
export const nativeWidgets = (feed: string | null) => port?.postMessage({ widgets: feed ?? '' });

/** The questions of the "Add expense" shortcut (lib/shortcut.ts), as text. Null: nothing yet. */
export const nativeShortcut = (menu: string | null) => port?.postMessage({ shortcut: menu ?? '' });

let sync = () => {};
/** Something that covered the bar is on its way out, in a way the page's own watcher can't see. */
export const nativeSync = () => sync();

/** Our icon as a picture Apple's bar can colour. */
export const picture = (svg: SVGElement) => new Promise<string>(done => {
  const s = svg.cloneNode(true) as SVGElement, img = new Image(), px = 126;
  s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', `${px}`); s.setAttribute('height', `${px}`); s.style.stroke = '#000';
  img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d')!.drawImage(img, 0, 0, px, px); done(c.toDataURL().split(',')[1]); };
  img.onerror = () => done('');
  img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s));
});
/** Any CSS colour as red, green and blue from 0 to 1. */
export const rgb = (color: string) => {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d')!; g.fillStyle = color; g.fillRect(0, 0, 1, 1);
  return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255);
};
/** What covers the whole bar, unless it's already leaving. */
const COVER = '[data-sheet]:not([data-going]), .page:not([style*="pointer-events: none"]), .su:not([inert]), .shell[data-welcome], .chat:not([data-going])';

/** Keeps Apple's glass in step with ours. When a dialog or the guided tour dims the screen, ours comes back under it. */
export function nativeBar(): (() => void) | undefined {
  if (!port) return;
  document.documentElement.dataset.native = '';
  let last = '', wait = 0;
  const icons = new Map<Element, string>();
  const icon = async (el: Element) => { if (!icons.has(el)) icons.set(el, await picture(el.querySelector('svg')!)); return icons.get(el)!; };
  const send = async () => {
    wait = 0;
    const bar = document.querySelector<HTMLElement>('.tabbar'), nav = bar?.querySelector('nav');
    if (!bar || !nav) return;
    const tabs = [...nav.querySelectorAll('button')], r = bar.getBoundingClientRect();
    const at = tabs.findIndex(b => b.hasAttribute('aria-current'));
    // The tab that's open is always there to touch, also with the bar folded.
    const t = tabs[Math.max(0, at)].getBoundingClientRect();
    const away = !!document.querySelector(COVER);
    const top = document.elementsFromPoint(t.left + t.width / 2, t.top + t.height / 2).find(e => !e.closest('[data-going]'));
    const show = r.width > 0 && !away && !!top?.closest('.tabbar');
    document.documentElement.toggleAttribute('data-native-bar', show || away);
    // With larger text the page is laid out narrower and enlarged (lib/textSize.ts): Apple's glass grows with it.
    const k = navigator.maxTouchPoints ? screen.width / innerWidth : 1;
    const pill = document.querySelector<HTMLElement>('.shell[data-past] .band-pill'), n = document.querySelector<HTMLElement>('.notice');
    // VoiceOver reads Apple's, not both.
    for (const el of [bar, pill, n]) el?.setAttribute('aria-hidden', String(show));
    const ic = n?.querySelector('.ic'), look = ic && getComputedStyle(ic);
    const m = { show, away, at, k, mini: nav.hasAttribute('data-mini'), ask: !!document.querySelector('.ask[data-at="bar"]'), dark: document.documentElement.dataset.theme === 'dark', x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k,
      add: bar.querySelector('.add-flower')!.getAttribute('aria-label'), tabs: await Promise.all(tabs.map(async b => ({ label: b.dataset.tour, name: b.getAttribute('aria-label'), icon: await icon(b) }))),
      pill: pill && { value: pill.querySelector('b')!.textContent, word: pill.querySelector('span')!.textContent, name: pill.getAttribute('aria-label'), y: pill.offsetTop * k },
      notice: n && ic && look && getComputedStyle(n).visibility !== 'hidden' ? { title: n.querySelector('b')!.textContent, body: n.querySelector('small')!.textContent, act: n.querySelector('button:not(.open, .bye)')?.textContent?.trim() ?? null,
        bye: n.querySelector('.bye')!.getAttribute('aria-label'), icon: await icon(ic), back: rgb(look.backgroundColor), ink: rgb(look.color) } : null };
    const s = JSON.stringify(m); if (s !== last) { last = s; port.postMessage(m); }
  };
  const soon = sync = () => { if (!wait) wait = requestAnimationFrame(send); };
  const seen = new MutationObserver(soon);
  seen.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-current', 'data-mini', 'data-at', 'aria-label', 'data-past', 'data-going', 'inert', 'data-welcome'] });
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  window.addEventListener('resize', soon);
  // What closes with an animation is gone a moment after the last change.
  const end = () => setTimeout(soon, 450); document.addEventListener('transitionend', end); document.addEventListener('animationend', end);
  soon();
  return () => { sync = () => {}; seen.disconnect(); window.removeEventListener('resize', soon); document.removeEventListener('transitionend', end); document.removeEventListener('animationend', end); };
}

let startRoot: HTMLElement | null = null;
/** The start-up's buttons (ui/StartGlass.tsx) in Apple's glass, wherever ours are. One covered by a sheet or the keypad isn't drawn. */
export function nativeStart(root: HTMLElement): (() => void) | undefined {
  if (!port) return;
  startRoot = root;
  let last = '', wait = 0;
  const send = () => {
    wait = 0;
    const k = navigator.maxTouchPoints ? screen.width / innerWidth : 1, items = [];
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-g]')) {
      const r = b.getBoundingClientRect(), show = r.width > 0 && !b.closest('[inert]') && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      b.toggleAttribute('data-apple', show); b.setAttribute('aria-hidden', String(show));
      const text = b.textContent!.trim();
      if (show) items.push({ id: b.dataset.g, text, name: b.getAttribute('aria-label') ?? text, off: b.disabled, x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k });
    }
    const m = { start: items, blue: root.hasAttribute('data-blue'), dark: document.documentElement.dataset.theme === 'dark', k };
    const s = JSON.stringify(m); if (s !== last) { last = s; port.postMessage(m); }
  };
  const soon = () => { if (!wait) wait = requestAnimationFrame(send); };
  // The whole body: a sheet or the keypad opens outside of this screen.
  const seen = new MutationObserver(soon);
  seen.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-label', 'data-blue', 'data-going', 'inert'] });
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  window.addEventListener('resize', soon); document.addEventListener('transitionend', soon); document.addEventListener('animationend', soon);
  soon();
  return () => {
    cancelAnimationFrame(wait); seen.disconnect(); window.removeEventListener('resize', soon); document.removeEventListener('transitionend', soon); document.removeEventListener('animationend', soon);
    if (startRoot === root) startRoot = null;
    // From the welcome to the setup the glass stays and changes; it only goes when nothing takes its place.
    setTimeout(() => { if (!startRoot) port.postMessage({ start: [], blue: false, dark: false, k: 1 }); }, 80);
  };
}
