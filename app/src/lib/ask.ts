// The assistant's own head (POCKETS Plus): what you wrote, turned into expenses to review or into a question the app can
// answer. Every number here comes from the same functions the screens use: the AI (lib/brain.ts) only says which folder a
// purchase goes in, which question it was, or puts facts in words. It never writes an amount (docs/plus.md).
import { learnedNames, matchName, usable, type Fill } from './autofill';
import { monthFixed } from './bills';
import { addDays, addMonthsISO, ctxAt, monthKey, todayISO, monthName, prevMonthKey, shortDate, weekStart, type Ctx } from './dates';
import { allStats, catOf, curInfo, dayStats, fmt, isCOP, livePockets, liveStats, monthAhead, monthExpenses, myExpenses, roundAmt, weekShare } from './derive';
import { UNCAT } from './folders';
import { freeView, homeMode } from './free';
import { tr } from './i18n';
import { catPie, counted, offUsual } from './insights';
import { netWorth } from './networth';
import { monthSummary } from './plan';
import { readAmount, type Answers, type Person } from './shortcut';
import { limitState, spentIn } from './simple';
import { approxLocal } from './schedule';
import type { Drawing, Want } from './draw';
import type { Sim } from './sim';
import { isInnerBox } from './boxes';
import type { Account, Data, Expense } from './types';

/** Without accents or capitals: people write "cuanto" and "Cuánto". Same length as the original, so places still match. */
export const fold = (s: string) => [...s].map(ch => ch.normalize('NFD')[0].toLowerCase()).join('');

const TONGUES = { es: new Set('el la los las un una de del que en por para con mi mis se y cuanto cuanta como donde cual quien quiero gaste gastamos pague compre ayer anoche hoy mil lucas al le lo plata mes semana ano puedo tengo debo deberia estoy voy queda hola gracias buenas almuerzo mercado esta este mitad'.split(' ')),
  en: new Set('the an of to in on for with my i is am are and how much what where when which who want spent paid bought yesterday today last thousand bucks month week year can do did have should it left hi hello hey thanks thank you lunch dinner breakfast groceries split half this that save'.split(' ')) };
/** Which of the two languages a sentence is in, by its commonest words; undefined when it could be either ("Uber 20.000"). */
export function langOf(text: string): 'es' | 'en' | undefined {
  const w = fold(text).split(/[^\p{L}]+/u), es = w.filter(x => TONGUES.es.has(x)).length + (/[¿¡ñ]/i.test(text) ? 1 : 0), en = w.filter(x => TONGUES.en.has(x)).length;
  return es === en ? undefined : es > en ? 'es' : 'en';
}

/* ---------------- Amounts ---------------- */
export interface Money { value: number; at: number; end: number }
const UNIT: [RegExp, number][] = [[/^(mil(?!l)|lucas?|k\b|thousand|grand\b)/, 1e3], [/^(millon(es)?|palos?|million|melones|melon)/, 1e6]];
const WORDS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, medio: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const WORD = Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|');

/** Every amount in a sentence: "30 mil", "45.900", "60 lucas", "1,5 millones", "treinta mil". Not years, days or "2 cafés". */
export function amountsIn(text: string): Money[] {
  const t = fold(text), found: (Money & { bare: boolean; small: boolean })[] = [];
  const re = new RegExp(`(?<![\\p{L}\\d])(?:(\\$|us\\$|cop|€)\\s*)?(\\d[\\d.,]*\\d|\\d|(?:${WORD})(?:(?:\\s+(?:(?:y|and)\\s+)?|-)(?:${WORD}))*(?=\\s+(?:mil|lucas?|millon|palos?|thousand|grand|million)))`, 'gu');
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const digits = /\d/.test(m[2]), n = digits ? readAmount(m[2]) : m[2].split(/\s+(?:(?:y|and)\s+)?|-/).reduce((a, w) => (w === 'hundred' ? (a || 1) * 100 : a + (WORDS[w] ?? 0)), 0);
    let end = m.index + m[0].length;
    const gap = /^\s*/.exec(t.slice(end))![0].length, unit = UNIT.find(([u]) => u.test(t.slice(end + gap)));
    if (unit) end += gap + unit[0].exec(t.slice(end + gap))![0].length;
    const before = t.slice(0, m.index), year = !unit && !m[1] && /^20\d\d$/.test(m[2]), day = !unit && !m[1] && n <= 31 && /(^|\s)(el|dia|las|on|at|del?)\s+$/.test(before) && !/(almuerzo|gaste|pague) de\s+$/.test(before);
    if (n > 0 && Number.isFinite(n) && !year && !day && !/^\s*(%|por ciento|percent|cuotas|installments|meses|months?|anos?|years?|semanas?|weeks?|dias|days)/.test(t.slice(end))) found.push({ value: n * (unit?.[1] ?? 1), at: m.index, end, bare: !unit && !m[1], small: n < 1000 });
    re.lastIndex = end;
  }
  // "2 cafés 8 mil": a small number with nothing by it is how many, unless it's the only one. In pesos, "almuerzo 25" is 25 mil.
  const cents = curInfo().decimals > 0, count = (x: typeof found[number]) => x.bare && x.small && (!isCOP() ? cents && x.value < 10 && Number.isInteger(x.value) && /^\s*\p{L}/u.test(t.slice(x.end)) : true);
  const real = found.filter(x => !count(x));
  return (real.length ? real : found).map(({ value, at, end, bare, small }) => ({ value: roundAmt(isCOP() && bare && small ? value * 1000 : value), at, end }));
}

/* ---------------- Expenses ---------------- */
export type Share = 'none' | 'half' | 'all';
/** One expense as understood, before you save it. `sure`: you've filed that name before. */
export interface Draft extends Fill { amt: number; name: string; date: string; who?: Person; theirs: boolean; share: Share; sure: boolean; /** They said what they paid with, so it isn't asked. */ paid?: boolean; /** One receipt split by category: its parts share this. */ split?: string }

