/**
 * DieTopNet — rete neurale in JavaScript puro.
 * Ingresso: ritaglio 48×48 di un dado intero (media 0, deviazione 1).
 * Uscita: probabilità di 7 classi: faccia in alto 1-6, oppure "non è un dado".
 * Pesi a 16 bit in weights.json.
 */
export const SIZE = 48;
const CHANNELS = [1, 16, 32, 64, 64];

let W = null;
let loading = null;

export function setWeights(json) {
  W = json.tensors.map(({ scale, data }) => {
    const bin = atob(data);
    const out = new Float32Array(bin.length / 2);
    for (let i = 0; i < out.length; i++) {
      const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
      out[i] = (v > 32767 ? v - 65536 : v) * scale;
    }
    return out;
  });
}

export function loadDiceModel(url = './src/game/dice-model/weights.json') {
  if (W) return Promise.resolve();
  loading = loading || fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error('weights ' + res.status);
      return res.json();
    })
    .then(setWeights)
    .catch((e) => { loading = null; throw e; });
  return loading;
}

export const isModelReady = () => !!W;

/** convoluzione 3×3 (bordi a zero) + ReLU + max pooling 2×2; dati in ordine [y][x][canale] */
function block(x, size, ci, co, weight, bias) {
  const conv = new Float32Array(size * size * co);
  for (let y = 0; y < size; y++) {
    for (let px = 0; px < size; px++) {
      const o = (y * size + px) * co;
      for (let ky = 0; ky < 3; ky++) {
        const iy = y + ky - 1;
        if (iy < 0 || iy >= size) continue;
        for (let kx = 0; kx < 3; kx++) {
          const ix = px + kx - 1;
          if (ix < 0 || ix >= size) continue;
          const at = (iy * size + ix) * ci;
          const base = (ky * 3 + kx) * ci;
          for (let c = 0; c < ci; c++) {
            const v = x[at + c];
            if (v === 0) continue;
            const row = (base + c) * co;
            for (let k = 0; k < co; k += 4) {
              conv[o + k] += v * weight[row + k];
              conv[o + k + 1] += v * weight[row + k + 1];
              conv[o + k + 2] += v * weight[row + k + 2];
              conv[o + k + 3] += v * weight[row + k + 3];
            }
          }
        }
      }
    }
  }
  const half = size >> 1;
  const out = new Float32Array(half * half * co);
  for (let y = 0; y < half; y++) {
    for (let px = 0; px < half; px++) {
      for (let k = 0; k < co; k++) {
        const a = ((2 * y) * size + 2 * px) * co + k;
        const m = Math.max(conv[a], conv[a + co], conv[a + size * co], conv[a + size * co + co]) + bias[k];
        out[(y * half + px) * co + k] = m > 0 ? m : 0;
      }
    }
  }
  return out;
}

function dense(x, outN, weight, bias) {
  const out = Float32Array.from(bias);
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v === 0) continue;
    for (let k = 0; k < outN; k++) out[k] += v * weight[i * outN + k];
  }
  return out;
}

export function classify(input) {
  if (!W) throw new Error('model not loaded');
  let x = input;
  let size = SIZE;
  for (let l = 0; l < 4; l++) {
    // il bias si può sommare dopo il max: max(a)+b = max(a+b)
    x = block(x, size, CHANNELS[l], CHANNELS[l + 1], W[2 * l], W[2 * l + 1]);
    size >>= 1;
  }
  const h = dense(x, 128, W[8], W[9]).map((v) => Math.max(0, v));
  const logits = dense(h, 7, W[10], W[11]);
  const top = Math.max(...logits);
  const exp = logits.map((v) => Math.exp(v - top));
  const total = exp.reduce((a, b) => a + b, 0);
  return exp.map((v) => v / total);
}
