/**
 * Lettura dadi da fotocamera (MVP offline).
 * Approccio: cattura frame → cerca due dadi (dice-detect.js) → conta i puntini.
 * L'utente può correggere prima di confermare.
 */

let worker = null;
let nextId = 0;
const pending = new Map();
let stream = null;
let lastValues = { v1: null, v2: null, confidence: 0 };

export function isCameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

const FACING_KEY = 'sophia-dice-facing';
let facing = 'environment';
try { if (localStorage.getItem(FACING_KEY) === 'user') facing = 'user'; } catch (_) {}
let camRequest = 0;

async function openStream(videoEl, mode, strict) {
  const request = ++camRequest;
  const next = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: strict ? { exact: mode } : { ideal: mode },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  });
  // finestra chiusa (o altra richiesta) nel frattempo: non lasciare la camera accesa
  if (request !== camRequest) {
    next.getTracks().forEach((t) => t.stop());
    return false;
  }
  stream = next;
  videoEl.srcObject = next;
  await videoEl.play();
  return true;
}

export async function startCamera(videoEl) {
  stopCamera();
  return openStream(videoEl, facing, false);
}

/** Passa da fotocamera posteriore ad anteriore e viceversa */
export async function switchCamera(videoEl) {
  const previous = facing;
  const next = facing === 'environment' ? 'user' : 'environment';
  // Android: va liberata la camera attuale prima di aprire l'altra
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  liveHist.length = 0;
  prevGraySmall = null;
  setLiveFrozen(false);
  try {
    if (await openStream(videoEl, next, true)) {
      facing = next;
      try { localStorage.setItem(FACING_KEY, facing); } catch (_) {}
    }
    return true;
  } catch (e) {
    console.warn('switch camera', e);
    await openStream(videoEl, previous, false);
    return false;
  }
}

export function stopCamera() {
  camRequest++;
  stopLiveDetect();
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
}

const WEIGHTS_URL = new URL('./dice-model/weights.json', import.meta.url).href;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./dice-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    pending.get(data.id)?.(data);
    pending.delete(data.id);
  };
  worker.onerror = (e) => {
    console.warn('dice worker', e.message);
    pending.forEach((done) => done({ error: 'worker' }));
    pending.clear();
    worker = null;
  };
  return worker;
}

function ask(message, transfer) {
  return new Promise((done) => {
    const id = ++nextId;
    pending.set(id, done);
    getWorker().postMessage({ ...message, id, weights: WEIGHTS_URL }, transfer);
  });
}

export async function ensureDiceModel() {
  const reply = await ask({});
  if (reply.error) console.warn('dice model load failed', reply.error);
  return !reply.error;
}

function clampDie(n) {
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > 6) return 6;
  return Math.round(n);
}

/**
 * Analizza un frame del video.
 * Senza due dadi riconoscibili non restituisce nessun numero (v1 = v2 = null).
 */
export async function analyzeFrame(videoEl, canvasEl) {
  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  if (!vw || !vh) return { v1: null, v2: null, confidence: 0, error: 'Nessun frame', method: 'none' };

  // risoluzione alta: con un fotogramma piccolo i puntini spariscono
  const scale = Math.min(1, 1280 / Math.max(vw, vh));
  const w = Math.floor(vw * scale);
  const h = Math.floor(vh * scale);
  canvasEl.width = w;
  canvasEl.height = h;
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < img.data.length; i += 4, p++) {
    gray[p] = (img.data[i] * 0.299 + img.data[i + 1] * 0.587 + img.data[i + 2] * 0.114) | 0;
  }

  const reply = await ask({ gray, w, h }, [gray.buffer]);
  if (reply.error) return { v1: null, v2: null, confidence: 0, error: reply.error, method: 'none' };
  const dice = reply.dice;
  drawBoxes(videoEl, dice, w, h);
  if (!dice) return { v1: null, v2: null, confidence: 0, method: 'none' };
  return { v1: dice[0].value, v2: dice[1].value, confidence: Math.min(dice[0].conf, dice[1].conf), method: 'rete',
    spots: dice.map((d) => ({ x: d.cx, y: d.cy, side: d.side })) };
}

