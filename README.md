# Sophia Quiz — Bet You Know It

PWA quiz multiplayer basata sulle meccaniche di **Trivial Pursuit: Bet You Know It**.

## Versione 12.23.0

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
