/**
 * Sophia Quiz — entry point (ES module)
 * v12.21 — importa moduli da ./src/
 */
import {
  CATS,
  CAT_MAP,
  BOARD_SIZE,
  DICE_FACES,
  ACHIEVEMENTS as ACH_DEFS,
  STORAGE_KEYS,
} from './src/constants.js';
import * as sfx from './src/audio/sfx.js';
import { store } from './src/utils/storage.js';
import { esc, toast as modToast } from './src/utils/dom.js';
import { detectDevice as detectDeviceMod, applyDeviceClasses, watchDevice } from './src/utils/device.js';
import {
  buildBoardPositions as _buildBoardPositions,
  boardSpaceToPercent as _boardSpaceToPercent,
  nextBoardPos,
  isHq as boardIsHq,
  missingCategories,
} from './src/game/board.js';
import {
  buildBoardSvgHtml,
  buildLegendHtml,
  buildTokensHtml,
  buildHubWedgesHtml,
} from './src/ui/board-svg.js';
import { initThemes, applyTheme, toggleLight } from './src/ui/themes.js';
import {
  loadQuizJson,
  pickQuestion as _pickQuestionFromMod,
  isPackMatch as _isPackMatch,
  packQuestions as _packQuestions,
  categoryCounts as _categoryCounts,
  packCategories as _packCategories,
  markQuestionUsed as _markQuestionUsed,
  seenKey as _seenKey,
  setBaseQuestions as _setBaseQuestions,
  setCustomQuestions as _setCustomQuestions,
  allQuestions as _allQuestions,
  setDeckQuestions,
  getReported as _getReported,
  setReportedMap as _setReportedMap,
  reportQuestion as _reportQuestion,
} from './src/data/quiz.js';
import { serializePlayers } from './src/game/state.js';
import {
  validateQuestion as packValidateQuestion,
  normalizePack,
  buildExportPack,
  listSavedPacks,
  savePackToLibrary,
  deletePackFromLibrary,
  getPackFromLibrary,
  mergeQuestions,
} from './src/data/packs.js';
import {
  adaptiveDifficulty,
  createBotProfile,
  botPickAnswer as smartBotPick,
  botDecideBet,
  estimatePlayerSkill,
} from './src/game/adaptive.js';
import * as diceCam from './src/game/dice-cam.js';
import {
  todayKey,
  pickDailyQuestions,
  getDailyState,
  saveDailyResult,
  hasPlayedToday,
  getDailyHistory,
} from './src/game/daily.js';
import {
  isVoiceSupported,
  speakQuestion,
  stopSpeaking,
  setVoiceEnabled,
  isVoiceEnabled,
  announce,
  comment,
} from './src/audio/voice.js';


// Audio aliases (stesso API del monolite)
const ensureAudio = sfx.unlockAudio;
const beep = sfx.beep;
const sfxCorrect = sfx.sfxCorrect;
const sfxWrong = sfx.sfxWrong;
const sfxSpin = sfx.sfxSpin;
const sfxDice = sfx.sfxDice;
const sfxDiceLand = sfx.sfxDiceLand;
const sfxBoardStep = sfx.sfxBoardStep;
const sfxHqLand = sfx.sfxHqLand;
const sfxWin = sfx.sfxWin;
const sfxTriumph = sfx.sfxTriumph;
const sfxPower = sfx.sfxPower;
const sfxCardReveal = sfx.sfxCardReveal;
const sfxCardFlip = sfx.sfxCardFlip;
const sfxClick = sfx.sfxClick;
const sfxTick = sfx.sfxTick;
const sfxTimeout = sfx.sfxTimeout;
const sfxDoubles = sfx.sfxDoubles;
const sfxWedge = sfx.sfxWedge;
const sfxBet = sfx.sfxBet;
const sfxToast = sfx.sfxToast;
const sfxPick = sfx.sfxPick;
const sfxCombo = sfx.sfxCombo;
const haptic = sfx.haptic;

// ——— Trivial Pursuit board (Bet You Know It) ———
// Outer ring 42 caselle (classic PDF), 6 Sedi di Categoria (HQ) equidistanti, Tira Ancora
let boardPositions = []; // {catKey, isHq, kind, angle, x, y}
let boardWorldMode = ['fantasy','egypt'].includes(localStorage.getItem('sophia_board_world')) ? localStorage.getItem('sophia_board_world') : 'classic';
window.Board3D?.setWorldMode?.(boardWorldMode);
let rollingDice = false;
// Bet You Know It: gettoni scommessa e stato
let betTokens = {};   // playerIdx -> number
let currentBets = {}; // playerIdx -> 'correct' | 'wrong' | null

    function buildBoardPositions() {
      boardPositions = _buildBoardPositions();
      window.Board3D?.setWorldMode?.(boardWorldMode);
    }

    function renderBoardSvg(preferredHost) {
      buildBoardPositions();
      const svg = document.getElementById('tpBoardSvg');
      if (svg) svg.innerHTML = buildBoardSvgHtml(boardPositions);
      window.Board3D?.build(boardPositions, CATS, preferredHost || 'tpBoard');

      const leg = document.getElementById('tpLegend');
      if (leg) {
        leg.innerHTML = buildLegendHtml(categoryCounts(activePack));
      }
    }

    /** Lobby: tabellone 3D vivo dietro i menu (direzione 1 del piano esperienza) */
    function setLobbyAmbient(on) {
      document.body.classList.toggle('lobby-live', !!on);
      if (!on) {
        window.Board3D?.setIdle?.(false);
        return;
      }
      try {
        if (!boardPositions.length) buildBoardPositions();
        window.Board3D?.build(boardPositions, CATS, 'ambientBoard');
        window.Board3D?.attachTo?.('ambientBoard');
        window.Board3D?.setIdle?.(true);
        // pedine demo (usa foto da looks se presenti)
        if (!players.length) {
          const demo = (looks || []).slice(0, 4).map((l, i) => ({
            color: l.color || PLAYER_COLORS[i],
            token: typeof l.token === 'number' ? l.token : i,
            photo: l.photo || null,
            boardPos: (i * 7) % (BOARD_SIZE || 42),
            earned: new Set(),
            name: 'P' + (i + 1)
          }));
          if (!demo.length) {
            for (let i = 0; i < 4; i++) demo.push({
              color: PLAYER_COLORS[i], token: i, photo: null,
              boardPos: (i * 7) % (BOARD_SIZE || 42), earned: new Set(), name: 'P' + (i + 1)
            });
          }
          window.Board3D?.update?.(demo, 0, null);
        }
      } catch (_) {}
    }

    function boardSpaceToPercent(pos) {
      return _boardSpaceToPercent(pos);
    }

    function renderBoardTokens() {
      const box = document.getElementById('tpTokens');
      if (!box || !players.length) return;
      if (!boardPositions.length) buildBoardPositions();
      window.Board3D?.update(players, currentPlayerIdx);
      box.innerHTML = buildTokensHtml(players, currentPlayerIdx, boardPositions, boardSpaceToPercent);
      const cp = players[currentPlayerIdx];
      const hub = document.getElementById('tpHubWedges');
      if (hub && cp) {
        hub.innerHTML = buildHubWedgesHtml(cp.earned);
      }
      document.querySelectorAll('.tp-space').forEach(el => {
        el.classList.toggle('hl', Number(el.dataset.idx) === ((cp && cp.boardPos) || 0) % BOARD_SIZE);
      });
    }

    function setBoardModeUI(on) {
      document.body.classList.toggle('board-mode', !!on);
      const bs = document.getElementById('boardStage');
      const ws = document.getElementById('wheelStage');
      if (bs) bs.classList.toggle('hidden', !on);
      if (ws) ws.classList.toggle('hidden', !!on);
      if (on) {
        setLobbyAmbient(false);
        renderBoardSvg('tpBoard');
        try {
          window.Board3D?.attachTo?.('tpBoard');
          window.Board3D?.setIdle?.(false);
        } catch (_) {}
        renderBoardTokens();
        const cp = players[currentPlayerIdx];
        setDiceEnabled(!(cp && cp.isBot));
        const hint = document.getElementById('boardHint');
        if (hint) {
          hint.textContent = cp ? `Turno di ${cp.name} — tocca i dadi` : 'Tocca i dadi';
        }
      }
    }


    function setDiceEnabled(on) {
      const btn = document.getElementById('rollDiceBtn');
      const area = document.getElementById('diceTapArea');
      const boardHint = document.getElementById('boardHint');
      if (btn) btn.disabled = !on;
      if (area) {
        area.classList.toggle('is-disabled', !on);
        area.setAttribute('aria-disabled', on ? 'false' : 'true');
      }
      if (boardHint) {
        boardHint.textContent = on ? 'Tocca i dadi sul tabellone' : 'Attendi…';
      }
    }


    function diceComment(v1, v2) {
      if (v1 === v2) say('doubles');
      else if (v1 + v2 <= 4) say('lowRoll');
      else if (v1 + v2 >= 10) say('bigRoll');
    }
    async function applyDiceResult(v1, v2) {
      note('roll', { v1, v2 });
      diceComment(v1, v2);
      const d1 = document.getElementById('dice1');
      const d2 = document.getElementById('dice2');
      setDiceFace(d1, v1);
      setDiceFace(d2, v2);
      try { window.Board3D?.roll(v1, v2); } catch (_) {}
      const steps = v1 + v2;
      const doubles = v1 === v2;
      window._lastDoubles = doubles;
      const totalEl = document.getElementById('diceTotal');
      if (totalEl) {
        totalEl.hidden = false;
        totalEl.textContent = doubles ? `${v1}+${v2}=${steps} ✨ DOPPIO!` : `${v1}+${v2}=${steps}`;
      }
      if (doubles) {
        try { sfxDoubles(); } catch (_) {}
        if (typeof showToast === 'function') showToast('✨ Doppio! Turno extra se rispondi bene');
      }
      try { sfxDiceLand(v1); } catch (_) {}
      await movePlayerOnBoard(currentPlayerIdx, steps);
    }

    async function openDiceCamera() {
      if (gameMode !== 'board') {
        if (typeof showToast === 'function') showToast('I dadi reali si usano sul Tabellone');
        return;
      }
      if (rollingDice) return;
      if (players[currentPlayerIdx]?.isBot) {
        if (typeof showToast === 'function') showToast('Turno del bot…');
        return;
      }
      if (!diceCam.isCameraSupported()) {
        if (typeof showToast === 'function') showToast('Fotocamera non supportata su questo dispositivo');
        return;
      }
      const overlay = document.getElementById('diceCamOverlay');
      const video = document.getElementById('diceCamVideo');
      const canvas = document.getElementById('diceCamCanvas');
      const help = document.getElementById('diceCamHelp');
      const result = document.getElementById('diceCamResult');
      const scanBtn = document.getElementById('diceCamScan');
      const confBtn = document.getElementById('diceCamConfirm');
      if (!overlay || !video) return;

      result?.classList.remove('hidden');
      confBtn?.classList.remove('hidden');
      scanBtn?.classList.remove('hidden');
      if (scanBtn) scanBtn.textContent = 'Blocca lettura';
      if (help) help.textContent = 'Lancia i dadi nel riquadro: quando sono fermi, leggo e lancio da solo.';
      document.getElementById('diceLiveBadge')?.classList.remove('frozen');
      overlay.classList.remove('hidden');
      updateDiceCamUI(null, null, 0);

      try {
        try { await diceCam.ensureDiceModel(); } catch (_) {}
        await diceCam.startCamera(video);
        diceCam.startLiveDetect(video, canvas, (r) => {
          window._lastDiceMethod = r.method || 'cnn';
          updateDiceCamUI(r.v1, r.v2, r.confidence, r);
          const l = document.getElementById('diceLiveL');
          const rr = document.getElementById('diceLiveR');
          if (l) l.textContent = r.v1 ?? '—';
          if (rr) rr.textContent = r.v2 ?? '—';
          const badge = document.getElementById('diceLiveBadge');
          if (badge) {
            badge.classList.toggle('frozen', !!r.autoReady || diceCam.isLiveFrozen());
            badge.textContent = r.autoReady ? 'AUTO' : (r.still ? 'STILL' : 'LIVE');
          }
          // Auto-conferma quando i dadi sono fermi e la lettura è stabile
          if (r.autoReady && !window._diceAutoConfirming) {
            window._diceAutoConfirming = true;
            if (typeof showToast === 'function') showToast(`Dadi fermi: ${r.v1}+${r.v2} — lancio…`);
            try { sfxDiceLand(r.v1); } catch (_) {}
            try { diceLockFX(); } catch (_) {}
            setTimeout(async () => {
              try {
                const { v1, v2 } = diceCam.getLastValues();
                closeDiceCamera();
                if (rollingDice || gameMode !== 'board') return;
                setDiceEnabled(false);
                rollingDice = true;
                try {
                  try { sfxDice(); } catch (_) {}
                  await applyDiceResult(v1, v2);
                } catch (err) {
                  console.error(err);
                  setDiceEnabled(true);
                } finally {
                  rollingDice = false;
                }
              } finally {
                window._diceAutoConfirming = false;
              }
            }, 520);
          }
        });
      } catch (err) {
        console.error(err);
        diceCam.stopLiveDetect();
        overlay.classList.add('hidden');
        if (typeof showToast === 'function') {
          showToast('Permesso fotocamera negato o non disponibile');
        }
        return;
      }
    }

    function closeDiceCamera() {
      diceCam.stopLiveDetect();
      diceCam.stopCamera();
      document.getElementById('diceCamOverlay')?.classList.add('hidden');
    }

    function updateDiceCamUI(v1, v2, conf, meta) {
      const el1 = document.getElementById('diceCamV1');
      const el2 = document.getElementById('diceCamV2');
      const tot = document.getElementById('diceCamTotal');
      const confEl = document.getElementById('diceCamConf');
      const ok = v1 != null && v2 != null;
      if (el1) el1.textContent = v1 ?? '?';
      if (el2) el2.textContent = v2 ?? '?';
      if (tot) tot.textContent = ok ? 'Totale: ' + (v1 + v2) : 'Totale: —';
      document.getElementById('diceCamConfirm')?.toggleAttribute('disabled', !ok);
      if (!confEl) return;
      const pct = Math.round((conf || 0) * 100);
      if (!ok) confEl.textContent = 'Non vedo due dadi: inquadrali interi, dall’alto, su un fondo di colore diverso.';
      else if (meta && meta.autoReady) confEl.textContent = `Dadi fermi · ${v1}+${v2} · auto-lancio`;
      else if (diceCam.isLiveFrozen()) confEl.textContent = 'Lettura bloccata: conferma o correggi.';
      else if (meta && meta.still) confEl.textContent = `Fermi… ~${pct}%`;
      else confEl.textContent = 'In movimento: aspetta che i dadi si fermino';
    }

    function wireDiceCameraUI() {
      document.getElementById('diceCamBtn')?.addEventListener('click', () => openDiceCamera());
      document.getElementById('diceCamClose')?.addEventListener('click', () => closeDiceCamera());
      document.getElementById('diceCamSwitch')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const video = document.getElementById('diceCamVideo');
        const help = document.getElementById('diceCamHelp');
        btn.disabled = true;
        try {
          const ok = await diceCam.switchCamera(video);
          if (help) help.textContent = ok
            ? 'Lancia i dadi nel riquadro: quando sono fermi, leggo e lancio da solo.'
            : 'Non trovo un\u2019altra fotocamera su questo dispositivo.';
          const scan = document.getElementById('diceCamScan');
          if (scan) scan.textContent = 'Blocca lettura';
        } catch (_) {
          if (help) help.textContent = 'La fotocamera non risponde: chiudi e riapri la finestra.';
        }
        btn.disabled = false;
      });
      document.getElementById('diceCamScan')?.addEventListener('click', () => {
        const btn = document.getElementById('diceCamScan');
        const badge = document.getElementById('diceLiveBadge');
        const frozen = !diceCam.isLiveFrozen();
        diceCam.setLiveFrozen(frozen);
        if (btn) btn.textContent = frozen ? 'Riprendi LIVE' : 'Blocca lettura';
        badge?.classList.toggle('frozen', frozen);
        try { sfxClick(); } catch (_) {}
        if (frozen && typeof showToast === 'function') showToast('Lettura bloccata — conferma o correggi');
      });
      document.getElementById('diceCamRescan')?.addEventListener('click', () => {
        diceCam.setLiveFrozen(false);
        const btn = document.getElementById('diceCamScan');
        if (btn) btn.textContent = 'Blocca lettura';
        document.getElementById('diceLiveBadge')?.classList.remove('frozen');
        document.getElementById('diceCamResult')?.classList.remove('hidden');
        document.getElementById('diceCamConfirm')?.classList.remove('hidden');
      });
      document.querySelectorAll('.dice-adj').forEach(btn => {
        btn.addEventListener('click', () => {
          const die = Number(btn.dataset.die);
          const dir = Number(btn.dataset.dir);
          let { v1, v2 } = diceCam.getLastValues();
          // Correzione a mano: ferma la lettura, altrimenti verrebbe sovrascritta
          diceCam.setLiveFrozen(true);
          const scan = document.getElementById('diceCamScan');
          if (scan) scan.textContent = 'Riprendi LIVE';
          if (die === 1) v1 = v1 == null ? 1 : Math.min(6, Math.max(1, v1 + dir));
          else v2 = v2 == null ? 1 : Math.min(6, Math.max(1, v2 + dir));
          diceCam.setManualValues(v1, v2);
          const now = diceCam.getLastValues();
          updateDiceCamUI(v1 == null ? null : now.v1, v2 == null ? null : now.v2, 1);
          try { sfxClick(); } catch (_) {}
        });
      });
      document.getElementById('diceCamConfirm')?.addEventListener('click', async () => {
        const { v1, v2 } = diceCam.getLastValues();
        if (v1 == null || v2 == null) return;
        try { diceLockFX(); } catch (_) {}
        try { sfxDiceLand(v1); } catch (_) {}
        await new Promise(r => setTimeout(r, 280));
        closeDiceCamera();
        if (rollingDice || gameMode !== 'board') return;
        setDiceEnabled(false);
        rollingDice = true;
        try {
          try { sfxDice(); } catch (_) {}
          await applyDiceResult(v1, v2);
        } catch (err) {
          console.error(err);
          if (typeof showToast === 'function') showToast('Errore movimento');
          setDiceEnabled(true);
        } finally {
          rollingDice = false;
        }
      });
    }

    async function rollDice() {
      if (mirroring) return window.SophiaMirror?.act({ kind: 'roll' });
      if (gameMode !== 'board') {
        if (typeof showToast === 'function') showToast('I dadi si usano nella modalità Tabellone');
        return;
      }
      if (rollingDice) return;
      if (players[currentPlayerIdx]?.isBot) {
        if (typeof showToast === 'function') showToast('Turno del bot…');
        return;
      }
      if (finaleReady(players[currentPlayerIdx])) return finaleStep();
      setDiceEnabled(false);
      rollingDice = true;
      try {
        const result = await animateDiceRoll();
        window._lastDoubles = result.doubles;
        await movePlayerOnBoard(currentPlayerIdx, result.steps);
      } catch (err) {
        console.error('rollDice', err);
        if (typeof showToast === 'function') showToast('Errore lancio dadi');
        setDiceEnabled(true);
      } finally {
        rollingDice = false;
      }
    }
    // disponibile subito per il tabellone 3D
    window.rollDice = rollDice;
    window.setDiceEnabled = setDiceEnabled;

