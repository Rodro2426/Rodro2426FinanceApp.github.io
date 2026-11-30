import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { getData, getState, loadData } from './lib/store';
import { fixBandOnStart } from './lib/band';
import { holdOnOpen } from './ui/ArrivalVeil';
import { isHomeScreenApp, returnAfterRestart } from './lib/restart';
import { watchForUpdates } from './lib/update';
import './styles.css';
import { startTranslator } from './lib/i18n';

startTranslator();

// Keep the app sized to the visible area when the iPhone keyboard opens, and stop
// Safari from scrolling the whole page (which pushed sheets out of view).
const vv = window.visualViewport;
const syncViewport = () => {
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  document.documentElement.classList.toggle('kb', !!vv && window.innerHeight - vv.height > 120);
  if (window.scrollY) window.scrollTo(0, 0);
  showField();
};
const typing = () => { const a = document.activeElement as HTMLElement | null; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? a : null; };
// If the keyboard covers the field being typed in, scroll its screen or sheet so the field sits in the visible part.
const showField = () => {
  const a = typing(); if (!a) return;
  const r = a.getBoundingClientRect(), h = vv ? vv.height : window.innerHeight;
  if (r.bottom <= h - 16 && r.top >= 0) return;
  let box = a.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  box?.scrollBy({ top: r.top + r.height / 2 - h * 0.4, behavior: 'smooth' });
};
// The keyboard takes ~300 ms to rise, and not every phone reports the resize, so check a few times after focusing.
document.addEventListener('focusin', () => { if (typing()) [120, 400, 700].forEach(t => setTimeout(showField, t)); });
vv?.addEventListener('resize', syncViewport);
vv?.addEventListener('scroll', syncViewport);
window.addEventListener('resize', syncViewport);
syncViewport();

// Swiping down in a sheet or page while typing puts the keyboard away, like native apps do.
let kbY = -1, kbX = 0;
window.addEventListener('touchstart', e => {
  const t = e.touches[0], el = e.target as Element, a = typing();
  kbY = e.touches.length === 1 && a && el !== a && el.closest?.('.sheet-panel, .page') ? t.clientY : -1;
  kbX = t?.clientX ?? 0;
}, { passive: true });
window.addEventListener('touchmove', e => {
  if (kbY < 0) return;
  const t = e.touches[0], dy = t.clientY - kbY, dx = Math.abs(t.clientX - kbX);
  if (dy > 40 && dy > dx * 1.5) { typing()?.blur(); kbY = -1; }
}, { passive: true });

watchForUpdates();

loadData().then(() => {
  // Home-screen app: if Home's colour changed since last time, reload once now so the status bar matches it.
  if (isHomeScreenApp() && !getState().ui.welcome && fixBandOnStart(getData())) return;
  if (!getState().ui.welcome) holdOnOpen();
  returnAfterRestart();
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
});

