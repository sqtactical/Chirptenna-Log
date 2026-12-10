#!/usr/bin/env node
// Chirptenna Log — generador de rareza.json a partir de los datos de la Reverse Beacon Network.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Este programa es software libre: puedes redistribuirlo y/o modificarlo bajo los términos de la
// GNU Affero General Public License publicada por la Free Software Foundation, versión 3 o posterior.
//
// Uso:
//   node rareza.mjs --cty cty.dat [--desde 2025-12-01] [--hasta 2026-11-30]
//                   [--cache ./cache-rbn] [--salida rareza.json] [--correcciones correcciones.json]
//                   [--muy-raro 10] [--raro 60] [--skimmers 3] [--sin-descarga] [--pausa 2000]
//
// Sin --desde/--hasta usa los 365 días que acaban ayer (UTC).
// Ver METODO.md para el razonamiento de cada paso.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';

const RBN_URL = (d) => `https://data.reversebeacon.net/rbn_history/${d.replaceAll('-', '')}.zip`;

// ---------- argumentos ----------
function leerArgs(argv) {
  const a = { cache: './cache-rbn', salida: 'rareza.json', 'muy-raro': 10, raro: 60, skimmers: 3, pausa: 2000 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) throw new Error('Argumento no reconocido: ' + k);
    const nombre = k.slice(2);
    if (nombre === 'sin-descarga') { a[nombre] = true; continue; }
    const v = argv[++i];
    if (v === undefined) throw new Error('Falta el valor de ' + k);
    a[nombre] = v;
  }
  for (const n of ['muy-raro', 'raro', 'skimmers', 'pausa']) a[n] = Number(a[n]);
  if (!a.cty) throw new Error('Falta --cty con la ruta de cty.dat (https://www.country-files.com/)');
  return a;
}

// ---------- fechas ----------
const isoDia = (t) => new Date(t).toISOString().slice(0, 10);
function rangoDias(desde, hasta) {
  const out = [];
  for (let t = Date.parse(desde + 'T00:00:00Z'); t <= Date.parse(hasta + 'T00:00:00Z'); t += 864e5) out.push(isoDia(t));
  return out;
}

