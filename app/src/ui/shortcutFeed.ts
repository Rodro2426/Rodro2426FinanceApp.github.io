// The "Add expense" shortcut (lib/shortcut.ts): hands the iPhone its questions with their little pictures, and saves
// what was answered while the app was closed. Only loaded inside the iPhone app.
import { getData, getState, saveNow, setData } from '../lib/store';
import { infoFor } from '../lib/currency';
import { initialOf } from '../lib/derive';
import { nativeShortcut, phone } from '../lib/native';
import { askedSteps, payMenu, saveAnswers, savePurchase, savedReply, shortcutPeople, type Answers, type Choice, type Person, type Step } from '../lib/shortcut';
import { getSocial, myUid } from '../lib/social';
import { tr } from '../lib/i18n';
import { look, sendWidgets } from './widgetFeed';

/** Friends load a moment after the app opens: until then, the ones from last time. */
const KEEP = 'pockets-ask-people';
export function askPeople(): Person[] {
  const so = getSocial();
  let friends: Person[] = [];
  if (so.loadedAt) {
    friends = so.friends.filter(f => f.status === 'accepted' && f.uid && f.uid !== myUid()).map(f => ({ name: f.name, friend: f.uid }));
    try { localStorage.setItem(KEEP, JSON.stringify(friends)); } catch { /* next time */ }
  } else try { friends = JSON.parse(localStorage.getItem(KEEP) ?? '[]'); } catch { /* none */ }
  return shortcutPeople(getData(), friends);
}

const INK = '#7a7a82';
const load = (src: string) => new Promise<HTMLImageElement | undefined>(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(undefined); i.src = src; });
/** The picture of a pocket, a folder or an account, all in the same grey and with nothing behind: it reads on Apple's list, light or dark. */
async function tile([kind, id]: NonNullable<Choice['of']>): Promise<string> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, px = c.width = c.height = 96;
  if (kind === 'none') {
    // The same crossed circle as in the form's "No pocket".
    g.scale(px / 24, px / 24); g.strokeStyle = INK; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.arc(12, 12, 8.5, 0, 7); g.moveTo(6, 18); g.lineTo(18, 6); g.stroke();
    return c.toDataURL().split(',')[1];
  }
  const a = kind === 'acct' ? getData().accounts.find(x => x.id === id) : undefined;
  const l = a ? { photo: '', icon: '', text: initialOf(a.name) } : await look(id, kind === 'cat');
  const photo = l.photo && await load('data:image/jpeg;base64,' + l.photo), icon = l.icon && await load('data:image/png;base64,' + l.icon);
  if (photo) g.drawImage(photo, 0, 0, px, px);
  else if (icon) {
    const t = document.createElement('canvas'), h = t.getContext('2d')!; t.width = t.height = px;
    h.drawImage(icon, 0, 0, px, px); h.globalCompositeOperation = 'source-in'; h.fillStyle = INK; h.fillRect(0, 0, px, px);
    g.drawImage(t, 0, 0);
  } else { g.fillStyle = INK; g.font = '700 74px "Plus Jakarta Sans", system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l.text, px / 2, px / 2 + 4); }
  // Photos and emojis too.
  const drawnAll = g.getImageData(0, 0, px, px), p = drawnAll.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
  g.putImageData(drawnAll, 0, 0);
  return c.toDataURL().split(',')[1];
}

const all = (steps: Step[]): Choice[] => steps.flatMap(s => (s.options ?? []).flatMap(o => [o, ...all(o.next ?? [])]));
let last = '', drawn = '', pics: Record<string, string> = {};
/** Nothing before there is an account or data of your own: the shortcut then asks to open the app. */
export async function sendShortcut() {
  const { data: d, ui } = getState();
  if (ui.welcome || ui.setup) { if (last !== 'none') { last = 'none'; nativeShortcut(null); } return; }
  const people = askPeople(), steps = askedSteps(d, people), pay = payMenu(d, people), of = new Map(all([...steps, ...pay.steps, ...(pay.acct ? [pay.acct] : []), { id: '', kind: 'list', ask: '', options: pay.stores }]).flatMap(o => (o.of ? [[o.of.join(':'), o.of] as const] : [])));
  const key = JSON.stringify([[...of.keys()], d.pockets.map(p => [p.id, p.emoji, p.photo?.length, p.name]), d.cats.map(k => [k.name, k.icon]), d.accounts.map(a => [a.id, a.name])]);
  if (key !== drawn) { pics = Object.fromEntries(await Promise.all([...of].map(async ([k, v]) => [k, await tile(v)]))); drawn = key; }
  const i = infoFor(d.settings);
  // `at`: what's left in each one is only told on the day it was counted.
  const menu = JSON.stringify({ at: new Date().setHours(0, 0, 0, 0), pad: { symbol: i.symbol, group: i.group, dec: i.dec, cents: i.decimals > 0 }, steps, pay, pics, later: tr("Saved. You'll see it when you open POCKETS."), title: tr('Expense saved') }, (k, v) => (k === 'of' ? v.join(':') : v));
  if (menu !== last) { last = menu; nativeShortcut(menu); }
}

let queue: Promise<string> = Promise.resolve(''), told = '';
/** Saves what's waiting, and returns what the iPhone should say about the last one. A page that opens late saves it on its
 *  own before the shortcut asks: then it's what was said that time. */
export const takeShortcuts = () => (queue = queue.then(take, take));
async function take(): Promise<string> {
  const { ui } = getState(); if (ui.welcome || ui.setup) return '';
  const items = await phone<{ id: string; ts: number; answers: Answers }[]>('inbox');
  if (!items.length) return told;
  let say = '';
  for (const it of items) {
    const r = (it.answers.paid === undefined ? saveAnswers : savePurchase)(getData(), it.answers, it.id, it.ts); if (!r) continue;
    setData(r.data); say = JSON.stringify(savedReply(r.data, r.expense));
  }
  // Only once it's written down on this phone is it taken off the list.
  if (say) await saveNow();
  await phone('inboxDone', { ids: items.map(i => i.id) });
  if (say) { sendWidgets(); sendShortcut(); }
  return (told = say || told);
}
