# Sophia Quiz — Piano di miglioramento (v12.21+)

## Stato attuale (v12.20 → 12.21)

App PWA matura e funzionante. In questa sessione è stata introdotta la **fondazione modulare** senza rompere il monolite esistente.

### Nuova struttura

```
src/
  constants.js          # CATS, BOARD_SIZE, STORAGE_KEYS, ACHIEVEMENTS
  audio/sfx.js          # Web Audio + haptic (esportato, riusabile)
  data/quiz.js          # load, pack filter, pickQuestion, seen/reported
  game/
    board.js            # logica pura tabellone (posizioni, HQ, move)
    state.js            # stato partita centralizzato + save/load
  utils/
    storage.js          # localStorage tipizzato e sicuro
    dom.js              # esc, $, toast, show/hide
```

Il file `app.js` (monolite) **continua a funzionare** come prima. I moduli sono pronti per essere importati progressivamente.

---

## Roadmap operativa

### Fase 1 — Modularizzazione (in corso) ✅ avviata
1. Estrarre constants, storage, audio, quiz, board logic ← **fatto**
2. Far importare ad `app.js` i moduli (`type="module"`) senza cambiare comportamento ← **fatto (v12.21)**
3. Spostare funzioni duplicate dal monolite ai moduli (pickQuestion, pack filter, …) ← **fatto (v12.21)**
4. Spezzare UI: board-svg estratto ← **fatto**; restano screens/HUD/editor

### Fase 2 — Build leggero (opzionale ma consigliato)
- Aggiungere Vite:
  ```bash
  npm i -D vite
  # vite.config.js con root = .
  npm run dev / npm run build
  ```
- Code-splitting: `board3d.js` e `quiz.json` lazy
- Minificazione + hash asset per cache busting migliore

### Fase 3 — Multiplayer online
- WebRTC datachannel (peer-to-peer, zero server) per 2–4 giocatori
- Oppure PartyKit / Supabase Realtime per room persistenti
- Spectator link già predisposto dal tabellone live

### Fase 4 — Gameplay
- Difficoltà adattiva basata su streak e accuracy per categoria
- Bot che scommette e sbaglia in modo credibile sulle categorie deboli
- Modalità Blitz (10 domande) e Solo-Sedi
- Report domanda in-game → alimenta `reported`

### Fase 5 — Polish
- Onboarding 30s interattivo
- `prefers-reduced-motion` + toggle
- ARIA completo sul tabellone
- Daily Challenge + classifica locale
- Voice (Web Speech API) opzionale

---

## Come usare i nuovi moduli da subito

In un nuovo script o quando `app.js` passerà a `type="module"`:

```js
import { CATS, BOARD_SIZE } from './src/constants.js';
import { store } from './src/utils/storage.js';
import * as sfx from './src/audio/sfx.js';
import { loadQuizJson, pickQuestion } from './src/data/quiz.js';
import { buildBoardPositions, nextBoardPos } from './src/game/board.js';
import { getState, setState, saveGame } from './src/game/state.js';
```

---

## Prossimo passo consigliato

Collegare `app.js` ai moduli (Fase 1.2) mantenendo 100% di compatibilità funzionale, poi estrarre il rendering del tabellone SVG in `src/ui/board-svg.js`.

## v12.22 — Feature pack

### Pack community + import migliorato
- Formato `sophia-pack-v1` (`name`, `author`, `version`, `questions`)
- Import array legacy o pack object
- Merge / replace / solo-libreria
- Esporta pack + libreria locale (max 20)

### Difficoltà adattiva + bot smart
- `adaptiveDifficulty()` su streak e accuracy per categoria
- Bot con categorie forti/deboli e skill differenziata
- Toggle 🎯 Adapt ON/OFF in partita

### Voice + Daily Challenge
- Web Speech API (🗣️ Voice + 🔊 Leggi)
- Daily 10 domande seedate dalla data UTC
- Record giornaliero in localStorage

## v12.23 — Build, UX, contenuti

