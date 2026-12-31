/**
 * Audio sintetico (Web Audio API) + haptic.
 * Nessuna dipendenza esterna — tutto generato in tempo reale.
 */

let audioCtx = null;
let soundOn = true;
let masterGain = null;

export function setSoundEnabled(on) {
  soundOn = !!on;
}

export function isSoundEnabled() {
  return soundOn;
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function dest() {
  ensureAudio();
  return masterGain || audioCtx.destination;
}

/** Oscillatore base con envelope */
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
    g.connect(dest());
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  } catch (_) {}
}

/** Rumore filtrato (whoosh / scratch / soft impact) */
function noise(dur, vol = 0.08, type = 'bandpass', freq = 800, q = 1.2) {
  if (!soundOn) return;
  try {
    const ctx = ensureAudio();
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = buf;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest());
    src.start(t);
  } catch (_) {}
}

/** Tocco legno / pedina */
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
    ng.connect(dest());
    n.start(t);

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + 0.09);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g);
    g.connect(dest());
    o.start(t);
    o.stop(t + 0.1);
  } catch (_) {}
}

// ——— Gameplay ———

export function sfxCorrect() {
  beep(523, 0.06, 'sine', 0.1);
  setTimeout(() => beep(659, 0.06, 'sine', 0.1), 55);
  setTimeout(() => beep(784, 0.08, 'triangle', 0.11), 110);
  setTimeout(() => beep(1046, 0.14, 'triangle', 0.12), 170);
  setTimeout(() => noise(0.12, 0.04, 'highpass', 2400, 0.7), 40);
}

export function sfxWrong() {
  noise(0.08, 0.05, 'lowpass', 400, 0.8);
  beep(220, 0.1, 'sawtooth', 0.06);
  setTimeout(() => beep(165, 0.14, 'sawtooth', 0.07), 90);
  setTimeout(() => beep(110, 0.18, 'triangle', 0.05), 180);
}

export function sfxSpin() {
  for (let i = 0; i < 8; i++) {
    setTimeout(() => beep(160 + i * 55, 0.035, 'square', 0.035), i * 55);
  }
  setTimeout(() => {
    noise(0.1, 0.04, 'bandpass', 900, 1);
    beep(620, 0.12, 'triangle', 0.09);
  }, 420);
}

/**
 * Lancio dadi realistico (procedurale):
 * 1) scossa in mano (rattle plastica)
 * 2) cascata di impatti legno/plastica
 * 3) rimbalzi decrescenti fino allo stop
 */
