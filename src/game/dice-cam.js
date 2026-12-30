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

export async function startCamera(videoEl) {
  stopCamera();
  const constraints = {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  };
  stream = await navigator.mediaDevices.getUserMedia(constraints);
  videoEl.srcObject = stream;
  await videoEl.play();
  return true;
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

  const maxW = 480;
  const scale = Math.min(1, maxW / vw);
  const w = Math.max(40, Math.floor(vw * scale));
  const h = Math.max(30, Math.floor(vh * scale));
  canvasEl.width = w;
  canvasEl.height = h;
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);

  // Zone sinistra / destra (due dadi)
  const mx0 = Math.floor(w * 0.05);
  const mx1 = Math.floor(w * 0.95);
  const my0 = Math.floor(h * 0.15);
  const my1 = Math.floor(h * 0.85);
  const mid = Math.floor((mx0 + mx1) / 2);

  // CNN dedicata se caricata
  if (isModelReady()) {
    try {
      const g1 = cropToGray32(img, mx0, my0, mid - 4, my1);
      const g2 = cropToGray32(img, mid + 4, my0, mx1, my1);
      const p1 = predictDieGray(g1);
      const p2 = predictDieGray(g2);
      const conf = Math.min(p1.confidence, p2.confidence);
      lastValues = { v1: p1.value, v2: p2.value, confidence: conf };
      return {
        v1: p1.value,
        v2: p2.value,
        confidence: conf,
        method: 'cnn',
        probs: [p1.probs, p2.probs],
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


/* —— Real-time detection loop —— */
let liveRaf = null;
let liveRunning = false;
let liveFrozen = false;
const liveHist = []; // last votes {v1,v2,conf,t}
const LIVE_HIST = 8;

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
    confidence: Math.min(0.99, (bestN / hist.length) * (sumConf / hist.length + 0.15)),
    votes: bestN,
    samples: hist.length,
  };
}

export function isLiveFrozen() { return liveFrozen; }
export function setLiveFrozen(on) { liveFrozen = !!on; }

export function startLiveDetect(videoEl, canvasEl, onResult) {
  stopLiveDetect();
  liveRunning = true;
  liveFrozen = false;
  liveHist.length = 0;
  let lastTs = 0;
  const INTERVAL = 220; // ~4.5 fps — bilanciato per mobile + CNN

  const tick = (ts) => {
    if (!liveRunning) return;
    liveRaf = requestAnimationFrame(tick);
    if (liveFrozen) return;
    if (ts - lastTs < INTERVAL) return;
    lastTs = ts;
    if (!videoEl || videoEl.readyState < 2) return;
    try {
      const r = analyzeFrame(videoEl, canvasEl);
      if (!r || r.error) return;
      liveHist.push({ v1: r.v1, v2: r.v2, conf: r.confidence || 0, t: ts, method: r.method });
      if (liveHist.length > LIVE_HIST) liveHist.shift();
      const voted = majorityVote(liveHist);
      if (voted && typeof onResult === 'function') {
        onResult({
          ...voted,
          method: r.method,
          live: true,
          raw: r,
        });
      }
    } catch (e) {
      console.warn('live detect', e);
    }
  };
  liveRaf = requestAnimationFrame(tick);
}

export function stopLiveDetect() {
  liveRunning = false;
  liveFrozen = false;
  if (liveRaf) {
    cancelAnimationFrame(liveRaf);
    liveRaf = null;
  }
  liveHist.length = 0;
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
