// Follows the iPhone's text size (Settings → Display → Text Size). A web app can only read it through Apple's own
// "body" font: 17px at the normal size, up to 23 with the slider and more with the accessibility sizes. Instead of
// changing 1,800 font sizes, the page is laid out for a narrower screen and shown bigger, so everything grows together
// and the layout is the one already checked on small phones.
const NORMAL = 17, NARROWEST = 320;

/** How many px wide to lay the app out, for a screen and the phone's body font size. */
export function layoutWidth(screenW: number, body: number): number {
  if (!(body > NORMAL) || screenW <= NARROWEST) return screenW;
  return Math.max(NARROWEST, Math.round((screenW * NORMAL) / body));
}
export function viewportFor(screenW: number, body: number): string {
  const w = layoutWidth(screenW, body);
  if (w === screenW) return 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
  const k = (screenW / w).toFixed(4);
  return `width=${w}, initial-scale=${k}, minimum-scale=${k}, maximum-scale=${k}, viewport-fit=cover`;
}

function bodySize(): number {
  const el = document.createElement('span');
  el.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden';
  document.body.appendChild(el);
  const px = parseFloat(getComputedStyle(el).fontSize);
  el.remove();
  return px;
}
/** Applies it now and again each time the app comes back (the size may have changed in Settings). iPhone only. */
export function followTextSize() {
  if (!CSS.supports('font', '-apple-system-body') || !navigator.maxTouchPoints || Math.min(screen.width, screen.height) > 500) return;
  const meta = document.querySelector('meta[name="viewport"]');
  const apply = () => {
    const v = viewportFor(Math.min(screen.width, screen.height), bodySize());
    if (meta && meta.getAttribute('content') !== v) meta.setAttribute('content', v);
  };
  apply();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
}
