// Chirptenna Log — imagen para compartir (social preview de GitHub y Open Graph de la web), 1280 × 640.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Monta la imagen en HTML con las fuentes, el logo y el mapa de la propia app y la saca a PNG con
// Chrome o Edge sin ventana. Uso: node herramientas/vista-previa/generar.mjs [ruta del navegador]
// Resultado: marca/png/vista-previa-social.png

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const SALIDA = path.join(RAIZ, 'marca', 'png', 'vista-previa-social.png');
const url = (p) => pathToFileURL(path.join(RAIZ, p)).href;
const version = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(RAIZ, 'nucleo', 'src', 'version.ts'), 'utf8'))[1];
const mapa = /CONTINENTES = '([^']+)'/.exec(fs.readFileSync(path.join(RAIZ, 'web', 'src', 'mapa.ts'), 'utf8'))[1];

// Países de muestra (lon, lat, QSOs) para dar idea del mapa de calor; no son datos de nadie.
const PUNTOS = [[-3.4, 40.3, 38], [2, 46.5, 14], [12.5, 42.5, 12], [10, 51, 11], [-1.5, 52.5, 8], [-8, 39.5, 7], [4.5, 50.7, 5],
  [5.5, 52.2, 5], [14.5, 47.5, 4], [19.5, 52, 4], [8, 47, 3], [15, 50, 3], [25, 46, 2], [-92, 37.6, 9], [-80, 50, 2],
  [-47, -15, 3], [-64, -35, 2], [138.4, 36.4, 2], [-6, 32, 2], [25, -29, 1], [132.3, -23.7, 1], [35, 31.5, 1], [-15.5, 28, 6], [-8, 53, 1]];
const color = (n) => (n >= 16 ? '#C5BFFF' : n >= 8 ? '#8A82EE' : n >= 4 ? '#4F46C8' : n >= 2 ? '#343B8A' : '#262A5C');
const circulos = PUNTOS.sort((a, b) => b[2] - a[2]).map(([lon, lat, n]) =>
  `<circle cx="${(180 + lon).toFixed(1)}" cy="${(80 - lat).toFixed(1)}" r="${(1.6 + 0.55 * Math.sqrt(n)).toFixed(2)}" fill="${color(n)}" stroke="${n < 4 ? '#8A82EE' : '#12152B'}" stroke-width="0.35"/>`).join('');

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url(${url('web/fuentes/inter-latin.woff2')}); }
@font-face { font-family: "Space Grotesk"; font-weight: 300 700; src: url(${url('web/fuentes/space-grotesk-latin.woff2')}); }
@font-face { font-family: "JetBrains Mono"; font-weight: 100 800; src: url(${url('web/fuentes/jetbrains-mono-latin.woff2')}); }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1280px; height: 640px; overflow: hidden; }
body { background: #0E1022; color: #E9EBFA; font-family: Inter, sans-serif; position: relative; }
.mapa { position: absolute; left: 330px; top: 92px; width: 1120px; }
.velo { position: absolute; inset: 0; background: linear-gradient(90deg, #0E1022 0%, #0E1022 34%, rgba(14,16,34,.6) 52%, rgba(14,16,34,0) 68%); }
.contenido { position: absolute; left: 80px; top: 104px; width: 900px; display: flex; flex-direction: column; gap: 28px; }
.marca { display: flex; align-items: center; gap: 28px; }
.placa { width: 148px; height: 148px; border-radius: 34px; background: #E9EBFA; display: grid; place-items: center; flex-shrink: 0; }
.placa img { width: 124px; height: 124px; }
h1 { font-family: "Space Grotesk", sans-serif; font-weight: 700; font-size: 80px; line-height: 1; letter-spacing: -1.5px; white-space: nowrap; }
h1 span { color: #E0B84F; }
.lema { font-size: 30px; color: #C9CDE6; margin-top: 12px; }
.lista { display: flex; flex-direction: column; gap: 14px; font-size: 25px; color: #E9EBFA; }
.lista div { display: flex; gap: 14px; align-items: center; }
.lista b { width: 10px; height: 10px; border-radius: 5px; background: #E0B84F; flex-shrink: 0; }
.pastillas { display: flex; gap: 10px; flex-wrap: wrap; }
.pastillas span { font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 20px; padding: 8px 16px; border-radius: 10px; background: #262A5C; color: #F5DE94; border: 1px solid #363C6B; }
.pie { position: absolute; left: 80px; right: 80px; bottom: 44px; display: flex; justify-content: space-between; align-items: center; font-size: 22px; color: #A2A8CC; }
.pie .web { font-family: "JetBrains Mono", monospace; color: #E0B84F; font-weight: 700; }
.indicativo { position: absolute; right: 80px; top: 72px; font-family: "JetBrains Mono", monospace; font-size: 22px; font-weight: 700; color: #F5DE94; background: #171A33; border: 2px solid #E0B84F; border-radius: 12px; padding: 10px 18px; }
</style></head><body>
<svg class="mapa" viewBox="0 0 360 140" aria-hidden="true"><path d="${mapa}" fill="#23274A" stroke="#363C6B" stroke-width="0.2" stroke-linejoin="round"/>${circulos}</svg>
<div class="velo"></div>
<div class="contenido">
  <div class="marca"><div class="placa"><img src="${url('marca/png/icon-512.png')}" alt=""></div>
    <div><h1>Chirptenna <span>Log</span></h1><p class="lema">Logbook para radioaficionados</p></div></div>
  <div class="lista">
    <div><b></b>Diario, concursos y activaciones</div>
    <div><b></b>País DXCC, repetidos y mapa de países al momento</div>
    <div><b></b>En el navegador, sin cuenta y sin conexión</div>
  </div>
  <div class="pastillas"><span>ADIF</span><span>ADX</span><span>Cabrillo</span><span>CSV</span></div>
</div>
<div class="pie"><span class="web">sqtactical.github.io/Chirptenna-Log</span><span>v${version} · Código abierto · AGPL v3</span></div>
</body></html>`;

const navegador = process.argv[2] ?? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
if (!navegador) throw new Error('No encuentro Chrome ni Edge: pasa la ruta del navegador como argumento.');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chirptenna-vista-'));
const pagina = path.join(tmp, 'vista-previa.html');
fs.writeFileSync(pagina, html);
execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1',
  '--window-size=1280,640', '--virtual-time-budget=3000', `--user-data-dir=${path.join(tmp, 'perfil')}`, `--screenshot=${SALIDA}`, pathToFileURL(pagina).href], { stdio: 'ignore' });
fs.rmSync(tmp, { recursive: true, force: true });
console.log('Imagen:', path.relative(RAIZ, SALIDA), fs.statSync(SALIDA).size, 'bytes');