/** riquadri e numeri sopra il video, per vedere cosa sta leggendo */
function drawBoxes(videoEl, dice, w, h) {
  const view = videoEl.parentElement;
  if (!view) return;
  let svg = view.querySelector('.dice-boxes');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'dice-boxes');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    videoEl.after(svg);
  }
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const line = Math.max(w, h) / 220;
  svg.innerHTML = (dice || []).map((d) => `
    <rect x="${d.x0}" y="${d.y0}" width="${d.side}" height="${d.side}" rx="${line * 2}" fill="none" stroke="#fde047" stroke-width="${line}"/>
    <text x="${d.cx}" y="${d.y0 - line * 2}" text-anchor="middle" font-size="${line * 10}" font-weight="900" font-family="system-ui" fill="#fde047" stroke="#000" stroke-width="${line}" paint-order="stroke">${d.value}</text>`).join('');
}

/* —— Real-time detection + stillness + auto-confirm —— */
let liveRaf = null;
let busy = false;
let liveRun = 0;
let liveRunning = false;
let liveFrozen = false;
let autoEnabled = true;
let prevGraySmall = null;
let stillMs = 0;
let lastMotionTs = 0;
let stableCount = 0;
let autoFired = false;
const liveHist = [];
const LIVE_HIST = 10;
const MOTION_THRESH = 12; // mean abs diff on 64px gray
const STILL_NEED_MS = 600;
const STABLE_NEED = 3; // same vote consecutive still frames
const AUTO_CONF = 0.55;

function majorityVote(hist) {
  if (!hist.length) return null;
  const keyCount = new Map();
  let bestKey = null, bestN = 0, sumConf = 0;
  for (const h of hist) {
    const k = h.v1 + 'x' + h.v2;
    const n = (keyCount.get(k) || 0) + 1;
    keyCount.set(k, n);
    sumConf += h.conf;
    if (n > bestN) { bestN = n; bestKey = k; }
  }
  const [a, b] = bestKey.split('x').map(Number);
  return {
    v1: a,
    v2: b,
    confidence: Math.min(0.99, (bestN / hist.length) * (sumConf / hist.length + 0.2)),
    votes: bestN,
    samples: hist.length,
  };
}

function frameMotionScore(videoEl, canvasEl) {
  const w = 64, h = 48;
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
  const cw = canvasEl.width, ch = canvasEl.height;
  // sample into small buffer using existing canvas if sized, else temp draw
  const tmp = document.createElement('canvas');
  tmp.width = w; tmp.height = h;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  tctx.drawImage(videoEl, 0, 0, w, h);
  const data = tctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  }
  let score = 999;
  if (prevGraySmall && prevGraySmall.length === gray.length) {
    let sum = 0;
    for (let i = 0; i < gray.length; i++) sum += Math.abs(gray[i] - prevGraySmall[i]);
    score = sum / gray.length;
  }
  prevGraySmall = gray;
  return score;
}

export function isLiveFrozen() { return liveFrozen; }
export function setLiveFrozen(on) {
  liveFrozen = !!on;
  if (!liveFrozen) {
    autoFired = false;
    stableCount = 0;
    stillMs = 0;
  }
}
export function setAutoCapture(on) { autoEnabled = !!on; }
export function isAutoCapture() { return autoEnabled; }