async function botRollAndPlay() {
      if (gameMode !== 'board') return;
      if (finaleReady(players[currentPlayerIdx])) return finaleStep();
      setDiceEnabled(false);
      rollingDice = true;
      if (typeof showToast === 'function') showToast('🤖 OrbitaBot lancia i dadi…');
      const result = await animateDiceRoll();
      window._lastDoubles = result.doubles;
      await movePlayerOnBoard(currentPlayerIdx, result.steps);
      rollingDice = false;
    }

    function setDiceFace(el, value) {
      if (!el) return;
      const spots = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[value];
      el.classList.remove('rolling');
      el.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${spots.includes(i) ? 'pip' : ''}"></i>`).join('');
      el.setAttribute('aria-label', 'Dado: ' + value);
    }

    async function animateDiceRoll() {
      const d1 = document.getElementById('dice1');
      const d2 = document.getElementById('dice2');
      const v1 = 1 + Math.floor(Math.random() * 6);
      const v2 = 1 + Math.floor(Math.random() * 6);
      [d1, d2].forEach(d => d && d.classList.add('rolling'));
      note('roll', { v1, v2 });
      try { ensureAudio(); } catch (_) {}
      sfxDice();
      try { navigator.vibrate?.(30); } catch (_) {}
      document.getElementById('tpBoard')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await Promise.all([window.Board3D?.roll(v1, v2), new Promise(r => setTimeout(r, 720))]);
      setDiceFace(d1, v1);
      setDiceFace(d2, v2);
      sfxDiceLand(v1);
      try { navigator.vibrate?.([20, 40, 20]); } catch (_) {}
      const steps = v1 + v2; // 2-12
      const doubles = v1 === v2;
      const totalEl = document.getElementById('diceTotal');
      if (totalEl) {
        totalEl.hidden = false;
        totalEl.textContent = doubles ? `${v1}+${v2}=${steps} ✨ DOPPIO!` : `${v1}+${v2}=${steps}`;
        totalEl.style.transform = 'scale(1.15)';
        setTimeout(() => { totalEl.style.transform = ''; }, 350);
      }
      if (doubles) { try { sfxDoubles(); } catch (_) {} if (typeof showToast === 'function') showToast('✨ Doppio! Turno extra se rispondi bene'); }
      diceComment(v1, v2);
      await new Promise(r => setTimeout(r, 480));
      return { steps, v1, v2, doubles };
    }




    // Fermata in sede: non si passa oltre una sede di cui manca lo spicchio
    const HQ_FIRST_ASK = 10, HQ_ASK_AGAIN = 5; // giri completi
    let hqStop = false, hqRounds = 0, hqAskAt = HQ_FIRST_ASK;
    function setHqStop(state = {}) {
      hqStop = !!state.stop; hqRounds = state.rounds || 0; hqAskAt = state.askAt || HQ_FIRST_ASK;
      const li = document.querySelector('.sym-key .k-sede');
      if (li) li.textContent = hqStop ? '🟡 Disco oro: sede (se ti manca, ti fermi)' : '🟡 Disco oro: sede';
    }
    // dopo molti giri l'app propone di attivare la fermata in sede per chiudere la partita
    function maybeAskHq(then) {
      if (gameMode !== 'board' || hqStop || hqRounds < hqAskAt) return then();
      const overlay = document.createElement('div');
      overlay.className = 'bet-overlay';
      overlay.id = 'hqOverlay';
      overlay.innerHTML = `<div class="bet-panel" role="dialog" aria-modal="true">
        <h3>Acceleriamo?</h3>
        <p class="bet-sub">Siete a ${hqRounds} giri. Con la fermata in sede, chi passa su una sede di cui gli manca lo spicchio si ferma lì.</p>
        <div class="bet-actions">
          <button type="button" class="cta primary" data-hq="yes">Attiva la fermata in sede</button>
          <button type="button" class="cta" data-hq="no">Non ancora (richiedi tra ${HQ_ASK_AGAIN} giri)</button>
        </div></div>`;
      document.body.appendChild(overlay);
      const token = turnToken;
      overlay.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        overlay.remove();
        if (token !== turnToken) return;
        setHqStop({ stop: b.dataset.hq === 'yes', rounds: hqRounds, askAt: hqRounds + HQ_ASK_AGAIN });
        saveGame(); then();
      }));
    }
    function missingHq(p, pos) {
      if (!hqStop) return false;
      const sp = boardPositions[pos];
      return !!(sp && sp.isHq && !p.earned.has(sp.catKey));
    }
    async function movePlayerOnBoard(pi, steps) {
      const p = players[pi];
      if (!p) return;
      if (!boardPositions.length) buildBoardPositions();
      const start = p.boardPos || 0;
      const token = turnToken;
      for (let s = 1; s <= steps; s++) {
        p.boardPos = (start + s) % BOARD_SIZE;
        renderBoardTokens();
        const stop = s < steps && missingHq(p, p.boardPos);
        sfxBoardStep(s, stop || s === steps);
        await new Promise(r => setTimeout(r, window.Board3D?.walks?.(pi) || 260));
        if (stop) {
          if (typeof showToast === 'function') showToast('Fermata in sede: ' + boardPositions[p.boardPos].catKey);
          break;
        }
      }
      const space = boardPositions[p.boardPos];
      const cat = CAT_MAP[space.catKey];
      const msg = document.getElementById('boardMoveMsg');
      let label = `Casella <b>${space.catKey}</b>`;
      if (space.kind === 'hq') label = `🏁 <b>Sede di Categoria ${cat ? cat.short : space.catKey}</b> — spicchio se rispondi bene`;
      if (space.kind === 'rollagain') label = `🔄 <b>Tira Ancora</b> — rilancia subito senza domanda`;
      if (space.kind === 'trap') label = `⚠️ <b>Trappola</b> ${space.catKey} — errore = indietro di 2`;
      if (space.kind === 'boost') label = `🚀 <b>Boost</b> ${space.catKey} — corretto = +1 casella`;
      if (space.kind === 'wild') label = `🃏 <b>Jolly</b> — scegli tu la categoria`;
      if (space.kind === 'split') label = `🔀 <b>Casella divisa</b> — scegli tra due categorie`;
      if (p.earned && p.earned.size >= 6) label += '<br/>💎 <b>Gran Finale</b>';
      if (msg) { msg.hidden = false; msg.innerHTML = label; }
      if (space.isHq) sfxHqLand();
      else beep(320, 0.06, 'triangle', 0.04);
      document.querySelectorAll('.tp-space').forEach(el => {
        el.classList.toggle('hl', Number(el.dataset.idx) === p.boardPos);
      });
      if (space.isHq) say('hq');
      else if (space.kind === 'trap') say('trap');
      else if (space.kind === 'rollagain') say('rollAgain');
      await new Promise(r => setTimeout(r, 450));
      window._boardHq = !!space.isHq;
      window._boardKind = space.kind || 'normal';
      window._boardFinal = !!(p.earned && p.earned.size >= 6);

      if (token !== turnToken) return;
      // Casella "Tira Ancora": rilancia senza domanda (PDF §5)
      if (space.kind === 'rollagain') {
        if (typeof showToast === 'function') showToast('🔄 Tira Ancora! Tocca i dadi');
        rollingDice = false;
        if (p.isBot) {
          setDiceEnabled(false);
          setTimeout(() => { if (token === turnToken) botRollAndPlay(); }, 700);
        } else {
          setDiceEnabled(true);
        }
        saveGame();
        return;
      }

      if (space.kind === 'wild' || space.kind === 'split') {
        let options = CATS.map(c => c.key);
        if (space.kind === 'split') {
          const others = options.filter(k => k !== space.catKey);
          options = [space.catKey, others[Math.floor(Math.random() * others.length)]];
        }
        openCategoryChoice(space.kind, options);
        return;
      }
      // Bet You Know It: apri scommesse prima della domanda
      openBettingPhase(space.catKey);
    }

    // Caselle Jolly e Divise: il giocatore sceglie la categoria
    function openCategoryChoice(kind, options) {
      const cp = players[currentPlayerIdx];
      if (!cp) return;
      if (cp.isBot) {
        const missing = options.filter(k => !cp.earned.has(k));
        const pool = missing.length ? missing : options;
        openBettingPhase(pool[Math.floor(Math.random() * pool.length)]);
        return;
      }
      let overlay = document.getElementById('betOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'betOverlay';
        overlay.className = 'bet-overlay';
        document.body.appendChild(overlay);
      }
      const cats = (options && options.length) ? options : CATS.map(c => c.key);
      overlay.innerHTML = `
        <div class="bet-panel" role="dialog" aria-modal="true">
          <h3>${kind === 'wild' ? 'Jolly' : 'Casella divisa'}</h3>
          <p class="bet-sub"><b style="color:${cp.color}">${esc(cp.name)}</b>, scegli la categoria</p>
          <div class="pick-grid" id="pickGrid">
            ${cats.map(k => {
              const col = (CAT_MAP[k] || CATS[0]).color;
              return `<button type="button" class="pick-btn" data-cat="${String(k).replace(/"/g, '')}" style="background:${col}">${esc(k)}</button>`;
            }).join('')}
          </div>
        </div>`;
      overlay.classList.remove('hidden');
      overlay.style.pointerEvents = 'auto';
      overlay.style.zIndex = '10050';
      window._pendingPick = { kind, options: cats };
      try { saveGame(); } catch (_) {}

      const pick = (cat) => {
        if (!cat) return;
        if (window._pickingCat) return;
        window._pickingCat = true;
        try { sfxPick(); } catch (_) {}
        overlay.classList.add('hidden');
        window._pendingPick = null;
        try { saveGame(); } catch (_) {}
        try {
          openBettingPhase(cat);
        } catch (err) {
          console.error('openBettingPhase', err);
          try { openTradingCard(cat); } catch (_) {}
        }
        setTimeout(() => { window._pickingCat = false; }, 300);
      };

      // Delegazione: click + touch (pointerup) — più affidabile su mobile
      const grid = overlay.querySelector('#pickGrid') || overlay;
      const onPickEvent = (e) => {
        const btn = e.target.closest?.('.pick-btn');
        if (!btn || !overlay.contains(btn)) return;
        e.preventDefault();
        e.stopPropagation();
        pick(btn.getAttribute('data-cat') || btn.dataset.cat);
      };
      grid.onclick = onPickEvent;
      grid.ontouchend = (e) => {
        const btn = e.target.closest?.('.pick-btn');
        if (!btn) return;
        e.preventDefault();
        pick(btn.getAttribute('data-cat') || btn.dataset.cat);
      };
    }


    const PLAYER_COLORS = ['#06b6d4', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6', '#f97316'];
    const { colors: PICK_COLORS, colorNames: COLOR_NAMES, tokenNames: TOKEN_NAMES, themes } = window.SOPHIA_CATALOG;
    const CAM_SVG = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
    // ogni tema ha il suo tabellone e le sue pedine
    const THEME_TOKENS = Object.fromEntries(Object.entries(themes).map(([k, t]) => [k, t[1]]));
    const themeTokens = () => THEME_TOKENS[boardWorldMode];
    // scelte di ogni posto: restano anche tornando indietro nel menu
    let looks = PLAYER_COLORS.map((color, i) => ({ color, token: i, photo: null }));
    try {
      const saved = JSON.parse(localStorage.getItem('orbita_looks'));
      if (Array.isArray(saved) && saved.length === looks.length) {
        looks = saved.map((l, i) => ({
          color: l.color || PLAYER_COLORS[i],
          token: typeof l.token === 'number' ? l.token : i,
          photo: typeof l.photo === 'string' && l.photo.startsWith('data:') ? l.photo : null
        }));
      }
    } catch {}

    /** Ridimensiona un'immagine File → dataURL quadrata (max 160px) */
    function resizePhotoToDataURL(file, max = 160) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const s = Math.min(img.width, img.height);
            const sx = (img.width - s) / 2, sy = (img.height - s) / 2;
            const canvas = document.createElement('canvas');
            canvas.width = max; canvas.height = max;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, sx, sy, s, s, 0, 0, max, max);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } catch (e) { URL.revokeObjectURL(url); reject(e); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
        img.src = url;
      });
    }

    function applyAvatarPhoto(dot, photo, color, label) {
      if (!dot) return;
      if (photo) {
        dot.style.backgroundImage = `url(${photo})`;
        dot.style.backgroundColor = color || '#333';
        dot.classList.add('has-photo');
        dot.textContent = '';
        if (!dot.querySelector('.avatar-cam')) {
          const cam = document.createElement('span');
          cam.className = 'avatar-cam'; cam.innerHTML = CAM_SVG;
          dot.appendChild(cam);
        }
        const del = document.createElement('span');
        del.className = 'avatar-del'; del.textContent = '×'; del.title = 'Togli la foto';
        dot.appendChild(del);
      } else {
        dot.style.backgroundImage = '';
        dot.style.backgroundColor = color || '#333';
        dot.classList.remove('has-photo');
        // keep camera overlay if present
        const cam = dot.querySelector('.avatar-cam');
        dot.textContent = label || '';
        if (cam) dot.appendChild(cam);
        else {
          const c = document.createElement('span');
          c.className = 'avatar-cam'; c.innerHTML = CAM_SVG;
          dot.appendChild(c);
        }
      }
    }

    function applyPawnTheme() {
      const set = themeTokens();
      // chi ha una pedina non più disponibile ne riceve una ancora libera
      looks.forEach((l, j) => { if (!set.includes(l.token)) l.token = set.find(t => !looks.some(o => o.token === t)) ?? set[j % set.length]; });
      try { localStorage.setItem('orbita_looks', JSON.stringify(looks)); } catch {}
    }
    applyPawnTheme();
    addEventListener('sophia:theme', () => { applyPawnTheme(); renderLooks(); });

    // Se colore o pedina sono già di un altro, i due se li scambiano
    // (nei temi con meno di 6 pedine la stessa si può condividere: distingue il colore)
    function setLook(i, key, value) {
      const shared = key === 'token' && themeTokens().length < looks.length;
      const other = shared ? -1 : looks.findIndex((l, j) => j !== i && l[key] === value);
      if (other >= 0) looks[other][key] = looks[i][key];
      looks[i][key] = value;
      try { localStorage.setItem('orbita_looks', JSON.stringify(looks)); } catch {}
      renderLooks();
    }
    // il modello 3D arriva dopo: le anteprime si ridisegnano
    addEventListener('sophia:pawns', () => renderLooks());
    function renderLooks() {
      document.querySelectorAll('.look-box').forEach(box => {
        const i = Number(box.dataset.player), look = looks[i];
        box.innerHTML = `
          <div class="look-row">${themeTokens().map(t => {
            const name = TOKEN_NAMES[t];
            let img = '';
            try { img = window.Board3D?.thumb(t, look.color); } catch (e) { console.warn('[sophia] anteprima pedina', e); }
            return `<button type="button" class="look-token ${t === look.token ? 'on' : ''}" data-token="${t}" aria-label="Pedina ${name}" aria-pressed="${t === look.token}">${img ? `<img src="${img}" alt="">` : ''}<small>${name}</small></button>`;
          }).join('')}</div>
          <div class="look-row">${PICK_COLORS.map((c, n) =>
            `<button type="button" class="look-color ${c === look.color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Colore ${COLOR_NAMES[n]}" aria-pressed="${c === look.color}"></button>`
          ).join('')}</div>`;
        box.querySelectorAll('.look-token').forEach(b => b.onclick = () => setLook(i, 'token', Number(b.dataset.token)));
        box.querySelectorAll('.look-color').forEach(b => b.onclick = () => setLook(i, 'color', b.dataset.color));
        const dot = box.parentElement.querySelector('.avatar-dot');
        applyAvatarPhoto(dot, look.photo, look.color, `G${i + 1}`);
      });
    }

    // ACH_DEFS imported from src/constants.js
    let baseQuestions = [];
    let customQuestions = JSON.parse(localStorage.getItem('orbita_custom_q') || '[]');
    // allinea subito il modulo quiz
    _setBaseQuestions(baseQuestions);
    _setCustomQuestions(customQuestions);
    let unlockedAlbum = new Set(JSON.parse(localStorage.getItem('orbita_album') || '[]'));
    let packKeys = Number(localStorage.getItem('orbita_pack_keys') || '0') || 0;
    let packCorrectStreak = Number(localStorage.getItem('orbita_pack_streak') || '0') || 0;
    const PACK_EVERY = 5; // 1 busta ogni N risposte corrette
    let stats = JSON.parse(localStorage.getItem('orbita_stats') || '{"games":0,"correct":0,"wrong":0,"byCat":{}}');
    if (!stats.byCat) stats.byCat = {};
    let achievements = new Set(JSON.parse(localStorage.getItem('orbita_ach') || '[]'));
    let soundOn = store.isSoundOn();
    sfx.setSoundEnabled(soundOn);

    let playerCount = 1, players = [], currentPlayerIdx = 0;
    let questionTime = 25, winGoal = 6, wheelAngle = 0, timerId = null, timeLeft = 25;
    let currentQuestion = null, answered = false;
    let lastEndSnapshot = null;
    let activePack = 'all'; // all | 80s90s | cartoni | sport
    let gameMode = 'board'; // board | classic | timed | bot
    let matchSeconds = 300, matchLeft = 300, matchTimerId = null;
    let botThinking = false;
    let botDiff = 'medium'; // easy | medium | hard
    let botProfile = createBotProfile(botDiff);
    let adaptiveOn = true;
    let voiceOn = localStorage.getItem('orbita_voice') === 'on';
    setVoiceEnabled(voiceOn);


    // ultimi eventi della partita: servono a chi guarda dalla stanza online
    const live = { roll: null, say: null, toast: null, fx: null, orbit: null };
    let liveN = 0, mirroring = false, mirrorKeep = null;
    const note = (key, data) => { live[key] = { n: ++liveN, ...data }; };
    function say(key, name) {
      const p = (name && players.find(x => x.name === name)) || players[currentPlayerIdx];
      const victim = players.find(x => x.target);
      const rivals = players.filter(x => x !== p && !x.isBot);
      const other = (rivals.length ? rivals : players.filter(x => x !== p))[Math.floor(Math.random() * (rivals.length || players.length - 1))];
      const text = announce(key, { name: name ?? p?.name, gentle: p?.diff === 'bambini', victim: victim?.name, other: other?.name });
      note('say', { text });
      return text;
    }

    // esc imported from src/utils/dom.js
    let inMatch = false, turnToken = 0;
    const progressOf = p => window._quickCat ? (p.catCorrect || 0) : p.earned.size;
    const goalUnit = () => window._quickCat ? 'corrette' : 'spicchi';
    // ——— Quiz data: delegati ai moduli src/data/quiz.js ———
    function syncQuizModule() {
      _setBaseQuestions(baseQuestions);
      _setCustomQuestions(customQuestions);
    }

    function allQuestions() {
      return _allQuestions();
    }

    function isPackMatch(q, pack) {
      return _isPackMatch(q, pack);
    }

    function packQuestions(pack = activePack) {
      return _packQuestions(pack);
    }

    function categoryCounts(pack = activePack) {
      return _categoryCounts(pack);
    }

    function packCategories(pack = activePack) {
      return _packCategories(pack);
    }

    // Cronologia permanente + segnalazioni (stato locale allineato al modulo)
    let seen = {};
    let seenSeq = 0;
    const seenKey = (q) => _seenKey(q);
    let reported = _getReported();
    function saveReported() {
      _setReportedMap(reported);
    }

    let betsOn = true;
    try { betsOn = localStorage.getItem('orbita_bets') !== 'off'; } catch {}
    let wrongLog = []; // errori della partita in corso, per il riepilogo

    function markQuestionUsed(q) {
      _markQuestionUsed(q);
    }

    function pickQuestion(catKey, playerDiff, opts = {}) {
      // assicura che il modulo veda base + custom aggiornati
      syncQuizModule();
      return _pickQuestionFromMod(catKey, playerDiff, {
        ...opts,
        pack: opts.pack || activePack,
        activePack,
      });
    }

    function saveAlbum() { localStorage.setItem('orbita_album', JSON.stringify([...unlockedAlbum])); updateAlbumBadge(); checkAlbumAch(); }
    function savePackKeys() {
      localStorage.setItem('orbita_pack_keys', String(packKeys));
      localStorage.setItem('orbita_pack_streak', String(packCorrectStreak));
      const lab = document.getElementById('packKeysLabel');
      if (lab) lab.textContent = 'Buste: ' + packKeys;
      const btn = document.getElementById('openPackBtn');
      if (btn) {
        btn.disabled = packKeys <= 0;
        btn.textContent = packKeys > 0 ? `Apri busta (${packKeys})` : 'Nessuna busta';
      }
    }
    function grantPackProgress(correct) {
      if (!correct) { packCorrectStreak = 0; savePackKeys(); return; }
      packCorrectStreak++;
      if (packCorrectStreak >= PACK_EVERY) {
        packCorrectStreak = 0;
        packKeys++;
        savePackKeys();
        if (typeof showToast === 'function') showToast('🎁 Busta guadagnata! Aprila in Album');
        try { sfxPower(); } catch (_) {}
      } else {
        savePackKeys();
      }
    }
    function saveCustom() { _setCustomQuestions(customQuestions); localStorage.setItem('orbita_custom_q', JSON.stringify(customQuestions)); }
    function saveStats() { localStorage.setItem('orbita_stats', JSON.stringify(stats)); }
    function resetStats() {
      stats = { games: 0, correct: 0, wrong: 0, byCat: {} };
      saveStats();
      updateStatsRow();
      if (typeof showToast === 'function') showToast('📊 Statistiche azzerate');
    }
    function saveAch() { localStorage.setItem('orbita_ach', JSON.stringify([...achievements])); }

    function unlockAch(id) {
      if (achievements.has(id)) return;
      achievements.add(id); saveAch();
      burst('#e8b450', 24, { y: 80 });
      sfxPower();
      const def = ACH_DEFS.find(a => a.id === id);
      if (def && typeof showToast === 'function') showToast(def.ico + ' Achievement: ' + def.name);
    }
    function checkAlbumAch() {
      if (unlockedAlbum.size >= 1) unlockAch('first_card');
      if (unlockedAlbum.size >= 10) unlockAch('album10');
      if (unlockedAlbum.size >= 50) unlockAch('album50');
      if (unlockedAlbum.size >= 100) unlockAch('album100');
    }

    function updateAlbumBadge() {
      document.getElementById('albumCountBadge').textContent = `${unlockedAlbum.size}/${allQuestions().length || 120}`;
    }
    function recordCatResult(cat, ok) {
      if (!cat) return;
      if (!stats.byCat) stats.byCat = {};
      if (!stats.byCat[cat]) stats.byCat[cat] = { ok: 0, bad: 0 };
      if (ok) stats.byCat[cat].ok++; else stats.byCat[cat].bad++;
      saveStats();
    }

    function updateStatsRow() {
      const el = document.getElementById('statsRow');
      if (!el) return;
      const total = (stats.correct || 0) + (stats.wrong || 0);
      const acc = total ? Math.round((stats.correct || 0) / total * 100) : 0;
      el.innerHTML = `
        <span class="stat-pill">Partite: ${stats.games}</span>
        <span class="stat-pill">Corrette: ${stats.correct}</span>
        <span class="stat-pill">Sbagliate: ${stats.wrong}</span>
        <span class="stat-pill">Accuratezza: ${acc}%</span>
        <span class="stat-pill">Custom: ${customQuestions.length}</span>
        <span class="stat-pill">🏆 ${achievements.size}/${ACH_DEFS.length}</span>
      `;
      const weak = document.getElementById('weakBox');
      if (weak) {
        const cats = Object.keys(stats.byCat || {});
        if (!cats.length) {
          weak.innerHTML = '<div class="weak-row" style="color:var(--muted)">Gioca qualche partita per vedere i punti deboli</div>';
        } else {
          const rows = cats.map(c => {
            const o = stats.byCat[c];
            const t = (o.ok || 0) + (o.bad || 0);
            const pct = t ? Math.round(o.ok / t * 100) : 0;
            return { c, pct, t, o };
          }).sort((a, b) => a.pct - b.pct);
          weak.innerHTML = rows.map(r => `
            <div class="weak-row">
              <span style="min-width:90px;">${esc(r.c)}</span>
              <div class="weak-bar"><span style="width:${r.pct}%"></span></div>
              <span style="min-width:52px;text-align:right;">${r.pct}%</span>
            </div>`).join('');
        }
      }
    }

    // Audio: imported from src/audio/sfx.js (aliases at top)

    function renderCatCountStrip() {
      const el = document.getElementById('catCountStrip');
      if (!el) return;
      const n = {};
      packQuestions(activePack).forEach(q => { n[q.categoria] = (n[q.categoria] || 0) + 1; });
      el.innerHTML = Object.entries(n).map(([c, v]) => `<span>${esc(c)} ${v}</span>`).join(' · ');
    }

    function saveGame() {
      if (!players.length) return;
      localStorage.setItem('orbita_save', JSON.stringify({
        players: serializePlayers(players), currentPlayerIdx,
        wrongLog, questionTime, winGoal, wheelAngle, playerCount,
        gameMode, matchSeconds, matchLeft, botDiff, activePack,
        quickCat: window._quickCat || null,
        hq: { stop: hqStop, rounds: hqRounds, askAt: hqAskAt },
        betTokens, pendingBet: window._pendingBet || null, pendingPick: window._pendingPick || null,
        board: { hq: !!window._boardHq, kind: window._boardKind || 'normal', final: !!window._boardFinal,
          doubles: !!window._lastDoubles, extra: !!window._extraTurn },
        turnDone: !!(currentQuestion && answered),
        pending: currentQuestion && !answered ? {
          q: currentQuestion, timeLeft,
          hidden: [...document.querySelectorAll('.tc-opt.hidden-opt')].map(b => b.dataset.answer)
        } : null
      }));
    }
    function clearSave() { localStorage.removeItem('orbita_save'); }
    function loadSave() {
      try { const r = localStorage.getItem('orbita_save'); return r ? JSON.parse(r) : null; }
      catch { return null; }
    }
    function applySave(data) {
      players = data.players.map(p => ({
        ...p, earned: new Set(p.earned || []),
        pwr: p.pwr || { f5050: 0, time: 0, skip: 0 },
        isBot: !!p.isBot,
        boardPos: p.boardPos || 0, finalOk: !!p.finalOk
      }));
      currentPlayerIdx = data.currentPlayerIdx || 0;
      wrongLog = Array.isArray(data.wrongLog) ? data.wrongLog : [];
      questionTime = data.questionTime || 25;
      winGoal = data.winGoal || 6;
      wheelAngle = data.wheelAngle || 0;
      playerCount = data.playerCount || players.length;
      gameMode = data.gameMode || 'classic';
      matchSeconds = data.matchSeconds || 300;
      matchLeft = data.matchLeft != null ? data.matchLeft : matchSeconds;
      botDiff = data.botDiff || 'medium';
      activePack = data.activePack || 'all';
      window._quickCat = data.quickCat || null;
      currentQuestion = null; answered = false;
      betTokens = data.betTokens || {};
      const bd = data.board || {};
      setHqStop(data.hq);
      window._boardHq = !!bd.hq; window._boardKind = bd.kind || 'normal'; window._boardFinal = !!bd.final;
      window._lastDoubles = !!bd.doubles; window._extraTurn = !!bd.extra;
      document.getElementById('wheelSvg').style.transform = `rotate(${wheelAngle}deg)`;
    }
    function checkResumeBanner() {
      const data = loadSave();
      const banner = document.getElementById('resumeBanner');
      if (data && data.players && data.players.length) {
        const names = data.players.map(p => p.name).join(', ');
        document.getElementById('resumeText').textContent =
          `Salvata: ${names} · ${data.players.map(p => data.quickCat ? (p.catCorrect||0) : (p.earned||[]).length).join('/')}/${data.winGoal||6}`;
        banner.classList.remove('hidden');
      } else banner.classList.add('hidden');
    }

    fetch('./quiz.json').then(r => r.json()).then(d => { baseQuestions = d; _setBaseQuestions(d); updateAlbumBadge(); checkAlbumAch(); updateMazzoMeta(); }).catch(() => {});
    /* SW: registerSW() at boot */

    // Offline indicator
    function syncOnline() {
      document.getElementById('offlinePill').classList.toggle('show', !navigator.onLine);
    }
    window.addEventListener('online', syncOnline);
    window.addEventListener('pagehide', () => { if (inMatch) saveGame(); });
    window.addEventListener('offline', syncOnline);
    syncOnline();

    // Install PWA
/* install handled by device system */

    // Particles
    const canvas = document.getElementById('fxCanvas'), ctx = canvas.getContext('2d');
    let particles = [];
    function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
    resize(); window.addEventListener('resize', resize);
    function burst(color, count = 40, opts = {}) {
      if (window.Wow?.calm) return;
      const cx = opts.x != null ? opts.x : window.innerWidth / 2;
      const cy = opts.y != null ? opts.y : window.innerHeight / 2;
      const gravity = opts.gravity != null ? opts.gravity : 0.18;
      const spread = opts.spread != null ? opts.spread : 1;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = (2.5 + Math.random() * 10) * spread;
        const kind = Math.random();
        particles.push({
          x: cx + (Math.random() - 0.5) * 20,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3,
          life: 1, maxLife: 1,
          color: color,
          size: 2.5 + Math.random() * 7,
          star: kind > 0.55,
          spark: kind > 0.85,
          confetti: kind > 0.75 && kind <= 0.85,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.3,
          gravity,
          glow: kind > 0.6
        });
      }
    }

    /** Scia particelle dal punto di lettura dadi verso la pedina corrente */
    function trailToCurrentPawn(color = '#e8b450') {
      if (window.Wow?.calm) return;
      const view = document.querySelector('.dice-cam-view') || document.getElementById('tpBoard');
      const from = view?.getBoundingClientRect?.();
      const token = document.querySelector('.tp-token.active') || document.querySelector('.p-chip.active');
      const to = token?.getBoundingClientRect?.();
      const x0 = from ? from.left + from.width / 2 : window.innerWidth / 2;
      const y0 = from ? from.top + from.height / 2 : window.innerHeight * 0.35;
      const x1 = to ? to.left + to.width / 2 : window.innerWidth / 2;
      const y1 = to ? to.top + to.height / 2 : window.innerHeight * 0.55;
      const n = 28;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const delay = i * 12;
        setTimeout(() => {
          const x = x0 + (x1 - x0) * t + (Math.random() - 0.5) * 18;
          const y = y0 + (y1 - y0) * t + (Math.random() - 0.5) * 18;
          particles.push({
            x, y,
            vx: (x1 - x0) * 0.02 + (Math.random() - 0.5) * 1.5,
            vy: (y1 - y0) * 0.02 + (Math.random() - 0.5) * 1.5 - 0.5,
            life: 1, maxLife: 1,
            color,
            size: 2 + Math.random() * 5,
            star: Math.random() > 0.6,
            spark: Math.random() > 0.7,
            confetti: false,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.2,
            gravity: 0.06,
            glow: true
          });
        }, delay);
      }
      setTimeout(() => burst(color, 22, { x: x1, y: y1, spread: 0.7, gravity: 0.12 }), n * 12 + 40);
    }

    /** Micro-zoom + flash sul fermo dei dadi reali */
    function diceLockFX() {
      const view = document.querySelector('.dice-cam-view');
      if (view) {
        view.classList.remove('is-locked');
        void view.offsetWidth;
        view.classList.add('is-locked');
        setTimeout(() => view.classList.remove('is-locked'), 700);
      }
      try { say('diceLock'); } catch (_) {}
      const col = players[currentPlayerIdx]?.color || '#e8b450';
      trailToCurrentPawn(col);
      haptic(20);
    }
    function confettiRain(duration = 80) {
      if (window.Wow?.calm) return;
      const colors = ['#e8b450', '#f8f1de', ...CATS.map(c => c.color)];
      for (let i = 0; i < duration; i++) {
        const x = Math.random() * window.innerWidth;
        particles.push({
          x, y: -10 - Math.random() * 40,
          vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 5,
          life: 1.2, maxLife: 1.2,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 4 + Math.random() * 6,
          star: false, spark: false, confetti: true,
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.25,
          gravity: 0.08, glow: false
        });
      }
    }
    function cannons() {
      if (window.Wow?.calm) return;
      for (const [x, dir] of [[0, 1], [window.innerWidth, -1]]) {
        for (let i = 0; i < 70; i++) {
          particles.push({ x, y: window.innerHeight * .9, vx: dir * (2 + Math.random() * 9), vy: -(8 + Math.random() * 14),
            life: 1.8, maxLife: 1.8, color: CATS[i % CATS.length].color, size: 5 + Math.random() * 7,
            confetti: true, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, gravity: .32 });
        }
      }
    }
    function celebrateWin(winner) {
      window.Wow?.victory(winner.name, winner.color);
      if (!mirroring) say('win', winner.name);
      cannons(); setTimeout(cannons, 700); setTimeout(cannons, 1400); fireworks(7); sfxWin(); sfxTriumph();
    }
    function fireworks(times = 3) {
      const colors = ['#fde047', '#ec4899', '#06b6d4', '#a855f7', '#22c55e'];
      for (let t = 0; t < times; t++) {
        setTimeout(() => {
          const x = window.innerWidth * (0.2 + Math.random() * 0.6);
          const y = window.innerHeight * (0.15 + Math.random() * 0.35);
          burst(colors[t % colors.length], 55, { x, y, gravity: 0.12, spread: 1.1 });
          flashScreen('gold');
        }, t * 280);
      }
    }
    function flashScreen(type = 'ok') {
      const el = document.getElementById('screenFlash');
      if (!el) return;
      el.className = 'screen-flash on ' + type;
      requestAnimationFrame(() => {
        setTimeout(() => { el.className = 'screen-flash'; }, 120);
      });
    }
    function shakeScreen() {
      document.body.classList.remove('shake');
      void document.body.offsetWidth;
      document.body.classList.add('shake');
      setTimeout(() => document.body.classList.remove('shake'), 450);
    }
    function wowText(msg, color = '#fde047') {
      const el = document.createElement('div');
      el.className = 'wow-float';
      el.style.left = '50%';
      el.style.top = '42%';
      el.style.color = color;
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1200);
    }
    (function loop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles = particles.filter(p => p.life > 0.02);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.vy += p.gravity || 0.2;
        p.life -= 0.016; p.rot = (p.rot || 0) + (p.vr || 0);
        const alpha = Math.max(0, p.life / (p.maxLife || 1));
        ctx.globalAlpha = alpha;
        if (p.glow) {
          ctx.shadowBlur = 12; ctx.shadowColor = p.color;
        } else { ctx.shadowBlur = 0; }
        ctx.fillStyle = p.color;
        if (p.confetti) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.6, -p.size * 0.25, p.size * 1.2, p.size * 0.5);
          ctx.restore();
        } else if (p.star) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 3);
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const ang = (i * 4 * Math.PI) / 5 - Math.PI / 2;
            const r = i % 2 === 0 ? p.size : p.size * 0.4;
            ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          }
          ctx.closePath(); ctx.fill(); ctx.restore();
        } else if (p.spark) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.15, -p.size, p.size * 0.3, p.size * 2);
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      requestAnimationFrame(loop);
    })();

    // Theme & Sound (temi → initThemes più sotto)

    function syncSoundBtn() {
      const b = document.getElementById('soundToggle');
      if (b) {
        b.textContent = soundOn ? '🔊' : '🔇';
        b.classList.toggle('muted-on', !soundOn);
      }
      const sb = document.getElementById('settingsSoundToggle');
      if (sb) {
        sb.textContent = soundOn ? '🔊 Suoni attivi' : '🔇 Suoni disattivati';
        sb.classList.toggle('active', soundOn);
        sb.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      }
    }
    function setSoundOn(on) {
      soundOn = !!on;
      sfx.setSoundEnabled(soundOn);
      localStorage.setItem('orbita_sound', soundOn ? 'on' : 'off');
      syncSoundBtn();
      if (soundOn) { try { ensureAudio(); beep(660, 0.07); } catch (_) {} }
    }
    syncSoundBtn();
    document.getElementById('soundToggle')?.addEventListener('click', () => setSoundOn(!soundOn));


    // 3D tilt + glare
    const tc = document.getElementById('tradingCard');
    let tiltRaf = null, tiltTarget = { x: 0, y: 0 }, tiltCurrent = { x: 0, y: 0 };
    function applyTiltFrame() {
      tiltRaf = null;
      tiltCurrent.x += (tiltTarget.x - tiltCurrent.x) * 0.18;
      tiltCurrent.y += (tiltTarget.y - tiltCurrent.y) * 0.18;
      const rx = tiltCurrent.y * -16;
      const ry = tiltCurrent.x * 20;
      tc.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateZ(8px)`;
      tc.style.setProperty('--glare-x', ((tiltCurrent.x + 0.5) * 100) + '%');
      tc.style.setProperty('--glare-y', ((tiltCurrent.y + 0.5) * 100) + '%');
      if (Math.abs(tiltTarget.x - tiltCurrent.x) > 0.002 || Math.abs(tiltTarget.y - tiltCurrent.y) > 0.002) {
        tiltRaf = requestAnimationFrame(applyTiltFrame);
      }
    }
    function onTilt(clientX, clientY) {
      if (!tc) return;
      const r = tc.getBoundingClientRect();
      tiltTarget.x = Math.max(-0.5, Math.min(0.5, (clientX - r.left) / r.width - 0.5));
      tiltTarget.y = Math.max(-0.5, Math.min(0.5, (clientY - r.top) / r.height - 0.5));
      tc.classList.add('is-tilting');
      if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTiltFrame);
    }
    function resetTilt() {
      tiltTarget = { x: 0, y: 0 };
      tc.classList.remove('is-tilting');
      if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTiltFrame);
      // settle to rest pose
      setTimeout(() => {
        if (Math.abs(tiltCurrent.x) < 0.02 && Math.abs(tiltCurrent.y) < 0.02) {
          tc.style.transform = 'rotateX(2deg) rotateY(0deg)';
        }
      }, 400);
    }
    if (tc) {
      tc.addEventListener('mousemove', e => onTilt(e.clientX, e.clientY));
      tc.addEventListener('mouseleave', resetTilt);
      tc.addEventListener('touchmove', e => {
        if (e.touches[0]) onTilt(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      tc.addEventListener('touchend', resetTilt);
    }

    const screens = {
      step1: document.getElementById('step1Screen'), step2: document.getElementById('step2Screen'),
      step3: document.getElementById('step3Screen'), wheel: document.getElementById('wheelScreen'),
      card: document.getElementById('cardScreen'), album: document.getElementById('albumScreen'),
      ach: document.getElementById('achScreen'),
      editor: document.getElementById('editorScreen'),
      settings: document.getElementById('settingsScreen'),
      end: document.getElementById('endScreen')
    };
    function leaveMatch() {
      inMatch = false; turnToken++; botThinking = false; rollingDice = false; stopSpeaking();
      window._pendingBet = null; window._pendingPick = null; window._extraTurn = false; window._lastDoubles = false;
      document.getElementById('betOverlay')?.classList.add('hidden');
      currentQuestion = null;
      window._dailyRun = null;
      document.body.classList.remove('daily-run');
      document.getElementById('nextTurnBtn').textContent = 'Prossimo Turno';
      stopTimer(); stopMatchTimer();
    }
    function show(name) {
      document.getElementById('finaleOverlay')?.remove();
      if (name === 'end') renderRecap();
      if (name === 'editor') renderReported();
      if (inMatch && rollingDice && !['wheel', 'card', 'end'].includes(name)) return;
      if (inMatch && !['wheel', 'card', 'end'].includes(name)) { if (!window._dailyRun) saveGame(); leaveMatch(); }
      stopTimer();
      Object.values(screens).forEach(s => {
        s.classList.remove('stage-out');
        s.classList.add('hidden');
      });
      const next = screens[name];
      if (!next) return;
      next.classList.remove('hidden');
      // re-trigger enter animation
      next.style.animation = 'none';
      void next.offsetWidth;
      next.style.animation = '';
      document.querySelectorAll('.hud-actions .icon-btn').forEach(b => {
        if (!['soundToggle','openSettingsBtn'].includes(b.id)) b.classList.remove('active-tab');
      });
      document.querySelectorAll('.tabbar .tab-btn, .tabbar .icon-btn').forEach(b => b.classList.remove('active-tab'));
      if (name === 'album') {
        document.getElementById('tabAlbum').classList.add('active-tab');
        // mostra sempre la copertina all'ingresso
        document.getElementById('albumCover')?.classList.remove('hidden');
        document.getElementById('albumPages')?.classList.add('hidden');
        const all = typeof allQuestions === 'function' ? allQuestions() : [];
        const coverProg = document.getElementById('albumCoverProgress');
        if (coverProg) coverProg.textContent = `${unlockedAlbum.size} / ${all.length || 0}`;
      }
      else if (name === 'ach') { document.getElementById('tabAch').classList.add('active-tab'); renderAch(); }
      else if (name === 'editor') { renderCustomList(); updateStatsRow(); }
      else if (name === 'settings') { document.getElementById('tabSettings')?.classList.add('active-tab'); try { syncSettingsUI(); } catch (_) {} }
      else document.getElementById('tabPlay').classList.add('active-tab');
      if (name === 'step1') checkResumeBanner();

      // Direzione 1: tabellone 3D vivo dietro i passi di setup
      const lobbyScreens = ['step1', 'step2', 'step3'];
      if (lobbyScreens.includes(name)) {
        setLobbyAmbient(true);
      } else {
        setLobbyAmbient(false);
        if (name === 'wheel' && gameMode === 'board') {
          try {
            window.Board3D?.attachTo?.('tpBoard');
            window.Board3D?.setIdle?.(false);
          } catch (_) {}
        }
      }
    }

    document.getElementById('tabPlay').addEventListener('click', () => show('step1'));
    document.getElementById('tabAlbum').addEventListener('click', () => show('album'));
    document.getElementById('tabAch').addEventListener('click', () => show('ach'));
    document.getElementById('tabSettings')?.addEventListener('click', () => show('settings'));
    document.getElementById('openSettingsBtn')?.addEventListener('click', () => show('settings'));
    document.getElementById('openSettingsHint')?.addEventListener('click', () => show('settings'));
    document.getElementById('openEditorFromSettings')?.addEventListener('click', () => show('editor'));

    document.getElementById('resumeBtn').addEventListener('click', () => {
      const data = loadSave(); if (!data) return;
      leaveMatch(); applySave(data); inMatch = true;
      setSoloClass(); renderPlayersStrip(); updateComboUI(); show('wheel');
      setBoardModeUI(gameMode === 'board');
      startMatchTimer(true);
      if (data.pending) openTradingCard(null, data.pending);
      else if (data.turnDone) advanceTurn();
      else if (data.pendingPick) openCategoryChoice(data.pendingPick.kind, data.pendingPick.options);
      else if (data.pendingBet) openBettingPhase(data.pendingBet);
      else botMaybeSpin();
    });
    document.getElementById('discardSaveBtn').addEventListener('click', () => { clearSave(); checkResumeBanner(); });

    // Wizard
    document.querySelectorAll('.count-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.count-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); playerCount = parseInt(btn.dataset.count, 10);
      });
    });
    function nextMember(p) {
      if (p?.members) setMember(p, ++p.turn);
    }
    function setMember(p, turn) {
      const m = p.members[turn % p.members.length];
      p.name = `${p.team} · ${m.replace(/[*+]/g, '')}`;
      p.diff = m.includes('*') ? 'bambini' : m.includes('+') ? 'ragazzi' : p.teamDiff;
    }
    function buildPlayersForm() {
      const form = document.getElementById('playersForm'); form.innerHTML = '';
      if (gameMode === 'bot') playerCount = Math.min(playerCount, 5);
      for (let i = 0; i < playerCount; i++) {
        const row = document.createElement('div'); row.className = 'player-row';
        const look = looks[i] || { color: PLAYER_COLORS[i], photo: null };
        row.innerHTML = `
          <div class="avatar-dot" id="avatar_${i}" role="button" tabindex="0" title="Tocca per aggiungere foto" aria-label="Foto giocatore ${i+1}">
            <span class="avatar-cam">${CAM_SVG}</span>
          </div>
          <input type="file" class="avatar-file" id="pphoto_${i}" accept="image/*" />
          <input class="p-input" id="pname_${i}" value="Giocatore ${i+1}" maxlength="18" />
          <select class="field-select" id="pdiff_${i}" style="width:auto;">
            <option value="bambini">Bambino</option>
            <option value="ragazzi">Ragazzi 12-17</option>
            <option value="adulti" selected>Adulti</option>
            <option value="esperto">Esperto</option>
            <option value="mista">Misto</option>
          </select>
          <input class="p-input p-team" id="pteam_${i}" placeholder="Squadra: Anna, Luca* (* bambino, + ragazzo)" aria-label="Componenti della squadra ${i+1}" maxlength="60" />
          <div class="look-box" data-player="${i}"></div>`;
        form.appendChild(row);

        const dot = row.querySelector(`#avatar_${i}`);
        const fileInput = row.querySelector(`#pphoto_${i}`);
        applyAvatarPhoto(dot, look.photo, look.color, `G${i + 1}`);

        const openPicker = camera => {
          // capture apre direttamente la fotocamera; senza, il selettore di foto
          if (camera === true) fileInput.setAttribute('capture', 'user'); else fileInput.removeAttribute('capture');
          fileInput.value = '';
          fileInput.click();
        };
        const chooseSource = () => {
          const sheet = document.createElement('div');
          sheet.className = 'photo-sheet';
          sheet.innerHTML = '<div role="dialog" aria-label="Foto avatar"><button type="button" class="cta" data-src="cam">Scatta foto</button><button type="button" class="cta" data-src="lib">Galleria</button><button type="button" class="cta" data-src="">Annulla</button></div>';
          sheet.addEventListener('click', e => {
            const btn = e.target.closest('button');
            if (!btn && e.target !== sheet) return;
            sheet.remove();
            if (btn?.dataset.src) openPicker(btn.dataset.src === 'cam');
          });
          document.body.appendChild(sheet);
        };
        // la × toglie la foto, il resto del cerchio ne sceglie una
        dot.addEventListener('click', e => {
          if (!e.target.closest('.avatar-del')) return chooseSource();
          looks[i].photo = null;
          try { localStorage.setItem('orbita_looks', JSON.stringify(looks)); } catch {}
          applyAvatarPhoto(dot, null, looks[i].color, `G${i + 1}`);
          if (document.body.classList.contains('lobby-live')) setLobbyAmbient(true);
        });
        dot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chooseSource(); } });

        fileInput.addEventListener('change', async () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          try {
            const dataUrl = await resizePhotoToDataURL(file, 160);
            looks[i].photo = dataUrl;
            try { localStorage.setItem('orbita_looks', JSON.stringify(looks)); } catch {}
            applyAvatarPhoto(dot, dataUrl, looks[i].color, `G${i + 1}`);
            if (typeof showToast === 'function') showToast('Avatar pronto — sarà la tua pedina sul tabellone');
            if (document.body.classList.contains('lobby-live')) setLobbyAmbient(true);
          } catch (_) {
            if (typeof showToast === 'function') showToast('Impossibile caricare la foto');
          }
          fileInput.value = '';
        });
      }
    }
    document.getElementById('toStep2Btn').addEventListener('click', () => {
      // il pulsante principale porta sempre a Trivial, anche dopo una partita rapida o la Daily
      gameMode = 'board';
      syncBoardWorldUI();
      document.querySelectorAll('#modeGrid .mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'board'));
      document.getElementById('matchTimeGrid').classList.add('hidden');
      document.getElementById('botDiffGrid')?.classList.add('hidden');
      // la schermata si apre subito: un errore nelle pedine non deve bloccare il pulsante
      show('step2');
      try { buildPlayersForm(); renderLooks(); } catch (e) { console.error('[sophia] pedine', e); }
    });
    document.getElementById('backToStep1').addEventListener('click', () => show('step1'));
    document.getElementById('toStep3Btn').addEventListener('click', () => show('step3'));
    document.getElementById('backToStep2').addEventListener('click', () => show('step2'));

    document.querySelectorAll('#timerGrid .rule-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#timerGrid .rule-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); questionTime = parseInt(b.dataset.timer, 10);
    }));
    document.querySelectorAll('#goalGrid .rule-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#goalGrid .rule-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); winGoal = parseInt(b.dataset.goal, 10);
    }));


    // —— Themes (src/ui/themes.js) ——
    initThemes({ grid: '#themeGrid', toggle: '#settingsThemeToggle' });

    function syncSettingsUI() {
      try { syncSoundBtn(); } catch (_) {}
      try { syncVoiceBtn(); } catch (_) {}
      try { setAdaptiveOn(adaptiveOn); } catch (_) {}
      try { setMotionReduced(isMotionReduced()); } catch (_) {}
      const light = document.body.classList.contains('light');
      const st = document.getElementById('settingsThemeToggle');
      if (st) {
        st.textContent = light ? '☀️ Modalità chiara' : '🌙 Modalità scura';
        st.classList.toggle('active', light);
        st.setAttribute('aria-pressed', light ? 'true' : 'false');
      }
      const dev = document.getElementById('devicePill')?.textContent || '';
      const line = document.getElementById('settingsDeviceLine');
      if (line) line.textContent = dev ? ('Dispositivo: ' + dev) : '';
    }

    document.getElementById('settingsSoundToggle')?.addEventListener('click', () => {
      try { setSoundOn(!soundOn); } catch (_) { document.getElementById('soundToggle')?.click(); }
    });
    document.getElementById('settingsVoiceToggle')?.addEventListener('click', () => {
      try { setVoiceOn(!voiceOn); } catch (_) {}
    });
    document.getElementById('settingsAdaptiveToggle')?.addEventListener('click', () => {
      try {
        setAdaptiveOn(!adaptiveOn);
        if (typeof showToast === 'function') showToast(adaptiveOn ? 'Difficoltà adattiva attiva' : 'Difficoltà fissa');
      } catch (_) {}
    });
    document.getElementById('settingsMotionToggle')?.addEventListener('click', () => {
      try {
        const next = !isMotionReduced();
        setMotionReduced(next);
        if (typeof showToast === 'function') showToast(next ? 'Animazioni ridotte' : 'Animazioni complete');
      } catch (_) {}
    });
    document.getElementById('settingsGuideBtn')?.addEventListener('click', () => {
      if (typeof openGuide === 'function') openGuide(true);
      else document.getElementById('guideBtn')?.click();
    });

    // —— Modalità del mondo: indipendente dalle regole e dallo stile delle pedine ——
    function syncBoardWorldUI() {
      document.querySelectorAll('#boardWorldSwitch .board-world-btn').forEach(b => {
        const active = b.dataset.world === boardWorldMode;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const label = document.querySelector('.board-world-label');
      const switcher = document.getElementById('boardWorldSwitch');
      const visible = gameMode === 'board';
      label?.classList.remove('hidden');
      switcher?.classList.remove('hidden');
    }
    document.querySelectorAll('#boardWorldSwitch .board-world-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        boardWorldMode = ['fantasy','egypt'].includes(btn.dataset.world) ? btn.dataset.world : 'classic';
        try { localStorage.setItem('sophia_board_world', boardWorldMode); } catch (_) {}
        window.Board3D?.setWorldMode?.(boardWorldMode);
        syncBoardWorldUI();
        dispatchEvent(new Event('sophia:theme'));
        if (typeof showToast === 'function') showToast('Tema ' + ({ classic: 'Classico', fantasy: 'Fantasy', egypt: 'Antico Egitto' })[boardWorldMode] + ': tabellone e pedine aggiornati');
      });
    });
    syncBoardWorldUI();

    // —— Mode selection ——
    document.getElementById('moreModesBtn').addEventListener('click', () => document.getElementById('modeGrid').classList.add('all-modes'));
    document.querySelectorAll('#modeGrid .mode-btn[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#modeGrid .mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        gameMode = btn.dataset.mode;
        syncBoardWorldUI();
        document.getElementById('matchTimeGrid').classList.toggle('hidden', gameMode !== 'timed');
        const bdg = document.getElementById('botDiffGrid');
        if (bdg) bdg.classList.toggle('hidden', gameMode !== 'bot');
        // board can combine with bot if player sets bot later - board is board
        if (gameMode === 'board' && typeof showToast === 'function') {
          showToast('🎲 Bet You Know It: 42 caselle, Sedi, Tira Ancora, scommesse, 6 spicchi + finale');
        }
      });
    });
    document.querySelectorAll('#packGrid .pack-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#packGrid .pack-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activePack = btn.dataset.pack || 'all';
        renderCatCountStrip();
        const n = packQuestions(activePack).length;
        if (typeof showToast === 'function') showToast('Mazzo: ' + (btn.textContent.trim().split('\n')[0] || activePack) + ' · ' + n + ' domande');
      });
    });
    document.querySelectorAll('#botDiffGrid .diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#botDiffGrid .diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        botDiff = btn.dataset.botdiff; botProfile = createBotProfile(botDiff);
      });
    });

    function showToast(msg, ms = 2400) {
      note('toast', { text: msg });
      const t = document.getElementById('toast');
      if (!t) return;
      t.textContent = msg;
      t.classList.add('show');
      try { sfxToast(); } catch (_) {}
      clearTimeout(showToast._id);
      showToast._id = setTimeout(() => t.classList.remove('show'), ms);
    }

    function setSoloClass() {
      document.body.classList.toggle('solo-game', players.length <= 1);
    }

    document.querySelectorAll('#matchTimeGrid .rule-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#matchTimeGrid .rule-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        matchSeconds = parseInt(btn.dataset.match, 10);
      });
    });

    function formatMatchTime(sec) {
      const m = Math.floor(Math.max(0, sec) / 60);
      const s = Math.floor(Math.max(0, sec) % 60);
      return m + ':' + String(s).padStart(2, '0');
    }
    function updateMatchTimerUI() {
      ['wheelMatchTimer', 'cardMatchTimer'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (gameMode !== 'timed') { el.classList.remove('show', 'warn'); return; }
        el.classList.add('show');
        el.classList.toggle('warn', matchLeft <= 30);
        const span = el.querySelector('.mt-val');
        if (span) span.textContent = formatMatchTime(matchLeft);
      });
    }
    function stopMatchTimer() {
      if (matchTimerId) { clearInterval(matchTimerId); matchTimerId = null; }
    }
    function startMatchTimer(resume = false) {
      stopMatchTimer();
      if (gameMode !== 'timed') { updateMatchTimerUI(); return; }
      if (!resume) matchLeft = matchSeconds;
      updateMatchTimerUI();
      matchTimerId = setInterval(() => {
        matchLeft -= 1;
        updateMatchTimerUI();
        if (matchLeft <= 0) {
          stopMatchTimer();
          endTimedMatch();
        }
      }, 1000);
    }
    function endTimedMatch() {
      stopTimer();
      answered = true;
      // highest nuclei then score wins
      const ranked = [...players].sort((a, b) => b.earned.size - a.earned.size || b.score - a.score);
      const winner = ranked[0];
      if (!winner) { show('step1'); return; }
      celebrateWin(winner);
      inMatch = false; turnToken++; botThinking = false;
      stats.games++; saveStats(); if (!winner.isBot) unlockAch('win_game');
        if (gameMode === 'bot' && winner && !winner.isBot) unlockAch('beat_bot');
        if (gameMode === 'timed' && !winner.isBot) unlockAch('speed_demon');
        clearSave();
      if (typeof pushHistory === 'function') {
        pushHistory({ ts: Date.now(), winner: winner.name, color: winner.color, players: players.length, goal: winGoal, score: winner.score });
      }
      window._quickCat = null;
      lastEndSnapshot = {
        winner: winner.name, color: winner.color, goal: winGoal,
        board: ranked.map(p => ({ name: p.name, color: p.color, nuclei: p.earned.size, score: p.score }))
      };
      document.getElementById('endTitle').textContent = winner.name === 'Tu' ? 'Hai vinto!' : `${winner.name} vince!`;
      document.getElementById('endSub').textContent = `Tempo scaduto · ${winner.earned.size} spicchi · ${winner.score} pt`;
      show('end');
      if (typeof renderPodium === 'function') renderPodium();
      endSortMode = 'nuclei';
      const sortBtn = document.getElementById('endTbSort');
      if (sortBtn) sortBtn.textContent = 'Ordina: Nuclei';
      if (typeof renderEndTabellone === 'function') renderEndTabellone();
    }

    // —— Bot IA ——
    function isBot(p) { return p && p.isBot; }
    function currentIsBot() { return players[currentPlayerIdx] && players[currentPlayerIdx].isBot; }

    function botPickAnswer(q) {
      if (!botProfile || botProfile.botDiff !== botDiff) botProfile = createBotProfile(botDiff);
      return smartBotPick(q, botProfile) || q.risposta_corretta;
    }

    function botUse(id) { const b = document.getElementById(id); b.disabled = false; b.click(); }

    function botPlayCard(q) {
      if (botThinking || answered) return;
      botThinking = true;
      const token = turnToken;
      const scene = document.querySelector('.tc-scene');
      if (scene) scene.classList.add('bot-turn');
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      const thinkMs = (botDiff === 'hard' ? 600 : botDiff === 'easy' ? 1400 : 900) + Math.random() * 1200;
      const fb = document.getElementById('feedbackBar');
      fb.style.color = 'var(--muted)';
      fb.innerHTML = '<span class="cube-3d" aria-hidden="true"><i class="face f-front"></i><i class="face f-back"></i><i class="face f-left"></i><i class="face f-right"></i><i class="face f-top"></i><i class="face f-bottom"></i></span> OrbitaBot sta pensando...';
      fb.classList.add('bot-thinking-pulse');
      setTimeout(() => {
        if (token !== turnToken) return;
        botThinking = false;
        fb.classList.remove('bot-thinking-pulse');
        if (answered || !currentQuestion) return;
        document.querySelectorAll('.tc-opt:not(.hidden-opt)').forEach(b => b.disabled = false);
        // maybe use power-up
        const bot = players[currentPlayerIdx];
        if (bot && bot.pwr) {
          if (bot.pwr.f5050 > 0 && Math.random() < 0.35) {
            if (typeof showToast === 'function') showToast('🤖 OrbitaBot usa 50/50');
            botUse('pwr5050');
          } else if (bot.pwr.time > 0 && timeLeft < 8 && Math.random() < 0.4) {
            if (typeof showToast === 'function') showToast('🤖 OrbitaBot usa +10s');
            botUse('pwrTime');
          }
        }
        setTimeout(() => {
          if (token !== turnToken || answered || !currentQuestion) return;
          const choice = botPickAnswer(q);
          if (typeof showToast === 'function') showToast('🤖 OrbitaBot risponde…');
          const btn = [...document.querySelectorAll('.tc-opt')].find(b => b.dataset.answer === choice && !b.classList.contains('hidden-opt'));
          if (btn) btn.click();
          else {
            const any = document.querySelector('.tc-opt:not(.hidden-opt)');
            if (any) any.click();
          }
        }, 400);
      }, thinkMs);
    }

    function botMaybeSpin() {
      if (!currentIsBot()) return;
      if (document.getElementById('wheelScreen').classList.contains('hidden')) return;
      if (gameMode === 'board') {
        setTimeout(() => {
          if (currentIsBot() && gameMode === 'board' && !document.getElementById('wheelScreen').classList.contains('hidden')) {
            botRollAndPlay();
          }
        }, 700);
        return;
      }
      setTimeout(() => {
        if (currentIsBot() && !document.getElementById('wheelScreen').classList.contains('hidden')) {
          const sb = document.getElementById('spinBtn');
          if (sb && !sb.disabled) sb.click();
        }
      }, 700 + Math.random() * 600);
    }

    function botMaybeNext() {
      if (!currentIsBot()) return;
      const token = turnToken;
      setTimeout(() => {
        if (token !== turnToken) return;
        if (!answered) return;
        continueAfterCard();
      }, (currentQuestion?.spiegazione ? 2800 : 900) + Math.random() * 400);
    }


    // ---- Gioca subito: ripete l'ultima preparazione premendo gli stessi tasti ----
    const SETUP_GRIDS = ['modeGrid', 'matchTimeGrid', 'botDiffGrid', 'betGrid', 'packGrid', 'timerGrid', 'goalGrid'];
    const lastSetup = () => { try { return JSON.parse(localStorage.getItem('orbita_last')); } catch { return null; } };
    function rememberSetup() {
      const data = {
        count: playerCount,
        players: Array.from({ length: playerCount }, (_, i) => ['pname_', 'pdiff_', 'pteam_'].map(id => document.getElementById(id + i).value)),
        picks: SETUP_GRIDS.map(id => { const b = document.querySelector(`#${id} button.active`); return b ? { ...b.dataset } : null; }),
      };
      try { localStorage.setItem('orbita_last', JSON.stringify(data)); } catch (_) {}
    }
    function showQuickStart() {
      const s = lastSetup(), btn = document.getElementById('quickStartBtn');
      btn.classList.toggle('hidden', !s);
      if (s) btn.querySelector('small').textContent = s.players.map(p => p[0]).join(', ');
    }
    document.getElementById('quickStartBtn').addEventListener('click', () => {
      const s = lastSetup(); if (!s) return;
      document.querySelector(`.count-btn[data-count="${s.count}"]`)?.click();
      document.getElementById('toStep2Btn').click();
      s.players.forEach((vals, i) => ['pname_', 'pdiff_', 'pteam_'].forEach((id, j) => { const el = document.getElementById(id + i); if (el) el.value = vals[j]; }));
      s.picks.forEach((data, i) => {
        if (!data) return;
        const attrs = Object.entries(data).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
        document.querySelector(`#${SETUP_GRIDS[i]} button${attrs}`)?.click();
      });
      document.getElementById('launchGameBtn').click();
    });
    showQuickStart();

    document.getElementById('launchGameBtn').addEventListener('click', () => {
      rememberSetup(); showQuickStart();
      setHqStop();
      players = [];
      for (let i = 0; i < playerCount; i++) {
        players.push({
          name: (document.getElementById(`pname_${i}`).value || `Giocatore ${i+1}`).trim(),
          diff: document.getElementById(`pdiff_${i}`).value,
          color: looks[i].color, token: looks[i].token,
          photo: looks[i].photo || null,
          score: 0, streak: 0, earned: new Set(),
          pwr: { f5050: 0, time: 0, skip: 0 }, isBot: false, boardPos: 0
        });
        // squadra: un solo segnalino, i componenti rispondono a turno
        const members = document.getElementById(`pteam_${i}`).value.split(',').map(x => x.trim()).filter(Boolean);
        if (members.length > 1) { const p = players[i]; Object.assign(p, { team: p.name, teamDiff: p.diff, members, turn: 0 }); setMember(p, 0); }
        else if (members[0]?.includes('*')) players[i].diff = 'bambini';
        else if (members[0]?.includes('+')) players[i].diff = 'ragazzi';
      }
      if (gameMode === 'bot') {
        players.push({
          name: 'OrbitaBot', diff: 'mista', color: '#94a3b8',
          token: themeTokens().find(t => !players.some(p => p.token === t)) ?? themeTokens()[0],
          score: 0, streak: 0, earned: new Set(),
          pwr: { f5050: 1, time: 1, skip: 0 }, isBot: true, boardPos: 0
        });
      }
      currentPlayerIdx = 0;
      window._quickCat = null;
      betTokens = {}; currentBets = {}; wrongLog = [];
      players.forEach((_, i) => { betTokens[i] = 0; });
      leaveMatch(); inMatch = true;
      if (gameMode === 'board') winGoal = 6;
      clearSave(); renderPlayersStrip(); updateComboUI(); show('wheel');
      setBoardModeUI(gameMode === 'board');
      if (!pickVictim()) announceTurn();
      saveGame();
      startMatchTimer();
      if (gameMode === 'board') {
        renderBoardTokens();
        // un fotogramma di attesa: il tabellone deve avere già la sua dimensione
        setTimeout(() => window.Board3D?.intro?.(), 120);
        setDiceEnabled(!players[0]?.isBot);
        if (players[0]?.isBot) setTimeout(() => botRollAndPlay(), 600);
      } else {
        botMaybeSpin();
      }
    });


    let endSortMode = 'nuclei'; // nuclei | score

    function renderTabellone(containerId, opts = {}) {
      const el = document.getElementById(containerId);
      if (!el || !players.length) return;
      const interactive = opts.interactive !== false;
      const showBars = opts.bars !== false;
      const animate = opts.animate !== false;

      const ranked = [...players]
        .map((p, idx) => ({ p, idx, nuclei: p.earned.size, score: p.score }))
        .sort((a, b) => {
          if (opts.sort === 'score') return b.score - a.score || b.nuclei - a.nuclei;
          return b.nuclei - a.nuclei || b.score - a.score;
        });

      const maxNuclei = Math.max(winGoal, 1);
      const maxScore = Math.max(...ranked.map(r => r.score), 1);

      el.innerHTML = '';
      ranked.forEach((r, rank) => {
        const p = r.p;
        const row = document.createElement('div');
        const rankClass = rank === 0 ? 'rank-1' : rank === 1 ? 'rank-2' : rank === 2 ? 'rank-3' : '';
        const isActive = r.idx === currentPlayerIdx;
        row.className = `tb-row ${rankClass}${isActive ? ' active-player' : ''}`;
        if (animate) row.style.animationDelay = `${rank * 0.07}s`;

        const medals = ['🥇', '🥈', '🥉'];
        const rankLabel = rank < 3 ? medals[rank] : String(rank + 1);

        const orbs = CATS.map(c => {
          const on = p.earned.has(c.key);
          return `<span class="tb-orb ${on ? 'on' : ''}" style="${on ? `background:${c.color};color:${c.color}` : ''}" title="${c.key}"></span>`;
        }).join('');

        const barPct = opts.sort === 'score'
          ? Math.round((p.score / maxScore) * 100)
          : Math.round((progressOf(p) / maxNuclei) * 100);

        const avHtml = p.photo
          ? `<span class="tb-avatar has-photo" style="background-image:url(${p.photo})"></span>`
          : `<span class="tb-avatar" style="background:${p.color}">${esc((p.name || '?')[0].toUpperCase())}</span>`;
        row.innerHTML = `
          <div class="tb-rank">${rankLabel}</div>
          ${avHtml}
          <div class="tb-info">
            <div class="tb-name" style="color:${p.color}">${esc(p.name)}${isActive ? ' · in gioco' : ''}</div>
            <div class="tb-meta">
              <span>${progressOf(p)}/${winGoal} ${goalUnit()}</span>
              <span class="tb-orbs">${orbs}</span>
              ${p.streak >= 2 ? `<span style="color:var(--gold)">🔥x${p.streak}</span>` : ''}
            </div>
            ${showBars ? `<div class="tb-bar-track"><div class="tb-bar-fill" data-pct="${barPct}"></div></div>` : ''}
            <div class="tb-detail">
              <strong>Punteggio:</strong> ${p.score} pt ·
              <strong>Streak:</strong> ${p.streak} ·
              <strong>Diff:</strong> ${p.diff}
              <br/>Power-up: 50/50×${p.pwr?.f5050||0} · +10s×${p.pwr?.time||0} · Skip×${p.pwr?.skip||0}
            </div>
          </div>
          <div class="tb-score">${p.score}<small>punti</small></div>
        `;

        if (interactive) {
          row.addEventListener('click', () => {
            row.classList.toggle('expanded');
            // collapse others
            el.querySelectorAll('.tb-row').forEach(o => { if (o !== row) o.classList.remove('expanded'); });
          });
        }

        el.appendChild(row);

        // animate bar after paint
        if (showBars) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const fill = row.querySelector('.tb-bar-fill');
              if (fill) fill.style.width = fill.dataset.pct + '%';
            });
          });
        }
      });
    }

    function renderRaceTrack(trackId) {
      const track = document.getElementById(trackId);
      if (!track || !players.length) return;
      const ranked = [...players].sort((a, b) => b.earned.size - a.earned.size || b.score - a.score);
      track.innerHTML = '';
      ranked.forEach(p => {
        const pip = document.createElement('div');
        pip.className = 'race-pip';
        pip.title = p.name;
        const fill = document.createElement('div');
        fill.className = 'race-pip-fill';
        fill.style.background = p.color;
        pip.appendChild(fill);
        track.appendChild(pip);
        requestAnimationFrame(() => {
          fill.style.width = Math.min(100, (progressOf(p) / Math.max(winGoal, 1)) * 100) + '%';
        });
      });
    }

    function renderLiveTabellone() {
      renderTabellone('liveTabelloneBody', { sort: 'nuclei', animate: true });
      renderRaceTrack('liveRaceTrack');
      if (document.getElementById('cardTabelloneBody')) {
        renderTabellone('cardTabelloneBody', { sort: 'nuclei', animate: false, bars: false, interactive: false });
      }
      if (!document.getElementById('tabelloneFs').classList.contains('hidden')) {
        renderTabellone('fsTabelloneBody', { sort: 'nuclei', animate: true });
        renderRaceTrack('fsRaceTrack');
      }
    }

    function renderEndTabellone() {
      renderTabellone('endTabelloneBody', { sort: endSortMode, animate: true, interactive: true });
    }

    function renderPodium() {
      const wrap = document.getElementById('podiumWrap');
      if (!wrap || !players.length) return;
      const ranked = [...players]
        .map(p => ({ p, nuclei: p.earned.size, score: p.score }))
        .sort((a, b) => b.nuclei - a.nuclei || b.score - a.score)
        .slice(0, 3);

      // ensure 3 slots visual (fill empty if <3 players)
      while (ranked.length < Math.min(3, players.length)) {
        ranked.push(null);
      }

      wrap.innerHTML = '';
      // order for display: 2nd, 1st, 3rd in DOM but CSS orders them
      const displayOrder = [];
      if (ranked[1]) displayOrder.push({ rank: 2, data: ranked[1] });
      if (ranked[0]) displayOrder.push({ rank: 1, data: ranked[0] });
      if (ranked[2]) displayOrder.push({ rank: 3, data: ranked[2] });

      // Actually build in rank order 1,2,3 and let CSS order handle podium layout
      // CSS: child1=1st (order2 center), child2=2nd (order1 left), child3=3rd (order3 right)
      const slots = [ranked[0], ranked[1], ranked[2]].filter(Boolean);
      // Rebuild as [1st, 2nd, 3rd] for CSS nth-child mapping
      const ordered = [ranked[0], ranked[1], ranked[2]];

      ordered.forEach((item, i) => {
        if (!item) return;
        const slot = document.createElement('div');
        slot.className = 'podium-slot';
        const rankNum = i + 1;
        const crown = rankNum === 1 ? '<div class="podium-crown">👑</div>' : '';
        const letter = (item.p.name || '?')[0].toUpperCase();
        const photoStyle = item.p.photo
          ? `background-image:url(${item.p.photo});background-size:cover;background-position:center;`
          : `background:${item.p.color}`;
        const photoClass = item.p.photo ? ' has-photo' : '';
        slot.innerHTML = `
          ${crown}
          <div class="podium-avatar${photoClass}" style="${photoStyle}">${item.p.photo ? '' : letter}</div>
          <div class="podium-name" style="color:${item.p.color}">${esc(item.p.name)}</div>
          <div class="podium-pts">${item.nuclei} nuclei · ${item.score} pt</div>
          <div class="podium-base">${rankNum}</div>
        `;
        wrap.appendChild(slot);
      });
    }

    function flashTabellone() {
      const t = document.getElementById('liveTabellone');
      if (t) {
        t.classList.remove('tb-confetti-flash');
        void t.offsetWidth;
        t.classList.add('tb-confetti-flash');
      }
    }


    function renderPlayersStrip() {
      // punti, lauree e turno anche sulle targhette del tabellone 3D
      if (gameMode === 'board' && players.length) window.Board3D?.update(players, currentPlayerIdx);
      const who = players[currentPlayerIdx];
      if (who) document.querySelectorAll('.turn-banner').forEach(b => {
        // stile pergamena/ottone: non sovrascrivere con il colore giocatore
        b.style.background = '';
        b.querySelector('span').textContent = who.name === 'Tu' ? 'Tocca a te' : `Tocca a ${who.name}`;
      });
      ['wheelPlayersStrip', 'cardPlayersStrip'].forEach(id => {
        const el = document.getElementById(id); if (!el) return; el.innerHTML = '';
        players.forEach((p, idx) => {
          const chip = document.createElement('div');
          chip.className = 'p-chip' + (idx === currentPlayerIdx ? ' active' : '');
          const orbs = CATS.map(c => `<span class="mini-orb ${p.earned.has(c.key)?'on':''}" style="${p.earned.has(c.key)?`background:${c.color};color:${c.color}`:''}"></span>`).join('');
          const botTag = p.isBot ? '<span class="bot-badge">BOT</span>' : '';
          const av = p.photo
            ? `<span class="p-chip-avatar" style="background-image:url(${p.photo})"></span>`
            : `<span class="p-chip-avatar" style="background:${p.color}"></span>`;
          chip.innerHTML = `<div class="p-chip-top"><span style="color:${p.color}">${av}${esc(p.name)}${botTag}</span><span>${p.score} pt</span></div><div class="p-mini-orbs">${orbs}</div>`;
          el.appendChild(chip);
        });
      });
      if (players[currentPlayerIdx]) {
        const cp = players[currentPlayerIdx];
        document.getElementById('turnBanner').innerHTML =
          `Turno di <span style="color:${cp.color}">${esc(cp.name)}</span> (${progressOf(cp)}/${winGoal} ${goalUnit()})`;
      }
      if (document.getElementById('liveTabelloneBody')) renderLiveTabellone();
    }

    function updateComboUI() {
      const cp = players[currentPlayerIdx];
      if (!cp) return;
      const txt = cp.streak >= 2
        ? `<span class="streak">🔥 COMBO x${cp.streak}</span> · Power-up pronti`
        : cp.streak === 1 ? `Streak 1 — ancora una per i power-up` : `Nessuna combo`;
      const w = document.getElementById('wheelCombo');
      const c = document.getElementById('cardCombo');
      if (w) w.innerHTML = txt;
      if (c) c.innerHTML = txt;
      updatePowerButtons();
    }

    function updatePowerButtons() {
      const cp = players[currentPlayerIdx];
      if (!cp) return;
      const p = cp.pwr || { f5050: 0, time: 0, skip: 0 };
      document.getElementById('cnt5050').textContent = p.f5050;
      document.getElementById('cntTime').textContent = p.time;
      document.getElementById('cntSkip').textContent = p.skip;
      const can = !answered && !currentIsBot() && !document.getElementById('cardScreen').classList.contains('hidden');
      document.getElementById('pwr5050').disabled = !can || p.f5050 <= 0;
      document.getElementById('pwrTime').disabled = !can || p.time <= 0;
      document.getElementById('pwrSkip').disabled = !can || p.skip <= 0;
    }

    function grantPowerUp(cp) {
      // random power on streak milestones
      if (cp.streak === 2 || (cp.streak > 2 && cp.streak % 2 === 0)) {
        const keys = ['f5050', 'time', 'skip'];
        const k = keys[Math.floor(Math.random() * keys.length)];
        cp.pwr[k] = (cp.pwr[k] || 0) + 1;
      }
      if (cp.streak >= 3) unlockAch('streak3');
      if (cp.streak >= 5) unlockAch('streak5');
    }

    function shuffle(arr) {
      const c = [...arr];
      for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
      return c;
    }
    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } window.Wow?.urgency(null); }

    // Wheel
    const spinBtn = document.getElementById('spinBtn');
    spinBtn.addEventListener('click', () => {
      if (!allQuestions().length) return;
      spinBtn.disabled = true; sfxSpin();
      const cp = players[currentPlayerIdx];
      let chosen;
      if (window._quickCat) {
        chosen = CATS.find(c => c.key === window._quickCat) || CATS[0];
      } else {
        const packCats = packCategories(activePack);
        const missing = packCats.filter(c => !cp.earned.has(c.key));
        const pool = (missing.length && Math.random() < 0.72) ? missing : packCats;
        chosen = pool[Math.floor(Math.random() * pool.length)];
      }
      const idx = CATS.findIndex(c => c.key === chosen.key);
      const offset = (360 - (idx * 60 + 30)) % 360;
      wheelAngle += 4 * 360 + ((offset - (wheelAngle % 360) + 360) % 360);
      document.getElementById('wheelSvg').style.transform = `rotate(${wheelAngle}deg)`;
      const token = turnToken;
      setTimeout(() => { spinBtn.disabled = false; if (token === turnToken) openTradingCard(chosen.key); }, 1650);
    });

    // ——— Bet You Know It: fase scommesse (PDF §7) ———
    function openBettingPhase(catKey) {
      currentBets = {};
      const others = players
        .map((p, i) => ({ p, i }))
        .filter(({ p, i }) => i !== currentPlayerIdx && !p.isBot);
      // Scommesse disattivate, un solo giocatore o tutti bot: si salta
      if (!betsOn || others.length === 0 || players.length < 2) {
        openTradingCard(catKey);
        return;
      }
      // Crea overlay scommesse
      let overlay = document.getElementById('betOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'betOverlay';
        overlay.className = 'bet-overlay';
        document.body.appendChild(overlay);
      }
      const cp = players[currentPlayerIdx];
      const cat = CAT_MAP[catKey] || CATS[0];
      overlay.innerHTML = `
        <div class="bet-panel">
          <h3>🎲 Bet You Know It</h3>
          <p class="bet-sub">Categoria: <b style="color:${cat.color}">${esc(catKey)}</b><br>
          Scommetti se <b style="color:${cp.color}">${esc(cp.name)}</b> risponderà correttamente</p>
          <div class="bet-list" id="betList"></div>
          <div class="bet-actions">
            <button class="cta primary" id="betConfirmBtn">Conferma scommesse &amp; Mostra domanda</button>
            <button class="cta" id="betSkipBtn">Salta scommesse</button>
            <button class="cta" id="betOffBtn">Disattiva scommesse</button>
          </div>
        </div>`;
      overlay.classList.remove('hidden');
      try { say('bets'); } catch (_) {}
      const list = document.getElementById('betList');
      others.forEach(({ p, i }) => {
        const row = document.createElement('div');
        row.className = 'bet-row';
        row.innerHTML = `
          <span class="bet-name" style="color:${p.color}">${esc(p.name)}</span>
          <div class="bet-btns">
            <button class="bet-btn" data-idx="${i}" data-choice="correct">✅ Indovina</button>
            <button class="bet-btn" data-idx="${i}" data-choice="wrong">❌ Sbaglia</button>
          </div>
          <span class="bet-tokens">${betTokens[i] || 0} 🎫</span>`;
        list.appendChild(row);
      });
      list.querySelectorAll('.bet-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.idx);
          const choice = btn.dataset.choice;
          currentBets[idx] = choice;
          list.querySelectorAll(`.bet-btn[data-idx="${idx}"]`).forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          try { sfxBet(); } catch (_) {}
        });
      });
      window._pendingBet = catKey; saveGame();
      const finishBet = () => {
        try { sfxClick(); } catch (_) {}
        overlay.classList.add('hidden');
        window._pendingBet = null;
        openTradingCard(catKey);
      };
      document.getElementById('betConfirmBtn').onclick = finishBet;
      document.getElementById('betOffBtn').onclick = () => { setBets(false); currentBets = {}; finishBet(); };
      document.getElementById('betSkipBtn').onclick = () => {
        currentBets = {};
        finishBet();
      };
    }

    function resolveBets(wasCorrect) {
      const results = [];
      Object.entries(currentBets).forEach(([idxStr, choice]) => {
        const idx = Number(idxStr);
        const p = players[idx];
        if (!p) return;
        const win = (choice === 'correct' && wasCorrect) || (choice === 'wrong' && !wasCorrect);
        if (win) {
          betTokens[idx] = (betTokens[idx] || 0) + 1;
          if (betTokens[idx] >= 3) {
            betTokens[idx] -= 3;
            const k = ['f5050', 'time', 'skip'][Math.floor(Math.random() * 3)];
            p.pwr[k] = (p.pwr[k] || 0) + 1;
            results.push(`${p.name}: 3 🎫 = 1 power-up`);
          } else results.push(`${p.name} +1 🎫`);
        } else if (choice) {
          // opzionale: perde fiche, ma per semplicità solo guadagno
          results.push(`${p.name} ✗`);
        }
      });
      currentBets = {};
      if (results.length && typeof showToast === 'function') {
        showToast('Scommesse: ' + results.join(' · '));
      }
      // Aggiorna UI token se presente
      renderBetTokens();
    }

    function renderBetTokens() {
      // opzionale: mostra gettoni nel player strip
      document.querySelectorAll('[data-bet-tokens]').forEach(el => {
        const idx = Number(el.dataset.betTokens);
        el.textContent = (betTokens[idx] || 0) + ' 🎫';
      });
    }

    function openTradingCard(catKey, saved = null, lifted = false) {
      const cp = players[currentPlayerIdx];
      let baseDiff = cp.diff;
      if (gameMode === 'board' && window._boardFinal && cp.diff !== 'bambini' && cp.diff !== 'ragazzi' && cp.diff !== 'esperto') {
        baseDiff = cp.finale?.marks.filter(Boolean).length === 3 ? 'esperto' : 'adulti';
      }
      // Difficoltà adattiva: alza/abbassa in base a streak e accuracy di categoria
      const useDiff = (!saved && adaptiveOn && !cp.isBot && baseDiff !== 'mista')
        ? adaptiveDifficulty(baseDiff, { streak: cp.streak || 0, byCat: stats.byCat, cat: catKey })
        : baseDiff;
      const q = saved ? saved.q : pickQuestion(catKey, useDiff, { lockCat: true });
      if (!q) return;
      if (!saved) markQuestionUsed(q);
      currentQuestion = q;
      answered = false;
      resetCardFlip();

      const ci = CAT_MAP[q.categoria] || CATS[0];
      document.getElementById('tcCat').textContent = q.categoria;
      document.getElementById('tcCat').style.background = ci.color;
      document.getElementById('tcRarity').textContent = (q.difficolta === 'adulti' || q.difficolta === 'esperto') ? '★ ULTRA RARE' : '✦ HOLO EDITION';
      document.getElementById('tcArt').style.setProperty('--card-glow', ci.color);
      document.getElementById('tcIcon').innerHTML = ci.svg;
      document.getElementById('tcDiff').textContent = q.difficolta.toUpperCase() + (useDiff !== baseDiff && !saved ? ' · ADAPT' : '');
      document.getElementById('tcCode').textContent = `#${q.id.toUpperCase()}`;
      document.getElementById('tcQuestion').textContent = q.domanda;
      document.getElementById('tcPlayer').textContent = `Turno: ${cp.name}`;
      document.getElementById('feedbackBar').textContent = '';
      document.getElementById('nextTurnBtn').classList.add('hidden');
      document.getElementById('tcExplain').classList.add('hidden');
      updateReportBtn();
      resetTilt();
      // Voice: leggi la domanda (se attiva e non è bot)
      if (voiceOn && !cp.isBot && !saved) {
        try { speakQuestion(q, false); } catch (_) {}
      }

      const opts = document.getElementById('tcOptions'); opts.innerHTML = '';
      const keys = ['A', 'B', 'C', 'D'];
      shuffle([...q.opzioni]).forEach((opt, i) => {
        const b = document.createElement('button'); b.className = 'tc-opt';
        b.dataset.answer = opt; b.dataset.key = keys[i];
        b.innerHTML = `<span class="tc-key">${keys[i]}</span><span>${esc(opt)}</span>`;
        b.addEventListener('click', () => answerCard(b, opt, q));
        opts.appendChild(b);
      });

      renderPlayersStrip(); updateComboUI(); show('card'); window.scrollTo(0, 0);
      const card3d = document.getElementById('tradingCard');
      if (card3d) {
        card3d.classList.remove('reveal-3d', 'flip-3d', 'flip-x-3d', 'wow-glow', 'wow-bad', 'float-3d', 'deal-left', 'deal-right', 'exit-3d');
        void card3d.offsetWidth;
        // Alterna ingresso: cinematic / deal left / deal right
        window._cardAnimN = (window._cardAnimN || 0) + 1;
        const n = window._cardAnimN % 3;
        const enter = n === 0 ? 'reveal-3d' : n === 1 ? 'deal-left' : 'deal-right';
        card3d.classList.add(enter);
        try { sfxCardReveal(); } catch (_) {}
        // dopo l'ingresso, leggero float 3D
        clearTimeout(window._floatT);
        window._floatT = setTimeout(() => {
          if (!answered && card3d.isConnected) {
            card3d.classList.remove('reveal-3d', 'deal-left', 'deal-right');
            card3d.classList.add('float-3d');
          }
        }, 950);
      }
      timeLeft = saved ? saved.timeLeft : questionTime;
      const fill = document.getElementById('timerFill'); fill.style.transform = `scaleX(${Math.min(1, Math.max(0, timeLeft / questionTime))})`;
      if (saved) document.querySelectorAll('.tc-opt').forEach(b => { if ((saved.hidden || []).includes(b.dataset.answer)) b.classList.add('hidden-opt'); });
      updatePowerButtons();
      let _lastTickSec = Math.ceil(timeLeft);
      timerId = setInterval(() => {
        timeLeft -= 0.1;
        window.Wow?.urgency(timeLeft);
        fill.style.transform = `scaleX(${Math.max(0, timeLeft / questionTime)})`;
        const sec = Math.ceil(timeLeft);
        if (sec !== _lastTickSec && sec > 0 && sec <= 5) {
          _lastTickSec = sec;
          try { sfxTick(sec <= 3); } catch (_) {}
        }
        if (timeLeft <= 0) { stopTimer(); handleTimeout(q); }
      }, 100);
      saveGame();
      if (typeof currentIsBot === 'function' && currentIsBot()) botPlayCard(q);
    }

    function showExplain(q) {
      const el = document.getElementById('tcExplain');
      el.textContent = q?.spiegazione || '';
      el.classList.toggle('hidden', !q?.spiegazione);
    }
    function logWrong(q, chosen) {
      const p = players[currentPlayerIdx];
      if (!p || p.isBot) return;
      wrongLog.push({ player: p.name, domanda: q.domanda, data: chosen || 'tempo scaduto',
        giusta: q.risposta_corretta, spiegazione: q.spiegazione || '' });
    }
    function renderRecap() {
      const box = document.getElementById('recapBox');
      box.classList.toggle('hidden', !wrongLog.length);
      document.getElementById('recapTitle').textContent = `Rivedi gli errori (${wrongLog.length})`;
      document.getElementById('recapList').innerHTML = wrongLog.map(w => `
        <div class="recap-item">
          <b>${esc(w.domanda)}</b>
          <span>${esc(w.player)}: ${esc(w.data)}</span>
          <span class="recap-ok">Risposta giusta: ${esc(w.giusta)}</span>
          ${w.spiegazione ? `<small>${esc(w.spiegazione)}</small>` : ''}
        </div>`).join('');
    }
    function updateReportBtn() {
      const on = currentQuestion && reported[currentQuestion.id];
      document.getElementById('reportBtn').textContent = on ? 'Segnalata: annulla' : 'Segnala domanda';
    }
    document.getElementById('reportBtn').addEventListener('click', () => {
      const q = currentQuestion;
      if (!q) return;
      if (reported[q.id]) delete reported[q.id];
      else reported[q.id] = { domanda: q.domanda, risposta: q.risposta_corretta };
      saveReported(); updateReportBtn();
    });
    function renderReported() {
      const ids = Object.keys(reported);
      document.getElementById('reportedTitle').textContent = `Domande segnalate (${ids.length})`;
      document.getElementById('copyReportedBtn').classList.toggle('hidden', !ids.length);
      const list = document.getElementById('reportedList'); list.innerHTML = '';
      ids.forEach(id => {
        const row = document.createElement('div'); row.className = 'custom-item';
        row.innerHTML = `<span>${esc(reported[id].domanda)} <small>(${esc(reported[id].risposta)})</small></span><button class="del-btn">Ripristina</button>`;
        row.querySelector('button').onclick = () => { delete reported[id]; saveReported(); renderReported(); };
        list.appendChild(row);
      });
    }
    document.getElementById('copyReportedBtn').addEventListener('click', async (e) => {
      const text = Object.entries(reported).map(([id, r]) => `${id}: ${r.domanda} (${r.risposta})`).join('\n');
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Elenco copiato'; }
      catch { prompt('Copia l\'elenco:', text); }
    });
    function setBets(on) {
      betsOn = on;
      try { localStorage.setItem('orbita_bets', on ? 'on' : 'off'); } catch {}
      document.querySelectorAll('#betGrid .rule-btn').forEach(b => b.classList.toggle('active', (b.dataset.bets === 'on') === on));
      document.getElementById('tcBonus').classList.toggle('hidden', !on);
    }
    document.querySelectorAll('#betGrid .rule-btn').forEach(b => b.addEventListener('click', () => setBets(b.dataset.bets === 'on')));
    setBets(betsOn);

    function markCorrectOptions(q) {
      document.querySelectorAll('.tc-opt').forEach(b => {
        b.disabled = true;
        if (b.dataset.answer === q.risposta_corretta) b.classList.add('correct');
      });
    }

    function handleTimeout(q) {
      if (answered) return;
      answered = true;
      markCorrectOptions(q);
      players[currentPlayerIdx].streak = 0;
      if (!finaleMark(false) && gameMode === 'board') {
        const cp2 = players[currentPlayerIdx];
        const back = window._boardKind === 'trap' ? 2 : 1;
        cp2.boardPos = ((cp2.boardPos || 0) - back + BOARD_SIZE * 3) % BOARD_SIZE;
        renderBoardTokens();
        window._extraTurn = false;
      }
      stats.wrong++; if (q) recordCatResult(q.categoria, false); saveStats();
      burst('#f59e0b', 22, { spread: 0.6 });
      flashScreen('err'); shakeScreen();
      wowText('⏱ TEMPO!', '#fbbf24');
      try { sfxTimeout(); } catch (_) { sfxWrong(); } haptic(30);
      document.getElementById('feedbackBar').style.color = 'var(--err)';
      document.getElementById('feedbackBar').textContent = `Tempo scaduto! Era: ${q.risposta_corretta}\n${say('timeout')}`;
      note('fx', { ok: false, late: true });
      setTimeout(() => flipCardToBack(q, false), 280);
      resolveBets(false);
      logWrong(q); showExplain(q);
      document.getElementById('nextTurnBtn').classList.add('hidden');
      updateComboUI(); saveGame();
      if (typeof botMaybeNext === 'function') botMaybeNext();
    }


    function resetCardFlip() {
      const card = document.getElementById('tradingCard');
      if (!card) return;
      card.classList.remove('is-flipped', 'is-flipping', 'tap-to-continue');
    }

    function populateCardBack(q, correct) {
      const cat = document.getElementById('tcBackCat');
      const res = document.getElementById('tcBackResult');
      const ans = document.getElementById('tcBackAnswer');
      const exp = document.getElementById('tcBackExplain');
      const expLab = document.getElementById('tcBackExplainLabel');
      const pl = document.getElementById('tcBackPlayer');
      const inner = document.querySelector('.tc-inner-back');
      if (cat) {
        cat.textContent = q.categoria || '';
        const ci = CAT_MAP[q.categoria];
        if (ci) cat.style.background = ci.color;
      }
      if (res) {
        res.textContent = correct ? '✓ CORRETTO' : '✗ SBAGLIATO';
        res.style.color = correct ? '#4ade80' : '#f87171';
      }
      if (ans) ans.textContent = q.risposta_corretta || '—';
      const hasExp = !!(q.spiegazione && String(q.spiegazione).trim());
      if (expLab) expLab.style.display = hasExp ? '' : 'none';
      if (exp) {
        exp.textContent = hasExp ? q.spiegazione : '';
        exp.style.display = hasExp ? '' : 'none';
      }
      if (pl) {
        const cp = players[currentPlayerIdx];
        pl.textContent = cp ? cp.name : '';
      }
      if (inner) inner.classList.toggle('is-wrong-back', !correct);
    }

    function flipCardToBack(q, correct) {
      const card = document.getElementById('tradingCard');
      if (!card) return;
      populateCardBack(q, correct);
      card.classList.remove('float-3d', 'reveal-3d', 'deal-left', 'deal-right', 'flip-3d');
      card.classList.add('is-flipping');
      void card.offsetWidth;
      requestAnimationFrame(() => {
        card.classList.add('is-flipped');
        card.classList.add('tap-to-continue');
        try { sfxCardFlip(); } catch (_) {}
        setTimeout(() => card.classList.remove('is-flipping'), 800);
      });
    }

    function continueAfterCard() {
      if (!answered) return;
      const cardScreen = document.getElementById('cardScreen');
      if (cardScreen && cardScreen.classList.contains('hidden')) return;
      if (window._dailyRun) {
        // un doppio tocco sulla risposta non deve saltare la spiegazione
        if (Date.now() - (window._dailyAnsweredAt || 0) > 700) openDailyCard();
        return;
      }
      // evita doppi tap
      if (window._continuing) return;
      window._continuing = true;
      try { advanceTurn(); } finally {
        setTimeout(() => { window._continuing = false; }, 400);
      }
    }

    function answerCard(btn, chosen, q) {
      if (answered) return;
      // prevent human answering during pure bot wait... already disabled
      answered = true;
      stopTimer();
      const scene = document.querySelector('.tc-scene');
      if (scene) scene.classList.remove('bot-turn');
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      const cardEl = document.getElementById('tradingCard');
      /* flip gestito dopo esito con flipCardToBack */
      const cp = players[currentPlayerIdx], fb = document.getElementById('feedbackBar');
      const inFinale = finaleMark(chosen === q.risposta_corretta);
      // classifica prima della risposta (per "Sorpasso")
      const rankBefore = [...players]
        .map((p, i) => ({ i, n: p.earned?.size || 0, s: p.score || 0 }))
        .sort((a, b) => b.n - a.n || b.s - a.s)
        .findIndex(r => r.i === currentPlayerIdx);

      let cheer = '';
      if (chosen === q.risposta_corretta) {
        btn.classList.add('correct'); cp.streak++;
        const pts = 10 + Math.round(Math.max(0, timeLeft)) + cp.streak * 5;
        cp.score += pts;
        cp.catCorrect = (cp.catCorrect || 0) + 1;
        let isNew = false;
        if (gameMode === 'board') {
          if (window._boardHq) {
            isNew = !cp.earned.has(q.categoria);
            cp.earned.add(q.categoria);
          }
        } else {
          isNew = !cp.earned.has(q.categoria);
          cp.earned.add(q.categoria);
        }
        if (gameMode === 'board' && window._boardHq && isNew && typeof showToast === 'function') {
          showToast('💎 Spicchio conquistato: ' + q.categoria);
        }
        try {
          {
            const key = gameMode === 'board' && window._boardHq && isNew ? 'wedge' : cp.streak >= 3 ? 'combo' : 'correct';
            cheer = say(key, cp.name);
          }
        } catch (_) {}
        // Sorpasso in classifica
        try {
          const rankAfter = [...players]
            .map((p, i) => ({ i, n: p.earned?.size || 0, s: p.score || 0 }))
            .sort((a, b) => b.n - a.n || b.s - a.s)
            .findIndex(r => r.i === currentPlayerIdx);
          if (rankBefore > 0 && rankAfter === 0) say('overtakes', cp.name);
        } catch (_) {}
        // Board advanced rules
        if (gameMode === 'board') {
          if (window._boardKind === 'boost' && !missingHq(cp, ((cp.boardPos || 0) + 1) % BOARD_SIZE)) {
            cp.boardPos = ((cp.boardPos || 0) + 1) % BOARD_SIZE;
            renderBoardTokens();
            if (typeof showToast === 'function') showToast('🚀 Boost +1 casella!');
          }
          if (window._lastDoubles) {
            window._extraTurn = true;
            if (typeof showToast === 'function') showToast('✨ Risposta ok: turno extra!');
          }
        }

        unlockedAlbum.add(q.id); saveAlbum();
        grantPackProgress(true);
        stats.correct++; recordCatResult(q.categoria, true); saveStats();
        grantPowerUp(cp);
        if (cp.earned.size >= 6) unlockAch('full_cat');
        const col = CAT_MAP[q.categoria]?.color || '#a855f7';
        const r = btn.getBoundingClientRect();
        if (!isNew) burst(col, 36, { x: r.left + r.width / 2, y: r.top + r.height / 2, spread: .8 });
        window.Wow?.points(btn, pts);
        if (isNew) {
          try { sfxWedge(); } catch (_) {}
          window.Wow?.wedge(CATS, cp.earned, q.categoria, cp.name);
          setTimeout(() => haptic(40), 750);
        } else if (cp.streak >= 3) try { sfxCombo(cp.streak); } catch (_) {}
          window.Wow?.combo(cp.streak);
        flashScreen(isNew ? 'gold' : 'ok');
        const tc = document.getElementById('tradingCard');
        if (tc) { tc.classList.remove('wow-glow', 'float-3d'); void tc.offsetWidth; tc.classList.add('wow-glow'); }
        setTimeout(() => flipCardToBack(q, true), 380);
        sfxCorrect(); haptic(15);
        fb.style.color = 'var(--ok)';
        fb.textContent = (isNew
          ? `${cp.name === 'Tu' ? 'Hai conquistato' : cp.name + ' conquista'} ${q.categoria}! (+${pts} pt)`
          : `Esatto! Carta in Album (+${pts} pt)`) + '\n' + cheer;
        note('fx', { ok: true, pts, combo: cp.streak, wedge: isNew ? { cat: q.categoria, name: cp.name, earned: [...cp.earned] } : null });
      } else {
        btn.classList.add('wrong'); cp.streak = 0;
        let roast = '';
        try { roast = say('wrong', cp.name); } catch (_) {}
        if (gameMode === 'board' && !inFinale) {
          const back = window._boardKind === 'trap' ? 2 : 1;
          cp.boardPos = ((cp.boardPos || 0) - back + BOARD_SIZE * 3) % BOARD_SIZE;
          renderBoardTokens();
          if (typeof showToast === 'function') {
            showToast(window._boardKind === 'trap' ? '⚠️ Trappola: -2 caselle' : '↩️ Indietro di 1');
          }
          window._extraTurn = false;
          window._lastDoubles = false;
        }
        markCorrectOptions(q);
        stats.wrong++; recordCatResult(q.categoria, false); saveStats();
        grantPackProgress(false);
        burst('#ef4444', 28, { spread: 0.75 });
        flashScreen('err'); shakeScreen();
        wowText('✗ OPS!', '#f87171');
        const tcBad = document.getElementById('tradingCard');
        if (tcBad) { tcBad.classList.remove('wow-bad', 'float-3d'); void tcBad.offsetWidth; tcBad.classList.add('wow-bad'); }
        setTimeout(() => flipCardToBack(q, false), 380);
        sfxWrong(); haptic(40);
        fb.style.color = 'var(--err)';
        fb.textContent = `Sbagliato! Era: ${q.risposta_corretta}\n${roast}`;
        note('fx', { ok: false });
      }
      // Bet You Know It: risolvi scommesse
      resolveBets(chosen === q.risposta_corretta);
      if (chosen !== q.risposta_corretta) logWrong(q, chosen);
      showExplain(q);
      renderPlayersStrip(); updateComboUI();
      document.getElementById('nextTurnBtn').classList.add('hidden');
      flashTabellone();
      saveGame();
      if (typeof botMaybeNext === 'function') botMaybeNext();
    }

    // Power-ups
    document.getElementById('pwr5050').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.f5050 || 0) <= 0 || !currentQuestion) return;
      cp.pwr.f5050--; unlockAch('power_use'); sfxPower(); haptic(10);
      const wrong = [...document.querySelectorAll('.tc-opt')]
        .filter(b => b.dataset.answer !== currentQuestion.risposta_corretta && !b.classList.contains('hidden-opt'));
      shuffle(wrong).slice(0, 2).forEach(b => b.classList.add('hidden-opt'));
      updatePowerButtons(); saveGame();
    });
    document.getElementById('pwrTime').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.time || 0) <= 0) return;
      cp.pwr.time--; unlockAch('power_use'); sfxPower();
      timeLeft = Math.min(questionTime + 10, timeLeft + 10);
      document.getElementById('timerFill').style.transform = `scaleX(${Math.min(1, timeLeft / questionTime)})`;
      updatePowerButtons(); saveGame();
    });
    document.getElementById('pwrSkip').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.skip || 0) <= 0) return;
      cp.pwr.skip--; unlockAch('power_use'); sfxPower();
      answered = true; stopTimer();
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      document.getElementById('feedbackBar').style.color = 'var(--muted)';
      document.getElementById('feedbackBar').textContent = 'Carta saltata.';
      showExplain(currentQuestion);
      document.getElementById('nextTurnBtn').classList.add('hidden');
      const card = document.getElementById('tradingCard');
      if (card && currentQuestion) {
        setTimeout(() => flipCardToBack(currentQuestion, false), 200);
      }
      updatePowerButtons(); saveGame();
      if (typeof botMaybeNext === 'function') botMaybeNext();
    });

    // Keyboard
    document.addEventListener('keydown', (e) => {
      if (document.getElementById('cardScreen').classList.contains('hidden')) {
        if ((e.code === 'Space' || e.code === 'Enter') && !document.getElementById('nextTurnBtn').classList.contains('hidden')) {
          // ignore outside card
        }
        return;
      }
      if (answered) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (typeof currentIsBot === 'function' && currentIsBot()) return;
          continueAfterCard();
        }
        return;
      }
      if (typeof currentIsBot === 'function' && currentIsBot()) return;
      if (botThinking) return;
      const map = { KeyA: 'A', KeyB: 'B', KeyC: 'C', KeyD: 'D' };
      const k = map[e.code];
      if (!k) return;
      const btn = document.querySelector(`.tc-opt[data-key="${k}"]:not(.hidden-opt)`);
      if (btn && !btn.disabled) btn.click();
    });

    document.getElementById('nextTurnBtn').addEventListener('click', () => window._dailyRun ? continueAfterCard() : advanceTurn());
    // Tocca la carta (retro) per proseguire
    document.getElementById('tradingCard')?.addEventListener('click', (e) => {
      const card = e.currentTarget;
      if (!card.classList.contains('is-flipped')) return;
      if (card.classList.contains('is-flipping')) return;
      if (!answered) return;
      e.preventDefault();
      continueAfterCard();
    });
    // Vista in sola lettura per il gioco online (online.js)
    window.SophiaSfx = sfx;
    window.SophiaGame = {
      // scelte arrivate dalla stanza online; null = torna a quelle salvate
      setLooks: (list) => {
        if (!list) {
          try { const s = JSON.parse(localStorage.getItem('orbita_looks')); if (s?.length === looks.length) looks = s; } catch {}
          return;
        }
        list.slice(0, looks.length).forEach((l, i) => { if (l) looks[i] = { ...looks[i], ...l }; });
      },
      resizePhoto: (file) => resizePhotoToDataURL(file, 96),
      timeLeft: () => Math.max(0, timeLeft),
      // quello che serve a ridisegnare le stesse schermate su un altro telefono
      model: () => ({
        mode: gameMode, goal: winGoal, world: boardWorldMode, quick: window._quickCat || null,
        turn: currentPlayerIdx, time: [Math.ceil(Math.max(0, timeLeft)), questionTime], live,
        players: players.map(p => ({
          name: p.name, color: p.color, token: p.token, photo: p.photo || null, score: p.score || 0,
          boardPos: p.boardPos || 0, streak: p.streak || 0, isBot: !!p.isBot, catCorrect: p.catCorrect || 0,
          earned: [...(p.earned || [])], pwr: p.pwr,
        })),
        end: lastEndSnapshot,
      }),
      mirror: {
        on: () => mirroring,
        apply(m) {
          if (!mirroring) {
            if (inMatch) { saveGame(); leaveMatch(); }
            mirrorKeep = { players, currentPlayerIdx, gameMode, winGoal, boardWorldMode, lastEndSnapshot, quick: window._quickCat };
            mirroring = true;
            document.getElementById('betOverlay')?.classList.add('hidden');
          }
          gameMode = m.mode; winGoal = m.goal; window._quickCat = m.quick;
          if (boardWorldMode !== m.world) {
            boardWorldMode = m.world;
            window.Board3D?.setWorldMode?.(boardWorldMode);
            syncBoardWorldUI();
          }
          players = m.players.map(p => ({ ...p, earned: new Set(p.earned) }));
          currentPlayerIdx = m.turn;
          setSoloClass();
        },
        screen(name) {
          if (!screens[name].classList.contains('hidden')) return;
          show(name);
          if (name === 'wheel') setBoardModeUI(gameMode === 'board');
          if (name === 'card') window.scrollTo(0, 0);
        },
        redraw() {
          renderPlayersStrip(); updateComboUI();
          if (gameMode === 'board' && !screens.wheel.classList.contains('hidden')) renderBoardTokens();
        },
        roll(v1, v2) {
          try { ensureAudio(); } catch (_) {}
          sfxDice();
          Promise.resolve(window.Board3D?.roll(v1, v2)).then(() => {
            if (!mirroring) return;
            setDiceFace(document.getElementById('dice1'), v1);
            setDiceFace(document.getElementById('dice2'), v2);
            sfxDiceLand(v1);
          });
        },
        card(cat) {
          document.getElementById('tcIcon').innerHTML = (CAT_MAP[cat] || CATS[0]).svg;
          document.getElementById('tcArt').style.setProperty('--card-glow', (CAT_MAP[cat] || CATS[0]).color);
          const card = document.getElementById('tradingCard');
          resetTilt();
          card.classList.remove('reveal-3d', 'deal-left', 'deal-right', 'wow-glow', 'wow-bad', 'float-3d');
          void card.offsetWidth;
          card.classList.add('reveal-3d');
          sfxCardReveal();
        },
        fx(f) {
          const card = document.getElementById('tradingCard');
          card.classList.remove('wow-glow', 'wow-bad', 'float-3d', 'reveal-3d'); void card.offsetWidth;
          card.classList.add(f.ok ? 'wow-glow' : 'wow-bad');
          if (f.ok) {
            const won = f.wedge;
            if (won) { sfxWedge(); window.Wow?.wedge(CATS, new Set(won.earned), won.cat, won.name); }
            else { burst(players[currentPlayerIdx]?.color || '#a855f7', 36, { spread: .8 }); window.Wow?.combo(f.combo); }
            window.Wow?.points(card, f.pts);
            flashScreen(won ? 'gold' : 'ok'); sfxCorrect();
          } else {
            burst(f.late ? '#f59e0b' : '#ef4444', 28, { spread: .75 });
            flashScreen('err'); shakeScreen(); wowText(f.late ? '⏱ TEMPO!' : '✗ OPS!', '#f87171');
            f.late ? sfxTimeout() : sfxWrong();
          }
        },
        say: comment,
        toast: showToast,
        flip: sfxCardFlip,
        step: () => sfxBoardStep(1, true),
        read: (domanda) => { if (voiceOn) speakQuestion({ domanda }, false); },
        orbit: (i) => window.Board3D?.orbit?.(i),
        end(end, title, sub) {
          show('end');
          lastEndSnapshot = end;
          document.getElementById('endTitle').textContent = title;
          document.getElementById('endSub').textContent = sub;
          document.getElementById('recapBox').classList.add('hidden');
          document.getElementById('leaderboard').innerHTML = '';
          renderPodium(); renderEndTabellone();
          const winner = players.find(p => p.name === end?.winner);
          if (winner) celebrateWin(winner);
        },
        stop() {
          if (!mirroring) return;
          window.Wow?.close?.();
          ({ players, currentPlayerIdx, gameMode, winGoal, lastEndSnapshot } = mirrorKeep);
          window._quickCat = mirrorKeep.quick;
          boardWorldMode = mirrorKeep.boardWorldMode;
          window.Board3D?.setWorldMode?.(boardWorldMode);
          syncBoardWorldUI(); setSoloClass();
          mirroring = false; mirrorKeep = null;
          show('step1');
        },
      },
      state: () => ({
        inMatch, turn: currentPlayerIdx,
        ring: boardPositions.map(s => CAT_MAP[s.catKey]?.color || '#888'),
        players: players.map(p => ({
          name: p.name, color: p.color, score: p.score || 0, pos: p.boardPos || 0,
          earned: [...(p.earned || [])].map(k => CAT_MAP[k]?.color || '#888'),
        })),
      }),
    };

    // Anche feedback bar sotto la carta
    document.getElementById('feedbackBar')?.addEventListener('click', () => {
      if (answered) continueAfterCard();
    });
    // Gran Finale: 6 domande, una per colore. 4 giuste vincono, al 3° errore si riprova al giro dopo
    const FINAL_WIN = 4, FINAL_ERR = 3;
    const finaleReady = p => gameMode === 'board' && p && p.earned.size >= 6 && !p.finalOk;
    function finalePanel(title, text, button, action) {
      document.getElementById('finaleOverlay')?.remove();
      const cp = players[currentPlayerIdx], f = cp.finale, token = turnToken;
      const gems = (f ? f.order : CATS.map(c => c.key)).map((k, i) => {
        const st = f?.marks[i];
        return `<i class="${st === true ? 'ok' : st === false ? 'ko' : ''}" style="--g:${CAT_MAP[k].color}">${st === false ? '✕' : ''}</i>`;
      }).join('');
      const o = document.createElement('div');
      o.id = 'finaleOverlay'; o.className = 'bet-overlay finale';
      o.innerHTML = `<div class="bet-panel" role="dialog" aria-modal="true">
        <img src="img/trophy.svg" alt="" class="finale-cup">
        <h3>${title}</h3><p class="bet-sub"><b style="color:${cp.color}">${esc(cp.name)}</b><br>${text}</p>
        <div class="finale-gems">${gems}</div>
        <button type="button" class="cta primary">${button}</button></div>`;
      document.body.appendChild(o);
      const b = o.querySelector('button');
      b.onclick = () => { if (!o.isConnected || token !== turnToken) return; o.remove(); action(); };
      if (cp.isBot) setTimeout(() => b.click(), 1800);
    }
    function finaleStep() {
      const cp = players[currentPlayerIdx];
      currentQuestion = null; setDiceEnabled(false);
      window._extraTurn = window._lastDoubles = false;
      const f = cp.finale;
      if (!f) {
        try { sfxHqLand(); } catch (_) {}
        return finalePanel('Il Gran Finale', `Sei colori, sei domande. Con ${FINAL_WIN} risposte giuste la coppa è tua, al ${FINAL_ERR}° errore ti fermi.`, 'Inizia la sfida', () => {
          cp.finale = { order: shuffle(CATS.map(c => c.key)), marks: [] };
          saveGame(); finaleAsk();
        });
      }
      const ok = f.marks.filter(Boolean).length, err = f.marks.length - ok;
      if (ok >= FINAL_WIN) {
        try { sfxWin(); sfxTriumph(); } catch (_) {}
        return finalePanel('La corona è tua', `${ok} risposte giuste al Gran Finale.`, 'Alza la coppa', () => {
          cp.finalOk = true; cp.finale = null; advanceTurn();
        });
      }
      if (err >= FINAL_ERR) return finalePanel('Finale sfumato', 'Gli spicchi restano tuoi: riprovi al prossimo turno.', 'Passa il turno', () => {
        cp.finale = null; cp.finaleLost = true; saveGame(); advanceTurn();
      });
      const last = ok === FINAL_WIN - 1;
      finalePanel(last ? 'Domanda per la vittoria' : `Domanda ${f.marks.length + 1} di 6`,
        `Giuste ${ok} su ${FINAL_WIN} · errori ${err} su ${FINAL_ERR}<br>Ora tocca a <b>${esc(f.order[f.marks.length])}</b>`,
        last ? 'Gioco tutto' : 'Prossima domanda', finaleAsk);
    }
    function finaleAsk() {
      const f = players[currentPlayerIdx].finale;
      currentBets = {};
      window._boardHq = false; window._boardKind = 'normal'; window._boardFinal = true;
      openTradingCard(f.order[f.marks.length]);
    }
    function finaleMark(ok) {
      const f = players[currentPlayerIdx]?.finale;
      if (gameMode !== 'board' || !f) return false;
      f.marks.push(ok); return true;
    }

    // il presentatore chiama chi gioca (nelle squadre anche il componente)
    // a inizio partita si estrae la vittima dei commenti (mai un bambino, serve un avversario)
    function pickVictim() {
      players.forEach(p => { p.target = false; });
      const pool = players.filter(p => !p.isBot && p.diff !== 'bambini');
      if (players.length < 2 || !pool.length) return;
      const v = pool[Math.floor(Math.random() * pool.length)];
      v.target = true;
      const text = `Estrazione fatta: stasera ce l'ho con ${v.name.replace(' · ', ', ')}. Tutti gli altri, siete splendidi.`;
      // un attimo di attesa: chi guarda dalla stanza online deve aver già ricevuto la partita
      setTimeout(() => { if (!inMatch) return; showToast(text, 5000); comment(text); note('say', { text }); }, 1500);
      return true;
    }
    function announceTurn() {
      const p = players[currentPlayerIdx];
      if (p) try { say('yourTurn', p.name); } catch (_) {}
    }
    function advanceTurn() {
      const fp = players[currentPlayerIdx];
      if (finaleReady(fp) && !fp.finaleLost) return finaleStep();
      const winner = players.find(p => {
        if (gameMode === 'board') return p.earned.size >= 6 && p.finalOk;
        return progressOf(p) >= winGoal;
      });

      if (winner) {
        if (gameMode === 'board' && !winner._orbited && window.Board3D?.orbit) {
          winner._orbited = true;
          note('orbit', { i: players.indexOf(winner) });
          show('wheel');
          renderBoardTokens();
          setDiceEnabled(false);
          const token = turnToken;
          window.Board3D.orbit(players.indexOf(winner)).then(() => { if (token === turnToken) advanceTurn(); });
          return;
        }
        celebrateWin(winner);
        inMatch = false; turnToken++; stopMatchTimer();
        stats.games++; saveStats(); if (!winner.isBot) unlockAch('win_game'); clearSave();
        pushHistory({
          ts: Date.now(), winner: winner.name, color: winner.color,
          players: players.length, goal: winGoal, score: winner.score
        });
        window._quickCat = null;
        lastEndSnapshot = {
          winner: winner.name, color: winner.color, goal: winGoal,
          board: [...players].sort((a,b) => b.earned.size - a.earned.size || b.score - a.score)
            .map(p => ({ name: p.name, color: p.color, nuclei: p.earned.size, score: p.score }))
        };
        document.getElementById('endTitle').textContent = winner.name === 'Tu' ? 'Hai vinto!' : `${winner.name} vince!`;
        document.getElementById('endSub').textContent = `Obiettivo ${winGoal} ${goalUnit()} raggiunto.`;
        const lb = document.getElementById('leaderboard'); if (lb) { lb.innerHTML = '';
        lastEndSnapshot.board.forEach((p, i) => {
          const r = document.createElement('div'); r.className = 'lb-row';
          r.innerHTML = `<span>#${i+1} <span style="color:${p.color}">${esc(p.name)}</span></span><span>${p.nuclei}/${winGoal} · ${p.score} pt</span>`;
          lb.appendChild(r);
        }); }
        show('end');
        renderPodium();
        endSortMode = 'nuclei';
        const sortBtn = document.getElementById('endTbSort');
        if (sortBtn) sortBtn.textContent = 'Ordina: Nuclei';
        renderEndTabellone();
      } else {
        currentQuestion = null;
        if (gameMode === 'board' && window._extraTurn) {
          window._extraTurn = false;
          window._lastDoubles = false;
          if (typeof showToast === 'function') showToast('🔁 Turno extra!');
        } else {
          players[currentPlayerIdx].finaleLost = false;
          nextMember(players[currentPlayerIdx]);
          currentPlayerIdx = (currentPlayerIdx + 1) % players.length;
          if (gameMode === 'board' && currentPlayerIdx === 0) hqRounds++;
          window._lastDoubles = false;
          window._extraTurn = false;
        }
        renderPlayersStrip(); updateComboUI(); show('wheel');
        setBoardModeUI(gameMode === 'board');
        saveGame();
        announceTurn();
        if (finaleReady(players[currentPlayerIdx])) finaleStep();
        else maybeAskHq(botMaybeSpin);
      }
    }

    // Share result PNG
    document.getElementById('shareResultBtn').addEventListener('click', () => {
      if (!lastEndSnapshot) return;
      const c = document.createElement('canvas'); c.width = 720; c.height = 900;
      const g = c.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 720, 900);
      bg.addColorStop(0, '#0f172a'); bg.addColorStop(1, '#1e1b4b');
      g.fillStyle = bg; g.fillRect(0, 0, 720, 900);
      g.fillStyle = '#f8fafc'; g.font = 'bold 36px system-ui'; g.textAlign = 'center';
      g.fillText('Orbita Quiz', 360, 70);
      g.fillStyle = lastEndSnapshot.color; g.font = 'bold 42px system-ui';
      g.fillText(lastEndSnapshot.winner + ' vince!', 360, 140);
      g.fillStyle = '#94a3b8'; g.font = '20px system-ui';
      g.fillText(`Obiettivo ${lastEndSnapshot.goal} nuclei`, 360, 180);
      g.textAlign = 'left';
      lastEndSnapshot.board.forEach((p, i) => {
        const y = 260 + i * 70;
        g.fillStyle = 'rgba(255,255,255,0.06)';
        roundRect(g, 60, y - 30, 600, 56, 14); g.fill();
        g.fillStyle = p.color; g.font = 'bold 24px system-ui';
        g.fillText(`#${i+1} ${p.name}`, 80, y + 5);
        g.fillStyle = '#e2e8f0'; g.textAlign = 'right';
        g.fillText(`${p.nuclei} nuclei · ${p.score} pt`, 640, y + 5);
        g.textAlign = 'left';
      });
      g.fillStyle = '#64748b'; g.font = '16px system-ui'; g.textAlign = 'center';
      g.fillText('Vault Powered · Locale', 360, 860);
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'orbita-risultato.png'; a.click();
        URL.revokeObjectURL(url);
      });
    });

    // Illustrazione della carta: soggetto scelto dall'argomento, sfondo dalla categoria
    const ART_TOPICS = [
      [/topolino|\btopo\b/, '🐭'], [/pinocchio|burattino/, '🤥'], [/mitocondri/, '🔋'], [/\bcane\b/, '🐶'], [/gatto/, '🐱'],
      [/leone|simba/, '🦁'], [/ragno|spider/, '🕷️'], [/farfalla|bruco/, '🦋'], [/\brana\b|girino/, '🐸'], [/cavallo/, '🐴'],
      [/pesce|nemo|squalo/, '🐠'], [/pipistrello|batman/, '🦇'], [/biancaneve|cenerentola|principessa|fiaba/, '👸'],
      [/pizza/, '🍕'], [/robot|goldrake/, '🤖'], [/drago/, '🐉'], [/harry potter|mago/, '🧙'], [/star wars|jedi|yoda/, '🌌'],
      [/pokémon|pikachu/, '⚡'], [/simpson/, '🍩'], [/titanic/, '🚢'], [/alien|e\.t\./, '👽'],
      [/oceano|\bmare\b|stretto/, '🌊'], [/fium|lago/, '🏞️'], [/vulcan|etna|vesuvio/, '🌋'], [/montagn|vetta|monte |catena/, '🏔️'],
      [/desert|sahara/, '🏜️'], [/isol|arcipelag/, '🏝️'], [/capital|città|capoluogo/, '🏙️'], [/piramid|egizi|farao|cleopatra/, '🐫'],
      [/cuneiforme|scrittura|geroglif|document|carta/, '📜'], [/roman|colosseo|gladiator|cesare|augusto/, '🏛️'], [/guerra|battaglia/, '⚔️'],
      [/\bre\b|regina|imperator|zar/, '👑'], [/napoleon|rivoluzion|bastiglia/, '🗼'], [/colombo|magellan|navig|vichingh/, '⛵'],
      [/luna|spazio|astronaut|gagarin/, '🚀'], [/pianet|saturno|giove|marte|solare/, '🪐'], [/sole|stella|galassia/, '🌟'],
      [/atom|chimic|element|metallo|gas/, '⚗️'], [/cellul|dna|cromosom|genetic/, '🧬'], [/cuore|sangue/, '🫀'], [/cervello/, '🧠'],
      [/dente|denti/, '🦷'], [/osso|femore|cranio/, '🦴'], [/elettric|pila|lampadin/, '💡'], [/balen|delfino/, '🐋'], [/dinosaur|mammut/, '🦕'],
      [/pinguin/, '🐧'], [/elefant/, '🐘'], [/giraffa/, '🦒'], [/\bape\b|miele/, '🐝'], [/gioconda|dipins|pittor|quadro/, '🖼️'],
      [/scolp|scultor|statua|david/, '🗿'], [/pianoforte|compos|musica|sinfonia|opera/, '🎼'], [/scrisse|scritto|romanzo|poema/, '📖'],
      [/calcio/, '⚽'], [/tennis|wimbledon/, '🎾'], [/basket|canestro/, '🏀'], [/pallavolo/, '🏐'], [/nuot/, '🏊'], [/ciclis|tour|giro/, '🚴'],
      [/formula|ferrari/, '🏎️'], [/golf/, '⛳'], [/olimpi|maratona/, '🏅'], [/film|regista|cinema|oscar/, '🎬'], [/serie/, '📺'],
      [/cartone|manga|anime|fumett/, '💥'], [/videogioc/, '🎮']
    ];
    const ART_FALLBACK = { Geografia: ['🌍', '🧭', '🗺️'], Scienza: ['🔬', '🔭', '🧪'], Storia: ['🏰', '⏳', '🛡️'],
      Arte: ['🎨', '🎭', '✒️'], Sport: ['🏆', '🥇', '🎯'], Intrattenimento: ['🍿', '🎤', '🎪'] };

    function drawCardArt(g, q, color) {
      let seed = [...q.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const text = (q.domanda + ' ' + q.risposta_corretta).toLowerCase();
      const alt = ART_FALLBACK[q.categoria] || ['❓'];
      const icon = (ART_TOPICS.find(t => t[0].test(text)) || [0, alt[seed % alt.length]])[1];
      g.save();
      roundRect(g, 40, 100, 520, 340, 18); g.clip();
      const bg = g.createLinearGradient(40, 100, 560, 440);
      bg.addColorStop(0, color); bg.addColorStop(1, '#090d16');
      g.fillStyle = bg; g.fillRect(40, 100, 520, 340);
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.fillStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 2;
      if (q.categoria === 'Geografia') for (let r = 40; r < 320; r += 38) { g.beginPath(); g.ellipse(300, 270, r, r * 0.55, 0, 0, 7); g.stroke(); }
      else if (q.categoria === 'Storia') for (let x = 60; x < 560; x += 72) { const h = 120 + rnd() * 140; g.fillRect(x, 440 - h, 30, h); g.fillRect(x - 8, 430 - h, 46, 10); }
      else if (q.categoria === 'Sport') for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(k * 60, 440); g.lineTo(k * 60 + 260, 100); g.lineWidth = 14; g.stroke(); }
      else for (let k = 0; k < 46; k++) { g.beginPath(); g.arc(40 + rnd() * 520, 100 + rnd() * 340, 2 + rnd() * (q.categoria === 'Arte' ? 30 : 9), 0, 7); g.fill(); }
      const halo = g.createRadialGradient(300, 270, 20, 300, 270, 150);
      halo.addColorStop(0, 'rgba(255,255,255,0.45)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = halo; g.fillRect(40, 100, 520, 340);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
      g.font = '150px system-ui'; g.fillText(icon, 300, 278);
      g.restore();
    }

    function downloadCardPng(q) {
      const ci = CAT_MAP[q.categoria] || CATS[0];
      const c = document.createElement('canvas'); c.width = 600; c.height = 840;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 600, 840);
      grd.addColorStop(0, '#fde047'); grd.addColorStop(0.33, '#f472b6');
      grd.addColorStop(0.66, '#38bdf8'); grd.addColorStop(1, '#a78bfa');
      g.fillStyle = grd; g.fillRect(0, 0, 600, 840);
      g.fillStyle = '#0f172a'; roundRect(g, 18, 18, 564, 804, 28); g.fill();
      g.fillStyle = ci.color; g.font = 'bold 18px system-ui'; roundRect(g, 40, 44, Math.max(180, g.measureText(q.categoria.toUpperCase()).width + 30), 36, 18); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.fillText(q.categoria.toUpperCase(), 55, 68);
      g.fillStyle = '#fde047'; g.font = 'bold 16px system-ui';
      g.fillText((q.difficolta === 'adulti' || q.difficolta === 'esperto') ? '★ ULTRA RARE' : '✦ HOLO EDITION', 360, 68);
      drawCardArt(g, q, ci.color);
      g.textAlign = 'left'; g.fillStyle = '#f8fafc'; g.font = 'bold 28px system-ui';
      wrapText(g, q.domanda, 50, 490, 500, 36);
      g.fillStyle = '#22c55e'; g.font = 'bold 24px system-ui';
      wrapText(g, '✓ ' + q.risposta_corretta, 50, 626, 500, 30);
      g.fillStyle = '#cbd5e1'; g.font = '19px system-ui';
      wrapText(g, q.spiegazione || '', 50, 696, 500, 26);
      g.fillStyle = '#64748b'; g.font = 'bold 14px system-ui';
      g.fillText('Orbita Quiz · #' + q.id.toUpperCase(), 50, 796);
      g.fillText(q.difficolta.toUpperCase(), 450, 796);
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `orbita-card-${q.id}.png`; a.click();
        URL.revokeObjectURL(url);
      });
    }
    function roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r); g.closePath();
    }
    function wrapText(g, text, x, y, maxW, lineH) {
      const words = text.split(' '); let line = '';
      for (let n = 0; n < words.length; n++) {
        const test = line + words[n] + ' ';
        if (g.measureText(test).width > maxW && n > 0) { g.fillText(line, x, y); line = words[n] + ' '; y += lineH; }
        else line = test;
      }
      g.fillText(line, x, y);
    }

    const ALBUM_PAGE_SIZE = 9;
    let albumPage = 0;

    function renderAlbum() {
      savePackKeys();
      const grid = document.getElementById('albumGrid');
      if (!grid) return;
      grid.innerHTML = '';
      const filterEl = document.getElementById('albumFilter');
      const filter = filterEl ? filterEl.value : 'all';
      const all = allQuestions();
      const filtered = filter === 'all' ? all : all.filter(q => filter === 'owned' ? unlockedAlbum.has(q.id) : q.categoria === filter);
      const progressEl = document.getElementById('albumProgress');
      if (progressEl) progressEl.textContent = `Sbloccate: ${unlockedAlbum.size} / ${all.length}`;
      const coverProg = document.getElementById('albumCoverProgress');
      if (coverProg) coverProg.textContent = `${unlockedAlbum.size} / ${all.length}`;

      const totalPages = Math.max(1, Math.ceil(filtered.length / ALBUM_PAGE_SIZE));
      if (albumPage >= totalPages) albumPage = totalPages - 1;
      if (albumPage < 0) albumPage = 0;
      const start = albumPage * ALBUM_PAGE_SIZE;
      const pageItems = filtered.slice(start, start + ALBUM_PAGE_SIZE);

      const pageLabel = document.getElementById('albumPageLabel');
      if (pageLabel) pageLabel.textContent = `Pagina ${albumPage + 1} / ${totalPages}`;

      const ART = {"Geografia": ["earth-africa-europe", "compass", "mountains", "island", "treasure-map", "volcano"], "Storia": ["spartan-helmet", "castle", "crown", "ancient-columns", "scroll-unfurled", "egyptian-pyramids"], "Scienza": ["atom", "microscope", "fizzing-flask", "dna1", "ringed-planet", "rocket"], "Arte": ["palette", "quill-ink", "violin", "drama-masks", "paint-brush", "lyre"], "Sport": ["soccer-ball", "basketball-ball", "tennis-racket", "trophy-cup", "cycling", "bowling-pin"], "Intrattenimento": ["film-projector", "clapperboard", "popcorn", "game-console", "musical-notes", "dice-six-faces-five"], "_": ["owl", "open-book", "light-bulb"]};
      pageItems.forEach(q => {
        const isUnl = unlockedAlbum.has(q.id);
        const ci = CAT_MAP[q.categoria] || CATS[0];
        const num = all.indexOf(q) + 1;
        const pool = ART[q.categoria] || ART._;
        const art = `./img/cards/${pool[num % pool.length]}.svg`;
        const rank = q.difficolta === 'bambini' ? 'bronze' : q.difficolta === 'esperto' ? 'gold' : 'silver';
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `tcard ${isUnl ? `unlocked ${rank}` : 'locked'}`;
        card.style.setProperty('--cat', ci.color || '#a855f7');
        card.setAttribute('aria-label', isUnl ? q.risposta_corretta : `Carta ${num} da scoprire`);
        card.innerHTML = isUnl ? `
          <span class="tc-name">${esc(q.risposta_corretta)}</span>
          <span class="tc-art"><img src="${art}" alt="" loading="lazy"></span>
          <span class="tc-foot"><span>${esc(q.categoria)}</span><span>${num}</span></span>
          <span class="tc-foil" aria-hidden="true"></span>` : `
          <img class="tc-back" src="./img/cards/owl.svg" alt="">
          <span class="tc-foot"><span>${esc(q.categoria)}</span><span>${num}</span></span>`;
        if (isUnl) {
          wireHoloCard(card);
          card.addEventListener('click', () => zoomCard(q, card));
        }
        grid.appendChild(card);
      });
      if (!pageItems.length) grid.textContent = 'Nessuna carta trovata qui. Rispondi bene a una domanda per scoprirne una.';
    }

    function zoomCard(q, card) {
      const d = document.createElement('dialog');
      d.className = 'tc-zoom';
      const big = card.cloneNode(true);
      wireHoloCard(big);
      const info = document.createElement('div');
      info.innerHTML = `<p><b>${esc(q.domanda)}</b></p><p>${esc(q.spiegazione || '')}</p>
        <button type="button" data-dl>Scarica immagine</button> <button type="button" data-x>Chiudi</button>`;
      d.append(big, info);
      info.querySelector('[data-dl]').onclick = () => downloadCardPng(q);
      info.querySelector('[data-x]').onclick = () => d.close();
      d.addEventListener('close', () => d.remove());
      document.body.appendChild(d);
      d.showModal();
    }

    /** Tilt + glare olografico interattivo sulle figurine sbloccate */
    function wireHoloCard(card) {
      if (!card || card._holoWired) return;
      card._holoWired = true;
      const set = (x, y) => {
        const r = card.getBoundingClientRect();
        const px = (x - r.left) / r.width;
        const py = (y - r.top) / r.height;
        const rx = (0.5 - py) * 18;
        const ry = (px - 0.5) * 22;
        card.style.setProperty('--rx', rx.toFixed(2) + 'deg');
        card.style.setProperty('--ry', ry.toFixed(2) + 'deg');
        card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        card.classList.add('holo-active');
      };
      const reset = () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.classList.remove('holo-active');
      };
      card.addEventListener('pointermove', (e) => set(e.clientX, e.clientY));
      card.addEventListener('pointerleave', reset);
      card.addEventListener('pointerdown', (e) => {
        try { card.setPointerCapture(e.pointerId); } catch (_) {}
        set(e.clientX, e.clientY);
      });
      card.addEventListener('pointerup', reset);
    }

    function openAlbumPages() {
      document.getElementById('albumCover')?.classList.add('hidden');
      document.getElementById('albumPages')?.classList.remove('hidden');
      renderAlbum();
    }
    function closeAlbumPages() {
      document.getElementById('albumPages')?.classList.add('hidden');
      document.getElementById('albumCover')?.classList.remove('hidden');
    }

    document.getElementById('albumCover')?.addEventListener('click', openAlbumPages);
    document.getElementById('albumBackCover')?.addEventListener('click', closeAlbumPages);
    document.getElementById('albumPrevPage')?.addEventListener('click', () => { albumPage--; renderAlbum(); });
    document.getElementById('albumNextPage')?.addEventListener('click', () => { albumPage++; renderAlbum(); });
    document.getElementById('albumFilter')?.addEventListener('change', () => { albumPage = 0; renderAlbum(); });

    function renderAch() {
      const grid = document.getElementById('achGrid'); grid.innerHTML = '';
      ACH_DEFS.forEach(a => {
        const on = achievements.has(a.id);
        const el = document.createElement('div');
        el.className = 'ach-card' + (on ? ' unlocked' : '');
        el.innerHTML = `<div class="ach-ico">${a.ico}</div><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div>`;
        grid.appendChild(el);
      });
    }

    function renderCustomList() {
      const list = document.getElementById('customList'); list.innerHTML = '';
      customQuestions.forEach((q, idx) => {
        const row = document.createElement('div'); row.className = 'custom-item';
        row.innerHTML = `<span><b>[${esc(q.categoria)}]</b> ${esc(q.domanda)}</span><button class="del-btn">Elimina</button>`;
        row.querySelector('.del-btn').addEventListener('click', () => {
          customQuestions.splice(idx, 1); saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
        });
        list.appendChild(row);
      });
      if (customQuestions.length >= 5) unlockAch('custom5');
    }

    document.getElementById('addQuestionBtn').addEventListener('click', () => {
      const dom = document.getElementById('edQuestion').value.trim();
      const o1 = document.getElementById('edOpt1').value.trim();
      const o2 = document.getElementById('edOpt2').value.trim();
      const o3 = document.getElementById('edOpt3').value.trim();
      const o4 = document.getElementById('edOpt4').value.trim();
      const fb = document.getElementById('editorFeedback');
      if (!dom || !o1 || !o2 || !o3 || !o4) { fb.style.color = 'var(--err)'; fb.textContent = 'Compila tutto.'; return; }
      customQuestions.push({
        id: `custom_${Date.now()}`, categoria: document.getElementById('edCat').value,
        difficolta: document.getElementById('edDiff').value,
        domanda: dom, opzioni: [o1, o2, o3, o4], risposta_corretta: o1
      });
      saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
      ['edQuestion','edOpt1','edOpt2','edOpt3','edOpt4'].forEach(id => document.getElementById(id).value = '');
      fb.style.color = 'var(--ok)'; fb.textContent = 'Domanda salvata!';
    });

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(allQuestions(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'orbita-quiz-deck.json'; a.click();
      URL.revokeObjectURL(url);
    });

    
    const VALID_CATS = new Set(['Geografia','Storia','Scienza','Arte','Sport','Intrattenimento']);
    const VALID_DIFF = new Set(['bambini','ragazzi','adulti','esperto']);

    function validateQuestion(q, idx) {
      const errors = [];
      if (!q || typeof q !== 'object') return { ok: false, errors: ['non è un oggetto'] };
      const domanda = typeof q.domanda === 'string' ? q.domanda.trim() : '';
      if (domanda.length < 5) errors.push('domanda troppo corta');
      if (domanda.length > 300) errors.push('domanda troppo lunga');
      const opzioni = Array.isArray(q.opzioni)
        ? q.opzioni.map(o => String(o == null ? '' : o).trim()).filter(Boolean)
        : [];
      if (opzioni.length < 2 || opzioni.length > 6) errors.push('opzioni: da 2 a 6');
      if (new Set(opzioni.map(o => o.toLowerCase())).size !== opzioni.length) errors.push('opzioni duplicate');
      const risposta = typeof q.risposta_corretta === 'string' ? q.risposta_corretta.trim() : '';
      if (!risposta) errors.push('manca risposta_corretta');
      else if (!opzioni.includes(risposta)) errors.push('risposta_corretta non tra le opzioni');
      let categoria = typeof q.categoria === 'string' ? q.categoria.trim() : 'Geografia';
      if (!VALID_CATS.has(categoria)) categoria = 'Intrattenimento';
      let difficolta = typeof q.difficolta === 'string' ? q.difficolta.trim() : 'adulti';
      if (!VALID_DIFF.has(difficolta)) difficolta = 'adulti';
      if (errors.length) return { ok: false, errors };
      const idRaw = typeof q.id === 'string' ? q.id.trim() : '';
      return {
        ok: true,
        q: {
          id: idRaw ? idRaw.slice(0, 64) : `imp_${Date.now()}_${idx}`,
          categoria, difficolta, domanda,
          opzioni, risposta_corretta: risposta
        }
      };
    }

    
    function mazzoDownloadBlob(data, filename) {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'orbita-mazzo.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function updateMazzoMeta() {
      const el = document.getElementById('mazzoMeta');
      if (!el) return;
      const nBase = baseQuestions.length;
      const nCustom = customQuestions.length;
      const nAll = allQuestions().length;
      el.innerHTML = `Mazzo base: <b>${nBase}</b> · Custom: <b>${nCustom}</b> · Totale in gioco, con tutti i mazzi: <b>${nAll}</b>`;
      // keep href fresh for base file
      const a = document.getElementById('downloadMazzoBtn');
      if (a) a.setAttribute('download', 'orbita-mazzo-completo-' + nBase + 'q.json');
    }

    async function downloadBaseMazzo(ev) {
      if (ev) ev.preventDefault();
      try {
        // Prefer live file; fallback to in-memory baseQuestions
        let data = baseQuestions;
        try {
          const res = await fetch('./quiz.json', { cache: 'no-store' });
          if (res.ok) data = await res.json();
        } catch (_) {}
        if (!Array.isArray(data) || !data.length) throw new Error('Mazzo vuoto');
        mazzoDownloadBlob(data, 'orbita-mazzo-completo.json');
        if (typeof showToast === 'function') showToast('⬇ Download mazzo: ' + data.length + ' domande');
      } catch (e) {
        if (typeof showToast === 'function') showToast('Errore download mazzo');
      }
    }

    function downloadMergedMazzo() {
      const data = allQuestions();
      mazzoDownloadBlob(data, 'orbita-mazzo-base-e-custom.json');
      if (typeof showToast === 'function') showToast('⬇ ' + data.length + ' domande (base+custom)');
    }

