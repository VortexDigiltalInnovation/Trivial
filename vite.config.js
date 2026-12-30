import { defineConfig } from 'vite';
import { resolve } from 'path';
import { copyFileSync, cpSync, mkdirSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';

/** Copia asset statici in dist dopo la build */
function copyStatic() {
  return {
    name: 'sophia-copy-static',
    closeBundle() {
      const dist = resolve(__dirname, 'dist');
      mkdirSync(dist, { recursive: true });
      const files = [
        'quiz.json',
        'manifest.json',
        'version.json',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable.png',
        'icon.svg',
        'sw.js',
        'board3d.js',
        'gestures.js',
        'wow.js',
        'wow.css',
        'app.css',
        'polish.css',
      ];
      for (const f of files) {
        if (existsSync(resolve(__dirname, f))) {
          copyFileSync(resolve(__dirname, f), resolve(dist, f));
        }
      }
      for (const dir of ['img', 'vendor', 'packs']) {
        if (existsSync(resolve(__dirname, dir))) {
          cpSync(resolve(__dirname, dir), resolve(dist, dir), { recursive: true });
        }
      }
      // Aggiorna SW: elenca asset hashed se presenti + statici
      try {
        const swPath = resolve(dist, 'sw.js');
        let sw = readFileSync(swPath, 'utf8');
        const assets = readdirSync(dist)
          .filter((n) => n.endsWith('.js') || n.endsWith('.css'))
          .map((n) => `./${n}`);
        // non riscriviamo tutto il SW: aggiungiamo solo nota versione build
        sw = sw.replace(/sophia-v12-\d+[-\w]*/, 'sophia-v12-23');
        writeFileSync(swPath, sw);
      } catch (_) {}
      console.log('[sophia] static assets copied to dist/');
    },
  };
}

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
      output: {
        // code-split moduli app
        manualChunks(id) {
          if (id.includes('/src/game/')) return 'game';
          if (id.includes('/src/data/')) return 'data';
          if (id.includes('/src/audio/')) return 'audio';
          if (id.includes('/src/ui/')) return 'ui';
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
  plugins: [copyStatic()],
});
