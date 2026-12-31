import { STORAGE_KEYS } from '../constants.js';

/** Lettura sicura da localStorage con fallback */
export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** Scrittura sicura */
export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadString(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

export function saveString(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

/** API tipizzata per le chiavi dell'app */
export const store = {
  getCustomQuestions() {
    return loadJSON(STORAGE_KEYS.customQ, []);
  },
  setCustomQuestions(list) {
    return saveJSON(STORAGE_KEYS.customQ, list);
  },

  getAlbum() {
    return new Set(loadJSON(STORAGE_KEYS.album, []));
  },
  setAlbum(set) {
    return saveJSON(STORAGE_KEYS.album, [...set]);
  },

  getStats() {
    const s = loadJSON(STORAGE_KEYS.stats, { games: 0, correct: 0, wrong: 0, byCat: {} });
    if (!s.byCat) s.byCat = {};
    return s;
  },
  setStats(stats) {
    return saveJSON(STORAGE_KEYS.stats, stats);
  },

  getAchievements() {
    return new Set(loadJSON(STORAGE_KEYS.ach, []));
  },
  setAchievements(set) {
    return saveJSON(STORAGE_KEYS.ach, [...set]);
  },

  isSoundOn() {
    return loadString(STORAGE_KEYS.sound) !== 'off';
  },
  setSoundOn(on) {
    return saveString(STORAGE_KEYS.sound, on ? 'on' : 'off');
  },

  getSeen() {
    return loadJSON(STORAGE_KEYS.seen, {});
  },
  setSeen(map) {
    return saveJSON(STORAGE_KEYS.seen, map);
  },

  getReported() {
    return loadJSON(STORAGE_KEYS.reported, {});
  },
  setReported(map) {
    return saveJSON(STORAGE_KEYS.reported, map);
  },

  areBetsOn() {
    return loadString(STORAGE_KEYS.bets) !== 'off';
  },
  setBetsOn(on) {
    return saveString(STORAGE_KEYS.bets, on ? 'on' : 'off');
  },

  getSave() {
    return loadJSON(STORAGE_KEYS.save, null);
  },
  setSave(data) {
    return saveJSON(STORAGE_KEYS.save, data);
  },
  clearSave() {
    removeKey(STORAGE_KEYS.save);
  },

  /** Modalità chiaro/scuro ('light' | 'dark') */
  getTheme() {
    return loadString(STORAGE_KEYS.theme, 'dark');
  },
  setTheme(theme) {
    return saveString(STORAGE_KEYS.theme, theme);
  },
  /** Id tema grafico (default|aurora|…|system) */
  getGfxTheme() {
    return loadString(STORAGE_KEYS.gfxTheme || 'orbita_gfx_theme', 'default');
  },
  setGfxTheme(id) {
    return saveString(STORAGE_KEYS.gfxTheme || 'orbita_gfx_theme', id);
  },

  getLooks() {
    return loadJSON(STORAGE_KEYS.looks, {});
  },
  setLooks(looks) {
    return saveJSON(STORAGE_KEYS.looks, looks);
  },
};
