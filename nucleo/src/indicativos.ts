import { t } from './idioma.ts';
// Chirptenna Log — indicativos: entidad DXCC (cty.dat / cty.csv de AD1C), indicativos
// especiales, rareza y clave de repetidos.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

export interface Entidad {
  nombre: string;
  /** Número de entidad DXCC de ADIF. Solo lo trae cty.csv; cty.dat no lo incluye. */
  dxcc?: number;
  cq: number;
  itu: number;
  continente: string;
  /** Prefijo principal: EA, EA8, DL… */
  prefijo: string;
  /** Solo de la lista WAE del DARC, no es entidad DXCC (IT9, GM/s…). */
  wae: boolean;
  /** Punto central en grados, con el este y el norte positivos (cty trae el oeste positivo: aquí ya va cambiado). */
  lat?: number;
  lon?: number;
}

/** Una entrada de la tabla: la entidad y, si la línea las cambia, otras zonas CQ e ITU. */
interface Entrada { entidad: Entidad; cq?: number; itu?: number }

export interface TablaCty {
  entidades: Entidad[];
  prefijos: Map<string, Entrada>;
  exactos: Map<string, Entrada>;
}

export interface Resolucion {
  /** Entidad DXCC. */
  entidad: Entidad;
  /** Si el indicativo cae en una entidad solo de la lista WAE (Sicilia, Escocia…), esa entidad. */
  wae?: Entidad;
  cq: number;
  itu: number;
}

