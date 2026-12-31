/**
 * Logica pura del tabellone Trivial Pursuit (42 caselle).
 * Nessuna dipendenza DOM — il rendering resta in UI.
 */
import { CATS, BOARD_SIZE } from '../constants.js';

// Sequenza letta dal tabellone dipinto (img/board-wow.webp), in senso orario dall'alto.
// Lettera = categoria: G Geografia, T Storia, C Scienza, A Arte, S Sport, I Intrattenimento.
// Suffisso = tipo: h sede, r tira ancora, t trappola, b boost, w jolly, p divisa.
const LAYOUT = (
  'T C Ar St Ip Gb Th Cw A S I Gp T Ch At S Ir Gw Tb C ' +
  'Ah S Ip G Tw Ct A Sh I Gw Tr Cb Ap S Ih G Tt C Aw Sp I Gh'
).split(' ');
const CAT_CODE = { G: 'Geografia', T: 'Storia', C: 'Scienza', A: 'Arte', S: 'Sport', I: 'Intrattenimento' };
const KIND_CODE = { h: 'hq', r: 'rollagain', t: 'trap', b: 'boost', w: 'wild', p: 'split' };
const ANGLE_OFFSET = (1.5 * Math.PI) / 180;

/**
 * Costruisce le posizioni del percorso esterno.
 * @returns {Array<{idx:number, catKey:string, kind:string, isHq:boolean, angle:number, x:number, y:number}>}
 */
export function buildBoardPositions() {
  return LAYOUT.map((code, i) => {
    const angle = (i / BOARD_SIZE) * Math.PI * 2 - Math.PI / 2 + ANGLE_OFFSET;
    const kind = KIND_CODE[code[1]] || 'normal';
    return {
      idx: i,
      catKey: CAT_CODE[code[0]],
      kind,
      isHq: kind === 'hq',
      angle,
      x: 160 + Math.cos(angle) * 118,
      y: 160 + Math.sin(angle) * 118,
    };
  });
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
  return Array.from({ length: 6 }, (_, i) => i * 7 + 6);
}

/** True se la casella è una Sede */
export function isHq(pos) {
  return (pos % BOARD_SIZE) % 7 === 6;
}

/**
 * Categorie ancora mancanti per il giocatore (spicchi non conquistati).
 * @param {Set<string>} earned
 */
export function missingCategories(earned) {
  return CATS.filter((c) => !earned.has(c.key)).map((c) => c.key);
}
