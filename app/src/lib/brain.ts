// The phone's own AI (POCKETS Plus): Apple's, free, private and without internet. It writes down expenses, and answers the plain
// questions when the assistant that thinks (lib/agent.ts) is off, out of reach or not allowed. The app works without either:
// lib/ask.ts understands the plain ones by itself.
import { fold, folderList, keepKnown, langOf, onlyKnown, readExpenses, renamed, withFolder, type Draft } from './ask';
import { WHATS, type What } from './draw';
import { getLang } from './i18n';
import { phone, phoneFacts } from './native';
import type { Person } from './shortcut';
import { rightDates, type Brief } from './think';
import type { Data } from './types';

/** Where the assistant that thinks is (lib/agent.ts). Empty: turned off, and nothing leaves the phone. The real one will be PUSH_URL + '/ai' (docs/pc-todo.md 5). */
export const AGENT: string = import.meta.env.VITE_AGENT ?? '';

type Shape = Record<string, unknown>;
interface Mind { ready(): Promise<boolean>; fill(rules: string, text: string, shape: Shape): Promise<string>; write(rules: string, text: string, on: (soFar: string) => void): Promise<string> }

const apple: Mind = {
  // Asked each time: it may have finished downloading, or been turned on in Settings.
  ready: async () => !!phoneFacts?.ai && await phone<string>('aiState') === 'ready',
  fill: (rules, text, shape) => phone<string>('ai', { rules, text, shape }),
  write: async (rules, text, on) => {
    const id = Math.random().toString(36).slice(2), hear = (e: Event) => { const x = (e as CustomEvent<{ id: string; text: string }>).detail; if (x.id === id) on(x.text); };
    addEventListener('pocketsWrote', hear);
    try { return await phone<string>('ai', { rules, text, id }); } finally { removeEventListener('pocketsWrote', hear); }
  }
};
/** Pretends to be the AI while developing: `window.__ai = { fill, write }`. */
const fake = () => { const f = (globalThis as unknown as { __ai?: Mind }).__ai; return f?.fill ? f : undefined; };
const mind = async () => { if (import.meta.env.DEV && fake()) return fake(); if (await apple.ready().catch(() => false)) return apple; };

/** Is there an assistant here at all? Only in the iPhone app (or with `window.__ai` while developing). */
export const hasAssistant = () => !!AGENT || !!phoneFacts?.ai || (import.meta.env.DEV && typeof window !== 'undefined' && '__ai' in window);
export const warmUp = () => { if (phoneFacts?.ai) phone('aiWarm').catch(() => {}); };

const seen = new Map<string, string>();
/** Which of your folders a purchase goes in, or '' without an AI. */
export async function folderFor(name: string, folders: string[]): Promise<string> {
  const key = fold(name) + folders.length; if (!name || !folders.length) return '';
  if (!seen.has(key)) {
    const m = await mind(); if (!m) return '';
    const pick = async (said: string) => seen.set(key, JSON.parse(await m.fill('You sort purchases in a budget app. Pick the folder where this purchase belongs. The name can be in Spanish or English.', said, { type: 'object', required: ['folder'], properties: { folder: { enum: folders } } })).folder);
    // Apple's filter refuses some words alone ("Coke"): said as something from a store, it goes through.
    try { await pick(name); } catch { try { await pick(`A drink or a thing called "${name}", bought at a store`); } catch { return ''; } }
  }
  return seen.get(key) ?? '';
}

/** Said in the other language? People can write or talk in Spanish or English whatever the app is in. */
export const foreign = (text: string) => { const l = langOf(text); return !!l && l !== getLang(); };
/** The same in the app's language, or as it came when there's no AI or it changed a number. */
export async function inMine(text: string, purchase = false): Promise<string> {
  const m = await mind(); if (!m) return text;
  const es = getLang() === 'es', rules = purchase
    ? es ? 'Traduce al español el nombre de esta compra, con las palabras de siempre y bien escrito. Deja igual las marcas, los lugares y los nombres de personas.' : 'Translate the name of this purchase to English. Keep brands, places and names of people as they are.'
    : es ? 'Traduce este mensaje al español, tal cual, hablando de "tú". No lo contestes. Deja las cifras igual.' : "Translate this message to English, as it is. Don't answer it. Keep the amounts the same.";
  try {
    const said = String(JSON.parse(await m.fill(rules, text, { type: 'object', required: ['translation'], properties: { translation: { type: 'string' } } })).translation).trim();
    return said && onlyKnown(said, text) && said.length < text.length * 3 + 12 ? said : text;
  } catch { return text; }
}

