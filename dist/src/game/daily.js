/**
 * Daily Challenge: 10 domande seedate dalla data (UTC).
 * Punteggio e streak salvati in localStorage.
 */
import { loadJSON, saveJSON } from '../utils/storage.js';

const DAILY_KEY = 'orbita_daily';
const DAILY_HISTORY_KEY = 'orbita_daily_history';

export function todayKey(d = new Date()) {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD UTC
}

/** Hash semplice e deterministico */
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Seleziona n domande in modo deterministico dalla data.
 * @param {Array} allQs
 * @param {string} dateKey
 * @param {number} n
 */
export function pickDailyQuestions(allQs, dateKey = todayKey(), n = 10) {
  if (!allQs?.length) return [];
  const seed = hashStr(dateKey + '|sophia-daily');
  // copia indici e shuffle deterministico (LCG)
  const idx = allQs.map((_, i) => i);
  let state = seed || 1;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  // bilancia categorie: prendi le prime n cercando varietà
  const chosen = [];
  const usedCat = {};
  for (const i of idx) {
    if (chosen.length >= n) break;
    const q = allQs[i];
    const c = q.categoria || '?';
    if ((usedCat[c] || 0) >= 3) continue; // max 3 per cat
    usedCat[c] = (usedCat[c] || 0) + 1;
    chosen.push(q);
  }
  // se non bastano, riempi
  for (const i of idx) {
    if (chosen.length >= n) break;
    if (!chosen.includes(allQs[i])) chosen.push(allQs[i]);
  }
  return chosen.slice(0, n);
}

export function getDailyState() {
  return loadJSON(DAILY_KEY, null);
}

export function saveDailyResult(result) {
  const key = todayKey();
  const data = {
    date: key,
    score: result.score,
    total: result.total,
    correct: result.correct,
    ms: result.ms || 0,
    finishedAt: Date.now(),
  };
  saveJSON(DAILY_KEY, data);
  // history
  const hist = loadJSON(DAILY_HISTORY_KEY, []);
  const filtered = hist.filter((h) => h.date !== key);
  filtered.unshift(data);
  saveJSON(DAILY_HISTORY_KEY, filtered.slice(0, 30));
  return data;
}

export function getDailyHistory() {
  return loadJSON(DAILY_HISTORY_KEY, []);
}

export function hasPlayedToday() {
  const s = getDailyState();
  return s && s.date === todayKey();
}