// ---------- cty.dat ----------
// Formato: línea de entidad "Nombre: CQ: ITU: Cont: Lat: Lon: TZ: Prefijo:" seguida de líneas
// con prefijos separados por comas y terminadas en ";". "=" delante = indicativo exacto.
// Las entidades con prefijo principal que empieza por "*" son solo de la lista WAE, no DXCC.
export function leerCty(texto) {
  const entidades = [];
  const prefijos = new Map();
  const exactos = new Map();
  const lineas = texto.replace(/\r/g, '').split('\n');
  let actual = null;
  let buffer = '';
  const cerrar = () => {
    if (!actual) return;
    for (let tok of buffer.split(',')) {
      tok = tok.trim().replace(/;$/, '');
      if (!tok) continue;
      const exacto = tok.startsWith('=');
      const limpio = tok.replace(/^=/, '').replace(/[([<{~].*$/, '').toUpperCase();
      if (!limpio) continue;
      (exacto ? exactos : prefijos).set(limpio, actual);
    }
    buffer = '';
  };
  for (const l of lineas) {
    if (!l.trim()) continue;
    if (/^\S/.test(l)) {
      cerrar();
      const c = l.split(':').map((s) => s.trim());
      if (c.length < 8) throw new Error('Línea de entidad no válida en cty.dat: ' + l);
      const primario = c[7];
      actual = { nombre: c[0], cq: Number(c[1]), itu: Number(c[2]), continente: c[3], prefijo: primario.replace(/^\*/, ''), wae: primario.startsWith('*') };
      entidades.push(actual);
      prefijos.set(actual.prefijo, actual);
    } else {
      buffer += l.trim();
    }
  }
  cerrar();
  if (!entidades.length) throw new Error('cty.dat vacío o con formato desconocido');
  return { entidades, prefijos, exactos };
}

// ---------- indicativo → entidad (mismas reglas que la especificación) ----------
const BASE = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z]$/;
const SUFIJOS_SIN_CAMBIO = new Set(['P', 'M', 'QRP', 'QRPP', 'A', 'LH', 'B']);

function prefijoMasLargo(cty, s) {
  for (let n = Math.min(s.length, 12); n > 0; n--) {
    const e = cty.prefijos.get(s.slice(0, n));
    if (e) return e;
  }
  return null;
}

export function resolver(cty, indicativo) {
  const c = String(indicativo || '').toUpperCase().trim();
  if (!c) return null;
  if (cty.exactos.has(c)) return cty.exactos.get(c);
  let partes = c.split('/').filter(Boolean);
  if (partes.includes('MM') || partes.includes('AM')) return null; // no cuentan para ningún DXCC
  partes = partes.filter((p) => !SUFIJOS_SIN_CAMBIO.has(p));
  if (!partes.length) return null;
  const sinSufijos = partes.join('/');
  if (cty.exactos.has(sinSufijos)) return cty.exactos.get(sinSufijos);
  if (partes.length === 1) return prefijoMasLargo(cty, partes[0]);
  const iBase = partes.findIndex((p) => BASE.test(p));
  const base = iBase >= 0 ? partes[iBase] : partes[0];
  const otra = partes.find((p, i) => i !== (iBase >= 0 ? iBase : 0));
  if (/^\d$/.test(otra)) {
    // EA5XXX/8 → EA8
    const m = base.match(/^(.*?)\d/);
    return prefijoMasLargo(cty, (m ? m[1] : base) + otra);
  }
  return prefijoMasLargo(cty, otra);
}

// ---------- zip de la RBN (un CSV por día) ----------
function abrirCsvDeZip(ruta) {
  const fd = fs.openSync(ruta, 'r');
  try {
    const tam = fs.fstatSync(fd).size;
    const cola = Math.min(tam, 65557);
    const buf = Buffer.alloc(cola);
    fs.readSync(fd, buf, 0, cola, tam - cola);
    let eocd = -1;
    for (let i = cola - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('No es un zip válido: ' + ruta);
    const cdOffset = buf.readUInt32LE(eocd + 16);
    const cd = Buffer.alloc(46);
    fs.readSync(fd, cd, 0, 46, cdOffset);
    if (cd.readUInt32LE(0) !== 0x02014b50) throw new Error('Directorio central no válido: ' + ruta);
    const metodo = cd.readUInt16LE(10);
    const comprimido = cd.readUInt32LE(20);
    const local = cd.readUInt32LE(42);
    const lh = Buffer.alloc(30);
    fs.readSync(fd, lh, 0, 30, local);
    if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('Cabecera local no válida: ' + ruta);
    const inicio = local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
    const flujo = fs.createReadStream(ruta, { start: inicio, end: inicio + comprimido - 1 });
    if (metodo === 0) return flujo;
    if (metodo === 8) return flujo.pipe(zlib.createInflateRaw());
    throw new Error(`Método de compresión ${metodo} no soportado: ${ruta}`);
  } finally {
    fs.closeSync(fd);
  }
}

const TIPOS_VALIDOS = new Set(['CQ', 'DX']);

// Lee un día y devuelve Map(indicativo → Set(skimmers)).
export async function leerDia(ruta) {
  const rl = readline.createInterface({ input: abrirCsvDeZip(ruta), crlfDelay: Infinity });
  let col = null;
  const porIndicativo = new Map();
  for await (const linea of rl) {
    if (!linea) continue;
    const f = linea.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
    if (!col) {
      const cab = f.map((s) => s.toLowerCase());
      col = { dx: cab.indexOf('dx'), skimmer: cab.indexOf('callsign'), tipo: cab.indexOf('mode') };
      if (col.dx < 0 || col.skimmer < 0) {
        throw new Error(`Cabecera inesperada en ${path.basename(ruta)}: «${linea}». Se esperaban las columnas "callsign" (skimmer) y "dx" (estación oída).`);
      }
      continue;
    }
    const dx = (f[col.dx] || '').toUpperCase();
    const sk = (f[col.skimmer] || '').toUpperCase();
    if (!dx || !sk) continue; // incluye la línea final "(N rows)"
    // Solo estaciones que llaman o contestan (CQ, DX). Las balizas (BEACON, "NCDXF B", /B)
    // transmiten todo el día y harían parecer activas entidades que no lo son.
    if (col.tipo >= 0 && !TIPOS_VALIDOS.has((f[col.tipo] || '').toUpperCase())) continue;
    if (dx.endsWith('/B')) continue;
    let s = porIndicativo.get(dx);
    if (!s) porIndicativo.set(dx, (s = new Set()));
    s.add(sk);
  }
  return porIndicativo;
}

// ---------- descarga ----------
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function descargar(dia, destino, pausa) {
  const res = await fetch(RBN_URL(dia), { headers: { 'User-Agent': 'ChirptennaLog-rareza/0.1' } });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`RBN ${dia}: HTTP ${res.status}`);
  const tmp = destino + '.part';
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  fs.renameSync(tmp, destino);
  await esperar(pausa);
  return true;
}

// ---------- programa ----------
async function main() {
  const a = leerArgs(process.argv.slice(2));
  const cty = leerCty(fs.readFileSync(a.cty, 'latin1'));
  const dxcc = cty.entidades.filter((e) => !e.wae);
  const hasta = a.hasta || isoDia(Date.now() - 864e5);
  const desde = a.desde || isoDia(Date.parse(hasta + 'T00:00:00Z') - 364 * 864e5);
  const dias = rangoDias(desde, hasta);
  fs.mkdirSync(a.cache, { recursive: true });

  const diasPorEntidad = new Map(dxcc.map((e) => [e, new Set()]));
  const indicativosPorEntidad = new Map(dxcc.map((e) => [e, new Set()]));
  const leidos = [];
  const faltan = [];
  let sinEntidad = 0;

  for (const dia of dias) {
    const ruta = path.join(a.cache, dia.replaceAll('-', '') + '.zip');
    if (!fs.existsSync(ruta)) {
      if (a['sin-descarga']) { faltan.push(dia); continue; }
      process.stderr.write(`Descargando ${dia}… `);
      const ok = await descargar(dia, ruta, a.pausa);
      process.stderr.write(ok ? 'ok\n' : 'no existe\n');
      if (!ok) { faltan.push(dia); continue; }
    }
    const porIndicativo = await leerDia(ruta);
    for (const [ind, skimmers] of porIndicativo) {
      // Un indicativo cuenta ese día solo si lo oyeron al menos N skimmers distintos:
      // así se descartan los indicativos mal decodificados, que casi siempre salen una sola vez.
      if (skimmers.size < a.skimmers) continue;
      const e = resolver(cty, ind);
      if (!e) { sinEntidad++; continue; }
      if (e.wae || !diasPorEntidad.has(e)) continue;
      diasPorEntidad.get(e).add(dia);
      indicativosPorEntidad.get(e).add(ind);
    }
    leidos.push(dia);
    process.stderr.write(`Leído ${dia}: ${porIndicativo.size} indicativos\n`);
  }
  if (!leidos.length) throw new Error('No se ha leído ningún día: revisa --cache, --desde y --hasta');

  const correcciones = a.correcciones && fs.existsSync(a.correcciones)
    ? JSON.parse(fs.readFileSync(a.correcciones, 'utf8').replace(/^﻿/, '')).correcciones || []
    : [];
  const porPrefijo = new Map(correcciones.map((c) => [String(c.prefijo).toUpperCase(), c]));

  const nivelPorDias = (d) => (d < a['muy-raro'] ? 'muy raro' : d < a.raro ? 'raro' : null);
  const entidades = dxcc.map((e) => {
    const d = diasPorEntidad.get(e).size;
    const calculado = nivelPorDias(d);
    const corr = porPrefijo.get(e.prefijo);
    const fila = {
      prefijo: e.prefijo,
      nombre: e.nombre,
      dias: d,
      indicativos: indicativosPorEntidad.get(e).size,
      nivel: corr ? corr.nivel : calculado,
      motivo: corr ? corr.motivo : calculado ? `oída ${d} de ${leidos.length} días en la RBN` : null
    };
    if (corr) Object.assign(fila, { nivel_calculado: calculado, fuente: corr.fuente || null });
    return fila;
  }).sort((x, y) => x.dias - y.dias || x.prefijo.localeCompare(y.prefijo));

  const desconocidas = [...porPrefijo.keys()].filter((p) => !dxcc.some((e) => e.prefijo === p));
  for (const p of desconocidas) process.stderr.write(`Aviso: la corrección para ${p} no coincide con ninguna entidad de cty.dat\n`);

  const salida = {
    formato: 'chirptenna-rareza/1',
    licencia: 'AGPL-3.0-or-later',
    generado: new Date().toISOString(),
    fuente: 'Reverse Beacon Network, datos en bruto (https://www.reversebeacon.net/raw_data/)',
    periodo: { desde, hasta, dias_leidos: leidos.length, dias_sin_datos: faltan },
    parametros: { umbral_muy_raro: a['muy-raro'], umbral_raro: a.raro, skimmers_minimos: a.skimmers },
    resumen: {
      entidades: entidades.length,
      muy_raro: entidades.filter((e) => e.nivel === 'muy raro').length,
      raro: entidades.filter((e) => e.nivel === 'raro').length,
      indicativos_sin_entidad: sinEntidad
    },
    entidades
  };
  fs.writeFileSync(a.salida, JSON.stringify(salida, null, 2) + '\n');
  process.stderr.write(`\n${a.salida}: ${salida.resumen.muy_raro} muy raras, ${salida.resumen.raro} raras de ${entidades.length} entidades (${leidos.length} días leídos, ${faltan.length} sin datos)\n`);
}

if (process.argv[1] && path.basename(process.argv[1]) === 'rareza.mjs') {
  main().catch((e) => { console.error('Error: ' + e.message); process.exit(1); });
}
