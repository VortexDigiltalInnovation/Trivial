/**
 * Rendering SVG del tabellone 2D (nessuna dipendenza di gioco).
 */
import { CATS, CAT_MAP, BOARD_SIZE } from '../constants.js';

/**
 * Genera l'innerHTML SVG del percorso a 42 caselle.
 * @param {Array} boardPositions - da buildBoardPositions()
 * @returns {string}
 */
export function buildBoardSvgHtml(boardPositions) {
  let paths = '';
  paths += `<defs>
        <radialGradient id="tpPlate" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="55%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#020617"/>
        </radialGradient>
        <radialGradient id="tpInner" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#020617"/>
        </radialGradient>
        <filter id="tpGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <linearGradient id="tpRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#92400e" stop-opacity="0.35"/>
        </linearGradient>
      </defs>`;
  paths += `<circle cx="160" cy="160" r="152" fill="url(#tpRim)" opacity="0.9"/>`;
  paths += `<circle cx="160" cy="160" r="148" fill="url(#tpPlate)" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>`;
  paths += `<circle cx="160" cy="160" r="88" fill="url(#tpInner)" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;

  boardPositions.forEach((p, i) => {
    const cat = CAT_MAP[p.catKey] || CATS[0];
    const a0 = p.angle - (Math.PI * 2) / BOARD_SIZE / 2;
    const a1 = p.angle + (Math.PI * 2) / BOARD_SIZE / 2;
    const r0 = 92,
      r1 = 145;
    const x0 = 160 + Math.cos(a0) * r0,
      y0 = 160 + Math.sin(a0) * r0;
    const x1 = 160 + Math.cos(a0) * r1,
      y1 = 160 + Math.sin(a0) * r1;
    const x2 = 160 + Math.cos(a1) * r1,
      y2 = 160 + Math.sin(a1) * r1;
    const x3 = 160 + Math.cos(a1) * r0,
      y3 = 160 + Math.sin(a1) * r0;
    const d = `M${x0},${y0} L${x1},${y1} A${r1},${r1} 0 0 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 0 0 ${x0},${y0} Z`;
    const op =
      p.kind === 'hq'
        ? 0.95
        : p.kind === 'rollagain'
          ? 0.65
          : p.kind === 'trap'
            ? 0.55
            : p.kind === 'boost'
              ? 0.88
              : p.kind === 'wild'
                ? 0.7
                : 0.78;
    const stroke =
      p.kind === 'trap'
        ? '#ef4444'
        : p.kind === 'boost'
          ? '#22c55e'
          : p.kind === 'wild'
            ? '#e879f9'
            : p.kind === 'split'
              ? '#ffffff'
              : p.kind === 'rollagain'
                ? '#22d3ee'
                : 'rgba(0,0,0,0.4)';
    paths += `<path class="tp-space ${p.isHq ? 'hq' : ''} kind-${p.kind}" data-idx="${i}" d="${d}" fill="${cat.color}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${p.kind === 'normal' ? 1.2 : 2}" filter="url(#tpGlow)"/>`;
    const mx = 160 + Math.cos(p.angle) * ((r0 + r1) / 2);
    const my = 160 + Math.sin(p.angle) * ((r0 + r1) / 2);
    if (p.isHq) {
      paths += `<circle cx="${mx}" cy="${my}" r="7" fill="#fde68a" fill-opacity="0.9" stroke="#0f172a" stroke-width="1"/>`;
      paths += `<text x="${mx}" y="${my + 2.5}" text-anchor="middle" font-size="5" font-weight="900" fill="#0f172a">SEDE</text>`;
    } else if (p.kind === 'split' || p.kind === 'wild') {
      paths += `<text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="5.5" font-weight="900" fill="#fff">${p.kind === 'split' ? '1|2' : '★'}</text>`;
    } else if (p.kind === 'rollagain') {
      paths += `<text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="4.5" font-weight="800" fill="#22d3ee">↻</text>`;
    }
  });

  boardPositions.forEach((p) => {
    const ix = 160 + Math.cos(p.angle) * 88;
    const iy = 160 + Math.sin(p.angle) * 88;
    const ox = 160 + Math.cos(p.angle) * 145;
    const oy = 160 + Math.sin(p.angle) * 145;
    paths += `<line x1="${ix}" y1="${iy}" x2="${ox}" y2="${oy}" stroke="rgba(0,0,0,0.18)" stroke-width="0.6"/>`;
  });
  paths += `<circle cx="160" cy="160" r="86" fill="none" stroke="rgba(253,224,71,0.2)" stroke-width="2"/>`;
  return paths;
}

/**
 * HTML legenda categorie.
 * @param {Record<string, number>} counts
 */
export function buildLegendHtml(counts = {}) {
  return CATS.map(
    (c) =>
      `<div class="tp-legend-item"><span class="tp-legend-swatch" style="background:${c.color}"></span>${c.short} <small style="opacity:.75">(${counts[c.key] || 0})</small></div>`
  ).join('');
}

/**
 * HTML pedine 2D sul percorso.
 * @param {Array} players
 * @param {number} currentPlayerIdx
 * @param {Array} boardPositions
 * @param {(pos)=> {left:number,top:number}} spaceToPercent
 */
export function buildTokensHtml(players, currentPlayerIdx, boardPositions, spaceToPercent) {
  if (!players?.length || !boardPositions?.length) return '';
  return players
    .map((p, i) => {
      const idx = (((p.boardPos || 0) % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
      const pos = boardPositions[idx];
      const pct = spaceToPercent(pos);
      const ox = (i - (players.length - 1) / 2) * 3;
      const oy = (i - (players.length - 1) / 2) * 3;
      const active = i === currentPlayerIdx ? 'active' : '';
      const photoClass = p.photo ? ' has-photo' : '';
      const bg = p.photo
        ? `background-image:url(${p.photo});background-size:cover;background-position:center;background-color:${p.color}`
        : `background:${p.color}`;
      return `<div class="tp-token${photoClass} ${active}" data-pi="${i}" style="left:calc(${pct.left}% + ${ox}px);top:calc(${pct.top}% + ${oy}px);${bg}" title="${(p.name || '').replace(/"/g, '')}"></div>`;
    })
    .join('');
}

/**
 * HTML spicchi hub per il giocatore corrente.
 * @param {Set<string>|Array} earned
 */
export function buildHubWedgesHtml(earned) {
  const set = earned instanceof Set ? earned : new Set(earned || []);
  return CATS.map((c) => {
    const on = set.has(c.key) ? 'on' : '';
    return `<span class="${on}" style="background:${c.color};color:${c.color}"></span>`;
  }).join('');
}
