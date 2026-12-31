/* Orbita Quiz SW v10.0 */
const SW_VERSION = 'sophia-v13-02';
const CACHE_NAME = SW_VERSION;
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './quiz.json',
  './app.css?v=189',
  './app.js?v=143',
  './src/constants.js',
  './src/audio/sfx.js',
  './src/game/dice-model/weights.json',
  './src/game/dice-model/infer.js',
  './src/game/dice-cam.js',
  './src/game/dice-detect.js',
  './src/utils/storage.js',
  './src/utils/dom.js',
  './src/utils/device.js',
  './src/game/board.js',
  './src/game/state.js',
  './src/data/quiz.js',
  './src/ui/board-svg.js',
  './src/audio/voice.js',
  './packs/anni_80_e_90.sophia-pack.json',
  './packs/cartoni_anime.sophia-pack.json',
  './packs/sport.sophia-pack.json',
  './packs/italia.sophia-pack.json',
  './packs/disney_e_pixar.sophia-pack.json',
  './packs/musica_italiana.sophia-pack.json',
  './packs/cucina_e_sapori.sophia-pack.json',
  './packs/animali_e_natura.sophia-pack.json',
  './packs/misteri_e_leggende.sophia-pack.json',
  './src/game/daily.js',
  './src/game/adaptive.js',
  './src/data/packs.js',
  './polish.css?v=12',
  './anim3d.css?v=2',
  './gestures.js?v=1',
  './board3d.js?v=196',
  './vendor/three.min.js',
  './wow.js?v=116',
  './wow.css?v=117',
  './img/trophy.svg',
  './img/fire.svg',
  './img/laurel.svg',
  './img/board-wow.webp',
  './img/album-cover.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((c) => c.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION }));
        })
      )
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)))
        .then(() => {
          if (event.source) event.source.postMessage({ type: 'CACHE_CLEARED', version: SW_VERSION });
        })
    );
  }
  if (data.type === 'GET_VERSION' && event.source) {
    event.source.postMessage({ type: 'SW_VERSION', version: SW_VERSION });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const networkFirst =
    url.pathname.endsWith('index.html') ||
    url.pathname.endsWith('quiz.json') ||
    url.pathname.endsWith('app.js') ||
    url.pathname.endsWith('board3d.js') ||
    url.pathname.endsWith('app.css') ||
    url.pathname.endsWith('sw.js') ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('manifest.json');

  if (networkFirst) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) =>
      cached ||
      fetch(req).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    )
  );
});
