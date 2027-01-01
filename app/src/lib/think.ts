// What the AI gets to think with (POCKETS Plus): the few numbers of yours that matter for this question, already worked out and
// said in plain sentences. Apple's model on the phone is small: with everything at once it mixed up true amounts ("save 333
// and you get there in two months"), and it never asked for a sum by itself. So the app picks and adds; the AI answers,
// explains and advises. Checked in lib/brain.ts talk().
import { amountsIn, answer, answerFacts, fold, leftNow, monthlyRoom, monthsIn, planAnswer, type Answer, type Plan, type Route } from './ask';
import { addMonthsISO, ctxAt, monthKey, monthName, prevMonthKey, type Ctx } from './dates';
import { draw } from './draw';
import { catOf, fmt, monthExpenses, roundAmt } from './derive';
import { getLang, tr } from './i18n';
import { catPie, offUsual } from './insights';
import { netWorth } from './networth';
import { monthSummary } from './plan';
import { simAnswer } from './sim';
import type { Data } from './types';

/** `ask`: all it has to do is ask this. `lines`: what the AI reads, the first one being the answer when there's an exact one. `must`: the amount it can't leave out. `also`: true amounts it may reach by itself. `dates`: the month that goes with `must`, and the other one it could be mixed up with. */
export interface Brief { ask?: string; lines: string[]; must?: string; also: string[]; dates?: [string, string]; /** A chart goes with it: say what it shows and nothing else. */ show?: boolean }

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), miss = (g: Data['goals'][number]) => Math.max(0, g.target - g.saved);
/** Both languages here and not in es.ts: nobody reads these on a screen. They say "you" because the AI copies how they're said. */
const L = (en: string, es: string) => (getLang() === 'es' ? es : en);
/** Without ",00": fewer digits for a small model to get wrong. */
const bare = (s: string) => s.replace(/[.,]00(?!\d)/g, ''), m = (n: number) => bare(fmt(roundAmt(n)));
const inMonths = (today: string, n: number) => { const k = monthKey(addMonthsISO(today, n)); return L(`${monthName(k)} ${k.slice(0, 4)}`, `${monthName(k)} de ${k.slice(0, 4)}`); };

/** Last month's folders, biggest first. `free`: only what doesn't pay itself every month, which is what can be cut. */
function lastMonth(d: Data, c: Ctx, free = false): { name: string; sum: number }[] {
  const by = new Map<string, number>();
  for (const e of monthExpenses(d, ctxAt(prevMonthKey(c.month) + '-15'))) if (e.amt > 0 && !(free && e.ruleId)) by.set(catOf(e)[0], (by.get(catOf(e)[0]) ?? 0) + e.amt);
  return [...by].map(([name, s]) => ({ name: tr(name), sum: s })).sort((a, b) => b.sum - a.sum);
}
const aMonth = (d: Data, c: Ctx, room?: number) => { const base = m(monthSummary(d, c).base); return room === undefined ? '' : room > 0 ? L(`You spend less than you earn: out of ${base} a month, in a normal month ${m(room)} is left over.`, `Gastas menos de lo que ganas: de ${base} al mes, en un mes normal te sobran ${m(room)}.`) : L(`You spend more than you earn: with ${base} a month, in a normal month you are ${m(-room)} short.`, `Gastas más de lo que ganas: con ${base} al mes, en un mes normal te faltan ${m(-room)}.`); };

