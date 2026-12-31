// Hands the iPhone's widgets their numbers, words, colours and icons (lib/widget.ts). Only loaded inside the iPhone app.
import { getData, getState } from '../lib/store';
import { hexOfColor, isCustomColor, textOn } from '../lib/constants';
import { nativeWidgets, picture, rgb } from '../lib/native';
import { tr } from '../lib/i18n';
import { widgetDays, widgetSquares } from '../lib/widget';
import { initialOf } from '../lib/derive';
import { catHue, catIconOf } from './CategoryPicker';
import { iconMarkup } from './PocketIcons';

/** A photo cut to a small square: the widget has little memory. */
const small = (src: string) => new Promise<string>(done => {
  const img = new Image(), px = 96;
  img.onload = () => {
    const c = document.createElement('canvas'), side = Math.min(img.naturalWidth, img.naturalHeight); c.width = c.height = px;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, px, px);
    done(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
  };
  img.onerror = () => done('');
  img.src = src;
});

/** An icon to colour, a photo, or the emoji or letter as it is. */
export async function look(id: string, folder?: boolean) {
  const p = folder ? undefined : getData().pockets.find(x => x.id === id);
  const hue = p?.hue ?? catHue(id), code = p ? p.emoji || initialOf(p.name) : catIconOf(id), svg = iconMarkup(code);
  return {
    back: rgb(isCustomColor(hue) ? hexOfColor(hue) : `oklch(0.84 0.1 ${hue})`), ink: rgb(isCustomColor(hue) ? textOn(hexOfColor(hue)) : '#131a30'),
    photo: p?.photo ? await small(p.photo) : '', icon: !p?.photo && svg ? await picture(svg) : '', text: p?.photo || svg ? '' : code
  };
}

let last = '', drawn = '', looks: (Awaited<ReturnType<typeof look>> & { name: string; go: string })[] = [];
/** Nothing before there is an account or data of your own: the widget then invites to open the app. */
export async function sendWidgets() {
  const { data: d, ui } = getState();
  if (ui.welcome || ui.setup) { if (last !== 'none') { last = 'none'; nativeWidgets(null); } return; }
  const squares = widgetSquares(d), days = widgetDays(d, squares);
  const key = JSON.stringify([squares, squares.map(s => { const p = d.pockets.find(x => x.id === s.id); return p ? [p.hue, p.emoji, p.photo] : d.cats.find(k => k.name === s.id); })]);
  if (key !== drawn) { looks = await Promise.all(squares.map(async s => ({ name: tr(s.name), go: s.go, ...await look(s.id, s.folder) }))); drawn = key; }
  const feed = JSON.stringify({ add: tr('Expense'), today: d.settings.simple ? '' : tr('Today'), squares: looks, days: days.map(x => ({ ...x, word: tr(x.word) })) });
  if (feed !== last) { last = feed; nativeWidgets(feed); }
}
