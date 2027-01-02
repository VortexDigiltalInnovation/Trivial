/**
 * Stato di partita centralizzato (da estendere gradualmente).
 * Per ora espone un oggetto mutabile con API di lettura/scrittura.
 */
import { store } from '../utils/storage.js';

const state = {
  playerCount: 1,
  players: [],
  currentPlayerIdx: 0,
  questionTime: 25,
  winGoal: 6,
  wheelAngle: 0,
  timerId: null,
  timeLeft: 25,
  currentQuestion: null,
  answered: false,
  lastEndSnapshot: null,
  activePack: 'all',
  gameMode: 'classic', // classic | timed | bot | board
  matchSeconds: 300,
  matchLeft: 300,
  matchTimerId: null,
  botThinking: false,
  botDiff: 'medium',
  inMatch: false,
  turnToken: 0,
  betsOn: store.areBetsOn(),
  betTokens: {},
  currentBets: {},
  rollingDice: false,
  wrongLog: [],
  boardPositions: [],
};

export function getState() {
  return state;
}

export function setState(partial) {
  Object.assign(state, partial);
  return state;
}

export function progressOf(p) {
  return window._quickCat ? p.catCorrect || 0 : p.earned.size;
}

export function goalUnit() {
  return window._quickCat ? 'corrette' : 'spicchi';
}

export function serializePlayers(players = state.players) {
  return players.map((p) => ({
    name: p.name,
    target: !!p.target,
    diff: p.diff,
    color: p.color,
    token: p.token,
    photo: p.photo || null,
    score: p.score,
    streak: p.streak,
    earned: [...(p.earned || [])],
    pwr: p.pwr || { f5050: 0, time: 0, skip: 0 },
    isBot: !!p.isBot,
    catCorrect: p.catCorrect || 0,
    boardPos: p.boardPos || 0,
    finalOk: !!p.finalOk,
    finale: p.finale || null,
  }));
}

export function saveGame() {
  if (!state.players.length) return;
  store.setSave({
    players: serializePlayers(),
    currentPlayerIdx: state.currentPlayerIdx,
    wrongLog: state.wrongLog,
    questionTime: state.questionTime,
    winGoal: state.winGoal,
    wheelAngle: state.wheelAngle,
    playerCount: state.playerCount,
    gameMode: state.gameMode,
    matchSeconds: state.matchSeconds,
    matchLeft: state.matchLeft,
    botDiff: state.botDiff,
    activePack: state.activePack,
    betsOn: state.betsOn,
    betTokens: state.betTokens,
    ts: Date.now(),
  });
}

export function clearSave() {
  store.clearSave();
}

export function loadSave() {
  return store.getSave();
}
