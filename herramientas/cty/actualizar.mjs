// Chirptenna Log — trae el cty.csv más reciente de AD1C y, si es válido y ha cambiado, lo deja en
// datos/cty/ con la fecha en LICENCIA.txt. Lo usa la tarea mensual de GitHub Actions (.github/workflows/cty.yml)
// y se puede lanzar a mano:
//
//   node herramientas/cty/actualizar.mjs            descarga, comprueba y guarda si hay cambios
//   node herramientas/cty/actualizar.mjs --probar   descarga y comprueba, sin guardar nada
//   node herramientas/cty/actualizar.mjs --archivo x.csv   comprueba un archivo ya descargado
//
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerCtyCsv, resolverDxcc } from '../../nucleo/src/indicativos.ts';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DESTINO = path.join(RAIZ, 'datos', 'cty', 'cty.csv');
const LICENCIA = path.join(RAIZ, 'datos', 'cty', 'LICENCIA.txt');
const URL_CSV = 'https://www.country-files.com/cty/cty.csv';
const URL_NOTAS = 'https://www.country-files.com/category/big-cty/feed/';
const AGENTE = { 'User-Agent': 'Chirptenna-Log-actualizador (+https://github.com/sqtactical/Chirptenna-Log)' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const args = process.argv.slice(2);
const probar = args.includes('--probar');
const archivo = args.includes('--archivo') ? args[args.indexOf('--archivo') + 1] : null;

/** Comprueba que el archivo se lee y da los resultados de siempre. Devuelve la lista de fallos. */
export function comprobar(texto) {
  const fallos = [];
  if (texto.length < 50_000 || texto.length > 1_000_000) fallos.push(`tamaño raro: ${texto.length} bytes`);
  if (/<html|<!doctype/i.test(texto.slice(0, 500))) return ['es una página web, no el cty.csv'];
  let tabla;
  try { tabla = leerCtyCsv(texto); } catch (e) { return [`no se puede leer: ${e.message}`]; }
  if (tabla.entidades.length < 330) fallos.push(`solo ${tabla.entidades.length} entidades`);
  const sinDxcc = tabla.entidades.filter((e) => !e.dxcc).map((e) => e.prefijo);
  if (sinDxcc.length) fallos.push(`entidades sin número DXCC: ${sinDxcc.join(', ')}`);
  const sinCoords = tabla.entidades.filter((e) => e.lat === undefined || e.lon === undefined).map((e) => e.prefijo);
  if (sinCoords.length) fallos.push(`entidades sin coordenadas: ${sinCoords.join(', ')}`);
  // Entidades estables: si cambian, algo va mal en el archivo, no en el mundo.
  const casos = [['EA5XXX', 281], ['EA8ABC', 29], ['EA6AB', 21], ['DL1ABC', 230], ['W1AW', 291], ['JA1ABC', 339], ['VK2ABC', 150], ['G4ABC', 223]];
  for (const [c, dxcc] of casos) {
    const r = resolverDxcc(tabla, c);
    if (r?.entidad.dxcc !== dxcc) fallos.push(`${c} da ${r ? `${r.entidad.nombre} (${r.entidad.dxcc})` : 'ningún país'}, se esperaba DXCC ${dxcc}`);
  }
  return fallos;
}

/** Fecha de la versión publicada: la última entrada «Big CTY – 30 November 2026» de las notas de AD1C. */
async function fechaVersion(ultimaModificacion) {
  try {
    const r = await fetch(URL_NOTAS, { headers: AGENTE });
    const m = /<item>[\s\S]*?<title>Big CTY[^<]*?(\d{1,2}) (\w+) (\d{4})<\/title>/i.exec(await r.text());
    const mes = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
    if (mes >= 0) return `${Number(m[1])} de ${MESES[mes]} de ${m[3]}`;
  } catch { /* sin notas: se usa la fecha del archivo */ }
  const d = ultimaModificacion ? new Date(ultimaModificacion) : new Date();
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

function salida(clave, valor) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${clave}=${valor}\n`);
}

let texto;
let modificado = null;
if (archivo) {
  texto = fs.readFileSync(archivo, 'utf8');
} else {
  const r = await fetch(URL_CSV, { headers: AGENTE });
  if (!r.ok) { console.error(`✖ ${URL_CSV} respondió ${r.status}`); process.exit(1); }
  texto = await r.text();
  modificado = r.headers.get('last-modified');
}

const fallos = comprobar(texto);
if (fallos.length) {
  console.error('✖ El cty.csv descargado no pasa las comprobaciones; no se cambia nada:');
  for (const f of fallos) console.error('  - ' + f);
  process.exit(1);
}
const entidades = leerCtyCsv(texto).entidades.length;
const actual = fs.readFileSync(DESTINO, 'utf8');
if (texto === actual) {
  console.log(`✓ cty.csv ya está al día (${entidades} entidades). No hay nada que cambiar.`);
  salida('cambiado', 'false');
  process.exit(0);
}
const fecha = await fechaVersion(modificado);
console.log(`✓ Hay un cty.csv nuevo (Big CTY del ${fecha}, ${entidades} entidades) y pasa las comprobaciones.`);
if (probar || archivo) { console.log('  (--probar: no se guarda)'); salida('cambiado', 'false'); process.exit(0); }

fs.writeFileSync(DESTINO, texto);
const licencia = fs.readFileSync(LICENCIA, 'utf8')
  .replace(/^Origen: .*$/m, `Origen: ${URL_CSV} (Big CTY del ${fecha}).`);
fs.writeFileSync(LICENCIA, licencia);
console.log('  Guardado en datos/cty/cty.csv y anotada la fecha en datos/cty/LICENCIA.txt.');
salida('cambiado', 'true');
salida('fecha', fecha);
