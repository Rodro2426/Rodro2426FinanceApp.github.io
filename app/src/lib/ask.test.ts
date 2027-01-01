import { beforeEach, describe, expect, it } from 'vitest';
import { acctsByUse, aboutIn, amountsIn, answer, bareReply, draftAnswers, keepKnown, langOf, leftNow, monthsIn, myPart, onlyKnown, planAnswer, planName, rangeIn, readExpenses, renamed, route, startPlan, withFolder } from './ask';
import { learnedNames } from './autofill';
import { ctxAt } from './dates';
import { monthlyRoom } from './ask';
import { allStats, fmt, monthExpenses } from './derive';
import { monthFixed } from './bills';
import { sampleData } from './seed';
import { getData, replaceData } from './store';
import { saveAnswers } from './shortcut';
import { draw, want } from './draw';
import { tidyChats } from './chats';
import { brief, cardFor, goalPlan, rightDates } from './think';
import { widgetDays, widgetSquares } from './widget';

const T = '2026-12-16';
const vals = (s: string) => amountsIn(s).map(x => x.value);
beforeEach(() => replaceData(sampleData(T)));
const people = [{ name: 'Mateo', friend: 'u1' }, { name: 'Sara' }];
const read = (s: string) => readExpenses(getData(), people, s, T);

describe('amounts, as people write them', () => {
  it.each([['30 mil de almuerzo', [30000]], ['45.900 en el D1', [45900]], ['60 lucas de polas', [60000]], ['80mil', [80000]], ['1,5 millones', [1500000]], ['2 palos', [2000000]], ['$ 25.000', [25000]], ['treinta y cinco mil', [35000]], ['doscientos mil', [200000]],
    ['2 cafés 8 mil', [8000]], ['almuerzo 25', [25000]], ['el 15 pagué 40 mil', [40000]], ['para 2028', []], ['en 6 meses', []], ['quiero 3 millones en 6 meses', [3000000]], ['nada', []]])('%s', (s, want) => expect(vals(s as string)).toEqual(want));
});

describe('expenses out of a sentence', () => {
  it('two at once, one of them shared', () => {
    const [a, b] = read('30 mil de almuerzo con Mateo, mitad y mitad, y 12 mil de taxi');
    expect([a.name, a.amt, a.who?.name, a.share, a.theirs]).toEqual(['Almuerzo', 30000, 'Mateo', 'half', false]);
    expect([b.name, b.amt, b.who, b.share]).toEqual(['Taxi', 12000, undefined, 'none']);
    expect(myPart(a)).toBe(15000);
  });
  it('the friend paid', () => { const [a] = read('Cine con Sara 34 mil, ella pagó, mitad y mitad'); expect([a.name, a.theirs, a.share, a.amt]).toEqual(['Cine', true, 'half', 34000]); });
  it('no friend is invented', () => { for (const s of ['unas polas 60 lucas en efectivo', 'ayer me gasté 45.900 en el D1', '20 lucas de empanadas']) expect(read(s)[0].who).toBeUndefined(); });
  it('keeps every amount and its name', () => {
    expect(read('tanqueé 80mil y pagué parqueadero 6000').map(x => [x.name, x.amt])).toEqual([['Tanqueé', 80000], ['Parqueadero', 6000]]);
    expect(read('taxi 12 mil almuerzo 20 mil').map(x => [x.name, x.amt])).toEqual([['Taxi', 12000], ['Almuerzo', 20000]]);
    expect(read('pan y leche 12 mil').map(x => [x.name, x.amt])).toEqual([['Pan y leche', 12000]]);
    expect(read('20 lucas de empanadas')[0].name).toBe('Empanadas');
  });
  it('the day and the account', () => {
    expect(read('ayer me gasté 45.900 en el D1')[0].date).toBe('2026-12-15');
    const cash = getData().accounts.find(a => a.type === 'cash'); if (cash) expect(read('polas 60 lucas en efectivo')[0].a).toBe(cash.id);
  });
  it('a folder the AI made up is ignored', () => { const [x] = read('purgante 15 mil'); expect(withFolder(getData(), x, 'Nope > Nada')).toBe(x); });
  it('saves through the shortcut, half with a friend', () => {
    const d = getData(), k = d.cats.find(y => y.subs.length)!, [x] = read('almuerzo raro con Mateo 30 mil, mitad'), r = saveAnswers(d, draftAnswers({ ...x, cat: k.name, sub: k.subs[0], p: d.pockets[0].id }), 'ask-1', 1e12)!;
    expect(r.expense.amt).toBe(15000); expect(r.expense.date).toBe(T); expect(r.expense.p).toBe(d.pockets[0].id);
    expect(r.data.debts!.some(z => z.exp === 'ask-1' && z.amt === 15000 && z.friend === 'u1')).toBe(true);
  });
});