export function startLiveDetect(videoEl, canvasEl, onResult) {
  stopLiveDetect();
  liveRunning = true;
  liveFrozen = false;
  autoFired = false;
  stableCount = 0;
  stillMs = 0;
  prevGraySmall = null;
  liveHist.length = 0;
  lastMotionTs = performance.now();
  const run = ++liveRun;
  busy = false;
  lastValues = { v1: null, v2: null, confidence: 0 };
  let lastTs = 0;
  const INTERVAL = 200;
  const STILL_GAP = 1500; // le letture sono più lente del video

  const tick = async (ts) => {
    if (!liveRunning) return;
    liveRaf = requestAnimationFrame(tick);
    if (liveFrozen || busy) return;
    if (ts - lastTs < INTERVAL) return;
    const dt = lastTs ? Math.min(ts - lastTs, STILL_GAP) : INTERVAL;
    lastTs = ts;
    if (!videoEl || videoEl.readyState < 2) return;

    try {
      const motion = frameMotionScore(videoEl, canvasEl);
      const isStill = motion < MOTION_THRESH;
      if (isStill) stillMs += dt;
      else {
        stillMs = 0;
        stableCount = 0;
        lastMotionTs = ts;
      }

      busy = true;
      const r = await analyzeFrame(videoEl, canvasEl);
      // finestra chiusa, lettura bloccata o corretta a mano nel frattempo
      if (run !== liveRun || !liveRunning || liveFrozen) return;
      if (!r || r.error) return;
      if (r.v1 === null) {
        // niente dadi: si riparte da zero, nessun numero e nessun lancio
        liveHist.length = 0;
        stableCount = 0;
        lastValues = { v1: null, v2: null, confidence: 0 };
        if (typeof onResult === 'function') {
          onResult({ v1: null, v2: null, confidence: 0, method: 'none', live: true, still: isStill, autoReady: false });
        }
        return;
      }
      // dadi spostati rispetto alla lettura prima: stanno ancora rotolando
      const prev = liveHist[liveHist.length - 1];
      if (prev && r.spots.some((d, i) => Math.hypot(d.x - prev.spots[i].x, d.y - prev.spots[i].y) > d.side * 0.5)) {
        liveHist.length = 0;
        stableCount = 0;
        stillMs = 0;
      }
      liveHist.push({ spots: r.spots, v1: r.v1, v2: r.v2, conf: r.confidence || 0, t: ts, method: r.method });
      if (liveHist.length > LIVE_HIST) liveHist.shift();
      const voted = majorityVote(liveHist);
      if (!voted) return;

      // track consecutive agreement while still
      if (isStill && stillMs >= 200) {
        const last = liveHist[liveHist.length - 2];
        if (last && last.v1 === voted.v1 && last.v2 === voted.v2) stableCount++;
        else stableCount = 1;
      }

      const payload = {
        ...voted,
        method: r.method,
        live: true,
        motion,
        still: isStill,
        stillMs,
        stableCount,
        autoReady: false,
        raw: r,
      };

      // Auto: dadi fermi + lettura stabile + confidenza
      if (
        autoEnabled &&
        !autoFired &&
        isStill &&
        stillMs >= STILL_NEED_MS &&
        voted.samples >= STABLE_NEED &&
        stableCount >= STABLE_NEED &&
        voted.confidence >= AUTO_CONF
      ) {
        autoFired = true;
        liveFrozen = true;
        payload.autoReady = true;
        payload.confidence = Math.max(voted.confidence, 0.75);
        lastValues = { v1: voted.v1, v2: voted.v2, confidence: payload.confidence };
      }

      if (typeof onResult === 'function') onResult(payload);
    } catch (e) {
      console.warn('live detect', e);
    } finally {
      if (run === liveRun) busy = false;
    }
  };
  liveRaf = requestAnimationFrame(tick);
}

export function stopLiveDetect() {
  document.querySelector('.dice-boxes')?.remove();
  liveRun++;
  liveRunning = false;
  liveFrozen = false;
  autoFired = false;
  if (liveRaf) {
    cancelAnimationFrame(liveRaf);
    liveRaf = null;
  }
  liveHist.length = 0;
  prevGraySmall = null;
  stillMs = 0;
  stableCount = 0;
}

export function getLastValues() {
  return { ...lastValues };
}

export function setManualValues(v1, v2) {
  lastValues = {
    v1: v1 == null ? null : clampDie(v1),
    v2: v2 == null ? null : clampDie(v2),
    confidence: 1,
  };
  return { ...lastValues };
}
