/* Tabellone 3D "Sophia": caselle, frecce, arco centrale, pedine e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, statics, failed = false, clock, rolling = null, die = [], wedges = [];
  let spaces = [], last = null, heights = [];
  const pawns = [], R0 = 4, R1 = 5.6, TAU = Math.PI * 2;
  const GREEN = '#163b2a', CREAM = '#f8f1de', GOLD = '#d9982b', TERRA = '#b44a20';
  const col = c => new THREE.Color(c).convertSRGBToLinear();
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: col(c), roughness: .55, ...o });
  const gold = () => mat(GOLD, { metalness: .55, roughness: .32 });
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
  const badge = (icon, hq) => tex(128, 128, x => {
    x.fillStyle = hq ? '#ffd45a' : '#fffdf5'; x.beginPath(); x.arc(64, 64, 60, 0, TAU); x.fill();
    x.lineWidth = hq ? 10 : 5; x.strokeStyle = GREEN; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = GREEN; x.font = '72px sans-serif'; x.fillText(icon, 64, 70);
  });

  // dadi: cubo smussato, facce avorio con bordo oro
  const FACE = [3, 4, 1, 6, 2, 5];
  const NORMAL = { 3: [1,0,0], 4: [-1,0,0], 1: [0,1,0], 6: [0,-1,0], 2: [0,0,1], 5: [0,0,-1] };
  const PIPS = { 1:[[1,1]], 2:[[0,0],[2,2]], 3:[[0,0],[1,1],[2,2]], 4:[[0,0],[2,0],[0,2],[2,2]],
    5:[[0,0],[2,0],[1,1],[0,2],[2,2]], 6:[[0,0],[2,0],[0,1],[2,1],[0,2],[2,2]] };
  function dieMesh() {
    const g = new THREE.BoxGeometry(.95, .95, .95, 8, 8, 8), p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    const k = .95 / 2 - .16;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); c.copy(v).clampScalar(-k, k); v.sub(c).setLength(.16).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const mats = FACE.map(n => new THREE.MeshStandardMaterial({ roughness: .3, map: tex(128, 128, x => {
      x.fillStyle = CREAM; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = GOLD; x.lineWidth = 5; x.strokeRect(17, 17, 94, 94);
      x.fillStyle = n === 1 ? TERRA : GREEN;
      PIPS[n].forEach(([i, j]) => { x.beginPath(); x.arc(36 + i * 28, 36 + j * 28, n === 1 ? 17 : 11, 0, TAU); x.fill(); });
    }) }));
    return mesh(g, mats, 0, 0, 0, pivot);
  }
  function restQuat(v, yaw) {
    const up = new THREE.Vector3(0, 1, 0);
    return new THREE.Quaternion().setFromAxisAngle(up, yaw)
      .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMAL[v]), up));
  }

  function centerpiece() {
    mesh(cyl(3.05, 3.05, .1), mat(TERRA), 0, .02);
    mesh(cyl(2.35, 2.35, .14), mat(GREEN, { roughness: .9 }), 0, .04);
    [2.35, 3.05].forEach(r => { mesh(new THREE.TorusGeometry(r, .045, 8, 96), gold(), 0, .11).rotation.x = Math.PI / 2; });
    // arco con due colonne, sul fondo del tavolo
    const z = -1.35, cream = mat(CREAM);
    [-1.45, 1.45].forEach(x => {
      mesh(new THREE.BoxGeometry(.6, .18, .6), cream, x, .2, z);
      mesh(cyl(.17, .2, 1.5, 20), cream, x, 1.02, z);
      mesh(new THREE.BoxGeometry(.52, .16, .52), cream, x, 1.82, z);
    });
    mesh(new THREE.TorusGeometry(1.45, .16, 12, 48, Math.PI), cream, 0, 1.88, z);
    mesh(new THREE.BoxGeometry(.34, .46, .42), cream, 0, 3.32, z);
    pawnShape(gold(), statics).position.set(0, 1.5, z);
    mesh(cyl(.3, .42, 1.4, 24), mat(GREEN), 0, .8, z);
    const plaque = tex(512, 128, x => {
      x.fillStyle = GREEN; x.fillRect(0, 0, 512, 128);
      x.strokeStyle = GOLD; x.lineWidth = 8; x.strokeRect(8, 8, 496, 112);
      x.fillStyle = CREAM; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '700 88px Georgia, "Times New Roman", serif'; x.fillText('SOPHIA', 256, 68);
    });
    const edge = mat(GREEN);
    mesh(new THREE.BoxGeometry(2.9, .72, .14), [edge, edge, edge, edge, new THREE.MeshBasicMaterial({ map: plaque }), edge], 0, .66, z + .5);
    const hint = decal(2.3, .58, tex(512, 128, x => {
      x.fillStyle = CREAM; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 66px sans-serif'; x.fillText('Tocca i dadi', 256, 66);
    }));
    hint.rotation.x = -Math.PI / 2; hint.position.set(0, .125, 1.75);
  }

  function init() {
    if (renderer) return true;
    host = document.getElementById('tpBoard');
    if (failed || !host || !window.THREE) return false;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (e) { failed = true; return false; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.classList.add('is-3d'); host.appendChild(renderer.domElement);
    scene = new THREE.Scene(); pivot = new THREE.Group(); scene.add(pivot);
    camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x2a3d30, .8));
    const sun = new THREE.DirectionalLight(0xfff1d6, .85); sun.position.set(4, 11, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);
    die = [dieMesh(), dieMesh()];
    die.forEach((d, i) => { d.position.set(i ? .72 : -.72, .6, .65); d.quaternion.copy(restQuat(i + 1, 0)); });
    let x0 = null, start = null;
    renderer.domElement.addEventListener('pointerdown', e => { x0 = e.clientX; start = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10 || rolling) return;
      const b = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(), hit = new THREE.Vector3();
      ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
      const onDie = ray.intersectObjects(die).length;
      const inCenter = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -.3), hit) && Math.hypot(hit.x, hit.z) < 2.4;
      const btn = document.getElementById('rollDiceBtn');
      if ((onDie || inCenter) && btn && !btn.classList.contains('hidden')) btn.click();
    });
    ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { x0 = null; }));
    renderer.domElement.addEventListener('pointermove', e => { if (x0 !== null) { pivot.rotation.y += (e.clientX - x0) * .008; x0 = e.clientX; } });
    clock = new THREE.Clock(); renderer.setAnimationLoop(frame);
    return true;
  }

  function build(list, cats) {
    if (!init()) return false;
    spaces = list; heights = []; wedges = [];
    if (statics) pivot.remove(statics);
    statics = new THREE.Group(); pivot.add(statics);
    mesh(cyl(R1 + .3, R1 + .42, .55, 96), mat(GREEN), 0, -.3);
    mesh(new THREE.TorusGeometry(R1 + .3, .06, 8, 128), gold(), 0, -.03).rotation.x = Math.PI / 2;
    const step = TAU / list.length, half = step * .465;
    const arrow = tex(128, 64, x => {
      x.strokeStyle = x.fillStyle = GOLD; x.lineWidth = 9; x.beginPath(); x.moveTo(8, 32); x.lineTo(90, 32); x.stroke();
      x.beginPath(); x.moveTo(120, 32); x.lineTo(84, 12); x.lineTo(84, 52); x.fill();
    });
    list.forEach((sp, i) => {
      const color = (cats.find(c => c.key === sp.catKey) || cats[0]).color;
      const sign = { rollagain: '↻', trap: '!', boost: '+1', wild: '★', split: '1|2' }[sp.kind];
      const h = heights[i] = sp.isHq ? .42 : .2;
      sector(R0, R1, sp.angle - half, sp.angle + half, h, sign ? CREAM : color);
      // le caselle speciali restano avorio con un filo di colore della categoria
      if (sign) sector(R1 - .28, R1 - .04, sp.angle - half * .8, sp.angle + half * .8, h + .012, color);
      const ic = decal(.66, .66, badge(ICON[sign ? sp.kind : sp.catKey] || '❓', sp.isHq));
      flat(ic, sp.angle, (R0 + R1) / 2 + (sign ? -.12 : .15), h + .04 + (i % 2) * .004); ic.rotation.z = 0;
      // corsia interna avorio con frecce nel verso di marcia
      sector(3.2, 3.88, sp.angle - half, sp.angle + half, .08, CREAM);
      if (i % 2 === 0) { const a = decal(.58, .29, arrow); flat(a, sp.angle, 3.55, .112); }
    });
    centerpiece();
    cats.forEach((c, i) => {
      const a = i * TAU / cats.length - Math.PI / 2;
      const w = sector(2.42, 2.98, a + .03, a + TAU / cats.length - .03, .09, c.color);
      w.material.transparent = true; wedges.push({ key: c.key, m: w.material });
    });
    return true;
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
  const TOKENS = [
    function cilindro(g, m) {
      mesh(cyl(.4, .4, .07, 32), m, 0, .1, 0, g); mesh(cyl(.25, .23, .55, 32), m, 0, .41, 0, g);
      mesh(cyl(.245, .24, .09, 32), gold(), 0, .2, 0, g);
    },
    function auto(g, m) {
      mesh(new THREE.BoxGeometry(.82, .2, .4), m, 0, .26, 0, g); mesh(new THREE.BoxGeometry(.38, .2, .36), m, -.08, .46, 0, g);
      [[-.26, .22], [.26, .22], [-.26, -.22], [.26, -.22]].forEach(([x, z]) => mesh(cyl(.12, .12, .08, 20), gold(), x, .17, z, g).rotation.x = Math.PI / 2);
    },
    function nave(g, m) {
      mesh(new THREE.BoxGeometry(.56, .2, .34), m, -.08, .2, 0, g);
      mesh(cyl(.001, .24, .3, 4), m, .34, .2, 0, g).rotation.z = -Math.PI / 2;
      mesh(cyl(.02, .02, .65, 8), gold(), -.05, .6, 0, g); mesh(cyl(.001, .22, .45, 3), m, -.05, .62, 0, g);
    },
    function cane(g, m) {
      mesh(new THREE.BoxGeometry(.5, .24, .26), m, -.06, .38, 0, g); mesh(new THREE.SphereGeometry(.18, 20, 16), m, .26, .62, 0, g);
      mesh(new THREE.BoxGeometry(.18, .11, .14), m, .43, .58, 0, g);
      [-.1, .1].forEach(z => mesh(cyl(.001, .07, .18, 10), gold(), .22, .82, z, g));
      [[-.24, .09], [.13, .09], [-.24, -.09], [.13, -.09]].forEach(([x, z]) => mesh(cyl(.055, .055, .24, 10), m, x, .18, z, g));
      mesh(cyl(.03, .045, .28, 8), m, -.37, .56, 0, g).rotation.z = .7;
    },
    function ditale(g, m) {
      mesh(cyl(.22, .32, .55, 32), m, 0, .34, 0, g); mesh(new THREE.SphereGeometry(.22, 32, 12, 0, TAU, 0, Math.PI / 2), m, 0, .61, 0, g);
      [.14, .22].forEach((y, k) => mesh(new THREE.TorusGeometry(.31 - k * .025, .025, 8, 32), gold(), 0, y, 0, g).rotation.x = Math.PI / 2);
    },
    function razzo(g, m) {
      mesh(cyl(.18, .2, .55, 24), m, 0, .44, 0, g); mesh(cyl(.001, .18, .32, 24), gold(), 0, .87, 0, g);
      [0, 1, 2].forEach(k => { const a = k * TAU / 3; mesh(new THREE.BoxGeometry(.2, .26, .05), gold(), Math.cos(a) * .24, .24, -Math.sin(a) * .24, g).rotation.y = a; });
    }
  ];
  function makePawn(color, i) {
    const group = new THREE.Group(); pivot.add(group);
    TOKENS[i % TOKENS.length](group, mat(color, { roughness: .25, metalness: .45 }));
    mesh(new THREE.TorusGeometry(.33, .035, 8, 32), gold(), 0, .1, 0, group).rotation.x = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(.45, .05, 8, 40), new THREE.MeshBasicMaterial({ color: col(GOLD) }), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    return { group, ring, color, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false };
  }

  function update(players, current, earned) {
    last = [players, current, earned];
    if (!renderer || !spaces.length) return;
    wedges.forEach(w => { w.m.opacity = earned && earned.has(w.key) ? 1 : .22; });
    while (pawns.length > players.length) pivot.remove(pawns.pop().group);
    const at = q => (q.boardPos || 0) % spaces.length;
    players.forEach((pl, i) => {
      if (!pawns[i] || pawns[i].color !== pl.color) { if (pawns[i]) pivot.remove(pawns[i].group); pawns[i] = makePawn(pl.color, i); }
      const p = pawns[i], idx = at(pl), a = spaces[idx].angle;
      const mates = players.map((q, j) => j).filter(j => at(players[j]) === idx);
      // fino a 6 sulla stessa casella: due file affiancate
      const k = mates.indexOf(i), crowd = mates.length > 2, rows = Math.ceil(mates.length / 2);
      const r = (R0 + R1) / 2 + (crowd ? (Math.floor(k / 2) - (rows - 1) / 2) * .48 : (k - (mates.length - 1) / 2) * .6);
      const side = crowd ? (k % 2 ? .18 : -.18) : 0;
      p.group.scale.setScalar(crowd ? .55 : 1);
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
      const me = rolling = { t: 0, done, d: [v1, v2].map((v, i) => ({ end: restQuat(v, (Math.random() - .5) * .5), axis: axis(), x: i ? .72 : -.72 })) };
      // se la scheda non disegna, il gioco continua lo stesso
      setTimeout(() => { if (rolling === me) { me.d.forEach((o, i) => die[i].quaternion.copy(o.end)); rolling = null; } done(); }, 1600);
    });
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), .05), w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const c = renderer.domElement;
    if (c.dataset.size !== w + 'x' + h) {
      c.dataset.size = w + 'x' + h; renderer.setSize(w, h); camera.aspect = w / h;
      const tall = camera.aspect < .9, dir = new THREE.Vector3(0, tall ? .96 : .9, tall ? .28 : .44).normalize();
      const pts = [];
      for (let i = 0; i < 48; i++) {
        const x = Math.cos(i * TAU / 48), z = Math.sin(i * TAU / 48);
        pts.push(new THREE.Vector3(x * 5.95, 0, z * 5.95), new THREE.Vector3(x * 1.4, 3.5, z * 1.4));
      }
      let d = 22, mid = 0;
      for (let k = 0; k < 8; k++) {
        camera.position.copy(dir).multiplyScalar(d); camera.position.z += mid; camera.lookAt(0, 0, mid);
        camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        const q = pts.map(p => p.clone().project(camera)), xs = q.map(p => Math.abs(p.x)), ys = q.map(p => p.y);
        const top = Math.max(...ys), low = Math.min(...ys);
        mid -= (top + low) / 2 * d * .28;
        d *= Math.max(Math.max(...xs), (top - low) / 2) / .98;
      }
      camera.position.copy(dir).multiplyScalar(d); camera.position.z += mid; camera.lookAt(0, 0, mid); camera.updateProjectionMatrix();
    }
    if (rolling) {
      rolling.t = Math.min(1, rolling.t + dt / 1.2);
      const left = 1 - rolling.t;
      rolling.d.forEach((o, i) => {
        die[i].quaternion.setFromAxisAngle(o.axis, left * left * 18).multiply(o.end);
        die[i].position.set(o.x + left * (i ? 1 : -1), .6 + Math.abs(Math.sin(rolling.t * Math.PI * 3)) * left * 2.6, .65 + left * 1.4);
      });
      if (rolling.t === 1) { const f = rolling.done; rolling = null; f(); }
    }
    pawns.forEach(p => {
      if (p.t >= 1) return;
      p.t = Math.min(1, p.t + dt / .24);
      p.group.position.lerpVectors(p.from, p.to, p.t);
      p.group.position.y += Math.sin(p.t * Math.PI) * .7;
    });
    renderer.render(scene, camera);
  }
  return { build, update, roll };
})();
