/* Tabellone 3D: caselle, pedine animate (RobotExpressive, CC0) e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, die = [], hubMesh = [], model = null, loading = false;
  let spaces = [], tiles = [], last = null, dirty = null, clock, failed = false;
  const pawns = [], R0 = 3.3, R1 = 5.4;
  const UP = () => new THREE.Vector3(0, 1, 0);
  // ordine facce di BoxGeometry: +x -x +y -y +z -z
  const FACE = [3, 4, 1, 6, 2, 5];
  const NORMAL = { 3: [1,0,0], 4: [-1,0,0], 1: [0,1,0], 6: [0,-1,0], 2: [0,0,1], 5: [0,0,-1] };
  const PIPS = { 1:[[1,1]], 2:[[0,0],[2,2]], 3:[[0,0],[1,1],[2,2]], 4:[[0,0],[2,0],[0,2],[2,2]],
    5:[[0,0],[2,0],[1,1],[0,2],[2,2]], 6:[[0,0],[2,0],[0,1],[2,1],[0,2],[2,2]] };

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function dieMesh() {
    const mats = FACE.map(v => new THREE.MeshStandardMaterial({ roughness: .35, map: canvasTex(128, 128, x => {
      x.fillStyle = '#f8fafc'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#94a3b8'; x.lineWidth = 6; x.strokeRect(0, 0, 128, 128);
      x.fillStyle = v === 1 ? '#dc2626' : '#0f172a';
      PIPS[v].forEach(([i, j]) => { x.beginPath(); x.arc(30 + i * 34, 30 + j * 34, 13, 0, 7); x.fill(); });
    }) }));
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats); m.castShadow = true; return m;
  }
  function restQuat(v, yaw) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMAL[v]), UP());
    return new THREE.Quaternion().setFromAxisAngle(UP(), yaw).multiply(q);
  }

  function sector(a0, a1, height, color) {
    const s = new THREE.Shape();
    s.absarc(0, 0, R1, -a1, -a0, false); s.absarc(0, 0, R0, -a0, -a1, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 1, curveSegments: 4 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .15 }));
    m.receiveShadow = m.castShadow = true; return m;
  }
  function label(text, angle, y) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, x => {
      x.fillStyle = 'rgba(2,6,23,.75)'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
      x.fillStyle = '#fde68a'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `900 ${text.length > 2 ? 38 : 72}px sans-serif`; x.fillText(text, 64, 68);
    }) }));
    m.scale.setScalar(.55);
    m.position.set(Math.cos(angle) * (R1 - .45), y + .18, Math.sin(angle) * (R1 - .45)); return m;
  }

  function init() {
    if (renderer) return true;
    host = document.getElementById('tpBoard');
    if (failed || !host || !window.THREE) return false;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (e) { failed = true; return false; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    host.classList.add('is-3d'); host.appendChild(renderer.domElement);
    scene = new THREE.Scene(); pivot = new THREE.Group(); scene.add(pivot);
    camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, .85));
    const sun = new THREE.DirectionalLight(0xffffff, .8); sun.position.set(5, 11, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R1 + .3, R1 + .55, .6, 72), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .5, roughness: .4 }));
    base.position.y = -.32; base.receiveShadow = true; pivot.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R1 + .25, .09, 10, 96), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: .7, roughness: .3 }));
    rim.rotation.x = Math.PI / 2; pivot.add(rim);
    die = [dieMesh(), dieMesh()];
    die.forEach((d, i) => { d.position.set(i ? .75 : -.75, .55, 0); d.quaternion.copy(restQuat(i + 1, 0)); pivot.add(d); });
    let x0 = null;
    renderer.domElement.addEventListener('pointerdown', e => { x0 = e.clientX; });
    addEventListener('pointerup', () => { x0 = null; });
    addEventListener('pointercancel', () => { x0 = null; });
    renderer.domElement.addEventListener('pointermove', e => { if (x0 !== null) { pivot.rotation.y += (e.clientX - x0) * .008; x0 = e.clientX; } });
    clock = new THREE.Clock(); renderer.setAnimationLoop(frame);
    loadModel(); return true;
  }

  function loadModel() {
    if (model || loading) return; loading = true;
    new THREE.GLTFLoader().load('./vendor/robot.glb', g => { model = g; loading = false; if (last) update(...last); },
      undefined, () => { loading = false; });
  }

  function build(list, cats) {
    if (!init()) return false;
    spaces = list; tiles.forEach(t => pivot.remove(t)); tiles = [];
    const half = Math.PI / list.length * .93;
    list.forEach((sp, i) => {
      const color = new THREE.Color((cats.find(c => c.key === sp.catKey) || cats[0]).color).convertSRGBToLinear();
      const h = sp.isHq ? .42 : .2;
      const g = new THREE.Group(); g.add(sector(sp.angle - half, sp.angle + half, h, color));
      const text = sp.isHq ? 'SEDE' : { rollagain: '↻', trap: '!', boost: '+1', wild: '?' }[sp.kind];
      if (text) g.add(label(text, sp.angle, h + .06));
      g.userData.h = h; pivot.add(g); tiles[i] = g;
    });
    hubMesh.forEach(m => pivot.remove(m.mesh)); hubMesh = [];
    cats.forEach((c, i) => {
      const geo = new THREE.CylinderGeometry(2.6, 2.6, .16, 16, 1, false, i * Math.PI / 3 + .02, Math.PI / 3 - .04);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(c.color).convertSRGBToLinear(), roughness: .6, transparent: true }));
      mesh.position.y = -.04; mesh.receiveShadow = true; pivot.add(mesh); hubMesh.push({ key: c.key, mesh });
    });
    return true;
  }

  function makePawn(color) {
    const group = new THREE.Group();
    const c = new THREE.Color(color).convertSRGBToLinear();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.4, .07, 8, 32), new THREE.MeshBasicMaterial({ color: c }));
    ring.rotation.x = Math.PI / 2; ring.position.y = .06; group.add(ring);
    const body = THREE.SkeletonUtils.clone(model.scene);
    body.scale.setScalar(.44);
    body.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      if (o.material.name === 'Main') { o.material = o.material.clone(); o.material.color.copy(c); }
    });
    group.add(body); pivot.add(group);
    const mixer = new THREE.AnimationMixer(body), acts = {};
    ['Idle', 'Walking', 'Dance'].forEach(n => { acts[n] = mixer.clipAction(THREE.AnimationClip.findByName(model.animations, n)); });
    acts.Idle.play();
    return { group, body, ring, mixer, acts, now: 'Idle', from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, idx: -1, color };
  }
  function play(p, name) {
    if (p.now === name) return;
    p.acts[p.now].fadeOut(.15); p.acts[name].reset().fadeIn(.15).play(); p.now = name;
  }

  function update(players, current, earned) {
    last = [players, current, earned];
    if (!renderer || !spaces.length) return;
    hubMesh.forEach(h => { h.mesh.material.opacity = earned && earned.has(h.key) ? 1 : .2; });
    if (!model) return loadModel();
    while (pawns.length > players.length) pivot.remove(pawns.pop().group);
    players.forEach((pl, i) => {
      if (!pawns[i] || pawns[i].color !== pl.color) { if (pawns[i]) pivot.remove(pawns[i].group); pawns[i] = makePawn(pl.color); }
      const p = pawns[i], idx = (pl.boardPos || 0) % spaces.length, a = spaces[idx].angle;
      // pedine sulla stessa casella affiancate in senso radiale
      const mates = players.map((q, j) => j).filter(j => ((players[j].boardPos || 0) % spaces.length) === idx);
      const r = (R0 + R1) / 2 - .15 + (mates.indexOf(i) - (mates.length - 1) / 2) * .55;
      const to = new THREE.Vector3(Math.cos(a) * r, tiles[idx].userData.h + .04, Math.sin(a) * r);
      p.ring.visible = i === current;
      if (p.idx === -1) { p.group.position.copy(to); p.to.copy(to); p.body.rotation.y = -a + Math.PI / 2; }
      else if (!to.equals(p.to)) {
        p.from.copy(p.group.position); p.to.copy(to); p.t = 0;
        p.body.rotation.y = Math.atan2(to.x - p.from.x, to.z - p.from.z);
        play(p, 'Walking');
      }
      p.idx = idx;
    });
  }

  function roll(v1, v2) {
    if (!renderer) return Promise.resolve();
    const spin = () => new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
    return new Promise(done => {
      dirty = { t: 0, done, d: [v1, v2].map((v, i) => ({ end: restQuat(v, (Math.random() - .5) * .5), axis: spin(), x: i ? .75 : -.75 })) };
      // se la scheda non disegna, il gioco continua lo stesso
      setTimeout(() => { if (dirty && dirty.done === done) { dirty.d.forEach((o, i) => die[i].quaternion.copy(o.end)); dirty = null; } done(); }, 1600);
    });
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), .05);
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const c = renderer.domElement;
    if (c.dataset.size !== w + 'x' + h) {
      c.dataset.size = w + 'x' + h; renderer.setSize(w, h); camera.aspect = w / h;
      const d = 19.5 * Math.max(1, 1.12 / camera.aspect);
      camera.position.set(0, d * .72, d * .69); camera.lookAt(0, -.4, 0); camera.updateProjectionMatrix();
    }
    if (dirty) {
      dirty.t = Math.min(1, dirty.t + dt / 1.1);
      const left = 1 - dirty.t;
      dirty.d.forEach((o, i) => {
        die[i].quaternion.setFromAxisAngle(o.axis, left * left * 16).multiply(o.end);
        die[i].position.set(o.x + left * (i ? 1 : -1), .55 + Math.abs(Math.sin(dirty.t * Math.PI * 3)) * left * 2.4, left * 1.2);
      });
      if (dirty.t === 1) { const f = dirty.done; dirty = null; f(); }
    }
    pawns.forEach(p => {
      if (p.t < 1) {
        p.t = Math.min(1, p.t + dt / .24);
        p.group.position.lerpVectors(p.from, p.to, p.t);
        p.group.position.y += Math.sin(p.t * Math.PI) * .35;
        p.idleIn = .2;
      } else if (p.idleIn > 0 && (p.idleIn -= dt) <= 0) play(p, 'Idle');
      p.mixer.update(dt);
    });
    renderer.render(scene, camera);
  }
  return { build, update, roll };
})();
