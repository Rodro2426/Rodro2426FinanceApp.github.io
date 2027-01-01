// "What if" sums (POCKETS Plus): money that grows with interest, saving so much a month, a loan. Nothing here is about your own
// numbers: it's the sum someone asks for in the chat. Apple's model gets these wrong by itself (it divides the year's interest
// by 12), so the app reads the figures and works them out, and the AI only tells it.
import { amountsIn, fold, lengthIn, type Answer } from './ask';
import { addMonthsISO, monthKey, monthName } from './dates';
import { fmtRound, roundAmt } from './derive';
import { getLang } from './i18n';

/** What was asked. `rate`: % a year, effective. Whatever is missing gets asked. */
export interface Sim { kind: 'grow' | 'loan'; start?: number; each?: number; rate?: number; months?: number }

const L = (en: string, es: string) => (getLang() === 'es' ? es : en), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const A_MONTH = /^\s*(pesos|dolares|dollars|cop|usd)?\s*(al mes|mensual(es|mente)?|cada mes|por mes|a month|monthly|(each|every|per) month)\b/, EVERY = /\b(cada mes|mensualmente|(each|every) month|monthly)\s*(de|of|,)?\s*\$?\s*$/;
const PERCENT = /(\d+(?:[.,]\d+)?)\s*(?:%|por ciento|percent)/;
const LOAN = /\b(prestamos?|creditos?|hipoteca|financi\w*|cuotas?|deudas?|debo(?! \w+[aei]r\b)|loan|mortgage|borrow|installments?|debt|owe)\b/, GROW = /\b(inv(i|e)[er]\w*|invest\w*|cdts?|rend\w*|rent(a|e|an|abilidad)|interes(es)?|interests?|efectivo anual|e\.?\s?a\b|tasa|rate|yield|returns?)\b/, KEEP = /\b(ahorr\w*|guard\w*|apart\w*|met(o|er|iendo)|pon(go|er|iendo)|junt\w*|sav(e|ing)|put (in|away|aside))\b/;
const DONE = /\b(gaste|pague|compre|spent|paid|bought|descuento|discount|propina|tip|rebaja|iva|tax)\b/;

const LINK = new Set('y o pero entonces mejor ahora si and or but now what if how about fueran fuera son serian con with de of en in a al la el los un una por para for cada mes meses mensual mensuales month months monthly each every per ano anos year years anual ademas tambien also mas more le les meto pongo pusiera metiera invierto invirtiera guardo ahorro pago i we put save invest add pay it them efectivo interes interest at pesos dolares dollars cop extra only solo unos como about'.split(' '));

