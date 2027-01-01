/**
 * Pack community: formato condivisibile, validazione, import/export migliorato.
 *
 * Formato pack (.sophia-pack.json):
 * {
 *   "format": "sophia-pack-v1",
 *   "name": "Cinema anni 90",
 *   "author": "Mario",
 *   "version": "1.0",
 *   "description": "...",
 *   "createdAt": "2026-12-30",
 *   "questions": [ ... ]
 * }
 *
 * Compatibile anche con array grezzo di domande (import legacy).
 */
import { loadJSON, saveJSON } from '../utils/storage.js';

const PACKS_KEY = 'orbita_community_packs';
const VALID_CATS = new Set(['Geografia', 'Storia', 'Scienza', 'Arte', 'Sport', 'Intrattenimento']);
const VALID_DIFF = new Set(['bambini', 'ragazzi', 'adulti', 'esperto']);

export function validateQuestion(q, idx = 0) {
  const errors = [];
  if (!q || typeof q !== 'object') return { ok: false, errors: ['non è un oggetto'] };
  const domanda = typeof q.domanda === 'string' ? q.domanda.trim() : '';
  if (domanda.length < 5) errors.push('domanda troppo corta');
  if (domanda.length > 400) errors.push('domanda troppo lunga');
  const opzioni = Array.isArray(q.opzioni)
    ? q.opzioni.map((o) => String(o == null ? '' : o).trim()).filter(Boolean)
    : [];
  if (opzioni.length < 2 || opzioni.length > 6) errors.push('opzioni: da 2 a 6');
  if (new Set(opzioni.map((o) => o.toLowerCase())).size !== opzioni.length) {
    errors.push('opzioni duplicate');
  }
  const risposta = typeof q.risposta_corretta === 'string' ? q.risposta_corretta.trim() : '';
  if (!risposta) errors.push('manca risposta_corretta');
  else if (!opzioni.includes(risposta)) errors.push('risposta_corretta non tra le opzioni');
  let categoria = typeof q.categoria === 'string' ? q.categoria.trim() : 'Geografia';
  if (!VALID_CATS.has(categoria)) categoria = 'Intrattenimento';
  let difficolta = typeof q.difficolta === 'string' ? q.difficolta.trim() : 'adulti';
  if (!VALID_DIFF.has(difficolta)) difficolta = 'adulti';
  if (errors.length) return { ok: false, errors };
  const idRaw = typeof q.id === 'string' ? q.id.trim() : '';
  const spiegazione =
    typeof q.spiegazione === 'string' && q.spiegazione.trim()
      ? q.spiegazione.trim().slice(0, 500)
      : undefined;
  const out = {
    id: idRaw ? idRaw.slice(0, 80) : `imp_${Date.now()}_${idx}`,
    categoria,
    difficolta,
    domanda,
    opzioni,
    risposta_corretta: risposta,
  };
  if (spiegazione) out.spiegazione = spiegazione;
  if (q.gruppo) out.gruppo = String(q.gruppo).slice(0, 64);
  return { ok: true, q: out };
}

/** Parse input: array o pack object */
export function parsePackInput(parsed) {
  if (Array.isArray(parsed)) {
    return {
      format: 'legacy-array',
      name: 'Import senza nome',
      author: '',
      version: '1',
      description: '',
      questions: parsed,
    };
  }
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.questions)) {
    return {
      format: parsed.format || 'sophia-pack-v1',
      name: String(parsed.name || 'Pack importato').slice(0, 80),
      author: String(parsed.author || '').slice(0, 60),
      version: String(parsed.version || '1').slice(0, 20),
      description: String(parsed.description || '').slice(0, 300),
      createdAt: parsed.createdAt || null,
      questions: parsed.questions,
    };
  }
  throw new Error('JSON non valido: serve un array di domande oppure un pack { name, questions }');
}

/**
 * Valida e normalizza le domande di un pack.
 * @returns {{ pack, mapped, rejected, errors: string[] }}
 */
export function normalizePack(rawParsed) {
  const pack = parsePackInput(rawParsed);
  if (pack.questions.length > 2000) {
    throw new Error('Massimo 2000 domande per pack');
  }
  const mapped = [];
  const errors = [];
  let rejected = 0;
  pack.questions.forEach((raw, i) => {
    const res = validateQuestion(raw, i);
    if (res.ok) mapped.push(res.q);
    else {
      rejected++;
      if (errors.length < 8) {
        errors.push(`#${i + 1}: ${(res.errors || []).join(', ')}`);
      }
    }
  });
  return {
    pack: { ...pack, questions: mapped },
    mapped,
    rejected,
    errors,
  };
}

/** Costruisce un pack esportabile dalle domande custom */
export function buildExportPack({ name, author, description, questions }) {
  return {
    format: 'sophia-pack-v1',
    name: (name || 'Il mio pack').slice(0, 80),
    author: (author || '').slice(0, 60),
    version: '1.0',
    description: (description || '').slice(0, 300),
    createdAt: new Date().toISOString().slice(0, 10),
    questionCount: (questions || []).length,
    questions: questions || [],
  };
}

/** Libreria pack salvati localmente (community locale) */
export function listSavedPacks() {
  return loadJSON(PACKS_KEY, []);
}

export function savePackToLibrary(packMeta) {
  const list = listSavedPacks();
  const id = packMeta.id || `pack_${Date.now()}`;
  const entry = {
    id,
    name: packMeta.name,
    author: packMeta.author || '',
    version: packMeta.version || '1',
    description: packMeta.description || '',
    questionCount: (packMeta.questions || []).length,
    createdAt: packMeta.createdAt || new Date().toISOString().slice(0, 10),
    questions: packMeta.questions || [],
  };
  const idx = list.findIndex((p) => p.id === id || p.name === entry.name);
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  // max 20 pack in libreria
  saveJSON(PACKS_KEY, list.slice(0, 20));
  return entry;
}

export function deletePackFromLibrary(id) {
  const list = listSavedPacks().filter((p) => p.id !== id);
  saveJSON(PACKS_KEY, list);
}

export function getPackFromLibrary(id) {
  return listSavedPacks().find((p) => p.id === id) || null;
}

/**
 * Merge domande in lista custom evitando duplicati (id + testo).
 */
export function mergeQuestions(existing, incoming) {
  const ids = new Set(existing.map((q) => q.id));
  const doms = new Set(existing.map((q) => (q.domanda || '').trim().toLowerCase()));
  const fresh = [];
  let skippedDup = 0;
  for (const q of incoming) {
    const d = (q.domanda || '').trim().toLowerCase();
    if (ids.has(q.id) || doms.has(d)) {
      skippedDup++;
      continue;
    }
    ids.add(q.id);
    doms.add(d);
    fresh.push(q);
  }
  return { merged: [...existing, ...fresh], added: fresh.length, skippedDup };
}

/** Mazzi inclusi nell'app (i nuovi vanno in coda) */
export const OFFICIAL_PACKS = [
  './packs/anni_80_e_90.sophia-pack.json',
  './packs/cartoni_anime.sophia-pack.json',
  './packs/sport.sophia-pack.json',
  './packs/italia.sophia-pack.json',
  './packs/disney_e_pixar.sophia-pack.json',
  './packs/musica_italiana.sophia-pack.json',
  './packs/cucina_e_sapori.sophia-pack.json',
  './packs/animali_e_natura.sophia-pack.json',
  './packs/misteri_e_leggende.sophia-pack.json',
  './packs/cinema.sophia-pack.json',
  './packs/spazio.sophia-pack.json',
  './packs/mitologia.sophia-pack.json',
  './packs/videogiochi.sophia-pack.json',
];
