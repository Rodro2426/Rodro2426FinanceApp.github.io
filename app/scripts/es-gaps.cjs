// Finds text that is still in English when the app runs in Spanish.
//   node scripts/es-gaps.cjs                      (all main places)
//   node scripts/es-gaps.cjs --places=tab:home,sheet:editPocket
// Prints each untranslated text once, with where it was seen. Text inside [translate=no] (chats, notes) is skipped,
// and so are amounts, dates, and brand or proper names listed in KEEP (lib.cjs).
const { args, openApp, go, englishLeft } = require('./lib.cjs');

const ALL = [
  'tab:home', 'tab:budget', 'tab:accounts', 'tab:calendar', 'tab:insights', 'page:investments', 'page:social',
  'sheet:add', 'sheet:settings', 'sheet:search', 'sheet:notifications', 'sheet:schedule', 'sheet:editPocket', 'sheet:addAcct',
  'sheet:newGoal', 'sheet:cloud', 'sheet:export', 'sheet:priceSettings', 'sheet:pocket:groc', 'sheet:move:groc', 'sheet:cover', 'sheet:reconcile'
];

(async () => {
  const a = args({ places: ALL.join(','), url: 'http://localhost:5199/', size: 'phone' });
  const { browser, page, errors } = await openApp({ url: a.url, lang: 'es', size: a.size });
  const seen = new Map();
  for (const where of a.places.split(',')) {
    try { await go(page, where); } catch (e) { console.log('could not open', where); continue; }
    for (const t of await englishLeft(page)) { if (!seen.has(t)) seen.set(t, new Set()); seen.get(t).add(where); }
  }
  for (const [t, w] of seen) console.log(`${t}    <- ${[...w].join(', ')}`);
  console.log(`\n${seen.size} untranslated text(s).`);
  if (errors.length) console.log('page errors:', errors.join(' | '));
  await browser.close();
})();