/** The sum in a message, or undefined when it isn't one. `was`: the one before, which "and in two years?" goes on with. */
export function readSim(text: string, was?: Sim): Sim | undefined {
  const t = fold(text), pc = PERCENT.exec(t), money = amountsIn(text);
  if (DONE.test(t)) return;
  const monthly = money.find(m => A_MONTH.test(t.slice(m.end)) || EVERY.test(t.slice(0, m.at))), start = money.find(m => m !== monthly && !(pc && m.at === pc.index))?.value;
  const part = /\b(\d+)\s+(cuotas|installments|payments)\b/.exec(t), days = /\b(\d+)\s+(dias|days)\b/.exec(t), months = part ? Number(part[1]) : days ? Math.max(1, Math.round(Number(days[1]) / 30)) : lengthIn(t);
  let rate = pc ? Number(pc[1].replace(',', '.')) : undefined;
  // "2% al mes" adds up over the year; a nominal one is split in twelve first.
  if (pc && rate !== undefined) { const after = t.slice(pc.index + pc[0].length); if (/^\s*(de interes\s*)?(al mes|mensual|m\.?\s?v\b|a month|monthly|(per|each) month)/.test(after)) rate = ((1 + rate / 100) ** 12 - 1) * 100; else if (/\b(nominal|n\.?\s?a\.?\s?m\.?\s?v)\b/.test(after)) rate = ((1 + rate / 1200) ** 12 - 1) * 100; }
  const loan = LOAN.test(t) && !/\binv(i|e)[er]\w*|\binvest/.test(t), grow = GROW.test(t), said: Sim = { kind: loan ? 'loan' : 'grow', start, each: monthly?.value, rate, months };
  const some = Object.fromEntries(Object.entries(said).filter(([k, v]) => k !== 'kind' && v !== undefined));
  // It goes on with the last one: a number that was missing, or another one to try.
  if (was) {
    const need = missing(was), bare = /^\D{0,12}(\d{1,2}(?:[.,]\d+)?)\D{0,12}$/.exec(t);
    if (need === 'rate' && rate === undefined && bare && !/mes|month|ano|year|mil/.test(t)) return { ...was, rate: Number(bare[1].replace(',', '.')) };
    // An amount alone could be a new expense ("y taxi 12 mil"): only with nothing else in it.
    const on = need || /^[\s¿¡]*(y|o|pero|entonces|mejor|ahora|si|and|or|but|now|what if|how about|what about)\b/.test(t), rest = money.reduceRight((x, m) => x.slice(0, m.at) + x.slice(m.end), t).split(/[^\p{L}]+/u);
    if (on && Object.keys(some).length && !(start && pc && (loan || grow)) && (!money.length || rest.every(w => !w || LINK.has(w)))) return { ...was, ...some };
  }
  const sum = start ?? said.each; if (!sum) return;
  if (pc) return loan || grow || KEEP.test(t) || months ? said : undefined;
  if (loan) return start && months && /\b(prestamos?|creditos?|hipoteca|cuotas|loan|mortgage|installments?)\b/.test(t) ? said : undefined;
  if (/\b(inv(i|e)[er]\w*|invest\w*|cdts?)\b/.test(t) && !/\b(inverti|invertimos|invested)\b/.test(t)) return said;
  // So much a month for so long, without interest.
  return said.each && months && KEEP.test(t) ? { ...said, rate: 0 } : undefined;
}
const missing = (s: Sim) => (!s.start && !s.each ? 'sum' : s.rate === undefined ? 'rate' : undefined);

/** Month by month. In a loan, `each` is the payment: worked out, or the one they said they can make. */
export function runSim(s: Sim): { balance: number[]; put: number[]; each: number; months: number; never?: boolean } {
  const i = (1 + (s.rate ?? 0) / 100) ** (1 / 12) - 1, P = s.start ?? 0;
  if (s.kind === 'loan') {
    // Paying no more than the interest, it never ends.
    if (s.each && !s.months && s.each <= P * i) return { balance: [P], put: [0], each: s.each, months: 0, never: true };
    const n = s.each && !s.months ? Math.ceil(i ? -Math.log(1 - (P * i) / s.each) / Math.log(1 + i) - 1e-9 : P / s.each) : Math.min(600, s.months ?? 12), each = s.each && !s.months ? s.each : i ? (P * i) / (1 - (1 + i) ** -n) : P / n;
    const balance = [P], put = [0];
    for (let k = 1; k <= n; k++) { const owed = balance[k - 1] * (1 + i), pay = Math.min(each, owed); balance.push(k === n ? 0 : owed - pay); put.push(put[k - 1] + (k === n ? owed : pay)); }
    return { balance, put, each, months: n };
  }
  const n = Math.min(600, s.months ?? 12), each = s.each ?? 0, balance = [P], put = [P];
  for (let k = 1; k <= n; k++) { balance.push(balance[k - 1] * (1 + i) + each); put.push(put[k - 1] + each); }
  return { balance, put, each, months: n };
}

