/* Tabellone 3D "Sophia": caselle, frecce, arco centrale, pedine e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, statics, failed = false, clock, rolling = null, die = [], wedges = [];
  let spaces = [], last = null, heights = [];
  let idle = false, idleT = 0;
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
    camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    studio(renderer, scene);
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x2a3d30, .8));
    const sun = new THREE.DirectionalLight(0xfff1d6, .85); sun.position.set(4, 11, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);
    die = [dieMesh(), dieMesh()];
    die.forEach((d, i) => { d.position.set(i ? .72 : -.72, .6, .65); d.quaternion.copy(restQuat(i + 1, 0)); });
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
      const inCenter = ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < 2.8;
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
      flat(ic, sp.angle, (R0 + R1) / 2, h + .04 + (i % 2) * .004); ic.rotation.z = 0;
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

  function studio(r, target) {
    const env = tex(512, 256, x => {
      const g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#fffaf0'); g.addColorStop(.45, '#8fa596'); g.addColorStop(1, '#1c2b22');
      x.fillStyle = g; x.fillRect(0, 0, 512, 256);
      x.fillStyle = '#fff'; x.fillRect(60, 40, 90, 60); x.fillRect(330, 25, 40, 110);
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

  /** Pedina avatar: disco foto + anello colore + base */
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
    // seconda faccia foto verticale (stile meeple/foto)
    if (tex) {
      const upright = new THREE.Mesh(
        new THREE.PlaneGeometry(.55, .55),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.05, side: THREE.DoubleSide })
      );
      upright.position.set(0, .48, 0);
      upright.castShadow = true;
      body.add(upright);
      // cornice colore
      const frame = mesh(new THREE.PlaneGeometry(.62, .62), enamel(color, scene), 0, .48, -0.01, body);
      frame.material.side = THREE.DoubleSide;
    }
    body.scale.setScalar(.9);
    const ring = mesh(new THREE.TorusGeometry(.43, .045, 8, 48), new THREE.MeshBasicMaterial({ color: col(GOLD) }), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    return { group, ring, color, photo, token: 'avatar', from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false };
  }

  function makePawn(color, i, photo) {
    if (photo) return makeAvatarPawn(color, photo);
    const group = new THREE.Group(); pivot.add(group);
    const body = new THREE.Group(); group.add(body); body.scale.setScalar(.85);
    TOKENS[i % TOKENS.length](body, enamel(color, scene)); shine(body, scene);
    const ring = mesh(new THREE.TorusGeometry(.43, .045, 8, 48), new THREE.MeshBasicMaterial({ color: col(GOLD) }), 0, .04, 0, group);
    ring.rotation.x = Math.PI / 2;
    return { group, ring, color, photo: null, token: i, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, placed: false };
  }

  function update(players, current, earned) {
    last = [players, current, earned];
    if (!renderer || !spaces.length) return;
    wedges.forEach(w => { w.m.opacity = earned && earned.has(w.key) ? 1 : .22; });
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
      const me = rolling = { t: 0, done, d: [v1, v2].map((v, i) => ({ end: restQuat(v, (Math.random() - .5) * .5), axis: axis(), x: i ? .72 : -.72 })) };
      // se la scheda non disegna, il gioco continua lo stesso
      setTimeout(() => { if (rolling === me) { me.d.forEach((o, i) => die[i].quaternion.copy(o.end)); rolling = null; } done(); }, 1600);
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
      if (rolling.t === 1) {
        die.forEach(d => wave(new THREE.Vector3(d.position.x, .02, d.position.z), 0xe8b450, 3));
        const f = rolling.done; rolling = null; f();
      }
    } else if (idle && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Scena viva: rotazione lenta + leggera oscillazione dadi
      idleT += dt;
      pivot.rotation.y += dt * 0.12;
      die.forEach((d, i) => {
        const phase = idleT * 1.4 + i * 1.7;
        d.position.y = .6 + Math.sin(phase) * 0.04;
        d.rotation.z = Math.sin(phase * 0.7) * 0.06;
        d.rotation.x = Math.cos(phase * 0.55) * 0.05;
      });
    }
    pawns.forEach(p => {
      if (p.t >= 1) return;
      p.t = Math.min(1, p.t + dt / .24);
      p.group.position.lerpVectors(p.from, p.to, p.t);
      p.group.position.y += Math.sin(p.t * Math.PI) * .7;
      if (p.t === 1) wave(p.to, p.color, 2.4);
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