/** What a message can want, one line each, and a few examples: with them a small model gets most of them right (docs/plus.md). */
const WANTS = { add: 'record: they already bought, paid or lent something', left: 'left: how much they can still spend', spent: 'spent: how much they spent on something', where: 'where: on what their money goes', compare: 'compare: more or less than before', afford: 'afford: if they can buy or do something', bills: 'bills: payments they still have to make', goal: 'goal: a savings goal they already have', worth: 'total: all the money they have', owed: 'debts: who owes money to whom', save: 'save: how to spend less', plan: 'plan: something big they want to do later', chart: 'chart: draw a graph', advice: 'advice: what to do, or if they are doing well', hello: 'hello: a greeting or a thank you', other: 'other: not about their money' };
export type Wants = keyof typeof WANTS;
const LIKE = `"café 8 mil" → record
"ayer pagué el agua 90 mil" → record
"qué pagos me faltan" → bills
"who owes me" → debts
"cuánto he gastado en ropa" → spent
"cómo gasto menos" → save
"how much a month for my trip by June" → goal
"quiero comprar moto el otro año" → plan
"me bajaron el sueldo, qué hago" → advice
"how am I doing?" → advice
"cuéntame un chiste" → other
"who won the game" → other`;
/** What they want, when the plain rules couldn't tell. Never an expense without an amount: that's the caller's to check. */
export async function understand(text: string, goals: string[]): Promise<Wants | undefined> {
  const m = await mind(); if (!m) return;
  try {
    const got = JSON.parse(await m.fill(`People write to their budget app, in Spanish or English. Say what the message wants.${goals.length ? `\nSavings goals they already have: ${goals.slice(0, 6).join(', ')}.` : ''}\nEXAMPLES\n${LIKE}`, `Message: "${text}"`, { type: 'object', required: ['wants'], properties: { wants: { enum: Object.values(WANTS) } } })).wants;
    return (Object.keys(WANTS) as Wants[]).find(k => WANTS[k] === got);
  } catch { return; }
}
const DRAWS: Record<What, string> = { spending: 'spending', income: 'income', both: 'income and spending together', saved: 'money saved each month', worth: 'net worth', goal: 'one savings goal', pockets: 'money left in each pocket', accounts: 'account balances' };
/** Without a way out it had to pick one, and answered a question about an investment with your spending. */
const NOTHING = 'something else, that is not in this list';
/** What to draw, when the message doesn't say it in plain words. */
export async function whatToDraw(text: string): Promise<What | 'none' | undefined> {
  const m = await mind(); if (!m) return;
  try {
    const got = JSON.parse(await m.fill('Someone asks their budget app for a chart, in Spanish or English. Say what to draw.', `Message: "${text}"`, { type: 'object', required: ['show'], properties: { show: { enum: [...Object.values(DRAWS), NOTHING] } } })).show;
    return got === NOTHING ? 'none' : WHATS.find(k => DRAWS[k] === got);
  } catch { return; }
}

/** What they bought, ready to look over: names in the app's language, and the AI picks the folder of each one it doesn't know. */
export async function purchases(d: Data, people: Person[], text: string, today: string): Promise<Draft[]> {
  let xs = readExpenses(d, people, text, today);
  if (foreign(text)) xs = await Promise.all(xs.map(async x => (x.sure || !x.name ? x : renamed(d, x, await inMine(x.name, true)))));
  if (xs.some(x => !x.cat && x.name)) { const all = folderList(d); xs = await Promise.all(xs.map(async x => (x.cat ? x : withFolder(d, x, await folderFor(x.name, all))))); }
  return xs;
}

