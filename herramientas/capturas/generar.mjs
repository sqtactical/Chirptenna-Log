// Chirptenna Log — capturas de pantalla del README, con QSOs inventados.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Abre web/dist en Chrome o Edge sin ventana, con un perfil temporal y el reloj fijo, mete datos de
// ejemplo y guarda las capturas en docs/capturas/. No toca los datos de tu navegador.
// Uso: node web/construir.mjs && node herramientas/capturas/generar.mjs [ruta del navegador]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { leerCtyCsv, resolverDxcc } from '../../nucleo/src/indicativos.ts';
import { rstPorDefecto } from '../../nucleo/src/bandas.ts';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const SALIDA = path.join(RAIZ, 'docs', 'capturas');
const PUERTO = 5187;
const WEB = `http://localhost:${PUERTO}/`;
const AHORA = Date.parse('2026-10-24T14:32:00Z');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ---------- datos de ejemplo ----------
const cty = leerCtyCsv(fs.readFileSync(path.join(RAIZ, 'datos', 'cty', 'cty.csv'), 'utf8'));
let semilla = 7;
const azar = (n) => { semilla = (semilla * 48271) % 2147483647; return semilla % n; };
const elige = (lista) => lista[azar(lista.length)];
const letra = () => String.fromCharCode(65 + azar(26));
// Prefijo y peso: cuantas más veces sale, más QSOs.
const PREFIJOS = Object.entries({ EA1: 5, EA3: 6, EA4: 5, EA7: 6, EA8: 4, EA6: 3, CT1: 5, F5: 9, I2: 9, DL2: 12, G4: 8, ON4: 5, PA3: 6, OE3: 3, HB9: 4, SP5: 6, OK1: 6,
  OM3: 2, HA5: 4, S51: 3, '9A2': 3, YO3: 4, LZ1: 3, SV1: 3, UR5: 4, SM5: 3, LA3: 2, OH2: 3, OZ1: 2, EI4: 2, GM4: 2, LY2: 2, YL2: 1, ES1: 1, CN8: 2, '4X1': 2, K1: 9, W3: 6, N4: 4,
  VE3: 4, PY2: 4, LU5: 3, CX2: 1, CO2: 1, JA1: 3, VK3: 1, ZS6: 1, VU2: 1, A41: 1, BY1: 1, YB1: 1, ZL2: 1, HI8: 1, '5B4': 2, TF3: 1 }).flatMap(([p, n]) => Array(n).fill(p));

