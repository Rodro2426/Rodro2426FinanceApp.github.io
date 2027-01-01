// The assistant's charts (POCKETS Plus): what to draw is read from the message (or picked by the AI when the words don't say
// it), and every number comes from the same functions as the screens. Months that haven't happened are an estimate, and say so:
// your average of the last months, moved by the fixed bills of that month.
import { aboutIn, fold, isAbout, monthlyRoom, rangeIn, type About, type Answer } from './ask';
import { billRows, monthFixed } from './bills';
import { addDays, addMonthsISO, ctxAt, monthKey, monthName, prevMonthKey, shortDate, weekStart, type Ctx } from './dates';
import { allStats, catOf, fmt, monthExpenses, myExpenses, roundAmt } from './derive';
import { getLang, tr } from './i18n';
import { counted } from './insights';
import { monthSummary } from './plan';
import { netWorthSeries, realIncomes } from './reports';
import { approxLocal } from './schedule';
import type { Data } from './types';

export const WHATS = ['spending', 'income', 'both', 'saved', 'worth', 'goal', 'pockets', 'accounts'] as const;
export type What = typeof WHATS[number];
export type Split = 'month' | 'week' | 'day' | 'folder' | 'pocket';
/** A chart as asked for; what's missing has a default in draw(). */
export interface Want { what?: What; split?: Split; from?: string; to?: string; about?: About; shape?: 'bars' | 'line' | 'pie' }
/** Ready to paint. `guess`: from this column on it's an estimate. */
export interface Drawing { /** What it shows, when the title is about something else. */ title?: string; shape: 'bars' | 'line' | 'pie'; labels: string[]; series: { name: string; values: number[] }[]; guess?: number }

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const L = (en: string, es: string) => (getLang() === 'es' ? es : en);
const months = (from: string, to: string) => { const out = [from]; while (out[out.length - 1] < to && out.length < 24) out.push(monthKey(addMonthsISO(out[out.length - 1] + '-01', 1))); return out; };

/** What the words say. `was`: the chart before, when this goes on with it ("¿y por semana?"). */
export function want(d: Data, text: string, today: string, was?: Want): Want {
  const t = fold(text), has = (r: RegExp) => r.test(t), about = aboutIn(d, text), goal = about?.kind === 'goal' ? about : undefined;
  const spend = has(/gast|spen[dt]|compr|consum|expens|purchas/), income = has(/ingres|\bgan(o|e|a|ado|aba)\b|income|\bearn|sueldo|salari|salary/);
  const split: Split | undefined = has(/por dia|diari|each day|daily|by day|per day|dia a dia|day by day/) ? 'day' : has(/por semana|semanal|weekly|by week|per week|each week|cada semana|semana a semana/) ? 'week' : has(/categor|carpeta|folder|en que|on what|what i spend/) ? 'folder' : has(/por bolsillo|(by|per|each) pocket|cada bolsillo/) ? 'pocket'
    : has(/por mes|mensual|monthly|by month|each month|cada mes|per month|mes a mes|month (to|by) month/) ? 'month' : undefined;
  const what: What | undefined = goal || has(/\b(metas?|objetivos?|goals?)\b/) ? 'goal' : spend && income ? 'both' : has(/patrimonio|net ?worth/) ? 'worth' : income ? 'income' : spend ? 'spending' : has(/ahorr|sobra|left over|\bsav(e|ed|ing|ings)\b/) ? 'saved'
    : has(/bolsillos|pockets/) && split !== 'pocket' ? 'pockets' : has(/cuentas|accounts|saldos|balances/) ? 'accounts' : about ? 'spending' : undefined;
  const shape = has(/torta|pastel|\bpie\b|\bdona|donut|circular/) ? 'pie' as const : has(/linea|\blines?\b/) ? 'line' as const : has(/barra|\bbars?\b|column/) ? 'bars' as const : undefined;
  const said: Want = { what, split: split ?? (shape === 'pie' ? 'folder' : undefined), shape, about: what === 'goal' ? goal : about && !goal && !(what === 'income' || what === 'both' || what === 'worth') ? about : undefined, ...rangeIn(text, today) };
  const week = !said.split && !said.from && has(/\b(esta semana|this week|mi semana)\b/) ? { split: 'day' as const } : {};
  return { ...was, ...Object.fromEntries(Object.entries({ ...said, ...week }).filter(([, v]) => v !== undefined)) };
}

