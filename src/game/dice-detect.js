/**
 * Cerca due dadi veri nel fotogramma prima di leggere un numero.
 * Un dado = faccia quasi quadrata, con 1-6 puntini tondi, di misura simile
 * e disposti in modo simmetrico rispetto al centro (vale per tutte le facce).
 */

/** Componenti connesse (4 vicini) dei pixel con mask==val dentro un rettangolo */
function components(mask, w, val, x0, y0, x1, y1, seen) {
  const out = [];
  const stack = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const start = y * w + x;
      if (seen[start] || mask[start] !== val) continue;
      const c = { area: 0, sx: 0, sy: 0, minX: x, maxX: x, minY: y, maxY: y };
      stack.push(start);
      seen[start] = 1;
      while (stack.length) {
        const p = stack.pop();
        const px = p % w;
        const py = (p - px) / w;
        c.area++; c.sx += px; c.sy += py;
        if (px < c.minX) c.minX = px;
        if (px > c.maxX) c.maxX = px;
        if (py < c.minY) c.minY = py;
        if (py > c.maxY) c.maxY = py;
        const push = (q) => {
          if (!seen[q] && mask[q] === val) { seen[q] = 1; stack.push(q); }
        };
        if (px > x0) push(p - 1);
        if (px < x1 - 1) push(p + 1);
        if (py > y0) push(p - w);
        if (py < y1 - 1) push(p + w);
      }
      c.w = c.maxX - c.minX + 1;
      c.h = c.maxY - c.minY + 1;
      c.cx = c.sx / c.area;
      c.cy = c.sy / c.area;
      out.push(c);
    }
  }
  return out;
}

function readFace(mask, w, h, face, seen) {
  const side = Math.max(face.w, face.h);
  if (Math.min(face.w, face.h) < 22 || side > Math.min(w, h) * 0.7) return null;
  if (face.w / face.h > 1.6 || face.h / face.w > 1.6) return null;
  // una faccia tagliata dal bordo non si legge
  if (face.minX <= 0 || face.minY <= 0 || face.maxX >= w - 1 || face.maxY >= h - 1) return null;

  const holes = components(mask, w, 0, face.minX, face.minY, face.maxX + 1, face.maxY + 1, seen)
    .filter((c) => c.minX > face.minX && c.minY > face.minY && c.maxX < face.maxX && c.maxY < face.maxY);
  const size = face.area + holes.reduce((s, c) => s + c.area, 0);
  const fill = size / (face.w * face.h);
  if (fill < 0.45) return null;

  const pips = holes.filter((c) =>
    c.area >= Math.max(5, size * 0.006) && c.area <= size * 0.1 &&
    c.w / c.h < 2 && c.h / c.w < 2 && c.area / (c.w * c.h) > 0.5);
  if (pips.length < 1 || pips.length > 6) return null;

  const areas = pips.map((p) => p.area);
  if (Math.max(...areas) / Math.min(...areas) > 2.8) return null;

  const cx = (face.minX + face.maxX) / 2;
  const cy = (face.minY + face.maxY) / 2;
  const tol = side * 0.14;
  const symmetric = pips.every((p) =>
    pips.some((q) => Math.hypot(2 * cx - p.cx - q.cx, 2 * cy - p.cy - q.cy) < tol));
  if (!symmetric) return null;

  return {
    value: pips.length,
    cx, cy, side,
    x0: face.minX, y0: face.minY, x1: face.maxX + 1, y1: face.maxY + 1,
  };
}

/**
 * @param gray Uint8Array w*h
 * @returns due dadi [sinistra, destra] oppure null
 */
export function findDice(gray, w, h) {
  let sum = 0, sq = 0;
  for (let i = 0; i < gray.length; i++) { sum += gray[i]; sq += gray[i] * gray[i]; }
  const mean = sum / gray.length;
  const dev = Math.sqrt(Math.max(0, sq / gray.length - mean * mean));
  if (dev < 6) return null; // immagine piatta: niente da leggere

  const found = [];
  const mask = new Uint8Array(w * h);
  // dadi chiari con puntini scuri (light=1) e dadi scuri con puntini chiari (light=0)
  for (const light of [1, 0]) {
    for (const k of [-0.5, 0, 0.5, 1, 1.5]) {
      const thr = mean + (light ? k : -k) * dev;
      if (thr <= 5 || thr >= 250) continue;
      for (let i = 0; i < gray.length; i++) mask[i] = (light ? gray[i] > thr : gray[i] < thr) ? 1 : 0;
      const faces = components(mask, w, 1, 0, 0, w, h, new Uint8Array(w * h));
      const seen = new Uint8Array(w * h);
      for (const f of faces) {
        if (f.area < 250) continue;
        const die = readFace(mask, w, h, f, seen);
        if (die) found.push(die);
      }
    }
  }

  // Unisce le letture dello stesso dado fatte con soglie diverse
  const groups = [];
  for (const d of found) {
    const g = groups.find((x) => Math.hypot(x[0].cx - d.cx, x[0].cy - d.cy) < Math.max(x[0].side, d.side) * 0.5);
    if (g) g.push(d); else groups.push([d]);
  }
  const dice = groups.map((g) => {
    const votes = [0, 0, 0, 0, 0, 0, 0];
    g.forEach((d) => votes[d.value]++);
    let best = 1;
    for (let v = 2; v <= 6; v++) if (votes[v] >= votes[best]) best = v;
    return g.filter((d) => d.value === best).sort((a, b) => b.side - a.side)[0];
  }).sort((a, b) => b.side - a.side);

  // Servono due dadi di grandezza simile
  for (let i = 0; i < dice.length - 1; i++) {
    if (dice[i].side / dice[i + 1].side < 1.6) return [dice[i], dice[i + 1]].sort((a, b) => a.cx - b.cx);
  }
  return null;
}