function qsos(logId, n, o) {
  const vistos = new Set(), lista = [];
  for (let i = 0; lista.length < n; i++) {
    const indicativo = elige(PREFIJOS) + 'Q' + elige(['R', 'S', 'T', 'U']) + letra() /* códigos Q: no se asignan como sufijo */;
    const r = resolverDxcc(cty, indicativo), e = r?.entidad;
    if (!e || vistos.has(indicativo)) continue;
    vistos.add(indicativo);
    const modo = elige(o.modos), rst = rstPorDefecto({ modo });
    const inicioUtc = new Date(o.hasta - (n - lista.length) * o.cada - azar(o.cada / 2)).toISOString().slice(0, 16) + ':00Z';
    const q = { id: `${logId}-${lista.length}`, logId, indicativo, inicioUtc, banda: o.bandas(lista.length / n), modo, rstEnv: rst, rstRec: rst, origen: 'tecleado',
      dxcc: e.dxcc, pais: e.nombre, zonaCq: r.cq, creado: inicioUtc };
    if (o.zona) { q.intercambioEnv = '14'; q.intercambioRec = String(/^[KWN]/.test(indicativo) ? elige([3, 4, 5]) : r.cq).padStart(2, '0'); }
    lista.push(q);
  }
  return lista;
}
const min = 60000;
const regla = { banda: true, modo: 'grupo', dia: 'no', accion: 'avisar' };
const HF = ['160m', '80m', '40m', '20m', '15m', '10m'];
const logs = [
  { id: 'diario', tipo: 'diario', nombre: 'Logbook diario', indicativoEstacion: 'EA5XXX', locator: 'IM98', estado: 'abierto' },
  { id: 'cqww', tipo: 'concurso', actividad: 'concurso', nombre: 'CQ WW DX SSB', indicativoEstacion: 'EA5XXX', inicio: '2026-10-24T00:00:00Z', fin: '2026-10-25T23:59:00Z', bandas: HF, modos: ['SSB'],
    reglaRepetidos: regla, intercambio: 'rst-zona', intercambioEnviado: '14', puntuacion: { concurso: 'CQ-WW-SSB' }, estado: 'abierto' },
  { id: 'pota', tipo: 'concurso', actividad: 'activacion', nombre: 'Mañana en el parque', indicativoEstacion: 'EA5XXX/P', inicio: '2026-10-18T08:00:00Z', fin: '2026-10-18T12:00:00Z', locator: 'IM98', bandas: ['40m', '20m'], modos: ['SSB', 'CW'],
    reglaRepetidos: { ...regla, dia: 'utc' }, intercambio: 'rst', referencias: { pota: 'EA-0123', wwff: 'EAFF-0123' }, estado: 'abierto' },
];
const datos = {
  logs,
  qsos: [
    ...qsos('diario', 420, { hasta: AHORA, cada: 9 * 3600000, modos: ['SSB', 'SSB', 'CW', 'FT8', 'FT8'], bandas: () => elige(['40m', '20m', '20m', '15m', '10m']) }),
    ...qsos('cqww', 312, { hasta: AHORA, cada: 1.25 * min, modos: ['SSB'], zona: true, bandas: (x) => elige(x < 0.3 ? ['40m', '20m'] : x < 0.6 ? ['20m', '15m'] : x < 0.8 ? ['15m', '10m'] : ['10m', '10m', '20m']) }),
    ...qsos('pota', 47, { hasta: Date.parse('2026-10-18T10:40:00Z'), cada: 3 * min, modos: ['SSB', 'SSB', 'CW'], bandas: (x) => (x < 0.6 ? '40m' : '20m') }),
  ],
  config: [{ clave: 'perfil', valor: { indicativo: 'EA5XXX', nombre: 'Operador', locator: 'IM98', idioma: 'es' } }, { clave: 'ultimoLog', valor: 'cqww' },
    { clave: 'ultimaCopia', valor: new Date(AHORA).toISOString() }, { clave: 'ultimaExportacion', valor: new Date(AHORA - 3 * 86400000).toISOString() }],
};

// ---------- navegador ----------
if (!fs.existsSync(path.join(RAIZ, 'web', 'dist', 'index.html'))) throw new Error('Falta web/dist: ejecuta antes node web/construir.mjs');
const navegador = process.argv[2] ?? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
if (!navegador) throw new Error('No encuentro Chrome ni Edge: pasa la ruta del navegador como argumento.');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chirptenna-capturas-'));
const servidor = spawn(process.execPath, [path.join(RAIZ, 'web', 'servir.mjs'), String(PUERTO)], { stdio: 'ignore' });
const proceso = spawn(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${tmp}`, 'about:blank'], { stdio: 'ignore' });

let ws, turno = 0;
const pendientes = new Map();
const cdp = (method, params = {}) => new Promise((ok, mal) => { const id = ++turno; pendientes.set(id, { ok, mal }); ws.send(JSON.stringify({ id, method, params })); });
async function js(expression) {
  const r = await cdp('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

/** Una captura: ruta, tema, tamaño, algo que hacer antes y, si se quiere, solo un trozo (selector). */
async function captura(nombre, { ruta, tema = 'oscuro', ancho = 1280, alto = 800, escala = 1.5, antes = '', trozo }) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: escala, mobile: ancho < 600 });
  await js(`localStorage.setItem('chirptenna-tema', '${tema}'); localStorage.setItem('chirptenna-paises', '{"vista":"mapa"}');`);
  await cdp('Page.navigate', { url: `${WEB}?${nombre}-${tema}#/${ruta}` });
  await espera(1200);
  await js(`await document.fonts.ready; const poner = (s, v) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; ${antes}`);
  await espera(400);
  const clip = trozo && await js(`const r = document.querySelector('${trozo}').getBoundingClientRect(); return { x: r.x + scrollX - 12, y: r.y + scrollY - 12, width: r.width + 24, height: r.height + 24, scale: 1 };`);
  const { data } = await cdp('Page.captureScreenshot', { format: 'webp', quality: 88, ...(clip ? { clip, captureBeyondViewport: true } : {}) });
  const p = path.join(SALIDA, nombre + '.webp');
  fs.writeFileSync(p, Buffer.from(data, 'base64'));
  console.log(path.relative(RAIZ, p), Math.round(fs.statSync(p).size / 1024), 'KB');
}

