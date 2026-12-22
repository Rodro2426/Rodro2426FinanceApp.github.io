// Pockets background script. Two jobs: keep a copy of the app's own files, so it opens fast and without a signal, and show
// lock-screen notifications (and open the right screen when one is tapped). It never stores your data or anyone's messages.
//
// Updates can't get stuck behind the copy: the page itself is always asked for first (the copy is only for when there's no
// signal, or none in 4 seconds), and files in assets/ change their name whenever their content changes.
const STORE = 'pockets-files-1', PAGE = new URL('./', self.registration.scope).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

/** Saves a copy and lets go of the oldest ones, so files from old versions don't pile up on the phone. */
async function keep(key, res) {
  try {
    const box = await caches.open(STORE);
    await box.put(key, res);
    const all = await box.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - 120)).map(k => box.delete(k)));
  } catch { /* storage full: the app just loads from the internet */ }
}
const copyOf = key => caches.open(STORE).then(b => b.match(key)).catch(() => undefined);

/** The internet first; the copy if it fails, or (for the page) takes over 4 seconds. */
async function fresh(e, key, slow) {
  const net = fetch(e.request).then(r => { if (r.ok) e.waitUntil(keep(key, r.clone())); return r; });
  const late = slow ? new Promise(ok => setTimeout(async () => { const c = await copyOf(key); if (c) ok(c); }, slow)) : new Promise(() => {});
  try { return await Promise.race([net, late]); } catch (x) { const c = await copyOf(key); if (c) return c; throw x; }
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Only the app's own files. The website (site/) and the "is there a newer version?" check always go to the internet.
  if (e.request.method !== 'GET' || !u.href.startsWith(PAGE)) return;
  const path = u.href.slice(PAGE.length).split(/[?#]/)[0];
  if (path.startsWith('site/') || path === 'version.json') return;
  if (path === '' || path === 'index.html') { if (e.request.mode === 'navigate') e.respondWith(fresh(e, PAGE, 4000)); return; }
  if (/^assets\/.+-[\w-]{8}\.\w+$/.test(path)) {
    e.respondWith(copyOf(e.request).then(c => c || fetch(e.request).then(r => { if (r.ok) e.waitUntil(keep(e.request, r.clone())); return r; })));
    return;
  }
  if (/\.(svg|png|jpg|webp|woff2|webmanifest)$/.test(path)) e.respondWith(fresh(e, e.request));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Pockets', {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || '' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.url) || '';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      w.postMessage({ type: 'open', url: link });
      return w.focus();
    }
    return self.clients.openWindow(new URL('./' + link, self.registration.scope).href);
  })());
});