/** What a month that hasn't happened will probably take: the average of the last three written down (the same one behind "in a
 *  normal month…"), moved by how that month's fixed bills differ from the ones in those. Undefined with nothing to go by. */
function usual(d: Data, c: Ctx, about?: About): ((month: string) => number) | undefined {
  const past: number[] = [], then: number[] = [];
  // Whenever you added them here: a bill set up last week was probably already being paid, so it's in the average.
  const fixed = (m: string) => sum(billRows(d, ctxAt(m + '-01')).filter(b => !b.others).map(b => approxLocal(d, b, m)));
  for (let m = prevMonthKey(c.month), i = 0; i < 3; i++, m = prevMonthKey(m)) {
    const all = monthExpenses(d, ctxAt(m + '-15')).filter(counted);
    if (all.length) { past.push(sum(all.filter(isAbout(about)).map(e => e.amt))); then.push(fixed(m)); }
  }
  if (!past.length) return;
  const each = sum(past) / past.length, bills = sum(then) / then.length;
  return m => Math.max(0, each + (about ? 0 : fixed(m) - bills));
}

const NONE = (line: string): Answer => ({ ask: 'chart', line: tr(line), facts: [tr(line)] });
const label = (m: string, year: boolean) => cap(monthName(m).slice(0, 3)) + (year ? ` ${m.slice(2, 4)}` : '');
/** "January to March 2027". */
const spanOf = (ms: string[]) => (ms.length > 1 ? L(`${cap(monthName(ms[0]))} to ${monthName(ms[ms.length - 1])} ${ms[ms.length - 1].slice(0, 4)}`, `${monthName(ms[0])} a ${monthName(ms[ms.length - 1])} de ${ms[ms.length - 1].slice(0, 4)}`) : L(`${cap(monthName(ms[0]))} ${ms[0].slice(0, 4)}`, `${monthName(ms[0])} de ${ms[0].slice(0, 4)}`));

