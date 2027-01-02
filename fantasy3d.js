/* Mondo Fantasy del tabellone: la foresta incantata.
   board3d.js chiama build() e usa group, background e tick. Il percorso resta l'anello di gioco:
   qui si disegna tutto quello che c'è sopra e intorno. */
(() => {
  const ICONS = {
    Geografia: 'earth-africa-europe', Storia: 'ancient-columns', Scienza: 'atom', Arte: 'palette',
    Sport: 'soccer-ball', Intrattenimento: 'clapperboard', boost: 'rocket', rollagain: 'dice-six-faces-five', split: 'treasure-map',
  };
  const cache = new Map();
  const keep = (key, make) => {
    if (!cache.has(key)) { const t = make(); t.userData.keep = true; cache.set(key, t); }
    return cache.get(key);
  };

  function build({ THREE, spaces, TOP, PAINT, mat, col }) {
    const TAU = Math.PI * 2;
    const W = new THREE.Group();
    const anim = [];
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const between = (a, b) => a + rnd() * (b - a);

    const canvasTex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), c);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
      return t;
    };
    const add = (geo, m, x = 0, y = 0, z = 0, p = W, shadow = true) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
      o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o;
    };
    const flat = (color, o = {}) => mat(color, { roughness: .85, flatShading: true, ...o });
    const shine = (color, i = 1.1) => mat(color, { emissive: col(color), emissiveIntensity: i, roughness: .35 });

    // alone luminoso
    const haloTex = keep('halo', () => canvasTex(128, 128, (x) => {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }));
    const halo = (color, size, x, y, z, opacity = .7, p = W) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(x, y, z); s.scale.setScalar(size); p.add(s); return s;
    };

    // tanti oggetti uguali in un solo disegno: fiori, foglie, ciottoli, erba
    const buckets = new Map();
    const dummy = new THREE.Object3D();
    const put = (key, geo, m, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => {
      if (!buckets.has(key)) buckets.set(key, { geo: geo(), m: m(), list: [] });
      dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(rx, ry, rz); dummy.updateMatrix();
      buckets.get(key).list.push(dummy.matrix.clone());
    };
    const blobGeo = () => new THREE.IcosahedronGeometry(1, 0);
    const stoneMat = flat('#7f8791'), darkStone = flat('#474d63'), bark = flat('#5a3722'), barkDark = flat('#3d2618');
    const pebble = (x, z, s, y = TOP) => put('pebble', blobGeo, () => stoneMat, x, y + s * .25, z, s, s * .65, s, rnd(), rnd() * 3, rnd());

    /* ---------- isola ---------- */
    const edgeR = (a) => 9.35 + Math.sin(a * 3 + 1) * .32 + Math.sin(a * 7) * .18 + Math.sin(a * 13 + 2) * .09;
    const groundTex = keep('ground', () => canvasTex(1024, 1024, (x) => {
      let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      x.fillStyle = '#23522a'; x.fillRect(0, 0, 1024, 1024);
      const greens = ['#3b7a2e', '#173f28', '#4f8c30', '#14503f', '#668f38', '#1b3a2c', '#44305f'];
      for (let i = 0; i < 900; i++) {
        const px = r() * 1024, py = r() * 1024, rad = 8 + r() * 46;
        const c = greens[i % greens.length];
        const g = x.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, c + 'cc'); g.addColorStop(1, c + '00');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
      }
      for (let i = 0; i < 9000; i++) {
        x.fillStyle = ['#83ad45', '#102f1b', '#5a9438', '#e8cf72', '#c58ae0'][i % 37 === 0 ? 3 + (i % 2) : i % 3];
        x.fillRect(r() * 1024, r() * 1024, 2 + r() * 2, 2 + r() * 4);
      }
    }));
    const ringShape = (radius, y) => {
      const n = 96, pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU, r = radius(a), px = Math.cos(a) * r, pz = Math.sin(a) * r;
        pos.push(px, y, pz); uv.push(px / 20 + .5, .5 - pz / 20);
      }
      pos.push(0, y, 0); uv.push(.5, .5);
      for (let i = 0; i < n; i++) idx.push(n + 1, i + 1, i);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    add(ringShape(edgeR, TOP - .02), mat('#ffffff', { map: groundTex, roughness: .95 }), 0, 0, 0, W, false);

    // fianchi di roccia a strati, poi la punta rovesciata sotto
    const band = (r0, y0, r1, y1, m, jitter) => {
      const n = 64, pos = [];
      const pt = (i, r, y, j) => {
        const a = (i % n) / n * TAU, q = edgeR(a) * r + Math.sin((i % n) * 12.9 + j * 5) * jitter;
        return [Math.cos(a) * q, y + Math.sin((i % n) * 7.7 + j) * jitter * .5 * (j ? 1 : 0), Math.sin(a) * q];
      };
      for (let i = 0; i < n; i++) {
        const a = pt(i, r0, y0, 0), b = pt(i + 1, r0, y0, 0), c = pt(i + 1, r1, y1, 1), d = pt(i, r1, y1, 1);
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      m.side = THREE.DoubleSide;
      return add(g, m);
    };
    band(1, TOP - .02, .99, TOP - .28, flat('#2f6630'), .06);
    band(.99, TOP - .25, .93, TOP - 1.1, flat('#6b4a3a'), .22);
    band(.93, TOP - 1.05, .66, TOP - 2.4, flat('#4a3b55'), .42);
    band(.66, TOP - 2.35, .12, TOP - 4.6, flat('#2c2a48'), .55);
    // radici e liane che pendono
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * TAU + rnd() * .1, r = edgeR(a) * .985, len = between(.35, 1.5);
      put('vine', () => new THREE.CylinderGeometry(.035, .012, 1, 5), () => flat('#2f7a46'), Math.cos(a) * r, TOP - .15 - len / 2, Math.sin(a) * r, 1, len, 1);
    }

    /* ---------- percorso ---------- */
    const disc = (ri, ro, m, y) => { const o = add(new THREE.RingGeometry(ri, ro, 120), m, 0, y, 0, W, false); o.rotation.x = -Math.PI / 2; return o; };
    disc(3.88, 5.3, mat('#9c7c50', { roughness: .95 }), TOP + .004);
    for (let i = 0; i < 150; i++) {
      const a = i / 150 * TAU, r = i % 2 ? between(3.78, 3.95) : between(5.22, 5.42);
      pebble(Math.cos(a) * r, Math.sin(a) * r, between(.07, .14));
    }

    const tileTex = (label) => keep('tile-' + label, () => {
      const t = canvasTex(160, 160, (x, canvas) => {
        const base = () => {
          x.clearRect(0, 0, 160, 160);
          x.fillStyle = '#2b1c3f'; x.beginPath(); x.arc(80, 80, 72, 0, TAU); x.fill();
          x.lineWidth = 9; x.strokeStyle = '#ffd977'; x.stroke();
        };
        base();
        if (!ICONS[label]) {
          x.fillStyle = '#fff4cf'; x.font = '900 100px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText(label === 'trap' ? '!' : '?', 80, 86);
          return;
        }
        const img = new Image();
        img.onload = () => { base(); x.drawImage(img, 30, 30, 100, 100); canvas.ready?.(); };
        img.src = `img/cards/${ICONS[label]}.svg`;
      });
      t.image.ready = () => { t.needsUpdate = true; };
      return t;
    });
    const side = flat('#4d3a2a');
    const SPECIAL = { wild: '#4f3a9e', trap: '#7d1f2c', boost: '#0f7c86', rollagain: '#c9b48a', split: '#46566e' };
    spaces.forEach((sp) => {
      const a = sp.angle, half = Math.PI / spaces.length * .88, s = new THREE.Shape();
      s.absarc(0, 0, 5.1, -a - half, -a + half, false);
      s.absarc(0, 0, 4.07, -a + half, -a - half, true);
      const geo = new THREE.ExtrudeGeometry(s, { depth: .11, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2);
      const special = !sp.isHq && ['wild', 'trap', 'boost', 'rollagain', 'split'].includes(sp.kind);
      const color = sp.isHq ? '#ffc93c' : special ? SPECIAL[sp.kind] : PAINT[sp.catKey] || '#b69b6b';
      const top = mat(color, { roughness: .42, emissive: col(color), emissiveIntensity: sp.isHq ? .3 : .05 });
      add(geo, [top, side], 0, TOP + .02, 0);
      const label = special ? sp.kind : sp.catKey;
      const icon = add(new THREE.PlaneGeometry(.52, .52), new THREE.MeshBasicMaterial({ map: tileTex(label), transparent: true, toneMapped: false, depthWrite: false }),
        Math.cos(a) * 4.58, TOP + .19, Math.sin(a) * 4.58, W, false);
      icon.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - a);
      if (sp.isHq) {
        const x = Math.cos(a) * 5.58, z = Math.sin(a) * 5.58;
        add(new THREE.CylinderGeometry(.17, .24, .5, 6), stoneMat, x, TOP + .25, z);
        const gem = add(new THREE.OctahedronGeometry(.2), shine('#ffd36a'), x, TOP + .85, z);
        const glow = halo(0xffb640, 1.15, x, TOP + .85, z, .6);
        anim.push((t) => { gem.rotation.y = t; gem.position.y = glow.position.y = TOP + .85 + Math.sin(t * 2 + a * 3) * .07; });
      }
    });

    /* ---------- centro: prato, anello di pergamena per i nomi, stagno di luna ---------- */
    disc(3.12, 3.88, mat('#4c9140', { map: groundTex, roughness: .95 }), TOP + .003);
    disc(2.3, 3.14, mat('#b89a66', { roughness: .9 }), TOP + .006);
    disc(3.12, 3.2, shine('#ffcf63', .5), TOP + .012);
    const pondTex = keep('pond', () => canvasTex(512, 512, (x) => {
      const g = x.createRadialGradient(256, 256, 20, 256, 256, 256);
      g.addColorStop(0, '#2f9fb8'); g.addColorStop(.65, '#17597c'); g.addColorStop(1, '#0d2f52');
      x.fillStyle = g; x.fillRect(0, 0, 512, 512);
      x.strokeStyle = 'rgba(160,255,240,.75)'; x.lineWidth = 4;
      [242, 214, 112].forEach((r) => { x.beginPath(); x.arc(256, 256, r, 0, TAU); x.stroke(); });
      x.font = '34px Georgia, serif'; x.fillStyle = 'rgba(190,255,240,.85)'; x.textAlign = 'center'; x.textBaseline = 'middle';
      [...'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'].forEach((ch, i, all) => {
        x.save(); x.translate(256, 256); x.rotate(i / all.length * TAU); x.fillText(ch, 0, -228); x.restore();
      });
      x.lineWidth = 2.5; x.beginPath();
      for (let i = 0; i <= 7; i++) { const a = i * 3 / 7 * TAU - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](256 + Math.cos(a) * 112, 256 + Math.sin(a) * 112); }
      x.stroke();
    }));
    const pond = add(new THREE.CircleGeometry(2.32, 72), mat('#ffffff', { map: pondTex, emissiveMap: pondTex, emissive: col('#ffffff'), emissiveIntensity: .35, roughness: .2, metalness: .25 }), 0, TOP + .009, 0, W, false);
    pond.rotation.x = -Math.PI / 2;

    /* ---------- vegetazione ---------- */
    // modelli dell'anello esterno: [file, x, z, misura, rotazione, quota]
    const LANDMARKS = [
      ['torre-dello-stregone-oscuro', -2.3, -7.6, 3.5, .15],
      ['portale-nanico-di-montagna', 2.5, -7.7, 3.2, -.15],
      ['fortezza-degli-orchi-low-poly', -6.5, -5.4, 2.9, .6],
      ['diorama-di-villaggio-fantasy', 7.6, -3.7, 2.8, -.6],
      ['ingresso-di-dungeon-low-poly', -8.1, .2, 2.2, .9],
      ['stanza-di-dungeon-in-pietra', 8.1, 1.2, 2.2, -.8],
      ['statua-di-gargoyle-in-pietra', -7.0, 4.4, 1.7, .6],
      ['forziere-mimic-fantasy', 6.5, 5.2, 1.35, -.55],
      ['pietra-runica-fantasy', -4.0, 7.1, 1.7, .35],
      ['forziere-in-legno-chiuso', 3.8, 7.2, 1.2, -.35],
      ['antico-libro-degli-incantesimi', 0, 7.7, 1.15, 0, .55],
    ];
    const free = (x, z) => { const r = Math.hypot(x, z); return r > 5.75 && r < edgeR(Math.atan2(z, x)) - .2 && LANDMARKS.every((m) => Math.hypot(x - m[1], z - m[2]) > m[3] * .6) && [[-6.1,2],[6,3.3],[-1.6,-6],[1.5,-6],[-6,6],[-4.6,-3.9],[5.9,6.3],[4.7,-4.9],[-1.9,6.6]].every(([a, b]) => Math.hypot(x - a, z - b) > 1.1); };
    const scatter = (n, fn) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, r = between(5.6, 9.3), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (free(x, z)) fn(x, z, i);
      }
    };
    scatter(850, (x, z, i) => put('grass' + (i % 2), () => new THREE.ConeGeometry(.045, .24, 4), () => flat(i % 2 ? '#7ec94a' : '#3f9a48'), x, TOP + .1, z, 1, between(.6, 1.5), 1, between(-.3, .3), 0, between(-.3, .3)));
    const blooms = ['#ff7ac4', '#ffe36e', '#b98cff', '#ffffff', '#ff9a4d', '#6fd8ff'];
    scatter(360, (x, z, i) => put('bloom' + (i % 6), blobGeo, () => shine(blooms[i % 6], .35), x, TOP + .09, z, .075, .05));
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, r = between(3.28, 3.75);
      put('bloom' + (i % 6), blobGeo, () => shine(blooms[i % 6], .35), Math.cos(a) * r, TOP + .05, Math.sin(a) * r, .06, .04);
    }
    scatter(100, (x, z) => pebble(x, z, between(.09, .26)));

    const bush = (x, z, s, color, y = TOP) => {
      for (let i = 0; i < 7; i++) {
        put('leaf' + color, blobGeo, () => flat(color, { emissive: col(color), emissiveIntensity: .12 }),
          x + between(-.3, .3) * s, y + between(.05, .35) * s, z + between(-.3, .3) * s, between(.16, .3) * s, undefined, undefined, rnd(), rnd(), rnd());
      }
    };
    scatter(30, (x, z, i) => Math.hypot(x, z) > 6.5 && bush(x, z, between(.6, 1.05), ['#2f7d3c', '#1f8a74', '#6c3f9e', '#4d9a34'][i % 4]));

    // alberi antichi: tronco contorto, radici, chioma a ciuffi, frutti di luce e volto
    const limb = (points, r0, r1, m) => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const seg = 12, sides = 7;
      const geo = new THREE.TubeGeometry(curve, seg, r0, sides, false);
      const pos = geo.attributes.position, c = new THREE.Vector3();
      for (let i = 0; i <= seg; i++) {
        curve.getPointAt(i / seg, c);
        const k = 1 - (i / seg) * (1 - r1 / r0);
        for (let j = 0; j <= sides; j++) {
          const n = i * (sides + 1) + j;
          pos.setXYZ(n, c.x + (pos.getX(n) - c.x) * k, c.y + (pos.getY(n) - c.y) * k, c.z + (pos.getZ(n) - c.z) * k);
        }
      }
      geo.computeVertexNormals();
      return add(geo, m);
    };
    const tree = (x, z, h, color, glow, face) => {
      const tx = -x * .04, lean = between(-.4, .4);
      const top = [x + lean * .5 + tx, TOP + h, z];
      limb([[x, TOP, z], [x + lean, TOP + h * .32, z + .08], [x - lean * .7, TOP + h * .66, z - .05], top], .3, .08, bark);
      limb([[x + .14, TOP, z], [x - lean * .8, TOP + h * .36, z + .2], [x + lean * .9, TOP + h * .7, z + .08], [top[0] + .12, top[1] - .1, z]], .16, .04, barkDark);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU + rnd();
        limb([[x, TOP + .32, z], [x + Math.cos(a) * .33, TOP + .12, z + Math.sin(a) * .33], [x + Math.cos(a) * .66, TOP, z + Math.sin(a) * .66]], .12, .02, bark);
      }
      const crowns = [[0, .12, 0, 1], [-.75, -.3, .15, .72], [.75, -.22, -.1, .76], [.1, .55, -.2, .6]];
      crowns.forEach(([dx, dy, dz, s], n) => {
        const cx = top[0] + dx, cy = top[1] + dy, cz = top[2] + dz;
        if (n) limb([[x - lean * .5, TOP + h * .62, z], [(x + cx) / 2, cy - .35, cz], [cx, cy - .1, cz]], .085, .03, bark);
        for (let i = 0; i < 16; i++) {
          const u = rnd() * TAU, v = between(-.5, 1), rr = .48 * s;
          put('leaf' + color, blobGeo, () => flat(color, { emissive: col(color), emissiveIntensity: .12 }),
            cx + Math.cos(u) * rr * between(.4, 1.1), cy + v * rr * .6, cz + Math.sin(u) * rr * between(.4, 1.1), between(.2, .34) * s, undefined, undefined, rnd(), rnd(), rnd());
        }
        for (let i = 0; i < 4; i++) {
          put('fruit' + glow, blobGeo, () => shine(glow, 1.3), cx + between(-.55, .55) * s, cy + between(-.25, .4) * s, cz + between(.25, .6) * s, .05);
        }
        halo(new THREE.Color(glow), 1.5 * s, cx, cy + .1, cz + .2, .12);
      });
      if (face) {
        [-.11, .11].forEach((e) => { add(new THREE.SphereGeometry(.05, 8, 6), shine('#d8ff7a', 1.6), x + e, TOP + h * .3, z + .34, W, false); });
        halo(0xc8ff6a, .6, x, TOP + h * .3, z + .42, .35);
      }
    };
    tree(-5.9, -3.5, 2.7, '#1f9c80', '#7dfff0', true);
    tree(-4.3, -5.5, 2.2, '#b8433f', '#ffb36a', true);
    tree(5.7, -3.9, 2.4, '#d07b28', '#ffe27a', true);
    tree(-6.2, -1.6, 1.5, '#7a46b0', '#f29bff', true);
    tree(-5.6, 3.9, 1.25, '#2b7d4a', '#9affc0', false);

    // funghi luminosi
    const spots = keep('spots', () => canvasTex(256, 128, (x) => {
      let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128);
      x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 96, 256, 32);
      x.fillStyle = '#fffbe0';
      for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(r() * 256, 20 + r() * 80, 4 + r() * 8, 0, TAU); x.fill(); x.strokeStyle = 'rgba(0,0,0,.25)'; x.stroke(); }
    }));
    const shroom = (x, z, s, color) => {
      add(new THREE.CylinderGeometry(.11 * s, .2 * s, .62 * s, 10), mat('#f3e2c2', { roughness: .8 }), x, TOP + .31 * s, z);
      const cap = new THREE.LatheGeometry([[0, .38], [.2, .35], [.38, .24], [.49, .06], [.44, 0], [.1, .05]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)).reverse(), 24);
      add(cap, mat(color, { map: spots, emissive: col(color), emissiveIntensity: .55, emissiveMap: spots, roughness: .45, side: THREE.DoubleSide }), x, TOP + .55 * s, z);
      halo(new THREE.Color(color), 1.8 * s, x, TOP + .7 * s, z, .32);
    };
    [[5.75, 3.55, 1.35, '#e03b35'], [6.45, 3.0, .8, '#e03b35'], [5.2, 4.35, .65, '#ff8b2b'], [-6.3, 2.3, 1.05, '#22b8ff'], [-6.55, 1.55, .65, '#22b8ff'],
      [-4.55, 4.9, .8, '#a44dff'], [-3.3, -6.15, .9, '#ff8b2b'], [4.5, -4.3, .7, '#a44dff'], [2.7, 6.1, .55, '#e03b35'], [-1.9, 6.35, .45, '#22b8ff']].forEach((q) => shroom(...q));

    // cristalli
    const crystal = (x, z, color, s) => {
      const m = mat(color, { emissive: col(color), emissiveIntensity: .75, roughness: .1, metalness: .2, flatShading: true, transparent: true, opacity: .92 });
      [[0, 0, 1], [-.22, .06, .62], [.24, .02, .7], [.05, .2, .45], [-.1, -.18, .5]].forEach(([dx, dz, k]) => {
        const h = .95 * s * k;
        const g = new THREE.CylinderGeometry(.1 * s * k, .13 * s * k, h, 6);
        const o = add(g, m, x + dx * s, TOP + h / 2, z + dz * s); o.rotation.set(dz * 1.1, 0, -dx * 1.3);
        const tip = add(new THREE.ConeGeometry(.1 * s * k, .22 * s * k, 6), m, 0, h / 2 + .11 * s * k, 0, o);
        tip.castShadow = false;
      });
      halo(new THREE.Color(color), 1.9 * s, x, TOP + .45 * s, z, .4);
    };
    crystal(-3.7, 5.7, '#3fd8ff', 1); crystal(4.1, 5.35, '#d25cff', 1.1); crystal(6.75, -.45, '#3fd8ff', .75); crystal(-5.0, -1.9, '#d25cff', .65);

    /* ---------- montagne con il drago e castello ---------- */
    const dragon = new THREE.Group(); dragon.position.set(3.2, TOP + 4.3, -6.3); dragon.scale.setScalar(.92); W.add(dragon);
    const skin = flat('#e2622b', { emissive: col('#7a240a'), emissiveIntensity: .45 }), belly = flat('#ffc36a');
    const part = (geo, m, x, y, z, p = dragon) => add(geo, m, x, y, z, p);
    part(new THREE.IcosahedronGeometry(.42, 1), skin, 0, 0, 0).scale.set(1, .85, 1.25);
    part(new THREE.IcosahedronGeometry(.3, 1), belly, 0, -.1, .22).scale.set(.8, .75, 1);
    [[0, .28, .42, .2], [0, .55, .56, .17], [0, .8, .7, .15]].forEach(([x, y, z, r]) => part(new THREE.IcosahedronGeometry(r, 0), skin, x, y, z));
    part(new THREE.IcosahedronGeometry(.23, 0), skin, 0, .93, .86).scale.z = 1.25;
    part(new THREE.ConeGeometry(.13, .34, 6), skin, 0, .88, 1.16).rotation.x = Math.PI / 2;
    [-.11, .11].forEach((e) => {
      part(new THREE.ConeGeometry(.05, .32, 5), belly, e, 1.2, .76).rotation.x = -.5;
      part(new THREE.SphereGeometry(.04, 6, 5), shine('#fff36a', 1.8), e, .99, 1.07);
      part(new THREE.ConeGeometry(.09, .42, 5), skin, e * 2.4, -.34, .12).rotation.x = Math.PI;
    });
    [[0, -.05, -.55, .22], [.14, -.18, -.82, .16], [.34, -.22, -.98, .11], [.56, -.14, -1.02, .08]].forEach(([x, y, z, r]) => part(new THREE.IcosahedronGeometry(r, 0), skin, x, y, z));
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0); wingShape.lineTo(.55, .75); wingShape.lineTo(1.6, .62); wingShape.quadraticCurveTo(1.3, .28, 1.34, -.02);
    wingShape.quadraticCurveTo(.98, .2, .86, -.22); wingShape.quadraticCurveTo(.55, .06, .34, -.3); wingShape.lineTo(0, 0);
    const wingMat = mat('#ff9440', { side: THREE.DoubleSide, roughness: .6, emissive: col('#8a300c'), emissiveIntensity: .6 });
    [-1, 1].forEach((s) => {
      const hinge = new THREE.Group(); hinge.position.set(s * .25, .18, -.02); hinge.scale.x = s; dragon.add(hinge);
      add(new THREE.ShapeGeometry(wingShape), wingMat, 0, 0, 0, hinge);
      anim.push((t) => { hinge.rotation.y = s * (-.15 + Math.sin(t * 2.2) * .35); });
    });
    anim.push((t) => { dragon.position.y = TOP + 4.3 + Math.sin(t * 1.3) * .14; });
    halo(0xff8a30, 2.6, 3.2, TOP + 4.35, -6.55, .25);

    /* ---------- fiume, ponte, cascate ---------- */
    const flowTex = keep('flow', () => {
      const t = canvasTex(256, 64, (x) => {
        let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        x.fillStyle = '#1d9fc4'; x.fillRect(0, 0, 256, 64);
        for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(210,255,255,${.2 + r() * .5})`; x.fillRect(r() * 256, r() * 64, 10 + r() * 34, 1 + r() * 2); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
    const water = new THREE.MeshStandardMaterial({ map: flowTex, emissiveMap: flowTex, emissive: col('#ffffff'), emissiveIntensity: .55, roughness: .15, metalness: .2 });
    const brook = new THREE.CatmullRomCurve3([[5.6, -4.6], [6.45, -2.2], [5.95, .2], [6.45, 1.8], [7.3, 2.6]].map(([x, z]) => new THREE.Vector3(x, TOP - .16, z)));
    add(new THREE.TubeGeometry(brook, 48, .34, 10), water, 0, 0, 0, W, false);
    for (let i = 0; i < 40; i++) { const p = brook.getPointAt(i / 40); pebble(p.x + (i % 2 ? .34 : -.34), p.z, between(.08, .16)); }
    for (let k = -4; k <= 4; k++) {
      add(new THREE.BoxGeometry(.95, .07, .15), bark, 6.32, TOP + .36 - k * k * .015, -.2 + k * .16);
    }
    const falls = keep('falls', () => {
      const t = canvasTex(64, 256, (x) => {
        let s = 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        x.fillStyle = 'rgba(80,220,255,.55)'; x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(235,255,255,${.25 + r() * .6})`; x.fillRect(r() * 64, r() * 256, 1 + r() * 3, 14 + r() * 40); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
    const fallMat = new THREE.MeshBasicMaterial({ map: falls, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    [.75, 2.45, 4.3].forEach((a) => {
      const r = edgeR(a) + .04, g = new THREE.PlaneGeometry(.75, 3, 1, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = (1.5 - p.getY(i)) / 3; p.setZ(i, Math.sqrt(k) * .28); p.setX(i, p.getX(i) * (1 + k * .4)); }
      const o = add(g, fallMat, Math.cos(a) * r, TOP - 1.52, Math.sin(a) * r, W, false); o.rotation.y = Math.PI / 2 - a;
      halo(0x8ff4ff, 1.5, Math.cos(a) * r, TOP - 2.9, Math.sin(a) * r, .45);
      halo(0x8ff4ff, .9, Math.cos(a) * r, TOP - .05, Math.sin(a) * r, .4);
    });
    anim.push((t) => { flowTex.offset.x = -t * .12; falls.offset.y = t * .7; pond.rotation.z = t * .035; });

    /* ---------- i luoghi dell'anello esterno ---------- */
    let alive = true;
    const loader = THREE.GLTFLoader && new THREE.GLTFLoader();
    LANDMARKS.forEach(([file, x, z, size, ry, lift = 0]) => {
      if (!lift) add(new THREE.CylinderGeometry(size * .52, size * .6, .12, 10), darkStone, x, TOP + .03, z);
      loader?.load('img/fantasy/' + file + '.glb', (g) => {
        if (!alive) return;
        const m = g.scene, box = new THREE.Box3().setFromObject(m), d = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        const holder = new THREE.Group();
        m.position.set(-c.x, -box.min.y, -c.z); holder.add(m);
        holder.scale.setScalar(size / Math.max(d.x, d.y, d.z)); holder.rotation.y = ry;
        const y = TOP + .09 + lift; holder.position.set(x, y, z); W.add(holder);
        m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
        if (lift) { halo(0x9ad8ff, 2, x, y + .4, z, .4); anim.push((t) => { holder.position.y = y + Math.sin(t * 1.5) * .12; holder.rotation.y = Math.sin(t * .5) * .35; }); }
        // il mimic ogni tanto si scuote e salta
        if (file.includes('mimic')) anim.push((t) => { const k = t % 5; holder.position.y = y + (k < .9 ? Math.abs(Math.sin(k * 10.5)) * .22 * (1 - k) : 0); holder.rotation.z = k < .9 ? Math.sin(k * 24) * .09 : 0; });
      }, undefined, (e) => console.warn('[fantasy]', file, e));
    });
    // le pedine che nessuno sta usando vivono nello scenario: [pedina, file, x, z, misura]
    const heroes = new Map();
    let busy = new Set();
    [
      [14, 'incantatrice-fantasy', -6.1, 2.0, 1.37],
      [15, 'guerriera-elfica', 6.0, 3.3, 1.37],
      [16, 'regina-fantasy-con-scettro', -1.6, -6.0, 1.42],
      [17, 'personaggio-paladino-fantasy', 1.5, -6.0, 1.37],
      [18, 'nano-guerriero', -6.0, 6.0, 1.1],
      [19, 'drago-nero', -4.6, -3.9, 1.8],
      [20, 'guerriero-barbaro', 5.9, 6.3, 1.37],
      [21, 'creatura-viverna', 4.7, -4.9, 1.8],
      [22, 'signore-dei-demoni-anime', -1.9, 6.6, 1.47],
    ].forEach(([id, file, x, z, size], i) => {
      loader?.load('img/pawns/' + file + '.glb', (g) => {
        if (!alive) return;
        const m = g.scene, box = new THREE.Box3().setFromObject(m), d = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        const holder = new THREE.Group();
        m.position.set(-c.x, -box.min.y, -c.z); holder.add(m);
        const flying = file.includes('drago') || file.includes('viverna');
        holder.scale.setScalar(size * 1.02 / (flying ? Math.max(d.x, d.z) : d.y));
        holder.position.set(x * 1.03, TOP, z * 1.03); holder.rotation.y = Math.atan2(-x, -z) * .35;
        holder.visible = !busy.has(id); heroes.set(id, holder); W.add(holder);
        m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
        anim.push((t) => { holder.position.y = TOP + Math.abs(Math.sin(t * (flying ? 1.4 : .8) + i)) * (flying ? .25 : .025); });
      }, undefined, (e) => console.warn('[fantasy]', file, e));
    });

    halo(0x7fd8ff, 2.1, -4.0, TOP + 1, 7.2, .3);
    halo(0xb070ff, 1.6, -2.3, TOP + 3.4, -7.2, .4);

    /* ---------- creature e luci vaganti ---------- */
    const wing = new THREE.Shape();
    wing.moveTo(0, 0); wing.bezierCurveTo(.1, .34, .46, .38, .42, .12); wing.bezierCurveTo(.4, -.02, .24, 0, .12, -.02);
    wing.bezierCurveTo(.34, -.1, .3, -.3, .12, -.24); wing.bezierCurveTo(.04, -.2, 0, -.08, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wing);
    [['#7ff3ff', -4.9, 2.2, 1.5], ['#ff9be8', 5.2, 1.2, 1.9], ['#c9a2ff', 1.6, -5.4, 2.6], ['#fff08a', -2.9, -5.2, 2.2]].forEach(([color, x, z, y], i) => {
      const g = new THREE.Group(); g.position.set(x, TOP + y, z); W.add(g);
      const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: .85, toneMapped: false });
      const flaps = [-1, 1].map((s) => {
        const w = new THREE.Mesh(wingGeo, m); w.scale.set(s * .9, .9, .9); g.add(w); return [w, s];
      });
      halo(new THREE.Color(color), .9, 0, 0, 0, .45, g);
      anim.push((t) => {
        flaps.forEach(([w, s]) => { w.rotation.y = s * Math.sin(t * 9 + i) * .9; });
        g.position.set(x + Math.sin(t * .5 + i * 2) * .55, TOP + y + Math.sin(t * 1.7 + i) * .2, z + Math.cos(t * .4 + i) * .45);
      });
    });
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU, r = between(3.6, 7.6), y = between(.4, 2.6);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const f = halo(i % 3 ? 0xfff19a : 0x8ffff0, between(.13, .24), x, TOP + y, z, .9);
      anim.push((t) => {
        f.position.set(x + Math.sin(t * .6 + i) * .3, TOP + y + Math.sin(t * .9 + i * 2) * .25, z + Math.cos(t * .5 + i) * .3);
        f.material.opacity = .35 + .6 * Math.abs(Math.sin(t * 1.4 + i));
      });
    }

    /* ---------- luci della scena ---------- */
    W.add(new THREE.HemisphereLight(0x8cc4ff, 0x2a1840, .24));
    const warm = new THREE.PointLight(0xffa552, .7, 12, 2); warm.position.set(6, 3, 3.5); W.add(warm);
    const cool = new THREE.PointLight(0x4fdcff, .6, 12, 2); cool.position.set(-6, 3, -1); W.add(cool);

    buckets.forEach(({ geo, m, list }) => {
      const mesh = new THREE.InstancedMesh(geo, m, list.length);
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; W.add(mesh);
    });

    /* ---------- sfondo: bosco profondo, tronchi e lanterne ---------- */
    const background = keep('backdrop', () => canvasTex(768, 960, (x) => {
      let s = 21; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const sky = x.createLinearGradient(0, 0, 0, 960);
      sky.addColorStop(0, '#0b1d38'); sky.addColorStop(.28, '#1d5868'); sky.addColorStop(.55, '#143a45'); sky.addColorStop(1, '#0a0e22');
      x.fillStyle = sky; x.fillRect(0, 0, 768, 960);
      const glow = (px, py, rad, rgb, a) => {
        const g = x.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      };
      glow(384, 210, 360, '150,255,220', .38);
      const trunk = (px, w, color, blur) => {
        x.filter = `blur(${blur}px)`; x.fillStyle = color; x.beginPath();
        const sway = (r() - .5) * 90;
        x.moveTo(px - w, 640); x.bezierCurveTo(px - w * .35, 430, px - w * .5 + sway, 250, px - w * .3 + sway, -20);
        x.lineTo(px + w * .3 + sway, -20); x.bezierCurveTo(px + w * .5 + sway, 250, px + w * .35, 430, px + w, 640); x.fill();
        x.strokeStyle = color; x.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const y = 60 + r() * 260, dir = r() > .5 ? 1 : -1;
          x.lineWidth = w * .2; x.beginPath(); x.moveTo(px + sway * .5, y);
          x.quadraticCurveTo(px + dir * w * 2, y - 20, px + dir * w * 2.8, y - 110); x.stroke();
        }
      };
      for (let i = 0; i < 16; i++) trunk(r() * 768, 14 + r() * 16, '#245565', 5);
      glow(384, 330, 420, '120,230,210', .16);
      for (let i = 0; i < 9; i++) trunk(i * 96 + r() * 40, 22 + r() * 22, '#123443', 3);
      trunk(10, 86, '#07151f', 1); trunk(764, 92, '#07151f', 1);
      for (let i = 0; i < 190; i++) {
        x.fillStyle = ['#0d3a2e', '#12503c', '#0a2a28', '#1b6247'][i % 4]; x.filter = 'blur(3px)';
        x.beginPath(); x.ellipse(r() * 768, r() * r() * 190 - 20, 22 + r() * 36, 14 + r() * 24, r() * 3, 0, TAU); x.fill();
      }
      x.filter = 'none';
      for (let i = 0; i < 70; i++) {
        const px = r() * 768, py = 60 + r() * 460, warmLight = i % 3 !== 0;
        glow(px, py, 6 + r() * (i < 9 ? 46 : 18), warmLight ? '255,190,90' : '110,255,230', i < 9 ? .7 : .85);
      }
      glow(384, 800, 330, '70,170,190', .26);
      for (let i = 0; i < 60; i++) glow(r() * 768, 680 + r() * 270, 4 + r() * 14, i % 3 ? '110,255,230' : '255,190,90', .7);
      x.lineCap = 'round';
      for (let i = 0; i < 130; i++) {
        const left = i % 2, px = left ? r() * 230 : 768 - r() * 230, h = (30 + r() * 120) * (1 - Math.abs(px - (left ? 0 : 768)) / 290);
        x.strokeStyle = ['#0f3b33', '#155040', '#0b2a2c'][i % 3]; x.lineWidth = 4 + r() * 9;
        x.beginPath(); x.moveTo(px, 970); x.quadraticCurveTo(px, 960 - h, px + (r() - .5) * 90, 950 - h * 1.5); x.stroke();
      }
    }));

    return { group: W, dispose() { alive = false; }, setTaken(set) { busy = set; heroes.forEach((h, id) => { h.visible = !set.has(id); }); }, background, tick: (t) => anim.forEach((f) => f(t)) };
  }

  window.FantasyWorld = { build };
})();
