/**
 * Lettura dadi da fotocamera (MVP offline).
 * Approccio: cattura frame → soglia → blob di "pip" → stima 1–6 per zona.
 * L'utente può correggere prima di confermare.
 */

import { loadDiceModel, predictDieGray, cropToGray32, isModelReady } from './dice-model/infer.js';

let stream = null;
let modelReady = false;
let lastValues = { v1: 1, v2: 1, confidence: 0 };

export function isCameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

const FACING_KEY = 'sophia_dice_facing';

export function getFacingMode() {
  try {
    const v = localStorage.getItem(FACING_KEY);
    if (v === 'environment' || v === 'user') return v;
  } catch (_) {}
  return 'user'; // anteriore di default (guarda i dadi mentre giochi)
}

export function setFacingMode(mode) {
  const m = mode === 'environment' ? 'environment' : 'user';
  try { localStorage.setItem(FACING_KEY, m); } catch (_) {}
  return m;
}

export function toggleFacingMode() {
  return setFacingMode(getFacingMode() === 'user' ? 'environment' : 'user');
}

export async function startCamera(videoEl, facing) {
  stopCamera();
  const face = facing || getFacingMode();
  const tryConstraints = [
    {
      audio: false,
      video: {
        facingMode: { ideal: face },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    },
    // fallback senza ideal width (alcuni device falliscono)
    {
      audio: false,
      video: { facingMode: face },
    },
    // ultimo tentativo: qualsiasi camera
    {
      audio: false,
      video: true,
    },
  ];
  let lastErr = null;
  for (const constraints of tryConstraints) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoEl.srcObject = stream;
      // specchia solo fotocamera anteriore (selfie)
      videoEl.style.transform = face === 'user' ? 'scaleX(-1)' : 'none';
      await videoEl.play();
      return face;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('camera');
}

export function stopCamera() {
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

/** Conta blob chiari (pip) in una regione della maschera binaria */
function countPipsInRegion(bin, w, h, x0, y0, x1, y1) {
  const visited = new Uint8Array(w * h);
  let blobs = 0;
  const minArea = Math.max(8, Math.floor((x1 - x0) * (y1 - y0) * 0.002));
  const maxArea = Math.floor((x1 - x0) * (y1 - y0) * 0.12);

  const stack = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      if (!bin[i] || visited[i]) continue;
      // flood fill
      let area = 0;
      stack.length = 0;
      stack.push(i);
      visited[i] = 1;
      while (stack.length) {
        const p = stack.pop();
        area++;
        const px = p % w;
        const py = (p - px) / w;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) continue;
          const ni = ny * w + nx;
          if (bin[ni] && !visited[ni]) {
            visited[ni] = 1;
            stack.push(ni);
          }
        }
      }
      if (area >= minArea && area <= maxArea) blobs++;
    }
  }
  return blobs;
}

function clampDie(n) {
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > 6) return 6;
  return Math.round(n);
}

/**
 * Analizza un frame del video.
 * Divide l'immagine in due metà (sinistra/destra) e conta i pip.
 */
