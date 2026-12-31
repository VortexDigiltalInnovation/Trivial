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

### Family Fantasy visual style
A welcoming fantasy palette designed to appeal to younger players and adults together, with warm quiz panels, elegant gold trim, readable controls and accessible keyboard focus.

## Versione 14.6.0 – Personaggi fantasy integrati
- La selezione pedine include 11 opzioni: sei pedine classiche e cinque personaggi 3D (Mago, Esploratrice, Robot, Volpe, Cavaliere).
- Corretto l'ordine dei nomi rispetto ai modelli 3D per evitare etichette sbagliate.
- Conservato il motore dadi della 14.5.0.
