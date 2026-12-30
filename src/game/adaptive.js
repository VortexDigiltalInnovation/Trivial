/**
 * Difficoltà adattiva + profilo skill bot.
 */

const DIFF_ORDER = ['bambini', 'ragazzi', 'adulti', 'esperto'];

/**
 * Stato accuracy per categoria (sessione o persistito).
 * shape: { [cat]: { ok: number, bad: number } }
 */
export function accuracyOf(byCat, cat) {
  const s = (byCat && byCat[cat]) || { ok: 0, bad: 0 };
  const t = (s.ok || 0) + (s.bad || 0);
  if (t < 3) return null; // dati insufficienti
  return s.ok / t;
}

/**
 * Suggerisce la prossima difficoltà in base allo streak e all'accuracy di categoria.
 * @param {string} baseDiff - livello scelto dal giocatore
 * @param {{ streak?: number, byCat?: object, cat?: string }} ctx
 */
export function adaptiveDifficulty(baseDiff, ctx = {}) {
  const baseIdx = Math.max(0, DIFF_ORDER.indexOf(baseDiff));
  let idx = baseIdx;
  const streak = ctx.streak || 0;
  const acc = accuracyOf(ctx.byCat, ctx.cat);

  // streak alto → alza
  if (streak >= 4) idx = Math.min(3, idx + 1);
  else if (streak >= 2) idx = Math.min(3, idx + (Math.random() < 0.4 ? 1 : 0));
  // errori recenti / accuracy bassa → abbassa
  if (streak <= -2) idx = Math.max(0, idx - 1);
  if (acc != null && acc < 0.4) idx = Math.max(0, idx - 1);
  if (acc != null && acc > 0.85 && streak >= 1) idx = Math.min(3, Math.max(idx, baseIdx + 1));

  return DIFF_ORDER[idx] || baseDiff || 'adulti';
}

/**
 * Profilo bot: skill per categoria (0–1) + bias scommesse.
 * @param {'easy'|'medium'|'hard'} botDiff
 */
export function createBotProfile(botDiff = 'medium') {
  const base = { easy: 0.58, medium: 0.78, hard: 0.92 }[botDiff] || 0.78;
  // ogni bot ha 1–2 categorie deboli e 1 forte
  const cats = ['Geografia', 'Storia', 'Scienza', 'Arte', 'Sport', 'Intrattenimento'];
  const shuffled = [...cats].sort(() => Math.random() - 0.5);
  const weak = shuffled.slice(0, 2);
  const strong = shuffled.slice(2, 3);
  const skill = {};
  cats.forEach((c) => {
    let s = base;
    if (weak.includes(c)) s *= 0.72;
    if (strong.includes(c)) s = Math.min(0.98, s + 0.12);
    skill[c] = s;
  });
  return {
    botDiff,
    base,
    skill,
    weak,
    strong,
    // aggressività scommesse
    betAggression: botDiff === 'hard' ? 0.7 : botDiff === 'easy' ? 0.35 : 0.55,
  };
}

/**
 * Scelta risposta bot consapevole della categoria e della difficoltà domanda.
 */
export function botPickAnswer(q, profile) {
  if (!q) return null;
  const catSkill = (profile && profile.skill && profile.skill[q.categoria]) || profile?.base || 0.75;
  const hardQ = q.difficolta === 'esperto' || q.difficolta === 'adulti';
  const skill = hardQ ? catSkill * 0.9 : Math.min(0.97, catSkill + 0.06);
  if (Math.random() < skill) return q.risposta_corretta;
  const wrongs = (q.opzioni || []).filter((o) => o !== q.risposta_corretta);
  if (!wrongs.length) return q.risposta_corretta;
  return wrongs[Math.floor(Math.random() * wrongs.length)];
}

/**
 * Il bot decide se scommettere "correct" | "wrong" | null (passa).
 * @param {{ playerSkillEstimate?: number, tokens?: number }} ctx
 */
export function botDecideBet(profile, ctx = {}) {
  if (!profile) return null;
  if (Math.random() > profile.betAggression) return null; // a volte passa
  const est = ctx.playerSkillEstimate != null ? ctx.playerSkillEstimate : 0.6;
  // se stima alta che l'avversario indovina → scommette correct
  if (est > 0.65) return Math.random() < 0.75 ? 'correct' : 'wrong';
  if (est < 0.4) return Math.random() < 0.7 ? 'wrong' : 'correct';
  return Math.random() < 0.55 ? 'correct' : 'wrong';
}

/** Stima skill giocatore umano da stats */
export function estimatePlayerSkill(stats, cat) {
  const acc = accuracyOf(stats?.byCat, cat);
  if (acc == null) {
    const t = (stats?.correct || 0) + (stats?.wrong || 0);
    if (t < 5) return 0.6;
    return (stats.correct || 0) / t;
  }
  return acc;
}
