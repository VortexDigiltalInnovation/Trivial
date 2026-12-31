/* Tabellone 3D "Sophia": caselle, frecce, arco centrale, pedine e dadi. */
window.Board3D = (() => {
  let renderer, scene, camera, pivot, host, statics, failed = false, clock, rolling = null, die = [], wedges = [];
  let spaces = [], last = null, heights = [];
  let idle = false, idleT = 0;
  const pawns = [], R0 = 4, R1 = 5.6, TAU = Math.PI * 2;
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
  const badge = (icon, hq) => tex(128, 128, x => {
    // disco avorio come nel reference board
    x.fillStyle = hq ? '#F0E6D2' : '#F8F1E3';
    x.beginPath(); x.arc(64, 64, 58, 0, TAU); x.fill();
    x.lineWidth = hq ? 8 : 4;
    x.strokeStyle = hq ? BRASS : WALNUT;
    x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#2B2118';
    x.font = '64px sans-serif';
    x.fillText(icon, 64, 70);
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
    const mats = FACE.map(n => new THREE.MeshStandardMaterial({ roughness: .45, metalness: 0.02, map: tex(128, 128, x => {
      x.fillStyle = MAPLE; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = BRASS; x.lineWidth = 5; x.strokeRect(17, 17, 94, 94);
      x.fillStyle = n === 1 ? WALNUT : '#2a2a2a';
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
    // disco noce sotto il feltro + feltro + anelli ottone
    mesh(cyl(3.15, 3.15, .12, 96), walnut(), 0, .02);
    mesh(cyl(2.45, 2.45, .16, 96), feltMat(FELT), 0, .08);
    [2.45, 3.1].forEach(r => {
      const t = mesh(new THREE.TorusGeometry(r, .05, 12, 96), goldShaderMat(), 0, .14);
      t.rotation.x = Math.PI / 2;
    });
    // Arco in legno di noce + keystone ottone (come reference)
    const z = -1.55;
    const postH = 1.55;
    [-1.35, 1.35].forEach(x => {
      mesh(new THREE.BoxGeometry(.55, .14, .55), walnut(), x, .18, z);
      mesh(cyl(.15, .18, postH, 20), walnut(), x, .18 + postH / 2, z);
      mesh(new THREE.BoxGeometry(.48, .14, .48), walnut(), x, .18 + postH, z);
    });
    // arco
    const arch = mesh(new THREE.TorusGeometry(1.35, .14, 12, 48, Math.PI), walnut(), 0, .18 + postH, z);
    arch.rotation.x = 0;
    // keystone ottone in cima
    mesh(new THREE.BoxGeometry(.38, .38, .38), brass(), 0, .18 + postH + 1.35, z);
    // pedina tornita legno + testa ottone sotto l'arco
    mesh(cyl(.32, .38, .16, 24), walnut(), 0, .28, z);
    mesh(cyl(.14, .26, .55, 24), walnut(), 0, .28 + .35, z);
    mesh(new THREE.SphereGeometry(.18, 24, 18), brass(), 0, .28 + .72, z);
    // targhetta SOPHIA
    const plaque = tex(512, 128, x => {
      x.fillStyle = WALNUT; x.fillRect(0, 0, 512, 128);
      x.strokeStyle = BRASS; x.lineWidth = 10; x.strokeRect(10, 10, 492, 108);
      x.fillStyle = CREAM; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '700 88px Georgia, "Times New Roman", serif'; x.fillText('SOPHIA', 256, 68);
    });
    const plaqueMat = new THREE.MeshStandardMaterial({ map: plaque, roughness: 0.5, metalness: 0.2 });
    mesh(new THREE.BoxGeometry(2.4, .55, .12), [walnut(), walnut(), walnut(), walnut(), plaqueMat, walnut()], 0, .55, z + .42);
    // "Tocca i dadi" sul feltro
    const hint = decal(2.2, .5, tex(512, 128, x => {
      x.clearRect(0, 0, 512, 128);
      x.fillStyle = 'rgba(245,235,210,0.92)';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '700 56px Georgia, serif';
      x.fillText('Tocca i dadi', 256, 66);
    }));
    hint.rotation.x = -Math.PI / 2; hint.position.set(0, .17, 1.35);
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
    shaderUniforms.length = 0;
    if (statics) pivot.remove(statics);
    statics = new THREE.Group(); pivot.add(statics);
    // base legno noce + felt bordo + anello ottone
    mesh(cyl(R1 + .35, R1 + .5, .55, 96), walnut({ roughness: 0.7 }), 0, -.28);
    mesh(cyl(R1 + .28, R1 + .32, .12, 96), feltMat(FELT), 0, -.02);
    const outerGold = mesh(new THREE.TorusGeometry(R1 + .32, .07, 12, 128), goldShaderMat(), 0, .02);
    outerGold.rotation.x = Math.PI / 2;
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
      // HQ: alone oro shader sul bordo superiore
      if (sp.isHq) {
        const rim = mesh(
          new THREE.TorusGeometry((R0 + R1) / 2, .035, 8, 48, half * 2),
          hqRimMat(color),
          Math.cos(sp.angle) * ((R0 + R1) / 2),
          h + .05,
          Math.sin(sp.angle) * ((R0 + R1) / 2)
        );
        rim.rotation.x = Math.PI / 2;
        rim.rotation.z = -sp.angle;
      }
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
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = performance.now() / 1000;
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
