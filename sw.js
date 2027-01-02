/* Orbita Quiz SW v10.0 */
const SW_VERSION = 'sophia-v16-34-0';
const CACHE_NAME = SW_VERSION;
const ASSETS = [
  './',
  './anim3d.css?v=16.34.0',
  './app.css?v=16.34.0',
  './app.js?v=16.34.0',
  './board3d.js?v=16.34.0',
  './cards.css?v=16.34.0',
  './catalog.js?v=16.34.0',
  './egypt-world.js?v=16.34.0',
  './fantasy-world.css?v=16.34.0',
  './fantasy3d.js?v=16.34.0',
  './gestures.js?v=16.34.0',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './icon.svg',
  './img/album-cover.webp',
  './img/board-wow.webp',
  './img/cards/ancient-columns.svg',
  './img/cards/atom.svg',
  './img/cards/basketball-ball.svg',
  './img/cards/bowling-pin.svg',
  './img/cards/castle.svg',
  './img/cards/clapperboard.svg',
  './img/cards/compass.svg',
  './img/cards/crown.svg',
  './img/cards/cycling.svg',
  './img/cards/dice-six-faces-five.svg',
  './img/cards/dna1.svg',
  './img/cards/drama-masks.svg',
  './img/cards/earth-africa-europe.svg',
  './img/cards/egyptian-pyramids.svg',
  './img/cards/film-projector.svg',
  './img/cards/fizzing-flask.svg',
  './img/cards/game-console.svg',
  './img/cards/island.svg',
  './img/cards/light-bulb.svg',
  './img/cards/lyre.svg',
  './img/cards/microscope.svg',
  './img/cards/mountains.svg',
  './img/cards/musical-notes.svg',
  './img/cards/open-book.svg',
  './img/cards/owl.svg',
  './img/cards/paint-brush.svg',
  './img/cards/palette.svg',
  './img/cards/popcorn.svg',
  './img/cards/quill-ink.svg',
  './img/cards/ringed-planet.svg',
  './img/cards/rocket.svg',
  './img/cards/scroll-unfurled.svg',
  './img/cards/soccer-ball.svg',
  './img/cards/spartan-helmet.svg',
  './img/cards/tennis-racket.svg',
  './img/cards/treasure-map.svg',
  './img/cards/trophy-cup.svg',
  './img/cards/violin.svg',
  './img/cards/volcano.svg',
  './img/classic/1920s-boattail-speedster.glb',
  './img/classic/adventure-touring-motorcycle.glb',
  './img/classic/pirate-ship.glb',
  './img/classic/red-sports-car.glb',
  './img/classic/triplano-d-epoca.glb',
  './img/fire.svg',
  './img/laurel.svg',
  './img/react/1f340.svg',
  './img/react/1f389.svg',
  './img/react/1f3c6.svg',
  './img/react/1f422.svg',
  './img/react/1f44b.svg',
  './img/react/1f44d.svg',
  './img/react/1f44e.svg',
  './img/react/1f44f.svg',
  './img/react/1f47b.svg',
  './img/react/1f494.svg',
  './img/react/1f4a9.svg',
  './img/react/1f4aa.svg',
  './img/react/1f525.svg',
  './img/react/1f600.svg',
  './img/react/1f602.svg',
  './img/react/1f605.svg',
  './img/react/1f607.svg',
  './img/react/1f608.svg',
  './img/react/1f60d.svg',
  './img/react/1f60e.svg',
  './img/react/1f621.svg',
  './img/react/1f62c.svg',
  './img/react/1f62d.svg',
  './img/react/1f62e.svg',
  './img/react/1f631.svg',
  './img/react/1f634.svg',
  './img/react/1f643.svg',
  './img/react/1f64f.svg',
  './img/react/1f680.svg',
  './img/react/1f914.svg',
  './img/react/1f91e.svg',
  './img/react/1f923.svg',
  './img/react/1f92a.svg',
  './img/react/1f92f.svg',
  './img/react/1f970.svg',
  './img/react/1f973.svg',
  './img/react/1f984.svg',
  './img/react/1f9e0.svg',
  './img/react/2764.svg',
  './img/react/2b50.svg',
  './img/trophy.svg',
  './index.html',
  './install.js?v=16.34.0',
  './manifest.json',
  './mirror.js?v=16.34.0',
  './online.css?v=16.34.0',
  './online.js?v=16.34.0',
  './packs/animali_e_natura.sophia-pack.json',
  './packs/anni_80_e_90.sophia-pack.json',
  './packs/cartoni_anime.sophia-pack.json',
  './packs/cinema.sophia-pack.json',
  './packs/cucina_e_sapori.sophia-pack.json',
  './packs/disney_e_pixar.sophia-pack.json',
  './packs/index.json',
  './packs/italia.sophia-pack.json',
  './packs/misteri_e_leggende.sophia-pack.json',
  './packs/mitologia.sophia-pack.json',
  './packs/musica_italiana.sophia-pack.json',
  './packs/spazio.sophia-pack.json',
  './packs/sport.sophia-pack.json',
  './packs/videogiochi.sophia-pack.json',
  './polish.css?v=16.34.0',
  './quiz.json',
  './setup.js?v=16.34.0',
  './sophia_theme.css?v=16.34.0',
  './src/audio/sfx.js',
  './src/audio/voice.js',
  './src/constants.js',
  './src/data/packs.js',
  './src/data/quiz.js',
  './src/game/adaptive.js',
  './src/game/board.js',
  './src/game/daily.js',
  './src/game/dice-cam.js',
  './src/game/dice-detect.js',
  './src/game/dice-model/infer.js',
  './src/game/dice-model/weights.json',
  './src/game/dice-worker.js',
  './src/game/state.js',
  './src/ui/board-svg.js',
  './src/ui/themes.js',
  './src/utils/device.js',
  './src/utils/dom.js',
  './src/utils/storage.js',
  './themes.css?v=16.34.0',
  './vendor/GLTFLoader.js',
  './vendor/SkeletonUtils.js',
  './vendor/three.min.js',
  './version.json',
  './voice.js?v=16.34.0',
  './wow.css?v=16.34.0',
  './wow.js?v=16.34.0',
];

// modelli 3D fuori dall'elenco: cache a parte. Se cambi un .glb tieni il nome e alza questo numero.
const MODEL_CACHE = 'sophia-models-v2';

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
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== MODEL_CACHE).map((k) => caches.delete(k)))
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

// la pagina di riserva vale solo per le navigazioni: a uno script mancante non si risponde con dell'HTML
const fallback = (req) => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.endsWith('.glb')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const clone = res.clone(); caches.open(MODEL_CACHE).then((c) => c.put(req, clone)); }
      return res;
    })));
    return;
  }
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
        .catch(() => caches.match(req).then((c) => c || fallback(req)))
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
      }).catch(() => fallback(req))
    )
  );
});
