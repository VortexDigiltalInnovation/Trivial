/**
 * TinyDieNet — inference pure JS (CNN 32×32 → 1..6)
 * Pesi da weights.json generati con PyTorch.
 */

let WEIGHTS = null;
let loading = null;

export async function loadDiceModel(url = './src/game/dice-model/weights.json') {
  if (WEIGHTS) return WEIGHTS;
  if (loading) return loading;
  loading = (async () => {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error('weights ' + res.status);
    WEIGHTS = await res.json();
    return WEIGHTS;
  })();
  return loading;
}

export function isModelReady() {
  return !!WEIGHTS;
}

/* —— tensor helpers (NCHW-like flat arrays) —— */
function zeros(...shape) {
  const n = shape.reduce((a, b) => a * b, 1);
  return { data: new Float32Array(n), shape };
}

function reluInPlace(t) {
  for (let i = 0; i < t.data.length; i++) if (t.data[i] < 0) t.data[i] = 0;
  return t;
}

/** Conv2d 3x3 padding=1, stride=1. weight [out,in,3,3] bias [out] */
function conv2d(input, weight, bias) {
  const [n, cIn, h, w] = input.shape;
  const outC = weight.length;
  const inC = weight[0].length;
  const out = zeros(n, outC, h, w);
  const oH = h, oW = w;
  for (let oc = 0; oc < outC; oc++) {
    const woc = weight[oc];
    const b = bias[oc];
    for (let y = 0; y < oH; y++) {
      for (let x = 0; x < oW; x++) {
        let sum = b;
        for (let ic = 0; ic < inC; ic++) {
          const wic = woc[ic];
          for (let ky = 0; ky < 3; ky++) {
            const iy = y + ky - 1;
            if (iy < 0 || iy >= h) continue;
            const row = wic[ky];
            for (let kx = 0; kx < 3; kx++) {
              const ix = x + kx - 1;
              if (ix < 0 || ix >= w) continue;
              const ii = ((ic * h + iy) * w + ix);
              sum += input.data[ii] * row[kx];
            }
          }
        }
        out.data[(oc * oH + y) * oW + x] = sum;
      }
    }
  }
  return out;
}

/** MaxPool2d 2x2 stride 2 */
function maxPool2(input) {
  const [n, c, h, w] = input.shape;
  const oH = h >> 1, oW = w >> 1;
  const out = zeros(n, c, oH, oW);
  for (let ch = 0; ch < c; ch++) {
    for (let y = 0; y < oH; y++) {
      for (let x = 0; x < oW; x++) {
        let m = -1e9;
        for (let ky = 0; ky < 2; ky++) {
          for (let kx = 0; kx < 2; kx++) {
            const iy = y * 2 + ky, ix = x * 2 + kx;
            const v = input.data[(ch * h + iy) * w + ix];
            if (v > m) m = v;
          }
        }
        out.data[(ch * oH + y) * oW + x] = m;
      }
    }
  }
  return out;
}

function linear(input, weight, bias) {
  // input [N, in], weight [out, in], bias [out]
  const outN = weight.length;
  const inN = weight[0].length;
  const out = zeros(outN);
  for (let o = 0; o < outN; o++) {
    let s = bias[o];
    const row = weight[o];
    for (let i = 0; i < inN; i++) s += input.data[i] * row[i];
    out.data[o] = s;
  }
  return out;
}

function softmax(logits) {
  let m = -1e9;
  for (let i = 0; i < logits.data.length; i++) m = Math.max(m, logits.data[i]);
  let sum = 0;
  const p = new Float32Array(logits.data.length);
  for (let i = 0; i < p.length; i++) {
    p[i] = Math.exp(logits.data[i] - m);
    sum += p[i];
  }
  for (let i = 0; i < p.length; i++) p[i] /= sum;
  return p;
}

/**
 * Predict die face 1-6 from Float32Array length 32*32 grayscale [0,1]
 */
export function predictDieGray(gray32) {
  if (!WEIGHTS) throw new Error('model not loaded');
  const W = WEIGHTS.weights;
  let x = { data: Float32Array.from(gray32), shape: [1, 1, 32, 32] };

  x = reluInPlace(conv2d(x, W['conv1.weight'], W['conv1.bias']));
  x = maxPool2(x); // 12x16x16
  x = reluInPlace(conv2d(x, W['conv2.weight'], W['conv2.bias']));
  x = maxPool2(x); // 24x8x8

  const flat = zeros(24 * 8 * 8);
  flat.data.set(x.data);
  let h = reluInPlace(linear(flat, W['fc1.weight'], W['fc1.bias']));
  const logits = linear(h, W['fc2.weight'], W['fc2.bias']);
  const probs = softmax(logits);
  let best = 0;
  for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
  return { value: best + 1, confidence: probs[best], probs: Array.from(probs) };
}

/** Estrae crop 32x32 grayscale da canvas ImageData regione */
export function cropToGray32(imageData, x0, y0, x1, y1) {
  const { width, height, data } = imageData;
  const gray = new Float32Array(32 * 32);
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const sx = Math.min(width - 1, Math.floor(x0 + ((x + 0.5) / 32) * bw));
      const sy = Math.min(height - 1, Math.floor(y0 + ((y + 0.5) / 32) * bh));
      const i = (sy * width + sx) * 4;
      const g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      gray[y * 32 + x] = g;
    }
  }
  return gray;
}