### Build
- `scripts/build.mjs` → `dist/` (senza dipendenze native)
- `scripts/dev.mjs` → server statico porta 5173
- `vite.config.js` opzionale (`npm run build:vite` se Vite installabile)

### UX polish
- Onboarding 4 step (prima visita)
- Toggle reduced motion (✨/💤) + `prefers-reduced-motion`

### Pack tematici ufficiali
- Anni 80 e 90 · Cartoni & Anime · Sport · Italia

## v12.72 — Temi grafici originali

- Palette riviste (Aurora, Tramonto, Neon) con variabili complete: glass, board, card, on-accent
- Due temi nuovi: **Laguna** (acque veneziane + oro) e **Vesuvio** (lava / ossidiana)
- Sfondi a strati radiali per atmosfera, glow sullo stage, board 3D tinta per tema
- Titoli con gradienti distintivi per ciascun tema
- Griglia temi adattiva (4 / 3 / 2 colonne)

## v12.73 — Light per tema + Costellazione

- Varianti **light** dedicate per Aurora, Tramonto, Neon, Laguna, Vesuvio, Costellazione
- Tema chiaro/scuro ortogonale al tema grafico (toggle Tema + griglia)
- Nuovo tema **Costellazione**: indaco notturno, viola e stelle d'oro

## v12.74 — Riorganizzazione temi

- `src/ui/themes.js`: catalogo unico, applyTheme / toggleLight / initThemes / renderThemeGrid
- `themes.css`: tutte le palette, atmosfere, glow e layout griglia
- Griglia temi generata dal catalogo (niente bottoni hard-coded in HTML)
- Chiaro/scuro ortogonale al tema grafico; system segue prefers-color-scheme
- app.js delega tutto a `initThemes()`

## v12.75 — Sezione Impostazioni

- Nuova tab **Impostazioni** (e scorciatoia ⚙️ in header)
- Tema grafico, chiaro/scuro, animazioni, suoni, voce, difficoltà adattiva
- Aggiornamenti, cache, installazione PWA, download mazzo, guida
- Step 3 partita resta su modalità / mazzo / timer / nuclei
- Voice/Adapt rimossi dalla schermata carta (solo “Leggi”)

## v12.76 — UI densità + navigazione

- Pulsanti "Quanti giocatori?" e modalità più compatti (meno spazio vuoto)
- Versione app piccola accanto al logo (header)
- Device pill senza versione ridondante
- **Editor** rimosso dalla tabbar → accessibile da Impostazioni
- gestures.js aggiornato (4 tab: Gioca · Album · Trofei · Impostazioni)
- Swipe orizzontale e back-gesture allineati alla nuova tabbar

## v12.77 — Foto giocatore

- Avatar cliccabile in “Chi scende in campo?”
- Caricamento foto da galleria o fotocamera (`capture="user"`)
- Ridimensionamento automatico a 160×160 JPEG
- Foto mostrata nello strip di gioco e sul podio finale
- Persistenza in `orbita_looks` (localStorage) e nel salvataggio partita
- Doppio tap sull’avatar per rimuovere la foto

## v12.78 — Album figurine + dadi realistici + foto tabellone

### Album stile figurine
- Copertina dedicata con progresso e shine
- Pagine interne con navigazione (‹ ›) e 12 carte per pagina
- Carte come tasche/figurine (bordo foil, slot vuoti tratteggiati)
- Pulsante per tornare alla copertina

### Suono dadi realistico
- `sfxDice()` riscritto: scossa in mano → cascata impatti legno/plastica → settle
- `sfxDiceLand()` più solido e con cue leggero sul valore

### Foto nel ranking live
- Avatar (foto o iniziale colorata) in ogni riga del tabellone live

## v12.79 — Morte del foglio di plastica (Direzione 1)

- Entrata diretta sul tavolo: tabellone 3D ambient a schermo intero dietro i menu
- Idle animation: rotazione lenta + oscillazione dadi
- Pannelli lobby a vetro (glass) su step 1/2/3
- `Board3D.setIdle()` + `Board3D.attachTo()` per passare da ambient a partita
- Veil leggero per leggibilità dei controlli
- Copy: «Sei al tavolo»

