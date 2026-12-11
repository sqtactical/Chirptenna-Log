// Chirptenna Log — compila la versión web en web/dist sin dependencias.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Quita los tipos de TypeScript con la función de Node (node:module), cambia las importaciones
// .ts por .js y copia los datos, el logo y los iconos. Uso: node web/construir.mjs

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning'); // stripTypeScriptTypes avisa de que es experimental
const WEB = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.dirname(WEB);
const DIST = path.join(WEB, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const escribir = (rel, contenido) => {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, contenido);
  return rel.replaceAll('\\', '/');
};
const copiar = (desde, rel) => escribir(rel, fs.readFileSync(desde));

const archivos = [];

// TypeScript → JavaScript
function compilar(dirOrigen, dirDestino) {
  for (const f of fs.readdirSync(dirOrigen)) {
    const p = path.join(dirOrigen, f);
    if (fs.statSync(p).isDirectory()) { compilar(p, path.join(dirDestino, f)); continue; }
    if (!f.endsWith('.ts')) continue;
    let js = stripTypeScriptTypes(fs.readFileSync(p, 'utf8'), { mode: 'strip' });
    js = js.replace(/(from\s+['"][^'"]+)\.ts(['"])/g, '$1.js$2').replace(/(import\(\s*['"][^'"]+)\.ts(['"])/g, '$1.js$2');
    // En dist, app/ y nucleo/ son hermanas: ../../nucleo/src/x.js → ../nucleo/x.js
    js = js.replaceAll('../../nucleo/src/', '../nucleo/');
    archivos.push(escribir(path.join(dirDestino, f.replace(/\.ts$/, '.js')), js));
  }
}
compilar(path.join(RAIZ, 'nucleo', 'src'), 'nucleo');
compilar(path.join(WEB, 'src'), 'app');

// Página, estilos y manifiesto
for (const f of ['index.html', 'estilos.css', 'manifest.webmanifest']) archivos.push(copiar(path.join(WEB, f), f));

// Datos que usa el programa
archivos.push(copiar(path.join(RAIZ, 'datos', 'cty', 'cty.csv'), 'datos/cty.csv'));
archivos.push(copiar(path.join(RAIZ, 'datos', 'cty', 'LICENCIA.txt'), 'datos/cty-LICENCIA.txt'));
archivos.push(copiar(path.join(RAIZ, 'datos', 'especiales.json'), 'datos/especiales.json'));
archivos.push(copiar(path.join(RAIZ, 'herramientas', 'rareza', 'rareza.json'), 'datos/rareza.json'));

// Marca
// Tipos de letra del prototipo (Google Fonts, latín, OFL 1.1): van dentro para funcionar sin conexión.
for (const f of fs.readdirSync(path.join(WEB, 'fuentes'))) archivos.push(copiar(path.join(WEB, 'fuentes', f), 'fuentes/' + f));

const MARCA = path.join(RAIZ, 'marca');
for (const f of ['logo-chirptenna-log-pequeno.svg', 'logo-chirptenna-log-pequeno-noche.svg']) archivos.push(copiar(path.join(MARCA, f), 'marca/' + f));
archivos.push(copiar(path.join(MARCA, 'favicon.ico'), 'favicon.ico'));
for (const f of ['icon-192-maskable.png', 'icon-512-maskable.png', 'icon-256.png', 'apple-touch-icon.png']) archivos.push(copiar(path.join(MARCA, 'png', f), 'iconos/' + f));
// Imagen para compartir el enlace (Open Graph). Solo la piden las redes, así que no va a la caché del service worker.
copiar(path.join(MARCA, 'png', 'vista-previa-social.png'), 'vista-previa.png');

// Service worker: lista de archivos y versión según su contenido, para que se actualice solo
const huella = crypto.createHash('sha256');
for (const a of archivos.sort()) huella.update(a).update(fs.readFileSync(path.join(DIST, a)));
const version = huella.digest('hex').slice(0, 12);
const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8')
  .replace('__VERSION__', version)
  .replace('__ARCHIVOS__', JSON.stringify(['./', ...archivos.filter((a) => a !== 'index.html')]));
escribir('sw.js', sw);
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

const total = archivos.reduce((s, a) => s + fs.statSync(path.join(DIST, a)).size, 0);
console.log(`web/dist: ${archivos.length + 1} archivos, ${(total / 1024).toFixed(0)} KB, versión ${version}`);
