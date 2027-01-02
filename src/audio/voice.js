/**
 * Voice: lettura domande con Web Speech API.
 */
let preferredVoice = null;
let enabled = true;
let readingQuestion = false;

export function isVoiceSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function setVoiceEnabled(on) {
  enabled = !!on;
  if (!enabled) stopSpeaking();
}

export function isVoiceEnabled() {
  return enabled;
}

function pickVoice() {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  // preferisci italiano
  const it = voices.find((v) => /^it/i.test(v.lang)) || voices.find((v) => /italian/i.test(v.name));
  preferredVoice = it || voices[0];
  return preferredVoice;
}

export function stopSpeaking() {
  try {
    if (isVoiceSupported()) window.speechSynthesis.cancel();
  } catch (_) {}
}

/**
 * Legge una domanda (e opzionalmente le opzioni).
 * @param {string} text
 * @param {{ rate?: number, pitch?: number }} opts
 */
export function speak(text, opts = {}) {
  // i commenti non dipendono dal pulsante Voce: li zittisce solo il pulsante Suoni
  const muted = opts.comment ? localStorage.getItem('orbita_sound') === 'off' : !enabled;
  if (muted || !isVoiceSupported() || !text) return;
  try {
    // i commenti si mettono in coda, il resto interrompe quello che si sta dicendo
    if (!opts.queue) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'it-IT';
    u.rate = opts.rate != null ? opts.rate : 1.02;
    u.pitch = opts.pitch != null ? opts.pitch : 1;
    const v = preferredVoice || pickVoice();
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

export function speakQuestion(q, withOptions = false) {
  if (!q) return;
  let t = q.domanda || '';
  if (withOptions && Array.isArray(q.opzioni)) {
    t += '. Opzioni: ' + q.opzioni.map((o, i) => `${i + 1}: ${o}`).join('. ');
  }
  speak(t);
  readingQuestion = true;
}

/** Commenti da presentatore sarcastico. {n} = nome di chi gioca */
const CUES = {
  bets: ['Fate le vostre scommesse.', 'Puntate pure. Tanto la fiducia è gratis.', 'Scommettete: ci crede davvero qualcuno?', 'Avanti, tradite pure gli amici.', 'Si accettano scommesse. E rimpianti.'],
  twist: ['Colpo di scena. Non se lo aspettava nessuno, nemmeno il copione.'],
  overtakes: ['Sorpasso! Qualcuno là dietro sta fingendo di non essersene accorto.', '{n} mette la freccia e saluta tutti.', 'Cambio al vertice. Le lamentele allo sportello, grazie.', 'Sorpasso in piena curva. Elegante? No. Efficace? Purtroppo.'],
  diceLock: ['Dadi fermi. Niente spinte.', 'Fermi tutti. I dadi hanno parlato.', 'Letti. E no, non si rifanno.', 'Dadi registrati. Le proteste sono inutili.'],
  doubles: ['Doppio! La fortuna aiuta chi non ha studiato.', 'Un doppio. Controllate quei dadi.', 'Doppio! Che sfacciataggine.', '{n} tira un doppio. Gli altri tirano un sospiro.'],
  lowRoll: ['Che lancio poderoso. Quasi ci si muove.', 'Con calma, eh. Il tabellone non scappa.', 'Un passettino. Emozionante.', 'Lancio da bradipo. Complimenti.'],
  bigRoll: ['Guarda che corsa. Peccato che poi tocchi pensare.', 'Gambe lunghe. Vediamo la testa.', 'Dritti verso la prossima figuraccia!'],
  trap: ['Trappola. Ci sei andato dritto, con una certa classe.', 'Oh, la casella trappola. Che tempismo.', 'Benvenuto nella trappola. Accomodati pure.'],
  rollAgain: ['Tira ancora. Non te lo sei meritato, ma succede.', 'Altro lancio. Il regolamento è molto generoso.'],
  hq: ['Sede di categoria. Adesso si fa sul serio, si fa per dire.', 'Qui c’è lo spicchio. Vedi di non sprecarlo.', 'Sede! Trattieni il fiato, e magari anche le sciocchezze.'],
  wedge: ['Spicchio conquistato. E ora chi lo sopporta più?', 'Uno spicchio! Gli altri fingono di essere contenti.', 'Spicchio preso. Fai pure il giro d’onore, ma breve.', 'Incredibile: {n} sapeva davvero qualcosa.'],
  combo: ['Combo! Di questo passo è sospetto.', 'Ancora giusta? Mostrami il telefono.', 'Serie positiva. Godila, tanto non dura.', '{n} non si ferma più. Qualcuno faccia qualcosa.'],
  correct: ['Esatto! Perfino io sono sorpreso.', 'Giusto. La fortuna, o hai studiato di nascosto?', 'Risposta corretta. Non montarti la testa.', 'Bravo, uno su mille ce la fa.', 'Esatto. Lo sapevi o hai tirato a caso? Non dirmelo.', 'Giusta! Segnate la data sul calendario.', 'Corretto. Il tuo cervello ha timbrato il cartellino.', 'Ma guarda, {n} ne ha azzeccata una.'],
  wrong: ['Sbagliato. Ma con che sicurezza!', 'No. Però che coraggio a dirlo ad alta voce.', 'Risposta sbagliata. L’enciclopedia si è appena offesa.', 'Nemmeno vicino. Anzi, dalla parte opposta.', 'Ottima risposta, per un’altra domanda.', 'Sbagliata. Il tuo neurone di turno era in pausa caffè.', 'Errore! Da qualche parte un professore sta piangendo.', 'Mi dispiace. No, scherzo, mi diverto tantissimo.', '{n}, vuoi un aiutino? Troppo tardi.', 'Hai risposto con il cuore. La prossima volta usa la testa.', 'Sbagliato. Facciamo finta che ti sia scivolato il dito.'],
  timeout: ['Tempo scaduto. Stavi aspettando un segno dal cielo?', 'Fine del tempo. Bellissimo silenzio, però.', 'Troppo tardi. Anche le tartarughe hanno risposto.', '{n}, il tempo è finito. La riflessione era profondissima, immagino.'],
  yourTurn: ['Tocca a te. Stupiscici.', 'Tocca a {n}. Abbassate le aspettative.', '{n}, il palco è tuo. Vai piano con le figuracce.', 'Ora {n}. Silenzio, sta per pensare.', 'Avanti {n}, facci sognare.', 'Turno di {n}. Preparate i fazzoletti.'],
  win: ['{n} vince! Sarà insopportabile per settimane.', 'Partita finita. Complimenti a {n}, condoglianze agli altri.', '{n} trionfa. Gli altri chiedono il riconteggio.', 'Vittoria! Finalmente un po’ di silenzio dagli sconfitti.'],
};

/* per i bambini: si scherza, senza pungere */
const GENTLE = {
  correct: ['Esatto! Che campione!', 'Giusto! Il gufo è impressionato.'],
  wrong: ['Ops! Il gufo si è coperto gli occhi.', 'Quasi! Beh, quasi quasi.', 'Questa era birichina. La prossima è tua.'],
  timeout: ['Tempo finito! Le lancette correvano troppo.'],
  yourTurn: ['Tocca a {n}. Forza!'],
  trap: ['Ops, una trappola! Niente paura.'],
  lowRoll: ['Piccoli passi, grandi esploratori.'],
};

/* Una vittima estratta a inizio partita. {n} = chi gioca, {o} = un avversario, {v} = la vittima */
const ROAST = {
  yourTurn: ['Tocca di nuovo a {n}. {o} può anche andare a farsi un caffè, tanto non rischia niente.', 'Ecco {n}, il mio bersaglio preferito. Fai vedere a {o} come NON si fa.', '{n}, è il tuo turno. {o} sta già ridendo, e non hai ancora aperto bocca.', 'Signore e signori, {n}. Abbassate le aspettative, poi abbassatele ancora.', 'Tocca a {n}. Ho chiesto a {o} di non suggerire. Anzi, suggerisci pure, serve tutto.', '{n}, ce l’ho con te. Sì, proprio con te, non con {o}.'],
  correct: ['Giusta. {o} l’avrebbe detta in metà del tempo, ma accontentiamoci.', '{n} ne indovina una! {o}, controlla che non abbia il telefono sotto il tavolo.', 'Esatto, {n}. Era la più facile della serata, quelle difficili le tengo per {o}.', 'Corretto. Anche un orologio fermo segna l’ora giusta due volte al giorno, vero {n}?', 'Bravo {n}. Ora sei quasi al livello di {o} quando dorme.'],
  combo: ['Due di fila per {n}. {o}, chiama qualcuno, non è normale.', '{n} in serie positiva. Sto già preparando le scuse per quando finirà.'],
  wedge: ['Uno spicchio a {n}. Devono averlo regalato. {o} se lo è dovuto sudare.', '{n} conquista uno spicchio. Pure le pietre rotolano, ogni tanto.'],
  wrong: ['Sbagliato! {n}, {o} la sapeva. La sapeva anche il tavolo.', 'No, {n}. {o}, per favore, spiegaglielo con dei disegnini.', 'Ancora tu, {n}? Comincio a pensare che {o} giochi a un altro gioco, quello in cui si risponde bene.', 'Errore magistrale. {n}, sei l’unica persona che riesce a far sembrare {o} un premio Nobel.', '{n}, lo dico con affetto: nessuno. Nessuno avrebbe risposto così. {o} è senza parole.', 'Sbagliato. Segnalo a tutti che {n} era sicurissimo. Che spettacolo.'],
  timeout: ['{n}, tempo scaduto. {o} in questo tempo rispondeva tre volte.', 'Finito il tempo. {n} sta ancora leggendo la domanda, qualcuno lo avvisi.'],
  lowRoll: ['Lancio ridicolo, {n}. Perfino i dadi non vogliono stare con te.', '{n} avanza di un niente. {o} ti saluta da lontano.'],
  bigRoll: ['Gran lancio, {n}. Unico talento della serata: non richiede di sapere nulla.'],
  doubles: ['Doppio per {n}. La fortuna si è confusa, voleva andare da {o}.'],
  trap: ['{n} nella trappola! L’avevo messa lì apposta per te.', 'Trappola. {o} l’avrebbe evitata. Tu l’hai cercata.'],
  overtakes: ['{n} passa in testa. {o}, è un’emergenza, fai qualcosa.'],
  win: ['Vince {n}? Chiedo il riconteggio. {o}, dimmi che stavi solo scherzando.'],
  bets: ['Si scommette su {v}. Consiglio dell’esperto: puntate sull’errore.'],
};
const PRAISE = {
  yourTurn: ['Tocca a {n}, mente raffinata. {v}, prendi appunti.', 'Ecco {n}. Finalmente qualcuno di competente.', '{n}, è il tuo momento. Fai vedere a {v} come si fa.', 'Tocca a {n}. Che classe, che portamento. Niente a che vedere con {v}.'],
  correct: ['Splendido, {n}! {v}, hai visto? Si fa così.', 'Esatto! {n}, sei una gioia per le mie orecchie, dopo {v}.', 'Perfetto, {n}. Un’intelligenza che commuove.', 'Giustissima. {n}, potresti dare ripetizioni a {v}.', 'Magnifico, {n}. Io non avrei saputo dirlo meglio.'],
  combo: ['{n}, sei inarrestabile. Applausi, anche da {v}.', 'Che serie! {n}, sei un’enciclopedia con le gambe.'],
  wedge: ['Spicchio meritatissimo per {n}. {v}, questo si chiama talento.', '{n} conquista lo spicchio con un’eleganza rara.'],
  wrong: ['Peccato, {n}. Domanda cattiva, non era colpa tua.', 'Ci sei andato vicinissimo, {n}. Molto più di quanto farebbe {v}.', 'Capita anche ai migliori, {n}. A {v} capita sempre, è diverso.'],
  timeout: ['{n} stava ragionando con cura. {v}, impara cos’è la profondità.'],
  lowRoll: ['Passo misurato, {n}. La saggezza non corre.'],
  bigRoll: ['Che lancio, {n}! La fortuna sa riconoscere chi vale.'],
  doubles: ['Doppio! {n}, anche i dadi ti stimano.'],
  trap: ['Che sfortuna, {n}. Quella trappola era destinata a {v}.'],
  overtakes: ['{n} passa in testa. Tutto come doveva andare.'],
  win: ['{n} vince, con pieno merito. {v}, alzati e applaudi.'],
};

const bags = {};
/** Pesca una battuta senza ripeterla finché non sono uscite tutte */
export function cueLine(key, { name = '', gentle = false, victim = '', other = '' } = {}) {
  const isVictim = victim && name === victim;
  // con una vittima in gioco: sfottò per lei, elogi (paragonandoli a lei) per gli altri
  const special = victim && (isVictim || !gentle) ? (isVictim ? ROAST : PRAISE)[key] : null;
  const pool = special || (gentle && GENTLE[key]) || CUES[key];
  if (!pool) return String(key || '');
  const who = name && name !== 'Tu' ? name.replace(' · ', ', ') : '';
  const usable = pool.filter((t) => (who || !t.includes('{n}')) && (other || !t.includes('{o}')));
  const id = (special ? (isVictim ? 'r:' : 'p:') : gentle ? 'g:' : '') + key;
  let left = (bags[id] || []).filter((t) => usable.includes(t));
  if (!left.length) left = [...usable];
  const text = left.splice(Math.floor(Math.random() * left.length), 1)[0] || '';
  bags[id] = left;
  const plain = (t) => String(t).replace(' · ', ', ');
  return text.replaceAll('{n}', who).replaceAll('{o}', plain(other)).replaceAll('{v}', plain(victim))
    .replace(/(^|\s)([Aa]) (?=[Aa])/g, '$1$2d ').replace(/(^|\s)([Ee]) (?=[Ee])/g, '$1$2d ');
}

/** Pronuncia un testo come commento (rispetta il tasto Suoni) */
export function comment(text, opts = {}) {
  if (!text) return;
  // un commento interrompe la lettura della domanda, ma non un altro commento;
  // se però ce n'è già uno in attesa, si butta l'arretrato
  if (readingQuestion || (isVoiceSupported() && window.speechSynthesis.pending)) stopSpeaking();
  readingQuestion = false;
  speak(text, {
    queue: true,
    comment: true,
    rate: opts.rate != null ? opts.rate : 1.04,
    pitch: opts.pitch != null ? opts.pitch : 0.92 + Math.random() * 0.22,
  });
}

/**
 * Commento scenico breve; restituisce la battuta, da mostrare anche a schermo.
 * @param {keyof typeof CUES | string} key
 */
export function announce(key, opts = {}) {
  const text = cueLine(key, opts);
  comment(text, opts);
  return text;
}

export { CUES as ANNOUNCE_CUES };

// Chrome carica le voci in async
if (typeof window !== 'undefined' && isVoiceSupported()) {
  try {
    window.speechSynthesis.onvoiceschanged = () => pickVoice();
    pickVoice();
  } catch (_) {}
}