## v12.80 — Avatar come pedine

- Se il giocatore ha una foto, sul tabellone 3D appare una pedina-avatar (disco + foto verticale + anello colore)
- Stesso avatar sulle pedine 2D SVG (`.tp-token.has-photo`)
- Lobby ambient mostra le foto già salvate in `looks`
- Toast: «Avatar pronto — sarà la tua pedina sul tabellone»

## v12.81 — Firma dadi + presentatore vocale (Direzioni 2 e 4)

### Dadi reali come firma
- Micro-zoom + flash sul fermo (`dice-cam-view.is-locked`)
- Scia di particelle dalla camera verso la pedina corrente
- Suono land + annuncio «Dadi fermi.»

### Voice presentatore
- `announce()` in voice.js: Scommessa massima, Colpo di scena, Sorpasso, Esatto, Combo, Spicchio…
- Hook su fase scommesse, risposta corretta/sbagliata, sorpasso in classifica

## v12.82 — Animazioni avatar 3D

- Bob verticale + sway leggero su tutte le pedine
- Avatar-foto: ritratto billboard verso la camera + “respiro” di scala
- Anello del giocatore corrente: rotazione continua + pulse
- Rispetta `prefers-reduced-motion`

## v12.83 — Shader personalizzati 3D

Tre ShaderMaterial in `board3d.js`:

1. **fresnelRingMat** — alone energetico (additive Fresnel + pulse) sull’anello del giocatore attivo e alone dietro l’avatar
2. **holoMat** — cornice iridescente sulla foto-avatar (rainbow da angolo di vista + bande UV animate)
3. **goldShaderMat** — oro con highlight che scorre (disponibile per dettagli futuri)

Uniform `uTime` aggiornato ogni frame. Rebuild tabellone resetta la lista uniformi.

## v12.84 — Premium: felt + oro + album olografico

### Tabellone 3D
- **feltMat**: panno verde con rumore multi-ottava e fibre (base + centro)
- **goldShaderMat**: anelli oro esterni e centrali con highlight che scorre
- **hqRimMat**: alone additivo sulle caselle HQ

### Album figurine
- Carte sbloccate = **holo-card** interattive
- Pointer: tilt 3D (perspective) + glare e bande iridescenti che seguono il dito
- Colore categoria nella banda olografica
- Rispetta prefers-reduced-motion

## v12.85 — Tabellone legno / feltro / ottone (reference board)

Allineato al design dell’immagine e al pack `sophia_board_assets_3d`:

- Palette: noce `#5C3A21`, acero `#E6D3B3`, feltro `#1E4D36`, ottone `#B89748`
- Base in legno noce + anello ottone shader
- Centro felt + arco in noce + keystone ottone + pedina tornita
- Targhetta SOPHIA + testo «Tocca i dadi»
- Dadi in legno acero
- Categorie con colori `painted_tiles`
- Barra turno stile pergamena/ottone


## v15.4.0 — Eroi Fantasy 3D e movimento sul percorso

- Rifinitura delle cinque pedine fantasy (Mago, Esploratrice, Robot, Volpe, Cavaliere): occhi e riflessi, cuciture, placche, fibbie, dettagli metallici e accessori.
- Movimento delle pedine lungo le caselle intermedie, con animazione morbida e impulso luminoso all'arrivo su ogni casella.
- Modalità Classica e Fantasy conservate; nessuna dipendenza da modelli esterni.
- Aggiornati cache PWA e numero versione a 15.4.0.

## v15.4.0 — Fantasy HQ preview + studio lighting
- Anteprime dei personaggi renderizzate a 384×384 con pixel ratio adattivo fino a 2.
- La selezione personaggi include ora anche il pass di dettagli Fantasy, coerente con le pedine 3D in partita.
- Illuminazione studio a tre contributi (key, fill e rim) per migliorare leggibilità di metalli, tessuti e volumi.
- Cache PWA aggiornata per forzare il caricamento della nuova versione.