const DAYS = [/\b(domingo|sunday)\b/, /\b(lunes|monday)\b/, /\b(martes|tuesday)\b/, /\b(miercoles|wednesday)\b/, /\b(jueves|thursday)\b/, /\b(viernes|friday)\b/, /\b(sabado|saturday)\b/];
function dayIn(t: string, today: string): string {
  if (/\b(anteayer|antier|antes de ayer|day before yesterday)\b/.test(t)) return addDays(today, -2);
  if (/\b(ayer|anoche|yesterday|last night)\b/.test(t)) return addDays(today, -1);
  const wd = DAYS.findIndex(r => r.test(t));
  if (wd < 0) return today;
  const [y, m, d] = today.split('-').map(Number), back = (new Date(y, m - 1, d, 12).getDay() - wd + 7) % 7;
  return addDays(today, -(back || 7));
}
const HALF = /\b(mitad|miti|media(s)?|half|50.50|partimos|dividimos|split)\b/, ALL = /\b(me (lo )?debe|me debe todo|le preste|le pague (a|lo de)|owes me|lent|todo (suyo|de el|de ella))\b/, THEY = /\b(el|ella|ellos|he|she|they)\s+(lo\s+)?(pago|invito|paid|covered)\b|\b(me invito|me lo pago)\b/;
const SIDE = new RegExp([HALF.source, ALL.source, THEY.source, String.raw`\b(con|with|por|en)\s+(la\s+|el\s+)?(tarjeta|efectivo|nequi|cash|credito|debito)`, String.raw`\bhoy|\bayer|\btoday|\byesterday`].join('|'));
const EDGE = new Set('me se le lo la el los las un una unos unas de del en por para con y que a al hoy ayer anoche antier anteayer gaste gastamos gasto pague pagamos compre compramos pedi fue fueron costo costaron vale sale son era tome comi i my the a an on in at for of and spent paid bought got was cost today yesterday tonight we thousand for some it mil lucas pesos cop bucks dollars dolares le preste preste anota anotar agrega agregar add'.split(' '));

