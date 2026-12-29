// Inside the iPhone app (ios/) this page draws everything except the bar at the bottom, which is Apple's own glass over
// the page. The page tells it which tabs there are, which one is open and where the bar goes; its taps come back as
// clicks on our own hidden bar, so both do exactly the same.
interface Port { postMessage(m: unknown): void }
const port = typeof window === 'undefined' ? undefined : (window as { webkit?: { messageHandlers?: { pockets?: Port } } }).webkit?.messageHandlers?.pockets;

/** Our icon as a picture Apple's bar can colour. */
const picture = (svg: SVGElement) => new Promise<string>(done => {
  const s = svg.cloneNode(true) as SVGElement, img = new Image(), px = 126;
  s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', `${px}`); s.setAttribute('height', `${px}`); s.style.stroke = '#000';
  img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d')!.drawImage(img, 0, 0, px, px); done(c.toDataURL().split(',')[1]); };
  img.onerror = () => done('');
  img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s));
});

/** Keeps Apple's bar in step with ours. While a sheet, a page or a question covers the bar, ours comes back under it. */
export function nativeBar(): (() => void) | undefined {
  if (!port) return;
  document.documentElement.dataset.native = '';
  let last = '', wait = 0;
  const icons = new Map<Element, string>();
  const send = async () => {
    wait = 0;
    const bar = document.querySelector<HTMLElement>('.tabbar'), nav = bar?.querySelector('nav');
    if (!bar || !nav) return;
    const tabs = [...nav.querySelectorAll('button')], r = bar.getBoundingClientRect();
    for (const b of tabs) if (!icons.has(b)) icons.set(b, await picture(b.querySelector('svg')!));
    const at = tabs.findIndex(b => b.hasAttribute('aria-current'));
    // The tab that's open is always there to touch, also with the bar folded.
    const t = tabs[Math.max(0, at)].getBoundingClientRect();
    const show = r.width > 0 && !!document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2)?.closest('.tabbar');
    document.documentElement.toggleAttribute('data-native-bar', show);
    const m = { show, at, mini: nav.hasAttribute('data-mini'), dark: document.documentElement.dataset.theme === 'dark', x: r.left, y: r.top, w: r.width, h: r.height,
      add: bar.querySelector('.add-flower')!.getAttribute('aria-label'), tabs: tabs.map(b => ({ label: b.dataset.tour, name: b.getAttribute('aria-label'), icon: icons.get(b) })) };
    const s = JSON.stringify(m); if (s !== last) { last = s; port.postMessage(m); }
  };
  const soon = () => { if (!wait) wait = requestAnimationFrame(send); };
  const seen = new MutationObserver(soon);
  seen.observe(document.body, { childList: true, subtree: true });
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  const nav = document.querySelector('.tabbar nav'); if (nav) seen.observe(nav, { attributes: true, subtree: true, attributeFilter: ['aria-current', 'data-mini', 'aria-label'] });
  window.addEventListener('resize', soon);
  // What closes with an animation is gone a moment after the last change.
  const end = () => setTimeout(soon, 450); document.addEventListener('transitionend', end); document.addEventListener('animationend', end);
  soon();
  return () => { seen.disconnect(); window.removeEventListener('resize', soon); document.removeEventListener('transitionend', end); document.removeEventListener('animationend', end); };
}
