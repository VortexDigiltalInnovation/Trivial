# Sophia Quiz — Bet You Know It

PWA quiz multiplayer basata sulle meccaniche di **Trivial Pursuit: Bet You Know It**.

## Versione 12.24.0

- Tabellone 3D, scommesse, spicchi, power-up, offline
- Pack community + libreria (Anni 80/90, Cartoni, Sport, Italia)
- Difficoltà adattiva + bot smart
- Daily Challenge + Voice
- Onboarding + reduced motion
- Build statico (`npm run build` → `dist/`)

## Avvio

```bash
npm run dev          # http://127.0.0.1:5173
npm run build        # genera dist/
npm run preview      # serve dist/
```

In alternativa apri `index.html` tramite un server HTTP locale.

## Vite (opzionale)

`vite.config.js` è pronto. Su macchina con symlink ok:

```bash
npm install
npm run build:vite
```

## Pack ufficiali

In `packs/`:

| File | Contenuto |
|------|-----------|
| `anni_80_e_90.sophia-pack.json` | 46 domande |
| `cartoni_anime.sophia-pack.json` | 25 domande |
| `sport.sophia-pack.json` | 40 domande |
| `italia.sophia-pack.json` | 50 domande |

Si caricano automaticamente in **Editor → Libreria pack** alla prima apertura.


## v12.24

- **Adattamento dispositivo**: phone / tablet / desktop (classi `is-phone`, `is-tablet`, safe-area, hit target touch)
- **Carte ridisegnate**: cornice foil, glare, glow categoria, opzioni più leggibili
- **Mazzo**: ~2710 domande (era ~1227)


## Versione 14.9.0 – Dual Edition
- Scelta tra anima Classica (6 pedine originali) e Fantasy 3D (5 personaggi).
- La selezione è salvata localmente e resta disponibile nel menu giocatori.
- Integrato il modulo 3D aggiornato con undici modelli/varianti di pedina.

## Sophia Quiz 15.2.0 — Dual Edition Polish
- Classica e Fantasy 3D selezionabili liberamente nella lobby; preferenza memorizzata.
- Mantenuti i modelli classici e i cinque modelli fantasy procedurali con accessori/dettagli.
- Pedine con movimento tra caselle, salto, bobbing, sway, anello attivo pulsante, effetti di arrivo e raccolta monete.
- Versione app e cache service worker aggiornate per evitare che installazioni PWA restino bloccate su vecchi asset.
- Build statica pronta per hosting/PWA.


## Sophia Quiz 15.2.0 — Fantasy Pawn Art Pass
- Rifinitura dei dettagli procedurali dei modelli fantasy: rune luminose del mago, accessori e bussola dell'esploratrice, stemma in rilievo e rivetti del cavaliere.
- Versione UI e cache-busting aggiornati per evitare di servire script precedenti.
- Verifica tecnica: sintassi JS e build statica. Test visivo reale su Android non eseguito.


## Sophia Quiz 15.5.0 — Mondo Fantasy 3D
- Aggiunta una selezione separata per il mondo del tabellone: Classico o Fantasy 3D.
- In Fantasy 3D il percorso è composto da 42 tessere rialzate, con materiali e dettagli dedicati alle categorie e alle caselle speciali.
- Scenografia procedurale con castello, foresta, fiume, ponte, cristalli e portali magici.
- La scelta viene salvata localmente; il tabellone Classico originale resta selezionabile e invariato.
- Il movimento tra le caselle e gli impulsi luminosi già presenti sono mantenuti.