function anadirToken(tabla: TablaCty, entidad: Entidad, token: string): void {
  const t = token.trim();
  if (!t) return;
  const exacto = t.startsWith('=');
  const cq = t.match(/\((\d+)\)/);
  const itu = t.match(/\[(\d+)\]/);
  const limpio = t.replace(/^=/, '').replace(/[([<{~].*$/, '').toUpperCase();
  if (!limpio) return;
  const entrada: Entrada = { entidad };
  if (cq) entrada.cq = Number(cq[1]);
  if (itu) entrada.itu = Number(itu[1]);
  (exacto ? tabla.exactos : tabla.prefijos).set(limpio, entrada);
}

/**
 * Lee cty.dat: una línea de entidad "Nombre: CQ: ITU: Cont: Lat: Lon: TZ: Prefijo:" seguida de
 * líneas de prefijos separados por comas que acaban en ";". "=" delante marca un indicativo exacto,
 * (n) cambia la zona CQ y [n] la ITU.
 */
export function leerCtyDat(texto: string): TablaCty {
  const tabla: TablaCty = { entidades: [], prefijos: new Map(), exactos: new Map() };
  let actual: Entidad | null = null;
  let buffer = '';
  const cerrar = () => {
    if (actual) for (const tok of buffer.replace(/;\s*$/, '').split(',')) anadirToken(tabla, actual, tok);
    buffer = '';
  };
  for (const l of texto.replace(/\r/g, '').split('\n')) {
    if (!l.trim()) continue;
    if (/^\S/.test(l)) {
      cerrar();
      const c = l.split(':').map((s) => s.trim());
      if (c.length < 8) throw new Error(t('Línea de entidad no válida en cty.dat: ') + l);
      const primario = c[7];
      actual = { nombre: c[0], cq: Number(c[1]), itu: Number(c[2]), continente: c[3], prefijo: primario.replace(/^\*/, ''), wae: primario.startsWith('*') };
      tabla.entidades.push(actual);
      tabla.prefijos.set(actual.prefijo, { entidad: actual });
    } else {
      buffer += l.trim();
    }
  }
  cerrar();
  if (!tabla.entidades.length) throw new Error(t('cty.dat vacío o con formato desconocido'));
  return tabla;
}

/**
 * Lee cty.csv, la misma tabla en CSV, que además trae el número DXCC de ADIF:
 * "Prefijo,Nombre,DXCC,Cont,CQ,ITU,Lat,Lon,TZ,prefijos separados por espacios;".
 */
export function leerCtyCsv(texto: string): TablaCty {
  const tabla: TablaCty = { entidades: [], prefijos: new Map(), exactos: new Map() };
  for (const l of texto.replace(/\r/g, '').split('\n')) {
    if (!l.trim()) continue;
    const c = l.split(',');
    if (c.length < 10) throw new Error(t('Línea no válida en cty.csv: ') + l);
    const primario = c[0].trim();
    const entidad: Entidad = {
      nombre: c[1].trim(), dxcc: Number(c[2]) || undefined, continente: c[3].trim(),
      cq: Number(c[4]), itu: Number(c[5]), prefijo: primario.replace(/^\*/, ''), wae: primario.startsWith('*'),
    };
    const lat = Number(c[6]), lon = Number(c[7]);
    if (c[6].trim() && c[7].trim() && Number.isFinite(lat) && Number.isFinite(lon)) { entidad.lat = lat; entidad.lon = lon === 0 ? 0 : -lon; }
    tabla.entidades.push(entidad);
    tabla.prefijos.set(entidad.prefijo, { entidad });
    for (const tok of c.slice(9).join(',').replace(/;\s*$/, '').split(/\s+/)) anadirToken(tabla, entidad, tok);
  }
  if (!tabla.entidades.length) throw new Error(t('cty.csv vacío o con formato desconocido'));
  return tabla;
}

/** Indicativo base: una o más letras/cifras, una cifra y acaba en letra (EA5XXX, 4X1AB, AM70URE). */
const BASE = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,4}[A-Z]$/;
/** Sufijos que no cambian de entidad. */
const SUFIJOS_SIN_CAMBIO = new Set(['P', 'M', 'QRP', 'QRPP', 'A', 'LH', 'B']);

export function normalizar(indicativo: string): string {
  return String(indicativo ?? '').toUpperCase().replace(/\s+/g, '');
}

function partes(indicativo: string): string[] {
  return normalizar(indicativo).split('/').filter(Boolean);
}

function indiceBase(p: string[]): number {
  // Si dos partes tienen forma de indicativo (VP2E/K1XX), la más larga; si empatan, la última.
  let i = -1;
  p.forEach((x, j) => { if (BASE.test(x) && (i < 0 || x.length >= p[i].length)) i = j; });
  if (i >= 0) return i;
  // Sin parte con forma de indicativo: la más larga.
  let mejor = 0;
  p.forEach((x, j) => { if (x.length > p[mejor].length) mejor = j; });
  return mejor;
}

/** El indicativo sin prefijo ni sufijo: el que se busca en QRZ y en las reglas de especiales. */
export function indicativoBase(indicativo: string): string {
  const p = partes(indicativo);
  return p.length ? p[indiceBase(p)] : '';
}

export function urlQrz(indicativo: string): string {
  return 'https://www.qrz.com/db/' + encodeURIComponent(indicativoBase(indicativo));
}

/**
 * Clave para los repetidos: el indicativo sin sufijos. EA5XXX, EA5XXX/P y EA5XXX/8 son el mismo;
 * un prefijo lo hace distinto (EA8/EA5XXX).
 */
export function claveIndicativo(indicativo: string): string {
  const p = partes(indicativo);
  if (!p.length) return '';
  const i = indiceBase(p);
  const prefijos = p.slice(0, i);
  return [...prefijos, p[i]].join('/');
}

/** Reglas de datos/especiales.json. */
export interface ReglaEspecial { patron: string; etiqueta: string; motivo: string }
export interface DatosEspeciales {
  formato: string;
  paises: { pais: string; reglas: ReglaEspecial[]; pais_de?: string; fuente: string }[];
  generales: ReglaEspecial[];
}

export interface Especial { etiqueta: string; motivo: string; pais?: string; fuente?: string }

/** Comprueba el indicativo base con las reglas de cada país y, si ninguna coincide, con las generales. */
export function comprobarEspecial(datos: DatosEspeciales, indicativo: string): Especial | null {
  const base = indicativoBase(indicativo);
  if (!base) return null;
  for (const p of datos.paises) {
    for (const r of p.reglas) {
      if (new RegExp(r.patron).test(base)) return { etiqueta: r.etiqueta, motivo: r.motivo, pais: p.pais, fuente: p.fuente };
    }
  }
  for (const r of datos.generales) {
    if (new RegExp(r.patron).test(base)) return { etiqueta: r.etiqueta, motivo: r.motivo };
  }
  return null;
}

/** AM8ABC → EA8ABC para buscar el país, según los "pais_de" de especiales.json. */
function prefijoParaPais(parte: string, datos?: DatosEspeciales): string {
  if (!datos) return parte;
  for (const p of datos.paises) {
    if (!p.pais_de) continue;
    const m = parte.match(new RegExp(p.pais_de));
    if (m) return 'EA' + m[2] + parte.slice(m[0].length);
  }
  return parte;
}

function prefijoMasLargo(tabla: TablaCty, s: string): Entrada | null {
  for (let n = Math.min(s.length, 12); n > 0; n--) {
    const e = tabla.prefijos.get(s.slice(0, n));
    if (e) return e;
  }
  return null;
}

/**
 * Las entidades WAE (prefijo con "*": IT9 Sicilia, GM/s…) pertenecen a una entidad DXCC. cty.csv
 * trae su número DXCC, así que se busca la entidad DXCC con ese número. Con cty.dat, que no
 * trae números, se queda la entidad WAE.
 */
function entidadDxcc(tabla: TablaCty, e: Entidad): Entidad {
  if (!e.wae || !e.dxcc) return e;
  return tabla.entidades.find((x) => !x.wae && x.dxcc === e.dxcc) ?? e;
}

function resultadoDe(tabla: TablaCty, e: Entrada | null | undefined): Resolucion | null {
  if (!e) return null;
  const entidad = entidadDxcc(tabla, e.entidad);
  const r: Resolucion = { entidad, cq: e.cq ?? e.entidad.cq, itu: e.itu ?? e.entidad.itu };
  if (entidad !== e.entidad) r.wae = e.entidad;
  return r;
}

/**
 * Entidad DXCC de un indicativo, con las reglas de la especificación:
 * excepción exacta → /MM y /AM no cuentan → quitar /P, /M… → sufijo de una cifra cambia el
 * distrito (EA5XXX/8 = EA8) → otra parte manda (DE/EA4XYZ = Alemania) → prefijo más largo.
 */
export function resolverDxcc(tabla: TablaCty, indicativo: string, especiales?: DatosEspeciales): Resolucion | null {
  const c = normalizar(indicativo);
  if (!c) return null;
  if (tabla.exactos.has(c)) return resultadoDe(tabla, tabla.exactos.get(c));
  let p = c.split('/').filter(Boolean);
  if (p.includes('MM') || p.includes('AM')) return null;
  p = p.filter((x) => !SUFIJOS_SIN_CAMBIO.has(x));
  if (!p.length) return null;
  const sinSufijos = p.join('/');
  if (tabla.exactos.has(sinSufijos)) return resultadoDe(tabla, tabla.exactos.get(sinSufijos));
  const iBase = indiceBase(p);
  const base = prefijoParaPais(p[iBase], especiales);
  if (p.length === 1) return resultadoDe(tabla, prefijoMasLargo(tabla, base));
  const otra = p.find((_, i) => i !== iBase) as string;
  if (/^\d$/.test(otra)) {
    const m = base.match(/^(.*?)\d/);
    return resultadoDe(tabla, prefijoMasLargo(tabla, (m ? m[1] : base) + otra));
  }
  return resultadoDe(tabla, prefijoMasLargo(tabla, prefijoParaPais(otra, especiales)));
}

/** rareza.json, generado por herramientas/rareza. */
export interface DatosRareza {
  formato: string;
  entidades: { prefijo: string; nombre: string; nivel?: 'muy raro' | 'raro' | null; motivo?: string }[];
}

export function nivelRareza(datos: DatosRareza, entidad: Entidad): { nivel: 'muy raro' | 'raro'; motivo: string } | null {
  const e = datos.entidades.find((x) => x.prefijo === entidad.prefijo);
  if (!e || !e.nivel) return null;
  return { nivel: e.nivel, motivo: e.motivo ?? '' };
}
