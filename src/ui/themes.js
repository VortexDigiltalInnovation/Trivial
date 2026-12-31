/**
 * Sophia — Theme manager
 * Palette grafica (theme-*) × modalità chiaro/scuro (.light) sono ortogonali.
 */
import { loadString, saveString } from '../utils/storage.js';

/** @typedef {{ id: string, label: string, title: string, swatch: string, className: string|null, system?: boolean }} ThemeDef */

export const GFX_THEME_KEY = 'orbita_gfx_theme';
export const MODE_KEY = 'orbita_theme'; // 'light' | 'dark'

/** Catalogo temi (single source of truth) */
export const THEMES = /** @type {ThemeDef[]} */ ([
  {
    id: 'default',
    label: 'Sophia',
    title: 'Verde oliva e oro della tradizione',
    swatch: 'linear-gradient(135deg,#0c2117 0%,#1a4a32 45%,#e8b450 100%)',
    className: null,
  },
  {
    id: 'aurora',
    label: 'Aurora',
    title: 'Boreale fredda e cristallina',
    swatch: 'linear-gradient(135deg,#04101f 0%,#0a3d5c 40%,#5eead4 100%)',
    className: 'theme-aurora',
  },
  {
    id: 'sunset',
    label: 'Tramonto',
    title: 'Tramonto mediterraneo',
    swatch: 'linear-gradient(135deg,#1a0810 0%,#7c1d3a 45%,#fbbf24 100%)',
    className: 'theme-sunset',
  },
  {
    id: 'neon',
    label: 'Neon',
    title: 'Arcade cyber notturno',
    swatch: 'linear-gradient(135deg,#050008 0%,#2a0a4a 50%,#f0abfc 100%)',
    className: 'theme-neon',
  },
  {
    id: 'laguna',
    label: 'Laguna',
    title: 'Acque di Venezia e oro antico',
    swatch: 'linear-gradient(135deg,#0a1f24 0%,#0e5c66 45%,#d4a017 100%)',
    className: 'theme-laguna',
  },
  {
    id: 'vesuvio',
    label: 'Vesuvio',
    title: 'Lava, ossidiana e cenere',
    swatch: 'linear-gradient(135deg,#0d0a0a 0%,#3d1212 40%,#f59e0b 100%)',
    className: 'theme-vesuvio',
  },
  {
    id: 'costellazione',
    label: 'Costellazione',
    title: "Cielo notturno e stelle d'oro",
    swatch: 'linear-gradient(135deg,#0b0a1a 0%,#312e81 45%,#fde68a 100%)',
    className: 'theme-costellazione',
  },
  {
    id: 'system',
    label: 'Sistema',
    title: 'Segue il sistema del dispositivo',
    swatch: 'linear-gradient(135deg,#64748b 0%,#1e293b 100%)',
    className: null,
    system: true,
  },
]);

export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

const GFX_CLASS_LIST = THEMES.map((t) => t.className).filter(Boolean);

function syncThemeColorMeta() {
  const bar = getComputedStyle(document.body).getPropertyValue('--bg').trim();
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
}

function prefersDark() {
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

export function getGfxTheme() {
  const id = loadString(GFX_THEME_KEY, 'default') || 'default';
  return THEME_BY_ID[id] ? id : 'default';
}

export function getMode() {
  return loadString(MODE_KEY, 'dark') === 'light' ? 'light' : 'dark';
}

export function isLight() {
  return document.body.classList.contains('light');
}

/**
 * Applica tema grafico + modalità chiaro/scuro.
 * @param {string} [gfxId] id catalogo (default|aurora|…|system)
 * @param {{ mode?: 'light'|'dark' }} [opts]
 */
export function applyTheme(gfxId, opts = {}) {
  const pref = THEME_BY_ID[gfxId] ? gfxId : getGfxTheme();
  saveString(GFX_THEME_KEY, pref);

  // rimuovi solo classi theme-*
  document.body.classList.remove(...GFX_CLASS_LIST);

  let wantLight = opts.mode ? opts.mode === 'light' : getMode() === 'light';

  if (pref === 'system') {
    wantLight = !prefersDark();
    document.body.classList.toggle('light', wantLight);
    // non salva mode: system decide
  } else {
    const def = THEME_BY_ID[pref];
    if (def?.className) document.body.classList.add(def.className);
    document.body.classList.toggle('light', wantLight);
    saveString(MODE_KEY, wantLight ? 'light' : 'dark');
  }

  syncThemeColorMeta();
  highlightActive(pref);
  const st = document.getElementById('settingsThemeToggle');
  if (st) {
    st.textContent = wantLight ? '☀️ Modalità chiara' : '🌙 Modalità scura';
    st.classList.toggle('active', wantLight);
    st.setAttribute('aria-pressed', wantLight ? 'true' : 'false');
  }
  return { gfx: pref, light: wantLight };
}

/** Toggle chiaro/scuro (mantiene il tema grafico) */
export function toggleLight() {
  const next = !isLight();
  saveString(MODE_KEY, next ? 'light' : 'dark');
  // se era system, passa a default/aurora effettivo già in classe
  const gfx = getGfxTheme();
  if (gfx === 'system') {
    // esci da system e tieni solo light toggle
    saveString(GFX_THEME_KEY, 'default');
  }
  return applyTheme(getGfxTheme(), { mode: next ? 'light' : 'dark' });
}

export function setLight(on) {
  saveString(MODE_KEY, on ? 'light' : 'dark');
  const gfx = getGfxTheme() === 'system' ? 'default' : getGfxTheme();
  if (getGfxTheme() === 'system') saveString(GFX_THEME_KEY, 'default');
  return applyTheme(gfx, { mode: on ? 'light' : 'dark' });
}

function highlightActive(pref) {
  document.querySelectorAll('#themeGrid .theme-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === pref);
  });
}

/** Render pulsanti nella griglia (da catalogo) */
export function renderThemeGrid(container) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) return;
  const active = getGfxTheme();
  el.innerHTML = THEMES.map(
    (t) =>
      `<button type="button" class="theme-btn${t.id === active ? ' active' : ''}" data-theme="${t.id}" title="${t.title}">` +
      `<div class="swatch" style="background:${t.swatch}"></div>${t.label}</button>`
  ).join('');
}

/**
 * Bind UI: griglia + toggle chiaro/scuro + system listener
 * @param {{ grid?: string|Element, toggle?: string|Element }} [sels]
 */
export function initThemes(sels = {}) {
  const grid = sels.grid
    ? typeof sels.grid === 'string'
      ? document.querySelector(sels.grid)
      : sels.grid
    : document.getElementById('themeGrid');
  const toggle = sels.toggle
    ? typeof sels.toggle === 'string'
      ? document.querySelector(sels.toggle)
      : sels.toggle
    : document.getElementById('themeToggle');

  if (grid) {
    renderThemeGrid(grid);
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-btn');
      if (!btn?.dataset.theme) return;
      applyTheme(btn.dataset.theme);
    });
  }

  // stato iniziale
  applyTheme(getGfxTheme());

  if (toggle) {
    toggle.addEventListener('click', () => {
      toggleLight();
    });
  }

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getGfxTheme() === 'system') applyTheme('system');
    });
  }
}

export default {
  THEMES,
  applyTheme,
  toggleLight,
  setLight,
  initThemes,
  getGfxTheme,
  getMode,
  renderThemeGrid,
};
