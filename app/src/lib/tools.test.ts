// The assistant that thinks: its tools give the app's own numbers, and friends' names stay on the phone.
import { describe, expect, it, vi } from 'vitest';
import { readStream, think, veil } from './agent';
import { goesOnWith, needsThought } from './ask';
import { told } from './chats';
import { calc, GUIDE, newDesk, project, useTool } from './tools';
import { ES_WORDS } from './es';
import { sampleData } from './seed';

vi.mock('./brain', async real => ({ ...(await real<typeof import('./brain')>()), AGENT: 'http://localhost:1/ai' }));
const today = '2026-12-31', desk = () => newDesk(sampleData(today), today, [{ name: 'Mateo Ruiz', net: 12500 }], [{ name: 'Mateo Ruiz' }]);
const run = (d: ReturnType<typeof desk>, name: string, x: unknown) => JSON.parse(useTool(d, name, x).text);

describe('sums', () => {
  it('reads arithmetic in the right order and refuses anything else', () => {
    expect(calc('2+3*4')).toBe(14); expect(calc('(3200000 - 1850000)/6')).toBe(225000); expect(calc('-2^2')).toBe(-4); expect(calc('2^3^2')).toBe(512); expect(calc('1000*15%')).toBe(150); expect(calc('8--3')).toBe(11);
    for (const bad of ['alert(1)', '2+', '1/0', '(1+2', '1,5+2', '']) expect(() => calc(bad)).toThrow();
  });
  it('adds interest month by month, and says when the money runs out', () => {
    const a = project({ start: 1e7, annual_rate: 10, months: 12 }, today);
    expect(a.end).toBeCloseTo(1.1e7, 0); expect(a.interest[1]).toBeCloseTo(79741, 0); expect(a.labels[1]).toBe('2027-01');
    const b = project({ start: 1000, annual_rate: 0, months: 12, flows: [{ amount: 100, from_month: 1, to_month: 3 }, { amount: -400, from_month: 2, every: 2 }] }, today);
    expect(b.balance.slice(0, 5)).toEqual([1000, 1100, 800, 900, 500]); expect(b.runs_out).toBe('2027-08');
  });
});

describe('looking things up', () => {
  it('totals the same in every way of adding up', () => {
    const d = desk(), by = (g: string) => run(d, 'transactions', { type: 'expense', group_by: g, limit: 150 });
    const whole = by('none').total; expect(whole).toBeGreaterThan(0);
    for (const g of ['folder', 'subfolder', 'pocket', 'account', 'name', 'weekday', 'month', 'week', 'day']) { const r = by(g); expect(r.total).toBe(whole); if (!r.not_shown) expect(r.table.total.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(whole, 0); }
    expect(run(d, 'overview', {}).net_worth.total).toBeDefined();
  });
  it('draws from another tool\'s table, and says what is wrong instead of drawing nothing', () => {
    const d = desk(), r = run(d, 'project', { start: 1e6, annual_rate: 9, months: 120 });
    expect(r.labels.length).toBeLessThan(15);
    useTool(d, 'show_chart', { title: 'x', shape: 'line', labels_from: `${r.ref}.labels`, series: [{ name: 'a', values_from: `${r.ref}.balance` }] });
    expect(d.chart!.labels.length).toBe(61); expect(d.chart!.series[0].values[60]).toBe(r.end);
    expect(useTool(d, 'show_chart', { title: 'x', shape: 'bars', labels: ['a'], series: [{ name: 'a', values: [1, 2] }] }).bad).toBe(true);
    expect(useTool(d, 'show_chart', { title: 'x', shape: 'bars', labels_from: 'r9.labels', series: [] }).bad).toBe(true);
  });
  it('only prepares expenses: whole, with the friend, and never in the future', () => {
    const d = desk(); useTool(d, 'note_expenses', { items: [{ name: 'Sushi', amount: 80000, friend: 'mateo', date: '2027-05-01' }, { name: 'Nada', amount: 0 }] });
    expect(d.drafts).toHaveLength(1); expect(d.drafts![0]).toMatchObject({ amt: 80000, date: today, share: 'half', who: { name: 'Mateo Ruiz' } });
  });
});

describe('what it is told', () => {
  it('says who owes whom, and what is free after fixed bills and everyday spending', () => {
    const o = run(newDesk(sampleData(today), today, [{ name: 'Juan', net: 78000 }, { name: 'Ana', net: -500 }], []), 'overview', {}), u = o.usual_month;
    expect(o.people_who_must_pay_the_user).toEqual([{ name: 'Juan', amount: 78000 }]); expect(o.people_the_user_must_pay).toEqual([{ name: 'Ana', amount: 500 }]);
    expect(u.fixed_bills).toBe(1611800); expect(u.free).toBe(u.income - u.fixed_bills - u.everyday_spending);
  });
  it('a fixed bill the app wrote down is not counted as everyday spending too', () => {
    const d = sampleData(today), before = run(newDesk(d, today, [], []), 'overview', {}).usual_month, one = d.expenses.find(e => e.date.startsWith('2026-11'))!;
    const after = run(newDesk({ ...d, expenses: [...d.expenses, { ...one, id: 'rent', amt: 1400000, ruleId: 'b5' }] }, today, [], []), 'overview', {}).usual_month;
    expect(after).toEqual(before);
    const m = run(newDesk(d, today, [], []), 'months', { count: 2 }); expect(m.everyday_spending[0]).toBe(before.everyday_spending); expect(m.fixed_bills_in_spending[0]).toBe(0);
  });
  it('only a plain expense stays on the phone', () => {
    for (const q of ['23 mil en un burrito', 'Gasté 30 mil en taxi', 'lunch 12000', 'uber 15k y café 6 mil']) expect(needsThought(q)).toBe(false);
    for (const q of ['me bajaron el sueldo a 4 millones, qué recorto', 'quiero ahorrar 2 millones', 'mi arriendo subió 200 mil', 'gasté 45 mil en cine, ¿me pasé?', 'they cut my salary to 4000']) expect(needsThought(q)).toBe(true);
  });
});

describe('what leaves the phone', () => {
  it('hides friends and puts them back', () => {
    const v = veil(['Ana María', 'Ana Torres', 'Mateo Ruiz', 'José']);
    expect(v.hide('¿Cuánto me debe mateo? Y José, y Ana María; la banana no')).toBe('¿Cuánto me debe Friend3? Y Friend4, y Friend1; la banana no');
    expect(v.show(v.hide('Mateo Ruiz te debe'))).toBe('Mateo Ruiz te debe');
  });
});

it('puts a streamed answer together, tools included, even when it arrives in pieces', async () => {
  const text = [{ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } }, { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 't', name: 'months', input: {} } }, { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"cou' } }, { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'nt":3}' } }, { type: 'content_block_stop', index: 1 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' }].map(x => `event: ${x.type}\ndata: ${JSON.stringify(x)}\n\n`).join('');
  const bits = (s: string) => new Response(new ReadableStream({ start(c) { const b = new TextEncoder().encode(s); for (let i = 0; i < b.length; i += 7) c.enqueue(b.slice(i, i + 7)); c.close(); } }));
  expect(await readStream(bits(text), () => {})).toEqual({ stop: 'tool_use', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 't', name: 'months', input: { count: 3 } }] });
  await expect(readStream(bits(text.slice(0, -40)), () => {})).rejects.toThrow();
});

