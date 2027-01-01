// Cambia il numero di versione in tutti i punti insieme.  node scripts/set-version.mjs 16.22.0
// Senza numero controlla solo che coincidano.
import { readFileSync, writeFileSync } from 'fs';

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
  const url = new URL('../' + file, import.meta.url);
  let text = readFileSync(url, 'utf8');
  if (!re.test(text)) throw new Error('Versione non trovata in ' + file);
  if (v) writeFileSync(url, (text = text.replace(re, (_, head) => head + (file === 'sw.js' ? v.replaceAll('.', '-') : v))));
  return [file, text.match(re)[2].replaceAll('-', '.')];
});
console.log(found.map((x) => x.join(' ')).join('\n'));
if (new Set(found.map((x) => x[1])).size > 1) process.exit(1);
