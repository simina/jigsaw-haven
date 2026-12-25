// Offline support: network-first for the app itself, falling back to the cached copy when offline.
// Wikimedia photos are cache-first, so a photo downloaded once can be played again without a connection.
const CACHE = 'jigsaw-haven-v9';
const PHOTO_CACHE = 'jigsaw-haven-photos-v1';
const MAX_PHOTOS = 400; // keeps thumbnails and full-size photos from growing the cache without limit
const ASSETS = ['./', 'index.html', 'css/style.css', 'js/engine.js', 'js/art.js', 'js/photos.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  const keep = [CACHE, PHOTO_CACHE];
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimPhotos(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PHOTOS; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  if (url.hostname === 'upload.wikimedia.org' || url.hostname === 'images.pexels.com') {
    e.respondWith(caches.open(PHOTO_CACHE).then(async cache => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      // only keep readable (CORS) responses: opaque ones can't be drawn on the puzzle canvas
      if (res.ok && res.type === 'cors') { cache.put(e.request, res.clone()).then(() => trimPhotos(cache)); }
      return res;
    }));
    return;
  }

  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
