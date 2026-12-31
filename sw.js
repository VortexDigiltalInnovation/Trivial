/* Orbita Quiz SW v10.0 */
const SW_VERSION = 'sophia-v15-8-voce';
const CACHE_NAME = SW_VERSION;
const ASSETS = [
  './',
  './online.js?v=2',
  './online.css?v=2',
  './voice.js?v=1',
  './img/avatars/a1.svg',
  './img/avatars/a2.svg',
  './img/avatars/a3.svg',
  './img/avatars/a4.svg',
  './img/avatars/a5.svg',
  './img/avatars/a6.svg',
  './img/avatars/a7.svg',
  './img/avatars/a8.svg',
  './img/avatars/a9.svg',
  './img/avatars/a10.svg',
  './img/avatars/a11.svg',
  './img/avatars/a12.svg',
  './img/avatars/a13.svg',
  './img/avatars/a14.svg',
  './img/avatars/a15.svg',
  './img/avatars/a16.svg',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './quiz.json',
  './app.css?v=190',
  './app.js?v=156',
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
  './anim3d.css?v=3',
  './fantasy-world.css?v=1',
  './gestures.js?v=1',
  './board3d.js?v=213',
  './vendor/three.min.js',
  './wow.js?v=116',
  './wow.css?v=117',
  './img/trophy.svg',
  './img/fire.svg',
  './img/laurel.svg',
  './img/board-wow.webp',
  './img/album-cover.webp',
  './cards.css?v=2',
  './sophia_theme.css?v=2',
  './img/cards/earth-africa-europe.svg',
  './img/cards/compass.svg',
  './img/cards/mountains.svg',
  './img/cards/island.svg',
  './img/cards/treasure-map.svg',
  './img/cards/volcano.svg',
  './img/cards/spartan-helmet.svg',
  './img/cards/castle.svg',
  './img/cards/crown.svg',
  './img/cards/ancient-columns.svg',
  './img/cards/scroll-unfurled.svg',
  './img/cards/egyptian-pyramids.svg',
  './img/cards/atom.svg',
  './img/cards/microscope.svg',
  './img/cards/fizzing-flask.svg',
  './img/cards/dna1.svg',
  './img/cards/ringed-planet.svg',
  './img/cards/rocket.svg',
  './img/cards/palette.svg',
  './img/cards/quill-ink.svg',
  './img/cards/violin.svg',
  './img/cards/drama-masks.svg',
  './img/cards/paint-brush.svg',
  './img/cards/lyre.svg',
  './img/cards/soccer-ball.svg',
  './img/cards/basketball-ball.svg',
  './img/cards/tennis-racket.svg',
  './img/cards/trophy-cup.svg',
  './img/cards/cycling.svg',
  './img/cards/bowling-pin.svg',
  './img/cards/film-projector.svg',
  './img/cards/clapperboard.svg',
  './img/cards/popcorn.svg',
  './img/cards/game-console.svg',
  './img/cards/musical-notes.svg',
  './img/cards/dice-six-faces-five.svg',
  './img/cards/owl.svg',
  './img/cards/open-book.svg',
  './img/cards/light-bulb.svg',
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
    url.pathname.includes('/src/') ||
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
