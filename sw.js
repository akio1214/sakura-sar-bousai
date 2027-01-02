// 電波が弱いときでも開けるように、このサイトのファイルを端末に残す（気象庁や地図のデータは残さない）
const V = 'bousai-20270102c';
// index.html は書かない（Cloudflare が「/」へ転送し、転送された応答は保存しても画面に使えないため）
const SHELL = ['./', 'css/style.css', 'vendor/leaflet.css', 'vendor/leaflet.js', 'js/boot.js', 'js/app.js', 'js/util.js', 'js/icons.js', 'js/ash.js', 'js/today.js', 'js/learn.js', 'js/pulse.js', 'js/ground.js', 'js/settings.js', 'data/eruptions.json', 'data/ash_model.json', 'data/learn.json', 'data/pulse.json', 'data/events.json', 'data/earthquakes.json', 'data/cross_section.json', 'data/analyses.json', 'ar/models.json', 'icons/logo.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.includes('/ar/models/')) return;
  // まず新しいものを取りに行き、だめなら残しておいたものを使う
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(k => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
