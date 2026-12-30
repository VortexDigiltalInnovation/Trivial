# Sophia Quiz — Bet You Know It

PWA quiz multiplayer basata sulle meccaniche di **Trivial Pursuit: Bet You Know It**.

## Versione corrente: 12.21.0

- Tabellone 3D (three.js), pedine animate, dadi 3D
- 42 caselle, Sedi di Categoria, scommesse, spicchi, power-up
- ~1227 domande · 6 categorie · 4 difficoltà
- Offline PWA, album, achievement, editor, bot

## Struttura (v12.21)

```
src/
  constants.js       categorie, chiavi storage, achievement
  audio/sfx.js       Web Audio + haptic
  data/quiz.js       load / pack / pickQuestion
  game/board.js      logica pura tabellone
  game/state.js      stato partita + save
  utils/storage.js   localStorage tipizzato
  utils/dom.js       helper DOM
app.js               monolite (ancora entry point principale)
board3d.js           rendering Three.js
index.html           shell UI
quiz.json            mazzo domande
```

Vedi `IMPROVEMENTS.md` per il piano di modularizzazione e le prossime feature.

## Avvio

Apri `index.html` in un browser moderno, oppure:

```bash
npm run dev
```

## Installazione PWA

Su Android: “Installa app”. Su iOS: Condividi → Aggiungi a Home.