it('the small one hands over what needs judgement, and nothing it prepared stays', async () => {
  const sent: { quick: boolean; tools: { name: string }[]; messages: unknown[] }[] = [], say = (...l: object[]) => new Response(l.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''));
  const uses = (name: string, input: object) => say({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name, input } }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' });
  const replies = [uses('note_expenses', { items: [{ name: 'Moto', amount: 9000000, folder: 'Other' }] }), uses('hand_over', {}), say({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: 'Ahorra.' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' })];
  vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { sent.push(JSON.parse(o.body)); return replies.shift(); });
  const d = desk();
  try { expect(await think('¿compro la moto?', [], d, () => {})).toBe('Ahorra.'); } finally { vi.unstubAllGlobals(); }
  expect(sent.map(s => s.quick)).toEqual([true, true, false]); expect(sent[2].messages).toHaveLength(1); expect(sent[2].tools.some(x => x.name === 'hand_over')).toBe(false); expect(d.drafts).toBeUndefined();
});

it('sends the last three messages, and the rest only when it looks', async () => {
  const sent: { messages: { content: string }[] }[] = []; vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { sent.push(JSON.parse(o.body)); return new Response([{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: 'Ya.' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' }].map(e => `data: ${JSON.stringify(e)}\n\n`).join('')); });
  const d = { ...desk(), past: 'Them: q1' };
  try { await think('¿y eso?', [1, 2, 3, 4, 5].map(n => ({ q: `q${n}`, a: `a${n}` })), d, () => {}); } finally { vi.unstubAllGlobals(); }
  expect(sent[0].messages.map(m => m.content)).toEqual(['(2 earlier messages not shown, see earlier_chat)\nq3', 'a3', 'q4', 'a4', 'q5', 'a5', '¿y eso?']); expect(useTool(d, 'earlier_chat', {}).text).toBe('Them: q1');
});
it('a correction keeps what was prepared before, and says so if something was left out', () => {
  const d = desk(); useTool(d, 'note_expenses', { items: [{ name: 'Mercado', amount: 50000, folder: 'Other' }, { name: 'Taxi', amount: 20000, folder: 'Other' }] });
  const t = { id: 'x', q: 'q', drafts: d.drafts }; expect(told(t)).toMatch(/NOT saved yet: Mercado 50000, .*Taxi 20000/); expect(told({ ...t, saved: ['e'] })).toMatch(/^\(Saved/);
  d.pending = d.drafts!; expect(useTool(d, 'note_expenses', { items: [{ name: 'Mercado', amount: 60000, folder: 'Other' }] }).text).toMatch(/took the place of Taxi 20000/);
  expect(useTool(d, 'note_expenses', { items: [{ name: 'Mercado', amount: 60000, folder: 'Other' }, { name: 'Taxi', amount: 20000, folder: 'Other' }] }).text).not.toMatch(/took the place/);
  expect(['no, fueron 60', 'y 20 mil en taxi', 'ponlo con la Visa'].every(goesOnWith)).toBe(true); expect(['taxi 20 mil', 'gasté 50 mil en mercado', 'nota 5 mil'].some(goesOnWith)).toBe(false);
});

it('the guide to the app only names buttons that exist, with their Spanish', () => {
  const es = new Set(ES_WORDS.split('\n').map(l => l.split('|')[0])), named = [...GUIDE.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]);
  expect(named.length).toBeGreaterThan(30); expect(named.filter(l => !es.has(l))).toEqual([]);
  expect(JSON.stringify(useTool(desk(), 'app_guide', {}))).not.toContain('[Budget]');
});
