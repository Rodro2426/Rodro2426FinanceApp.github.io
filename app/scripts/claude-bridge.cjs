// Only for the owner's Mac, while testing: lets the app's assistant think with the Claude program installed here (`claude`, signed
// in with their own plan) instead of a paid key. Run: node scripts/claude-bridge.cjs   Then build the app with
// VITE_AGENT=http://localhost:8787/ai (see docs/plus.md). Never for other people: the real app uses the Worker with its own key.
//
// It speaks like Claude's API: the app sends the conversation and its tools, gets the answer as it's written, and when Claude
// wants a tool, the app runs it and sends the result back. Claude here has no other tools: no files, no commands, no web.
const http = require('http'), https = require('https'), os = require('os'), fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process'), { randomUUID, timingSafeEqual } = require('crypto');
const PORT = Number(process.env.PORT || 8787), MODEL = process.env.MODEL || 'claude-sonnet-5-6', EFFORT = process.env.EFFORT || 'low';
// Any web page open on this Mac could knock here: only the app's own addresses get in.
const FROM = /^(pockets:\/\/app|http:\/\/localhost:\d+)$/, HOST = new RegExp(`^(localhost|127\\.0\\.0\\.1):${PORT}$`);
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'pockets-claude-')), claude = process.env.CLAUDE_BIN || execFileSync('which', ['claude']).toString().trim();
const runs = new Map(), log = (...x) => console.log(new Date().toLocaleTimeString(), ...x);

/** One question: a Claude process, alive while the app runs the tools it asks for. */
function start(body) {
  const [model, effort] = body.quick ? ['claude-haiku-5-5', 'medium'] : [MODEL, EFFORT], run = { id: randomUUID(), model, tools: body.tools, fixed: body.system.length + JSON.stringify(body.tools).length, calls: new Map(), fresh: [], n: 0, rounds: [], t0: Date.now() }, past = body.messages.slice(0, -1), last = body.messages[body.messages.length - 1].content;
  const text = Array.isArray(last) ? JSON.stringify({ type: 'user', message: { role: 'user', content: last } }) + '\n' : (past.length ? `EARLIER IN THIS CONVERSATION\n${past.map(m => `${m.role === 'user' ? 'Them' : 'You'}: ${m.content}`).join('\n')}\n\nWHAT THEY SAY NOW\n` : '') + last;
  const env = Object.fromEntries(['HOME', 'PATH', 'USER', 'LANG', 'TMPDIR'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  run.p = spawn(claude, ['-p', '--model', model, '--effort', effort, '--system-prompt', `${body.system}\n\n${body.about || ''}`, '--tools', '', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { pockets: { type: 'http', url: `http://127.0.0.1:${PORT}/mcp/${run.id}` } } }), '--allowedTools', 'mcp__pockets', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', ...(Array.isArray(last) ? ['--input-format', 'stream-json'] : []), '--output-format', 'stream-json', '--include-partial-messages', '--verbose'], { cwd: empty, env: { ...env, ENABLE_TOOL_SEARCH: 'false' }, stdio: ['pipe', 'pipe', 'pipe'] });
  run.p.stdin.end(text); let rest = '', err = '';
  run.p.stderr.on('data', x => { err += x; });
  run.p.stdout.on('data', x => { rest += x; const l = rest.split('\n'); rest = l.pop(); for (const s of l) if (s.trim()) heard(run, JSON.parse(s)); });
  run.p.on('close', () => { if (!run.over) finish(run, 'error', err.trim().slice(0, 200) || 'Claude stopped'); });
  runs.set(run.id, run); return run;
}
/** What it would cost through the Worker: the rules and tools read from memory, each round saving only what's new. An estimate; the plan isn't charged by question. */
function cost(run) {
  const [IN, OUT, READ] = /haiku/.test(run.model) ? [0.1, 0.5, 0.1] : [2, 10, 0.05]; let kept = Math.round(run.fixed / 3.6), sum = 0;
  for (const [i, o] of run.rounds) { sum += (Math.min(kept, i) * READ + Math.max(0, i - kept) * 1.25) * IN + o * OUT; kept = i; }
  return sum / 1e6;
}
const send = (run, e) => run.res?.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
function heard(run, x) {
  if (x.type === 'system' && x.subtype === 'init') {
    // Without the app's tools it would answer blind: better to fail, and the app says so.
    const on = x.mcp_servers?.find(m => m.name === 'pockets')?.status; if (on !== 'connected') { log('no tools:', on); finish(run, 'error', 'no tools'); return; }
  }
  if (x.type === 'stream_event') {
    const e = x.event;
    if (e.type === 'message_start') { const u = e.message.usage; run.rounds.push([u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), 0]); }
    else if (e.type === 'message_delta' && e.usage && run.rounds.length) run.rounds[run.rounds.length - 1][1] = e.usage.output_tokens;
    if (e.type === 'content_block_start' && e.content_block.type === 'text') { run.at = run.n++; send(run, { type: 'content_block_start', index: run.at, content_block: { type: 'text', text: '' } }); }
    else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') send(run, { type: 'content_block_delta', index: run.at, delta: e.delta });
  } else if (x.type === 'result') { run.over = true; log(x.is_error ? 'failed:' : 'answered', run.model, x.is_error ? String(x.result).slice(0, 160) : '', `${((Date.now() - run.t0) / 1000).toFixed(1)}s`, `rounds ${JSON.stringify(run.rounds)}`, `about US$${cost(run).toFixed(4)}`); finish(run, x.is_error ? 'error' : 'end_turn', x.result); }
}
/** Closes this stretch of the answer: because it's over, or because the app has tools to run. */
function finish(run, stop, why) {
  if (stop === 'error') send(run, { type: 'error', error: { message: String(why) } });
  else { send(run, { type: 'message_delta', delta: { stop_reason: stop } }); send(run, { type: 'message_stop' }); }
  run.res?.end(); run.res = undefined;
  if (stop !== 'tool_use') { run.over = true; runs.delete(run.id); run.p.kill(); }
}
/** Claude wants a tool: several asked for together go to the app together. */
function wants(run, name, input) {
  return new Promise(done => {
    const id = `toolu_${run.id}_${run.calls.size}`; run.calls.set(id, done); run.fresh.push({ type: 'tool_use', id, name, input }); flush(run);
  });
}
function flush(run) {
  clearTimeout(run.soon);
  run.soon = setTimeout(() => {
    if (!run.res || !run.fresh.length) return;
    const gone = run.fresh.some(b => b.name === 'hand_over' || b.name === 'found');
    for (const b of run.fresh.splice(0)) { const index = run.n++; log('  tool', b.name); send(run, { type: 'content_block_start', index, content_block: { ...b, input: {} } }); send(run, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input ?? {}) } }); send(run, { type: 'content_block_stop', index }); }
    finish(run, 'tool_use');
    // Handed over, or a receipt already read: the app never comes back to this.
    if (gone) { log('  that was all', run.model, `${((Date.now() - run.t0) / 1000).toFixed(1)}s`, `about US$${cost(run).toFixed(4)}`); run.over = true; runs.delete(run.id); run.p.kill(); }
  }, 120);
}
const read = req => new Promise((ok, no) => { let s = ''; req.on('data', x => { s += x; if (s.length > 14e6) { req.destroy(); no(new Error('too big')); } }); req.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { no(e); } }); });

