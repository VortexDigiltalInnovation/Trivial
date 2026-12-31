/* Tabellone 3D "Sophia": caselle in legno, corona dei giocatori, feltro, pedine e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, statics, failed = false, clock, rolling = null, die = [];
  let tray = null, seats = [], trayKey = '', trayTarget = 0;
  let spaces = [], last = null, heights = [];
  let idle = false, idleT = 0;
  const pawns = [], R0 = 3.98, R1 = 5.78, FELT_R = 2.38, CROWN_R = 3.9, TAU = Math.PI * 2;
  // Palette legno / feltro / ottone (asset pack + reference board)
  const GREEN = '#1E4D36', CREAM = '#E6D3B3', GOLD = '#B89748', TERRA = '#5C3A21';
  const WALNUT = '#5C3A21', MAPLE = '#E6D3B3', BRASS = '#B89748', FELT = '#1E4D36';
  const col = c => new THREE.Color(c).convertSRGBToLinear();
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: col(c), roughness: .55, metalness: 0.02, ...o });
  const walnut = (o = {}) => mat(WALNUT, { roughness: 0.65, metalness: 0.05, ...o });
  const maple = (o = {}) => mat(MAPLE, { roughness: 0.55, metalness: 0.02, ...o });
  const brass = (o = {}) => mat(BRASS, { roughness: 0.35, metalness: 0.85, ...o });
  const gold = () => brass();
  function mesh(g, m, x = 0, y = 0, z = 0, parent = statics) {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  }
  const cyl = (rt, rb, h, n = 64) => new THREE.CylinderGeometry(rt, rb, h, n);
  function tex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function decal(w, h, map, parent = statics) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .7 }));
    m.receiveShadow = true; parent.add(m); return m;
  }
  function flat(o, angle, r, y) {
    o.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    o.rotation.set(-Math.PI / 2, 0, -angle - Math.PI / 2); return o;
  }
  function sector(ri, ro, a0, a1, h, color) {
    const s = new THREE.Shape();
    s.absarc(0, 0, ro, -a1, -a0, false); s.absarc(0, 0, ri, -a0, -a1, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(-Math.PI / 2); return mesh(g, mat(color));
  }
  const ICON = { Geografia: '🌍', Storia: '🏛️', Scienza: '🔬', Arte: '🎨', Sport: '⚽', Intrattenimento: '🎬',
    rollagain: '🎲', trap: '⚠️', boost: '🚀', wild: '❓', split: '🔀' };
  // smalti opachi, da tabellone usato
  const PAINT = { Geografia: '#2c8fc0', Storia: '#dca624', Scienza: '#378c50', Arte: '#77449b', Sport: '#da701c', Intrattenimento: '#c93871' };
  const ORDER = ['Storia', 'Scienza', 'Sport', 'Arte', 'Intrattenimento', 'Geografia']; // ordine dei castoni laurea
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  /* ── Materiali disegnati una volta sola e tenuti in memoria ── */
  const cache = new Map();
  const keep = (key, make) => { if (!cache.has(key)) { const t = make(); t.userData.keep = true; cache.set(key, t); } return cache.get(key); };
  const seeded = seed => { let n = seed % 2147483646 + 1; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
  // rumore morbido a più ottave
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = (x - i) * (x - i) * (3 - 2 * (x - i)), v = (y - j) * (y - j) * (3 - 2 * (y - j));
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  }
  const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1) * .3 + noise(x * 4.3, y * 4.3) * .15;
  function scratches(x, w, h, rnd, n, len) {
    for (let i = 0; i < n; i++) {
      const px = rnd() * w, py = rnd() * h, a = rnd() * TAU, l = 3 + rnd() * len;
      x.lineWidth = .5 + rnd() * .9;
      x.strokeStyle = rnd() > .45 ? `rgba(255,240,215,${.08 + rnd() * .22})` : `rgba(30,12,2,${.1 + rnd() * .25})`;
      x.beginPath(); x.moveTo(px, py);
      x.quadraticCurveTo(px + Math.cos(a) * l / 2 + rnd() * 4 - 2, py + Math.sin(a) * l / 2, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
  }
  /** Noce: anelli di crescita distorti, pori e graffi */
  const walnutMap = () => keep('walnut', () => tex(768, 768, x => {
    const S = 768, img = x.createImageData(S, S), d = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S, warp = fbm(u * 2, v * 5) * 1.3 + fbm(u * 7, v * 2) * .25;
      const ring = Math.pow(.5 + .5 * Math.sin((v * 17 + warp * 2.4) * TAU * .5), 2.2);
      const fine = noise(u * 26, v * 340), k = .3 + ring * .26 + fine * .26 + fbm(u * 5, v * 5) * .12 - .06;
      const p = (j * S + i) * 4;
      d[p] = 32 + k * 82; d[p + 1] = 19 + k * 55; d[p + 2] = 11 + k * 35; d[p + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const rnd = seeded(91);
    for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(20,7,0,${.15 + rnd() * .4})`; x.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 7, 1); }
    scratches(x, S, S, rnd, 420, 26);
  }));
  function walnutMat(repeat = .24, tint = 0xffffff, rough = .42) {
    const t = keep('walnut' + repeat, () => { const c = walnutMap().clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; });
    return new THREE.MeshStandardMaterial({ map: t, color: tint, bumpMap: t, bumpScale: .012, roughness: rough, metalness: .05, envMapIntensity: .55 });
  }
  /** Ottone anticato: spazzolatura, patina scura e graffi */
  const brassMap = () => keep('brass', () => tex(512, 512, x => {
    const img = x.createImageData(512, 512), d = img.data;
    for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
      const k = (noise(i / 90, j / 1.3) - .5) * .3 + (noise(i / 3, j / 3) - .5) * .12, patina = Math.max(0, fbm(i / 70, j / 70) - .48) * 1.7;
      const p = (j * 512 + i) * 4;
      d[p] = (196 + k * 120) * (1 - patina * .5); d[p + 1] = (164 + k * 105) * (1 - patina * .52); d[p + 2] = (98 + k * 70) * (1 - patina * .6); d[p + 3] = 255;
    }
    x.putImageData(img, 0, 0); scratches(x, 512, 512, seeded(17), 260, 30);
  }));
  const brassPBR = () => new THREE.MeshStandardMaterial({ map: brassMap(), color: 0xf2dfae, metalness: .82, roughness: .36, envMapIntensity: 1.15 });

  /** Faccia di una casella: smalto su legno, bordi scheggiati, sporco negli spigoli */
  function tileMap(color, seed, chip) {
    return keep(['tile', color, seed, chip].join(), () => tex(192, 448, x => {
      const W = 192, H = 448, rnd = seeded(seed * 131 + 7);
      x.fillStyle = color; x.fillRect(0, 0, W, H);
      const low = document.createElement('canvas'); low.width = 48; low.height = 112;
      const lx = low.getContext('2d'), img = lx.createImageData(48, 112), d = img.data;
      for (let j = 0; j < 112; j++) for (let i = 0; i < 48; i++) {
        const k = fbm(i / 11 + seed * 3.7, j / 17 + seed), p = (j * 48 + i) * 4, light = k > .5;
        d[p] = light ? 255 : 45; d[p + 1] = light ? 236 : 22; d[p + 2] = light ? 205 : 5; d[p + 3] = Math.abs(k - .5) * 110;
      }
      lx.putImageData(img, 0, 0); x.drawImage(low, 0, 0, W, H);
      for (let i = 0; i < 90; i++) { // venature nel verso della casella
        const px = rnd() * W, wob = rnd() * 16 - 8;
        x.strokeStyle = rnd() > .5 ? `rgba(45,20,3,${.03 + rnd() * .08})` : `rgba(255,238,208,${.02 + rnd() * .05})`;
        x.lineWidth = .5 + rnd() * 2.2; x.beginPath(); x.moveTo(px, -5);
        x.bezierCurveTo(px + wob, H * .3, px - wob, H * .7, px + wob * .5, H + 5); x.stroke();
      }
      scratches(x, W, H, rnd, 26, 30);
      // spigoli: ombra di sporco, filo di luce e vernice saltata
      [[0, 0, 26, 0], [W, 0, W - 26, 0], [0, 0, 0, 26], [0, H, 0, H - 26]].forEach(([a, b, c, e]) => {
        const g = x.createLinearGradient(a, b, c, e); g.addColorStop(0, 'rgba(35,15,2,.55)'); g.addColorStop(1, 'rgba(35,15,2,0)');
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      });
      x.lineWidth = 3; x.strokeStyle = 'rgba(255,238,205,.34)'; x.strokeRect(5, 5, W - 10, H - 10);
      for (let i = 0; i < 42 * chip; i++) {
        const e = Math.floor(rnd() * 4), t = rnd(), inset = rnd() * rnd() * 7;
        const px = e < 2 ? t * W : (e === 2 ? inset : W - inset), py = e < 2 ? (e ? H - inset : inset) : t * H;
        x.fillStyle = rnd() > .35 ? `rgba(214,178,128,${.45 + rnd() * .45})` : 'rgba(60,32,12,.6)';
        x.beginPath(); x.ellipse(px, py, 1 + rnd() * 3.5, .5 + rnd() * 1.7, e < 2 ? 0 : Math.PI / 2, 0, TAU); x.fill();
      }
    }));
  }
  const badge = icon => keep('badge' + icon, () => tex(192, 192, x => {
    const c = 96;
    const sh = x.createRadialGradient(c + 3, c + 6, 70, c + 3, c + 6, 92);
    sh.addColorStop(0, 'rgba(30,12,0,.55)'); sh.addColorStop(1, 'rgba(30,12,0,0)');
    x.fillStyle = sh; x.fillRect(0, 0, 192, 192);
    const g = x.createRadialGradient(72, 66, 10, c, c, 80);
    g.addColorStop(0, '#fbefd6'); g.addColorStop(1, '#d3bc90');
    x.fillStyle = g; x.beginPath(); x.arc(c, c, 76, 0, TAU); x.fill();
    x.lineWidth = 9; x.strokeStyle = '#5d3a1c'; x.stroke();
    x.lineWidth = 3; x.strokeStyle = '#b8944e'; x.beginPath(); x.arc(c, c, 66, 0, TAU); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2B2118';
    x.shadowColor = 'rgba(40,20,0,.45)'; x.shadowBlur = 3; x.shadowOffsetY = 3;
    x.font = '92px ' + EMOJI; x.fillText(icon, c, c + 6); x.shadowColor = 'transparent'; x.fillText(icon, c, c + 6); x.shadowColor = 'transparent';
    x.globalCompositeOperation = 'source-atop'; // l'usura tocca solo il disco
    scratches(x, 192, 192, seeded(icon.codePointAt(0)), 40, 24);
    x.fillStyle = 'rgba(150,105,45,.05)'; x.fillRect(0, 0, 192, 192);
  }));
  /** Casella: tassello a spicchio con la texture distesa sulla sua forma */
  function tile(ri, ro, a0, a1, y, h, map) {
    const s = new THREE.Shape();
    s.absarc(0, 0, ro, -a1, -a0, false); s.absarc(0, 0, ri, -a0, -a1, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .022, bevelThickness: .03, bevelSegments: 3, curveSegments: 8 });
    const p = g.attributes.position, uv = g.attributes.uv, mid = -(a0 + a1) / 2;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), a = Math.atan2(py, px) - mid;
      uv.setXY(i, Math.atan2(Math.sin(a), Math.cos(a)) / (a1 - a0) + .5, (Math.hypot(px, py) - ri) / (ro - ri));
    }
    g.rotateX(-Math.PI / 2);
    return mesh(g, [new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .006, roughness: .5, metalness: .03, envMapIntensity: .45 }), walnutMat(.6, 0xd8b08a, .6)], 0, y, 0);
  }
  /** Ombra morbida dipinta: anello (ri..ro) oppure macchia rotonda */
  function ringShadow(ri, ro, stops, y, parent = statics) {
    const map = keep('ring' + [ri, ro, stops].join(), () => tex(512, 512, x => {
      const g = x.createRadialGradient(256, 256, 256 * ri / ro, 256, 256, 256);
      stops.forEach(([at, a]) => g.addColorStop(at, `rgba(12,4,0,${a})`));
      x.fillStyle = g; x.beginPath(); x.arc(256, 256, 256, 0, TAU); x.arc(256, 256, 256 * ri / ro, 0, TAU, true); x.fill();
    }));
    const m = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 128), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; parent.add(m); return m;
  }
  function blob(size, parent) {
    const map = keep('blob', () => tex(128, 128, x => {
      const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
      g.addColorStop(0, 'rgba(8,3,0,.75)'); g.addColorStop(.55, 'rgba(8,3,0,.4)'); g.addColorStop(1, 'rgba(8,3,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; parent.add(m); return m;
  }

  // dadi: cubo smussato d'avorio con punti scavati
  const FACE = [3, 4, 1, 6, 2, 5];
  const NORMAL = { 3: [1,0,0], 4: [-1,0,0], 1: [0,1,0], 6: [0,-1,0], 2: [0,0,1], 5: [0,0,-1] };
  const PIPS = { 1:[[1,1]], 2:[[0,0],[2,2]], 3:[[0,0],[1,1],[2,2]], 4:[[0,0],[2,0],[0,2],[2,2]],
    5:[[0,0],[2,0],[1,1],[0,2],[2,2]], 6:[[0,0],[2,0],[0,1],[2,1],[0,2],[2,2]] };
  function dieFace(n) {
    return keep('die' + n, () => tex(256, 256, x => {
      x.fillStyle = '#eadbb8'; x.fillRect(0, 0, 256, 256);
      const rnd = seeded(n * 53);
      for (let i = 0; i < 2600; i++) { x.fillStyle = rnd() > .5 ? 'rgba(255,250,232,.3)' : 'rgba(120,85,40,.12)'; x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 2); }
      scratches(x, 256, 256, rnd, 26, 40);
      PIPS[n].forEach(([i, j]) => {
        const px = 68 + i * 60, py = 68 + j * 60, r = n === 1 ? 29 : 22;
        x.fillStyle = 'rgba(255,248,225,.9)'; x.beginPath(); x.arc(px, py + 3, r + 1, 0, TAU); x.fill();
        const g = x.createRadialGradient(px, py + r * .35, 1, px, py, r);
        g.addColorStop(0, '#5a361c'); g.addColorStop(1, '#1c0d04');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      });
    }));
  }
  function dieMesh() {
    const size = .98, rad = .19;
    const g = new THREE.BoxGeometry(size, size, size, 14, 14, 14), p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    const k = size / 2 - rad;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); c.copy(v).clampScalar(-k, k); v.sub(c).setLength(rad).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const mats = FACE.map(n => new THREE.MeshPhysicalMaterial({ map: dieFace(n), bumpMap: dieFace(n), bumpScale: .02,
      roughness: .46, clearcoat: .25, clearcoatRoughness: .35, envMapIntensity: .4 }));
    return mesh(g, mats, 0, 0, 0, pivot);
  }
  function restQuat(v, yaw) {
    const up = new THREE.Vector3(0, 1, 0);
    return new THREE.Quaternion().setFromAxisAngle(up, yaw)
      .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMAL[v]), up));
  }

  /** Feltro centrale con fibre, stemma d'alloro e invito al lancio */
  function centerpiece() {
    const felt = keep('felt', () => tex(1024, 1024, x => {
      const img = x.createImageData(1024, 1024), d = img.data;
      for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) {
        const k = .8 + noise(i / 2.2, j / 2.2) * .3 + (hash(i, j) - .5) * .16 + (fbm(i / 110, j / 110) - .5) * .34, p = (j * 1024 + i) * 4;
        d[p] = 27 * k; d[p + 1] = 90 * k; d[p + 2] = 56 * k; d[p + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      const rnd = seeded(5);
      for (let i = 0; i < 5000; i++) {
        const px = rnd() * 1024, py = rnd() * 1024, a = rnd() * TAU;
        x.strokeStyle = rnd() > .5 ? 'rgba(190,230,190,.10)' : 'rgba(0,20,8,.18)';
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 7, py + Math.sin(a) * 7); x.stroke();
      }
      const gold = 'rgba(208,177,100,.9)', cx = 512, cy = 225;
      x.strokeStyle = x.fillStyle = gold;
      [[128, 7], [112, 2]].forEach(([r, w]) => { x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); });
      for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
        const a = Math.PI / 2 + side * (.35 + k * .27);
        for (const [r, tilt] of [[99, .6], [80, -.6]]) {
          x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(a + Math.PI / 2 + tilt * side);
          x.beginPath(); x.ellipse(0, 0, 14, 5, 0, 0, TAU); x.fill(); x.restore();
        }
      }
      x.fillStyle = '#174a30'; x.fillRect(cx - 118, cy - 33, 236, 66);
      x.lineWidth = 3; x.strokeRect(cx - 118, cy - 33, 236, 66);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e6cf8a';
      x.font = '700 50px Georgia, "Times New Roman", serif'; x.fillText('SOPHIA', cx, cy + 3);
      x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 6; x.shadowOffsetY = 4;
      x.fillStyle = '#f4ecd6'; x.font = '700 68px system-ui, sans-serif'; x.fillText('Tocca i dadi', cx, 862);
    }));
    const floor = mesh(new THREE.CircleGeometry(FELT_R, 96), new THREE.MeshStandardMaterial({ map: felt, bumpMap: felt, bumpScale: .01, roughness: .97, envMapIntensity: .15 }), 0, .09, 0);
    floor.rotation.x = -Math.PI / 2;
    ringShadow(1.5, FELT_R, [[0, 0], [.6, .2], [1, .75]], .095);
  }

  /* ── Corona dei giocatori: cornice e targhetta in ottone, castoni laurea e luce di turno ── */
  function plaqueTexture(text, arc, flip, active) {
    // texture piana vista dall'alto: il testo segue la curva della targhetta
    const S = 1024, k = S / 2 / CROWN_R, R = 2.93 * k;
    return tex(S, S, x => {
      x.translate(S / 2, S / 2);
      const a0 = Math.PI / 2 - arc / 2, a1 = Math.PI / 2 + arc / 2;
      const shape = () => { x.beginPath(); x.arc(0, 0, R + 30, a0, a1); x.arc(0, 0, R - 30, a1, a0, true); x.closePath(); };
      shape(); x.save(); x.clip();
      x.drawImage(brassMap().image, -S / 2, -S / 2, S, S);
      if (active) { x.fillStyle = 'rgba(255,226,150,.2)'; x.fillRect(-S / 2, -S / 2, S, S); }
      x.restore();
      shape(); x.lineWidth = 6; x.strokeStyle = '#5a3f15'; x.stroke();
      x.lineWidth = 2; x.strokeStyle = 'rgba(255,240,190,.75)';
      x.beginPath(); x.arc(0, 0, R + 22, a0 + .02, a1 - .02); x.stroke(); x.beginPath(); x.arc(0, 0, R - 22, a0 + .02, a1 - .02); x.stroke();
      let size = 40;
      x.font = `700 ${size}px Georgia, serif`;
      while (x.measureText(text).width > arc * R - 40 && size > 20) x.font = `700 ${--size}px Georgia, serif`;
      const total = x.measureText(text).width;
      let run = 0;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const ch of text) {
        const w = x.measureText(ch).width, off = (run + w / 2 - total / 2) / R;
        const a = flip ? Math.PI / 2 + off : Math.PI / 2 - off;
        x.save(); x.translate(Math.cos(a) * R, Math.sin(a) * R); x.rotate(a + (flip ? Math.PI / 2 : -Math.PI / 2));
        x.fillStyle = 'rgba(255,238,185,.8)'; x.fillText(ch, 0, 3); // incisione
        x.fillStyle = '#2b1903'; x.fillText(ch, 0, 1); x.restore(); run += w;
      }
    });
  }
  const polar = (o, a, r, y) => { o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); return o; };
  function buildTray(players) {
    if (tray) { dispose(tray); statics.remove(tray); }
    tray = new THREE.Group(); statics.add(tray); seats = [];
    const n = Math.max(1, players.length), step = TAU / n;
    const put = (g, m, a = 0, r = 0, y = 0) => polar(mesh(g, m, 0, 0, 0, tray), a, r, y);
    const brass = brassPBR();
    const screw = (a, r, y) => {
      put(cyl(.058, .066, .04, 16), brass, a, r, y);
      put(new THREE.BoxGeometry(.075, .012, .016), mat('#3a270c'), a, r, y + .022).rotation.y = a * 3;
    };
    // piano in noce a corona e cornici tornite
    const ring = new THREE.Shape(); ring.absarc(0, 0, CROWN_R, 0, TAU, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, FELT_R, 0, TAU, true); ring.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(ring, { depth: .26, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 96 });
    g.rotateX(-Math.PI / 2); put(g, walnutMat(.22, 0xc4b0a2), 0, 0, .06);
    [[FELT_R + .03, .095], [CROWN_R - .06, .075]].forEach(([r, t]) => {
      put(new THREE.TorusGeometry(r, t, 16, 160), walnutMat(2, 0xffffff, .3), 0, 0, .35).rotation.x = Math.PI / 2;
    });
    put(new THREE.TorusGeometry(FELT_R + .15, .014, 8, 160), brass, 0, 0, .385).rotation.x = Math.PI / 2;
    const y = .37;
    for (let i = 0; i < n; i++) {
      const at = Math.PI / 2 + i * step, arc = Math.min(step * .72, 1.2);
      // cornice d'ottone intorno allo spicchio, con viti agli angoli
      const half = Math.min(step / 2 - .05, 1.1), ri = FELT_R + .26, ro = CROWN_R - .19, pts = [];
      const add = (r, a) => pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
      for (let k = 0; k <= 24; k++) add(ro, at - half + 2 * half * k / 24);
      for (let k = 1; k < 6; k++) add(ro - (ro - ri) * k / 6, at + half);
      for (let k = 0; k <= 24; k++) add(ri, at + half - 2 * half * k / 24);
      for (let k = 1; k < 6; k++) add(ri + (ro - ri) * k / 6, at - half);
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .05), 200, .022, 8, true), brass);
      [-1, 1].forEach(s => { screw(at + s * (half - .045), ro - .1, y); screw(at + s * (half - .075), ri + .1, y); });
      const face = new THREE.Mesh(new THREE.CircleGeometry(CROWN_R, 96),
        new THREE.MeshStandardMaterial({ transparent: true, alphaTest: .4, roughness: .38, metalness: .55, envMapIntensity: 1 }));
      face.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - at); face.position.y = y + .03 + i * .001; face.receiveShadow = true; tray.add(face);
      // spessore della targhetta
      const plate = new THREE.Shape();
      plate.absarc(0, 0, 3.14, -at - arc / 2, -at + arc / 2, false); plate.absarc(0, 0, 2.72, -at + arc / 2, -at - arc / 2, true);
      const pg = new THREE.ExtrudeGeometry(plate, { depth: .045, bevelEnabled: false, curveSegments: 24 });
      pg.rotateX(-Math.PI / 2); put(pg, brass, 0, 0, y - .025);
      // castoni lungo il bordo esterno
      const gap = Math.min(.125, step * .8 / 6);
      const coins = ORDER.map((key, d) => {
        const a = at + (d - 2.5) * gap;
        put(cyl(.165, .185, .05, 32), brass, a, 3.47, y);
        put(cyl(.135, .135, .02, 32), mat('#241207', { roughness: .85 }), a, 3.47, y + .022);
        put(new THREE.TorusGeometry(.155, .025, 10, 32), brass, a, 3.47, y + .045).rotation.x = Math.PI / 2;
        const coin = put(cyl(.14, .15, .08, 32), mat(PAINT[key], { roughness: .28, metalness: .45 }), a, 3.47, y + .055);
        const rim = mesh(new THREE.TorusGeometry(.115, .012, 8, 32), brass, 0, .042, 0, coin); rim.rotation.x = Math.PI / 2;
        const mark = decal(.18, .18, keep('coin' + key, () => tex(64, 64, x => {
          x.font = '44px ' + EMOJI; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ICON[key], 32, 36);
        })), coin);
        mark.rotation.x = -Math.PI / 2; mark.position.y = .045;
        return { key, coin };
      });
      const sweep = Math.min(step * .82, 2.2);
      const glow = put(new THREE.TorusGeometry(FELT_R + .15, .032, 10, 64, sweep), new THREE.MeshBasicMaterial({ color: 0xffc56e, toneMapped: false }), 0, 0, .44);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(FELT_R + .15, .13, 10, 64, sweep),
        new THREE.MeshBasicMaterial({ color: 0xff9a26, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = Math.PI / 2; glow.rotation.z = at - sweep / 2; glow.visible = false; glow.castShadow = false; glow.add(halo);
      seats.push({ at, arc, face, coins, glow, halo, label: '' });
    }
  }
  function updateTray(players, current) {
    const key = String(players.length);
    const fresh = !tray || trayKey !== key;
    if (fresh) { buildTray(players); trayKey = key; }
    const step = TAU / seats.length;
    // la corona gira: lo spicchio di turno arriva davanti
    const want = (current || 0) * step;
    const turn = Math.atan2(Math.sin(want - trayTarget), Math.cos(want - trayTarget));
    trayTarget += turn;
    if (fresh) tray.rotation.y = trayTarget;
    seats.forEach((s, i) => {
      const p = players[i]; if (!p) return;
      const name = String(p.name || `Giocatore ${i + 1}`).toUpperCase();
      const text = `G${i + 1}: ${name.length > 14 ? name.slice(0, 13) + '…' : name} • ${p.score || 0} PT`;
      const flip = Math.cos((i - (current || 0)) * step) < -.3, active = i === current;
      const label = [text, flip, active].join();
      if (label !== s.label) {
        s.label = label;
        const m = s.face.material; if (m.map) m.map.dispose();
        m.map = plaqueTexture(text, s.arc, flip, active); m.needsUpdate = true;
      }
      s.glow.visible = active;
      s.coins.forEach(c => { c.coin.visible = !!p.earned?.has?.(c.key); });
    });
  }
  function dispose(group) {
    group.traverse(o => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => { if (m.map && !m.map.userData.keep) m.map.dispose(); m.dispose(); });
    });
  }

  /* ── Luci: lampada calda che si muove, riflesso freddo, bagliore di turno e lampo dei dadi ── */
  let lamp, candle, turnLight, flash, aimX = 0, aimZ = 0, tiltOn = false;
  function lights() {
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
    scene.add(new THREE.HemisphereLight(0xffefd6, 0x1a1230, .1));
    lamp = new THREE.DirectionalLight(0xffdfae, 1.28); lamp.position.set(-5, 11, 3); lamp.castShadow = true;
    lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .02; lamp.shadow.radius = 3;
    Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(lamp);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; lamp.shadow.mapSize.set(1024, 1024);
    const rimLight = new THREE.DirectionalLight(0x9db4ff, .24); rimLight.position.set(7, 4, -6); scene.add(rimLight);
    candle = new THREE.PointLight(0xffc27a, .4, 11, 2); candle.position.set(-1.5, 3.2, -1); scene.add(candle);
    turnLight = new THREE.PointLight(0xff9d2e, .9, 3.6, 2); turnLight.position.set(0, .95, 2.45); scene.add(turnLight);
    flash = new THREE.PointLight(0xffd9a0, 0, 7, 2); flash.position.set(0, 2, .3); scene.add(flash);
  }
  // la lampada segue il dito o l'inclinazione del telefono
  function tilt(e) {
    if (e.gamma == null) return;
    tiltOn = true;
    aimX = Math.max(-1, Math.min(1, e.gamma / 30)); aimZ = Math.max(-1, Math.min(1, (e.beta - 40) / 30));
  }
  function animateLights(dt, now, still) {
    if (flash.intensity > .01) flash.intensity *= Math.pow(.02, dt); else flash.intensity = 0;
    if (still) return;
    const ax = aimX + (tiltOn ? 0 : Math.sin(now * .23) * .45), az = aimZ + (tiltOn ? 0 : Math.cos(now * .17) * .35);
    lamp.position.x += (-4 + ax * 4 - lamp.position.x) * Math.min(1, dt * 2.5);
    lamp.position.z += (3 + az * 4 - lamp.position.z) * Math.min(1, dt * 2.5);
    const flicker = noise(now * 3.1, .5) - .5;
    candle.intensity = .4 + flicker * .18; candle.position.x = -1.5 + Math.sin(now * .4) * 1.2;
    turnLight.intensity = .9 + Math.sin(now * 3.4) * .25;
  }

  function resolveHost(preferred) {
    if (preferred && document.getElementById(preferred)) return document.getElementById(preferred);
    return document.getElementById('ambientBoard') || document.getElementById('tpBoard');
  }

  function attachTo(hostId) {
    const next = resolveHost(hostId);
    if (!next || !renderer) return false;
    if (host === next) return true;
    if (host) host.classList.remove('is-3d');
    host = next;
    host.classList.add('is-3d');
    host.appendChild(renderer.domElement);
    // force resize on next frame
    if (renderer.domElement) renderer.domElement.dataset.size = '';
    return true;
  }

  function setIdle(on) {
    idle = !!on;
    if (idle) idleT = 0;
  }

  function init(preferredHost) {
    if (renderer) {
      if (preferredHost) attachTo(preferredHost);
      return true;
    }
    host = resolveHost(preferredHost);
    if (failed || !host || !window.THREE) return false;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (e) { failed = true; return false; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.classList.add('is-3d'); host.appendChild(renderer.domElement);
    scene = new THREE.Scene(); pivot = new THREE.Group(); scene.add(pivot);
    camera = new THREE.PerspectiveCamera(27, 1, .1, 100);
    studio(renderer, scene); scene.environment = scene.userData.env;
    lights();
    window.addEventListener('deviceorientation', tilt, { passive: true });
    die = [dieMesh(), dieMesh()];
    die.forEach(d => { d.userData.blob = blob(1.7, pivot); });
    die.forEach((d, i) => { d.position.set(i ? .78 : -.78, .58, .1); d.quaternion.copy(restQuat(i + 1, 0)); });
    let x0 = null, start = null, moved = false;
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'pointer';

    function pickAt(clientX, clientY) {
      if (!camera || !die.length) return { onDie: false, inCenter: false };
      const b = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - b.left) / b.width) * 2 - 1,
        -((clientY - b.top) / b.height) * 2 + 1
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      // recursive: true per mesh con materiali multipli
      const onDie = ray.intersectObjects(die, true).length > 0;
      const hit = new THREE.Vector3();
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const inCenter = ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < FELT_R;
      return { onDie, inCenter };
    }

    function tryRollFrom3D() {
      if (rolling) return;
      if (typeof window.rollDice === 'function') {
        window.rollDice();
        return;
      }
      const btn = document.getElementById('rollDiceBtn');
      if (btn && !btn.disabled) btn.click();
    }

    canvas.addEventListener('pointerdown', e => {
      x0 = e.clientX;
      start = [e.clientX, e.clientY];
      moved = false;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    canvas.addEventListener('pointermove', e => {
      if (!tiltOn) { const b = canvas.getBoundingClientRect(); aimX = (e.clientX - b.left) / b.width * 2 - 1; aimZ = (e.clientY - b.top) / b.height * 2 - 1; }
      if (x0 === null) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 2) {
        pivot.rotation.y += dx * 0.008;
        x0 = e.clientX;
        moved = true;
      }
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 14) moved = true;
    });
    canvas.addEventListener('pointerup', e => {
      const wasMoved = moved;
      const s = start;
      x0 = null; start = null; moved = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      if (!s || rolling) return;
      // soglia più tollerante su mobile (~18px)
      if (wasMoved && Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 18) return;
      const { onDie, inCenter } = pickAt(e.clientX, e.clientY);
      if (onDie || inCenter) tryRollFrom3D();
    });
    canvas.addEventListener('pointercancel', () => { x0 = null; start = null; moved = false; });
    // click desktop fallback
    canvas.addEventListener('click', e => {
      if (rolling) return;
      const { onDie, inCenter } = pickAt(e.clientX, e.clientY);
      if (onDie || inCenter) tryRollFrom3D();
    });
    clock = new THREE.Clock(); renderer.setAnimationLoop(frame);
    return true;
  }

  function build(list, cats, preferredHost) {
    if (!init(preferredHost)) return false;
    if (preferredHost) attachTo(preferredHost);
    spaces = list; heights = [];
    shaderUniforms.length = 0;
    if (statics) { dispose(statics); pivot.remove(statics); }
    statics = new THREE.Group(); pivot.add(statics);
    tray = null; trayKey = '';
    // tagliere rotondo in noce con bordo tornito
    const side = walnutMat(1, 0x9a8070);
    mesh(cyl(R1 + .32, R1 + .46, .5, 160), [side, walnutMat(2, 0x8a7060), side], 0, -.32);
    const rim = mesh(new THREE.TorusGeometry(R1 + .2, .15, 20, 200), walnutMat(2, 0xf0e0d0, .28), 0, -.05);
    rim.rotation.x = Math.PI / 2; rim.scale.z = .8;
    const step = TAU / list.length, half = step * .474;
    list.forEach((sp, i) => {
      const color = PAINT[sp.catKey] || (cats.find(c => c.key === sp.catKey) || cats[0]).color;
      const special = ['rollagain', 'trap', 'boost', 'wild', 'split'].includes(sp.kind);
      // le sedi sporgono e restano in colore pieno, le speciali sono in acero con una fascetta
      const h = sp.isHq ? .32 : .16, y = -.02;
      heights[i] = h + y + .03;
      tile(R0, sp.isHq ? R1 + .14 : R1, sp.angle - half, sp.angle + half, y, h, tileMap(special ? '#e6d7b4' : color, i + 1, special ? .7 : 1.15));
      if (special) {
        const outer = i % 2 === 0;
        tile(outer ? R1 - .46 : R0 + .07, outer ? R1 - .08 : R0 + .46, sp.angle - half * .8, sp.angle + half * .8,
          heights[i] - .014, .006, tileMap(color, i + 60, .8));
      }
      const ic = decal(.74, .74, badge(ICON[special ? sp.kind : sp.catKey] || '❓'));
      flat(ic, sp.angle, (R0 + R1) / 2 + (special ? (i % 2 ? .18 : -.18) : .12), heights[i] + .014 + (i % 2) * .002);
      ic.rotation.z = 0;
    });
    ringShadow(CROWN_R - .02, CROWN_R + .42, [[0, .8], [.35, .35], [1, 0]], .176);
    centerpiece();
    if (last) updateTray(last[0], last[1]);
    return true;
  }

  function studio(r, target) {
    const env = tex(512, 256, x => {
      const g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#a8987c'); g.addColorStop(.45, '#453628'); g.addColorStop(.6, '#1c1626'); g.addColorStop(1, '#0a0810');
      x.fillStyle = g; x.fillRect(0, 0, 512, 256);
      [[40, 30, 110, 56, '#fffdf4'], [300, 18, 34, 96, '#ffe9bd'], [430, 60, 60, 30, '#b9c8ff']].forEach(([a, b, w, h, c]) => {
        x.shadowColor = c; x.shadowBlur = 30; x.fillStyle = c; x.fillRect(a, b, w, h);
      });
    });
    env.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(r);
    target.userData.env = pm.fromEquirectangular(env).texture;
    env.dispose(); pm.dispose();
  }
  const enamel = (color, sc) => new THREE.MeshPhysicalMaterial({ color: col(color), roughness: .22, metalness: .35,
    clearcoat: 1, clearcoatRoughness: .08, envMap: sc.userData.env, envMapIntensity: .8 });
  // oro, argento e vetri delle pedine prendono gli stessi riflessi
  const shine = (g, sc) => g.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) { o.material.envMap = sc.userData.env; o.material.envMapIntensity = .8; } });

  /* ── Shader personalizzati ── */
  const shaderUniforms = []; // aggiornati ogni frame (uTime)

  /** Alone energetico (Fresnel) per anello giocatore attivo */
  function fresnelRingMat(hex = GOLD) {
    const base = col(hex);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Vector3(base.r, base.g, base.b) },
        uIntensity: { value: 1.15 }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.4);
          float pulse = 0.75 + 0.25 * sin(uTime * 3.5);
          float a = fres * uIntensity * pulse;
          gl_FragColor = vec4(uColor * (0.6 + fres), a);
        }`
    });
    shaderUniforms.push(m.uniforms);
    return m;
  }

  /** Iridescenza / holo per cornice avatar e dettagli */
  function holoMat(hex = '#88ccff') {
    const base = col(hex);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uBase: { value: new THREE.Vector3(base.r, base.g, base.b) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBase;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vView;
        // pseudo rainbow da angolo di vista
        vec3 irid(float t) {
          return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }
        void main() {
          float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 1.6);
          float band = sin(vUv.x * 12.0 + vUv.y * 8.0 + uTime * 1.6) * 0.5 + 0.5;
          vec3 rainbow = irid(band * 0.35 + fres * 0.5 + uTime * 0.08);
          vec3 col = mix(uBase, rainbow, 0.55 + fres * 0.35);
          float a = 0.55 + fres * 0.4;
          gl_FragColor = vec4(col, a);
        }`
    });
    shaderUniforms.push(m.uniforms);
    return m;
  }

  /** Oro animato con highlight che scorre */
  function goldShaderMat() {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Vector3(col(GOLD).r, col(GOLD).g, col(GOLD).b) }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          float ndv = max(dot(normalize(vNormal), normalize(vView)), 0.0);
          float fres = pow(1.0 - ndv, 2.0);
          // highlight che scorre lungo Y
          float sweep = smoothstep(0.15, 0.0, abs(fract(vPos.y * 1.2 + uTime * 0.35) - 0.5) - 0.12);
          vec3 c = uColor * (0.55 + ndv * 0.45) + vec3(1.0, 0.95, 0.7) * (sweep * 0.55 + fres * 0.35);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    shaderUniforms.push(m.uniforms);
    return m;
  }

  /** Felt / panno verde con rumore leggero (tavolo da gioco) */
  function feltMat(hex = GREEN) {
    const base = col(hex);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Vector3(base.r, base.g, base.b) }
      },
      vertexShader: `
        varying vec3 vPos;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vPos;
        varying vec3 vNormal;
        varying vec3 vView;
        float hash(vec3 p) {
          return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }
        float noise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n =
            mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                    mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                    mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
          return n;
        }
        void main() {
          float n = noise(vPos * 6.5) * 0.55 + noise(vPos * 18.0) * 0.25 + noise(vPos * 42.0) * 0.12;
          float ndv = max(dot(normalize(vNormal), normalize(vView)), 0.0);
          // fibre del felt: leggera anisotropia
          float fiber = noise(vec3(vPos.x * 40.0, vPos.z * 40.0, 0.0)) * 0.08;
          vec3 c = uColor * (0.72 + n * 0.28 + fiber) * (0.55 + ndv * 0.5);
          // riflesso soffuso tipo panno illuminato
          c += vec3(0.04, 0.07, 0.05) * pow(ndv, 3.0);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    shaderUniforms.push(m.uniforms);
    return m;
  }

  /** Bordo HQ con alone oro leggero */
  function hqRimMat(hex) {
    const base = col(hex);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Vector3(base.r, base.g, base.b) }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.2);
          float pulse = 0.7 + 0.3 * sin(uTime * 2.2);
          vec3 gold = vec3(0.85, 0.65, 0.2);
          vec3 c = mix(uColor, gold, 0.45) * (0.5 + fres);
          gl_FragColor = vec4(c, fres * 0.85 * pulse);
        }`
    });
    shaderUniforms.push(m.uniforms);
    return m;
  }

  // pedina da scacchi tornita, come nel logo
  function pawnShape(m, parent) {
    const g = new THREE.Group(); parent.add(g);
    const pts = [[0,0],[.34,0],[.35,.09],[.27,.13],[.29,.18],[.19,.25],[.12,.52],[.22,.56],[.22,.61],[.1,.65],[0,.65]];
    mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 32), m, 0, 0, 0, g);
    mesh(new THREE.SphereGeometry(.19, 24, 18), m, 0, .78, 0, g);
    return g;
  }
  // segnalini da gioco da tavolo, uno diverso per ogni posto (muso verso +x)
  const lathe = (pts, m, g, y = 0) => mesh(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), 48), m, 0, y, 0, g);
  const hoop = (r, t, m, g, y) => { const o = mesh(new THREE.TorusGeometry(r, t, 12, 48), m, 0, y, 0, g); o.rotation.x = Math.PI / 2; return o; };
  // sagoma vista di lato, estrusa con bordi arrotondati
  function side(pts, depth, m, g, bevel = .035) {
    const s = new THREE.Shape(); s.moveTo(...pts[0]);
    pts.slice(1).forEach(q => q.length === 4 ? s.quadraticCurveTo(...q) : s.lineTo(...q));
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 16 });
    geo.translate(0, 0, -depth / 2); return mesh(geo, m, 0, 0, 0, g);
  }
  const dark = () => mat('#14211b', { roughness: .25, metalness: .3 });
  // basetta comune: smalto del colore del giocatore e filetto oro
  function base(g, m) {
    lathe([[0, 0], [.42, 0], [.445, .025], [.44, .065], [.39, .1], [0, .1]], m, g);
    hoop(.425, .022, gold(), g, .068);
  }
  const TOKENS = [
    function cilindro(g, m) {
      base(g, m);
      lathe([[0, .1], [.38, .11], [.41, .17], [.38, .18], [.34, .15], [.25, .15], [.225, .3], [.235, .55], [.27, .72], [.25, .745], [0, .76]], m, g);
      lathe([[.24, .17], [.262, .17], [.245, .29], [.232, .29]], gold(), g);
      mesh(new THREE.SphereGeometry(.04, 16, 12), gold(), 0, .23, .262, g);
    },
    function auto(g, m) {
      base(g, m);
      side([[-.42, .22], [-.44, .36, -.3, .37], [-.2, .38], [-.14, .58, .02, .57], [.14, .56, .2, .39], [.36, .36], [.46, .33, .43, .22]], .26, m, g, .05);
      side([[-.12, .4], [-.08, .53, .02, .52], [.02, .4]], .38, dark(), g, .008);
      side([[.06, .4], [.06, .515], [.12, .5, .15, .4]], .38, dark(), g, .008);
      [-.25, .27].forEach(x => [-.19, .19].forEach(z => {
        mesh(cyl(.115, .115, .09, 32), dark(), x, .215, z, g).rotation.x = Math.PI / 2;
        mesh(cyl(.055, .055, .11, 24), gold(), x, .215, z, g).rotation.x = Math.PI / 2;
      }));
      [-.09, .09].forEach(z => mesh(new THREE.SphereGeometry(.035, 16, 12), gold(), .47, .31, z, g));
    },
    function nave(g, m) {
      base(g, m);
      side([[-.36, .16], [-.46, .36], [.5, .36], [.38, .17, .2, .16]], .24, m, g, .05);
      mesh(new THREE.BoxGeometry(.5, .035, .28), gold(), -.02, .415, 0, g);
      side([[-.24, .43], [-.24, .56], [.14, .56], [.2, .43]], .18, mat('#f8f1de'), g, .02);
      [-.14, .04].forEach(x => {
        mesh(cyl(.055, .065, .24, 24), m, x, .69, 0, g); mesh(cyl(.06, .06, .05, 24), gold(), x, .83, 0, g);
      });
      mesh(cyl(.012, .012, .34, 8), gold(), .3, .57, 0, g); mesh(new THREE.SphereGeometry(.028, 12, 8), gold(), .3, .75, 0, g);
    },
    function cane(g, m) {
      base(g, m);
      side([[-.34, .3], [-.37, .5], [-.42, .72], [-.36, .75], [-.27, .54], [.04, .52], [.1, .62], [.12, .76], [.15, .9], [.22, .76], [.3, .74],
        [.34, .66], [.48, .63], [.5, .52, .4, .5], [.28, .49], [.24, .32], [.24, .13], [.13, .13], [.11, .29], [-.16, .29], [-.18, .13], [-.29, .13]], .2, m, g, .045);
      [-.15, .15].forEach(z => mesh(new THREE.SphereGeometry(.028, 16, 12), dark(), .29, .66, z, g));
      mesh(new THREE.SphereGeometry(.045, 16, 12), dark(), .52, .59, 0, g);
      mesh(new THREE.BoxGeometry(.07, .05, .31), gold(), .14, .52, 0, g);
    },
    function ditale(g, m) {
      base(g, m);
      const silver = mat('#e9e4d6', { metalness: .9, roughness: .22 });
      lathe([[0, .1], [.33, .1], [.34, .16], [.3, .18], [.255, .55], [.23, .72], [.17, .8], [.08, .835], [0, .84]], m, g);
      [.2, .29].forEach((y, k) => hoop(.305 - k * .012, .022, gold(), g, y));
      for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) {
        const a = (k + r % 2 / 2) * TAU / 14, y = .39 + r * .09, q = .28 - r * .014;
        mesh(new THREE.SphereGeometry(.022, 8, 6), silver, Math.cos(a) * q, y, Math.sin(a) * q, g);
      }
    },
    function razzo(g, m) {
      base(g, m);
      const ivory = mat('#f8f1de', { roughness: .3 });
      lathe([[0, .16], [.11, .16], [.17, .26], [.21, .45], [.195, .62], [.155, .74]], ivory, g);
      lathe([[.155, .74], [.11, .85], [.05, .94], [0, .98]], m, g);
      hoop(.157, .02, gold(), g, .74); hoop(.12, .025, gold(), g, .17);
      for (let k = 0; k < 3; k++) {
        const f = new THREE.Group(); g.add(f); f.rotation.y = k * TAU / 3 - Math.PI / 2;
        side([[.14, .46], [.34, .28, .36, .1], [.24, .13], [.13, .24]], .04, m, f, .015);
      }
      mesh(new THREE.TorusGeometry(.07, .018, 12, 32), gold(), 0, .52, .208, g);
      mesh(new THREE.SphereGeometry(.062, 20, 14), dark(), 0, .52, .19, g);
    }
  ];
  const NAMES = ['Cilindro', 'Auto', 'Nave', 'Cane', 'Ditale', 'Razzo'];
  // anteprima della pedina per la scelta a inizio partita
  let shot; const thumbs = {};
  function thumb(i, color) {
    const key = i + color;
    if (thumbs[key]) return thumbs[key];
    if (!window.THREE || shot === null) return '';
    try {
      if (!shot) {
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setSize(192, 192); r.outputEncoding = THREE.sRGBEncoding;
        const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
        cam.position.set(1.0, 1.55, 2.55); cam.lookAt(0, .45, 0);
        const sun = new THREE.DirectionalLight(0xfff1d6, .9); sun.position.set(3, 6, 4);
        sc.add(new THREE.HemisphereLight(0xfff6e0, 0x2a3d30, .9), sun);
        studio(r, sc); shot = { r, sc, cam };
      }
    } catch (e) { shot = null; return ''; }
    const g = new THREE.Group(); shot.sc.add(g);
    TOKENS[i](g, enamel(color, shot.sc)); shine(g, shot.sc);
    g.rotation.y = -.35;
    shot.r.render(shot.sc, shot.cam); shot.sc.remove(g);
    return thumbs[key] = shot.r.domElement.toDataURL();
  }
  function photoTexture(dataUrl) {
    if (!dataUrl || !window.THREE) return null;
    try {
      const tex = new THREE.TextureLoader().load(dataUrl);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      return tex;
    } catch (_) { return null; }
  }

  /** Pedina avatar: disco foto + anello colore + base animabile */
  function makeAvatarPawn(color, photo) {
    const group = new THREE.Group(); pivot.add(group);
    const body = new THREE.Group(); group.add(body);
    // base colorata
    mesh(cyl(.38, .42, .08, 32), enamel(color, scene), 0, .04, 0, body);
    // bordo dorato
    const rim = mesh(new THREE.TorusGeometry(.4, .04, 8, 40), gold(), 0, .1, 0, body);
    rim.rotation.x = Math.PI / 2;
    // disco foto (sopra)
    const tex = photoTexture(photo);
    const faceMat = tex
      ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 })
      : enamel(color, scene);
    const face = mesh(new THREE.CircleGeometry(.34, 48), faceMat, 0, .12, 0, body);
    face.rotation.x = -Math.PI / 2;
    // leggero stand
    mesh(cyl(.12, .16, .18, 16), mat('#1a1a1a', { roughness: .7 }), 0, .2, 0, body);
    let upright = null;
    let portrait = null;
    // foto verticale (billboard verso camera)
    if (tex) {
      portrait = new THREE.Group();
      body.add(portrait);
      portrait.position.set(0, .48, 0);
      upright = new THREE.Mesh(
        new THREE.PlaneGeometry(.55, .55),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.05, side: THREE.DoubleSide })
      );
      upright.castShadow = true;
      portrait.add(upright);
      // cornice olografica (shader iridescente)
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(.64, .64), holoMat(color));
      frame.position.z = -0.012;
      portrait.add(frame);
      // alone soft dietro la foto
      const halo = new THREE.Mesh(new THREE.CircleGeometry(.4, 32), fresnelRingMat(color));
      halo.position.z = -0.02;
      portrait.add(halo);
    }
    body.scale.setScalar(.9);
    // anello attivo con shader Fresnel
    const ring = mesh(new THREE.TorusGeometry(.43, .05, 12, 64), fresnelRingMat(GOLD), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    return {
      group, body, ring, portrait, upright, color, photo,
      token: 'avatar', isAvatar: true,
      from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false,
      phase: Math.random() * Math.PI * 2
    };
  }

  function makePawn(color, i, photo) {
    if (photo) return makeAvatarPawn(color, photo);
    const group = new THREE.Group(); pivot.add(group);
    const body = new THREE.Group(); group.add(body); body.scale.setScalar(.85);
    TOKENS[i % TOKENS.length](body, enamel(color, scene)); shine(body, scene);
    blob(1.35, group).position.set(.1, .006, .06);
    const ring = mesh(new THREE.TorusGeometry(.43, .05, 12, 64), fresnelRingMat(GOLD), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    return {
      group, body, ring, color, photo: null, token: i, isAvatar: false,
      from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false,
      phase: Math.random() * Math.PI * 2
    };
  }

  function update(players, current, earned) {
    last = [players, current, earned];
    if (!renderer || !spaces.length) return;
    updateTray(players, current);
    while (pawns.length > players.length) pivot.remove(pawns.pop().group);
    const at = q => (q.boardPos || 0) % spaces.length;
    players.forEach((pl, i) => {
      const token = pl.token ?? i;
      const photo = pl.photo || null;
      const photoKey = photo ? photo.slice(0, 48) : '';
      if (!pawns[i] || pawns[i].color !== pl.color || pawns[i].token !== token || pawns[i].photoKey !== photoKey) {
        if (pawns[i]) pivot.remove(pawns[i].group);
        pawns[i] = makePawn(pl.color, token, photo);
        pawns[i].token = token;
        pawns[i].photoKey = photoKey;
      }
      const p = pawns[i], idx = at(pl), a = spaces[idx].angle;
      const mates = players.map((q, j) => j).filter(j => at(players[j]) === idx);
      // fino a 6 sulla stessa casella: due file affiancate
      const k = mates.indexOf(i), crowd = mates.length > 2, rows = Math.ceil(mates.length / 2);
      const r = (R0 + R1) / 2 + (crowd ? (Math.floor(k / 2) - (rows - 1) / 2) * .48 : (k - (mates.length - 1) / 2) * .6);
      const side = crowd ? (k % 2 ? .18 : -.18) : 0;
      p.group.scale.setScalar(crowd ? .7 : 1);
      const to = new THREE.Vector3(Math.cos(a) * r - Math.sin(a) * side, heights[idx] + .03, Math.sin(a) * r + Math.cos(a) * side);
      p.ring.visible = i === current;
      p.group.rotation.y = -a - Math.PI / 2; // rivolto nel verso di marcia
      if (!p.placed) { p.group.position.copy(to); p.to.copy(to); p.placed = true; }
      else if (!to.equals(p.to)) { p.from.copy(p.group.position); p.to.copy(to); p.t = 0; }
    });
  }

  function roll(v1, v2) {
    if (!renderer) return Promise.resolve();
    const axis = () => new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
    return new Promise(done => {
      const me = rolling = { t: 0, done, d: [v1, v2].map((v, i) => ({ end: restQuat(v, (Math.random() - .5) * .5), axis: axis(), x: i ? .78 : -.78 })) };
      // se la scheda non disegna, il gioco continua lo stesso
      setTimeout(() => { if (rolling === me) { me.d.forEach((o, i) => { die[i].quaternion.copy(o.end); die[i].position.set(o.x, .58, .1); }); rolling = null; } done(); }, 1600);
    });
  }

  const waves = [];
  function wave(pos, color, size) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(.28, .4, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += .06;
    pivot.add(m); waves.push({ m, t: 0, size });
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), .05), w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const c = renderer.domElement;
    if (c.dataset.size !== w + 'x' + h) {
      c.dataset.size = w + 'x' + h; renderer.setSize(w, h); camera.aspect = w / h;
      const dir = new THREE.Vector3(0, .855, .52).normalize();
      const pts = [];
      for (let i = 0; i < 48; i++) {
        const x = Math.cos(i * TAU / 48), z = Math.sin(i * TAU / 48);
        pts.push(new THREE.Vector3(x * 6, 0, z * 6), new THREE.Vector3(x * 1.4, .8, z * 1.4));
      }
      let d = 28, mid = 0;
      for (let k = 0; k < 8; k++) {
        camera.position.copy(dir).multiplyScalar(d); camera.position.z += mid; camera.lookAt(0, 0, mid);
        camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        const q = pts.map(p => p.clone().project(camera)), xs = q.map(p => Math.abs(p.x)), ys = q.map(p => p.y);
        const top = Math.max(...ys), low = Math.min(...ys);
        mid -= (top + low) / 2 * d * .28;
        d *= Math.max(Math.max(...xs), (top - low) / 2) / .99;
      }
      camera.position.copy(dir).multiplyScalar(d); camera.position.z += mid; camera.lookAt(0, 0, mid); camera.updateProjectionMatrix();
    }
    if (tray) {
      tray.rotation.y += (trayTarget - tray.rotation.y) * Math.min(1, dt * 5);
      seats.forEach(s => { s.halo.material.opacity = .2 + .09 * Math.sin(performance.now() / 290); });
    }
    if (rolling) {
      rolling.t = Math.min(1, rolling.t + dt / 1.2);
      const left = 1 - rolling.t;
      rolling.d.forEach((o, i) => {
        die[i].quaternion.setFromAxisAngle(o.axis, left * left * 18).multiply(o.end);
        die[i].position.set(o.x + left * (i ? 1 : -1), .58 + Math.abs(Math.sin(rolling.t * Math.PI * 3)) * left * 2.6, .1 + left * 1.4);
      });
      if (rolling.t === 1) {
        flash.intensity = 2.2;
        die.forEach(d => wave(new THREE.Vector3(d.position.x, .02, d.position.z), 0xe8b450, 3));
        const f = rolling.done; rolling = null; f();
      }
    } else if (idle && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Scena viva: rotazione lenta + leggera oscillazione dadi
      idleT += dt;
      pivot.rotation.y += dt * 0.12;
      die.forEach((d, i) => {
        const phase = idleT * 1.4 + i * 1.7;
        d.position.y = .58 + Math.sin(phase) * 0.04;
        d.rotation.z = Math.sin(phase * 0.7) * 0.06;
        d.rotation.x = Math.cos(phase * 0.55) * 0.05;
      });
    }
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = performance.now() / 1000;
    animateLights(dt, now, reduceMotion);
    die.forEach(d => {
      const b = d.userData.blob, high = Math.max(0, d.position.y - .58);
      b.position.set(d.position.x + .12 + high * .2, .1, d.position.z + .08);
      b.scale.setScalar(1 + high * .35); b.material.opacity = 1 / (1 + high);
    });
    // aggiorna uniformi shader (Fresnel / holo / gold)
    for (let s = 0; s < shaderUniforms.length; s++) {
      if (shaderUniforms[s].uTime) shaderUniforms[s].uTime.value = now;
    }
    pawns.forEach((p, i) => {
      // movimento tra caselle
      if (p.t < 1) {
        p.t = Math.min(1, p.t + dt / .24);
        p.group.position.lerpVectors(p.from, p.to, p.t);
        p.group.position.y += Math.sin(p.t * Math.PI) * .7;
        if (p.t === 1) wave(p.to, p.color, 2.4);
      }
      if (reduceMotion || !p.body) return;
      const ph = (p.phase || 0) + now * (p.ring?.visible ? 2.6 : 1.8) + i * 0.9;
      // bob verticale + leggero sway
      const bobAmp = p.isAvatar ? 0.045 : 0.028;
      const swayAmp = p.isAvatar ? 0.1 : 0.05;
      p.body.position.y = Math.sin(ph) * bobAmp;
      p.body.rotation.z = Math.sin(ph * 0.7) * swayAmp * 0.35;
      p.body.rotation.x = Math.cos(ph * 0.55) * swayAmp * 0.2;
      // avatar: ritratto guarda verso la camera (billboard Y)
      if (p.portrait && camera) {
        const wx = p.group.position.x;
        const wz = p.group.position.z;
        // direzione camera nello spazio mondo → locale (pivot può ruotare)
        const camDir = new THREE.Vector3().subVectors(camera.position, p.group.getWorldPosition(new THREE.Vector3()));
        // inverti rotazione pivot per spazio locale
        const inv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
        camDir.applyMatrix4(inv);
        const ang = Math.atan2(camDir.x, camDir.z);
        p.portrait.rotation.y = ang - p.group.rotation.y;
        // leggero “respiro” della foto
        const s = 1 + Math.sin(ph * 1.2) * 0.03;
        p.portrait.scale.set(s, s, 1);
      }
      // anello attivo: pulsa e gira
      if (p.ring) {
        if (p.ring.visible) {
          p.ring.rotation.z = now * 1.8;
          const rs = 1 + Math.sin(now * 4.2 + i) * 0.12;
          p.ring.scale.set(rs, rs, rs);
        } else {
          p.ring.scale.set(1, 1, 1);
        }
      }
    });
    for (let i = waves.length - 1; i >= 0; i--) {
      const v = waves[i];
      v.t += dt / .55;
      v.m.scale.setScalar(1 + v.t * v.size);
      v.m.material.opacity = Math.max(0, 1 - v.t);
      if (v.t >= 1) { pivot.remove(v.m); v.m.geometry.dispose(); v.m.material.dispose(); waves.splice(i, 1); }
    }
    renderer.render(scene, camera);
  }
  return { build, update, roll, thumb, names: NAMES, setIdle, attachTo };
})();
