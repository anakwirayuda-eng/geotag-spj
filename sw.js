// Kerangka aplikasi disimpan agar tetap terbuka saat sinyal jelek. Peta & alamat selalu dari jaringan.
const PREFIX = 'geotag-spj-', C = PREFIX + 'v2';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL))); self.skipWaiting(); });
// hanya hapus cache milik aplikasi ini (situs lain di domain github.io yang sama tidak disentuh)
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  const nav = req.mode === 'navigate';
  const key = nav ? './' : req;   // satu entri kanonik untuk halaman
  // jaringan dulu (maks 3,5 dtk, supaya sinyal "ada tapi macet" tidak bikin layar putih), lalu cache
  const net = fetch(req).then(r => {
    if (r.ok && r.type === 'basic') { const cp = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(key, cp))); }
    return r;
  });
  const timed = Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))]);
  e.respondWith(timed.then(r => r.ok ? r : caches.match(key).then(c => c || r))
    .catch(() => caches.match(key).then(c => c || (nav ? caches.match('./') : null)).then(c => c || net)));
});
