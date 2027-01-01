// What the page tells Apple's bar in the iPhone app (src/lib/native.ts), with a stand-in for the app. Dev server running:
//   node scripts/native-bar.cjs
const assert = require('node:assert');
const { openApp, go } = require('./lib.cjs');
(async () => {
  const { browser, page } = await openApp({ date: '2026-12-31' }); // not a payday: its window would cover the bar
  await page.addInitScript(() => { window.__bar = []; window.webkit = { messageHandlers: { pockets: { postMessage: m => window.__bar.push(m) } } }; });
  await page.reload(); await page.waitForTimeout(2500);
  const bar = () => page.evaluate(() => window.__bar.findLast(m => 'show' in m));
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
  await page.evaluate(() => document.querySelector('.page [data-back]').click()); await page.waitForTimeout(90);
  const at = await page.evaluate(() => ['.page', '.main > .scroller:not(.page)'].map(q => new DOMMatrix(getComputedStyle(document.querySelector(q)).transform)));
  assert(at[0].m41 > 0 && at[1].m41 < 0 && at[0].a === 1, 'going back: the page slides right and the one under it comes along, without shrinking');
  assert((await bar()).show, 'it comes back while the page is still leaving');
  await go(page, 'tab:home', 900);
  assert(!(await bar()).pill, 'no number on top while the band is there');
  await page.evaluate(() => { document.querySelector('.main > .scroller:not([aria-hidden])').scrollTop = 400; }); await page.waitForTimeout(150);
  await page.evaluate(() => { document.querySelector('.main > .scroller:not([aria-hidden])').scrollTop = 700; }); await page.waitForTimeout(700);
  b = await bar(); assert(b.pill?.value && b.pill.word && b.mini, 'scrolled down: the number on top and the bar folded');
  await page.evaluate(() => window.__setData(x => { const n = new Date(), date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; return { notifications: [{ id: 'nb', kind: 'budget', date, title: 'Groceries', body: 'Almost there' }, ...x.notifications] }; })); await page.waitForTimeout(700);
  b = await bar(); assert(b.notice?.title === 'Groceries' && b.notice.icon.length > 200 && b.notice.ink.length === 3, 'today\'s notice');
  await page.evaluate(() => document.querySelector('.notice .bye').click()); await page.waitForTimeout(700);
  assert((await bar()).notice?.title !== 'Groceries', 'thrown away');
  // A finger swipes to the next tab: Apple's mark goes along.
  await go(page, 'tab:accounts', 800);
  const cdp = await page.context().newCDPSession(page), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: 600 }] });
  await page.evaluate(() => { window.__bar.length = 0; });
  await touch('touchStart', 330); for (let x = 310; x > 90; x -= 20) await touch('touchMove', x);
  const mid = await page.evaluate(() => window.__bar.filter(m => 'slide' in m));assert(mid.length > 3 && mid.at(-1).slide > 1.3, 'the mark follows the swipe');
  await touch('touchEnd'); await page.waitForTimeout(900);
  b = await bar(); assert(b.at === 2, 'and stays on the new tab');
  // A sheet pulled down from its content, not only from the bar on top.
  await go(page, 'sheet:cloud', 900);
  const box = await page.locator('.sheet-panel').boundingBox(), pull = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: 200, y }] });
  const y0 = box.y + 90; await pull('touchStart', y0); for (let d = 10; d < box.height * 0.5; d += 25) await pull('touchMove', y0 + d);
  await pull('touchEnd'); await page.waitForTimeout(700);
  assert(!(await page.locator('.sheet-panel').count()), 'pulling its content down closes a sheet');
  // The first-time setup's buttons are Apple's too, and step aside for a sheet or the keypad.
  const start = () => page.evaluate(() => window.__bar.findLast(m => 'start' in m).start.map(x => x.id).sort().join());
  await go(page, 'setup:income', 900);
  assert.equal(await start(), 'back,main,small', 'the setup shows its three buttons');
  assert(!(await bar()).show, 'and no bar under them');
  await page.evaluate(() => document.querySelector('.su-type').click()); await page.waitForTimeout(700);
  assert.equal(await start(), '', 'the keypad covers them');
  await browser.close(); console.log('native bar: ok');
})().catch(e => { console.error(e.message); process.exit(1); });
