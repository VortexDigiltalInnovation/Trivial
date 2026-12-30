/**
 * Logica pura del tabellone Trivial Pursuit (42 caselle).
 * Nessuna dipendenza DOM — il rendering resta in UI.
 */
import { CATS, BOARD_SIZE } from '../constants.js';

/**
 * Costruisce le posizioni del percorso esterno.
 * @returns {Array<{idx:number, catKey:string, kind:string, isHq:boolean, angle:number, x:number, y:number}>}
 */
export function buildBoardPositions() {
  const order = CATS.map((c) => c.key);
  const positions = [];
  for (let i = 0; i < BOARD_SIZE; i++) {
    const catKey = order[i % order.length];
    const angle = (i / BOARD_SIZE) * Math.PI * 2 - Math.PI / 2;
    const r = 118;
    let kind = 'normal';
    if (i % 7 === 0) kind = 'hq'; // Sede di Categoria → spicchio
    else if (i % 14 === 3) kind = 'rollagain'; // Tira Ancora
    else if (i % 11 === 4) kind = 'trap';
    else if (i % 13 === 6) kind = 'boost';
    else if ([8, 18, 25, 30, 39].includes(i)) kind = 'wild'; // Jolly
    else if ([5, 12, 23, 33, 40].includes(i)) kind = 'split'; // Divisa

    positions.push({
      idx: i,
      catKey,
      kind,
      isHq: kind === 'hq',
      angle,
      x: 160 + Math.cos(angle) * r,
      y: 160 + Math.sin(angle) * r,
    });
  }
  return positions;
}

/** Conversione posizione angolare → percentuali CSS sul contenitore */
export function boardSpaceToPercent(pos) {
  // convert svg coords to % of board container (viewBox 320×320)
  return { left: (pos.x / 320) * 100, top: (pos.y / 320) * 100 };
}

/** Avanzamento con wrap */
export function nextBoardPos(current, steps) {
  return ((current || 0) + steps) % BOARD_SIZE;
}

/** Indici delle Sedi di Categoria */
export function hqIndices() {
  return Array.from({ length: 6 }, (_, i) => i * 7);
}

/** True se la casella è una Sede */
export function isHq(pos) {
  return (pos % BOARD_SIZE) % 7 === 0;
}

/**
 * Categorie ancora mancanti per il giocatore (spicchi non conquistati).
 * @param {Set<string>} earned
 */
export function missingCategories(earned) {
  return CATS.filter((c) => !earned.has(c.key)).map((c) => c.key);
}