/** Splits by "y", commas and points, then gives each amount the words around it. */
function pieces(text: string): { text: string; amt: number }[] {
  const all = amountsIn(text), out: { text: string; amt: number }[] = [];
  const cuts = [...text.matchAll(/[,;](?!\d)\s*|\.(?!\d)\s*|\s(?:y|e|and|luego|después|then|más|plus)\s/giu)].filter(m => !all.some(a => m.index >= a.at && m.index < a.end));
  const parts: { from: number; to: number }[] = []; let from = 0;
  for (const m of cuts) { parts.push({ from, to: m.index }); from = m.index + m[0].length; }
  parts.push({ from, to: text.length });
  let carry = '';
  for (const p of parts) {
    const mine = all.filter(a => a.at >= p.from && a.end <= p.to), said = text.slice(p.from, p.to).trim();
    if (!mine.length) {
      // "mitad y mitad" belongs to the one before; "pan y leche 12 mil" to the one that comes.
      const last = out[out.length - 1];
      if (last && SIDE.test(fold(said))) last.text += ', ' + said;
      // "18 mil en un tinto y una empanada": one purchase with two things.
      else if (last && !all.some(a => a.at > p.to)) last.text += text.slice(parts[parts.indexOf(p) - 1].to, p.to); else carry = carry ? `${carry} y ${said}` : said;
      continue;
    }
    // "taxi 12 mil almuerzo 20 mil": the words before each amount when it starts with words, after it when it doesn't.
    const lead = text.slice(p.from, mine[0].at).trim().length > 0;
    mine.forEach((a, i) => {
      const s = lead ? (i ? mine[i - 1].end : p.from) : a.at, e = lead ? (i === mine.length - 1 ? p.to : a.end) : (mine[i + 1]?.at ?? p.to);
      out.push({ text: ((i || !carry ? '' : carry + ' y ') + (text.slice(s, a.at) + ' ' + text.slice(a.end, e)).trim()).trim(), amt: a.value });
    });
    carry = '';
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The account someone named: "nequi", "la visa", "efectivo". */
function acctIn(d: Data, t: string): { id?: string; word?: string } {
  const words = (s: string) => fold(s).split(/[^\p{L}\d]+/u).filter(w => w.length > 2 && !/^(cuenta|tarjeta|card|account|ahorros|the)$/.test(w));
  const best = d.accounts.filter(a => !a.notMine).map(a => ({ a, hit: words(a.name).filter(w => new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'u').test(t)) })).filter(x => x.hit.length).sort((x, y) => y.hit.length - x.hit.length)[0];
  if (best) return { id: best.a.id, word: best.hit.join('|') };
  const cash = /\b(efectivo|cash)\b/.test(t) && d.accounts.find(a => a.type === 'cash');
  return cash ? { id: cash.id, word: 'efectivo|cash' } : {};
}
/** Someone you already share with, or a name after "con". */
function personIn(people: Person[], text: string): Person | undefined {
  const t = fold(text), known = people.find(p => new RegExp(`(?<!\\p{L})${fold(p.name).split(' ')[0].replace(/[^\p{L}\d]/gu, '')}(?!\\p{L})`, 'u').test(t));
  if (known) return known;
  const m = /(?:^|\s)(?:con|with|a|to|preste a)\s+(\p{Lu}\p{Ll}{2,})(?=[\s,.]|$)/u.exec(text);
  // "a Coke" is a drink, "le presté a Andrés" a person.
  if (m && /^\s*a\s/.test(m[0]) && !/\b(le|les|pague|preste|di|debo)\b/.test(t)) return;
  return m && !/^(Nequi|Daviplata|Visa|Mastercard|Efectivo|Bancolombia)$/.test(m[1]) ? { name: m[1] } : undefined;
}
/** The pocket you pay that folder from most often. */
export function usualPocket(d: Data, cat: string, sub: string): string {
  const n = new Map<string, number>(), on = new Set(livePockets(d).map(p => p.id));
  for (const e of d.expenses) if (e.cat === cat && on.has(e.p)) n.set(e.p, (n.get(e.p) ?? 0) + (sub && e.sub === sub ? 5 : 1));
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/** Your accounts, the one you pay with most (last 90 days) first. */
export function acctsByUse(d: Data, today: string): Account[] {
  const since = addDays(today, -90), n = new Map<string, [number, number]>();
  for (const e of d.expenses) if (!e.ruleId && e.date >= since && e.sub !== 'Balance adjustment') { const [k, ts] = n.get(e.a) ?? [0, 0]; n.set(e.a, [k + 1, Math.max(ts, e.ts)]); }
  const of = (a: Account) => n.get(a.id) ?? [0, 0];
  return d.accounts.filter(a => !a.notMine && !isInnerBox(d, a)).sort((a, b) => of(b)[0] - of(a)[0] || of(b)[1] - of(a)[1]);
}

export function readExpenses(d: Data, people: Person[], text: string, today: string): Draft[] {
  const every = fold(text), simple = !!d.settings.simple, list = pieces(text), only = list.length === 1;
  const usual = acctsByUse(d, today)[0]?.id ?? '';
  const wholeAcct = acctIn(d, fold(list[list.length - 1]?.text ?? ''));
  return list.map(({ text: said, amt }) => {
    const t = fold(said), who = simple ? undefined : personIn(people, said), acct = acctIn(d, t).id ? acctIn(d, t) : wholeAcct;
    const drop = new RegExp(`(?<!\\p{L})(${[who && fold(who.name).split(' ')[0], acct.word, 'nequi|efectivo|cash|tarjeta', 'lunes|martes|miercoles|jueves|viernes|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday'].filter(Boolean).join('|')})(?!\\p{L})`, 'gu');
    // What was bought: the first stretch of words, without the edges ("de almuerzo con Mateo" → "Almuerzo").
    let words = said.replace(/\blast (night|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/gi, '').split(/[,.]/)[0].split(/\s+/).filter(Boolean);
    const cut = words.findIndex((w, i) => i > 0 && /^(con|with|mitad|half|split|ella|el|él|he|she|they|owes|me)$/i.test(w)); if (cut > 0 && words.slice(0, cut).some(w => !EDGE.has(fold(w)))) words = words.slice(0, cut);
    // "Coke on school today", "cena en el centro": where it was isn't what it was, unless it's the name of a place.
    const where = words.findIndex((w, i) => i > 0 && /^(on|at|in|en)$/i.test(w) && /^\p{Ll}/u.test(words.slice(i + 1).find(x => !/^(el|la|los|las|un|una|the|my|a|mi)$/i.test(x)) ?? 'X') && words.slice(0, i).some(x => !EDGE.has(fold(x)))); if (where > 0) words = words.slice(0, where);
    words = words.filter(w => !(fold(w).replace(drop, '') === '' && fold(w)));
    const edge = (w?: string) => w !== undefined && (EDGE.has(fold(w)) || !/[\p{L}\d]/u.test(w));
    while (edge(words[0])) words.shift(); while (edge(words[words.length - 1])) words.pop();
    const name = cap(words.slice(0, 5).join(' ')), m = name ? matchName(d, name) : {}, way = (m.sure ?? m.choices)?.options.find(o => o.cat && o.cat !== UNCAT);
    const none: Fill = { p: '', a: usual, cat: '', sub: '', tags: [] }, fill = way ? usable(d, way, none) : none;
    const theirs = !!who && (THEY.test(t) || new RegExp(`(pago|invito|paid)\\s+${fold(who.name).split(' ')[0]}|${fold(who.name).split(' ')[0]}\\s+(lo\\s+)?(pago|invito|paid)`).test(t));
    return { ...fill, a: acct.id ?? usual, paid: !!acct.id, amt, name, date: dayIn(only ? every : t, today) === today ? dayIn(every, today) : dayIn(t, today), who, theirs, share: !who ? 'none' : ALL.test(t) ? 'all' : HALF.test(t) || theirs ? 'half' : 'none', sure: !!way && !!fill.cat };
  });
}

/** The same purchase under its name in the app's language: what you've filed under that name fills in the rest. */
export function renamed(d: Data, x: Draft, name: string): Draft {
  const m = matchName(d, name), way = (m.sure ?? m.choices)?.options.find(o => o.cat && o.cat !== UNCAT);
  return { ...x, ...(way ? { ...usable(d, way, x), a: x.a, sure: true } : {}), name: cap(name) };
}

/** The same answers the iPhone's shortcut gives, so it's saved by the same code (lib/shortcut.ts saveAnswers). */
export const draftAnswers = (x: Draft): Answers => ({
  amount: String(x.amt), name: x.name, cat: x.cat, sub: x.sub, pocket: x.p, acct: x.a, tags: x.tags, date: '+', day: x.date,
  ...(x.who && x.share !== 'none' ? { friend: `${x.who.friend ?? ''}|${x.who.name}`, payer: x.theirs ? 'them' : 'me', share: x.share } : {})
});
/** What it takes out of your money: half, nothing if they owe you all of it. */
export const myPart = (x: Draft) => (!x.who || x.share === 'none' ? x.amt : x.share === 'half' ? roundAmt(x.amt / 2) : x.theirs ? x.amt : 0);

/** Folder > subcategory, as the AI chooses from. In simple mode only folders. */
export const folderList = (d: Data) => d.cats.filter(k => k.name !== UNCAT).flatMap(k => (d.settings.simple || !k.subs.length ? [k.name] : k.subs.map(s => `${k.name} > ${s}`)));
export function withFolder(d: Data, x: Draft, folder: string): Draft {
  if (x.cat || !folderList(d).includes(folder)) return x;
  const [cat, sub = ''] = folder.split(' > ');
  return { ...x, cat, sub, p: x.p || (d.settings.simple ? '' : usualPocket(d, cat, sub)) };
}

/* ---------------- Questions ---------------- */
export const ASKS = ['left', 'spent', 'where', 'compare', 'afford', 'bills', 'goal', 'worth', 'owed', 'save', 'week', 'plan', 'chart', 'sim', 'chat'] as const;
export type Ask = typeof ASKS[number];
export type Period = 'today' | 'yesterday' | 'week' | 'month' | 'last' | 'year';
export interface About { kind: 'pocket' | 'cat' | 'sub' | 'name' | 'goal'; id: string; name: string }
export interface Route { ask: Ask | 'add'; about?: About; period?: Period; amount?: number; /** The chart that was drawn, so "and by week?" goes on with it. */ want?: Want; /** A "what if" sum (lib/sim.ts). */ sim?: Sim }

export function periodIn(text: string): Period | undefined {
  const t = fold(text);
  if (/\b(ayer|yesterday)\b/.test(t)) return 'yesterday';
  if (/\b(hoy|today)\b/.test(t)) return 'today';
  if (/(mes pasado|mes anterior|(last|previous) month)/.test(t)) return 'last';
  if (/\b(semana|week)\b/.test(t)) return 'week';
  if (/\b(este ano|en el ano|this year)\b/.test(t)) return 'year';
  if (/\b(mes|month)\b/.test(t)) return 'month';
}
/** What they're talking about: a pocket, a folder, something inside it, a goal or a name you've written before. */
export function aboutIn(d: Data, text: string): About | undefined {
  const t = ` ${fold(text).replace(/[^\p{L}\d]+/gu, ' ')} `, stem = (w: string) => w.replace(/(es|s)$/, '');
  const said = new Set(t.trim().split(' ').map(stem));
  const hit = (name: string) => { const w = fold(name).split(/[^\p{L}\d]+/u).filter(x => x.length > 2 && !/^(the|los|las|and|para|con)$/.test(x)).map(stem); const n = w.filter(x => said.has(x)).length; return w.length && n ? n / w.length + n : 0; };
  const best = <T,>(list: T[], names: (x: T) => string[]) => list.map(x => ({ x, n: Math.max(...names(x).map(hit)) })).filter(y => y.n > 0).sort((a, b) => b.n - a.n)[0];
  const tests: [About['kind'], { id: string; name: string }[]][] = [
    ['pocket', d.settings.simple ? [] : livePockets(d).map(p => ({ id: p.id, name: p.name }))], ['goal', d.goals.map(g => ({ id: g.id, name: g.name }))],
    ['cat', d.cats.map(k => ({ id: k.name, name: k.name }))], ['sub', d.cats.flatMap(k => k.subs.map(s => ({ id: `${k.name}|${s}`, name: s })))], ['name', learnedNames(d).slice(0, 300).map(l => ({ id: l.key, name: l.name }))]];
  let win: { kind: About['kind']; id: string; name: string; n: number } | undefined;
  for (const [kind, list] of tests) { const b = best(list, x => [x.name, tr(x.name)]); if (b && (!win || b.n > win.n)) win = { kind, id: b.x.id, name: b.x.name, n: b.n }; }
  return win && { kind: win.kind, id: win.id, name: win.name };
}

const RULES: [Ask, RegExp][] = [
  ['plan', /\b(un plan|a plan|plan (for|to)|plan (para|detallado)|mudar(me|nos)?|independizar|quiero (ahorrar|juntar|reunir|comprar|viajar|irme|ir a)|como hago para (comprar|juntar|irme|viajar)|move out|save up|i want to (buy|save|travel|move))\b/],
  ['owed', /\b(me deben?|le debo|debo|les debo|deudas? con|owes?|owed)\b/],
  ['compare', /(que el mes pasado|que la semana pasada|que antes|compar|than last (month|week)|vs\b)/],
  ['afford', /\b(me alcanza|alcanza para|puedo (comprar|pagar|darme)|can i (afford|buy)|afford|enough (money )?(for|to buy))\b/],
  ['bills', /(por pagar|falta pagar|gastos? fijos?|se vence|vencen|facturas?|recibos|(left|have|still) to pay|que (tengo que|debo) pagar|proximos? pagos?|\bbills?\b|\bdue\b)/],
  ['goal', /\b(metas?|objetivos?|goals?)\b/],
  ['week', /(mi semana|resumen|como voy|como fue la semana|my week|how am i doing)/],
  ['where', /(en que (se (me )?(esta |va )|me gast|gast|estoy gast)|donde (se va|gast)|en que mas|mas plata|where .*(go|spen)|spend(ing)? the most|on what|(mayores|principales|biggest|largest|top) (gastos|expenses|purchases|spending)|gastos mas (grandes|altos))/],
  ['left', /\b(me queda|nos queda|queda en|quedan?|puedo gastar|disponible|me sobra|(tengo|hay) para gastar|left|can i spend|safe to spend)\b/],
  ['save', /(como .*ahorr|ahorrar mas|gastar menos|recort|save more|i save|spend less|cut back)/],
  ['worth', /(patrimonio|net worth|cuanto (plata )?tengo|plata tengo|en total tengo|how much (money )?do i have)/],
  ['spent', /\b(gaste|gastado|gastamos|gasto|llevo|he pagado|spent|spend|spending)\b/]
];
/** A chart, in the words people ask for one. "Torta" is also a cake, so it only says the shape (lib/draw.ts). */
const DRAW = /\b(grafic\w*|charts?|graphs?|plot|dibuj\w*|draw|diagrama|visuali[sz]\w*|curva|en (barras|torta|lineas))\b/;
/** Said as done: whatever came before, this is an expense. */
const DID = /\b(gaste|gastamos|pague|pagamos|compre|compramos|me costo|anota|agrega|spent|paid|bought|add|log)\b/, ASIDE = /\b(quiero|quisiera|deberia|que hago|que puedo hacer|what do i do|got paid|me pagaron|want|should)\b/;
/** "How much should I save each month", about a goal. */
const SETASIDE = /\b(cuanto|cuanta|how much|que tanto)\b.*\b(ahorr\w*|guard\w*|junt\w*|apart\w*|sav(e|ing)|put aside|set aside)\b/;
/** The goal they name whole: "para ir al FEP". */
const goalIn = (d: Data, text: string) => { const t = ` ${fold(text).replace(/[^\p{L}\d]+/gu, ' ')} `, g = d.goals.find(x => x.name.trim() && t.includes(` ${fold(x.name).replace(/[^\p{L}\d]+/gu, ' ').trim()} `)); return g && { kind: 'goal' as const, id: g.id, name: g.name }; };

/** More than a plain expense, even with an amount in it ("me bajaron el sueldo a 4 millones, qué recorto"): for the assistant that thinks, which can write expenses down too, so when in doubt it goes there. */
export const needsThought = (q: string) => /[?¿]/.test(q) || /\b(que|como|si|cual|cuando|cuant[oa]s?|porque|pero|para|me|mi|mis|sueldo|salario|debo|deuda|plan|meta|ahorr\w*|inver\w*|quiero|puedo|what|how|if|when|why|but|my|me|i'm|salary|owe|debt|goal|sav\w*|invest\w*|want|can|should)\b/.test(fold(q));

/** Goes on with what was just said: "no, fueron 60", "y otros 20 en taxi", "ponlo con la Visa". */
export const goesOnWith = (q: string) => /^[\s¿¡]*(no|si|y|o|pero|mejor|tambien|otr[oa]s?|eso|es[ea]|er[ao]n?|fue(ron)?|son|pon\w*|cambi\w*|quit\w*|borr\w*|sum\w*|agreg\w*|corrig\w*|and|or|but|yes|also|another|that|it|make|change|remove|delete|add|put)\b/.test(fold(q));

/** Understands it alone when it's plain; undefined when the AI should say what they meant. `was`: what was asked before ("¿y el mes pasado?"). */
export function route(d: Data, text: string, was?: Route, today = todayISO()): Route | undefined {
  const t = fold(text), money = amountsIn(text), period = periodIn(text), amount = money[0]?.value, named = goalIn(d, text);
  const ask = RULES.find(([, r]) => r.test(t))?.[0], asks = /[?¿]/.test(text) || /^[\s¿¡]*(cuanto|cuanta|cual|que|quien|como|donde|puedo|how|what|who|where|can|when)\b/.test(t);
  if (amount && !asks && DID.test(t) && !ASIDE.test(t)) return { ask: 'add' };
  if (DRAW.test(t)) return { ask: 'chart', about: aboutIn(d, text), period, want: was?.want && /^[\s¿¡]*(y|and|ahora|now)\b/.test(t) ? was.want : undefined };
  // A goal they already have is not a new plan.
  if (d.goals.length && (named ? ask === 'plan' || ask === 'save' || !ask : SETASIDE.test(t) && (ask !== 'plan' || aboutIn(d, text)?.kind === 'goal')) && !(amount && !asks)) { const g = named ?? [aboutIn(d, text), was?.about].find(a => a?.kind === 'goal'); return { ask: 'goal', about: g, period, amount }; }
  // "What did I spend from January to March?": the chart of those months answers it.
  if ((ask === 'spent' || ask === 'where' || /\b(voy a gastar|vamos a gastar|gastare|will i spend|going to spend)\b/.test(t))) { const ms = rangeIn(text, today); if (ms && (!period || ms.to > today.slice(0, 7))) return { ask: 'chart', about: aboutIn(d, text), period }; }
  if (amount && !asks && ask !== 'plan' && ask !== 'afford' && !/\b(quiero|quisiera|deberia|meta|que hago|que puedo hacer|subieron|aumentaron|ofrecieron|what do i do|raised|offered|got paid|got a raise|recibi|me pagaron|me consignaron|want|should)\b/.test(t)) return { ask: 'add' };
  if (/^[\s¿¡]*(y|and|que tal|what about)\b/.test(t) && was && was.ask !== 'add' && !ask && (period || amount || aboutIn(d, text))) return { ...was, ...(period ? { period } : {}), ...(aboutIn(d, text) ? { about: aboutIn(d, text) } : {}), ...(amount ? { amount } : {}) };
  if (!ask) { const a = asks ? aboutIn(d, text) : undefined; return a?.kind === 'goal' ? { ask: 'goal', about: a } : a && period ? { ask: 'spent', about: a, period } : undefined; }
  const about = ask === 'plan' ? undefined : aboutIn(d, text);
  return { ask: ask === 'spent' && about?.kind === 'goal' ? 'goal' : ask, about, period, amount };
}

/* ---------------- Answers ---------------- */
export interface Go { label: string; tab?: 'budget' | 'accounts' | 'calendar' | 'insights' | 'social'; page?: string; sheet?: { name: string; id?: string }; say?: string; goal?: { name: string; target: number; months: number } }
export interface Answer {
  ask: Ask; /** The number, and the few words over it. */ big?: string; over?: string; line: string; bad?: boolean;
  /** Bars drawn by the app, with their own amounts. */ bars?: { name: string; value: number; was?: number; lit?: boolean }[]; days?: { name: string; value: number; lit: boolean }[];
  chart?: Drawing; want?: Want; /** The same in whole sentences, for the AI to read. */ facts?: string[];
  rows?: { name: string; value: string; sub?: string }[]; /** Month by month, behind a button. */ every?: { name: string; value: string; sub?: string }[]; steps?: { name: string; value: string; at: string }[];
  /** The expenses it came from. */ ids?: string[]; go?: Go[]; /** Ready to tap: what to ask next, or an answer to its question. */ tips?: string[];
}

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
/** What Home says you can spend, in whichever way Home is counting. */
export function leftNow(d: Data, c: Ctx) {
  if (d.settings.simple) {
    const spent = spentIn(d, c.month), lim = d.settings.limit ? limitState(spent, d.settings.limit) : null;
    return { month: lim?.left, spent, daysLeft: daysTo(c) };
  }
  if (homeMode(d, c) !== 'pockets') { const v = freeView(d, c); return { today: v.today.left, week: v.week.left, month: v.left, daysLeft: v.daysLeft }; }
  const all = liveStats(d, c);
  return { today: sum(all.map(p => dayStats(d, p.id, c, p).left)), week: sum(all.map(p => weekShare(d, p.id, c, p).left)), month: sum(all.map(p => monthAhead(d, p.id, c).left)), daysLeft: daysTo(c) };
}
const daysTo = (c: Ctx) => new Date(Number(c.month.slice(0, 4)), Number(c.month.slice(5)), 0).getDate() - Number(c.today.slice(8)) + 1;
const span = (p: Period, c: Ctx): [string, string, string] => p === 'today' ? [c.today, c.today, 'today'] : p === 'yesterday' ? [addDays(c.today, -1), addDays(c.today, -1), 'yesterday'] : p === 'week' ? [weekStart(c.today), c.today, 'this week']
  : p === 'year' ? [c.today.slice(0, 4) + '-01-01', c.today, 'this year'] : p === 'last' ? [prevMonthKey(c.month) + '-01', prevMonthKey(c.month) + '-31', `in ${monthName(prevMonthKey(c.month))}`] : [c.month + '-01', c.month + '-31', `in ${monthName(c.month)}`];
export const isAbout = (a: About | undefined) => (e: Expense) => !a || (a.kind === 'pocket' ? e.p === a.id : a.kind === 'cat' ? catOf(e)[0] === a.id : a.kind === 'sub' ? catOf(e).join('|') === a.id : a.kind === 'name' ? fold(e.note).includes(fold(a.name)) : false);

/** What you have left over in a normal month: your income less the average of the last months you wrote down. Undefined with nothing to go by. */
export function monthlyRoom(d: Data, c: Ctx): number | undefined {
  const income = monthSummary(d, c).base, spent: number[] = [];
  for (let m = prevMonthKey(c.month), i = 0; i < 3; i++, m = prevMonthKey(m)) { const s = sum(monthExpenses(d, ctxAt(m + '-15')).map(e => e.amt)); if (s > 0) spent.push(s); }
  return income > 0 && spent.length ? income - sum(spent) / spent.length : undefined;
}
/** Folders above what's normal for you by this day. */
const above = (d: Data, c: Ctx) => catPie(d, c, 'month').rows.map(r => ({ ...r, extra: offUsual(r) ?? 0 })).filter(r => r.extra > 0).sort((a, b) => b.extra - a.extra);

export function answer(d: Data, r: Route, people: { name: string; net: number }[], today: string): Answer {
  const c = ctxAt(today), left = leftNow(d, c), base = { ask: r.ask as Ask }, say = (s: string) => tr(s);
  const thing = r.about ? tr(r.about.name) : '';
  switch (r.ask) {
    case 'left': {
      const p = r.about?.kind === 'pocket' ? allStats(d, c).find(x => x.id === r.about!.id) : undefined;
      if (p) return { ...base, over: say(`Left in ${thing}`), big: fmt(p.left), bad: p.left < 0, line: say(p.left < 0 ? 'You already went over what this pocket had.' : `You've spent ${fmt(p.spent)} of ${fmt(p.budget)}.`), bars: [{ name: say('Spent'), value: p.spent }, { name: say('Left'), value: Math.max(0, p.left), lit: true }], go: [{ label: say('Open the pocket'), sheet: { name: 'pocket', id: p.id } }], tips: [say(`What did I spend in ${thing}?`)] };
      if (left.month === undefined) return { ...base, over: say(`Spent in ${monthName(c.month)}`), big: fmt(left.spent ?? 0), line: say('With a limit for the month I can tell you what is left.'), go: [{ label: say('Set a limit'), sheet: { name: 'limit' } }] };
      const when = left.today === undefined ? 'month' : r.period === 'week' ? 'week' : r.period === 'month' ? 'month' : 'today', v = left[when]!;
      const perDay = left.month / Math.max(1, left.daysLeft);
      return { ...base, over: say(when === 'today' ? 'Left for today' : when === 'week' ? 'Left for this week' : 'Left for this month'), big: fmt(v), bad: v < 0, line: say(v < 0 ? 'You went over. Tomorrow starts with a bit less.' : when === 'month' ? `That's about ${fmt(roundAmt(perDay))} a day until the month ends.` : `And ${fmt(left.month)} for the rest of the month.`),
        ...(when !== 'month' && left.week !== undefined ? { rows: [{ name: say('This week'), value: fmt(left.week) }, { name: say('This month'), value: fmt(left.month) }] } : {}), tips: [say('Where is my money going?'), say("What's left to pay?")] };
    }
    case 'spent': {
      const about = r.about?.kind === 'goal' ? undefined : r.about, p = r.period ?? 'month', [a, b, when] = span(p, c);
      const list = myExpenses(d).filter(e => counted(e) && e.date >= a && e.date <= b && isAbout(about)(e)).sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts), total = sum(list.map(e => e.amt));
      const top = [...list].sort((x, y) => y.amt - x.amt)[0];
      return { ...base, over: say(about ? `${thing}, ${when}` : `Spent ${when}`), big: fmt(total), ids: list.map(e => e.id), line: !list.length ? say("You haven't written anything there.") : list.length === 1 ? say('It was a single purchase.') : say(`${list.length} purchases. The biggest was ${top.note || tr(catOf(top)[0])}: ${fmt(top.amt)}.`),
        tips: [say('And last month?'), say('Where is my money going?')] };
    }
    case 'where': {
      const rows = catPie(d, c, r.period === 'week' ? 'week' : r.period === 'year' ? 'year' : 'month').rows, total = sum(rows.map(x => x.sum)), top = rows[0];
      if (!top) return { ...base, line: say("You haven't written any expenses yet."), go: [] };
      return { ...base, over: say('What takes the most'), big: tr(top.name), line: say(`It's ${Math.round((top.sum / total) * 100)}% of what you've spent: ${fmt(top.sum)} of ${fmt(total)}.`), bars: rows.slice(0, 5).map((x, i) => ({ name: tr(x.name), value: x.sum, lit: !i })), go: [{ label: say('See it in Insights'), tab: 'insights' }], tips: [say('How can I save more?')] };
    }
    case 'compare': {
      const prev = prevMonthKey(c.month), cut = addMonthsISO(c.today, -1), pick = isAbout(r.about), mine = myExpenses(d).filter(e => counted(e) && pick(e));
      const now = sum(mine.filter(e => e.date >= c.month + '-01' && e.date <= c.today).map(e => e.amt)), was = sum(mine.filter(e => e.date >= prev + '-01' && e.date <= cut).map(e => e.amt)), diff = now - was;
      if (!was) return { ...base, over: say(`Spent in ${monthName(c.month)}`), big: fmt(now), line: say('Last month has nothing written down to compare with.') };
      return { ...base, over: say(diff > 0 ? 'More than last month' : 'Less than last month'), big: fmt(Math.abs(diff)), bad: diff > 0, line: say('Counting up to the same day of the month.'), bars: [{ name: cap(monthName(c.month)), value: now, lit: true }, { name: cap(monthName(prev)), value: was }], tips: [say('Where is my money going?')] };
    }
    case 'afford': {
      if (!r.amount) return { ...base, line: say('How much does it cost?') };
      if (left.month === undefined) return { ...base, line: say('With a limit for the month I can tell you what is left.'), go: [{ label: say('Set a limit'), sheet: { name: 'limit' } }] };
      const after = left.month - r.amount, due = d.settings.simple ? 0 : monthFixed(d, c).left, perDay = after / Math.max(1, left.daysLeft), ok = after >= 0;
      return { ...base, over: say(!ok ? 'Not this month' : r.amount <= (left.week ?? left.month) ? 'Yes, it fits' : 'Yes, but it gets tight'), big: fmt(ok ? after : -after), bad: !ok, line: say(ok ? `That's what you'd have left this month: about ${fmt(roundAmt(perDay))} a day.` : "That's how much you'd be short this month."),
        bars: [{ name: say('Left this month'), value: Math.max(0, left.month), lit: true }, { name: say('What it costs'), value: r.amount }], ...(due > 0 ? { rows: [{ name: say('Still to pay this month'), value: fmt(due) }] } : {}), tips: ok ? [say("What's left to pay?")] : [say(`I want to save ${fmt(r.amount)}`)] };
    }
    case 'bills': {
      const f = monthFixed(d, c);
      if (!f.due.length) return { ...base, line: say('Nothing left to pay this month.'), go: [{ label: say('See the calendar'), tab: 'calendar' }] };
      return { ...base, over: say('Left to pay this month'), big: fmt(f.left), line: say(f.due.length === 1 ? 'It is only one payment.' : `They are ${f.due.length} payments. First comes ${f.due[0].name}.`), rows: f.due.slice(0, 6).map(b => ({ name: b.name, value: fmt(roundAmt(approxLocal(d, b, c.month))), sub: b.inDays < 0 ? say(`Overdue ${shortDate(b.due)}`) : shortDate(b.due) })), go: [{ label: say('See the calendar'), tab: 'calendar' }] };
    }
    case 'goal': {
      const g = d.goals.find(x => r.about?.kind === 'goal' && x.id === r.about.id) ?? [...d.goals].sort((a, b) => b.saved / b.target - a.saved / a.target)[0];
      if (!g) return { ...base, line: say("You don't have goals yet. Tell me what you want and I'll make the plan."), tips: [say('I want to save for a trip')] };
      const miss = Math.max(0, g.target - g.saved);
      return { ...base, over: g.name, big: `${Math.min(100, Math.floor((g.saved / Math.max(1, g.target)) * 100))}%`, line: say(miss ? `You have ${fmt(g.saved)} of ${fmt(g.target)}. ${fmt(miss)} to go.` : 'You made it. All of it is saved.'), bars: [{ name: say('Saved'), value: g.saved, lit: true }, { name: say('To go'), value: miss }], go: [{ label: say('Open the goal'), sheet: { name: 'goal', id: g.id } }] };
    }
    case 'worth': { const n = netWorth(d); return { ...base, over: say('Net worth'), big: fmt(n.assets - n.debts), line: say(`You have ${fmt(n.accounts)} and you owe ${fmt(n.debts)}.`), bars: [{ name: say('What you have'), value: n.accounts, lit: true }, ...(n.others > 0.004 ? [{ name: say('Investments and more'), value: n.others }] : []), { name: say('What you owe'), value: n.debts }], go: [{ label: say('See your accounts'), tab: 'accounts' }] }; }
    case 'owed': {
      const on = people.filter(p => Math.abs(p.net) > 0.004), net = sum(on.map(p => p.net));
      if (!on.length) return { ...base, line: say('You are even with everyone.'), go: [{ label: say('See your friends'), tab: 'social' }] };
      return { ...base, over: say(net >= 0 ? 'They owe you, in total' : 'You owe, in total'), big: fmt(Math.abs(net)), bad: net < 0, line: say(on.length === 1 ? 'It is with one person.' : `It is with ${on.length} people.`), rows: on.slice(0, 6).map(p => ({ name: p.name, value: fmt(Math.abs(p.net)), sub: say(p.net > 0 ? 'owes you' : 'you owe') })), go: [{ label: say('See your friends'), tab: 'social' }] };
    }
    case 'save': {
      const up = above(d, c), extra = sum(up.map(x => x.extra)), rows = catPie(d, c, 'month').rows;
      if (up.length) return { ...base, over: say('Above what is normal for you'), big: fmt(roundAmt(extra)), line: say(up.length === 1 ? `It's all in ${tr(up[0].name)}. Going back to normal there is enough.` : `Start with ${tr(up[0].name)}: it's where you went up the most.`), bars: up.slice(0, 4).map((x, i) => ({ name: tr(x.name), value: roundAmt(x.extra), lit: !i })), tips: [say('I want to save for a trip')] };
      if (!rows.length) return { ...base, line: say('Write down your expenses for a few weeks and I will tell you where to cut.') };
      return { ...base, over: say('10% less of your top three'), big: fmt(roundAmt(sum(rows.slice(0, 3).map(x => x.sum)) * 0.1)), line: say("You're spending as usual, so the easy cut is a little from each."), bars: rows.slice(0, 3).map((x, i) => ({ name: tr(x.name), value: roundAmt(x.sum * 0.1), lit: !i })), tips: [say('I want to save for a trip')] };
    }
    case 'week': return weekStory(d, today);
    default: return { ...base, line: say("I didn't get that one. I can tell you what's left, where your money goes, or write down an expense."), tips: STARTERS.slice(0, 3).map(tr) };
  }
}

export const STARTERS = ['How much do I have left today?', 'Where is my money going?', "What's left to pay?", 'How was my week?', 'How can I save more?'];

/** Your week in one look, also read out loud on the Plus page. */
export function weekStory(d: Data, today: string): Answer {
  const c = ctxAt(today), from = weekStart(today), mine = myExpenses(d).filter(counted), pick = (a: string, b: string) => mine.filter(e => e.date >= a && e.date <= b);
  const now = pick(from, today), was = pick(addDays(from, -7), addDays(today, -7)), total = sum(now.map(e => e.amt)), before = sum(was.map(e => e.amt)), top = catPie(d, c, 'week').rows[0];
  const day = (k: string) => new Date(k + 'T12:00').toLocaleDateString(tr('Today') === 'Hoy' ? 'es-CO' : 'en-US', { weekday: 'narrow' }).toUpperCase();
  const days = Array.from({ length: 7 }, (_, i) => { const k = addDays(from, i); return { name: day(k), value: sum(now.filter(e => e.date === k).map(e => e.amt)), lit: k === today }; });
  if (!now.length) return { ask: 'week', over: tr('Your week'), line: tr("You haven't written anything this week."), days };
  const diff = total - before, first = !before ? 'It is your first week with something to compare from now on.' : Math.abs(diff) < before * 0.05 ? 'About the same as last week by this day.' : diff > 0 ? `${fmt(diff)} more than last week by this day.` : `${fmt(-diff)} less than last week by this day.`;
  return { ask: 'week', over: tr('Spent this week'), big: fmt(total), line: tr(first) + (top ? ' ' + tr(`Most of it went to ${tr(top.name)}: ${fmt(top.sum)}.`) : ''), days, ids: now.sort((a, b) => b.ts - a.ts).map(e => e.id), tips: [tr('How can I save more?')] };
}

/* ---------------- A plan, step by step ---------------- */
/** `goal`: it's about a goal they already have, so there's nothing to create. */
export interface Plan { name: string; cost?: number; months?: number; goal?: string }
const MONTHS = ['enero|january', 'febrero|february', 'marzo|march', 'abril|april', 'mayo|may', 'junio|june', 'julio|july', 'agosto|august', 'septiembre|setiembre|september', 'octubre|october', 'noviembre|november', 'diciembre|december'];
const COUNT = `(\\d+|(?<=\\bin )an?|${WORD})`;
/** "6 meses", "un año y medio" → how many months long. */
export function lengthIn(text: string): number | undefined {
  const t = fold(text), n = (w: string) => Number(w) || WORDS[w] || 1;
  const a = new RegExp(`\\b${COUNT}\\s+(ano|anos|year|years)\\b(\\s+(y medio|and a half))?`).exec(t); if (a) return n(a[1]) * 12 + (a[3] ? 6 : 0);
  const m = new RegExp(`\\b${COUNT}\\s+(mes|meses|month|months)\\b`).exec(t); if (m) return n(m[1]);
}
/** "en 6 meses", "en un año", "para junio", "en 2028" → months from now. */
export function monthsIn(text: string, today: string): number | undefined {
  const t = fold(text), long = lengthIn(text); if (long) return long;
  const y = /\b(20\d\d)\b/.exec(t), [ny, nm] = today.split('-').map(Number), k = MONTHS.findIndex(x => new RegExp(`\\b(${x})\\b`).test(t));
  if (/(proximo ano|otro ano|next year)/.test(t)) return 12 + (k < 0 ? 0 : k + 1 - nm);
  if (k < 0 && !y) return;
  const year = y ? Number(y[1]) : k + 1 > nm ? ny : ny + 1, left = (year - ny) * 12 + (k < 0 ? 1 : k + 1) - nm;
  return left > 0 ? left : undefined;
}
/** Which months they name: "de enero a marzo", "until March", "last 3 months", "el próximo mes". The next time they come when it's about what will happen, the last time they came when it isn't. */
export function rangeIn(text: string, today: string): { from: string; to: string } | undefined {
  const t = fold(text), now = today.slice(0, 7), add = (m: string, n: number) => monthKey(addMonthsISO(m + '-01', n)), will = /\b(will|would|going to|next|coming|va|van|voy|sera|seran|vera|veran|proxim[oa]s?|siguientes?|que vienen?|futuro|forecast|predict\w*|proyec\w*|gastare|ganare|tendre)\b/.test(t);
  const many = new RegExp(`\\b(ultim[oa]s|last|past|proximos|siguientes|next|coming)\\s+(\\d+|${WORD})\\s+(?:meses|months)\\b`).exec(t) ?? undefined;
  if (many) { const n = Math.min(24, Math.max(1, Math.round(Number(many[2]) || WORDS[many[2]] || 1))); return /^(ultim|last|past)/.test(many[1]) ? { from: add(now, 1 - n), to: now } : { from: add(now, 1), to: add(now, n) }; }
  if (/(proximo mes|otro mes|mes que viene|next month)/.test(t)) return { from: add(now, 1), to: add(now, 1) };
  if (/(mes pasado|mes anterior|(last|previous) month)/.test(t)) return { from: add(now, -1), to: add(now, -1) };
  if (/(este mes|this month)/.test(t)) return { from: now, to: now };
  const y = /\b(20\d\d)\b/.exec(t)?.[1], this_ = /\b(este ano|en el ano|this year)\b/.test(t), next = /(proximo ano|otro ano|ano que viene|next year)/.test(t);
  // "may" is also a verb.
  const said = [...t.matchAll(new RegExp(`\\b(${MONTHS.join('|')})\\b`, 'g'))].filter(m => m[1] !== 'may' || /\b(in|from|to|of|by|until|till|since|and|last|next)\s+$/.test(t.slice(0, m.index))).map(m => MONTHS.findIndex(x => x.split('|').includes(m[1])) + 1);
  const key = (yy: number | string, m: number) => `${yy}-${String(m).padStart(2, '0')}`, year = Number(y ?? today.slice(0, 4)) + (next ? 1 : 0);
  if (!said.length) return this_ ? { from: key(year, 1), to: will ? key(year, 12) : now } : y || next ? { from: key(year, 1), to: key(year, 12) < now || will || next || String(year) > today.slice(0, 4) ? key(year, 12) : now } : undefined;
  const near = (m: number, ahead: boolean) => { const k = key(year, m); return y || next ? k : ahead ? (k >= now ? k : key(year + 1, m)) : k <= now ? k : key(year - 1, m); };
  if (said.length === 1) {
    if (/\b(desde|since)\b/.test(t)) return { from: near(said[0], false), to: now };
    if (/\b(hasta|until|till|up to|by|para)\b/.test(t)) return { from: now, to: near(said[0], true) };
    const k = near(said[0], will); return { from: k, to: k };
  }
  const to = near(said[said.length - 1], will), a = key(to.slice(0, 4), said[0]);
  return { from: a <= to ? a : key(Number(to.slice(0, 4)) - 1, said[0]), to };
}
/** Only an answer to what the plan asked ("unos 6 millones", "by July"): with anything else in it, it's another matter. */
export function bareReply(text: string, plan: string): boolean {
  const t = fold(amountsIn(text).reduceRight((s, a) => s.slice(0, a.at) + s.slice(a.end), text)), ok = new Set(('un una unos unas el la los las de del en para por a al como mas o menos creo que seria serian son es cuesta cuestan vale necesito con y eso pues tal vez quiza casi hasta antes mes meses ano anos proximo otro que viene tener lista listo plata pesos dolares cop mil millones millon about around like maybe i think need it its is would be costs cost the an in by for on to of or so before until month months year years next this from now money pesos dollars have ready yes si ' + fold(plan) + ' ' + Object.keys(WORDS).join(' ') + ' ' + MONTHS.join(' ').replace(/\|/g, ' ')).split(/[^\p{L}]+/u));
  return t.split(/[^\p{L}]+/u).every(w => !w || ok.has(w));
}
/** What it's for, out of the sentence: "quiero mudarme en junio" → "Mudarme". */
export function planName(said: string): string {
  const text = amountsIn(said).reduceRight((s, a) => s.slice(0, a.at) + s.slice(a.end), said).replace(/[,;]?\s*(hagamos|hazme|haz|ayudame a hacer|necesito|make me|let's make)\s+(un|a)\s+plan\b(?!\s*(para|for))/i, ''), t = text.replace(/[¿?¡!.]/g, '').replace(/^.*?\b(quiero|quisiera|para|want to|for)\b\s*/i, '').replace(/^(que\s+)?(ahorrar|juntar|reunir|save( up)?)\b\s*(de\s+)?(para|for)?\s*/i, '');
  const cut = t.split(/\s(?:en|para|por|de|antes|in|by|for)\s+(?=\d|\$|un\b|una\b|a\b|el\b|el pr|enero|febrero|marzo|abril|mayo|junio|julio|agosto|sept|octubre|nov|dic|jan|feb|mar|apr|jun|jul|aug|oct|dec|next)/i)[0].replace(/^(el|la|un|una|mi|a|the|my)\s+/i, '').trim();
  return /\p{L}{3}/u.test(cut) && !/^\W*\d/.test(cut) ? cap(cut.split(/\s+/).slice(0, 5).join(' ')) : tr('My plan');
}
export const startPlan = (text: string, today: string): Plan => ({ name: planName(text), cost: amountsIn(text)[0]?.value, months: monthsIn(text, today) });
/** The next thing the plan needs, or the plan itself. */
export function planAnswer(d: Data, p: Plan, today: string): Answer {
  const base = { ask: 'plan' as const }, c = ctxAt(today);
  if (!p.cost) return { ...base, over: p.name, line: tr('How much money do you need to have ready? A rough number works.') };
  if (!p.months) return { ...base, over: p.name, line: tr('And by when?'), tips: ['In 3 months', 'In 6 months', 'In 1 year', 'In 2 years'].map(tr) };
  const each = roundAmt(p.cost / p.months), room = monthlyRoom(d, c), miss = room === undefined ? 0 : each - Math.max(0, room), up = above(d, c)[0];
  const marks = p.months < 4 ? Array.from({ length: p.months }, (_, i) => i + 1) : [1, Math.round(p.months / 3), Math.round((p.months * 2) / 3), p.months];
  const at = (k: number) => cap(monthName(monthKey(addMonthsISO(today, k)))) + (p.months! > 11 ? ' ' + addMonthsISO(today, k).slice(0, 4) : '');
  return { ...base, over: (p.goal ? p.name + ' · ' : '') + tr('What to set aside each month'), big: fmt(each), bad: miss > 0,
    line: room === undefined ? tr('With a couple of months written down I can tell you if it fits.') : miss <= 0 ? tr(`It fits: in a normal month you have about ${fmt(roundAmt(room))} left over.`) : tr(`In a normal month you have about ${fmt(roundAmt(Math.max(0, room)))} left over, so you're ${fmt(roundAmt(miss))} short each month.`),
    steps: [...new Set(marks)].map(k => ({ at: at(k), name: k === p.months ? p.name : tr('Saved by then'), value: fmt(k === p.months ? p.cost! : roundAmt(each * k)) })),
    ...(miss > 0 && up ? { rows: [{ name: tr(`Go back to normal in ${tr(up.name)}`), value: fmt(roundAmt(up.extra)), sub: tr('this month') }] } : {}),
    go: [p.goal ? { label: tr('Open the goal'), sheet: { name: 'goal', id: p.goal } } : { label: tr('Create the goal'), goal: { name: p.name, target: p.cost, months: p.months } }], tips: miss > 0 ? [tr('With twice the time'), tr('How can I save more?')] : [] };
}

/** An answer in one line, for the AI to follow the thread. */
export const answerFacts = (a: Answer) => [a.over, a.big, a.line].filter(Boolean).join(': ');

/* ---------------- Checking what the AI wrote ---------------- */
/** True when every number in what the AI wrote was in the facts or in what the person said. */
export function onlyKnown(reply: string, known: string): boolean {
  const nums = (s: string) => [...s.matchAll(/\d[\d.,]*/g)].map(m => m[0].replace(/[.,]$/, '').replace(/[.,]00$/, '').replace(/\D/g, '').replace(/^0+/, '')), have = new Set(nums(known));
  return nums(reply).every(n => (n.length < 2 && !/\d\s*(mil|lucas|millon|%|k\b)/i.test(fold(reply))) || have.has(n));
}
/** What it wrote without the sentences that bring a number of their own. */
export const keepKnown = (reply: string, known: string) => reply.split(/(?<=[.!?…])\s+(?=[\p{Lu}¿¡"“])/u).filter(x => onlyKnown(x, known)).join(' ');