export function sfxDice() {
  if (!soundOn) return;
  try {
    const ctx = ensureAudio();
    const t0 = ctx.currentTime;

    // --- 1. Shake in mano (0–180ms) ---
    for (let i = 0; i < 7; i++) {
      const t = t0 + i * 0.022;
      const f = 280 + Math.random() * 520;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const ftr = ctx.createBiquadFilter();
      o.type = 'square';
      o.frequency.value = f;
      ftr.type = 'bandpass';
      ftr.frequency.value = f * 1.4;
      ftr.Q.value = 3.5;
      g.gain.setValueAtTime(0.028 + Math.random() * 0.02, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(ftr); ftr.connect(g); g.connect(dest());
      o.start(t); o.stop(t + 0.045);
    }
    // soft noise bed for the rattle
    noise(0.16, 0.035, 'highpass', 1800, 0.7);

    // --- 2. Throw + first impacts (180–650ms) ---
    const impacts = [
      { at: 0.18, f: 95,  vol: 0.32, noiseF: 700 },
      { at: 0.28, f: 140, vol: 0.22, noiseF: 900 },
      { at: 0.36, f: 110, vol: 0.18, noiseF: 650 },
      { at: 0.44, f: 165, vol: 0.14, noiseF: 1100 },
      { at: 0.52, f: 125, vol: 0.11, noiseF: 800 },
      { at: 0.60, f: 150, vol: 0.08, noiseF: 950 },
    ];
    impacts.forEach(({ at, f, vol, noiseF }) => {
      setTimeout(() => {
        knock(f, vol);
        noise(0.05, vol * 0.35, 'bandpass', noiseF, 1.8);
        beep(f * 2.2, 0.035, 'triangle', vol * 0.25);
      }, at * 1000);
    });

    // --- 3. Settling wobble (650–950ms) ---
    setTimeout(() => {
      knock(100, 0.1);
      beep(180, 0.08, 'sine', 0.04);
    }, 680);
    setTimeout(() => {
      knock(85, 0.07);
      noise(0.08, 0.025, 'lowpass', 400, 1);
    }, 820);
    setTimeout(() => beep(70, 0.12, 'sine', 0.035), 920);

    haptic(18);
  } catch (_) {}
}

export function sfxDiceLand(value = 3) {
  if (!soundOn) return;
  // Final solid plant on the table
  knock(88, 0.34);
  setTimeout(() => knock(120, 0.14), 40);
  setTimeout(() => {
    noise(0.07, 0.04, 'bandpass', 550, 1.4);
    beep(145, 0.07, 'triangle', 0.07);
  }, 55);
  setTimeout(() => beep(220 + value * 30, 0.1, 'sine', 0.05), 110);
  // slight pitch cue for the face value
  setTimeout(() => beep(320 + value * 40, 0.14, 'triangle', 0.055), 170);
  if (value === 6) {
    setTimeout(() => {
      beep(880, 0.06, 'sine', 0.055);
      setTimeout(() => beep(1175, 0.11, 'triangle', 0.06), 65);
    }, 230);
  }
  haptic(22);
}

export function sfxBoardStep(step = 1, last = false) {
  setTimeout(() => {
    knock((last ? 230 : 290) + (last ? 0 : step * 18), last ? 0.28 : 0.16);
    if (last) haptic(25);
  }, 200);
}

export function sfxHqLand() {
  beep(440, 0.07, 'sine', 0.07);
  setTimeout(() => beep(554, 0.08, 'triangle', 0.08), 60);
  setTimeout(() => beep(659, 0.1, 'sine', 0.07), 130);
  setTimeout(() => beep(880, 0.16, 'triangle', 0.09), 210);
  setTimeout(() => noise(0.15, 0.03, 'highpass', 1800, 0.6), 50);
}

export function sfxWin() {
  if (!soundOn) return;
  // Fanfarina da vittoria: arpeggio brillante + accordi "ottoni" sintetici.
  const melody = [523, 659, 784, 1046, 1318, 1568, 1318, 1568, 1760];
  melody.forEach((f, i) => setTimeout(() => beep(f, i > 5 ? 0.24 : 0.16, 'triangle', 0.11), i * 100));
  [0, 260, 520, 820].forEach((at, i) => setTimeout(() => {
    [196, 247, 294].forEach((f, j) => beep(f * (i === 3 ? 2 : 1), 0.32, 'sawtooth', 0.025));
    noise(0.18, 0.045, 'highpass', 2100, 0.6);
  }, at));
  setTimeout(() => beep(1760, 0.42, 'sine', 0.12), 980);
  setTimeout(() => noise(0.3, 0.06, 'highpass', 2400, 0.5), 120);
}

/** Piccolo crescendo trionfale per jackpot, combo o conquista importante. */
export function sfxTriumph() {
  if (!soundOn) return;
  const notes = [392, 494, 587, 784, 988, 1175, 1568];
  notes.forEach((f, i) => setTimeout(() => beep(f, 0.22, i > 4 ? 'sine' : 'triangle', 0.085), i * 85));
  setTimeout(() => {
    [523, 659, 784, 1046].forEach(f => beep(f, 0.48, 'sawtooth', 0.025));
    noise(0.38, 0.055, 'highpass', 2600, 0.6);
  }, 650);
}

export function sfxPower() {
  noise(0.06, 0.04, 'highpass', 1600, 0.8);
  beep(880, 0.05, 'sine', 0.08);
  setTimeout(() => beep(1175, 0.08, 'triangle', 0.09), 55);
  setTimeout(() => beep(1568, 0.1, 'sine', 0.06), 120);
}

// ——— UI / carte ———

/** Reveal carta (whoosh leggero) */
export function sfxCardReveal() {
  noise(0.18, 0.05, 'bandpass', 1200, 0.9);
  setTimeout(() => beep(520, 0.05, 'triangle', 0.04), 40);
  setTimeout(() => beep(780, 0.06, 'sine', 0.035), 90);
}

/** Flip carta 3D */
export function sfxCardFlip() {
  noise(0.12, 0.055, 'bandpass', 700, 1.1);
  beep(180, 0.08, 'triangle', 0.05);
  setTimeout(() => beep(360, 0.06, 'sine', 0.04), 100);
  setTimeout(() => knock(200, 0.12), 180);
}

/** Click UI leggero */
export function sfxClick() {
  beep(720, 0.025, 'square', 0.04);
  setTimeout(() => beep(480, 0.02, 'triangle', 0.025), 25);
}

/** Tick timer (ultimi secondi) */
export function sfxTick(urgent = false) {
  if (urgent) {
    beep(880, 0.04, 'square', 0.05);
    setTimeout(() => beep(660, 0.03, 'triangle', 0.03), 40);
  } else {
    beep(640, 0.03, 'sine', 0.03);
  }
}

/** Timeout / tempo scaduto */
export function sfxTimeout() {
  noise(0.1, 0.05, 'lowpass', 350, 0.9);
  beep(300, 0.1, 'sawtooth', 0.05);
  setTimeout(() => beep(220, 0.14, 'triangle', 0.06), 90);
  setTimeout(() => beep(160, 0.2, 'sine', 0.05), 200);
}

/** Doppio sul dado */
export function sfxDoubles() {
  beep(660, 0.06, 'sine', 0.08);
  setTimeout(() => beep(880, 0.07, 'triangle', 0.09), 70);
  setTimeout(() => beep(1320, 0.12, 'sine', 0.08), 140);
  setTimeout(() => noise(0.12, 0.04, 'highpass', 2200, 0.6), 50);
}

/** Spicchio conquistato */
export function sfxWedge() {
  [523, 659, 784, 988, 1175].forEach((f, i) =>
    setTimeout(() => beep(f, 0.09, i % 2 ? 'triangle' : 'sine', 0.09), i * 70)
  );
  setTimeout(() => noise(0.2, 0.04, 'highpass', 2500, 0.5), 80);
}

/** Scommessa piazzata */
export function sfxBet() {
  beep(400, 0.05, 'triangle', 0.06);
  setTimeout(() => beep(600, 0.07, 'sine', 0.07), 60);
  setTimeout(() => knock(250, 0.1), 110);
}

/** Toast / notifica leggera */
export function sfxToast() {
  beep(880, 0.04, 'sine', 0.04);
  setTimeout(() => beep(1100, 0.05, 'triangle', 0.035), 45);
}

/** Scelta categoria */
export function sfxPick() {
  noise(0.06, 0.03, 'bandpass', 1000, 1);
  beep(560, 0.05, 'triangle', 0.06);
  setTimeout(() => beep(720, 0.07, 'sine', 0.05), 50);
}

/** Combo / streak */
export function sfxCombo(level = 3) {
  const n = Math.min(6, Math.max(2, level));
  for (let i = 0; i < n; i++) {
    setTimeout(() => beep(500 + i * 120, 0.06, 'triangle', 0.07), i * 55);
  }
  setTimeout(() => noise(0.15, 0.04, 'highpass', 2000, 0.5), 30);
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
