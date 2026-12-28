# Orbita Quiz — Vault Powered (v7.4)

## Struttura
- `index.html` — shell UI
- `app.css` / `app.js` — stili e logica separati
- `quiz.json` — 195 domande
- `sw.js` — cache, update, network-first

## v7.4
- Partita rapida su una categoria: si vince con 3 risposte corrette
- Testi e nomi neutralizzati prima di mostrarli
- Riprendi conserva tempo e domanda in sospeso
- Power-up utilizzabili all’apertura della carta, bloccati nel turno del bot
- Achievement di vittoria solo per i giocatori umani

## v7.3
- Split CSS/JS (manutenzione + cache più fine)
- Import JSON rigoroso (schema, limiti, scarti contati)
- Reset Stats nell'Editor
