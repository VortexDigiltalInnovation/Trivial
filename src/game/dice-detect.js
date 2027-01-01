/**
 * Motore locale di lettura dadi.
 * 1. Cerca i possibili dadi: macchie chiare o scure con puntini dentro, e gruppi di puntini.
 * 2. La rete neurale (dice-model) scarta ciò che non è un dado e legge la faccia IN ALTO.
 * Senza due dadi riconosciuti con sicurezza non restituisce nessun numero.
 */
import { classify, SIZE } from './dice-model/infer.js';

const MIN_DIE = 0.7;   // probabilità minima che sia un dado
const MIN_VALUE = 0.6; // probabilità minima del numero letto

/** somma cumulata, per medie di rettangoli in tempo costante */
function integral(g, w, h) {
  const s = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g[y * w + x];
      s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + row;
    }
  }
  return s;
}

/** componenti connesse dei pixel a 1; scarta subito le troppo piccole o grandi */
function components(mask, w, h, minArea, maxSide, stack, visit) {
  const out = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    let top = 0, area = 0, sx = 0, sy = 0;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    stack[top++] = start;
    mask[start] = 0;
    while (top) {
      const p = stack[--top];
      const x = p % w, y = (p - x) / w;
      if (visit) visit[area] = p;
      area++; sx += x; sy += y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && mask[p - 1]) { mask[p - 1] = 0; stack[top++] = p - 1; }
      if (x < w - 1 && mask[p + 1]) { mask[p + 1] = 0; stack[top++] = p + 1; }
      if (y > 0 && mask[p - w]) { mask[p - w] = 0; stack[top++] = p - w; }
      if (y < h - 1 && mask[p + w]) { mask[p + w] = 0; stack[top++] = p + w; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (area < minArea || bw > maxSide || bh > maxSide) continue;
    out.push({ area, x0, y0, x1: x1 + 1, y1: y1 + 1, w: bw, h: bh, cx: sx / area, cy: sy / area });
  }
  return out;
}

/** quanti "buchi" grandi come puntini ci sono dentro la macchia */
function countHoles(body, thr, light, g, w) {
  const { x0, y0, w: bw, h: bh } = body;
  const m = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const v = g[(y0 + y) * w + x0 + x];
      m[y * bw + x] = (light ? v > thr : v < thr) ? 0 : 1;
    }
  }
  const box = bw * bh;
  return components(m, bw, bh, Math.max(3, box * 0.002), 1e9, new Int32Array(box))
    .filter((c) => c.x0 > 0 && c.y0 > 0 && c.x1 < bw && c.y1 < bh && c.area < box * 0.14).length;
}

/** candidati 1: corpo del dado che si stacca dal fondo */
function bodyCandidates(g, w, h) {
  const out = [];
  const mask = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const maxSide = Math.min(w, h) * 0.5;
  const tries = [[1, 70], [1, 95], [1, 120], [1, 145], [1, 170], [1, 195], [1, 220], [0, 45], [0, 75], [0, 105]];
  for (const [light, thr] of tries) {
    for (let i = 0; i < g.length; i++) mask[i] = (light ? g[i] > thr : g[i] < thr) ? 1 : 0;
    for (const c of components(mask, w, h, 200, maxSide, stack)) {
      const ratio = c.w / c.h;
      if (c.w < 18 || c.h < 18 || ratio < 0.55 || ratio > 1.8 || c.area < c.w * c.h * 0.45) continue;
      if (!countHoles(c, thr, light, g, w)) continue;
      out.push({ cx: (c.x0 + c.x1) / 2, cy: (c.y0 + c.y1) / 2, side: Math.max(c.w, c.h) });
    }
  }
  return out;
}

/** candidati 2: gruppi di puntini (serve quando il dado si confonde col fondo) */
function pipCandidates(g, sum, w, h) {
  const r = Math.max(8, Math.round(Math.min(w, h) / 60));
  const stack = new Int32Array(w * h);
  const mask = new Uint8Array(w * h);
  const pips = [];
  for (const dir of [1, -1]) {
    for (let y = 0; y < h; y++) {
      const ya = Math.max(0, y - r), yb = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const xa = Math.max(0, x - r), xb = Math.min(w, x + r + 1);
        const mean = (sum[yb * (w + 1) + xb] - sum[ya * (w + 1) + xb] - sum[yb * (w + 1) + xa] + sum[ya * (w + 1) + xa])
          / ((yb - ya) * (xb - xa));
        mask[y * w + x] = dir * (mean - g[y * w + x]) > 35 ? 1 : 0;
      }
    }
    for (const c of components(mask, w, h, 6, r * 2, stack)) {
      if (c.w < 3 || c.h < 2 || c.w > c.h * 3 || c.h > c.w * 3 || c.area < c.w * c.h * 0.55) continue;
      pips.push({ ...c, d: Math.max(c.w, c.h), dir });
    }
  }
  const out = [];
  const used = new Set();
  for (let i = 0; i < pips.length && out.length < 120; i++) {
    if (used.has(i)) continue;
    const group = [i];
    used.add(i);
    for (let k = 0; k < group.length && group.length < 16; k++) {
      const a = pips[group[k]];
      pips.forEach((b, j) => {
        if (used.has(j) || b.dir !== a.dir || b.d > a.d * 1.9 || a.d > b.d * 1.9) return;
        if (Math.hypot(a.cx - b.cx, a.cy - b.cy) < Math.max(a.d, b.d) * 2.6) { group.push(j); used.add(j); }
      });
    }
    if (group.length < 2 || group.length > 15) continue;
    const xs = group.map((j) => pips[j].cx), ys = group.map((j) => pips[j].cy);
    const d = group.reduce((s, j) => s + pips[j].d, 0) / group.length;
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + d;
    out.push({ cx, cy, side: Math.max(span * 1.5, d * 4.5), pips: group.length });
  }
  return out;
}

