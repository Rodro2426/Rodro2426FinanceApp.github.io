// What the page tells Apple's bar in the iPhone app (src/lib/native.ts), with a stand-in for the app. Dev server running:
//   node scripts/native-bar.cjs
const assert = require('node:assert');
const { openApp, go } = require('./lib.cjs');
(async () => {
  const { browser, page } = await openApp();
  await page.addInitScript(() => { window.__bar = []; window.webkit = { messageHandlers: { pockets: { postMessage: m => window.__bar.push(m) } } }; });
  await page.reload(); await page.waitForTimeout(2500);
  const bar = () => page.evaluate(() => window.__bar.at(-1));
  let b = await bar();
  assert(b.show && b.at === 0 && b.tabs.length === 6 && b.add, 'home shows the bar');
  assert(b.tabs.every(t => t.icon.length > 200 && t.label && t.name), 'every tab has a drawing and a name');
  await page.evaluate(() => document.querySelector('.tabbar nav>[data-tour="tab-budget"]').click()); await page.waitForTimeout(700);
  b = await bar(); assert(b.show && b.tabs[b.at].label === 'tab-budget', 'a tap on Apple\'s bar changes the tab');
  await page.evaluate(() => document.querySelector('.tabbar .add-flower').click()); await page.waitForTimeout(900);
  assert(!(await bar()).show, 'a sheet hides it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  assert((await bar()).show, 'closing the sheet brings it back');
  await go(page, 'page:investments'); await page.waitForTimeout(900);
  assert(!(await bar()).show, 'a full page hides it');
  await browser.close(); console.log('native bar: ok');
})().catch(e => { console.error(e.message); process.exit(1); });
