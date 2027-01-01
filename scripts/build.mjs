/**
 * Build statico senza dipendenze native (fallback se Vite non è disponibile).
 * Copia l'app in dist/ pronta per deploy statico.
 *
 * Uso: node scripts/build.mjs
 * Oppure: npm run build (se Vite installato usa vite; altrimenti questo script)
 */
import {
  cpSync,
  mkdirSync,
  rmSync,
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
} from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');

const FILES = [
  'index.html',
  'app.js',
  'setup.js',
  'app.css',
  'themes.css',
  'polish.css',
  'anim3d.css',
  'cards.css',
  'wow.css',
  'wow.js',
  'board3d.js',
  'egypt-world.js',
  'fantasy-world.css',
  'gestures.js',
  'sw.js',
  'manifest.json',
  'version.json',
  'package.json',
  'quiz.json',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable.png',
  'icon.svg',
  'README.md',
  'cards.css',
  'online.js',
  'voice.js',
  'fantasy3d.js',
  'online.css',
  'sophia_theme.css',
];

const DIRS = ['src', 'img', 'vendor', 'packs'];

function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const s = join(src, name);
    const d = join(dest, name);
    if (statSync(s).isDirectory()) copyDir(s, d);
    else cpSync(s, d);
  }
}

console.log('Sophia static build → dist/');
if (existsSync(dist)) rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const f of FILES) {
  const src = join(root, f);
  if (existsSync(src)) {
    cpSync(src, join(dist, f));
    console.log('  +', f);
  }
}
// elenco dei mazzi: basta copiare un file in packs/ e rifare la build
writeFileSync(join(root, 'packs', 'index.json'), JSON.stringify(readdirSync(join(root, 'packs')).filter((f) => f.endsWith('.json') && f !== 'index.json').sort(), null, 2) + '\n');

for (const dir of DIRS) {
  const src = join(root, dir);
  if (existsSync(src)) {
    copyDir(src, join(dist, dir));
    console.log('  +', dir + '/');
  }
}

// Bump SW cache name in dist
const swPath = join(dist, 'sw.js');
if (existsSync(swPath)) {
  let sw = readFileSync(swPath, 'utf8');
  sw = sw.replace(/sophia-v[\w-]+/, 'sophia-v16-15-0-classiche');
  // ensure packs in ASSETS
  if (!sw.includes('./packs/')) {
    sw = sw.replace(
      "'./src/audio/voice.js',",
      "'./src/audio/voice.js',\n  './packs/anni_80_e_90.sophia-pack.json',\n  './packs/cartoni_anime.sophia-pack.json',\n  './packs/sport.sophia-pack.json',\n  './packs/italia.sophia-pack.json',"
    );
  }
  writeFileSync(swPath, sw);
  console.log('  ~ sw.js cache → sophia-v16-15-0-classiche');
}

// version
writeFileSync(
  join(dist, 'version.json'),
  JSON.stringify({ name: 'sophia-quiz', version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version }, null, 2) + '\n'
);

console.log('Done. Serve with: npx serve dist');