describe('what it was paid with', () => {
  const buy = (a: string, n: number, date = T) => Array.from({ length: n }, (_, i) => ({ ...getData().expenses[0], id: `u${a}${i}`, a, date, ts: i, ruleId: undefined }));
  it('the account used most, not the last one or an old favourite', () => {
    const d = getData(), [x, y] = d.accounts.filter(a => !a.notMine), e = [...buy(x.id, 3), ...buy(y.id, 1).map(z => ({ ...z, ts: 99 })), ...buy(y.id, 9, '2020-01-01')];
    expect(readExpenses({ ...d, expenses: e }, [], 'taxi 10 mil', T)[0]).toMatchObject({ a: x.id, paid: false });
    expect(readExpenses({ ...d, expenses: e }, [], `taxi 10 mil con ${y.name}`, T)[0]).toMatchObject({ a: y.id, paid: true });
  });
  it('never an account that is not yours', () => { const d = getData(), x = d.accounts[0]; expect(acctsByUse({ ...d, accounts: d.accounts.map(a => (a.id === x.id ? { ...a, notMine: true } : a)), expenses: buy(x.id, 5) }, T).some(a => a.id === x.id)).toBe(false); });
});

describe('which question it was', () => {
  it.each([['¿Cuánto me queda hoy?', 'left'], ['en qué se me está yendo la plata', 'where'], ['me alcanza para unos tenis de 280 mil?', 'afford'], ['qué me falta por pagar', 'bills'], ['quién me debe plata', 'owed'], ['quiero mudarme en junio, qué hago?', 'plan'], ['gasté más que el mes pasado?', 'compare'],
    ['cómo hago para ahorrar más', 'save'], ['cuánto tengo en total', 'worth'], ['cuanto gaste en transporte el mes pasado', 'spent'], ['How much did I spend on coffee this week?', 'spent'], ['¿Cómo fue mi semana?', 'week'], ['almuerzo 25 mil', 'add'], ['le presté 50 mil a Andrés', 'add'], ['cuánto puedo gastar esta semana', 'left']])('%s', (s, ask) => expect(route(getData(), s as string)?.ask).toBe(ask));
  it('what it does not know goes to the AI', () => { expect(route(getData(), 'quién ganó el partido')).toBeUndefined(); expect(route(getData(), 'hola')).toBeUndefined(); });
  it('follows the thread', () => { const was = route(getData(), 'cuánto gasté en transporte'); expect(route(getData(), '¿y el mes pasado?', was)).toMatchObject({ ask: 'spent', period: 'last', about: was!.about }); });
});

describe('the numbers are the same as on the screens', () => {
  const ask = (s: string) => { const d = getData(); return answer(d, route(d, s)!, [{ name: 'Mateo', net: 20000 }, { name: 'Sara', net: -5000 }], T); };
  it('left today is Home and the widget', () => { const d = getData(); expect(ask('cuánto me queda hoy').big!.replace(/,00$/, '')).toBe(widgetDays(d, widgetSquares(d, T), T)[0].amount); });
  it('left in a pocket', () => { const p = allStats(getData(), ctxAt(T))[0]; expect(ask(`cuánto me queda en ${p.name}`).big).toBe(fmt(p.left)); });
  it('spent this month', () => expect(ask('cuánto he gastado este mes').big).toBe(fmt(monthExpenses(getData(), ctxAt(T)).filter(e => e.amt > 0 && e.sub !== 'Balance adjustment').reduce((a, e) => a + e.amt, 0))));
  it('left to pay', () => { const f = monthFixed(getData(), ctxAt(T)); if (f.due.length) expect(ask('qué me falta por pagar').big).toBe(fmt(f.left)); });
  it('can I afford it', () => { const left = leftNow(getData(), ctxAt(T)).month!; expect(ask('me alcanza para algo de 900 millones').big).toBe(fmt(900e6 - left)); expect(ask('me alcanza para algo de 900 millones').bad).toBe(true); });
  it('owed', () => expect(ask('quién me debe plata').big).toBe(fmt(15000)));
  it('about finds pockets and folders', () => { const k = getData().cats[0]; expect(aboutIn(getData(), `gasté en ${k.name}`)).toBeDefined(); });
});

