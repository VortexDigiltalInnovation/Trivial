/* Orbita Quiz SW v10.0 */
const SW_VERSION = 'sophia-v16-21-0';
const CACHE_NAME = SW_VERSION;
const ASSETS = [
  './',
  './img/classic/1920s-boattail-speedster.glb',
  './img/classic/cane-corso-dog.glb',
  './img/classic/1960s-luxury-sedan.glb',
  './img/classic/adventure-touring-motorcycle.glb',
  './img/classic/triplano-d-epoca.glb',
  './img/classic/pirate-ship.glb',
  './img/classic/fantasy-flying-ship.glb',
  './img/react/1f44f.svg',
  './img/react/1f602.svg',
  './img/react/1f62e.svg',
  './img/react/1f525.svg',
  './img/react/1f422.svg',
  './img/react/1f340.svg',
  './img/react/1f600.svg',
  './img/react/1f923.svg',
  './img/react/1f60d.svg',
  './img/react/1f60e.svg',
  './img/react/1f914.svg',
  './img/react/1f92f.svg',
  './img/react/1f62d.svg',
  './img/react/1f621.svg',
  './img/react/1f631.svg',
  './img/react/1f634.svg',
  './img/react/1f92a.svg',
  './img/react/1f973.svg',
  './img/react/1f607.svg',
  './img/react/1f608.svg',
  './img/react/1f643.svg',
  './img/react/1f605.svg',
  './img/react/1f62c.svg',
  './img/react/1f970.svg',
  './img/react/1f44d.svg',
  './img/react/1f44e.svg',
  './img/react/1f4aa.svg',
  './img/react/1f64f.svg',
  './img/react/1f91e.svg',
  './img/react/1f44b.svg',
  './img/react/1f389.svg',
  './img/react/1f3c6.svg',
  './img/react/2764.svg',
  './img/react/1f494.svg',
  './img/react/2b50.svg',
  './img/react/1f4a9.svg',
  './img/react/1f47b.svg',
  './img/react/1f984.svg',
  './img/react/1f680.svg',
  './img/react/1f9e0.svg',
  './mirror.js?v=1',
  './online.js?v=15',
  './online.css?v=8',
  './themes.css?v=3',
  './src/ui/themes.js',
  './voice.js?v=2',
  './fantasy3d.js?v=4',
  './img/pawns/creatura-viverna.glb',
  './img/pawns/drago-nero.glb',
  './img/pawns/guerriera-elfica.glb',
  './img/pawns/guerriero-barbaro.glb',
  './img/pawns/incantatrice-fantasy.glb',
  './img/pawns/nano-guerriero.glb',
  './img/pawns/personaggio-paladino-fantasy.glb',
  './img/pawns/regina-fantasy-con-scettro.glb',
  './img/pawns/signore-dei-demoni-anime.glb',
  './img/fantasy/antico-libro-degli-incantesimi.glb',
  './img/fantasy/diorama-di-villaggio-fantasy.glb',
  './img/fantasy/fortezza-degli-orchi-low-poly.glb',
  './img/fantasy/forziere-in-legno-chiuso.glb',
  './img/fantasy/forziere-mimic-fantasy.glb',
  './img/fantasy/ingresso-di-dungeon-low-poly.glb',
  './img/fantasy/pietra-runica-fantasy.glb',
  './img/fantasy/portale-nanico-di-montagna.glb',
  './img/fantasy/stanza-di-dungeon-in-pietra.glb',
  './img/fantasy/statua-di-gargoyle-in-pietra.glb',
  './img/fantasy/torre-dello-stregone-oscuro.glb',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './quiz.json',
  './app.css?v=172',
  './app.js?v=168',
  './setup.js?v=1',
  './src/constants.js',
  './src/audio/sfx.js',
  './src/game/dice-model/weights.json',
  './src/game/dice-model/infer.js',
  './src/game/dice-cam.js',
  './src/game/dice-detect.js',
  './src/game/dice-worker.js',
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
  './packs/index.json',
  './packs/videogiochi.sophia-pack.json',
  './packs/spazio.sophia-pack.json',
  './packs/mitologia.sophia-pack.json',
  './packs/cinema.sophia-pack.json',
  './polish.css?v=12',
  './anim3d.css?v=3',
  './fantasy-world.css?v=9',
  './gestures.js?v=1',
  './board3d.js?v=1227',
  './egypt-world.js?v=5',
  './img/egypt/tempio-di-hatshepsut.glb',
  './img/egypt/statua-di-anubi.glb',
  './img/egypt/tempio-di-abu-simbel.glb',
  './img/egypt/assassino-incappucciato.glb',
  './img/egypt/camera-funeraria-egizia.glb',
  './img/egypt/faraone-egizio-antico.glb',
  './img/egypt/faraone-egizio.glb',
  './img/egypt/piramide-egizia-in-pietra.glb',
  './img/egypt/sarcofago-egizio.glb',
  './img/egypt/soldato-egizio-antico.glb',
  './img/egypt/statua-della-grande-sfinge.glb',
  './img/egypt/tempio-di-karnak.glb',
  './vendor/three.min.js',
  './wow.js?v=116',
  './wow.css?v=117',
  './img/trophy.svg',
  './img/fire.svg',
  './img/laurel.svg',
  './img/board-wow.webp',
  './img/album-cover.webp',
  './img/models/mago.glb',
  './img/models/cavaliere.glb',
  './img/models/regina.glb',
  './vendor/GLTFLoader.js',
  './vendor/SkeletonUtils.js',
  './cards.css?v=3',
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
    url.pathname.endsWith('app.css?v=172') ||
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
