/** Categorie classiche + metadati visuali */
export const CATS = [
  {
    key: 'Geografia',
    short: 'GEO',
    color: '#1f9fd0',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><circle cx="32" cy="32" r="24"/><ellipse cx="32" cy="32" rx="11" ry="24"/><line x1="8" y1="32" x2="56" y2="32"/></svg>',
  },
  {
    key: 'Storia',
    short: 'STO',
    color: '#e8a915',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M12 52h40M16 52V28m16 24V28m16 24V28M10 28l22-16 22 16z"/></svg>',
  },
  {
    key: 'Scienza',
    short: 'SCI',
    color: '#22a86a',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><circle cx="32" cy="32" r="5" fill="#fff"/><ellipse cx="32" cy="32" rx="24" ry="9"/><ellipse cx="32" cy="32" rx="24" ry="9" transform="rotate(60 32 32)"/></svg>',
  },
  {
    key: 'Arte',
    short: 'ART',
    color: '#9447e0',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M32 10c-13 0-22 9-22 20 0 9 7 15 15 15h4c2 0 4 2 4 4 0 4 3 5 7 5 9 0 14-10 14-21C54 19 45 10 32 10z"/></svg>',
  },
  {
    key: 'Sport',
    short: 'SPO',
    color: '#ee7a1c',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M18 14h28v10c0 9-6 15-14 15s-14-6-14-15V14zM32 39v11m-10 0h20"/></svg>',
  },
  {
    key: 'Intrattenimento',
    short: 'INT',
    color: '#e83a74',
    svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><rect x="10" y="18" width="44" height="30" rx="6"/><polygon points="28,25 42,33 28,41" fill="#fff"/></svg>',
  },
];

export const CAT_MAP = Object.fromEntries(CATS.map((c) => [c.key, c]));

/** Tabellone classico Bet You Know It */
export const BOARD_SIZE = 42;
export const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/** Chiavi localStorage (prefisso stabile) */
export const STORAGE_KEYS = {
  customQ: 'orbita_custom_q',
  album: 'orbita_album',
  stats: 'orbita_stats',
  ach: 'orbita_ach',
  sound: 'orbita_sound',
  seen: 'orbita_seen',
  reported: 'orbita_reported',
  bets: 'orbita_bets',
  save: 'orbita_save',
  theme: 'orbita_theme',
  gfxTheme: 'orbita_gfx_theme',
  looks: 'orbita_looks',
  history: 'orbita_history',
};

/** Achievement catalog (allineato ad ACH_DEFS in app) */
export const ACHIEVEMENTS = [
  { id: 'first_card', name: 'Prima carta', desc: 'Sblocca la prima carta', ico: '🃏' },
  { id: 'streak3', name: 'In fiamme', desc: 'Streak di 3 risposte corrette', ico: '🔥' },
  { id: 'streak5', name: 'Inarrestabile', desc: 'Streak di 5', ico: '⚡' },
  { id: 'full_cat', name: 'Spicchi completi', desc: 'Prendi tutti e 6 gli spicchi in una partita', ico: '🌌' },
  { id: 'album10', name: 'Collezionista', desc: '10 carte in album', ico: '📚' },
  { id: 'album50', name: 'Archivista', desc: '50 carte in album', ico: '🏛️' },
  { id: 'album100', name: 'Vault Master', desc: '100 carte in album', ico: '👑' },
  { id: 'power_use', name: 'Tattico', desc: 'Usa un power-up', ico: '🛡️' },
  { id: 'win_game', name: 'Campione', desc: 'Vinci una partita', ico: '🏆' },
  { id: 'custom5', name: 'Autore', desc: 'Crea 5 domande custom', ico: '✍️' },
  { id: 'beat_bot', name: 'Umano 1 - Macchina 0', desc: 'Batti OrbitaBot', ico: '🧠' },
  { id: 'speed_demon', name: 'Speed Demon', desc: 'Vinci una partita a tempo', ico: '⏱️' },
];

export const DIFF_LEVELS = ['bambini', 'ragazzi', 'adulti', 'esperto'];
export const BOT_DIFFS = ['easy', 'medium', 'hard'];
export const GAME_MODES = ['classic', 'timed', 'bot', 'board'];
export const PACKS = ['all', '80s90s', 'cartoni', 'sport'];
