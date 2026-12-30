/**
 * Voice: lettura domande con Web Speech API.
 */
let preferredVoice = null;
let enabled = true;

export function isVoiceSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function setVoiceEnabled(on) {
  enabled = !!on;
  if (!enabled) stopSpeaking();
}

export function isVoiceEnabled() {
  return enabled;
}

function pickVoice() {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  // preferisci italiano
  const it = voices.find((v) => /^it/i.test(v.lang)) || voices.find((v) => /italian/i.test(v.name));
  preferredVoice = it || voices[0];
  return preferredVoice;
}

export function stopSpeaking() {
  try {
    if (isVoiceSupported()) window.speechSynthesis.cancel();
  } catch (_) {}
}

/**
 * Legge una domanda (e opzionalmente le opzioni).
 * @param {string} text
 * @param {{ rate?: number, pitch?: number }} opts
 */
export function speak(text, opts = {}) {
  if (!enabled || !isVoiceSupported() || !text) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'it-IT';
    u.rate = opts.rate != null ? opts.rate : 1.02;
    u.pitch = opts.pitch != null ? opts.pitch : 1;
    const v = preferredVoice || pickVoice();
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

export function speakQuestion(q, withOptions = false) {
  if (!q) return;
  let t = q.domanda || '';
  if (withOptions && Array.isArray(q.opzioni)) {
    t += '. Opzioni: ' + q.opzioni.map((o, i) => `${i + 1}: ${o}`).join('. ');
  }
  speak(t);
}

// Chrome carica le voci in async
if (typeof window !== 'undefined' && isVoiceSupported()) {
  try {
    window.speechSynthesis.onvoiceschanged = () => pickVoice();
    pickVoice();
  } catch (_) {}
}
