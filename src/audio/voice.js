/**
 * Voice: lettura domande con Web Speech API.
 */
let preferredVoice = null;
let voiceGender = localStorage.getItem('sophia_voice_gender') || 'auto';
let enabled = true;
let readingQuestion = false;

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

/** Seleziona il timbro preferito; 'auto' usa la prima voce italiana disponibile. */
export function setVoiceGender(value) {
  voiceGender = ['male', 'female', 'auto'].includes(value) ? value : 'auto';
  try { localStorage.setItem('sophia_voice_gender', voiceGender); } catch (_) {}
  preferredVoice = null;
  pickVoice();
}
export function getVoiceGender() { return voiceGender; }
export function getAvailableVoices() {
  if (!isVoiceSupported()) return [];
  return (window.speechSynthesis.getVoices() || []).filter(v => /^it/i.test(v.lang) || /italian/i.test(v.name));
}

function pickVoice() {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  // Prima voci italiane, poi preferenza di timbro. La classificazione per nome è euristica: i sistemi non espongono sempre il genere della voce.
  const italian = voices.filter((v) => /^it/i.test(v.lang) || /italian/i.test(v.name));
  const pool = italian.length ? italian : voices;
  const femaleHints = /female|donna|woman|femmin|alice|elsa|lucia|chiara|paola|giulia|silvia/i;
  const maleHints = /male|uomo|man|maschil|luca|marco|paolo|giorgio|alessandro/i;
  if (voiceGender === 'female') preferredVoice = pool.find(v => femaleHints.test(v.name)) || pool.find(v => /female/i.test(v.name)) || pool[0];
  else if (voiceGender === 'male') preferredVoice = pool.find(v => maleHints.test(v.name)) || pool.find(v => /male/i.test(v.name)) || pool[0];
  else preferredVoice = pool[0];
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
  // i commenti non dipendono dal pulsante Voce: li zittisce solo il pulsante Suoni
  const muted = opts.comment ? localStorage.getItem('orbita_sound') === 'off' : !enabled;
  if (muted || !isVoiceSupported() || !text) return;
  try {
    // i commenti si mettono in coda, il resto interrompe quello che si sta dicendo
    if (!opts.queue) window.speechSynthesis.cancel();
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
  readingQuestion = true;
}

/** Annunci brevi da presentatore (Piano esperienza §4) */
const CUES = {
  bets: 'Fate le vostre scommesse.',
  twist: 'Colpo di scena.',
  overtakes: 'Sorpasso.',
  diceLock: 'Dadi fermi.',
  wedge: 'Spicchio conquistato.',
  combo: 'Combo!',
  wrong: 'Risposta sbagliata.',
  correct: 'Esatto!',
  yourTurn: 'Tocca a te.',
};

/**
 * Annuncio scenico breve.
 * @param {keyof typeof CUES | string} key
 * @param {{ rate?: number, pitch?: number }} opts
 */
export function announce(key, opts = {}) {
  const text = CUES[key] || String(key || '');
  if (!text) return;
  // un commento interrompe la lettura della domanda, ma non un altro commento
  if (readingQuestion) stopSpeaking();
  readingQuestion = false;
  speak(text, {
    queue: true,
    comment: true,
    rate: opts.rate != null ? opts.rate : 1.08,
    pitch: opts.pitch != null ? opts.pitch : 1.05,
  });
}

export { CUES as ANNOUNCE_CUES };

// Chrome carica le voci in async
if (typeof window !== 'undefined' && isVoiceSupported()) {
  try {
    window.speechSynthesis.onvoiceschanged = () => pickVoice();
    pickVoice();
  } catch (_) {}
}