const pct = (r: number) => `${new Intl.NumberFormat(getLang() === 'es' ? 'es-CO' : 'en-US', { maximumFractionDigits: 2 }).format(r)}%`;
const time = (n: number) => (n % 12 === 0 ? L(n === 12 ? '1 year' : `${n / 12} years`, n === 12 ? '1 año' : `${n / 12} años`) : L(n === 1 ? '1 month' : `${n} months`, n === 1 ? '1 mes' : `${n} meses`));

/** The answer: the number, its chart and every month behind it; or the one thing it still needs to know. */
export function simAnswer(s: Sim, today: string): Answer {
  const base = { ask: 'sim' as const }, m = fmtRound, need = missing(s), loan = s.kind === 'loan';
  if (need === 'sum') return { ...base, line: loan ? L('How much is the loan?', '¿De cuánto es el préstamo?') : L('How much would you put in?', '¿Cuánta plata pondrías?') };
  if (need === 'rate') return { ...base, line: loan ? L('What interest do they charge a year? For example, 20%.', '¿Qué interés anual te cobran? Por ejemplo, 20%.') : L('What interest does it pay a year? For example, 10%.', '¿Qué interés anual te da? Por ejemplo, 10%.'), tips: loan ? ['18%', '24%', '28%'] : ['8%', '10%', '12%'] };
  const r = runSim(s), rate = pct(s.rate!), n = r.months;
  if (r.never) return { ...base, bad: true, over: L('It would never end', 'Nunca terminarías'), big: m(r.each), line: L(`At ${rate} a year, ${m(r.each)} a month doesn't even cover the interest.`, `Al ${rate} anual, ${m(r.each)} al mes no alcanza ni para los intereses.`), facts: [L(`Paying ${m(r.each)} a month, this debt never ends, because it doesn't even cover the interest.`, `Pagando ${m(r.each)} al mes esta deuda nunca se acaba, porque eso no alcanza ni para los intereses.`)] };
  const key = (k: number) => monthKey(addMonthsISO(today.slice(0, 7) + '-01', k)), long = (k: number) => cap(monthName(key(k))) + ' ' + key(k).slice(0, 4), end = L(`${monthName(key(n))} ${key(n).slice(0, 4)}`, `${monthName(key(n))} de ${key(n).slice(0, 4)}`);
  // Two years or more: a point a year. Every month is still in the list.
  const at = Array.from({ length: n + 1 }, (_, k) => k).filter(k => n <= 24 || k % 12 === 0 || k === n), label = (k: number) => (!k ? L('Today', 'Hoy') : n > 24 ? key(k).slice(0, 4) : cap(monthName(key(k)).slice(0, 3)) + (n > 12 ? ` ${key(k).slice(2, 4)}` : ''));
  const last = r.balance[n], gain = loan ? r.put[n] - s.start! : last - r.put[n], months = Array.from({ length: n }, (_, k) => k + 1);
  if (loan) return {
    ...base, over: s.each && !s.months ? L('You would finish in', 'Terminarías en') : L(`Payment each month · ${time(n)}`, `Cuota de cada mes · ${time(n)}`), big: s.each && !s.months ? time(n) : m(r.each), line: L(`You would pay ${m(gain)} in interest. Without insurance or fees.`, `Pagarías ${m(gain)} de intereses. Sin contar seguros ni comisiones.`),
    chart: { shape: 'line', labels: at.map(label), title: L('What you still owe', 'Lo que aún debes'), series: [{ name: L('What you still owe', 'Lo que aún debes'), values: at.map(k => roundAmt(r.balance[k])) }] },
    rows: [{ name: L('The loan', 'El préstamo'), value: m(s.start!) }, { name: L('Interest', 'Intereses'), value: m(gain), sub: L(`${rate} a year`, `${rate} efectivo anual`) }, { name: L('You pay in total', 'Pagas en total'), value: m(r.put[n]) }],
    every: months.map(k => ({ name: long(k), value: m(r.balance[k]), sub: L(`you pay ${m(r.put[k] - r.put[k - 1])}`, `pagas ${m(r.put[k] - r.put[k - 1])}`) })),
    facts: [s.each && !s.months ? L(`Paying ${m(r.each)} each month you finish in ${time(n)}, in ${end}.`, `Pagando ${m(r.each)} cada mes terminas en ${time(n)}, en ${end}.`) : L(`For a loan of ${m(s.start!)} at ${rate} a year over ${time(n)}, you would pay ${m(r.each)} each month.`, `Por un préstamo de ${m(s.start!)} al ${rate} anual a ${time(n)}, pagarías ${m(r.each)} cada mes.`), L(`In total you pay ${m(r.put[n])}, and ${m(gain)} of that is interest.`, `En total pagas ${m(r.put[n])}, y de eso ${m(gain)} son intereses.`)],
    tips: s.each && !s.months ? [] : [L(`And over ${time(n * 2)}?`, `¿Y a ${time(n * 2)}?`)]
  };
  const first = r.balance[1] - r.balance[0] - r.each, late = last - r.balance[n - 1] - r.each, what = s.start ? (s.each ? L(`putting in ${m(s.start)} and ${m(s.each)} more each month`, `poniendo ${m(s.start)} y ${m(s.each)} más cada mes`) : L(`putting in ${m(s.start)}`, `poniendo ${m(s.start)}`)) : L(`putting in ${m(r.each)} each month`, `poniendo ${m(r.each)} cada mes`), on = s.rate! > 0;
  return {
    ...base, over: L(`You would have in ${time(n)}`, `Tendrías en ${time(n)}`), big: m(last), line: on ? L(`${m(gain)} of that is interest. Before taxes.`, `De eso, ${m(gain)} son intereses. Antes de impuestos.`) : L("That's without any interest.", 'Eso es sin ningún interés.'),
    // A single amount: its growth is hard to see next to the whole, so the chart is what it has earned.
    chart: on && !s.each ? { title: L('What you have earned so far', 'Lo que llevas ganado'), shape: 'bars', labels: at.slice(1).map(label), series: [{ name: L('Interest', 'Intereses'), values: at.slice(1).map(k => roundAmt(r.balance[k] - r.put[k])) }] } : { shape: 'line', labels: at.map(label), series: [{ name: on ? L('With interest', 'Con intereses') : L('Saved', 'Ahorrado'), values: at.map(k => roundAmt(r.balance[k])) }, ...(on ? [{ name: L('What you put in', 'Lo que pusiste'), values: at.map(k => roundAmt(r.put[k])) }] : [])] },
    rows: on ? [{ name: L('You put in', 'Pones'), value: m(r.put[n]) }, { name: L('You earn', 'Ganas'), value: m(gain), sub: L(`${rate} a year, before taxes`, `${rate} efectivo anual, antes de impuestos`) }] : undefined,
    every: months.map(k => ({ name: long(k), value: m(r.balance[k]), sub: on ? `+${m(r.balance[k] - r.balance[k - 1] - r.each)}` : undefined })),
    facts: [L(`${cap(what)}${on ? ` at ${rate} a year` : ''}, in ${end} you would have ${m(last)}.`, `${cap(what)}${on ? ` al ${rate} efectivo anual` : ''}, en ${end} tendrías ${m(last)}.`), ...(on ? [L(`You would earn ${m(gain)} in interest.`, `Ganarías ${m(gain)} de intereses.`)] : []),
      ...(on && !s.each && n > 1 ? [L(`The first month earns ${m(first)} and the last one ${m(late)}, because the interest also earns interest.`, `El primer mes ganas ${m(first)} y el último ${m(late)}, porque los intereses también ganan intereses.`)] : [])],
    tips: [L(`And in ${time(n * 2)}?`, `¿Y en ${time(n * 2)}?`), ...(on ? [L(`And at ${pct(Math.round(s.rate! + 2))}?`, `¿Y al ${pct(Math.round(s.rate! + 2))}?`)] : [])]
  };
}