/** ritaglio quadrato portato a SIZE×SIZE e normalizzato come in addestramento */
function crop(sum, w, h, cx, cy, side) {
  const out = new Float32Array(SIZE * SIZE);
  const step = side / SIZE;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  let mean = 0;
  for (let y = 0; y < SIZE; y++) {
    const ya = clamp(Math.floor(cy - side / 2 + y * step), h - 1);
    const yb = clamp(Math.ceil(cy - side / 2 + (y + 1) * step), h) || 1;
    for (let x = 0; x < SIZE; x++) {
      const xa = clamp(Math.floor(cx - side / 2 + x * step), w - 1);
      const xb = clamp(Math.ceil(cx - side / 2 + (x + 1) * step), w) || 1;
      const v = (sum[yb * (w + 1) + xb] - sum[ya * (w + 1) + xb] - sum[yb * (w + 1) + xa] + sum[ya * (w + 1) + xa])
        / ((yb - ya) * (xb - xa));
      out[y * SIZE + x] = v;
      mean += v;
    }
  }
  mean /= out.length;
  let sq = 0;
  for (const v of out) sq += (v - mean) * (v - mean);
  const dev = Math.max(8, Math.sqrt(sq / out.length));
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mean) / dev;
  return out;
}

const overlap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) < Math.max(a.side, b.side) * 0.5;

/** valuta i candidati e tiene, per ogni punto dell'immagine, il più convincente */
function judge(sum, w, h, cands, places) {
  // la stessa zona trovata con soglie diverse si valuta una volta sola
  const unique = [];
  for (const c of cands) {
    if (!unique.some((d) => Math.hypot(c.cx - d.cx, c.cy - d.cy) < d.side * 0.15 && Math.abs(c.side - d.side) < d.side * 0.2)) unique.push(c);
  }
  const hits = [...places];
  for (const c of unique.slice(0, 60)) {
    const p = classify(crop(sum, w, h, c.cx, c.cy, c.side * 1.2));
    if (1 - p[6] >= MIN_DIE) hits.push({ ...c, score: 1 - p[6] });
  }
  hits.sort((a, b) => b.score - a.score);
  const best = [];
  for (const hit of hits) if (!best.some((p) => overlap(p, hit))) best.push(hit);
  return best;
}

/** media di più ritagli leggermente spostati e ingranditi */
function read(sum, w, h, c) {
  const avg = new Float32Array(7);
  const views = [[0, 0, 1.2], [0, 0, 1.0], [0, 0, 1.08], [0, 0, 1.32], [0.05, 0.03, 1.2], [-0.05, -0.03, 1.2]];
  for (const [dx, dy, k] of views) {
    const p = classify(crop(sum, w, h, c.cx + dx * c.side, c.cy + dy * c.side, c.side * k));
    for (let i = 0; i < 7; i++) avg[i] += p[i] / views.length;
  }
  let best = 0;
  for (let i = 1; i < 6; i++) if (avg[i] > avg[best]) best = i;
  if (1 - avg[6] < MIN_DIE || avg[best] < MIN_VALUE) return null;
  return {
    value: best + 1, conf: avg[best], cx: c.cx, cy: c.cy, side: c.side,
    x0: c.cx - c.side / 2, y0: c.cy - c.side / 2, x1: c.cx + c.side / 2, y1: c.cy + c.side / 2,
  };
}

/** i due dadi da usare: simili tra loro, grandi (vicini) e verso il centro del riquadro */
function choose(dice, w, h) {
  const weight = (d) => d.side * (1 - 0.6 * Math.hypot(d.cx - w / 2, d.cy - h / 2) / Math.hypot(w / 2, h / 2));
  let best = null;
  for (let i = 0; i < dice.length - 1; i++) {
    for (let j = i + 1; j < dice.length; j++) {
      const ratio = dice[i].side / dice[j].side;
      if (ratio > 1.6 || ratio < 1 / 1.6) continue;
      const score = weight(dice[i]) + weight(dice[j]);
      if (!best || score > best.score) best = { score, pair: [dice[i], dice[j]] };
    }
  }
  return best && best.pair.sort((a, b) => a.cx - b.cx);
}

/**
 * @param gray Uint8Array w*h
 * @returns due dadi [sinistra, destra] oppure null
 */
export function findDice(gray, w, h) {
  const sum = integral(gray, w, h);
  let places = judge(sum, w, h, bodyCandidates(gray, w, h), []);
  // i gruppi di puntini si guardano solo se i corpi non bastano
  if (places.length < 2) places = judge(sum, w, h, pipCandidates(gray, sum, w, h), places);
  places.sort((a, b) => b.side - a.side);
  return choose(places.slice(0, 12).map((c) => read(sum, w, h, c)).filter(Boolean), w, h);
}