describe('a plan', () => {
  it('asks for what is missing, then divides', () => {
    const d = getData(), p = startPlan('quiero mudarme en junio', T); expect(p).toEqual({ name: 'Mudarme', cost: undefined, months: 6 });
    expect(planAnswer(d, p, T).big).toBeUndefined();
    const a = planAnswer(d, { ...p, cost: 6000000 }, T); expect(a.big).toBe(fmt(1000000)); expect(a.steps!.at(-1)!.value).toBe(fmt(6000000)); expect(a.go![0].goal).toEqual({ name: 'Mudarme', target: 6000000, months: 6 });
  });
  it.each([['en 6 meses', 6], ['en un año', 12], ['para junio', 6], ['enero de 2028', 13], ['para diciembre', 12], ['ya', undefined]])('%s', (s, n) => expect(monthsIn(s as string, T)).toBe(n));
  it('names', () => { expect(planName('quiero ahorrar 3 millones para un viaje a Cartagena en 6 meses')).toMatch(/viaje a Cartagena/i); });
});

describe('the AI never brings its own numbers', () => {
  it('only the ones it was given', () => {
    expect(onlyKnown('Te quedan $ 45.000 hoy.', 'Left: $ 45.000')).toBe(true); expect(onlyKnown('Te quedan $ 54.000 hoy.', 'Left: $ 45.000')).toBe(false);
    expect(onlyKnown('Ahorra 5 mil.', 'nada')).toBe(false); expect(onlyKnown('Piensa en 3 cosas.', 'nada')).toBe(true);
  });
});

describe('what the AI gets to think with', () => {
  const think = (q: string) => { const d = getData(), r = route(d, q); return { d, r, b: brief(d, q, T, r, [], undefined), card: cardFor(d, q, r, [], T) }; };
  it('a goal by a date: the amount a month first, the same in the table', () => {
    const { d, b, card } = think('¿Cuánto tengo que guardar mes a mes para completar mi objetivo para marzo?'), g = [...d.goals].sort((x, y) => (x.target - x.saved) - (y.target - y.saved))[0];
    const each = fmt((g.target - g.saved) / 3).replace(/[.,]00$/, '');
    expect(b.must).toBe(each); expect(b.lines[0]).toContain(each); expect(b.lines[0]).toContain(g.name); expect(card!.big!.replace(/[.,]00$/, '')).toBe(each);
  });
  it('left today is the screen number', () => expect(think('¿Cuánto me queda hoy?').b.must).toBe(fmt(leftNow(getData(), ctxAt(T)).today!).replace(/[.,]00$/, '')));
  it('rent going up leaves less, a raise leaves more', () => {
    const up = think('me subieron el arriendo 200 mil al mes, qué hago'), pay = think('me ofrecieron un trabajo que paga 200 mil más al mes, qué hago');
    expect(up.r).toBeUndefined(); expect(pay.r).toBeUndefined(); expect(up.b.lines[0]).toMatch(/more to pay/); expect(pay.b.lines[0]).toMatch(/would be/);
  });
  it('an opinion has no table, a plan only asks for what is missing', () => { expect(think('¿Debería comprarme unos tenis de 280 mil?').card).toBeUndefined(); expect(brief(getData(), 'un plan', T, undefined, [], { name: 'Mudarme' }).ask).toMatch(/money/); });
  it('sentences with a number of its own are dropped', () => expect(keepKnown('Te quedan $45.000. Ahorra $9.999 ya. Vas bien.', '$ 45.000,00')).toBe('Te quedan $45.000. Vas bien.'));
  it('a goal asked again with more time is still that goal, not a new one', () => {
    const d = getData(), p = goalPlan(d, 'para marzo', undefined, T)!, a = planAnswer(d, { ...p, months: p.months! * 2 }, T);
    expect(a.go![0].goal).toBeUndefined(); expect(a.go![0].sheet).toEqual({ name: 'goal', id: p.goal });
  });
  it('an amount with the month of the other way out is dropped', () => {
    const b = { lines: [], also: [], must: '$450.000', dates: ['mayo', 'julio'] as [string, string] };
    expect(rightDates('Guarda $450.000 cada mes para llegar en julio. Junta $450.000 para mayo. Vas bien.', b)).toBe('Vas bien.');
    expect(rightDates('Guarda $450.000 al mes para mayo. Con menos llegas en julio.', b)).toBe('Guarda $450.000 al mes para mayo. Con menos llegas en julio.');
  });
});

