/**
 * DieNetV2 — inference pure JS
 * Input 48×48 grayscale → classi 1..6
 * Supporta BatchNorm (inferenza con running stats).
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

export function modelInputSize() {
  return (WEIGHTS && WEIGHTS.input && WEIGHTS.input[1]) || 48;
}

function zeros(...shape) {
  const n = shape.reduce((a, b) => a * b, 1);
  return { data: new Float32Array(n), shape };
}

function reluInPlace(t) {
  const d = t.data;
  for (let i = 0; i < d.length; i++) if (d[i] < 0) d[i] = 0;
  return t;
}

function conv2d(input, weight, bias) {
  const [, , h, w] = input.shape;
  const outC = weight.length;
  const inC = weight[0].length;
  const out = zeros(1, outC, h, w);
  for (let oc = 0; oc < outC; oc++) {
    const woc = weight[oc];
    const b = bias[oc];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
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
              sum += input.data[(ic * h + iy) * w + ix] * row[kx];
            }
          }
        }
        out.data[(oc * h + y) * w + x] = sum;
      }
    }
  }
  return out;
}

function batchNorm2d(input, weight, bias, mean, var_, eps = 1e-5) {
  const [, c, h, w] = input.shape;
  const out = zeros(1, c, h, w);
  for (let ch = 0; ch < c; ch++) {
    const inv = 1 / Math.sqrt(var_[ch] + eps);
    const g = weight[ch];
    const b = bias[ch];
    const m = mean[ch];
    const scale = g * inv;
    const shift = b - m * scale;
    const off = ch * h * w;
    for (let i = 0; i < h * w; i++) {
      out.data[off + i] = input.data[off + i] * scale + shift;
    }
  }
  return out;
}

function maxPool2(input) {
  const [, c, h, w] = input.shape;
  const oH = h >> 1, oW = w >> 1;
  const out = zeros(1, c, oH, oW);
  for (let ch = 0; ch < c; ch++) {
    for (let y = 0; y < oH; y++) {
      for (let x = 0; x < oW; x++) {
        let m = -1e9;
        for (let ky = 0; ky < 2; ky++) {
          for (let kx = 0; kx < 2; kx++) {
            const v = input.data[(ch * h + y * 2 + ky) * w + (x * 2 + kx)];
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
  const p = new Float32Array(logits.data.length);
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    p[i] = Math.exp(logits.data[i] - m);
    sum += p[i];
  }
  for (let i = 0; i < p.length; i++) p[i] /= sum;
  return p;
}

function forwardV2(gray, W) {
  let x = { data: Float32Array.from(gray), shape: [1, 1, 48, 48] };
  x = conv2d(x, W['conv1.weight'], W['conv1.bias']);
  x = batchNorm2d(x, W['bn1.weight'], W['bn1.bias'], W['bn1.running_mean'], W['bn1.running_var']);
  x = reluInPlace(x);
  x = maxPool2(x);

  x = conv2d(x, W['conv2.weight'], W['conv2.bias']);
  x = batchNorm2d(x, W['bn2.weight'], W['bn2.bias'], W['bn2.running_mean'], W['bn2.running_var']);
  x = reluInPlace(x);
  x = maxPool2(x);

  x = conv2d(x, W['conv3.weight'], W['conv3.bias']);
  x = batchNorm2d(x, W['bn3.weight'], W['bn3.bias'], W['bn3.running_mean'], W['bn3.running_var']);
  x = reluInPlace(x);
  x = maxPool2(x);

  const flat = zeros(48 * 6 * 6);
  flat.data.set(x.data);
  let h = linear(flat, W['fc1.weight'], W['fc1.bias']);
  reluInPlace(h);
  const logits = linear(h, W['fc2.weight'], W['fc2.bias']);
  return softmax(logits);
}

function forwardV1(gray, W) {
  let x = { data: Float32Array.from(gray), shape: [1, 1, 32, 32] };
  x = reluInPlace(conv2d(x, W['conv1.weight'], W['conv1.bias']));
  x = maxPool2(x);
  x = reluInPlace(conv2d(x, W['conv2.weight'], W['conv2.bias']));
  x = maxPool2(x);
  const flat = zeros(x.data.length);
  flat.data.set(x.data);
  let h = reluInPlace(linear(flat, W['fc1.weight'], W['fc1.bias']));
  const logits = linear(h, W['fc2.weight'], W['fc2.bias']);
  return softmax(logits);
}

/** Contrast stretch + mild gamma — aiuta dadi reali sotto luci diverse */
export function normalizeGray(gray) {
  let min = 1, max = 0;
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = Math.max(1e-3, max - min);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    let x = (gray[i] - min) / span;
    // gamma leggera
    x = Math.pow(x, 0.9);
    out[i] = x;
  }
  return out;
}

export function predictDieGray(gray) {
  if (!WEIGHTS) throw new Error('model not loaded');
  const W = WEIGHTS.weights;
  const arch = WEIGHTS.arch || 'TinyDieNet';
  const g = normalizeGray(gray);
  const probs = arch === 'DieNetV2' ? forwardV2(g, W) : forwardV1(g, W);
  let best = 0;
  for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
  return { value: best + 1, confidence: probs[best], probs: Array.from(probs) };
}

export function cropToGray32(imageData, x0, y0, x1, y1) {
  return cropToGray(imageData, x0, y0, x1, y1, modelInputSize());
}

export function cropToGray(imageData, x0, y0, x1, y1, size = 48) {
  const { width, height, data } = imageData;
  const gray = new Float32Array(size * size);
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.min(width - 1, Math.floor(x0 + ((x + 0.5) / size) * bw));
      const sy = Math.min(height - 1, Math.floor(y0 + ((y + 0.5) / size) * bh));
      const i = (sy * width + sx) * 4;
      gray[y * size + x] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    }
  }
  return gray;
}
