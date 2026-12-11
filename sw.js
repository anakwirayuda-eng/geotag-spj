// Kerangka aplikasi disimpan agar tetap terbuka saat sinyal jelek. Peta & alamat selalu dari jaringan.
const PREFIX = 'geotag-spj-', C = PREFIX + 'v6';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const SCOPE = new URL('./', self.registration.scope).pathname;
const okToCache = r => r && r.status === 200 && !r.redirected && r.type === 'basic';
const isHtml = r => (r.headers.get('content-type') || '').includes('text/html');

self.addEventListener('install', e => {
  // cache: 'reload' melewati cache HTTP agar versi baru benar-benar baru; hanya halaman yang wajib, ikon boleh gagal
  e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u =>
    fetch(new Request(u, { cache: 'reload' })).then(r => { if (okToCache(r) && (u !== './' || isHtml(r))) return c.put(u, r); if (u === './') throw new Error('shell'); })
      .catch(err => { if (u === './') throw err; })))));
  self.skipWaiting();
});
// hanya hapus cache milik aplikasi ini (situs lain di domain github.io yang sama tidak disentuh)
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(SCOPE) || req.headers.has('range')) return;
  if (/^\/pindai(\/|$)/.test(u.pathname)) return;   // aplikasi saudara (Pindai SPJ) punya service worker sendiri
  const nav = req.mode === 'navigate';
  const rel = u.pathname.slice(SCOPE.length);
  const isDoc = nav && (rel === '' || rel === 'index.html');
  const key = isDoc ? './' : req;   // satu entri kanonik untuk halaman aplikasi
  // Jaringan dulu, dibatasi 4 dtk termasuk isi respons (sinyal "ada tapi macet" tidak bikin layar putih)
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
  let saving = null;
  const net = (async () => {
    try {
      const r = await fetch(req, { signal: ctl.signal });
      if (!okToCache(r)) return r;   // pengalihan, 204/304, galat: diteruskan apa adanya
      const body = await r.arrayBuffer();
      // isi sudah didekode browser → buang header kompresi/panjang lama (Safari gagal membaca bila dibiarkan)
      const h = new Headers(r.headers); h.delete('content-encoding'); h.delete('content-length');
      const resp = new Response(body, { status: 200, statusText: r.statusText, headers: h });
      if (isDoc ? isHtml(r) : !nav) { const copy = resp.clone(); saving = caches.open(C).then(c => c.put(key, copy)).catch(() => {}); }   // simpan di belakang; gagal simpan ≠ gagal tampil
      return resp;
    } catch (err) { return null; } finally { clearTimeout(timer); }
  })();
  e.waitUntil(net.then(() => saving));   // didaftarkan langsung, agar penyegaran cache tetap selesai walau cache yang dipakai
  e.respondWith(net.then(async r => {
    if (r && (r.ok || r.type === 'opaqueredirect')) return r;
    let hit = null;
    try { const c = await caches.open(C); hit = (await c.match(key)) || (nav ? await c.match('./') : null); } catch (e) {}   // cache aplikasi ini saja
    return hit || r || new Response('Offline — buka lagi saat ada sinyal.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});