describe('Spanish or English, whatever the app is in', () => {
  it.each([['¿Cuánto me queda hoy?', 'es'], ['almuerzo 20 mil', 'es'], ['How much do I have left today?', 'en'], ['lunch 20 thousand', 'en'], ['Lunch with Mateo, 30,000 pesos, split in half.', 'en'], ['hi', 'en'], ['hola', 'es'], ['Uber 20,000', undefined]])('%s', (s, want) => expect(langOf(s as string)).toBe(want));
  it.each([['thirty thousand', [30000]], ['forty-five thousand', [45000]], ['two hundred thousand', [200000]], ['a hundred and twenty thousand', [120000]], ['1.5 million', [1500000]], ['three million', [3000000]], ['lunch 20k', [20000]]])('%s', (s, want) => expect(vals(s as string)).toEqual(want));
  it('expenses said in English', () => {
    const [a] = read('Lunch with Mateo, 30,000 pesos, split in half.'); expect([a.name, a.amt, a.who?.name, a.share]).toEqual(['Lunch', 30000, 'Mateo', 'half']);
    expect(read('Yesterday, I paid 12,000 for a taxi and 45,000 for groceries.').map(x => [x.name, x.amt, x.date])).toEqual([['Taxi', 12000, '2026-12-15'], ['Groceries', 45000, '2026-12-15']]);
    const [b] = read('I spent 60 thousand on dinner with Sara, she paid'); expect([b.name, b.amt, b.who?.name, b.theirs]).toEqual(['Dinner', 60000, 'Sara', true]);
    expect(read('20 thousand on coffee last night')[0]).toMatchObject({ name: 'Coffee', amt: 20000, date: '2026-12-15' });
  });
  it.each([['how much do I have left today', 'left'], ['where is my money going', 'where'], ['do I have enough for a 280 thousand pair of shoes?', 'afford'], ['what do I still have to pay', 'bills'], ['who owes me money', 'owed'], ["let's make a plan", 'plan'], ['did I spend more than last month?', 'compare'], ['how can I save more', 'save'], ['lunch 25 thousand', 'add']])('%s', (s, ask) => expect(route(getData(), s as string)?.ask).toBe(ask));
  it('dates', () => { expect(monthsIn('in four months', T)).toBe(4); expect(monthsIn('in a year', T)).toBe(12); expect(monthsIn('how much do I save a month', T)).toBeUndefined(); expect(monthsIn('en un año', T)).toBe(12); });
  it('a name you have filed before fills in the rest', () => { const d = getData(), e = learnedNames(d).find(l => l.options.some(o => o.cat && o.cat !== 'Uncategorized'))!, [x] = read('zzz 20 mil'); const r = renamed(d, x, e.name); expect([r.amt, r.sure]).toEqual([20000, true]); expect(r.cat).not.toBe(''); });
});

describe('what the message is, before the AI', () => {
  const ask = (q: string, was?: Parameters<typeof route>[2]) => { const d = getData(); d.goals[0].name = 'FEP'; return route(d, q, was, '2026-12-31'); };
  it('a goal you have is not a new plan', () => {
    expect(ask('From the money I have today how much will I have to save up to march to go to the fep')).toMatchObject({ ask: 'goal', about: { name: 'FEP' } });
    expect(ask('So month to month up to March how much should I save')?.ask).toBe('goal');
    expect(ask('quiero ahorrar 6 millones para una moto')?.ask).toBe('plan');
  });
  it('said as done with an amount is an expense, and keeps its name', () => {
    expect(ask('I spent 200,000 pesos on a Coke on school today')?.ask).toBe('add');
    const [x] = read('I spent 200,000 pesos on a Coke on school today'); expect([x.name, x.amt, x.who]).toEqual(['Coke', 200000, undefined]);
    expect(read('le presté 50 mil a Andrés')[0].who?.name).toBe('Andrés');
    expect(read('cena 60 mil en el centro')[0].name).toBe('Cena');
    expect(read('me gasté 18 mil en un tinto y una empanada').map(x => [x.name, x.amt])).toEqual([['Tinto y una empanada', 18000]]);
  });
  it('a pending plan only takes what it asked for', () => {
    for (const q of ['unos 6 millones', 'about 6 million', 'en 6 meses', 'by July', 'necesito 6 millones para la moto']) expect(bareReply(q, 'Comprar moto'), q).toBe(true);
    for (const q of ['I spent 200,000 pesos on a Coke on school today', 'almuerzo 25 mil', '¿me alcanza para unos tenis de 280 mil?']) expect(bareReply(q, 'Comprar moto'), q).toBe(false);
  });
});

