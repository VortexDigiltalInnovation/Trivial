/* Tabellone 3D "Sophia": caselle in legno, corona dei giocatori, feltro, pedine e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, statics, failed = false, clock, rolling = null, die = [];
  let tray = null, seats = [], trayKey = '', trayTarget = 0;
  let spaces = [], last = null, heights = [];
  let worldMode = 'classic', fantasyWorld = null, fantasy = null;
  let taken = new Set();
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
  const PAINT = { Geografia: '#2c8fc0', Storia: '#dca624', Scienza: '#378c50', Arte: '#77449b', Sport: '#da701c', Intrattenimento: '#b3203a' };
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
    const painted = players.length <= 4;
    if (fresh) { (painted ? buildSeats : buildTray)(players); trayKey = key; }
    const step = TAU / seats.length;
    // la corona gira: lo spicchio di turno arriva davanti
    const want = painted ? 0 : (current || 0) * step;
    const turn = Math.atan2(Math.sin(want - trayTarget), Math.cos(want - trayTarget));
    trayTarget += turn;
    if (fresh) tray.rotation.y = trayTarget;
    seats.forEach((s, i) => {
      const p = players[i]; if (!p) return;
      const name = String(p.name || `Giocatore ${i + 1}`).toUpperCase();
      const text = `G${i + 1}: ${name.length > 14 ? name.slice(0, 13) + '…' : name} • ${p.score || 0} PT`;
      const flip = painted ? s.slot === 2 : Math.cos((i - (current || 0)) * step) < -.3, active = i === current;
      const label = [text, flip, active].join();
      if (label !== s.label) {
        s.label = label;
        const m = s.face.material; if (m.map) m.map.dispose();
        m.map = painted ? engraving(text, flip) : plaqueTexture(text, s.arc, flip, active); m.needsUpdate = true;
      }
      s.glow.visible = active;
      s.coins.forEach(c => {
        const has = !!p.earned?.has?.(c.key);
        // solo uno spicchio appena preso vola; quelli già posseduti sono al loro posto
        if (has && c.had === false && !fresh && !calm() && pawns[i]) flyCoin(s, c, pawns[i]);
        c.had = has;
        c.coin.visible = has && !c.flying;
      });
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
    Object.assign(lamp.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 }); scene.add(lamp);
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
    if (idle && !on && pivot) pivot.rotation.y = 0; // in partita: chi gioca sta davanti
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
    die.forEach((d, i) => { d.position.set(i ? 1.5 : -1.5, .58, .1); d.quaternion.copy(restQuat(i + 1, 0)); });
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
      if (rolling || cine || performance.now() < mutedUntil) return;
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
    if (statics) { dispose(statics); pivot.remove(statics); fantasyWorld = null; fantasy = null; }
    statics = new THREE.Group(); pivot.add(statics);
    tray = null; trayKey = '';
    buildPaintedBoard(list);
    if (worldMode === 'fantasy') buildFantasyWorld();
    else if (worldMode === 'egypt') buildEgyptWorld();
    syncWorld();
    if (last) updateTray(last[0], last[1]);
    return true;
  }

  /* ── Tabellone dipinto: l'immagine fa da piano, sopra restano pedine, dadi, nomi e spicchi ── */
  // misure in pixel sull'originale (raggio esterno 900 px) convertite in unità 3D
  const BOARD_R = 5.8, px = v => v * BOARD_R / 900, TOP = .09;
  let boardTex = null, ringMat = null, glow = null;
  let painted = []; // parti del tabellone Classico
  /* Luce disegnata sopra l'immagine: la somma segue i colori del tabellone, quindi ottone e smalti brillano */
  function boardGlow() {
    glow = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        map: { value: boardTex }, time: { value: 0 }, lamp: { value: new THREE.Vector2(-2, 2) },
        turn: { value: new THREE.Vector2(0, -4.9) }, turnColor: { value: new THREE.Color(0xffc56e) },
        burst: { value: 0 }, radius: { value: BOARD_R }
      },
      vertexShader: `varying vec2 vUv; varying vec2 vPos;
        void main() { vUv = uv; vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float time, burst, radius; uniform vec2 lamp, turn; uniform vec3 turnColor;
        varying vec2 vUv; varying vec2 vPos;
        void main() {
          vec4 t = texture2D(map, vUv);
          if (t.a < .5) discard;
          float gold = smoothstep(.12, .42, min(t.r, t.g * 1.25) - t.b);
          float r = length(vPos) / radius;
          float warm = exp(-dot(vPos - lamp, vPos - lamp) / 7.0);
          float a = atan(vPos.y, vPos.x);
          float sweep = pow(max(0.0, cos(a - time * .75)), 40.0) * smoothstep(.42, .5, r);
          float spot = exp(-dot(vPos - turn, vPos - turn) / .75) * (.8 + .2 * sin(time * 3.4));
          float ring = exp(-pow((r - fract(1.0 - burst)) * 11.0, 2.0)) * burst;
          vec3 c = t.rgb * vec3(1.0, .82, .56) * warm * (.22 + gold * .3)
                 + vec3(1.0, .86, .52) * gold * sweep * .8
                 + (t.rgb * .6 + .4) * turnColor * spot
                 + vec3(1.0, .8, .45) * ring * (.25 + gold * .6);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    return glow;
  }
  let burstLevel = 0;
  function animateGlow(dt, now, still) {
    if (!glow || !boardTex) return;
    // il lampo dei dadi o di uno spicchio diventa un'onda che attraversa il tabellone
    if (flash.intensity > 1.9 && burstLevel < .1) burstLevel = 1;
    burstLevel = Math.max(0, burstLevel - dt / .9);
    const u = glow.uniforms;
    u.burst.value = still ? 0 : burstLevel;
    u.time.value = still ? 0 : now;
    u.lamp.value.set(Math.cos(now * .35) * 2.6 + aimX * 2, Math.sin(now * .35) * 2.6 - aimZ * 2);
    if (still) u.lamp.value.set(-2, 2);
    const i = last ? last[1] || 0 : 0, pawn = pawns[i];
    if (pawn) {
      // coordinate del disco: x come il mondo, y invertita rispetto a z
      u.turn.value.set(pawn.group.position.x, -pawn.group.position.z);
      u.turnColor.value.set(pawn.color);
    }
    if (ringMat) ringMat.opacity = still ? 1 : .65 + .35 * Math.sin(now * 2.6);
  }
  function buildPaintedBoard(list) {
    if (!boardTex) {
      boardTex = new THREE.TextureLoader().load('./img/board-wow.webp',
        () => requestAnimationFrame(() => requestAnimationFrame(() => dispatchEvent(new Event('sophia:board')))));
      boardTex.encoding = THREE.sRGBEncoding; boardTex.anisotropy = 8; boardTex.userData.keep = true;
    }
    const rimBase = mesh(cyl(BOARD_R - .02, BOARD_R + .06, .42, 160), walnutMat(2, 0x8a7060), 0, TOP - .225);
    const flatDisc = (material, y) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(BOARD_R, 160), material);
      m.rotation.x = -Math.PI / 2; m.position.y = y; statics.add(m); return m;
    };
    // colori fedeli all'immagine (luci già dipinte), ombre su un velo separato
    const face = flatDisc(new THREE.MeshBasicMaterial({ map: boardTex, transparent: true, alphaTest: .5, toneMapped: false }), TOP);
    flatDisc(new THREE.ShadowMaterial({ opacity: .28, depthWrite: false }), TOP + .002).receiveShadow = true;
    const light = flatDisc(boardGlow(), TOP + .004); light.visible = false;
    painted = [rimBase, face];
    ringMat = new THREE.MeshBasicMaterial({ color: 0xffd77a, toneMapped: false, transparent: true });
    list.forEach((sp, i) => {
      heights[i] = TOP;
      if (!sp.isHq) return;
      const r = px(711);
      const o = new THREE.Mesh(new THREE.TorusGeometry(px(50), .04, 10, 48), ringMat);
      o.position.set(Math.cos(sp.angle) * r, TOP + .03, Math.sin(sp.angle) * r); o.rotation.x = Math.PI / 2; statics.add(o); o.visible = false;
    });
    const hint = decal(1.7, .32, keep('hint', () => tex(512, 96, x => {
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 58px system-ui, sans-serif';
      x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 8; x.fillStyle = '#f4ecd6'; x.fillText('Tocca i dadi', 256, 48);
    })));
    hint.rotation.x = -Math.PI / 2; hint.position.set(0, TOP + .012, px(285));
  }


  /* ── Mondo Fantasy: scenografia 3D procedurale, attivabile senza toccare la modalità Classica ── */
  function buildFantasyWorld() {
    removeFantasy();
    if (!window.FantasyWorld) return;
    fantasy = window.FantasyWorld.build({ THREE, spaces, TOP, PAINT, mat, col });
    fantasy.setTaken?.(taken);
    syncBench();
    fantasyWorld = fantasy.group; statics.add(fantasyWorld);
  }
  function buildEgyptWorld() {
    removeFantasy();
    if (!window.EgyptWorld) return;
    fantasy = window.EgyptWorld.build({ THREE, spaces, TOP, PAINT, mat, col });
    fantasyWorld = fantasy.group; statics.add(fantasyWorld);
  }
  function removeFantasy() {
    fantasy?.dispose?.();
    if (fantasyWorld) { dispose(fantasyWorld); fantasyWorld.parent?.remove(fantasyWorld); }
    fantasyWorld = null; fantasy = null;
  }

  /* punto del percorso: tondo nel Classico e Fantasy, quadrato in Egitto */
  const onTrack = (a, r, side = 0) => worldMode === 'egypt' && window.EgyptWorld ? window.EgyptWorld.map(a, r, side)
    : { x: Math.cos(a) * r - Math.sin(a) * side, z: Math.sin(a) * r + Math.cos(a) * side, yaw: -a - Math.PI / 2 };
  // in Egitto i dadi rotolano davanti alla piramide
  let diceRoot = null;
  function placeDice() {
    if (!diceRoot) { diceRoot = new THREE.Group(); pivot.add(diceRoot); die.forEach(d => diceRoot.add(d, d.userData.blob)); }
    const eg = worldMode === 'egypt';
    diceRoot.scale.setScalar(eg ? .68 : 1); diceRoot.position.set(0, eg ? .09 : 0, eg ? 2.65 : 0);
  }

  // nel mondo Fantasy il disco dipinto sparisce e le pedine salgono sulle lastre
  function syncWorld() {
    const on = worldMode === 'fantasy' || worldMode === 'egypt';
    painted.forEach(o => { o.visible = !on; });
    spaces.forEach((_, i) => { heights[i] = on ? TOP + .17 : TOP; });
    placeDice();
    syncBench();
    scene.background = on && fantasy ? fantasy.background : null;
    renderer.domElement.dataset.size = ''; // l'inquadratura cambia con il mondo
  }

  function setWorldMode(mode) {
    const next = ['fantasy', 'egypt'].includes(mode) ? mode : 'classic';
    if (next === worldMode) return;
    worldMode = next;
    if (!statics) return;
    removeFantasy();
    if (worldMode === 'fantasy') buildFantasyWorld();
    else if (worldMode === 'egypt') buildEgyptWorld();
    syncWorld();
    pawns.forEach(p => { p.placed = false; });
    if (last) update(...last);
  }

  // fino a 4 giocatori si usano le targhette dipinte (basso, alto, sinistra, destra)
  const SLOTS = { 1: [0], 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
  function engraving(text, flip) {
    const S = 1024, k = S / 2 / CROWN_R, R = px(423) * k;
    return tex(S, S, x => {
      x.translate(S / 2, S / 2);
      let size = 34;
      x.font = `700 ${size}px Georgia, serif`;
      while (x.measureText(text).width > .95 * R && size > 18) x.font = `700 ${--size}px Georgia, serif`;
      const total = x.measureText(text).width;
      let run = 0;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const ch of text) {
        const w = x.measureText(ch).width, off = (run + w / 2 - total / 2) / R;
        const a = flip ? Math.PI / 2 + off : Math.PI / 2 - off;
        x.save(); x.translate(Math.cos(a) * R, Math.sin(a) * R); x.rotate(a + (flip ? Math.PI / 2 : -Math.PI / 2));
        x.fillStyle = '#2b1903'; x.fillText(ch, 0, 0); x.restore(); run += w;
      }
    });
  }
  function buildSeats(players) {
    if (tray) { dispose(tray); statics.remove(tray); }
    tray = new THREE.Group(); statics.add(tray); seats = [];
    const brass = brassPBR(), sweep = 1.15;
    SLOTS[Math.max(1, players.length)].forEach((slot, i) => {
      const at = Math.PI / 2 + slot * Math.PI / 2;
      const face = new THREE.Mesh(new THREE.CircleGeometry(CROWN_R, 96),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      face.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - at); face.position.y = TOP + .008 + i * .001; tray.add(face);
      // i sei fori dipinti: uno ogni 9 gradi, raggio 514 px
      const coins = ORDER.map((key, d) => {
        const a = at + (d - 2.5) * (9.05 * Math.PI / 180);
        const coin = polar(mesh(cyl(px(24), px(26), .08, 32), mat(PAINT[key], { roughness: .28, metalness: .45 }), 0, 0, 0, tray), a, px(514), TOP + .04);
        const rim = mesh(new THREE.TorusGeometry(px(20), .012, 8, 32), brass, 0, .042, 0, coin); rim.rotation.x = Math.PI / 2;
        return { key, coin };
      });
      const glow = polar(mesh(new THREE.TorusGeometry(px(366), .03, 10, 64, sweep),
        new THREE.MeshBasicMaterial({ color: 0xffc56e, toneMapped: false }), 0, 0, 0, tray), 0, 0, TOP + .03);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(px(366), .12, 10, 64, sweep),
        new THREE.MeshBasicMaterial({ color: 0xff9a26, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = Math.PI / 2; glow.rotation.z = at - sweep / 2; glow.visible = false; glow.castShadow = false; glow.add(halo);
      seats.push({ at, slot, face, coins, glow, halo, label: '' });
    });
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
  /* ── Pedine modellate (img/models/*.glb) ──
     yaw porta il muso verso +x; size è l'altezza (len: la lunghezza); tint ridipinge quella tinta col colore del giocatore */
  const MODELS = {
    1: { file: '../classic/red-sports-car', yaw: -Math.PI / 2, len: 1.2, draco: true, enamel: true },
    2: { file: '../classic/1920s-boattail-speedster', yaw: Math.PI / 2, len: 1.2, enamel: true },
    3: { file: '../classic/cane-corso-dog', yaw: Math.PI / 2, size: 1.1, enamel: true },
    8: { file: '../classic/adventure-touring-motorcycle', yaw: Math.PI / 2, len: 1.2, enamel: true },
    25: { file: '../classic/pirate-ship', yaw: -Math.PI / 2, size: 1.25, enamel: true },
    6: { file: 'mago', yaw: Math.PI / 2, size: 1.25, tint: [215, 235] },
    10: { file: 'cavaliere', yaw: Math.PI / 2, size: 1.25, tint: [195, 250] },
    // pedine egizie: colori originali, il giocatore si riconosce dalla basetta
    14: { file: '../pawns/incantatrice-fantasy', yaw: Math.PI / 2, size: 1.3 },
    15: { file: '../pawns/guerriera-elfica', yaw: Math.PI / 2, size: 1.3 },
    16: { file: '../pawns/regina-fantasy-con-scettro', yaw: Math.PI / 2, size: 1.35 },
    17: { file: '../pawns/personaggio-paladino-fantasy', yaw: Math.PI / 2, size: 1.3 },
    18: { file: '../pawns/nano-guerriero', yaw: Math.PI / 2, size: 1.05 },
    19: { file: '../pawns/drago-nero', yaw: Math.PI / 2, len: 1.25 },
    20: { file: '../pawns/guerriero-barbaro', yaw: Math.PI / 2, size: 1.3 },
    21: { file: '../pawns/creatura-viverna', yaw: Math.PI / 2, len: 1.25 },
    22: { file: '../pawns/signore-dei-demoni-anime', yaw: Math.PI / 2, size: 1.4 },
    23: { file: '../egypt/statua-di-anubi', yaw: Math.PI / 2, size: 1.35 },
    27: { file: '../egypt/horus', yaw: Math.PI / 2, size: 1.45 },
    28: { file: '../egypt/mummia', yaw: Math.PI / 2, size: 1.3 },
    24: { file: '../egypt/assassino-incappucciato', yaw: Math.PI / 2, size: 1.25 },
    12: { file: '../egypt/soldato-egizio-antico', yaw: Math.PI / 2, size: 1.3 },
    13: { file: '../egypt/faraone-egizio', yaw: Math.PI / 2, size: 1.3 },
  };
  /** ridipinge solo i pixel della tinta indicata, ombre comprese */
  function recolor(map, range, hex) {
    const img = map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, cv.width, cv.height), d = px.data;
    const n = parseInt(hex.slice(1), 16), to = [n >> 16, (n >> 8) & 255, n & 255];
    const [lo, hi] = range;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gr = d[i + 1], b = d[i + 2], max = Math.max(r, gr, b), span = max - Math.min(r, gr, b);
      if (span < max * .45 || max < 40) continue;
      let hue = max === r ? 60 * (gr - b) / span : max === gr ? 120 + 60 * (b - r) / span : 240 + 60 * (r - gr) / span;
      if (hue < 0) hue += 360;
      if (lo < hi ? hue < lo || hue > hi : hue < lo && hue > hi) continue;
      const k = max / 190;
      for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, to[c] * k);
    }
    g.putImageData(px, 0, 0);
    const out = new THREE.CanvasTexture(cv);
    out.flipY = map.flipY; out.encoding = map.encoding; out.wrapS = map.wrapS; out.wrapT = map.wrapT;
    out.magFilter = map.magFilter; out.minFilter = map.minFilter; out.anisotropy = 4;
    return out;
  }
  /* I modelli compressi con Draco hanno bisogno del decodificatore di Three.js r147: si scarica
     solo per loro (e resta in cache). Se non arriva, rimane la pedina disegnata. */
  const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/';
  let draco = null;
  function dracoLoader() {
    return draco || (draco = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = DRACO + 'loaders/DRACOLoader.js'; s.crossOrigin = 'anonymous';
      s.onload = () => { const d = new THREE.DRACOLoader(); d.setDecoderPath(DRACO + 'libs/draco/gltf/'); resolve(d); };
      s.onerror = () => { draco = null; s.remove(); reject(new Error('decodificatore Draco non scaricato')); };
      document.head.append(s);
    }));
  }
  // ogni modello si scarica solo quando serve davvero (pedina scelta o mostrata)
  async function loadModel(token) {
      if (token === REGINA) return loadRegina();
      const def = MODELS[token];
      if (!def || def.loading || !THREE.GLTFLoader) return;
      def.loading = true;
      const id = String(token), loader = new THREE.GLTFLoader();
      const retry = () => { def.loading = false; };
      if (def.draco) {
        try { loader.setDRACOLoader(await dracoLoader()); }
        catch (e) { console.warn('[sophia] ' + def.file, e.message); addEventListener('online', () => { retry(); loadModel(token); }, { once: true }); return; }
      }
      loader.load('img/models/' + def.file + '.glb', gltf => {
        gltf.scene.traverse(o => { if (o.isMesh && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); });
        const box = new THREE.Box3().setFromObject(gltf.scene), dim = box.getSize(new THREE.Vector3());
        def.k = def.len ? def.len / Math.max(dim.x, dim.z) : def.size / dim.y;
        def.center = box.getCenter(new THREE.Vector3()); def.floor = box.min.y;
        def.scene = gltf.scene; def.tinted = {};
        Object.keys(thumbs).filter(k => k.startsWith(id + '#')).forEach(k => delete thumbs[k]);
        pawns.forEach(p => { if (p.token === token && !p.isAvatar) p.color = null; });
        if (last) update(...last);
        dispatchEvent(new Event('sophia:pawns'));
      }, undefined, e => { retry(); console.warn('[sophia] ' + def.file, e); });
  }
  /** monta il modello sulla basetta; false finché il file non è arrivato (resta la pedina disegnata) */
  function glbModel(g, m, def) {
    if (!def.scene) return false;
    base(g, m);
    const holder = new THREE.Group(), figure = def.scene.clone(true); g.add(holder); holder.add(figure);
    figure.position.set(-def.center.x, -def.floor, -def.center.z);
    holder.rotation.y = def.yaw; holder.scale.setScalar(def.k); holder.position.y = .1;
    const hex = '#' + m.color.clone().convertLinearToSRGB().getHexString();
    figure.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (def.enamel) {
        // classiche: pezzi unici come il ditale, smalto del colore del giocatore; del modello resta il rilievo
        const src = o.material, mat = m.clone();
        Object.assign(mat, { normalMap: src.normalMap, side: src.side });
        if (src.alphaTest || src.transparent) Object.assign(mat, { map: src.map, alphaTest: src.alphaTest || .5 });
        o.material = mat;
        return;
      }
      o.material = o.material.clone(); // l'envMap cambia tra tabellone e anteprima
      if (def.tint && o.material.map) {
        const key = o.material.map.uuid + hex;
        o.material.map = def.tinted[key] || (def.tinted[key] = recolor(o.material.map, def.tint, hex));
        o.material.map.userData.keep = true;
      }
    });
    g.userData.model = true;
    g.userData.tall = def.size > 1.2;
    return true;
  }

  /* ── Regina (img/models/regina.glb): modello con scheletro, cammina davvero tra le caselle ── */
  const REGINA = 11, WALK_MS = 460, HOP_MS = 220, REGINA_H = 1.9;
  let regina3d = null, reginaAsked = false;
  function loadRegina() {
    if (reginaAsked || !THREE.GLTFLoader || !THREE.SkeletonUtils) return;
    reginaAsked = true;
    new THREE.GLTFLoader().load('img/models/regina.glb', gltf => {
      // misura sulla posa vera (le ossa), non sulla mesh a riposo
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3(), v = new THREE.Vector3();
      gltf.scene.traverse(o => {
        if (!o.isSkinnedMesh) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); o.boneTransform(i, v); box.expandByPoint(v.applyMatrix4(o.matrixWorld)); }
      });
      const clips = {};
      gltf.animations.forEach(c => {
        // tutto sul posto: il balletto altrimenti la porta fuori dalla basetta
        c.tracks.filter(t => t.name === 'Hips.position').forEach(t => {
          for (let i = 3; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
        });
        clips[c.name] = c;
      });
      regina3d = { scene: gltf.scene, clips, min: box.min.y, k: REGINA_H / (box.max.y - box.min.y) };
      // le pedine e le anteprime già disegnate vengono rifatte col modello
      Object.keys(thumbs).filter(k => k.startsWith(REGINA + '#')).forEach(k => delete thumbs[k]);
      pawns.forEach(p => { if (p.token === REGINA && !p.isAvatar) p.color = null; });
      if (last) update(...last);
      dispatchEvent(new Event('sophia:pawns'));
    }, undefined, e => { reginaAsked = false; console.warn('[sophia] regina', e); });
  }
  function reginaModel(g, m) {
    const plinth = new THREE.Group(); g.add(plinth); base(plinth, m);
    const figure = THREE.SkeletonUtils.clone(regina3d.scene);
    const holder = new THREE.Group(); g.add(holder);
    holder.add(figure);
    holder.scale.setScalar(regina3d.k);
    holder.rotation.y = Math.PI / 2; // il modello guarda +z, le pedine marciano verso +x
    holder.position.y = .1 - regina3d.min * regina3d.k;
    figure.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      o.material = o.material.clone(); // l'envMap cambia tra tabellone e anteprima
    });
    const mixer = new THREE.AnimationMixer(figure), actions = {};
    Object.entries(regina3d.clips).forEach(([name, clip]) => { actions[name] = mixer.clipAction(clip); });
    actions['idle-subtle'].play(); mixer.update(0);
    g.userData.model = true;
    g.userData.rig = { mixer, actions, plinth, holder, ground: holder.position.y, current: 'idle-subtle', rest: 0 };
  }
  function playClip(rig, name, speed = 1) {
    rig.actions[name].timeScale = speed;
    if (rig.current === name) return;
    rig.actions[name].reset().play().crossFadeFrom(rig.actions[rig.current], .18, false);
    rig.current = name;
  }
  function animateRig(p, dt, still) {
    const rig = p.rig;
    const walking = p.t < 1 || !!p.route?.length;
    rig.rest = walking ? 0 : rig.rest + dt;
    // tra una casella e l'altra il gioco può tardare un attimo: non si ferma a scatti
    const moving = walking || rig.rest < .12;
    // mentre cammina la basetta sparisce e i piedi toccano la casella
    rig.plinth.visible = !moving;
    rig.holder.position.y = rig.ground - (moving ? .1 : 0);
    if (still) return;
    if (p.dancing) playClip(rig, 'dance-charleston');
    else if (moving) playClip(rig, 'walk', 1.7);
    else playClip(rig, 'idle-subtle');
    rig.mixer.update(dt);
  }
  /** quanto il gioco deve aspettare per ogni casella (la Regina cammina, le altre saltano) */
  const walks = i => pawns[i]?.rig ? WALK_MS + 10 : 0;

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
    },

    // Fantasy collection: silhouette leggibili, volumi stratificati, accessori e dettagli scolpiti.
    function mago(g,m) {
      base(g,m); const robe=mat('#54249a',{roughness:.32}), violet=mat('#7d45c8'), skin=mat('#efbd91'), ivory=mat('#f3e8d4'), goldm=gold();
      // tunica, pieghe e cintura
      mesh(new THREE.ConeGeometry(.34,.58,40),robe,0,.39,0,g); mesh(new THREE.ConeGeometry(.27,.34,40),violet,0,.63,0,g);
      mesh(new THREE.TorusGeometry(.23,.035,12,40),goldm,0,.49,0,g).rotation.x=Math.PI/2;
      mesh(new THREE.SphereGeometry(.19,32,24),skin,0,.79,0,g);
      // barba a punta, baffi, occhi e naso
      mesh(new THREE.ConeGeometry(.13,.29,24),ivory,0,.61,.12,g);
      [-.075,.075].forEach(x=>{mesh(new THREE.SphereGeometry(.027,16,12),dark(),x,.81,.17,g);mesh(new THREE.SphereGeometry(.045,16,12),ivory,x,.86,.12,g);});
      mesh(new THREE.SphereGeometry(.035,16,12),skin,0,.76,.19,g);
      // cappello largo, corona, punta e stella
      mesh(new THREE.CylinderGeometry(.31,.31,.055,40),violet,0,.96,0,g);
      mesh(new THREE.ConeGeometry(.24,.57,40),robe,0,1.24,0,g); mesh(new THREE.TorusGeometry(.22,.025,12,40),goldm,0,1.03,0,g);
      mesh(new THREE.OctahedronGeometry(.055),goldm,0,1.53,.03,g);
      [-.16,.16].forEach(x=>mesh(new THREE.OctahedronGeometry(.045),goldm,x,.39,.2,g));
      // braccio e bastone magico con gemma
      mesh(new THREE.CapsuleGeometry(.055,.22,6,12),robe,.27,.62,0,g).rotation.z=-.65;
      mesh(cyl(.025,.03,.62,16),walnutMat(1),.42,.58,0,g); mesh(new THREE.IcosahedronGeometry(.095,1),mat('#42d9ff',{emissive:'#145a88'}),.42,.94,0,g);
      mesh(new THREE.TorusGeometry(.13,.012,8,24),goldm,.42,.94,0,g);
      // rune beads and layered sleeve cuffs add readable silhouette detail
      [-.12,.12].forEach(x=>mesh(new THREE.OctahedronGeometry(.025),mat('#a9f4ff',{emissive:'#246b8a'}),x,.54,.19,g));
      mesh(new THREE.TorusGeometry(.07,.018,8,24),goldm,.27,.49,0,g).rotation.x=Math.PI/2;
    },
    function esploratrice(g,m) {
      base(g,m); const cloth=mat('#a8793f'), leather=mat('#60391f'), skin=mat('#efb78d'), green=mat('#426b42'), cream=mat('#e9d4a9');
      // stivali, gambe, busto e giacca a pannelli
      [-.11,.11].forEach(x=>{mesh(new THREE.CylinderGeometry(.065,.08,.23,20),leather,x,.2,0,g);mesh(new THREE.SphereGeometry(.075,20,16),leather,x,.105,.07,g);});
      mesh(new THREE.CylinderGeometry(.17,.22,.34,32),cloth,0,.43,0,g); mesh(new THREE.BoxGeometry(.08,.33,.24),leather,0,.45,.17,g);
      mesh(new THREE.TorusGeometry(.18,.025,10,32),gold(),0,.31,0,g).rotation.x=Math.PI/2;
      mesh(new THREE.SphereGeometry(.19,32,24),skin,0,.72,0,g);
      // capelli e trecce
      mesh(new THREE.SphereGeometry(.2,24,18),mat('#5a321d'),0,.79,-.035,g); mesh(new THREE.CapsuleGeometry(.045,.22,6,12),mat('#7b4828'),-.18,.66,-.02,g);
      [-.07,.07].forEach(x=>mesh(new THREE.SphereGeometry(.025,12,10),dark(),x,.74,.17,g)); mesh(new THREE.SphereGeometry(.03,12,10),skin,0,.7,.19,g);
      // cappello da esploratrice con fascia e fibbia
      mesh(new THREE.CylinderGeometry(.3,.3,.055,40),leather,0,.94,0,g); mesh(new THREE.ConeGeometry(.21,.22,32),cloth,0,1.06,0,g); mesh(new THREE.TorusGeometry(.2,.022,10,32),gold(),0,1.01,0,g);
      mesh(new THREE.BoxGeometry(.07,.045,.025),gold(),.02,1.01,.21,g);
      // braccia, guanti, zaino, cinghie e bussola
      [-.25,.25].forEach(x=>{mesh(new THREE.CapsuleGeometry(.05,.2,6,12),cloth,x,.48,0,g).rotation.z=x<0?.45:-.45;mesh(new THREE.SphereGeometry(.055,16,12),leather,x,.35,.04,g);});
      mesh(new THREE.BoxGeometry(.2,.25,.16),green,0,.52,-.19,g); mesh(new THREE.BoxGeometry(.22,.045,.18),leather,0,.65,-.19,g);
      mesh(new THREE.TorusGeometry(.065,.012,8,24),gold(),.16,.54,.2,g); mesh(new THREE.SphereGeometry(.035,16,12),mat('#48c9db',{emissive:'#164b68'}),.16,.54,.2,g);
      // map case and embossed compass rose on the explorer's belt
      mesh(new THREE.BoxGeometry(.12,.1,.07),cloth,-.18,.34,.19,g);
      mesh(new THREE.OctahedronGeometry(.035),gold(),-.18,.35,.23,g);
    },
    function robot(g,m) {
      base(g,m); const shell=mat('#e5f4fa',{metalness:.65,roughness:.2}), blue=mat('#13bce8',{metalness:.4,roughness:.22}), darkface=mat('#14283d',{metalness:.35}), joint=mat('#73899b',{metalness:.7});
      // corpo con corazza, pancia luminosa e pannelli
      mesh(new THREE.CylinderGeometry(.19,.24,.34,32),shell,0,.43,0,g); mesh(new THREE.BoxGeometry(.27,.17,.035),blue,0,.43,.19,g); mesh(new THREE.SphereGeometry(.045,20,16),mat('#b9ff74',{emissive:'#377d1c'}),0,.43,.22,g);
      mesh(new THREE.SphereGeometry(.22,32,24),shell,0,.72,0,g); mesh(new THREE.BoxGeometry(.29,.2,.035),darkface,0,.73,.19,g);
      [-.075,.075].forEach(x=>{mesh(new THREE.SphereGeometry(.045,20,16),blue,x,.75,.22,g);mesh(new THREE.SphereGeometry(.018,12,8),mat('#ffffff',{emissive:'#ffffff'}),x-.01,.765,.24,g);});
      mesh(new THREE.BoxGeometry(.12,.035,.035),blue,0,.65,.21,g); mesh(new THREE.CylinderGeometry(.17,.17,.04,32),joint,0,.9,0,g);
      // antenne e cuffie laterali
      mesh(new THREE.CylinderGeometry(.018,.025,.18,16),joint,0,1.01,0,g); mesh(new THREE.SphereGeometry(.055,20,16),blue,0,1.12,0,g);
      [-.25,.25].forEach(x=>{mesh(new THREE.SphereGeometry(.075,20,16),blue,x,.63,0,g);mesh(new THREE.CapsuleGeometry(.045,.2,6,12),shell,x,.48,0,g);mesh(new THREE.SphereGeometry(.065,20,16),joint,x,.36,0,g);mesh(new THREE.CapsuleGeometry(.04,.2,6,12),shell,x,.25,0,g);});
      mesh(new THREE.CylinderGeometry(.05,.05,.22,20),shell,0,.19,0,g); mesh(new THREE.SphereGeometry(.075,20,16),blue,0,.1,0,g);
      // spalline e piccoli bulloni
      [-.12,.12].forEach(x=>mesh(new THREE.SphereGeometry(.025,12,10),gold(),x,.55,.18,g));
    },
    function volpe(g,m) {
      base(g,m); const orange=mat('#e96a1e',{roughness:.34}), cream=mat('#fff0d6'), darkbrown=mat('#492719'), green=mat('#28744b');
      // corpo allungato, quattro zampette e petto bianco
      mesh(new THREE.SphereGeometry(.25,32,24),orange,0,.52,-.02,g).scale.set(1.25,.82,.86);
      mesh(new THREE.SphereGeometry(.16,24,18),cream,0,.49,.15,g).scale.set(.8,1.1,.65);
      [-.16,.16].forEach(x=>[-.11,.11].forEach(z=>{mesh(new THREE.CapsuleGeometry(.045,.16,6,12),orange,x,.27,z,g);mesh(new THREE.SphereGeometry(.05,16,12),darkbrown,x,.17,z,g);}));
      // testa, muso, occhi, orecchie e sorriso
      mesh(new THREE.SphereGeometry(.22,32,24),orange,0,.72,.08,g); mesh(new THREE.SphereGeometry(.12,24,18),cream,0,.65,.23,g);
      [-.1,.1].forEach(x=>{mesh(new THREE.ConeGeometry(.09,.22,24),orange,x,.93,.04,g);mesh(new THREE.SphereGeometry(.025,12,10),darkbrown,x,.75,.25,g);});
      mesh(new THREE.SphereGeometry(.035,16,12),darkbrown,0,.64,.31,g);
      // sciarpa verde e nodo
      mesh(new THREE.TorusGeometry(.17,.045,12,32),green,0,.63,.03,g).rotation.x=Math.PI/2; mesh(new THREE.ConeGeometry(.07,.22,20),green,.17,.48,.12,g).rotation.z=-.6;
      // coda folta a punta con punta bianca
      const tail=mesh(new THREE.ConeGeometry(.16,.52,32),orange,.29,.45,-.22,g); tail.rotation.z=-1.05; tail.rotation.x=-.35;
      mesh(new THREE.SphereGeometry(.09,20,16),cream,.48,.17,-.37,g);
    },
    function cavaliere(g,m) {
      base(g,m); const steel=mat('#b9c9d8',{metalness:.82,roughness:.2}), shadow=mat('#596b7d',{metalness:.7}), red=mat('#b92338'), ivory=mat('#edf3f7'), goldm=gold();
      // stivali, gambe, armatura e mantello
      mesh(new THREE.ConeGeometry(.25,.42,32),red,0,.35,-.12,g); mesh(new THREE.CylinderGeometry(.19,.24,.36,32),steel,0,.48,0,g);
      [-.11,.11].forEach(x=>{mesh(new THREE.CylinderGeometry(.07,.09,.22,20),steel,x,.22,0,g);mesh(new THREE.SphereGeometry(.07,16,12),shadow,x,.12,.05,g);});
      mesh(new THREE.BoxGeometry(.3,.1,.07),shadow,0,.58,.17,g); mesh(new THREE.SphereGeometry(.22,32,24),steel,0,.76,0,g);
      // elmo, visiera, occhi, cresta rossa
      mesh(new THREE.ConeGeometry(.23,.25,32),steel,0,.94,0,g); mesh(new THREE.TorusGeometry(.2,.025,10,32),goldm,0,.84,0,g);
      mesh(new THREE.BoxGeometry(.25,.07,.045),shadow,0,.75,.19,g); [-.07,.07].forEach(x=>mesh(new THREE.SphereGeometry(.018,12,10),mat('#ffcf59',{emissive:'#a15b11'}),x,.76,.22,g));
      mesh(new THREE.ConeGeometry(.08,.27,20),red,0,1.12,-.03,g).rotation.z=.22;
      // scudo con bordo dorato e stemma, spada e braccia articolate
      side([[-.3,.52],[-.43,.61],[-.43,.37],[-.3,.25],[-.17,.37],[-.17,.61]],.07,steel,g,.025); mesh(new THREE.OctahedronGeometry(.07),goldm,-.3,.44,.08,g);
      mesh(new THREE.CapsuleGeometry(.05,.22,6,12),steel,.25,.58,0,g).rotation.z=-.5; mesh(cyl(.025,.04,.48,16),shadow,.39,.72,0,g); mesh(new THREE.ConeGeometry(.055,.16,16),ivory,.39,.99,0,g);
      mesh(new THREE.BoxGeometry(.16,.045,.045),goldm,.39,.7,0,g); mesh(new THREE.SphereGeometry(.045,16,12),goldm,.39,.47,0,g);
      // raised heraldic cross and engraved armor rivets
      mesh(new THREE.BoxGeometry(.035,.13,.025),goldm,-.3,.44,.12,g);
      mesh(new THREE.BoxGeometry(.11,.035,.025),goldm,-.3,.44,.12,g);
      [-.16,.16].forEach(x=>mesh(new THREE.SphereGeometry(.018,12,10),ivory,x,.39,.2,g));
      // piastre e borchie
      [-.12,.12].forEach(x=>mesh(new THREE.SphereGeometry(.025,12,10),goldm,x,.48,.19,g));
    },
    function regina(g, m) {
      if (regina3d) return reginaModel(g, m);
      base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true;
    },
    // sagome provvisorie finché il modello non è caricato
    function soldato(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function faraone(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p14(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p15(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p16(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p17(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p18(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p19(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p20(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p21(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p22(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p23(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p24(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p27(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; },
    function p28(g, m) { base(g, m); pawnShape(m, g).position.y = .1; g.userData.model = true; }
  ];
  TOKENS.push(TOKENS[2], TOKENS[2]); // 25 e 26: navi, con sagoma di riserva
  // v16.31: le pedine classiche sono in legno anticato, il colore del giocatore resta sull'anello alla base
  const CLASSIC = [0, 1, 2, 3, 4, 8, 25];
  const buildToken = (i, g, m) => {
    loadModel(i);
    const old = CLASSIC.includes(i), w = old ? walnutMat(1, 0xffffff, .5) : m;
    if (old) w.color.setRGB(1.9, 1.6, 1.25);
    if (!MODELS[i] || !glbModel(g, w, MODELS[i])) TOKENS[{ 7: 1, 8: 1, 9: 2 }[i] ?? i](g, w);
    if (old) hoop(.43, .04, m, g, .045);
  };
  const NAMES = ['Berlina', 'Moto', 'Spider', 'Cane', 'Berlina', 'Moto', 'Mago', 'Esploratrice', 'Robot', 'Volpe', 'Cavaliere', 'Regina', 'Soldato', 'Faraone', 'Incantatrice', 'Elfa', 'Sovrana', 'Paladino', 'Nano', 'Drago', 'Barbaro', 'Viverna', 'Demone', 'Anubi', 'Assassino'];
  // anteprima della pedina per la scelta a inizio partita
  let shot; const thumbs = {};
  function thumb(i, color) {
    const key = i + color;
    if (thumbs[key]) return thumbs[key];
    if (!window.THREE || shot === null) return '';
    try {
      if (!shot) {
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setSize(384, 384); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.outputEncoding = THREE.sRGBEncoding;
        const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
        cam.position.set(1.0, 1.55, 2.55); cam.lookAt(0, .45, 0);
        const sun = new THREE.DirectionalLight(0xfff1d6, 1.25); sun.position.set(3, 6, 4);
        const fill = new THREE.DirectionalLight(0x9bcfff, .48); fill.position.set(-4, 2, 2);
        const rim = new THREE.DirectionalLight(0xffc879, .72); rim.position.set(1, 3, -4);
        sc.add(new THREE.HemisphereLight(0xfff6e0, 0x2a3d30, 1.0), sun, fill, rim);
        studio(r, sc); shot = { r, sc, cam };
      }
    } catch (e) { shot = null; return ''; }
    const g = new THREE.Group(); shot.sc.add(g);
    try {
      buildToken(i, g, enamel(color, shot.sc)); if (i >= 6 && !g.userData.model) fantasyFinish(g, i); shine(g, shot.sc);
      g.rotation.y = -.35;
      if (g.userData.rig) g.scale.setScalar(.66); // le pedine alte: nell'anteprima devono starci intere
      else if (g.userData.tall) g.scale.setScalar(.8);
      shot.r.render(shot.sc, shot.cam);
    } finally { shot.sc.remove(g); }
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

  /** Pedina con foto: medaglione in cornice sopra un piedino di noce */
  function makeAvatarPawn(color, photo) {
    const group = new THREE.Group(); pivot.add(group);
    const body = new THREE.Group(); group.add(body);
    base(body, enamel(color, scene));
    mesh(cyl(.09, .17, .3, 24), walnutMat(1), 0, .25, 0, body);
    const portrait = new THREE.Group(); portrait.position.y = .86; body.add(portrait);
    const map = photoTexture(photo);
    // colori della foto fedeli: non risente di luci e correzione tono
    const face = new THREE.Mesh(new THREE.CircleGeometry(.46, 64), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    face.position.z = .045; portrait.add(face);
    const disc = mesh(cyl(.5, .5, .08, 64), enamel(color, scene), 0, 0, 0, portrait); disc.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(.49, .055, 16, 64), gold(), 0, 0, .045, portrait);
    shine(body, scene);
    blob(1.35, group).position.set(.1, .006, .06);
    const ring = mesh(new THREE.TorusGeometry(.5, .05, 12, 64), fresnelRingMat(GOLD), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    return {
      group, body, ring, portrait, color, photo,
      token: 'avatar', isAvatar: true,
      from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false, route: [], boardIndex: null,
      fromYaw: 0, toYaw: 0, moveSpin: 0, phase: Math.random() * Math.PI * 2
    };
  }


  // Finishing pass: richer silhouettes and readable miniature-scale details for fantasy pawns.
  function fantasyFinish(g, index) {
    if (index < 6) return;
    const gold = mat('#d7ad55', { metalness: .72, roughness: .28 });
    const ivory = mat('#fff0d6', { roughness: .42 });
    const dark = mat('#2a2634', { roughness: .38 });
    const cyan = mat('#75e8ff', { emissive: '#1b6685', roughness: .22 });
    const red = mat('#a92d43', { roughness: .34 });
    const bead = (x,y,z,r,m) => mesh(new THREE.SphereGeometry(r,20,16),m,x,y,z,g);
    const torus = (x,y,z,r,t,m) => mesh(new THREE.TorusGeometry(r,t,10,32),m,x,y,z,g);
    const eye = (x,y,z,r=.035) => {
      bead(x,y,z,r,ivory); bead(x,y,z + .025,r * .56,dark);
      bead(x - .008,y + .012,z + .043,r * .19,cyan);
    };
    const seam = (x,y,z,w,h,m=gold) => mesh(new THREE.BoxGeometry(w,h,.018),m,x,y,z,g);
    // Rifinitura dei cinque eroi: dettagli leggibili anche alla scala delle pedine.
    // Le geometrie restano leggere e non richiedono download di modelli esterni.
    if (index === 6) { // Wizard: embroidered robe, bright eyes, layered beard and staff halo
      eye(-.075,.79,.19,.031); eye(.075,.79,.19,.031);
      // baffi, sopracciglia, bottoni e ricamo della veste
      [-.1,.1].forEach(x=>{bead(x,.68,.2,.045,ivory); seam(x,.51,.19,.035,.09,red);});
      torus(0,.39,.02,.17,.012,gold);
      torus(0,.29,0,.29,.012,gold);
      [-.14,.14].forEach(x=>bead(x,.48,.19,.018,gold));
      torus(.42,.94,0,.115,.012,cyan);
      bead(0,.57,.19,.025,ivory);
    } else if (index === 7) { // Explorer: belt buckles, cheek highlights, backpack straps and compass
      eye(-.075,.75,.19,.028); eye(.075,.75,.19,.028);
      // cuciture, tasche, fibbie e placche dello zaino
      seam(-.105,.48,.2,.026,.23,gold); seam(.105,.48,.2,.026,.23,gold);
      seam(0,.4,.205,.12,.045,gold);
      torus(0,.34,.19,.055,.012,gold);
      bead(-.18,.36,.23,.025,gold);
      [-.12,.12].forEach(x=>mesh(new THREE.BoxGeometry(.025,.2,.018),gold,x,.52,.185,g));
      bead(0,.58,-.26,.035,red);
    } else if (index === 8) { // Robot: joint rings, chest LEDs, articulated-looking knees
      [-.25,.25].forEach(x=>{torus(x,.63,0,.07,.012,gold);bead(x,.24,.055,.03,cyan);});
      eye(-.075,.75,.245,.035); eye(.075,.75,.245,.035);
      const blue = mat('#13bce8', { metalness: .4, roughness: .22 });
      [-.13,.13].forEach(x=>{torus(x,.43,.205,.045,.009,blue);bead(x,.43,.225,.012,ivory);});
      // pannelli e viti sul torso
      seam(-.105,.48,.205,.025,.12,gold); seam(.105,.48,.205,.025,.12,gold);
      mesh(new THREE.BoxGeometry(.12,.025,.02),gold,0,.52,.2,g);
      bead(0,.52,.22,.022,cyan);
    } else if (index === 9) { // Fox: cheeks, fur tufts, glossy eyes and collar medallion
      eye(-.09,.76,.25,.04); eye(.09,.76,.25,.04);
      // interno delle orecchie e ciuffi scolpiti
      [-.1,.1].forEach(x=>bead(x,.91,.11,.035,red));
      mesh(new THREE.ConeGeometry(.055,.13,12),ivory,-.1,.59,.22,g).rotation.z=.4;
      mesh(new THREE.ConeGeometry(.055,.13,12),ivory,.1,.59,.22,g).rotation.z=-.4;
      bead(0,.62,.27,.025,dark); torus(0,.63,.035,.16,.018,gold);
    } else if (index === 10) { // Knight: heraldic shoulder plates, crest and embossed shield
      [-.22,.22].forEach(x=>{mesh(new THREE.SphereGeometry(.09,20,16),gold,x,.59,0,g);bead(x,.59,.075,.025,ivory);});
      // giunture, placche sovrapposte e rivetti dell'armatura
      [-.12,.12].forEach(x=>{torus(x,.25,.06,.065,.012,gold);bead(x,.25,.12,.018,ivory);});
      seam(0,.52,.205,.22,.025,ivory);
      mesh(new THREE.BoxGeometry(.06,.16,.03),ivory,-.3,.44,.145,g);
      mesh(new THREE.BoxGeometry(.13,.04,.03),ivory,-.3,.44,.145,g);
      torus(0,.84,0,.2,.014,gold);
    }
  }

  function makePawn(color, i, photo) {
    if (photo) return makeAvatarPawn(color, photo);
    const group = new THREE.Group(); pivot.add(group);
    const body = new THREE.Group(); group.add(body); body.scale.setScalar(.85);
    buildToken(i % TOKENS.length, body, enamel(color, scene));
    if (i % TOKENS.length >= 6 && !body.userData.model) fantasyFinish(body, i % TOKENS.length);
    shine(body, scene);
    blob(1.35, group).position.set(.1, .006, .06);
    const ring = mesh(new THREE.TorusGeometry(.43, .05, 12, 64), fresnelRingMat(GOLD), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    return {
      group, body, ring, color, photo: null, token: i, isAvatar: false,
      from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false, route: [], boardIndex: null,
      fromYaw: 0, toYaw: 0, moveSpin: 0, phase: Math.random() * Math.PI * 2, rig: body.userData.rig || null
    };
  }

  /* Regola comune: le pedine libere del tema aspettano nello scenario.
     Quelle modellate degli altri mondi le gestiscono egypt-world.js e fantasy3d.js. */
  let bench = null;
  const BENCH = {
    fantasy: [[6, -6.9, -1.9], [10, 5.6, -2.6]],
  };
  function syncBench() {
    if (!renderer) return;
    if (!bench) { bench = new THREE.Group(); pivot.add(bench); }
    const list = BENCH[worldMode] || [];
    bench.children.slice().forEach(g => { g.visible = false; });
    list.forEach(([id, x, z]) => {
      const key = worldMode + id, ready = !MODELS[id] || !!MODELS[id].scene;
      let g = bench.children.find(c => c.userData.key === key);
      if (g && g.userData.ready !== ready) { bench.remove(g); g = null; }
      if (!g) {
        g = new THREE.Group(); buildToken(id, g, enamel('#d9c9a3', scene)); Object.assign(g.userData, { key, ready });
        g.position.set(x, TOP, z); bench.add(g);
      }
      g.visible = !taken.has(id);
    });
  }

  function update(players, current, earned) {
    taken = new Set(players.flatMap((p, i) => (p.photo ? [] : [p.token ?? i])));
    fantasy?.setTaken?.(taken);
    syncBench();
    last = [players, current, earned];
    if (!renderer || !spaces.length) return;
    updateTray(players, current);
    while (pawns.length > players.length) pivot.remove(pawns.pop().group);
    const at = q => (q.boardPos || 0) % spaces.length;
    players.forEach((pl, i) => {
      const token = pl.token ?? i;
      const photo = pl.photo || null;
      const photoKey = photo || ''; // intera: l'inizio di due JPEG è identico
      if (!pawns[i] || pawns[i].color !== pl.color || pawns[i].token !== token || pawns[i].photoKey !== photoKey) {
        if (pawns[i]) pivot.remove(pawns[i].group);
        pawns[i] = makePawn(pl.color, token, photo);
        pawns[i].token = token;
        pawns[i].dancing = false;
        pawns[i].photoKey = photoKey;
      }
      const p = pawns[i], idx = at(pl), a = spaces[idx].angle;
      if (p.boardIndex !== null && p.boardIndex !== idx) p.dancing = false;
      const mates = players.map((q, j) => j).filter(j => at(players[j]) === idx);
      // fino a 6 sulla stessa casella: due file affiancate
      const k = mates.indexOf(i), crowd = mates.length > 2, rows = Math.ceil(mates.length / 2);
      const r = px(711) + (crowd ? (Math.floor(k / 2) - (rows - 1) / 2) * .34 : (k - (mates.length - 1) / 2) * .5);
      const side = crowd ? (k % 2 ? .13 : -.13) : 0;
      p.group.scale.setScalar((crowd ? .6 : mates.length > 1 ? .72 : .86) * (worldMode === 'fantasy' ? 1.5 : worldMode === 'egypt' ? 1.3 : 1));
      const at2 = onTrack(a, r, side);
      const to = new THREE.Vector3(at2.x, heights[idx] + .03, at2.z);
      p.ring.visible = i === current;
      if (!p.rig || p.t >= 1) p.group.rotation.y = at2.yaw; // rivolto nel verso di marcia
      if (!p.placed) {
        p.group.position.copy(to); p.to.copy(to); p.placed = true; p.boardIndex = idx; p.route = [];
      } else if (p.boardIndex !== idx) {
        // La pedina segue ogni casella del percorso, senza saltare in diagonale
        // direttamente dalla posizione iniziale a quella finale.
        const count = spaces.length;
        let step = (idx - p.boardIndex + count) % count;
        if (step > count / 2) step = -(count - step);
        const dir = step < 0 ? -1 : 1;
        for (let n = 1; n <= Math.abs(step); n++) {
          const kx = (p.boardIndex + dir * n + count) % count;
          const sp = spaces[kx];
          const rr = px(711);
          const q = onTrack(sp.angle, rr);
          p.route.push(new THREE.Vector3(q.x, (heights[kx] ?? TOP) + .05, q.z));
        }
        p.boardIndex = idx;
        if (p.route.length) {
          p.route[p.route.length - 1].copy(to);
          if (p.t >= 1) {
            p.from.copy(p.group.position); p.to.copy(p.route.shift()); p.t = 0;
          }
        }
      } else if (p.route?.length && p.t >= 1) {
        p.from.copy(p.group.position); p.to.copy(p.route.shift()); p.t = 0;
      } else if (!p.route?.length && !to.equals(p.to) && p.t >= 1) {
        p.from.copy(p.group.position); p.to.copy(to); p.t = 0;
      }
    });
  }

  // lancio nel cerchio: urti su parete e tra i dadi; l'orientamento si ricava all'indietro dalla faccia uscita
  const WALL = FELT_R - .78, GAP = 1.2, STEPS = 90, ROLL_S = 1.5;
  function simulate(values) {
    const dt = ROLL_S / STEPS, rnd = (a, b) => a + Math.random() * (b - a);
    const d = values.map((v, i) => ({ v, x: i ? .8 : -.8, z: 1.2, vx: rnd(2.5, 7) * (i ? 1 : -1), vz: rnd(-8, -5), y: rnd(1.6, 2.4), vy: rnd(0, 2), path: [], w: [], hits: [] }));
    for (let k = 0; k <= STEPS; k++) {
      for (const o of d) {
        o.vy -= 22 * dt; o.y += o.vy * dt;
        if (o.y < 0) { o.y = 0; o.vy = Math.abs(o.vy) > 1.2 ? -o.vy * .48 : 0; }
        const drag = Math.exp(-(o.y < .05 ? 2.4 : .5) * dt);
        o.vx *= drag; o.vz *= drag; o.x += o.vx * dt; o.z += o.vz * dt;
        const r = Math.hypot(o.x, o.z);
        if (r > WALL) {
          const nx = o.x / r, nz = o.z / r, vn = o.vx * nx + o.vz * nz;
          o.x = nx * WALL; o.z = nz * WALL;
          if (vn > 0) { o.vx -= 1.7 * vn * nx; o.vz -= 1.7 * vn * nz; if (vn > 1) { o.vy += vn * .25; o.hits.push(k); } }
        }
      }
      const [a, b] = d, dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz) || .01;
      if (dist < GAP && Math.abs(a.y - b.y) < 1) {
        const nx = dx / dist, nz = dz / dist, push = (GAP - dist) / 2, vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        if (vn < 0) { const j = -.85 * vn; a.vx -= j * nx; a.vz -= j * nz; b.vx += j * nx; b.vz += j * nz; }
      }
      for (const o of d) {
        const r = Math.hypot(o.x, o.z); if (r > WALL) { o.x *= WALL / r; o.z *= WALL / r; }
        const speed = Math.hypot(o.vx, o.vz), calm = Math.min(1, (STEPS - k) / 25);
        o.path.push(new THREE.Vector3(o.x, .58 + o.y + Math.min(.22, speed * .08) * calm, o.z));
        o.w.push(new THREE.Vector3(o.vz, 0, -o.vx).multiplyScalar(calm / .6));
      }
    }
    for (const o of d) {
      const q = o.q = [];
      // quarto di giro a caso: cambia la faccia davanti, il risultato in alto resta
      q[STEPS] = restQuat(o.v, Math.floor(Math.random() * 4) * TAU / 4 + (Math.random() - .5) * .5);
      for (let k = STEPS - 1; k >= 0; k--) {
        const w = o.w[k], n = w.length();
        q[k] = n > .001 ? new THREE.Quaternion().setFromAxisAngle(w.clone().divideScalar(n), -n * dt).multiply(q[k + 1]) : q[k + 1].clone();
      }
    }
    return d;
  }
  const settle = d => d.forEach((o, i) => { die[i].quaternion.copy(o.q[STEPS]); die[i].position.copy(o.path[STEPS]).setY(.58); });

  function roll(v1, v2) {
    if (!renderer) return Promise.resolve();
    return new Promise(done => {
      const me = rolling = { t: 0, k: 0, done, d: simulate([v1, v2]) };
      // se la scheda non disegna, il gioco continua lo stesso
      setTimeout(() => { if (rolling === me) { settle(me.d); rolling = null; } done(); }, 2200);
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
      const wide = worldMode === 'fantasy' || worldMode === 'egypt';
      const egypt = worldMode === 'egypt';
      const dir = new THREE.Vector3(0, egypt ? .68 : wide ? .7 : .855, egypt ? .73 : wide ? .71 : .52).normalize();
      const pts = [];
      for (let i = 0; i < 48; i++) {
        const x = Math.cos(i * TAU / 48), z = Math.sin(i * TAU / 48);
        const fitRadius = worldMode === 'fantasy' ? 8.6 : wide ? 6.55 : 6;
        pts.push(new THREE.Vector3(x * fitRadius, 0, z * fitRadius), new THREE.Vector3(x * 1.4, .8, z * 1.4));
      }
      // tabellone quadrato: si inquadrano i quattro angoli
      if (egypt) { pts.length = 0; [-5.6, 5.6].forEach(x => [-5.6, 5.6].forEach(z => pts.push(new THREE.Vector3(x, 0, z)))); [-5, 5].forEach(x => pts.push(new THREE.Vector3(x, 2, -10))); }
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
      camBase = { pos: camera.position.clone(), look: new THREE.Vector3(0, 0, mid) };
    }
    if (tray) {
      tray.rotation.y += (trayTarget - tray.rotation.y) * Math.min(1, dt * 5);
      seats.forEach(s => { s.halo.material.opacity = .2 + .09 * Math.sin(performance.now() / 290); });
    }
    if (rolling) {
      rolling.t = Math.min(1, rolling.t + dt / ROLL_S);
      const k = Math.round(rolling.t * STEPS);
      rolling.d.forEach((o, i) => {
        die[i].position.copy(o.path[k]); die[i].quaternion.copy(o.q[k]);
        // scintilla dove il dado colpisce la parete
        o.hits.forEach(h => { if (h > rolling.k && h <= k) wave(new THREE.Vector3(o.path[h].x * 1.3, .02, o.path[h].z * 1.3), 0xe8b450, 1.2); });
      });
      rolling.k = k;
      if (rolling.t === 1) settle(rolling.d);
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
        // A riposo il dado resta fermo sulla faccia risultata: non ruotarlo
        // continuamente, altrimenti il valore visibile cambia dopo il lancio.
        const phase = idleT * 1.4 + i * 1.7;
        d.position.y = .58 + Math.sin(phase) * 0.012;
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
        p.t = Math.min(1, p.t + dt * 1000 / (p.rig ? WALK_MS : HOP_MS));
        // la Regina va a passo costante, le altre pedine saltano
        const e = p.rig ? p.t : p.t * p.t * (3 - 2 * p.t);
        p.group.position.lerpVectors(p.from, p.to, e);
        if (!p.rig) p.group.position.y += Math.sin(p.t * Math.PI) * .42;
        else {
          const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
          if (dx * dx + dz * dz > .01) p.group.rotation.y = Math.atan2(-dz, dx);
        }
        if (p.t === 1) {
          if (!p.rig || !p.route?.length) wave(p.to, p.color, 2.4);
          if (p.route?.length) {
            p.from.copy(p.group.position); p.to.copy(p.route.shift()); p.t = 0;
          }
        }
      }
      if (p.rig) animateRig(p, dt, reduceMotion);
      if (reduceMotion || !p.body) return;
      const ph = (p.phase || 0) + now * (p.ring?.visible ? 2.6 : 1.8) + i * 0.9;
      // bob verticale + leggero sway
      const bobAmp = p.isAvatar ? 0.045 : 0.028;
      const swayAmp = p.isAvatar ? 0.1 : 0.05;
      if (!p.rig) {
      p.body.position.y = Math.sin(ph) * bobAmp;
      p.body.rotation.z = Math.sin(ph * 0.7) * swayAmp * 0.35;
      p.body.rotation.x = Math.cos(ph * 0.55) * swayAmp * 0.2;
      }
      // il medaglione guarda sempre la camera, anche se il tabellone è ruotato
      if (p.portrait && camera) p.portrait.quaternion.copy(p.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(camera.quaternion));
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
    animateGlow(dt, now, reduceMotion);
    if (fantasy && !reduceMotion) fantasy.tick(now);
    runFlights(dt);
    runCine();
    renderer.render(scene, camera);
  }
  /* ── Transizioni: volo iniziale, casella che diventa carta, gettone nel foro, orbita di vittoria ── */
  let cine = null, camBase = null, mutedUntil = 0;
  const flights = [];
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function play(ms, step, clean) {
    endCine();
    if (!renderer || !camBase || calm() || !host?.clientWidth) return Promise.resolve();
    return new Promise(done => {
      const me = cine = { t0: null, ms, step, clean, done };
      // se la scheda non disegna, il gioco continua lo stesso
      me.guard = setTimeout(() => { if (cine === me) endCine(); }, ms + 1500);
    });
  }
  function endCine() {
    const c = cine;
    if (!c) return;
    cine = null; clearTimeout(c.guard); c.clean?.();
    if (camBase) { camera.position.copy(camBase.pos); camera.lookAt(camBase.look); }
    c.done();
  }
  // un tocco salta l'animazione senza lanciare i dadi per sbaglio
  document.addEventListener('pointerdown', () => { if (cine) { mutedUntil = performance.now() + 600; endCine(); } }, true);

  function runCine() {
    if (!cine) return;
    const now = performance.now();
    if (cine.t0 === null) cine.t0 = now;
    const t = Math.min(1, (now - cine.t0) / cine.ms);
    cine.step(t);
    if (t === 1) endCine();
  }

  function intro() {
    const spin = 0; // il volo finisce sempre con la targhetta di turno davanti e leggibile
    if (pivot) pivot.rotation.y = spin;
    return play(2500, t => {
      const e = ease(t);
      const high = new THREE.Vector3(0, camBase.pos.length() * 1.55, .05);
      camera.position.lerpVectors(high, camBase.pos, e);
      camera.lookAt(new THREE.Vector3().lerp(camBase.look, e));
      pivot.rotation.y = spin - (1 - e) * 2.4;
    }, () => { pivot.rotation.y = spin; });
  }

  function orbit(i) {
    const pawn = pawns[i];
    if (!pawn) return Promise.resolve();
    pawn.dancing = true; // la Regina balla e continua anche dopo l'inquadratura
    return play(3200, t => {
      const target = pawn.group.getWorldPosition(new THREE.Vector3());
      const a0 = Math.atan2(target.z, target.x), a = a0 - .9 + ease(t) * 4.2;
      const want = new THREE.Vector3(target.x + Math.cos(a) * 6.4, 5.4, target.z + Math.sin(a) * 6.4);
      const k = ease(Math.min(1, t * 3));
      camera.position.lerpVectors(camBase.pos, want, k);
      camera.lookAt(new THREE.Vector3().lerpVectors(camBase.look, target.setY(.5), k));
    });
  }

  function lift(i, name, color) {
    const pawn = pawns[i];
    if (!pawn) return Promise.resolve();
    const face = tex(384, 540, x => {
      x.fillStyle = color; x.fillRect(0, 0, 384, 540);
      x.strokeStyle = '#e6c77a'; x.lineWidth = 14; x.strokeRect(18, 18, 348, 504); x.lineWidth = 3; x.strokeRect(38, 38, 308, 464);
      x.fillStyle = '#fff8e6'; x.textAlign = 'center'; x.textBaseline = 'middle';
      let size = 56; x.font = `700 ${size}px Georgia, serif`;
      while (x.measureText(name).width > 290) x.font = `700 ${--size}px Georgia, serif`;
      x.fillText(name, 192, 270);
    });
    const flatMat = o => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, ...o });
    const edge = flatMat({ color: 0x8a6a2c }), back = flatMat({ color: col(color) });
    const card = new THREE.Mesh(new THREE.BoxGeometry(1, .02, 1.4), [edge, edge, flatMat({ map: face }), back, edge, edge]);
    card.renderOrder = 30; scene.add(card);
    const from = pawn.group.getWorldPosition(new THREE.Vector3()).setY(.2);
    return play(750, t => {
      const e = ease(t);
      const dist = camera.position.distanceTo(camBase.look) * .45;
      const to = camBase.look.clone().sub(camera.position).normalize().multiplyScalar(dist).add(camera.position);
      card.position.lerpVectors(from, to, e); card.position.y += Math.sin(t * Math.PI) * .8;
      const facing = camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      card.quaternion.identity().slerp(facing, e)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), e * Math.PI * 2));
      card.scale.setScalar(.45 + e * 1.9);
    }, () => { scene.remove(card); card.geometry.dispose(); face.dispose(); edge.dispose(); back.dispose(); card.material[2].dispose(); });
  }

  function flyCoin(slot, c, pawn) {
    c.flying = true; c.coin.visible = false;
    const m = new THREE.Mesh(c.coin.geometry.clone(), c.coin.material.clone());
    m.visible = false; m.renderOrder = 25; pivot.add(m);
    flights.push({ m, c, pawn, t: 0 });
  }
  function runFlights(dt) {
    if (!flights.length || document.querySelector('.wow-layer')) return;
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      f.t = Math.min(1, f.t + dt / 1.1);
      if (!f.c.coin.parent || !f.pawn.group.parent) f.t = 1;
      const from = f.pawn.group.position.clone(); from.y += 1.4;
      const to = pivot.worldToLocal(f.c.coin.getWorldPosition(new THREE.Vector3()));
      const e = ease(f.t);
      f.m.visible = true;
      f.m.position.lerpVectors(from, to, e); f.m.position.y += Math.sin(f.t * Math.PI) * 2.4;
      f.m.rotation.x = (1 - e) * Math.PI * 6;
      f.m.scale.setScalar(1 + Math.sin(f.t * Math.PI) * 2.2);
      if (f.t === 1) {
        f.c.flying = false; f.c.coin.visible = true;
        flash.intensity = 2.6; wave(to, 0xffd77a, 3.5);
        pivot.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); flights.splice(i, 1);
      }
    }
  }
  return { build, update, roll, thumb, names: NAMES, setIdle, attachTo, intro, orbit, lift, setWorldMode, walks };
})();
