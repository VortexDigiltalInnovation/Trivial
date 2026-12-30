/**
 * Audio sintetico (Web Audio API) + haptic.
 * Nessuna dipendenza esterna.
 */

let audioCtx = null;
let soundOn = true;

export function setSoundEnabled(on) {
  soundOn = !!on;
}

export function isSoundEnabled() {
  return soundOn;
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

export function beep(freq, dur, type = 'sine', vol = 0.12) {
  if (!soundOn) return;
  try {
    const ctx = ensureAudio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch (_) {}
}

export function sfxCorrect() {
  beep(523, 0.06);
  setTimeout(() => beep(659, 0.06), 60);
  setTimeout(() => beep(784, 0.08), 120);
  setTimeout(() => beep(1046, 0.12, 'triangle', 0.1), 180);
}

export function sfxWrong() {
  beep(200, 0.12, 'sawtooth', 0.06);
  setTimeout(() => beep(140, 0.2, 'sawtooth', 0.07), 100);
}

export function sfxSpin() {
  for (let i = 0; i < 6; i++) {
    setTimeout(() => beep(180 + i * 50, 0.04, 'square', 0.04), i * 70);
  }
  setTimeout(() => beep(520, 0.1, 'triangle', 0.08), 450);
}

/** Lancio dadi: rattling + impatto */
export function sfxDice() {
  if (!soundOn) return;
  for (let i = 0; i < 10; i++) {
    const f = 120 + Math.random() * 280;
    setTimeout(() => beep(f, 0.035, 'square', 0.035 + Math.random() * 0.02), i * 55);
    setTimeout(() => beep(f * 1.4, 0.02, 'triangle', 0.025), i * 55 + 20);
  }
  setTimeout(() => beep(90, 0.12, 'sine', 0.05), 40);
}

export function sfxDiceLand(value) {
  if (!soundOn) return;
  beep(80, 0.08, 'sine', 0.1);
  setTimeout(() => beep(160, 0.06, 'triangle', 0.08), 40);
  setTimeout(() => beep(280 + value * 40, 0.1, 'square', 0.05), 90);
  setTimeout(() => beep(420 + value * 30, 0.12, 'triangle', 0.06), 150);
}

/** "toc" di legno: fruscio filtrato + corpo grave */
function knock(freq, vol) {
  if (!soundOn) return;
  try {
    const ctx = ensureAudio();
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const n = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const ng = ctx.createGain();
    n.buffer = buf;
    f.type = 'bandpass';
    f.frequency.value = freq * 3;
    f.Q.value = 2;
    ng.gain.value = vol * 2;
    n.connect(f);
    f.connect(ng);
    ng.connect(ctx.destination);
    n.start(t);

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + 0.09);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.1);
  } catch (_) {}
}

export function sfxBoardStep(step = 1, last = false) {
  setTimeout(() => {
    knock((last ? 240 : 300) + (last ? 0 : step * 22), last ? 0.3 : 0.18);
    if (last) haptic(25);
  }, 220);
}

export function sfxHqLand() {
  beep(440, 0.08, 'sine', 0.07);
  setTimeout(() => beep(660, 0.1, 'triangle', 0.08), 70);
  setTimeout(() => beep(880, 0.14, 'sine', 0.06), 150);
}

export function sfxWin() {
  [523, 659, 784, 1046, 1318].forEach((f, i) =>
    setTimeout(() => beep(f, 0.15, 'triangle', 0.1), i * 100)
  );
  setTimeout(() => beep(1568, 0.25, 'sine', 0.08), 550);
}

export function sfxPower() {
  beep(880, 0.06);
  setTimeout(() => beep(1100, 0.08), 60);
}

export function haptic(ms = 12) {
  try {
    navigator.vibrate && navigator.vibrate(ms);
  } catch (_) {}
}

/** Inizializza il contesto audio al primo gesto utente */
export function unlockAudio() {
  try {
    ensureAudio();
  } catch (_) {}
}