/** An amount by a date: how much a month, if it fits, and the ways out when it doesn't. */
function pace(d: Data, today: string, what: string, amount: number, n: number): Brief {
  const c = ctxAt(today), each = amount / n, room = monthlyRoom(d, c), by = inMonths(today, n), cut = lastMonth(d, c, true)[0];
  let dates: Brief['dates'];
  const lines = [L(`To have ${what} by ${by} you have to save ${m(each)} each month.`, `Para completar ${what} en ${by} tienes que guardar ${m(each)} cada mes.`)];
  if (room === undefined) lines.push(L("There aren't enough months written down yet to know if it fits.", 'Todavía no hay suficientes meses anotados para saber si te alcanza.'));
  else if (room >= each) lines.push(L(`It fits, because in a normal month ${m(room)} is left over. You would still have ${m(room - each)} free each month.`, `Sí te alcanza, porque en un mes normal te sobran ${m(room)}. Todavía te quedarían libres ${m(room - each)} cada mes.`));
  else {
    const slow = room > 0 ? Math.ceil(amount / room) : 0;
    lines.push(room > 0 ? L(`That doesn't fit, because in a normal month only ${m(room)} is left over.`, `Eso no te alcanza, porque en un mes normal solo te sobran ${m(room)}.`) : L("That doesn't fit, because in a normal month nothing is left over.", 'Eso no te alcanza, porque en un mes normal no te sobra nada.'));
    if (slow && slow <= 120) dates = [by, inMonths(today, slow)].map(x => x.split(' ')[0]) as [string, string];
    if (dates) lines.push(L(`If you save those ${m(room)} each month, you get there in ${inMonths(today, slow)}.`, `Si guardas esos ${m(room)} cada mes, llegas en ${inMonths(today, slow)}.`));
    lines.push(L(`If you want it by ${by}, you have to spend less.`, `Si lo quieres en ${by}, tienes que bajar tus gastos.`) + (cut ? L(` The easiest to lower is ${cut.name}, which was ${m(cut.sum)} last month.`, ` Lo más fácil de bajar es ${cut.name}, que el mes pasado fue de ${m(cut.sum)}.`) : ''));
  }
  return { lines, dates, must: m(each), also: [m(amount), ...(room === undefined ? [] : [m(room), m(each - Math.max(0, room))])] };
}

/** An answer as a whole sentence: given "Spent in May: 800: 12 purchases", a small model copied it with its colons. */
function saidAs(a: Answer, r: Route, c: Ctx): string {
  const thing = r.about && r.about.kind !== 'goal' ? tr(r.about.name) : '', on = thing && L(` on ${thing}`, ` en ${thing}`), mo = (k: string) => monthName(k);
  const when = { today: L('today', 'hoy'), yesterday: L('yesterday', 'ayer'), week: L('this week', 'esta semana'), year: L('this year', 'este año'), last: L(`in ${mo(prevMonthKey(c.month))}`, `en ${mo(prevMonthKey(c.month))}`), month: L(`in ${mo(c.month)}`, `en ${mo(c.month)}`) }[r.period ?? (r.ask === 'week' ? 'week' : 'month')];
  const head = !a.big ? '' : r.ask === 'spent' || r.ask === 'week' ? L(`You spent ${a.big}${on} ${when}.`, `Gastaste ${a.big}${on} ${when}.`) : r.ask === 'bills' ? L(`You still have ${a.big} to pay this month.`, `Este mes te falta pagar ${a.big}.`) : r.ask === 'worth' ? L(`Your net worth is ${a.big}.`, `Tu patrimonio es de ${a.big}.`)
    : r.ask === 'compare' && a.bars?.length ? L(`You have spent ${a.big} ${a.bad ? 'more' : 'less'}${on} than last month by this day.`, `Llevas ${a.big} ${a.bad ? 'más' : 'menos'}${on} que el mes pasado a esta fecha.`) : r.ask === 'where' ? L(`What takes the most is ${a.big}.`, `Lo que más se lleva tu plata es ${a.big}.`) : r.ask === 'owed' ? (a.bad ? L(`You owe ${a.big} in total.`, `Debes ${a.big} en total.`) : L(`They owe you ${a.big} in total.`, `Te deben ${a.big} en total.`)) : undefined;
  return head === undefined ? answerFacts(a) : [head, r.ask === 'compare' && a.bars?.length ? '' : a.line].filter(Boolean).join(' ');
}