describe('the months they name', () => {
  it.each([['how the spending will look from January to march', '2026-12-31', '2027-01', '2027-03'], ['cuánto gasté de enero a marzo', '2026-12-31', '2026-01', '2026-03'], ['desde enero hasta marzo', '2026-06-10', '2026-01', '2026-03'], ['until March', '2026-12-31', '2026-12', '2027-03'], ['últimos 3 meses', '2027-01-14', '2026-11', '2027-01'],
    ['next 3 months', '2026-12-31', '2027-01', '2027-03'], ['de noviembre a enero', '2027-02-10', '2026-11', '2027-01'], ['cuánto voy a gastar en enero', '2026-12-31', '2027-01', '2027-01'], ['in May', '2026-12-31', '2026-05', '2026-05'], ['este año', '2026-12-31', '2026-01', '2026-12']])('%s', (q, t, from, to) => expect(rangeIn(q, t)).toEqual({ from, to }));
  it('"may" the verb is not a month', () => expect(rangeIn('I may buy it', T)).toBeUndefined());
});

describe('charts', () => {
  const pic = (q: string, t = T) => draw(getData(), want(getData(), q, t), t);
  it('the months to come are the usual ones and start where the past ends', () => {
    const d = getData(), a = pic('graph how my spending will look from January to March', '2026-12-31'), room = monthlyRoom(d, ctxAt('2026-12-31'))!;
    expect(a.chart).toMatchObject({ shape: 'bars', guess: 0 }); expect(a.chart!.labels).toHaveLength(3);
    // The same "normal month" as everywhere else in the assistant.
    a.chart!.series[0].values.forEach(v => expect(Math.abs(v - (4800000 - room))).toBeLessThan(1));
    expect(a.facts!.join(' ')).toContain("haven't happened yet");
  });
  it('by folder adds up to what was spent in the month', () => {
    const a = pic('gráfica de torta de mis gastos por categoría'), total = monthExpenses(getData(), ctxAt(T)).filter(e => e.amt > 0).reduce((x, e) => x + e.amt, 0);
    expect(a.chart!.shape).toBe('pie'); expect(a.chart!.series[0].values.reduce((x, y) => x + y, 0)).toBeCloseTo(total, 0); expect(a.big).toBe(fmt(total));
  });
  it('a goal goes from what is saved to all of it', () => {
    const g = getData().goals[0], a = pic(`dibuja mi meta ${g.name} hasta marzo`), v = a.chart!.series[0].values;
    expect(v[0]).toBe(g.saved); expect(v[v.length - 1]).toBe(g.target); expect(v).toHaveLength(4);
  });
  it('"and by week?" keeps what was being drawn', () => {
    const first = want(getData(), 'chart of my income', T), then = want(getData(), 'and by week?', T, first); expect([then.what, then.split]).toEqual(['income', 'week']);
  });
  it('never breaks, with any kind or an empty app', () => {
    const qs = ['spending by day', 'spending by week', 'income', 'income and spending', 'my savings', 'net worth', 'my goal', 'my pockets', 'my accounts', 'spending by pocket', 'spending next 3 months', 'spending next month by category', 'net worth next 6 months', 'spending in 2024'];
    const ok = () => qs.forEach(q => { const a = pic('chart of ' + q); expect(a.line, q).toBeTruthy(); [...(a.chart?.series.flatMap(s => s.values) ?? []), ...(a.bars ?? []).map(b => b.value)].forEach(n => expect(Number.isFinite(n), q).toBe(true)); a.chart?.series.forEach(s => expect(s.values).toHaveLength(a.chart!.labels.length)); });
    ok(); replaceData({ ...getData(), expenses: [], incomes: [], goals: [], accounts: [], bills: [], pockets: [] }); ok();
  });
});

describe('chats', () => {
  it('keeps the newest, without the empty ones or an answer that never came', () => {
    const c = (i: number, wait?: boolean) => ({ id: 'c' + i, at: i, turns: [{ id: 'q' + i, q: 'hola', wait }] });
    const got = tidyChats([...Array.from({ length: 40 }, (_, i) => c(i)), { id: 'x', at: 99, turns: [] }, c(98, true)]);
    expect(got[0].id).toBe('c39'); expect(got.every(x => x.turns.length)).toBe(true); expect(got.length).toBeLessThanOrEqual(30);
  });
});