/** As people write: no asterisks, capitals where sentences start, and without the "Tú" it likes to begin with. */
/** Without what a small model adds when it hears "chart": a picture in code, in brackets or as a list. */
const tidy = (s: string) => s.replace(/\s*(<|```|\[|https?:|\n\s*[-•]\s)[\s\S]*$/, '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim().replace(/^(tú,? |mira,? (tú )?)(?=\p{Ll})/iu, '').replace(/(^|[.!?] )(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
/** Thinks and answers in its own words with what `b` brings. `chat`: it's a greeting or another topic, so there's nothing to look up. Undefined without an AI. */
export async function talk(q: string, b: Brief, before: string, chat: boolean, on: (soFar: string) => void): Promise<string | undefined> {
  const m = await mind(); if (!m) return;
  // In the language of the answer: with the rules in one and the answer in another, a small model mixes both.
  const es = getLang() === 'es', all = [...b.lines, ...b.also, before, q].join('\n'), good = (s: string) => onlyKnown(s, all) && (!b.must || s.includes(b.must)) && rightDates(s, b) === s && !foreign(s);
  try {
    const told = (x: string) => on(tidy(x));
    if (chat)
      return (await m.write(es ? `Eres el asistente de POCKETS, una app de presupuesto. Hablas como un amigo colombiano, cercano y breve, de "tú". Puedes anotar los gastos que te digan y responder preguntas sobre su plata.
Contesta en una o dos frases cortas. Si te saluda o te da las gracias, respóndele igual y pregúntale en qué le ayudas con su plata. Si es otro tema, dile con amabilidad que de eso no sabes, solo de su plata.`
        : `You are the assistant of POCKETS, a budget app. You talk like a friend, warm and brief. You can write down expenses they tell you and answer questions about their money.
Answer in one or two short sentences. If they greet or thank you, do the same and ask how you can help with their money. If it's another topic, say kindly that you only know about their money.`, q, told).then(tidy)) || undefined;
    // A plan that's missing something: it only has to ask for it.
    if (b.ask) { const s = tidy(await m.write(es ? `Eres el asistente de POCKETS, una app de presupuesto. Hablas como un amigo colombiano, cercano y breve, de "tú". La persona quiere hacer un plan y te falta un dato. Muéstrale en pocas palabras que entendiste lo que quiere y pregúntale solo esto: ${b.ask} Una o dos frases cortas. No des consejos ni digas cifras.` : `You are the assistant of POCKETS, a budget app. You talk like a friend, warm and brief. The person wants to make a plan and you're missing something. Show in a few words that you understood what they want and ask only this: ${b.ask} One or two short sentences. Give no advice and no amounts.`, q, told)); return s.includes('?') && onlyKnown(s, all) ? s : b.ask; }
    const rules = (es ? `Eres el asistente de POCKETS, una app de presupuesto. Hablas como un amigo colombiano que sabe de plata: cercano, claro y directo. Le dices "tú" a la persona y "plata" al dinero.
${b.show ? 'Cuéntale en una o dos frases cortas lo más importante que dicen estos DATOS, que son sus números reales. Solo frases: nada de listas ni código. No des consejos, no opines y no digas por qué pasó.' : 'Contesta su pregunta con estos DATOS, que son sus números reales. Empieza por la respuesta, luego di por qué y termina con un consejo concreto ("te conviene…"). Entre 2 y 4 frases cortas, en un solo párrafo, sin saludar y sin listas.'}
Copia las cifras igual que en los DATOS. No hagas cuentas ni inventes cifras. No recomiendes inversiones, préstamos ni productos.
` : `You are the assistant of POCKETS, a budget app. You talk like a friend who is good with money: warm, clear and direct. Speak to the person as "you".
${b.show ? "Tell them in one or two short sentences the most important thing this DATA says, which is their real numbers. Only sentences: no lists and no code. Give no advice or opinions, and don't say why it happened." : 'Answer their question with this DATA, which is their real numbers. Start with the answer, then say why, and end with what they should do. 2 to 4 short sentences, in one paragraph, no greeting and no lists.'}
Copy amounts exactly as in the DATA. Don't do sums or invent amounts. Don't recommend investments, loans or products.
`) + (before ? `${es ? 'ANTES EN ESTA CONVERSACIÓN' : 'EARLIER IN THIS CHAT'}\n${before}\n` : '') + `${es ? 'DATOS' : 'DATA'}\n${b.lines.join('\n')}`;
    const once = async (ask: string) => { let bad = false; return (await m.write(rules, ask, s => { if (bad ||= !onlyKnown(s.replace(/\S*$/, ''), all) || foreign(s)) return; told(s); }).then(tidy)); };
    // Asked for "a chart", it tries to paint one: the app already does.
    if (b.show) q = es ? '¿Qué dicen estos números?' : 'What do these numbers say?';
    const said = await once(q); if (!said || good(said)) return said || undefined;
    // It brought a number of its own, or left out the one that answers: once more, and then the app's own sentence in front of what holds up.
    const again = await once(`${q} (${b.must ? (es ? `La cifra que responde es ${b.must}` : `The amount that answers is ${b.must}`) : es ? 'Usa solo cifras de los DATOS' : 'Only use amounts from the DATA'})`); if (good(again)) return again;
    const kept = rightDates(keepKnown(again, all), b); return b.must && !kept.includes(b.must) ? b.lines.slice(0, 2).join(' ') : kept || undefined;
  } catch { return; }
}

/** The microphone. Resolves to why it didn't start, or nothing. */
export async function listen(on: (text: string, loud: number, over: boolean) => void): Promise<'denied' | 'no' | undefined> {
  const hear = (e: Event) => { const x = (e as CustomEvent<{ text: string; loud: number; over: boolean }>).detail; if (x.over) removeEventListener('pocketsHeard', hear); on(x.text, x.loud, x.over); };
  addEventListener('pocketsHeard', hear);
  const got = phoneFacts?.ai ? await phone<string>('listen', { lang: getLang() }).catch(() => 'no') : import.meta.env.DEV ? 'on' : 'no';
  if (got !== 'on') { removeEventListener('pocketsHeard', hear); return got as 'denied' | 'no'; }
}
export const listenEnd = (drop = false) => { if (phoneFacts?.ai) phone('listenEnd', { drop }).catch(() => {}); };
