// Shared helpers for the browser scripts in this folder (used by the ship-check and spanish-gaps agents).
// Needs the dev server running: `npm run dev -- --port 5199` in app/. Needs Playwright (preinstalled in Claude's cloud
// sessions; elsewhere: `npm i -D playwright && npx playwright install chromium`).
const { chromium } = require('playwright');

/** Outside services are blocked so tests never touch real data or quotas. */
const BLOCK = /^https:\/\/[^/]*(github\.io|finnhub|er-api|datos\.gov|googleapis|firebaseapp|firebasestorage|giphy|workers\.dev)/;

function args(defaults) {
  const out = { ...defaults };
  for (let i = 2; i < process.argv.length; i++) {
    const m = /^--([\w-]+)=(.*)$/.exec(process.argv[i]);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

/** Opens Pockets with the sample data loaded, at phone or desktop size, in light or dark, English or Spanish. */
// `date` ('2026-11-30') pretends today is that day (noon), to look at month and week edges.
async function openApp({ url = 'http://localhost:5199/', size = 'phone', theme = 'light', lang = 'en', date = '' } = {}) {
  // Linux (GitHub's computer) rounds each letter's width up unless told not to; iPhones and Macs don't, so amounts looked too wide there.
  const browser = await chromium.launch({ args: ['--font-render-hinting=none'] });
  const desk = size === 'desktop';
  const ctx = await browser.newContext(desk
    ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: theme }
    : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme });
  await ctx.addInitScript(l => { try { localStorage.setItem('pockets-lang', l); } catch { /* ignore */ } }, lang);
  const page = await ctx.newPage();
  if (date) await page.clock.setFixedTime(new Date(date + 'T12:00:00'));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(BLOCK, r => r.abort());
  await page.goto(url);
  await page.waitForTimeout(2500);
  // Install guide (phone) and welcome screen → "More options" → sample data.
  await page.locator('[role=dialog] button').last().click({ timeout: 1500 }).catch(() => {});
  if (desk) await page.locator('summary').first().click({ timeout: 3000 }).catch(() => {});
  else await page.getByText(/More options|Más opciones/).first().click({ timeout: 5000 });
  await page.waitForTimeout(400);
  await page.getByText(/Try it with sample data|Probar con datos de ejemplo/).first().click({ timeout: 5000 });
  await page.waitForTimeout(1500);
  for (let k = 0; k < 4; k++) { await page.evaluate(() => [...document.querySelectorAll('.banner button[aria-label]')].pop()?.click()); await page.waitForTimeout(300); }
  // Mark this month's recap as seen, or on days 1–10 it covers every shot.
  await page.evaluate(t => { const n = new Date(), m = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; window.__setData(x => ({ settings: { ...x.settings, theme: t, monthChange: m } })); window.__setUI({ monthChange: null }); }, theme);
  await page.waitForTimeout(300);
  return { browser, page, errors };
}

/**
 * Goes to one place in the app. Names:
 *   tab:home | tab:budget | tab:accounts | tab:calendar | tab:insights
 *   page:investments | page:social | page:<any ui.page value>
 *   sheet:<name>  e.g. sheet:add, sheet:settings, sheet:editPocket (id null), sheet:schedule (id null)
 *   sheet:<name>:<id>  e.g. sheet:pocket:groc, sheet:acct:<accountId>
 *   ask:<question>  the POCKETS Plus chat, with that question asked (nothing: just open)
 *   setup:<step>  the first-time setup at name | mode | currency | account | income | card | bills | pockets | limit | done, and its extras split | cats | touches
 */
async function go(page, where, wait = 700) {
  const [kind, name, id] = where.split(':');
  await page.evaluate(() => window.__setUI({ ask: undefined }));
  if (kind === 'ask') { await page.waitForTimeout(60); await page.evaluate(a => window.__setUI({ tab: 'home', page: null, sheet: null, ask: a }), name); return page.waitForTimeout(wait + 900); }
  if (kind === 'tab') await page.evaluate(n => window.__setUI({ tab: n, page: null, sheet: null }), name);
  else if (kind === 'page') await page.evaluate(n => window.__setUI({ page: n, sheet: null }), where.slice(5));
  else if (kind === 'sheet') await page.evaluate(([n, i]) => window.__setUI({ sheet: { name: n, id: i ?? null } }), [name, id]);
  else if (kind === 'setup') {
    await page.evaluate(n => { window.__setUI({ setup: false, sheet: null, page: null }); window.__setData(x => ({ settings: { ...x.settings, setupStep: n } })); }, name);
    await page.waitForTimeout(50);
    await page.evaluate(() => window.__setUI({ setup: true }));
  }
  else throw new Error('Unknown place: ' + where);
  await page.waitForTimeout(wait);
}

/** Names that are right as they are in Spanish too. */
const KEEP = /^(Pockets|Excel|English|Español|Netflix|Spotify|Internet|Bancolombia|Nu Cajita|Visa Gold|Mastercard Black|Sofía|Uber|Rappi|DiDi|Cabify|TuLlave recarga|Terpel gas|Éxito|Carulla|Juan Valdez|GIPHY|Finnhub|TRM|CDT|CDTs|COP|USD|E\.A\.|Fiducuenta|Trii|iPhone|Face ID|Touch ID|Google|OK|Total|General|Manual|Chat|GIF|Gas|Color|Normal)$/;
const ENGLISH = /(?<!\p{L})(the|and|of|to|for|your|you|this|that|with|from|in|on|is|are|it|an|not|add|new|edit|save|delete|left|spent|week|month|day|days|pocket|pockets|account|accounts|card|cards|income|expense|expenses|tap|pay|paid|budget|move|back|done|cancel|close|search|open|set|more|less|all|none|other|today|tomorrow)(?!\p{L})/iu;

/** Text on screen that is still in English (run it with the app in Spanish). */
async function englishLeft(page) {
  const found = await page.evaluate(() => {
    const out = [];
    const skip = n => n.closest('[translate=no],script,style');
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue.trim(); if (t && !skip(n.parentElement)) out.push(t); }
    document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el => {
      if (skip(el)) return;
      for (const k of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute(k); if (v) out.push(`[${k}] ${v}`); }
    });
    return out;
  });
  // Looks English: has an English-only word, and isn't a name, number, amount or date.
  return [...new Set(found)].filter(t => { const bare = t.replace(/^\[[\w-]+\] /, ''); return !KEEP.test(bare) && /[A-Za-z]{2}/.test(bare) && ENGLISH.test(bare.replace(/Pockets|Apple Pay/gi, '')); });
}

module.exports = { args, openApp, go, englishLeft };