export function analyzeFrame(videoEl, canvasEl) {
  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 480;
  if (!vw || !vh) {
    return { v1: 1, v2: 1, confidence: 0, error: 'Nessun frame', method: 'none' };
  }

  const maxW = 520;
  const scale = Math.min(1, maxW / vw);
  const w = Math.max(48, Math.floor(vw * scale));
  const h = Math.max(36, Math.floor(vh * scale));
  canvasEl.width = w;
  canvasEl.height = h;
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);

  // ROI: due metà con margini (dadi tipicamente a sinistra/destra nel frame)
  const mx0 = Math.floor(w * 0.04);
  const mx1 = Math.floor(w * 0.96);
  const my0 = Math.floor(h * 0.12);
  const my1 = Math.floor(h * 0.88);
  const mid = Math.floor((mx0 + mx1) / 2);

  if (isModelReady()) {
    try {
      const predictROI = (x0, y0, x1, y1) => {
        // Multi-crop TTA: centro + 4 shift leggeri → media probabilità
        const bw = x1 - x0, bh = y1 - y0;
        const pads = [
          [0, 0],
          [bw * 0.04, bh * 0.03],
          [-bw * 0.04, bh * 0.03],
          [bw * 0.03, -bh * 0.04],
          [-bw * 0.03, -bh * 0.04],
        ];
        const acc = new Float32Array(6);
        let n = 0;
        for (const [dx, dy] of pads) {
          const xa = Math.max(0, Math.floor(x0 + dx));
          const ya = Math.max(0, Math.floor(y0 + dy));
          const xb = Math.min(w, Math.floor(x1 + dx));
          const yb = Math.min(h, Math.floor(y1 + dy));
          if (xb - xa < 8 || yb - ya < 8) continue;
          const g = cropToGray32(img, xa, ya, xb, yb);
          const p = predictDieGray(g);
          for (let i = 0; i < 6; i++) acc[i] += p.probs[i];
          n++;
        }
        if (!n) return { value: 1, confidence: 0, probs: [1,0,0,0,0,0] };
        let best = 0, sum = 0;
        for (let i = 0; i < 6; i++) { acc[i] /= n; sum += acc[i]; }
        for (let i = 0; i < 6; i++) {
          acc[i] /= sum || 1;
          if (acc[i] > acc[best]) best = i;
        }
        return { value: best + 1, confidence: acc[best], probs: Array.from(acc) };
      };

      const p1 = predictROI(mx0, my0, mid - 6, my1);
      const p2 = predictROI(mid + 6, my0, mx1, my1);
      // Se confidenza bassa, prova split 45/55 (dadi non centrati)
      let a = p1, b = p2;
      if (Math.min(p1.confidence, p2.confidence) < 0.4) {
        const mid2 = Math.floor(mx0 + (mx1 - mx0) * 0.45);
        const q1 = predictROI(mx0, my0, mid2, my1);
        const q2 = predictROI(mid2, my0, mx1, my1);
        if (Math.min(q1.confidence, q2.confidence) > Math.min(p1.confidence, p2.confidence)) {
          a = q1; b = q2;
        }
      }
      const conf = Math.min(a.confidence, b.confidence);
      lastValues = { v1: a.value, v2: b.value, confidence: conf };
      return {
        v1: a.value,
        v2: b.value,
        confidence: conf,
        method: 'cnn',
        probs: [a.probs, b.probs],
      };
    } catch (e) {
      console.warn('cnn infer failed, fallback', e);
    }
  }

  // Fallback blob counting
  const data = img.data;
  let sum = 0;
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
    gray[p] = g;
    sum += g;
  }
  const mean = sum / gray.length;
  const thr = mean * 0.72;
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) bin[i] = gray[i] < thr ? 1 : 0;

  let c1 = countPipsInRegion(bin, w, h, mx0, my0, mid - 2, my1);
  let c2 = countPipsInRegion(bin, w, h, mid + 2, my0, mx1, my1);
  if (c1 + c2 < 2) {
    for (let i = 0; i < bin.length; i++) bin[i] = bin[i] ? 0 : 1;
    c1 = countPipsInRegion(bin, w, h, mx0, my0, mid - 2, my1);
    c2 = countPipsInRegion(bin, w, h, mid + 2, my0, mx1, my1);
  }
  const clamp = (n) => Math.min(6, Math.max(1, Math.round(n) || 1));
  const v1 = clamp(c1);
  const v2 = clamp(c2);
  let conf = 0.3;
  if (c1 >= 1 && c1 <= 6) conf += 0.2;
  if (c2 >= 1 && c2 <= 6) conf += 0.2;
  lastValues = { v1, v2, confidence: conf };
  return { v1, v2, confidence: conf, method: 'blob', raw: { c1, c2 } };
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
const LIVE_HIST = 10;
const MOTION_THRESH = 12; // mean abs diff on 64px gray
const STILL_NEED_MS = 550;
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
    v1: clampDie(v1),
    v2: clampDie(v2),
    confidence: 1,
  };
  return { ...lastValues };
}