export function draw(d: Data, w: Want, today: string): Answer {
  const c = ctxAt(today), what = w.what ?? 'spending', about = w.about, thing = about ? tr(about.name) : '', base = { ask: 'chart' as const, want: { ...w, what } };
  const mine = myExpenses(d).filter(e => counted(e) && isAbout(about?.kind === 'goal' ? undefined : about)(e));

  if (what === 'goal') {
    const g = d.goals.find(x => x.id === about?.id) ?? d.goals.filter(x => x.saved < x.target).sort((a, b) => a.target - a.saved - (b.target - b.saved))[0];
    if (!g) return NONE("You don't have a goal to draw yet.");
    const miss = Math.max(0, g.target - g.saved), room = Math.max(0, monthlyRoom(d, c) ?? 0);
    if (!miss) return NONE('You made it. All of it is saved.');
    const ms = w.to && w.to > c.month ? months(c.month, w.to) : months(c.month, monthKey(addMonthsISO(today, room ? Math.min(23, Math.max(1, Math.ceil(miss / room))) : 6))), n = ms.length - 1, each = miss / n;
    return { ...base, over: `${g.name} · ${tr('What to set aside each month')}`, big: fmt(roundAmt(each)), line: tr(`That's what to save each month to finish it in ${monthName(ms[n])}.`), go: [{ label: tr('Open the goal'), sheet: { name: 'goal', id: g.id } }],
      chart: { shape: w.shape === 'bars' ? 'bars' : 'line', labels: ms.map(m => label(m, n > 11)), series: [{ name: 'Saved', values: ms.map((_, i) => roundAmt(g.saved + each * i)) }], guess: 1 },
      facts: [L(`To finish your goal "${g.name}" in ${monthName(ms[n])} you have to save ${fmt(roundAmt(each))} each month.`, `Para completar tu meta "${g.name}" en ${monthName(ms[n])} tienes que guardar ${fmt(roundAmt(each))} cada mes.`), L(`You have ${fmt(g.saved)} saved of ${fmt(g.target)}.`, `Llevas ${fmt(g.saved)} de ${fmt(g.target)}.`), ...(room ? [L(`In a normal month ${fmt(roundAmt(room))} is left over.`, `En un mes normal te sobran ${fmt(roundAmt(room))}.`)] : [])] };
  }
  const ranked = (over: string, head: string, rows: { name: string; value: number }[], line: string, pie = false, guess = false): Answer => {
    const on = rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value), all = sum(on.map(r => r.value));
    if (!on.length) return NONE('There is nothing written down to draw there yet.');
    const top = on.length > 7 ? [...on.slice(0, 6), { name: tr('Everything else'), value: roundAmt(sum(on.slice(6).map(r => r.value))) }] : on;
    return { ...base, over, big: fmt(roundAmt(all)), line, ...(pie ? { chart: { shape: 'pie' as const, labels: top.map(r => r.name), series: [{ name: over, values: top.map(r => r.value) }] } } : { bars: top.map((r, i) => ({ ...r, lit: !i })) }),
      facts: [`${head} ${fmt(roundAmt(all))}.`, L(`The biggest is ${on[0].name}, with ${fmt(on[0].value)}.`, `Lo más grande es ${on[0].name}, con ${fmt(on[0].value)}.`) + (on.length > 1 ? L(` After that, ${on.slice(1, 3).map(r => `${r.name} with ${fmt(r.value)}`).join(' and ')}.`, ` Después, ${on.slice(1, 3).map(r => `${r.name} con ${fmt(r.value)}`).join(' y ')}.`) : ''), ...(guess ? [ESTIMATE()] : [])] };
  };
  if (what === 'pockets') return ranked(tr('Left in your pockets'), L('Between all your pockets you have left', 'Entre todos tus bolsillos te quedan'), allStats(d, c).map(p => ({ name: tr(p.name), value: Math.max(0, p.left) })), tr('What each pocket can still spend.'), w.shape === 'pie');
  if (what === 'accounts') return ranked(tr('Money in your accounts'), L('Between all your accounts you have', 'Entre todas tus cuentas tienes'), d.accounts.filter(a => !a.notMine && a.type !== 'card').map(a => ({ name: tr(a.name), value: a.bal })), tr('What each account has today.'), w.shape === 'pie');

  // Which months. A range nobody lived yet, asked without "will", is the next one.
  let ms = w.from && w.to ? months(w.from, w.to) : months(monthKey(addMonthsISO(c.month + '-01', -5)), c.month);
  const first = [...mine.map(e => e.date), ...d.incomes.map(t => t.date)].sort()[0]?.slice(0, 7) ?? c.month;
  if (w.from && ms[ms.length - 1] < first) ms = ms.map(m => `${Number(m.slice(0, 4)) + 1}${m.slice(4)}`);
  if (!w.from) ms = ms.filter(m => m >= first);

  if ((w.split === 'folder' || w.split === 'pocket' || (!w.split && ms.length === 1)) && what === 'spending') {
    const by = (e: typeof mine[number]) => (w.split === 'pocket' ? tr(d.pockets.find(p => p.id === e.p)?.name ?? 'No pocket') : about?.kind === 'cat' ? tr(catOf(e)[1] || catOf(e)[0]) : tr(catOf(e)[0]));
    const range = w.from ? ms : [c.month], ahead = range[0] > c.month, near = ahead ? [1, 2, 3].map(i => monthKey(addMonthsISO(c.month + '-01', -i))).filter(m => m >= first) : range;
    const n = new Map<string, number>(); for (const e of mine) if (near.includes(monthKey(e.date)) && e.date <= (ahead ? '9' : `${range[range.length - 1]}-31`)) n.set(by(e), (n.get(by(e)) ?? 0) + e.amt * (ahead ? range.length / near.length : 1));
    return ranked([thing || tr(ahead ? 'Estimated spending' : 'Spending'), spanOf(range)].join(' · '), L(`In ${spanOf(range)} ${ahead ? 'you would spend about' : 'you spent'}${thing ? ` on ${thing}` : ''}`, `En ${spanOf(range)} ${ahead ? 'gastarías más o menos' : 'gastaste'}${thing ? ` en ${thing}` : ''}`), [...n].map(([name, v]) => ({ name, value: roundAmt(v) })), tr(ahead ? 'An estimate: what you usually spend in a month.' : 'From what takes the most to what takes the least.'), w.shape === 'pie', ahead);
  }
  if ((w.split === 'day' || w.split === 'week') && (what === 'spending' || what === 'income')) {
    const list = what === 'income' ? realIncomes(d) : mine, day = w.split === 'day', end = w.to && w.to < c.month ? `${w.to}-28` : today, whole = day && w.from;
    const keys = whole ? Array.from({ length: 31 }, (_, i) => `${w.to}-${String(i + 1).padStart(2, '0')}`).filter(k => k <= today && monthKey(addDays(k, 0)) === w.to) : Array.from({ length: day ? 7 : 8 }, (_, i, n = day ? 7 : 8) => (day ? addDays(end, i - n + 1) : addDays(weekStart(end), (i - n + 1) * 7)));
    const values = keys.map(k => roundAmt(sum(list.filter(x => (day ? x.date === k : x.date >= k && x.date <= addDays(k, 6))).map(x => x.amt)))), top = values.indexOf(Math.max(...values)), all = roundAmt(sum(values));
    if (!all) return NONE('There is nothing written down to draw there yet.');
    const name = tr(what === 'income' ? 'Income' : 'Spending'), best = shortDate(keys[top]);
    return { ...base, over: [thing || name, tr(day ? 'by day' : 'by week')].join(' · '), big: fmt(all), line: tr(day ? `The highest day was ${best}: ${fmt(values[top])}.` : `The highest week started on ${best}: ${fmt(values[top])}.`), chart: { shape: w.shape === 'line' ? 'line' : 'bars', labels: keys.map(k => (whole ? String(Number(k.slice(8))) : shortDate(k))), series: [{ name, values }] },
      facts: [day ? L(`In these days it adds up to ${fmt(all)}. The highest day was ${best}, with ${fmt(values[top])}.`, `En estos días suma ${fmt(all)}. El día más alto fue ${best}, con ${fmt(values[top])}.`) : L(`In these weeks it adds up to ${fmt(all)}. The highest week started on ${best}, with ${fmt(values[top])}.`, `En estas semanas suma ${fmt(all)}. La semana más alta empezó el ${best}, con ${fmt(values[top])}.`)] };
  }

  /* ---- Month by month ---- */
  const guess = ms[ms.length - 1] > c.month ? ms.findIndex(m => m >= c.month) : -1, will = usual(d, c, what === 'spending' ? about : undefined), pay = monthSummary(d, c).base, later = (m: string) => guess >= 0 && m >= c.month;
  if (guess >= 0 && !will) return NONE('Write down a whole month first, and I can estimate the next ones.');
  const out = (m: string) => { const real = sum(mine.filter(e => monthKey(e.date) === m).map(e => e.amt)); return roundAmt(later(m) ? Math.max(real, will!(m)) : real); };
  // A month with no income written down counts with the monthly income you gave, and says so.
  let assumed = false;
  const came = (m: string) => { const real = sum(realIncomes(d).filter(t => monthKey(t.date) === m).map(t => t.amt)); if (later(m)) return roundAmt(Math.max(real, monthFixed(d, ctxAt(m + '-01')).income || pay)); if (!real && pay > 0) assumed = true; return roundAmt(real || pay); };
  const year = ms[0].slice(0, 4) !== ms[ms.length - 1].slice(0, 4) || ms.length > 11, labels = ms.map(m => label(m, year && ms.length > 6));
  const NAME = { spending: 'Spending', income: 'Income', both: 'Earned and spent', saved: 'Left over each month', worth: 'Net worth' }[what];
  const outs = ms.map(out), ins = ms.map(came), left = ms.map((_, i) => roundAmt(ins[i] - outs[i]));
  let series: Drawing['series'];
  if (what === 'worth') {
    const now = netWorthSeries(d, [c.month], c)[0], past = netWorthSeries(d, ms.filter(m => m <= c.month), c); let at = now;
    series = [{ name: tr(NAME), values: ms.map((m, i) => roundAmt(m <= c.month ? past[i] : (at += left[i]))) }];
  } else series = what === 'both' ? [{ name: tr('Income'), values: ins }, { name: tr('Spending'), values: outs }] : [{ name: tr(NAME), values: what === 'income' ? ins : what === 'saved' ? left : outs }];
  const v = series[0].values; if (series.every(s => s.values.every(x => !x))) return NONE('There is nothing written down to draw there yet.');
  const from = what === 'worth' && guess >= 0 ? guess + (ms[guess] === c.month ? 1 : 0) : guess, all = roundAmt(what === 'worth' ? v[v.length - 1] : what === 'both' ? sum(left) : sum(v)), top = v.indexOf(Math.max(...v));
  const line = assumed && ['income', 'both', 'saved'].includes(what) && guess < 0 ? tr('Some of those months have no income written down, so they count with your monthly income.') : guess >= 0 ? tr('An estimate, from what you usually spend and the fixed bills of each month.') : what === 'worth' ? tr(`${fmt(roundAmt(Math.abs(v[v.length - 1] - v[0])))} ${v[v.length - 1] >= v[0] ? 'more' : 'less'} than in ${monthName(ms[0])}.`) : what === 'both' ? tr(all >= 0 ? "That's what was left over in those months." : "That's how much you spent over what came in.") : ms.length > 1 ? tr(`The highest month was ${monthName(ms[top])}: ${fmt(v[top])}.`) : tr('Only one month is written down so far.');
  const said = (x: number[]) => ms.map((m, i) => `${monthName(m)} ${fmt(x[i])}`).slice(-6).join(', ');
  const same = ms.length > 1 && series.length === 1 && v.every(x => Math.abs(x - v[0]) < 1), each = roundAmt(Math.abs(sum(left)) / ms.length);
  return { ...base, over: [thing || (what === 'both' ? tr(all >= 0 ? 'Left over' : 'Short') : tr(guess >= 0 && what !== 'worth' ? `${NAME}, estimated` : NAME)), spanOf(ms)].join(' · '), big: fmt(what === 'both' ? Math.abs(all) : all), bad: (what === 'both' || what === 'saved') && all < 0, line,
    chart: { shape: w.shape === 'line' || (what === 'worth' && w.shape !== 'bars') ? 'line' : 'bars', labels, series, ...(from >= 0 ? { guess: from } : {}) },
    facts: [...(same ? [L(`${NAME}${thing ? ` (${thing})` : ''}: about ${fmt(v[0])} each month.`, `${tr(NAME)}${thing ? ` (${thing})` : ''}: más o menos ${fmt(v[0])} cada mes.`)] : series.map(s => `${s.name}${thing ? ` (${thing})` : ''}: ${said(s.values)}.`)), ...(what === 'worth' ? [line] : [L(`In total: ${fmt(what === 'both' ? sum(outs) : all)}.`, `En total: ${fmt(what === 'both' ? sum(outs) : all)}.`)]),
      ...(what === 'spending' && guess >= 0 && !about && pay > 0 ? [sum(left) >= 0 ? L(`You earn ${fmt(pay)} a month, so about ${fmt(each)} would be left over each month.`, `Ganas ${fmt(pay)} al mes, así que te sobrarían más o menos ${fmt(each)} cada mes.`) : L(`You earn ${fmt(pay)} a month, so you would be about ${fmt(each)} short each month.`, `Ganas ${fmt(pay)} al mes, así que te faltarían más o menos ${fmt(each)} cada mes.`)] : []),
      ...(what === 'both' ? [L(`${all >= 0 ? 'Left over' : 'Short'}: ${fmt(Math.abs(all))}.`, `${all >= 0 ? 'Te sobraron' : 'Te faltaron'}: ${fmt(Math.abs(all))}.`)] : []), ...(guess >= 0 ? [ESTIMATE()] : what !== 'worth' && ms.length > 1 ? [line] : [])] };
}
const ESTIMATE = () => L("Those months haven't happened yet: it's an estimate from what you usually spend and your fixed bills.", 'Esos meses no han pasado: es un estimado con lo que gastas siempre y tus gastos fijos.');