// For the owner's own iPhone on the same Wi-Fi: PHONE=<folder with key.pem, cert.pem and secret> opens a second door, encrypted,
// that only answers to whoever knows the secret. The test app carries the secret and accepts only that certificate.
const PHONE = process.env.PHONE, file = n => fs.readFileSync(path.join(PHONE, n)), secret = PHONE && Buffer.from(`/ai/${file('secret').toString().trim()}`);
const knows = url => { const u = Buffer.from(url); return u.length === secret.length && timingSafeEqual(u, secret); };

const serve = phone => async (req, res) => {
  const origin = req.headers.origin, json = (x, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  if (phone ? !knows(req.url) || origin !== 'pockets://app' : !HOST.test(req.headers.host || '')) return json({ error: 'no' }, 403);
  try {
    // Claude's side: the app's tools, as an MCP server.
    const mcp = !phone && /^\/mcp\/([\w-]+)$/.exec(req.url);
    if (mcp) {
      const run = runs.get(mcp[1]); if (origin) return json({ error: 'no' }, 403);
      // Not 403: Claude would take it as "sign in first" and remember it for the next questions.
      if (!run) return json({ error: 'over' }, 404);
      if (req.method !== 'POST') return json({ error: 'no' }, 405);
      const m = await read(req), reply = result => json({ jsonrpc: '2.0', id: m.id, result });
      if (m.id === undefined) { res.writeHead(202); return res.end(); }
      if (m.method === 'initialize') return reply({ protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'app', version: '1' } });
      if (m.method === 'tools/list') return reply({ tools: run.tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.input_schema, annotations: { readOnlyHint: true } })) });
      if (m.method === 'tools/call') { const r = await wants(run, m.params.name, m.params.arguments); return reply({ content: [{ type: 'text', text: r.content }], isError: !!r.is_error }); }
      return json({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'no such method' } });
    }
    if (!FROM.test(origin || '')) return json({ error: 'no' }, 403);
    res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (req.method !== 'POST' || (!phone && req.url !== '/ai')) return json({ error: 'no' }, 404);
    const body = await read(req), last = body.messages[body.messages.length - 1];
    let run; const back = Array.isArray(last.content) && last.content.some(b => b.type === 'tool_result') ? last.content : undefined;
    if (back) { run = runs.get(/^toolu_([\w-]{36})_/.exec(back[0]?.tool_use_id || '')?.[1]); if (!run) return json({ error: 'that question is over' }, 409); } else { run = start(body); log('asked'); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); run.res = res; run.n = 0; res.flushHeaders();
    // The app closed, or gave up: no point in going on.
    res.on('close', () => { if (run.res === res) { run.res = undefined; run.over = true; runs.delete(run.id); run.p.kill(); } });
    for (const b of back ?? []) { run.calls.get(b.tool_use_id)?.(b); run.calls.set(b.tool_use_id, undefined); }
    flush(run);
  } catch (e) { if (!res.headersSent) json({ error: e.message }, 400); else res.end(); }
};
http.createServer(serve(false)).listen(PORT, '127.0.0.1', () => log(`Claude is listening for the app on ${PORT} (${MODEL}, ${EFFORT})`));
if (PHONE) https.createServer({ key: file('key.pem'), cert: file('cert.pem') }, serve(true)).listen(PORT + 1, () => log(`and for the iPhone on ${PORT + 1}`));
process.on('exit', () => { for (const r of runs.values()) r.p.kill(); fs.rmSync(empty, { recursive: true, force: true }); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