const EXACT = ['left', 'spent', 'bills', 'worth', 'compare'];
/** What this question needs, out of the same functions as the screens. Totals only: never a friend's name, an account or a single purchase. */
export function brief(d: Data, q: string, today: string, r: Route | undefined, people: { name: string; net: number }[], plan?: Plan): Brief {
  const c = ctxAt(today), n = monthsIn(q, today), room = monthlyRoom(d, c), left = leftNow(d, c), money = amountsIn(q)[0]?.value, lines: string[] = [], also = money ? [m(money)] : [];
  if (plan) {
    if (plan.cost && plan.months) return pace(d, today, plan.goal ? L(`your goal "${plan.name}"`, `tu meta "${plan.name}"`) : L(`your plan "${plan.name}"`, `tu plan "${plan.name}"`), plan.cost, plan.months);
    return { ask: plan.cost ? L('By when?', '¿Para cuándo?') : L('About how much money does it need?', '¿Más o menos cuánta plata necesita tener lista?'), lines: [plan.name], also };
  }
  const slow = (g: Data['goals'][number], a = room ?? 0) => (a > 0 ? Math.ceil(miss(g) / a) : 0);
  const goals = d.goals.filter(miss).sort((a, b) => miss(a) - miss(b)), g = goalOf(d, r);
  if (g && miss(g) && n && (r?.ask === 'goal' || !r)) {
    const b = pace(d, today, L(`your goal "${g.name}"`, `tu meta "${g.name}"`), miss(g), n); also.push(m(g.saved), m(g.target));
    return { ...b, also: [...b.also, ...also] };
  }
  if (r?.ask === 'goal' && g) {
    lines.push(L(`Your goal "${g.name}": ${m(g.saved)} saved of ${m(g.target)}`, `Tu meta "${g.name}": llevas ${m(g.saved)} de ${m(g.target)}`) + (miss(g) ? L(`, ${m(miss(g))} to go.`, `, te faltan ${m(miss(g))}.`) : L('. It is finished.', '. Ya está completa.')));
    if (miss(g) && slow(g)) lines.push(L(`In a normal month ${m(room!)} is left over. Saving that each month, you get there in ${inMonths(today, slow(g))}.`, `En un mes normal te sobran ${m(room!)}. Si los guardas cada mes, la completas en ${inMonths(today, slow(g))}.`));
    return { lines, also };
  }
  if (r?.ask === 'left' && !r.about && left.today !== undefined) return { lines: [L(`Today you can still spend ${m(left.today)}.`, `Hoy todavía puedes gastar ${m(left.today)}.`), L(`For this week you have ${m(left.week!)} left, and ${m(left.month!)} for the rest of the month, which is ${left.daysLeft} days.`, `Para esta semana te quedan ${m(left.week!)}, y para el resto del mes ${m(left.month!)}, que son ${left.daysLeft} días.`)], must: m(r.period === 'week' ? left.week! : r.period === 'month' ? left.month! : left.today), also };
  if (r?.sim) { const a = simAnswer(r.sim, today); return { show: true, lines: (a.facts ?? [a.line]).map(bare), also, must: a.big && /\d{3}/.test(a.big) ? bare(a.big) : undefined }; }
  if (r?.ask === 'chart') { const a = draw(d, r.want ?? {}, today); return { show: true, lines: (a.facts ?? [a.line]).map(bare), also, must: (a.chart?.guess !== undefined && a.want?.what !== 'goal') || !a.big ? undefined : bare(a.big) }; }
  const why = WHY.test(fold(q)) && !r?.about, up = catPie(d, c, 'month').rows.map(x => ({ name: tr(x.name), x: offUsual(x) ?? 0 })).filter(x => x.x > 0).sort((x, y) => y.x - x.x)[0];
  if (r?.ask === 'save' || (why && r && ['spent', 'where', 'compare'].includes(r.ask))) {
    const cut = lastMonth(d, c, true).slice(0, 3), tenth = roundAmt(sum(cut.map(x => x.sum)) * 0.1);
    if (cut.length) return { lines: [aMonth(d, c, room), L(`Last month you spent ${m(sum(lastMonth(d, c).map(x => x.sum)))}. What weighed most, apart from the fixed bills: ${cut.map(x => `${x.name} ${m(x.sum)}`).join(', ')}.`, `El mes pasado gastaste ${m(sum(lastMonth(d, c).map(x => x.sum)))}. Lo que más pesó, sin contar los gastos fijos: ${cut.map(x => `${x.name} ${m(x.sum)}`).join(', ')}.`),
      up ? L(`This month ${up.name} is ${m(up.x)} above your usual: start there.`, `Este mes ${up.name} va ${m(up.x)} por encima de lo que gastas siempre: empieza por ahí.`) : '', L(`You would save ${m(tenth)} each month by spending 10% less on that.`, `Ahorrarías ${m(tenth)} cada mes si gastas 10% menos en eso.`)].filter(Boolean), also };
  }
  const a = r && r.ask !== 'add' && r.ask !== 'chat' && r.ask !== 'goal' ? answer(d, r, people, today) : undefined;
  let fits: string | undefined;
  if (money && !/(al mes|mensual|cada mes|a month|monthly)/.test(fold(q)) && left.month !== undefined && (!r || r.ask === 'afford')) {
    const after = left.month - money, day = m(Math.round(after / Math.max(1, left.daysLeft))); fits = m(Math.abs(after));
    lines.push(after >= 0 ? L(`Yes, it fits: if you spend ${m(money)}, ${m(after)} is left for the rest of the month, ${day} a day.`, `Sí te alcanza: si gastas ${m(money)}, te quedan ${m(after)} para el resto del mes, ${day} al día.`) : L(`It doesn't fit: you can only spend ${m(left.month)} in the rest of the month, so you'd be ${m(-after)} short.`, `No te alcanza: en lo que queda del mes solo puedes gastar ${m(left.month)}, te faltarían ${m(-after)}.`));
  } else if (money && room !== undefined && !r) {
    // "They raised my rent 200 mil": what's left over shrinks. Otherwise it's more money coming in.
    const now = room + (/(arriendo|alquiler|cuota|administracion|servicios|colegio|seguro|matricula|\brent\b|\bfee|insurance|tuition|\bbill)/.test(fold(q)) ? -money : money), g0 = goals[0];
    lines.push(now < room ? L(`With ${m(money)} more to pay each month, ${now > 0 ? `${m(now)} would be left over` : `you'd be ${m(-now)} short each month`}; until now it was ${m(room)}.`, `Con ${m(money)} más por pagar cada mes, ${now > 0 ? `te sobrarían ${m(now)}` : `te faltarían ${m(-now)} cada mes`}; hasta ahora te sobraban ${m(room)}.`) : L(`In a normal month ${m(room)} is left over. With ${m(money)} more a month, it would be ${m(now)}.`, `En un mes normal te sobran ${m(room)}. Con ${m(money)} más al mes te sobrarían ${m(now)}.`));
    if (g0 && slow(g0, now)) lines.push(L(`Saving ${m(now)} each month you finish your goal "${g0.name}" in ${inMonths(today, slow(g0, now))}.`, `Guardando ${m(now)} cada mes completas tu meta "${g0.name}" en ${inMonths(today, slow(g0, now))}.`));
    const cut = lastMonth(d, c, true)[0]; if (now < room && cut) lines.push(L(`The easiest to lower is ${cut.name}, which was ${m(cut.sum)} last month.`, `Lo más fácil de bajar es ${cut.name}, que el mes pasado fue de ${m(cut.sum)}.`));
  } else if (a) {
    lines.push(bare(saidAs(a, r!, c)));
    const more = r!.ask === 'owed' ? [] : [...(a.rows ?? []).map(x => `${x.name} ${x.value}`), ...(r!.ask === 'where' ? (a.bars ?? []).slice(1).map(x => `${x.name} ${fmt(x.value)}`) : [])];
    if (more.length) lines.push(bare(more.join(', ')) + '.');
  }
  // What's behind it, for questions about spending, saving or nothing in particular.
  if (!r || ['where', 'compare', 'week', 'chat'].includes(r.ask)) {
    if (!money) lines.push(aMonth(d, c, room));
    const was = lastMonth(d, c);
    if (!money && was.length) lines.push(L(`Last month you spent ${m(sum(was.map(x => x.sum)))}, and ${was[0].name} weighed the most: ${m(was[0].sum)}.`, `El mes pasado gastaste ${m(sum(was.map(x => x.sum)))}, y lo que más pesó fue ${was[0].name}: ${m(was[0].sum)}.`));
    if (!money && (was.length || up)) lines.push(up ? L(`This month ${up.name} is ${m(up.x)} above your usual.`, `Este mes ${up.name} va ${m(up.x)} por encima de lo que gastas siempre.`) : L('This month nothing is above your usual.', 'Este mes nada va por encima de lo que gastas siempre.'));
    if (!r && left.month !== undefined && !money) lines.push(L(`You can still spend ${m(left.month)} in the rest of the month.`, `En lo que queda del mes todavía puedes gastar ${m(left.month)}.`));
    if (!r && goals[0] && !money) lines.push(L(`Your goal "${goals[0].name}" is missing ${m(miss(goals[0]))}.`, `A tu meta "${goals[0].name}" le faltan ${m(miss(goals[0]))}.`));
    if (!r && !d.settings.simple) { const debts = /\b(debo|deudas?|owe|debts?)\b/.test(fold(q)) ? netWorth(d).debts : 0; if (debts > 0) lines.push(L(`You owe ${m(debts)} in total.`, `Debes ${m(debts)} en total.`)); }
  }
  const big = a?.big && EXACT.includes(r!.ask) && /\d/.test(a.big) ? bare(a.big) : undefined;
  return { lines: lines.filter(Boolean), must: big ?? fits, also };
}

/** The goal they mean: the one they named, or the closest to done. */
const goalOf = (d: Data, r?: Route) => r?.about?.kind === 'goal' ? d.goals.find(x => x.id === r.about!.id) : d.goals.filter(miss).sort((a, b) => miss(a) - miss(b))[0];
/** That goal by that date, as a plan. */
export function goalPlan(d: Data, q: string, r: Route | undefined, today: string): Plan | undefined { const g = goalOf(d, r), months = monthsIn(q, today); return g && months ? { name: g.name, cost: miss(g), months, goal: g.id } : undefined; }
/** Questions that want an opinion or a reason: a table under the answer would be beside the point. */
const WHY = /(por ?que\b(?! me)|deberia|que pasa(ria)? si|conviene|consejo|que opinas|recomiend|ayudame a (pensar|decidir)|what if|\bwhy\b|should i|advice|recommend)/;
/** The table or bars that go under the answer, only when they show what was asked. */
export function cardFor(d: Data, q: string, r: Route | undefined, people: { name: string; net: number }[], today: string): Answer | undefined {
  if (r?.sim) return simAnswer(r.sim, today);
  if (!r || ['chat', 'add', 'plan'].includes(r.ask) || (r.ask !== 'chart' && WHY.test(fold(q)))) return;
  // "Save" without a folder above its usual talks about last month, and its bars are of this one.
  if (r.ask === 'save' && !catPie(d, ctxAt(today), 'month').rows.some(x => (offUsual(x) ?? 0) > 0)) return;
  if (r.ask === 'chart') return draw(d, r.want ?? {}, today);
  if (r.ask !== 'goal') { const a = answer(d, r, people, today); return a.big ? a : undefined; }
  const g = goalOf(d, r), n = monthsIn(q, today);
  if (!g) return;
  return n && miss(g) ? planAnswer(d, goalPlan(d, q, r, today)!, today) : answer(d, { ask: 'goal', about: { kind: 'goal', id: g.id, name: g.name } }, people, today);
}

/** Without the sentences that give the amount a month as if it were the whole ("reach 1.000.000 by July"), or with the month of the other way out ("save 450 and get there in July", when it's May). */
export const rightDates = (said: string, { must, dates }: Brief) => !must || !dates ? said
  : said.split(/(?<=[.!?…])\s+(?=[\p{Lu}¿¡"“])/u).filter(x => !x.includes(must) || (/\b(mes|mensual(es)?|mensualmente|months?|monthly)\b/i.test(x) && (dates[0] === dates[1] || !x.includes(dates[1]) || x.includes(dates[0])))).join(' ');
