// Port to Port telefon sürümü: uygulama dosyalarını ve görülen harita parçalarını önbelleğe alır (internetsiz çalışma)
const VERSION = '0.4.0-mxshqyy1';
const APP = 'p2p-app-' + VERSION, TILES = 'p2p-tiles-v1';
const FILES = ["api-shim.js","app.js","apple-touch-icon.png","data/land.bin.gz","data/land10km.json","data/ports.json","i18n.js","icon-192.png","icon-512.png","index.html","manifest.webmanifest","style.css","vendor/fonts/inter-latin-400-normal.woff2","vendor/fonts/inter-latin-500-normal.woff2","vendor/fonts/inter-latin-600-normal.woff2","vendor/fonts/inter-latin-ext-400-normal.woff2","vendor/fonts/inter-latin-ext-500-normal.woff2","vendor/fonts/inter-latin-ext-600-normal.woff2","vendor/fonts/inter-tight-latin-600-normal.woff2","vendor/fonts/inter-tight-latin-700-normal.woff2","vendor/fonts/inter-tight-latin-ext-600-normal.woff2","vendor/fonts/inter-tight-latin-ext-700-normal.woff2","vendor/fonts.css","vendor/leaflet/images/layers-2x.png","vendor/leaflet/images/layers.png","vendor/leaflet/images/marker-icon-2x.png","vendor/leaflet/images/marker-icon.png","vendor/leaflet/images/marker-shadow.png","vendor/leaflet/leaflet.css","vendor/leaflet/leaflet.js","vendor/qrcode.js","worker.js","./"];
self.addEventListener('install', e => { e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('p2p-app-') && k !== APP).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
let tileCount = 0;
async function trimTiles(c) {
  if (++tileCount % 50) return;
  const keys = await c.keys();
  if (keys.length > 4000) for (const k of keys.slice(0, keys.length - 4000)) await c.delete(k);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Harita parçaları: önce önbellek, yoksa internetten al ve sakla
  if (/(^|\.)tile\.openstreetmap\.org$|^tiles\.openseamap\.org$/.test(u.hostname)) {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok || r.type === 'opaque') { c.put(e.request, r.clone()); trimTiles(c); } return r; }
      catch { return new Response('', { status: 404 }); }
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  // Büyük veri dosyaları ve kütüphaneler: önce önbellek
  if (/\/(data|vendor)\//.test(u.pathname)) { e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request))); return; }
  // Sayfa ve kod: internet varsa en yenisi, yoksa önbellek
  e.respondWith((async () => {
    try {
      const r = await Promise.race([fetch(e.request), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))]);
      if (r.ok) { const c = await caches.open(APP); c.put(e.request, r.clone()); }
      return r;
    } catch { return (await caches.match(e.request, { ignoreSearch: true })) || (await caches.match('./')) || Response.error(); }
  })());
});
