// Kerangka aplikasi disimpan agar tetap terbuka saat sinyal jelek. Peta & alamat selalu dari jaringan.
const PREFIX = 'geotag-spj-', C = PREFIX + 'v3';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const SCOPE = new URL('./', self.registration.scope).pathname;
const okToCache = r => r && r.ok && !r.redirected && r.type === 'basic';

self.addEventListener('install', e => {
  // cache: 'reload' melewati cache HTTP agar versi baru benar-benar baru; hanya halaman yang wajib, ikon boleh gagal
  e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u =>
    fetch(new Request(u, { cache: 'reload' })).then(r => { if (okToCache(r)) return c.put(u, r); if (u === './') throw new Error('shell'); })
      .catch(err => { if (u === './') throw err; })))));
  self.skipWaiting();
});
// hanya hapus cache milik aplikasi ini (situs lain di domain github.io yang sama tidak disentuh)
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(SCOPE)) return;
  const nav = req.mode === 'navigate';
  const rel = u.pathname.slice(SCOPE.length);
  const isDoc = nav && (rel === '' || rel === 'index.html');
  const key = isDoc ? './' : req;   // satu entri kanonik untuk halaman aplikasi
  // Jaringan dulu, dibatasi 4 dtk termasuk isi respons (sinyal "ada tapi macet" tidak bikin layar putih)
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
  const net = (async () => {
    try {
      const r = await fetch(req, { signal: ctl.signal });
      const body = await r.arrayBuffer();
      const resp = new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
      const html = (r.headers.get('content-type') || '').includes('text/html');
      if (okToCache(r) && (isDoc ? html : !nav)) { const c = await caches.open(C); await c.put(key, resp.clone()); }
      return resp;
    } catch (err) { return null; } finally { clearTimeout(timer); }
  })();
  e.waitUntil(net);   // didaftarkan langsung, agar penyegaran cache tetap selesai walau cache yang dipakai
  e.respondWith(net.then(async r => {
    if (r && r.ok) return r;
    const c = await caches.open(C);   // baca dari cache aplikasi ini saja
    const hit = (await c.match(key)) || (nav ? await c.match('./') : null);
    return hit || r || new Response('Offline — buka lagi saat ada sinyal.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});