function importQuestions(parsed, mode, packOpts = {}) {
      const { pack, mapped, rejected, errors } = normalizePack(parsed);
      if (mode === 'replace') {
        customQuestions = mapped;
        syncQuizModule();
        return { total: pack.questions.length + rejected, added: mapped.length, rejected, errors, pack };
      }
      if (mode === 'library') {
        const entry = savePackToLibrary({ ...pack, questions: mapped });
        return { total: mapped.length + rejected, added: mapped.length, rejected, errors, pack: entry, library: true };
      }
      const { merged, added, skippedDup } = mergeQuestions(customQuestions, mapped);
      customQuestions = merged;
      syncQuizModule();
      return { total: mapped.length + rejected, added, rejected, skippedDup, errors, pack };
    }

    function exportCommunityPack() {
      const name = (document.getElementById('packNameInput')?.value || 'Il mio pack').trim() || 'Il mio pack';
      const author = (document.getElementById('packAuthorInput')?.value || '').trim();
      const description = (document.getElementById('packDescInput')?.value || '').trim();
      if (!customQuestions.length) {
        if (typeof showToast === 'function') showToast('Nessuna domanda custom da esportare');
        return;
      }
      const pack = buildExportPack({ name, author, description, questions: customQuestions });
      const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (name.replace(/[^\w\-]+/g, '_').slice(0, 40) || 'sophia-pack') + '.sophia-pack.json';
      a.click();
      URL.revokeObjectURL(url);
      savePackToLibrary(pack);
      renderPackLibrary();
      if (typeof showToast === 'function') showToast('Pack esportato: ' + pack.questions.length + ' domande');
    }

    function renderPackLibrary() {
      refreshDecks();
      const box = document.getElementById('packLibrary');
      if (!box) return;
      const list = listSavedPacks();
      if (!list.length) {
        box.innerHTML = '<p class="sub" style="margin:0">Nessun pack in libreria. Importa un .json o esporta le custom.</p>';
        return;
      }
      box.innerHTML = list.map(p => `
        <div class="pack-card" data-id="${esc(p.id)}">
          <div class="pack-card-main">
            <strong>${esc(p.name)}</strong>
            <span class="sub">${esc(p.author || 'anon')} · ${p.questionCount || (p.questions||[]).length} q · v${esc(p.version||'1')}</span>
          </div>
          <div class="pack-card-actions">
            <button type="button" class="cta pack-load" data-id="${esc(p.id)}" style="padding:6px 10px;font-size:0.8rem;">Carica</button>
            <button type="button" class="cta danger pack-del" data-id="${esc(p.id)}" style="padding:6px 10px;font-size:0.8rem;">✕</button>
          </div>
        </div>`).join('');
      box.querySelectorAll('.pack-load').forEach(btn => {
        btn.onclick = () => {
          const pack = getPackFromLibrary(btn.dataset.id);
          if (!pack) return;
          const { merged, added, skippedDup } = mergeQuestions(customQuestions, pack.questions || []);
          customQuestions = merged;
          saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow(); updateMazzoMeta();
          const fb = document.getElementById('editorFeedback');
          if (fb) { fb.style.color = 'var(--ok)'; fb.textContent = `Pack "${pack.name}": +${added} (skip ${skippedDup})`; }
        };
      });
      box.querySelectorAll('.pack-del').forEach(btn => {
        btn.onclick = () => {
          if (!confirm('Eliminare pack dalla libreria?')) return;
          deletePackFromLibrary(btn.dataset.id);
          renderPackLibrary();
        };
      });
    }


    // mazzi in gioco: quelli in libreria più tutti quelli nella cartella packs/
    let folderDecks = [];
    function refreshDecks() {
      setDeckQuestions([...listSavedPacks().flatMap(p => p.questions || []), ...folderDecks]);
      updateMazzoMeta(); updateAlbumBadge();
    }
    fetch('./packs/index.json', { cache: 'no-cache' }).then(r => r.json()).then(async files => {
      const decks = await Promise.all(files.map(f => fetch('./packs/' + encodeURIComponent(f))
        .then(r => r.json()).then(d => normalizePack(d).mapped).catch(() => [])));
      folderDecks = decks.flat(); refreshDecks();
    }).catch(() => {});

    function handleImport(e, mode) {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const res = importQuestions(JSON.parse(reader.result), mode);
          if (!res.library) { saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow(); updateMazzoMeta(); }
          renderPackLibrary();
          document.getElementById('editorFeedback').style.color = 'var(--ok)';
          const rej = res.rejected ? ` · scartate ${res.rejected}` : '';
          const pname = res.pack?.name ? ` «${res.pack.name}»` : '';
          document.getElementById('editorFeedback').textContent = mode === 'replace'
            ? `Sostituito${pname}: ${res.added} domande${rej}.`
            : mode === 'library'
              ? `Pack${pname} salvato in libreria (${res.added} q)${rej}.`
              : `+${res.added} nuove${pname} (su ${res.total})${rej}.`;
        } catch (err) {
          document.getElementById('editorFeedback').style.color = 'var(--err)';
          document.getElementById('editorFeedback').textContent = 'Errore: ' + (err && err.message ? err.message : 'JSON non valido');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    }
    document.getElementById('importJsonInput').addEventListener('change', e => handleImport(e, 'merge'));
    document.getElementById('replaceJsonInput').addEventListener('change', e => handleImport(e, 'replace'));

    document.getElementById('resetCustomBtn').addEventListener('click', () => {
      if (!confirm('Azerare domande custom?')) return;
      customQuestions = []; saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
      document.getElementById('editorFeedback').textContent = 'Custom azzerate.';
    });
    document.getElementById('resetAlbumBtn').addEventListener('click', () => {
      if (!confirm('Reset album?')) return;
      unlockedAlbum.clear(); saveAlbum(); renderAlbum();
      document.getElementById('editorFeedback').textContent = 'Album azzerato.';
    });

    document.getElementById('menuFromWheel').addEventListener('click', () => { leaveMatch(); clearSave(); show('step1'); });
    document.getElementById('quitBtn').addEventListener('click', () => {
      if (confirm('Esci? La partita resta salvata.')) { show('step1'); }
    });
    document.getElementById('replayBtn').addEventListener('click', () => show('step1'));


    // Tabellone sort toggle
    const endTbSortBtn = document.getElementById('endTbSort');
    if (endTbSortBtn) {
      endTbSortBtn.addEventListener('click', () => {
        endSortMode = endSortMode === 'nuclei' ? 'score' : 'nuclei';
        endTbSortBtn.textContent = endSortMode === 'nuclei' ? 'Ordina: Nuclei' : 'Ordina: Punti';
        renderEndTabellone();
      });
    }

    // Flash tabellone when score changes (hook via Mutation-free: call after answer)
    const _origAnswerCard = typeof answerCard === 'function' ? answerCard : null;


    // —— History ——
    function loadHistory() {
      try { return JSON.parse(localStorage.getItem('orbita_history') || '[]'); }
      catch { return []; }
    }
    function pushHistory(entry) {
      const h = loadHistory();
      h.unshift(entry);
      localStorage.setItem('orbita_history', JSON.stringify(h.slice(0, 12)));
      renderHistory();
    }
    function renderHistory() {
      const list = document.getElementById('historyList');
      if (!list) return;
      const h = loadHistory();
      if (!h.length) {
        list.innerHTML = '<div class="history-item" style="color:var(--muted)">Nessuna partita ancora</div>';
        return;
      }
      list.innerHTML = '';
      h.forEach(e => {
        const row = document.createElement('div');
        row.className = 'history-item';
        const d = new Date(e.ts);
        const when = d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }) + ' ' +
          d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
        row.innerHTML = `<div><span class="winner" style="color:${esc(e.color || 'var(--text)')}">${esc(e.winner)}</span>
          <div class="when">${e.players} giocatori · obiettivo ${e.goal}</div></div>
          <div class="when">${when}</div>`;
        list.appendChild(row);
      });
    }

    // —— Quick solo match ——
    function startQuick(key) {
      playerCount = 1;
      players = [{
        name: 'Tu', diff: 'mista', color: looks[0]?.color || PLAYER_COLORS[0],
        token: looks[0]?.token ?? 0,
        photo: looks[0]?.photo || null,
        score: 0, streak: 0, earned: new Set(),
        pwr: { f5050: 0, time: 0, skip: 0 }, isBot: false, boardPos: 0
      }];
      currentPlayerIdx = 0;
      wrongLog = [];
      questionTime = 25;
      gameMode = 'classic';
      clearSave();
      leaveMatch(); inMatch = true;

      // Packs vs single category
      const packs = ['80s90s', 'cartoni', 'sport'];
      if (packs.includes(key)) {
        activePack = key;
        window._quickCat = null;
        winGoal = 3;
      } else if (key === 'all') {
        activePack = 'all';
        window._quickCat = null;
        winGoal = 6;
      } else {
        activePack = 'all';
        window._quickCat = key; // category force
        winGoal = 3;
      }

      document.querySelectorAll('#packGrid .pack-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.pack === activePack);
      });

      setSoloClass();
      renderPlayersStrip(); updateComboUI(); show('wheel'); saveGame();
      startMatchTimer();
      const n = packQuestions(activePack).length;
      if (typeof showToast === 'function') showToast('Partita rapida · ' + n + ' domande nel pool');
      setTimeout(() => {
        if (!document.getElementById('wheelScreen').classList.contains('hidden')) {
          document.getElementById('spinBtn').click();
        }
      }, 400);
    }

    document.querySelectorAll('.quick-chip').forEach(btn => {
      btn.addEventListener('click', () => startQuick(btn.dataset.quick));
    });

    // Fullscreen tabellone
    document.getElementById('openFsTb')?.addEventListener('click', () => {
      document.getElementById('tabelloneFs').classList.remove('hidden');
      renderTabellone('fsTabelloneBody', { sort: 'nuclei', animate: true });
      renderRaceTrack('fsRaceTrack');
    });
    document.getElementById('closeFsTb')?.addEventListener('click', () => {
      document.getElementById('tabelloneFs').classList.add('hidden');
    });
    document.getElementById('tabelloneFs')?.addEventListener('click', (e) => {
      if (e.target.id === 'tabelloneFs') document.getElementById('tabelloneFs').classList.add('hidden');
    });


    renderHistory();

    // —— Device detection · Install · Update · Cache ——
    const APP_VERSION = '16.26.0'; // scripts/set-version.mjs
    const APP_BUILD = 'v' + APP_VERSION;
    function detectDevice() {
      return detectDeviceMod();
    }

    function renderDevicePill() {
      const d = applyDeviceClasses(detectDeviceMod());
      const pill = document.getElementById('devicePill');
      if (pill) {
        const form = d.isPhone ? 'Phone' : d.isTablet ? 'Tablet' : 'Desktop';
        // Version is shown near the logo; keep pill short
        pill.textContent = d.icon + ' ' + d.label + ' · ' + form;
      }
      const verEl = document.getElementById('appVersion');
      if (verEl) verEl.textContent = APP_BUILD;
      const ios = document.getElementById('iosHint');
      if (ios) ios.classList.toggle('show', d.isIOS && !d.isStandalone);
      return d;
    }

    // Adatta layout a resize/orientamento
    watchDevice(() => { renderDevicePill(); });

    let deferredPrompt = null;
    let waitingWorker = null;

    function showInstallButtons(show) {
      ['installBtn', 'installBtnTop'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('hidden', !show);
      });
    }

    async function promptInstall() {
      const d = detectDevice();
      if (d.isIOS) {
        document.getElementById('iosHint')?.classList.add('show');
        if (typeof showToast === 'function') showToast('Su iOS: Condividi → Aggiungi a Home');
        return;
      }
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        showInstallButtons(false);
        if (choice.outcome === 'accepted' && typeof showToast === 'function') {
          showToast('📲 App in installazione…');
        }
        return;
      }
      if (typeof showToast === 'function') {
        showToast('Installazione non disponibile qui — usa il menu del browser');
      }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      const d = detectDevice();
      if (!d.isStandalone) {
        showInstallButtons(true);
        // soft auto-prompt once per session after delay
        if (!sessionStorage.getItem('orbita_install_asked')) {
          sessionStorage.setItem('orbita_install_asked', '1');
          setTimeout(() => {
            if (deferredPrompt && !detectDevice().isStandalone) {
              // show banner style toast instead of forced prompt (browsers block auto prompt)
              if (typeof showToast === 'function') showToast('📲 Puoi installare Orbita Quiz come app');
            }
          }, 2500);
        }
      }
    });
    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      showInstallButtons(false);
      renderDevicePill();
    renderCatCountStrip();
      if (typeof showToast === 'function') showToast('✅ App installata su questo dispositivo');
    });

    function showUpdateBanner(show) {
      document.getElementById('updateBanner')?.classList.toggle('show', !!show);
    }

    async function registerSW() {
      if (!('serviceWorker' in navigator)) return null;
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
        // already waiting?
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          showUpdateBanner(true);
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = reg.waiting || nw;
              showUpdateBanner(true);
              if (typeof showToast === 'function') showToast('🔄 Aggiornamento trovato');
            }
          });
        });
        // periodic update check every 30 min + on focus
        const check = () => reg.update().catch(() => {});
        setInterval(check, 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        window.addEventListener('online', check);
        // first check soon
        setTimeout(check, 4000);
        return reg;
      } catch (err) {
        console.warn('SW register failed', err);
        return null;
      }
    }

    function applyUpdate() {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
      // reload when new SW takes control
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        location.reload();
      });
      // fallback reload
      setTimeout(() => location.reload(), 800);
    }

    async function clearAllCaches() {
      try {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
        }
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
        if (typeof showToast === 'function') showToast('🧹 Cache pulita — ricarico…');
        setTimeout(() => location.reload(), 600);
      } catch (e) {
        if (typeof showToast === 'function') showToast('Errore pulizia cache');
      }
    }

    async function manualUpdateCheck() {
      if (typeof showToast === 'function') showToast('🔍 Cerco aggiornamenti…');
      if (!('serviceWorker' in navigator)) {
        if (typeof showToast === 'function') showToast('Service Worker non supportato');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          if (typeof showToast === 'function') showToast('Nessun service worker attivo');
          return;
        }
        await reg.update();
        if (typeof showToast === 'function') showToast('Controllo aggiornamenti completato');
      } catch (e) {
        if (typeof showToast === 'function') showToast('Errore aggiornamento');
      }
    }

    // —— Pack community UI ——
    document.getElementById('exportPackBtn')?.addEventListener('click', exportCommunityPack);
    document.getElementById('importLibraryInput')?.addEventListener('change', e => handleImport(e, 'library'));
    renderPackLibrary();

    // —— Voice toggle ——
    function syncVoiceBtn() {
      const ids = ['voiceToggle', 'settingsVoiceToggle'];
      ids.forEach((id) => {
        const b = document.getElementById(id);
        if (!b) return;
        const onLabel = id.startsWith('settings') ? '🗣️ Lettura vocale ON' : '🗣️ Voice ON';
        const offLabel = id.startsWith('settings') ? '🗣️ Lettura vocale OFF' : '🗣️ Voice OFF';
        b.textContent = voiceOn ? onLabel : offLabel;
        b.classList.toggle('active', voiceOn);
        b.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
        if (!isVoiceSupported()) { b.disabled = true; b.title = 'Non supportato su questo dispositivo'; }
      });
    }
    function setVoiceOn(on) {
      voiceOn = !!on;
      setVoiceEnabled(voiceOn);
      localStorage.setItem('orbita_voice', voiceOn ? 'on' : 'off');
      syncVoiceBtn();
      if (!voiceOn) stopSpeaking();
      else if (currentQuestion) speakQuestion(currentQuestion, false);
    }
    syncVoiceBtn();
    document.getElementById('speakQuestionBtn')?.addEventListener('click', () => {
      if (currentQuestion) speakQuestion(currentQuestion, true);
    });

    function setAdaptiveOn(on) {
      adaptiveOn = !!on;
      ['adaptiveToggle', 'settingsAdaptiveToggle'].forEach((id) => {
        const b = document.getElementById(id);
        if (!b) return;
        const onLabel = id.startsWith('settings') ? '🎯 Difficoltà adattiva ON' : '🎯 Adapt ON';
        const offLabel = id.startsWith('settings') ? '🎯 Difficoltà adattiva OFF' : '🎯 Adapt OFF';
        b.textContent = adaptiveOn ? onLabel : offLabel;
        b.classList.toggle('active', adaptiveOn);
        b.setAttribute('aria-pressed', adaptiveOn ? 'true' : 'false');
      });
    }
    setAdaptiveOn(adaptiveOn);


    // —— Daily Challenge ——
    function startDailyChallenge() {
      if (hasPlayedToday()) {
        const s = getDailyState();
        if (!confirm(`Hai già giocato oggi (${s.correct}/${s.total}). Rigocare? (non aggiorna il record se peggiore)`)) return;
      }
      const pool = allQuestions();
      if (pool.length < 10) {
        if (typeof showToast === 'function') showToast('Mazzo troppo piccolo per la Daily');
        return;
      }
      const qs = pickDailyQuestions(pool, todayKey(), 10);
      window._dailyRun = { qs, i: 0, correct: 0, started: Date.now() };
      window._quickCat = null;
      playerCount = 1;
      players = [{
        name: 'Daily', diff: 'adulti', color: looks[0]?.color || '#7c3aed', token: looks[0]?.token ?? 0,
        photo: looks[0]?.photo || null,
        score: 0, streak: 0, earned: new Set(), pwr: { f5050: 1, time: 1, skip: 1 },
        isBot: false, catCorrect: 0, boardPos: 0, finalOk: false
      }];
      currentPlayerIdx = 0;
      gameMode = 'classic';
      winGoal = 10;
      inMatch = true;
      openDailyCard();
    }

    function openDailyCard() {
      resetCardFlip();
      const run = window._dailyRun;
      if (!run || run.i >= run.qs.length) {
        finishDaily();
        return;
      }
      const q = run.qs[run.i];
      currentQuestion = q;
      answered = false;
      const ci = CAT_MAP[q.categoria] || CATS[0];
      document.getElementById('tcCat').textContent = q.categoria;
      document.getElementById('tcCat').style.background = ci.color;
      document.getElementById('tcRarity').textContent = `DAILY ${run.i + 1}/10`;
      document.getElementById('tcArt').style.setProperty('--card-glow', ci.color);
      document.getElementById('tcIcon').innerHTML = ci.svg;
      document.getElementById('tcDiff').textContent = (q.difficolta || '').toUpperCase();
      document.getElementById('tcCode').textContent = `#${(q.id || '').toUpperCase()}`;
      document.getElementById('tcQuestion').textContent = q.domanda;
      document.getElementById('tcPlayer').textContent = 'Daily Challenge';
      document.body.classList.add('daily-run');
      document.querySelectorAll('.turn-banner').forEach(b => {
        b.style.background = '#f8f1de';
        b.querySelector('span').textContent = `Sfida del giorno · ${run.i + 1}/10`;
      });
      document.getElementById('feedbackBar').textContent = '';
      document.getElementById('nextTurnBtn').classList.add('hidden');
      document.getElementById('tcExplain').classList.add('hidden');
      const opts = document.getElementById('tcOptions'); opts.innerHTML = '';
      const keys = ['A', 'B', 'C', 'D'];
      shuffle([...(q.opzioni || [])]).forEach((opt, i) => {
        const b = document.createElement('button'); b.className = 'tc-opt';
        b.dataset.answer = opt; b.dataset.key = keys[i];
        b.innerHTML = `<span class="tc-key">${keys[i]}</span><span>${esc(opt)}</span>`;
        b.addEventListener('click', () => answerDaily(b, opt, q));
        opts.appendChild(b);
      });
      show('card'); window.scrollTo(0, 0);
      if (voiceOn) try { speakQuestion(q, false); } catch (_) {}
    }

    function answerDaily(btn, chosen, q) {
      if (answered || !window._dailyRun) return;
      answered = true;
      stopSpeaking();
      const ok = chosen === q.risposta_corretta;
      const run = window._dailyRun;
      if (ok) run.correct++;
      document.querySelectorAll('.tc-opt').forEach(b => {
        b.disabled = true;
        if (b.dataset.answer === q.risposta_corretta) b.classList.add('correct');
        else if (b === btn) b.classList.add('wrong');
      });
      const fb = document.getElementById('feedbackBar');
      fb.style.color = ok ? 'var(--ok)' : 'var(--err)';
      fb.textContent = ok ? 'Corretto!' : `Era: ${q.risposta_corretta}`;
      if (ok) sfxCorrect(); else sfxWrong();
      setTimeout(() => { if (window._dailyRun === run) flipCardToBack(q, ok); }, 1200);
      run.i++;
      window._dailyAnsweredAt = Date.now();
      const next = document.getElementById('nextTurnBtn');
      next.textContent = run.i >= run.qs.length ? 'Vedi il risultato' : 'Prossima domanda';
      next.classList.remove('hidden');
    }

    function finishDaily() {
      const run = window._dailyRun;
      if (!run) return;
      const total = run.qs.length;
      const correct = run.correct;
      const ms = Date.now() - run.started;
      const prev = getDailyState();
      const better = !prev || prev.date !== todayKey() || correct > (prev.correct || 0);
      if (better) saveDailyResult({ score: correct, total, correct, ms });
      window._dailyRun = null;
      document.body.classList.remove('daily-run');
      document.getElementById('nextTurnBtn').textContent = 'Prossimo Turno';
      inMatch = false;
      document.getElementById('endTitle').textContent = correct >= 8 ? 'Daily Master!' : correct >= 5 ? 'Buona Daily!' : 'Daily completata';
      document.getElementById('endSub').textContent = `${correct}/${total} corrette · ${Math.round(ms/1000)}s` + (better ? ' · Nuovo record oggi' : '');
      show('end');
      renderDailyBadge();
      if (typeof showToast === 'function') showToast(`Daily: ${correct}/${total}`);
    }

    function renderDailyBadge() {
      const el = document.getElementById('dailyBadge');
      if (!el) return;
      const s = getDailyState();
      if (s && s.date === todayKey()) {
        el.textContent = `Oggi ${s.correct}/${s.total}`;
        el.classList.add('done');
      } else {
        el.textContent = 'Nuova';
        el.classList.remove('done');
      }
    }
    renderDailyBadge();
    document.getElementById('dailyChallengeBtn')?.addEventListener('click', startDailyChallenge);

    // —— Reduced motion ——
    function isMotionReduced() {
      return document.body.classList.contains('reduce-motion');
    }
    function setMotionReduced(on) {
      document.body.classList.toggle('reduce-motion', !!on);
      localStorage.setItem('orbita_motion', on ? 'reduce' : 'full');
      const btn = document.getElementById('settingsMotionToggle');
      if (btn) {
        btn.textContent = on ? '💤 Animazioni ridotte' : '✨ Animazioni complete';
        btn.classList.toggle('active', !on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    (function initMotion() {
      const saved = localStorage.getItem('orbita_motion');
      const prefers = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const reduce = saved === 'reduce' || (saved == null && prefers);
      setMotionReduced(!!reduce);
    })();


    // —— Onboarding 30s (4 step) ——
    (function initGuideAndPacks() {
      const GUIDE_STEPS = [
        { icon: '🎲', title: 'Benvenuto in Sophia', text: 'Un quiz in stile Trivial Pursuit: tabellone, categorie colorate, spicchi da collezionare e carte trading.' },
        { icon: '🗺️', title: 'Il tabellone', text: 'Tocca i dadi al centro per muoverti. Ogni casella è una categoria o un evento speciale (Jolly, Trappola, Boost, Tira ancora…).' },
        { icon: '💎', title: 'Spicchi e Sedi', text: 'Nelle Sedi di Categoria (disco oro) puoi conquistare uno spicchio rispondendo bene. Chi ha tutti gli spicchi affronta la sfida finale.' },
        { icon: '🃏', title: 'Le carte domanda', text: 'Rispondi entro il tempo. Se indovini guadagni punti, power-up e la carta finisce nell’Album. Tocca la carta girata per passare al turno dopo.' },
        { icon: '⚡', title: 'Power-up', text: '50/50 elimina due risposte sbagliate, +10s allunga il timer, Skip salta la carta. Li guadagni giocando e con le scommesse.' },
        { icon: '🎁', title: 'Buste e Album', text: 'Ogni 5 risposte corrette ricevi una busta. Aprila in Album: usciranno carte a sorpresa, anche nuove da collezionare.' },
        { icon: '🗣️', title: 'Voice e Adaptive', text: 'Attiva Voice per ascoltare le domande. Adaptive regola la difficoltà in base a come stai andando nelle categorie.' },
        { icon: '🏆', title: 'Sei pronto!', text: 'Gioca in solitaria o con amici, completa l’Album e sblocca i trofei. Puoi rivedere questa guida in qualsiasi momento dal pulsante ❓.' },
      ];

      const root = document.getElementById('onboarding');
      const title = document.getElementById('obTitle');
      const textEl = document.getElementById('obText');
      const label = document.getElementById('obStepLabel');
      const dots = document.getElementById('obDots');
      const iconEl = document.getElementById('obIcon');
      const next = document.getElementById('obNext');
      const skip = document.getElementById('obSkip');
      let step = 0;
      let fromManual = false;

      function renderGuide() {
        const s = GUIDE_STEPS[step];
        if (iconEl) iconEl.textContent = s.icon;
        if (title) title.textContent = s.title;
        if (textEl) textEl.textContent = s.text;
        if (label) label.textContent = (step + 1) + ' / ' + GUIDE_STEPS.length;
        if (dots) {
          dots.innerHTML = GUIDE_STEPS.map((_, d) =>
            '<span class="' + (d === step ? 'on' : '') + '"></span>'
          ).join('');
        }
        if (next) next.textContent = step >= GUIDE_STEPS.length - 1 ? 'Inizia' : 'Avanti';
      }

      function openGuide(manual) {
        if (!root) return;
        fromManual = !!manual;
        step = 0;
        root.classList.remove('hidden');
        renderGuide();
      }

      function closeGuide() {
        const first = localStorage.getItem('orbita_onboarded') !== '1';
        localStorage.setItem('orbita_onboarded', '1');
        if (root) root.classList.add('hidden');
        if (first && packKeys <= 0) {
          packKeys = 1;
          savePackKeys();
          if (typeof showToast === 'function') showToast('🎁 Busta di benvenuto pronta in Album');
        }
      }

      next?.addEventListener('click', () => {
        if (step >= GUIDE_STEPS.length - 1) closeGuide();
        else { step++; renderGuide(); }
      });
      skip?.addEventListener('click', closeGuide);
      document.getElementById('guideBtn')?.addEventListener('click', () => openGuide(true));

      if (localStorage.getItem('orbita_onboarded') !== '1') {
        openGuide(false);
      }

      // —— Pack opening ——
      savePackKeys();

      function pickPackCards(n = 3) {
        const all = typeof allQuestions === 'function' ? allQuestions() : [];
        if (!all.length) return [];
        const locked = all.filter(q => !unlockedAlbum.has(q.id));
        const pool = locked.length >= n ? locked : all;
        const copy = pool.slice();
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy.slice(0, n);
      }

      function openPackFlow() {
        if (packKeys <= 0) {
          if (typeof showToast === 'function') showToast('Nessuna busta: rispondi bene per guadagnarne');
          return;
        }
        const overlay = document.getElementById('packOpenOverlay');
        const box = document.getElementById('packBox');
        const cardsEl = document.getElementById('packCards');
        const done = document.getElementById('packOpenDone');
        const hint = document.getElementById('packBoxHint');
        if (!overlay || !box) return;

        packKeys = Math.max(0, packKeys - 1);
        savePackKeys();

        const picks = pickPackCards(3);
        window._packPicks = picks;

        cardsEl.innerHTML = '';
        done.classList.add('hidden');
        box.classList.remove('shake', 'burst', 'hidden');
        box.style.display = '';
        if (hint) hint.textContent = 'Tocca per aprire';
        overlay.classList.remove('hidden');
        try { ensureAudio(); sfxPower(); } catch (_) {}

        let opened = false;
        const doOpen = () => {
          if (opened) return;
          opened = true;
          box.classList.add('shake');
          try { sfxDice(); } catch (_) {}
          setTimeout(() => {
            box.classList.remove('shake');
            box.classList.add('burst');
            try { sfxCardReveal(); } catch (_) {}
            setTimeout(() => {
              box.style.display = 'none';
              picks.forEach((q, i) => {
                const isNew = !unlockedAlbum.has(q.id);
                const cat = (typeof CAT_MAP !== 'undefined' && CAT_MAP[q.categoria]) || {};
                const el = document.createElement('div');
                el.className = 'pack-reveal-card' + (isNew ? ' new' : '');
                el.style.animationDelay = (i * 0.15) + 's';
                el.innerHTML =
                  '<span class="prc-cat" style="background:' + (cat.color || '#7c3aed') + '">' +
                  (q.categoria || '') + '</span>' +
                  '<div class="prc-q">' + (typeof esc === 'function' ? esc(q.domanda) : q.domanda) + '</div>' +
                  '<div class="prc-tag">' + (isNew ? '✨ NUOVA' : 'Già in album') + '</div>';
                cardsEl.appendChild(el);
                setTimeout(() => { try { sfxClick(); } catch (_) {} }, 80 + i * 150);
              });
              done.classList.remove('hidden');
            }, 420);
          }, 560);
        };

        box.onclick = doOpen;
        done.onclick = () => {
          (window._packPicks || []).forEach(q => {
            if (q && q.id) unlockedAlbum.add(q.id);
          });
          saveAlbum();
          window._packPicks = null;
          overlay.classList.add('hidden');
          try { sfxCorrect(); } catch (_) {}
          if (typeof renderAlbum === 'function') renderAlbum();
          if (typeof showToast === 'function') showToast('Carte aggiunte all’Album');
        };
      }

      document.getElementById('openPackBtn')?.addEventListener('click', openPackFlow);
      window.openSophiaGuide = openGuide;
      window.openPackFlow = openPackFlow;
    })();

    // —— Seed pack ufficiali in libreria (una volta) ——
    (async function seedOfficialPacks() {
      const seeded = localStorage.getItem('orbita_packs_seeded');
      if (seeded === '2') {
        renderPackLibrary();
        return;
      }
      const files = [
        './packs/anni_80_e_90.sophia-pack.json',
        './packs/cartoni_anime.sophia-pack.json',
        './packs/sport.sophia-pack.json',
        './packs/italia.sophia-pack.json',
        './packs/disney_e_pixar.sophia-pack.json',
        './packs/musica_italiana.sophia-pack.json',
        './packs/cucina_e_sapori.sophia-pack.json',
        './packs/animali_e_natura.sophia-pack.json',
        './packs/misteri_e_leggende.sophia-pack.json',
      ];
      for (const url of seeded === '1' ? files.slice(-5) : files) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const data = await res.json();
          const { pack, mapped } = normalizePack(data);
          savePackToLibrary({ ...pack, questions: mapped, id: 'official_' + (pack.name || url).toLowerCase().replace(/[^\w]+/g, '_').slice(0, 40) });
        } catch (_) {}
      }
      localStorage.setItem('orbita_packs_seeded', '2');
      renderPackLibrary();
    })();

    registerSW();

    navigator.serviceWorker?.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'SW_ACTIVATED') {
        showUpdateBanner(false);
      }
      if (data.type === 'CACHE_CLEARED') {
        if (typeof showToast === 'function') showToast('🧹 Cache ricostruita · ' + (data.version || ''));
      }
      if (data.type === 'SW_VERSION' && typeof showToast === 'function') {
        showToast('Versione SW: ' + data.version);
      }
    });


    document.getElementById('installBtn')?.addEventListener('click', promptInstall);
    document.getElementById('installBtnTop')?.addEventListener('click', promptInstall);
    document.getElementById('checkUpdateBtn')?.addEventListener('click', manualUpdateCheck);
    document.getElementById('clearCacheBtn')?.addEventListener('click', clearAllCaches);
    document.getElementById('resetStatsBtn')?.addEventListener('click', () => { if (confirm('Azzerare tutte le statistiche?')) resetStats(); });
    document.getElementById('downloadMazzoBtn')?.addEventListener('click', downloadBaseMazzo);
    document.getElementById('downloadMazzoHome')?.addEventListener('click', downloadBaseMazzo);
    document.getElementById('downloadMergedBtn')?.addEventListener('click', downloadMergedMazzo);
    document.getElementById('applyUpdateBtn')?.addEventListener('click', applyUpdate);

    renderDevicePill();
    renderCatCountStrip();
    (function wireDice() {
      const tryRoll = (e) => {
        e?.preventDefault?.();
        const area = document.getElementById('diceTapArea');
        if (area?.classList.contains('is-disabled')) return;
        if (rollingDice) return;
        rollDice();
      };
      const area = document.getElementById('diceTapArea');
      if (area && !area.dataset.wired) {
        area.dataset.wired = '1';
        area.addEventListener('click', tryRoll);
        area.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tryRoll(e); }
        });
      }
      const btn = document.getElementById('rollDiceBtn');
      if (btn && !btn.dataset.wired) {
        btn.dataset.wired = '1';
        btn.addEventListener('click', tryRoll);
      }
      // expose for 3D board
      window.rollDice = rollDice;
      window.setDiceEnabled = setDiceEnabled;
    })();
    wireDiceCameraUI();
    registerSW();
    
    if (typeof renderHistory === 'function') renderHistory();
    checkResumeBanner();
    updateAlbumBadge();
    checkAlbumAch();
    // Avvio: immersione immediata sul tavolo 3D
    setTimeout(() => {
      try { setLobbyAmbient(true); } catch (_) {}
    }, 120);

/* partita a schermo intero: senza barre del telefono; ☰ richiama i menu */
(() => {
  const full = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
  };
  document.addEventListener('click', e => {
    if (e.target.closest('#launchGameBtn, #tpBoard')) full();
    if (e.target.closest('.bars-btn')) document.body.classList.toggle('show-bars');
    else if (e.target.closest('.tabbar')) document.body.classList.remove('show-bars');
  }, true);
  document.addEventListener('pointerup', e => { if (e.target.closest?.('#tpBoard')) full(); }, true);
})();


/* Click UI leggeri + unlock audio al primo gesto */
(function sfxClickDelegated() {
  let unlocked = false;
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    try { sfx.unlockAudio(); } catch (_) {}
  };
  document.addEventListener('pointerdown', unlock, { once: true, passive: true });
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.cta, .rule-btn, .icon-btn, .count-btn, .pick-btn, .pwr-btn, .tabbar button, .die, .dice-tap');
    if (!el) return;
    if (el.id === 'rollDiceBtn' || el.classList.contains('dice-tap') || el.classList.contains('die')) return;
    try { sfxClick(); } catch (_) {}
  }, true);
})();
