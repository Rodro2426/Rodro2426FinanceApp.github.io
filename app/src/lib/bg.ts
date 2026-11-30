// Background color: the user's own color for the app's page background, one for light mode and one for dark mode.
export type Mode = 'light' | 'dark';
export const DEFAULT_BG: Record<Mode, string> = { light: '#ffffff', dark: '#000000' };  // Plain white and black; Home's band carries the colour (2026-11-30)
const TEXT: Record<Mode, string> = { light: '#201e1d', dark: '#f2efea' };

export const PRESETS: Record<Mode, [string, string][]> = {
  light: [['#f5f8f4', 'Pockets'], ['#e6f2ee', 'Pockets mint'], ['#fbf3e4', 'Sand'], ['#f1ede4', 'Linen'], ['#fff7e0', 'Butter'], ['#eef4ec', 'Sage'], ['#e8f5f1', 'Mint'], ['#eaf2f9', 'Sky'], ['#eef0fb', 'Lavender'], ['#fcefef', 'Blush'], ['#f4f4f5', 'Grey']],
  dark: [['#0c1110', 'Pockets'], ['#0b1d1b', 'Pockets teal'], ['#0e0e0d', 'Black'], ['#000000', 'True black'], ['#0b1020', 'Navy'], ['#0f1a14', 'Forest'], ['#0d1719', 'Teal'], ['#15111d', 'Plum'], ['#1a1012', 'Wine'], ['#1a1510', 'Coffee'], ['#121417', 'Slate'], ['#18181b', 'Graphite']]
};

/** "#abc", "abc", "#AABBCC" → "#aabbcc"; anything else → null. */
export function normHex(v: string): string | null {
  const m = v.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(m)) return '#' + m.split('').map(c => c + c).join('');
  if (/^[0-9a-f]{6}$/.test(m)) return '#' + m;
  return null;
}

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
/** WCAG contrast ratio between two hex colors (1 to 21). */
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Whether the app's text stays easy to read on this background in this mode. */
export const readable = (hex: string, mode: Mode) => contrast(hex, TEXT[mode]) >= 4.5;

/** A page color seen through the dark layer behind an open sheet (rgba(32,30,29,.3)): what the status bar should show then. */
export function dimmed(hex: string, k = 0.3): string {
  const c = normHex(hex) ?? '#ffffff', n = parseInt(c.slice(1), 16), ink = [32, 30, 29];
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * (1 - k) + ink[i] * k).toString(16).padStart(2, '0')).join('');
}

let topBand: string | null = null;
const standalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
/**
 * Home's band colour (null when Home isn't showing). It's remembered per light/dark, and the next start paints the
 * status bar with it (index.html), because the home-screen app only reads the status bar colour at start-up. In a
 * Safari tab or on a computer the bar follows right away, and `--status` (what the screens blend from at the top) with it.
 */
export function setTopBand(color: string | null) {
  topBand = color;
  const mode: Mode = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  if (color) try { localStorage.setItem('pockets-top', JSON.stringify({ ...JSON.parse(localStorage.getItem('pockets-top') || '{}'), [mode]: color })); } catch { /* not saved */ }
  paintTop();
}
function paintTop() {
  const mode: Mode = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const c = topBand ?? (document.documentElement.style.getPropertyValue('--page') || DEFAULT_BG[mode]);
  if (standalone()) return; // the iPhone keeps the start-up colour; --status stays with it
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c);
  document.documentElement.style.setProperty('--status', c);
}

/** Puts the chosen background on the page and the iPhone status bar. */
export function applyBg(bg: { light?: string; dark?: string } | undefined, mode: Mode) {
  const c = bg?.[mode];
  const root = document.documentElement;
  if (c) root.style.setProperty('--page', c); else root.style.removeProperty('--page');
  paintTop();
  try { if (bg && (bg.light || bg.dark)) localStorage.setItem('pockets-bg', JSON.stringify(bg)); else localStorage.removeItem('pockets-bg'); } catch { /* not saved */ }
}
