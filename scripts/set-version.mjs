// Rilascio in un comando:  node scripts/set-version.mjs 16.24.0
// Scrive la versione ovunque, allinea i ?v= e rifà l'elenco dei file offline di sw.js.
// Senza numero controlla soltanto che sia tutto coerente.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');
const v = process.argv[2];
if (v && !/^\d+\.\d+\.\d+$/.test(v)) throw new Error('Versione non valida: ' + v);

const places = [
  ['version.json', /("version": ")([\d.]+)/],
  ['package.json', /("version": ")([\d.]+)/],
  ['manifest.json', /("version": ")([\d.]+)/],
  ['app.js', /(const APP_VERSION = ')([\d.]+)/],
  ['index.html', /(id="appVersion">v)([\d.]+)/],
  ['sw.js', /(const SW_VERSION = 'sophia-v)([\d-]+)/],
];
const found = places.map(([file, re]) => {
  let text = read(file);
  if (!re.test(text)) throw new Error('Versione non trovata in ' + file);
  if (v) writeFileSync(root + file, (text = text.replace(re, (_, head) => head + (file === 'sw.js' ? v.replaceAll('.', '-') : v))));
  return text.match(re)[2].replaceAll('-', '.');
});
if (new Set(found).size > 1) throw new Error('Versioni diverse: ' + found.join(' '));
const version = found[0];

// file offline: pagina, codice, dati e immagini. Dei modelli 3D solo i classici (mondo di partenza).
const walk = (dir) => readdirSync(root + dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(dir + e.name + '/') : [dir + e.name]));
const top = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name)
  .filter((f) => /\.(js|css|html|json|png|svg)$/.test(f) && !['sw.js', 'package.json', 'package-lock.json'].includes(f));
const files = [...top, ...['src/', 'packs/', 'vendor/', 'img/'].flatMap(walk)]
  .filter((f) => !/\.(md|txt)$/.test(f) && (!f.endsWith('.glb') || f.startsWith('img/classic/')))
  .sort();

let html = read('index.html');
const stamped = (f) => (html.includes(`"${f}?v=`) ? `${f}?v=${version}` : f);
const assets = ['./', ...files.map((f) => './' + stamped(f))];
const list = `const ASSETS = [\n${assets.map((a) => `  '${a}',`).join('\n')}\n];`;
const sw = read('sw.js');
if (v) {
  html = html.replace(/((?:src|href)="[^"?]+\?v=)[^"]+/g, '$1' + version);
  writeFileSync(root + 'index.html', html);
  writeFileSync(root + 'sw.js', sw.replace(/const ASSETS = \[[\s\S]*?\n\];/, () => list));
} else if (!sw.includes(list)) {
  throw new Error('Elenco dei file offline non aggiornato: esegui node scripts/set-version.mjs ' + version);
}
const missing = assets.filter((a) => a !== './' && !existsSync(root + a.slice(2).split('?')[0]));
if (missing.length) throw new Error('File mancanti: ' + missing.join(', '));
console.log(`Versione ${version}, ${assets.length} file offline`);
