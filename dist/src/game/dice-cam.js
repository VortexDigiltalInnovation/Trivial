/**
 * Lettura dadi da fotocamera (MVP offline).
 * Approccio: cattura frame → cerca due dadi (dice-detect.js) → conta i puntini.
 * L'utente può correggere prima di confermare.
 */

import { findDice } from './dice-detect.js';
import { loadDiceModel, predictDieGray, cropToGray32, isModelReady } from './dice-model/infer.js';

let stream = null;
let modelReady = false;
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
      width: { ideal: 1280 },
      height: { ideal: 720 },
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

export async function ensureDiceModel() {
  try {
    await loadDiceModel('./src/game/dice-model/weights.json');
    modelReady = true;
  } catch (e) {
    console.warn('dice model load failed', e);
    modelReady = false;
  }
  return modelReady;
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
export function analyzeFrame(videoEl, canvasEl) {
  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  if (!vw || !vh) return { v1: null, v2: null, confidence: 0, error: 'Nessun frame', method: 'none' };

  const scale = Math.min(1, 640 / Math.max(vw, vh));
  const w = Math.max(48, Math.floor(vw * scale));
  const h = Math.max(36, Math.floor(vh * scale));
  canvasEl.width = w;
  canvasEl.height = h;
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < img.data.length; i += 4, p++) {
    gray[p] = (img.data[i] * 0.299 + img.data[i + 1] * 0.587 + img.data[i + 2] * 0.114) | 0;
  }

  const dice = findDice(gray, w, h);
  if (!dice) return { v1: null, v2: null, confidence: 0, method: 'none' };

  // Il conteggio dei puntini decide; la rete neurale fa da seconda opinione
  const agrees = (d) => {
    if (!isModelReady()) return false;
    try {
      const m = d.side * 0.06;
      const crop = cropToGray32(img,
        Math.max(0, Math.floor(d.x0 - m)), Math.max(0, Math.floor(d.y0 - m)),
        Math.min(w, Math.ceil(d.x1 + m)), Math.min(h, Math.ceil(d.y1 + m)));
      return predictDieGray(crop).value === d.value;
    } catch (_) {
      return false;
    }
  };
  const neural = [agrees(dice[0]), agrees(dice[1])];
  // La lettura geometrica è la prima opinione; la rete deve confermare o
  // abbassare l'affidabilità. Evita l'auto-conferma di letture deboli.
  const confidence = neural.every(Boolean) ? 0.94 : neural.some(Boolean) ? 0.78 : 0.62;
  return { v1: dice[0].value, v2: dice[1].value, confidence, method: neural.every(Boolean) ? 'puntini+rete' : 'puntini' };
}

/* —— Real-time detection + stillness + auto-confirm —— */
let liveRaf = null;
let liveRunning = false;
let liveFrozen = false;
let autoEnabled = true;
let prevGraySmall = null;
let stillMs = 0;
let lastMotionTs = 0;
let stableCount = 0;
let autoFired = false;
const liveHist = [];
const LIVE_HIST = 14;
const MOTION_THRESH = 12; // mean abs diff on 64px gray
const STILL_NEED_MS = 850;
const STABLE_NEED = 5; // same vote consecutive still frames
const AUTO_CONF = 0.82;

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
  lastValues = { v1: null, v2: null, confidence: 0 };
  let lastTs = 0;
  const INTERVAL = 180;

  const tick = (ts) => {
    if (!liveRunning) return;
    liveRaf = requestAnimationFrame(tick);
    if (liveFrozen) return;
    if (ts - lastTs < INTERVAL) return;
    const dt = lastTs ? (ts - lastTs) : INTERVAL;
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

      const r = analyzeFrame(videoEl, canvasEl);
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
      liveHist.push({ v1: r.v1, v2: r.v2, conf: r.confidence || 0, t: ts, method: r.method });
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
    }
  };
  liveRaf = requestAnimationFrame(tick);
}

export function stopLiveDetect() {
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
