/* Mondo Egitto: plastico su tabellone quadrato (Nilo, isole, templi, piramide, personaggi). */
(() => {
  const HALF = 4.9, BASE_R = 4.58, Q = Math.PI / 2;
  /* angolo della casella (percorso tondo) → punto sul quadrato, a passo costante. side: fianco, out: verso l'esterno */
  function map(a, r = BASE_R, side = 0) {
    // 42 caselle: una per angolo, poi lati da 11 e 10 passi, così non si accavallano
    const i = ((((a + Math.PI / 2 - Math.PI / 120) / (4 * Q)) * 42) % 42 + 42) % 42;
    const START = [36, 5, 15, 26], LEN = [11, 10, 11, 10];
    const n = START.findIndex((from, k) => (i - from + 42) % 42 < LEN[k] - 1e-6);
    const s = ((i - START[n] + 42) % 42) / LEN[n] * 2 - 1;
    const h = HALF + r - BASE_R, t = s * HALF + side;
    const [x, z] = [[t, -h], [h, t], [-t, h], [-h, -t]][n];
    return { x, z, yaw: -n * Q }; // yaw: verso di marcia sul lato
  }
  const tex = (THREE, w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const speckle = (x, w, h, colors, n, max) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = colors[i % colors.length]; x.globalAlpha = .12 + rnd() * .25;
      x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + rnd() * max, 1 + rnd() * max * .5, rnd() * 3, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
  };

  function build({ THREE, spaces, TOP, PAINT }) {
    seed = 7;
    const group = new THREE.Group(), anim = [];
    let alive = true, last = null, busy = new Set();
    const cast = new Map(); // pedina → figure nello scenario
    const role = (id, o) => { cast.set(id, (cast.get(id) || []).concat(o)); o.visible = !busy.has(id); };
    const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .9 }, o));
    const add = (geo, m, x, y, z, parent = group) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const flat = (geo, m, x, y, z) => { const o = add(geo, m, x, y, z); o.rotation.x = -Q; o.castShadow = false; return o; };

    const sandMap = tex(THREE, 512, 512, (x, w, h) => {
      x.fillStyle = '#c9a366'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#8a6633', '#f0d49a', '#a88045'], 3500, 5);
    });
    const sand = std({ map: sandMap }), stone = std({ color: 0xc9a66a, map: sandMap });
    const dark = std({ color: 0x5a3a1c }), gold = std({ color: 0xd9a83c, metalness: .7, roughness: .35 });
    const water = std({ roughness: .18, metalness: .25, map: tex(THREE, 512, 512, (x, w, h) => {
      x.fillStyle = '#12667a'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#06303f', '#2fa3a8', '#0a4a66', '#7fcabc'], 1600, 30);
    }) });

    // tavolo, cassa del tabellone, Nilo
    add(box(11.3, .5, 11.3), dark, 0, TOP - .34, 0);
    flat(new THREE.PlaneGeometry(10.9, 10.9), water, 0, TOP - .07, 0);
    const ripple = water.map.clone(); ripple.needsUpdate = true;
    [water.map, ripple].forEach(m => { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(2, 2); });
    flat(new THREE.PlaneGeometry(10.9, 10.9), std({ map: ripple, transparent: true, opacity: .45, depthWrite: false }), 0, TOP - .06, 0);
    anim.push(t => {
      water.map.offset.set(Math.sin(t * .5) * .03, (t * .045) % 1);
      ripple.offset.set((t * .03) % 1, Math.cos(t * .7) * .05);
    });

    // caselle in pietra: colore e icona della categoria, dritte verso chi gioca
    const tiles = {};
    const ICONS = { Geografia: 'earth-africa-europe', Storia: 'ancient-columns', Scienza: 'atom', Arte: 'palette', Sport: 'soccer-ball', Intrattenimento: 'clapperboard', rollagain: 'dice-six-faces-five', boost: 'rocket' };
    const MARKS = { trap: '!', wild: '?', split: '⇄' };
    const face = (sp) => {
      const colour = PAINT[sp.catKey], mark = MARKS[sp.kind], icon = ICONS[sp.kind] || ICONS[sp.catKey];
      let ctx;
      const t = tex(THREE, 128, 128, (x) => {
        ctx = x;
        x.fillStyle = typeof colour === 'number' ? '#' + colour.toString(16).padStart(6, '0') : colour.getStyle ? colour.getStyle() : colour;
        x.fillRect(0, 0, 128, 128);
        x.strokeStyle = sp.isHq ? '#ffd56a' : '#f3dcaa'; x.lineWidth = sp.isHq ? 18 : 8; x.strokeRect(5, 5, 118, 118);
        if (mark) { x.fillStyle = '#fff'; x.font = '900 86px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(mark, 64, 68); }
      });
      if (!mark) { const img = new Image(); img.onload = () => { ctx.drawImage(img, 22, 22, 84, 84); t.needsUpdate = true; }; img.src = 'img/cards/' + icon + '.svg'; }
      return t;
    };
    spaces.forEach(sp => {
      const key = sp.catKey + sp.kind;
      tiles[key] = tiles[key] || std({ roughness: .75, map: face(sp) });
      const p = map(sp.angle);
      add(box(.86, .22, .86), [stone, stone, tiles[key], stone, stone, stone], p.x, TOP + .06, p.z);
    });
    // bordo dorato interno ed esterno
    [HALF - .52, HALF + .52].forEach(h => [[0, -h, 0], [0, h, 0], [-h, 0, Q], [h, 0, Q]].forEach(([x, z, r]) => {
      add(box(h * 2 + .1, .12, .09), gold, x, TOP + .06, z).rotation.y = r;
    }));

    // isole di sabbia e ponti verso il percorso
    const isle = (x, z, w, d, y = TOP + .02) => { add(box(w, .2, d), sand, x, y - .04, z); add(box(w + .16, .08, d + .16), stone, x, y - .12, z); };
    isle(0, -.9, 3.8, 3.8, TOP + .06);
    isle(0, -3.55, 3.4, 1.4); isle(-3.15, -2.7, 1.9, 2.3); isle(3.15, -2.7, 1.9, 2.3);
    isle(-3.6, -.6, 1, 1); isle(-3.25, 1.4, 1.7, 2.6); isle(3.25, 1.4, 1.7, 2.6);
    [[-2.35, -.9, 1.1, .4], [2.35, -.9, 1.1, .4]].forEach(([x, z, w, d]) => add(box(w, .1, d), stone, x, TOP + .01, z));

    // piramide centrale a blocchi, con la punta d'oro
    const blocks = tex(THREE, 512, 512, (x) => {
      x.fillStyle = '#d6ad68'; x.fillRect(0, 0, 512, 512); speckle(x, 512, 512, ['#8a6330', '#f6dba0'], 1800, 5);
      x.fillStyle = 'rgba(80,48,18,.55)';
      for (let y = 0, r = 0; y < 512; y += 32, r++) { x.fillRect(0, y, 512, 3); for (let i = (r % 2) * 32; i < 512; i += 64) x.fillRect(i, y, 2, 32); }
    });
    blocks.wrapS = THREE.RepeatWrapping; blocks.repeat.x = 4;
    add(new THREE.ConeGeometry(2.25, 2.7, 4, 1, true), std({ map: blocks, flatShading: true }), 0, TOP + 1.46, -1.15).rotation.y = Q / 2;
    add(new THREE.ConeGeometry(.37, .45, 4), gold, 0, TOP + 2.6, -1.15).rotation.y = Q / 2;

    // palme
    const trunk = std({ color: 0x74502a }), leaf = std({ color: 0x3f6b2a, side: THREE.DoubleSide });
    const frond = new THREE.ConeGeometry(.12, .75, 4); frond.scale(1, 1, .18); frond.translate(0, .36, 0);
    const palm = (x, z, y, h, i) => {
      const tree = new THREE.Group(); tree.position.set(x, y, z); group.add(tree);
      add(new THREE.CylinderGeometry(.045, .085, h, 7), trunk, 0, h / 2, 0, tree);
      const crown = new THREE.Group(); crown.position.y = h; tree.add(crown);
      for (let k = 0; k < 7; k++) { const f = add(frond, leaf, 0, 0, 0, crown); f.rotation.order = 'YXZ'; f.rotation.set(1.25 + rnd() * .35, k * .9, 0); }
      anim.push(t => { crown.rotation.z = Math.sin(t * .9 + i) * .04; });
    };
    [[-1.7, -3.6], [1.7, -3.6], [-3.95, 2.5], [3.95, 2.5]]
      .forEach(([x, z], i) => palm(x, z, TOP, (z < -3 ? .4 : .85) + rnd() * .45, i));

    // il deserto continua oltre il tabellone: piano vicino al gioco, dune più lontano
    const GROUND = TOP - .58;
    const OASES = [[-8.6, 2, 1.7, 2.3], [8.7, -1.5, 1.7, 2.5], [-9, -8.5, 2.6, 1.9], [-13, -4, 3.4, 1.8], [9.5, 7.5, 2.4, 1.7], [-6, 10, 2.8, 1.8], [13, -11, 3, 2.2]];
    const smooth = (v) => { const k = Math.min(Math.max(v, 0), 1); return k * k * (3 - 2 * k); };
    const dune = (x, z) => {
      let flatness = smooth((Math.hypot(x / 1.25, z / 1.35) - 8.5) / 6);
      OASES.forEach(([ox, oz, rx, rz]) => { flatness *= smooth(Math.hypot((x - ox) / rx, (z - oz) / rz) - 1.4); });
      return flatness * (1.1 + Math.sin(x * .33 + Math.sin(z * .21) * 2) * .75 + Math.sin(z * .47 + x * .13) * .45);
    };
    const land = new THREE.PlaneGeometry(140, 140, 140, 140); land.rotateX(-Q);
    const pos = land.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, dune(pos.getX(i), pos.getZ(i)));
    land.computeVertexNormals();
    const landMap = sandMap.clone(); landMap.needsUpdate = true;
    landMap.wrapS = landMap.wrapT = THREE.RepeatWrapping; landMap.repeat.set(22, 22);
    add(land, std({ map: landMap, roughness: 1 }), 0, GROUND, 0).castShadow = false;

    // oasi: prato, specchio d'acqua, palme, cespugli e sassi
    const grass = std({ color: 0x5f7d2e }), bush = std({ color: 0x4a7a2c, flatShading: true }), rock = std({ color: 0x9c7c52, flatShading: true });
    const pond = new THREE.CircleGeometry(1, 36), clump = new THREE.IcosahedronGeometry(.28, 0);
    OASES.forEach(([x, z, rx, rz], n) => {
      flat(pond, grass, x, GROUND + .02, z).scale.set(rx * 1.35, rz * 1.35, 1);
      flat(pond, water, x, GROUND + .04, z).scale.set(rx * .85, rz * .85, 1);
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * Math.PI * 2 + rnd() * .3, d = 1.02 + rnd() * .3, px = x + Math.cos(a) * rx * d, pz = z + Math.sin(a) * rz * d;
        if (k % 3 === 0) palm(px, pz, GROUND, .9 + rnd() * 1.1, n + k);
        else { const o = add(clump, k % 4 ? bush : rock, px, GROUND + .08, pz); o.scale.set(.6 + rnd(), .4 + rnd() * .6, .6 + rnd()); o.rotation.y = rnd() * 6; }
      }
    });
    // piramidi all'orizzonte
    [[-19, -24, 5], [-8, -29, 3.4], [21, -22, 4.2], [27, 8, 3.6], [-28, 6, 4.4]].forEach(([x, z, r]) => {
      add(new THREE.ConeGeometry(r, r * 1.15, 4), stone, x, GROUND + r * .55, z).rotation.y = Q / 2;
    });

    // case di mattoni e obelischi
    [[-3.75, -3.45], [-2.6, -3.55], [2.7, -3.55], [3.8, -3.4], [-3.7, .45], [3.75, .4]].forEach(([x, z]) => {
      const h = .3 + rnd() * .35;
      add(box(.55, h, .5), stone, x, TOP + h / 2, z); add(box(.66, .07, .6), dark, x, TOP + h + .03, z);
    });
    // modelli GLB: altezza o ingombro normalizzati, appoggiati a terra
    const loader = new THREE.GLTFLoader();
    const load = (file, done) => loader.load('img/' + file + '.glb', g => { if (alive) done(g); }, undefined, e => console.warn('[egitto]', file, e));
    const fit = (model, size, byHeight, [x, z], ry, y = TOP + .06) => {
      const holder = new THREE.Group(), b = new THREE.Box3().setFromObject(model), d = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const k = size / (byHeight ? d.y : Math.max(d.x, d.y, d.z));
      model.position.set(-c.x, -b.min.y, -c.z); holder.add(model); holder.scale.setScalar(k);
      holder.position.set(x, y, z); holder.rotation.y = ry; group.add(holder);
      model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      return holder;
    };
    const place = (file, spots) => load('egypt/' + file, g => spots.forEach(([size, byH, pos, ry, y, id]) => { const o = fit(g.scene.clone(true), size, byH, pos, ry, y); if (id) role(id, o); }));
    place('piramide-in-sezione', [[1.75, false, [-3.15, -2.75], .5]]);
    place('tempio-di-karnak', [[1.05, false, [0, -3.3], 0]]);
    place('statua-della-grande-sfinge', [[1.7, false, [-3.15, 1.5], .5]]);
    place('camera-funeraria-egizia', [[1.5, false, [3.1, -2.95], -.5]]);
    place('sarcofago-egizio', [[1.2, false, [3.25, 1.55], -.6]]);
    // personaggi (più grandi dei monumenti, come miniature da gioco)
    place('soldato-egizio-antico', [[1.05, true, [-1.05, .7], 0, TOP + .11, 12], [1.05, true, [1.05, .7], 0, TOP + .11, 12]]);

    place('statua-di-anubi', [[1.45, true, [-3.6, -.6], .5, undefined, 23]]);
    place('obelisco-egizio', [[2, true, [-1.55, .65], 0], [2, true, [1.55, .65], 0]]);
    // fuori dal tabellone, sullo sfondo: Luxor tra i due templi e la piana di Giza
    place('tempio-di-luxor', [[3.8, false, [0, -7.4], 0, TOP - .3]]);
    place('piramidi-di-giza', [[7, false, [0, -12], 0, TOP - .2]]);
    // barca di papiro che naviga sul Nilo, davanti al tabellone
    load('egypt/barca-di-papiro', g => {
      const boat = fit(g.scene, 1.35, false, [0, 3.95], Q);
      anim.push(t => {
        boat.position.x = Math.sin(t * .22) * 1.3;
        boat.position.y = TOP - .02 + Math.sin(t * 1.4) * .025;
        boat.rotation.y = Math.cos(t * .22) >= 0 ? Q : -Q;
      });
    });
    // grandi templi alle spalle del tabellone
    // monumenti sullo sfondo sparsi come in un paesaggio: profondità, angoli e misure diverse
    const mound = (x, z, rx, rz, ry) => { const o = add(new THREE.CylinderGeometry(.82, 1, .3, 9), sand, x, TOP - .45, z); o.scale.set(rx, 1, rz); o.rotation.y = ry; };
    mound(-4.9, -7.7, 2.6, 1.9, .5); mound(-.5, -9.1, 2.4, 1.8, -.3); mound(4.5, -7, 2.7, 1.9, -.2);
    place('tempio-di-abu-simbel', [[3.9, false, [-4.8, -7.6], .38, TOP - .32]]);
    place('tempio-di-luxor', [[3.5, false, [-.6, -9], -.16, TOP - .32]]);
    place('tempio-di-hatshepsut', [[4, false, [4.5, -7.1], -.34, TOP - .32]]);
    place('piramidi-di-giza', [[5.5, false, [5, -12.2], -.55, TOP - .4]]);
    [[-2.55, -7, .9], [-2.9, -7.5, .6], [1.9, -8.6, 1.15], [2.3, -9.2, .75], [-6.9, -6.1, 1], [6.9, -6.4, .7], [-3.2, -10.4, 1.1]]
      .forEach(([x, z, h], i) => palm(x, z, TOP - .56, h, i + 20));
    // la Regina passeggia davanti alla piramide
    load('models/regina', g => {
      g.scene.updateMatrixWorld(true);
      const b = new THREE.Box3(), v = new THREE.Vector3();
      g.scene.traverse(o => {
        if (!o.isSkinnedMesh) return;
        o.frustumCulled = false; o.castShadow = true;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); o.boneTransform(i, v); b.expandByPoint(v.applyMatrix4(o.matrixWorld)); }
      });
      const figure = THREE.SkeletonUtils.clone(g.scene), holder = new THREE.Group(), k = 1.65 / (b.max.y - b.min.y);
      holder.add(figure); holder.scale.setScalar(k); group.add(holder); role(11, holder);
      const mixer = new THREE.AnimationMixer(figure), acts = {};
      g.animations.forEach(c => {
        const clip = c.clone();
        clip.tracks.filter(t => t.name === 'Hips.position').forEach(t => {
          for (let i = 3; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
        });
        acts[clip.name] = mixer.clipAction(clip);
      });
      let cur = acts.walk; cur.play();
      anim.push((t, dt) => {
        // 6 s di cammino, 3 s di sosta rivolta al giocatore
        const c = t % 18, half = c % 9, back = c >= 9, walking = half < 6;
        const next = walking ? acts.walk : acts['idle-subtle'];
        if (next !== cur) { next.reset().play().crossFadeFrom(cur, .3, false); cur = next; }
        const f = Math.min(half / 6, 1), x = -.35 + f * 1.4;
        holder.position.set(back ? .7 - x : x, TOP + .11 - b.min.y * k, .82);
        holder.rotation.y = walking ? (back ? -Q : Q) : 0;
        mixer.update(dt);
      });
    });

    return {
      group, background: new THREE.Color('#e9c48a'),
      dispose() { alive = false; },
      setTaken(set) { busy = set; cast.forEach((list, id) => list.forEach(o => { o.visible = !set.has(id); })); },
      tick(t) { const dt = last === null ? 0 : Math.min(t - last, .05); last = t; anim.forEach(fn => fn(t, dt)); }
    };
  }
  window.EgyptWorld = { build, map, HALF };
})();
