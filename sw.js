// Offline-Betrieb: zuerst das Netz (höchstens 3 Sekunden), sonst die gespeicherte Version.
const CACHE = 'belegdruck-11';
const DATEIEN = ['./', 'style.css?v=11', 'druck.js?v=11', 'app.js?v=11', 'qrcode.js?v=11', 'plz.js?v=11', 'scan.js?v=11', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('belegdruck-') && n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Die Texterkennung ist groß und ändert sich nicht: zuerst aus dem Speicher
  if (u.pathname.includes('/scan/')) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); return; }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const alt = await c.match(e.request) || (e.request.mode === 'navigate' ? await c.match('./') : undefined);
    const netz = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!alt) return netz;
    netz.catch(() => {});
    return Promise.race([netz.catch(() => alt), new Promise(ok => setTimeout(ok, 3000, alt))]);
  })());
});
