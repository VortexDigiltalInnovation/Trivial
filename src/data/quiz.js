/**
 * Caricamento, filtro e selezione domande.
 */
import { CATS } from '../constants.js';
import { store } from '../utils/storage.js';

let baseQuestions = [];
let customQuestions = store.getCustomQuestions();
let seen = store.getSeen();
let seenSeq = Object.values(seen).reduce((m, v) => Math.max(m, typeof v === 'number' ? v : 0), 0);
let reported = store.getReported(); // map id -> true | {domanda, risposta}

/** Chiave stabile per deduplica (gruppo o testo domanda) */
export function seenKey(q) {
  return String(q.gruppo || q.domanda || q.id)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function setBaseQuestions(list) {
  baseQuestions = Array.isArray(list) ? list : [];
}

export function getBaseQuestions() {
  return baseQuestions;
}

export function getCustomQuestions() {
  return customQuestions;
}

export function setCustomQuestions(list) {
  customQuestions = Array.isArray(list) ? list : [];
  store.setCustomQuestions(customQuestions);
}

/* Tutti i mazzi aggiunti (libreria + cartella packs/) entrano in gioco, senza doppioni */
let deckQuestions = [];
let pool = null, poolOf = [];

export function setDeckQuestions(list) {
  deckQuestions = Array.isArray(list) ? list : [];
}

export function allQuestions() {
  const now = [baseQuestions, customQuestions, deckQuestions, baseQuestions.length, customQuestions.length];
  if (pool && now.every((v, i) => v === poolOf[i])) return pool;
  const text = (q) => String(q.domanda || q.id || '').trim().toLowerCase();
  const have = new Set([...baseQuestions, ...customQuestions].map(text));
  const extra = deckQuestions.filter((q) => !have.has(text(q)) && have.add(text(q)));
  poolOf = now;
  pool = [...baseQuestions, ...customQuestions, ...extra];
  return pool;
}

export function isPackMatch(q, pack) {
  if (!pack || pack === 'all') return true;
  const id = (q.id || '').toLowerCase();
  const dom = (q.domanda || '').toLowerCase();

  if (pack === '80s90s') {
    return (
      id.includes('_80_') ||
      id.includes('_90_') ||
      id.includes('80_') ||
      id.includes('90_') ||
      /\b19[89]\d\b|anni\s*'?[89]0|anni\s*'?80|anni\s*'?90/.test(dom)
    );
  }
  if (pack === 'cartoni') {
    return (
      id.includes('cart') ||
      id.includes('csport') ||
      /cartone|cartoon|anime|pokemon|pokémon|dragon ball|naruto|simpson|ghibli|holly e benji|slam dunk|goldrake|topolino|garfield|pikachu|one piece|tartarughe ninja|bugs bunny|tom & jerry|tom e jerry/.test(
        dom + ' ' + id
      )
    );
  }
  if (pack === 'sport') {
    if (q.categoria === 'Sport') return true;
    return (
      id.includes('csport') ||
      id.startsWith('spo_') ||
      /calcio|tennis|basket|mondiali|olimpiadi|champions|formula 1|nuoto|pallavolo|ciclis|boxeur|holly e benji|slam dunk|haikyuu|san siro/.test(
        dom
      )
    );
  }
  // categoria diretta (es. "Geografia") o pack nominato come categoria
  if (CATS.some((c) => c.key === pack)) {
    return q.categoria === pack;
  }
  return true;
}

export function packQuestions(pack = 'all') {
  const all = allQuestions();
  const filtered = all.filter((q) => isPackMatch(q, pack));
  return filtered.length ? filtered : all;
}

export function categoryCounts(pack = 'all') {
  const counts = {};
  CATS.forEach((c) => {
    counts[c.key] = 0;
  });
  packQuestions(pack).forEach((q) => {
    if (counts[q.categoria] != null) counts[q.categoria]++;
    else counts[q.categoria] = 1;
  });
  return counts;
}

export function packCategories(pack = 'all') {
  const qs = packQuestions(pack);
  const keys = new Set(qs.map((q) => q.categoria));
  const list = CATS.filter((c) => keys.has(c.key));
  return list.length ? list : CATS;
}

export function markQuestionUsed(q) {
  seen[seenKey(q)] = ++seenSeq;
  const keys = Object.keys(seen);
  if (keys.length > 4000) {
    const sorted = keys.sort((a, b) => (seen[a] || 0) - (seen[b] || 0));
    sorted.slice(0, 1000).forEach((k) => delete seen[k]);
  }
  store.setSeen(seen);
}

export function getReported() {
  return reported;
}

export function setReportedMap(map) {
  reported = map && typeof map === 'object' ? map : {};
  store.setReported(reported);
}

export function reportQuestion(q) {
  if (!q || !q.id) return;
  if (reported[q.id]) {
    delete reported[q.id];
  } else {
    reported[q.id] = { domanda: q.domanda, risposta: q.risposta_corretta };
  }
  store.setReported(reported);
}

export function isReported(q) {
  if (!q) return false;
  return !!(reported[q.id] || reported[seenKey(q)]);
}

/**
 * Selezione domanda — allineata alla logica storica di app.js
 * @param {string} catKey
 * @param {string} playerDiff - bambini|ragazzi|adulti|esperto|mista
 * @param {{ pack?: string, lockCat?: boolean, activePack?: string }} opts
 */
export function pickQuestion(catKey, playerDiff, opts = {}) {
  const lockCat = opts.lockCat !== false;
  const pack = opts.pack || opts.activePack || 'all';
  const poolBase = packQuestions(pack);
  const diffOk = (q) => playerDiff === 'mista' || q.difficolta === playerDiff;
  const catOk = (q) => !lockCat || !catKey || q.categoria === catKey;

  let pool = poolBase.filter((q) => catOk(q) && diffOk(q));
  if (!pool.length) pool = allQuestions().filter((q) => catOk(q) && diffOk(q));
  if (!pool.length) pool = allQuestions().filter(catOk);
  if (!pool.length) pool = allQuestions();

  const ok = pool.filter((q) => !reported[q.id]);
  if (ok.length) pool = ok;
  else {
    const rest = allQuestions().filter((q) => !reported[q.id] && catOk(q));
    if (rest.length) pool = rest;
  }

  let cand = pool.filter((q) => !seen[seenKey(q)]);
  if (!cand.length) {
    const byAge = [...pool].sort((a, b) => (seen[seenKey(a)] || 0) - (seen[seenKey(b)] || 0));
    cand = byAge.slice(0, Math.ceil(byAge.length / 4) || 1);
  }
  if (!cand.length) return null;
  return cand[Math.floor(Math.random() * cand.length)];
}

/** Carica quiz.json e popola baseQuestions */
export async function loadQuizJson(url = './quiz.json') {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Quiz load failed: ${res.status}`);
  const data = await res.json();
  setBaseQuestions(data);
  return data;
}