try {
  fs.mkdirSync(SALIDA, { recursive: true });
  const archivoPuerto = path.join(tmp, 'DevToolsActivePort');
  for (let i = 0; i < 60 && !fs.existsSync(archivoPuerto); i++) await espera(250);
  await espera(300);
  const puerto = fs.readFileSync(archivoPuerto, 'utf8').split('\n')[0].trim();
  const pestana = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()).find((p) => p.type === 'page');
  ws = new WebSocket(pestana.webSocketDebuggerUrl);
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
  ws.onmessage = (m) => { const r = JSON.parse(m.data), p = pendientes.get(r.id); if (!p) return; pendientes.delete(r.id); if (r.error) p.mal(new Error(r.error.message)); else p.ok(r.result); };
  await cdp('Page.enable');
  // El reloj de la página empieza siempre a la misma hora, para que las capturas salgan iguales.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{ const D = Date, salto = ${AHORA} - D.now();
    globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + salto); } static now() { return D.now() + salto; } }; }` });
  await cdp('Page.navigate', { url: WEB });
  await espera(1500);
  await js(`const d = await new Promise((ok, mal) => { const r = indexedDB.open('chirptenna-log', 1); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
    const datos = ${JSON.stringify(datos)}; const tx = d.transaction(['logs', 'qsos', 'config'], 'readwrite');
    for (const k of ['logs', 'qsos', 'config']) for (const x of datos[k]) tx.objectStore(k).put(x);
    await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = () => mal(tx.error); }); d.close();`);

  const concurso = { ruta: 'log/cqww', alto: 860, antes: `poner('#r-ind', 'ZD7QRP'); poner('#r-intr', '36');` };
  await captura('concurso-oscuro', concurso);
  await captura('concurso-claro', { ...concurso, tema: 'claro' });
  await captura('mapa', { ruta: 'log/diario', trozo: '.panel-paises' });
  await captura('diario', { ruta: 'log/diario', antes: `await new Promise((ok) => setTimeout(ok, 600)); poner('#r-ind', 'ZD7QRP');` });
  await captura('activacion', { ruta: 'resumen/pota' });
  await captura('movil', { ruta: 'log/cqww', ancho: 390, alto: 800, escala: 2, antes: `poner('#r-ind', 'ZD7QRP'); scrollTo(0, document.querySelector('form.entrada').offsetTop - 130);` });
  await captura('noche', { ruta: 'log/cqww', tema: 'noche', ancho: 390, alto: 800, escala: 2, antes: `poner('#r-ind', 'ZD7QRP'); scrollTo(0, document.querySelector('form.entrada').offsetTop - 130);` });
} finally {
  if (ws) await Promise.race([cdp('Browser.close').catch(() => {}), espera(2000)]);
  proceso.kill();
  servidor.kill();
  await espera(800);
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.warn('No se ha podido borrar', tmp); }
}
