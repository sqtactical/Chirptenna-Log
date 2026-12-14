// Chirptenna Log — referencias de activación (POTA, SOTA, WWFF, IOTA y diplomas españoles) y locator Maidenhead.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Formatos y mínimos sacados de las bases de cada programa (comprobadas en diciembre de 2026):
//   POTA (pota.app), SOTA (sota.org.uk), WWFF (wwff.co, reglas 5.10), IOTA (iota-world.org; formato
//   del ADIF 3.1.6), WCA (wcagroup.org, regla 8: 50 QSOs), DME (diplomas.ure.es, 6.3.1: 1 hora),
//   DEE (diplomaermitas.es, bases del 23-3-2026, punto 22: 125 QSOs), DVGE (radioclubhenares.org,
//   bases del 9-11-2020, regla 9: 1 hora o 100 QSOs) y DCE (acracb.org, bases del 17-7-2025,
//   base 8: 1,5 horas y 125 QSOs).
// Los diplomas sin campo propio en ADIF van en SIG/SIG_INFO (el corresponsal) y MY_SIG/MY_SIG_INFO (tú).

import type { Log } from './tipos.ts';
import { t, localeNumeros } from './idioma.ts';

export type Programa = 'POTA' | 'SOTA' | 'WWFF' | 'IOTA' | 'WCA' | 'DME' | 'DEE' | 'DVGE' | 'DCE' | 'OTRO';
export type ClavePrograma = 'pota' | 'sota' | 'wwff' | 'iota' | 'wca' | 'dme' | 'dee' | 'dvge' | 'dce' | 'otro';

/** Lo que pide un programa para que la activación cuente. Con `cualquiera`, basta una de las dos cosas. */
export interface Minimo { qsos?: number; minutos?: number; cualquiera?: boolean }

export interface DefPrograma {
  programa: Programa;
  clave: ClavePrograma;
  nombre: string;
  ejemplo: string;
  /** Mundial o español (para agruparlos en pantalla). */
  ambito: 'mundo' | 'espana';
  /** «propio»: tiene campo en ADIF (POTA_REF…); «sig»: va en SIG/SIG_INFO. */
  adif: 'propio' | 'sig';
  patron?: RegExp;
  minimo: Minimo | null;
  /** Lo que conviene recordar de las bases, en una línea. */
  nota?: string;
}

export const PROGRAMAS: readonly DefPrograma[] = [
  { programa: 'POTA', clave: 'pota', nombre: t('Parks on the Air'), ejemplo: 'EA-0123', ambito: 'mundo', adif: 'propio', patron: /^(?![A-Z0-9]*FF-)[A-Z0-9]{1,4}-\d{4,5}$/, minimo: { qsos: 10 }, nota: t('Los 10 QSOs, en el mismo día UTC.') },
  { programa: 'SOTA', clave: 'sota', nombre: t('Summits on the Air'), ejemplo: 'EA4/MD-001', ambito: 'mundo', adif: 'propio', patron: /^[A-Z0-9]{1,4}\/[A-Z0-9]{2}-\d{3}$/, minimo: { qsos: 4 }, nota: t('Para que puntúe la cumbre.') },
  { programa: 'WWFF', clave: 'wwff', nombre: t('World Wide Flora & Fauna'), ejemplo: 'EAFF-0123', ambito: 'mundo', adif: 'propio', patron: /^[A-Z0-9]{1,4}FF-\d{4}$/, minimo: { qsos: 44 }, nota: t('Se pueden juntar en varias salidas a la misma referencia.') },
  { programa: 'IOTA', clave: 'iota', nombre: t('Islands on the Air'), ejemplo: 'EU-001', ambito: 'mundo', adif: 'propio', patron: /^(NA|SA|EU|AF|OC|AS|AN)-\d{3}$/, minimo: null, nota: t('Sin mínimo de QSOs; el log se sube a Club Log.') },
  { programa: 'WCA', clave: 'wca', nombre: t('World Castles Award (castillos)'), ejemplo: 'EA-01234', ambito: 'mundo', adif: 'sig', patron: /^(?![A-Z0-9]*FF-)[A-Z0-9]{1,3}-\d{5}$/, minimo: { qsos: 50 }, nota: t('A menos de 1 km del castillo.') },
  { programa: 'DME', clave: 'dme', nombre: t('Diploma Municipios Españoles (URE)'), ejemplo: '46250', ambito: 'espana', adif: 'sig', patron: /^\d{5}$/, minimo: { minutos: 60 }, nota: t('2 municipios al día con 1 hora entre ellos, o 3 si cada uno llega a 125 QSOs.') },
  { programa: 'DEE', clave: 'dee', nombre: t('Diploma Ermitas de España'), ejemplo: 'EVA-001', ambito: 'espana', adif: 'sig', patron: /^E[A-Z]{1,3}-\d{3,4}$/, minimo: { qsos: 125 }, nota: t('Log en ADIF y fotos en 20 días.') },
  { programa: 'DVGE', clave: 'dvge', nombre: t('Diploma Vértices Geodésicos de España'), ejemplo: 'VGV-243', ambito: 'espana', adif: 'sig', patron: /^VG[A-Z]{1,2}-\d{1,4}$/, minimo: { qsos: 100, minutos: 60, cualquiera: true }, nota: t('Antenas a menos de 200 m del vértice; log en ADIF en 10 días.') },
  { programa: 'DCE', clave: 'dce', nombre: t('Diploma Castillos de España'), ejemplo: 'CM-001', ambito: 'espana', adif: 'sig', patron: /^C[A-Z]{1,2}-\d{3,4}$/, minimo: { qsos: 125, minutos: 90 }, nota: t('A menos de 250 m del castillo; log en ADIF en 10 días.') },
  { programa: 'OTRO', clave: 'otro', nombre: t('Otro diploma'), ejemplo: t('Referencia'), ambito: 'mundo', adif: 'sig', minimo: null },
];

/** Los que salen al crear una activación si el perfil no dice otra cosa. */
export const PROGRAMAS_POR_DEFECTO: readonly ClavePrograma[] = ['pota', 'sota', 'wwff'];

export const definicion = (p: Programa | ClavePrograma): DefPrograma => PROGRAMAS.find((d) => d.programa === p || d.clave === p)!;

/** Referencias propias o del corresponsal, por programa. `otroNombre` y `otroMinimo` describen «Otro diploma». */
export type Referencias = Partial<Record<ClavePrograma, string>> & { otroNombre?: string; otroMinimo?: number };

/** Un log de evento que es una activación (no un concurso). */
export const esActivacion = (l: Pick<Log, 'tipo' | 'actividad'>): boolean => l.tipo === 'concurso' && l.actividad === 'activacion';

/** Nombre corto con que se ve un programa: el de «Otro diploma» es el que puso el usuario. */
export const nombrePrograma = (p: Programa, r?: Referencias): string => (p === 'OTRO' ? r?.otroNombre?.trim() || t('Otro diploma') : p);

/** Lo que pide cada programa de una activación; para «Otro diploma», lo que puso el usuario. */
export function minimoDe(p: Programa, r?: Referencias): Minimo | null {
  if (p === 'OTRO') return r?.otroMinimo ? { qsos: r.otroMinimo } : null;
  return definicion(p).minimo;
}

/** «125 QSOs», «1 hora», «1 hora o 100 QSOs», «1,5 horas y 125 QSOs». */
export function textoMinimo(m: Minimo | null): string {
  if (!m) return t('Sin mínimo');
  const h = m.minutos && (m.minutos === 60 ? t('1 hora') : t('{0} horas', (m.minutos / 60).toLocaleString(localeNumeros())));
  const q = m.qsos && t('{0} QSOs', m.qsos);
  return [h, q].filter(Boolean).join(m.cualquiera ? t(' o ') : t(' y '));
}

/** ¿Llega al mínimo? null si el programa no tiene. */
export function cumpleMinimo(m: Minimo | null, qsos: number, minutos: number): boolean | null {
  if (!m) return null;
  const partes = [m.qsos !== undefined ? qsos >= m.qsos : undefined, m.minutos !== undefined ? minutos >= m.minutos : undefined].filter((x) => x !== undefined) as boolean[];
  return m.cualquiera ? partes.some(Boolean) : partes.every(Boolean);
}

/** Programas elegidos en una activación, con su referencia. */
export function programasDe(l: Pick<Log, 'tipo' | 'actividad' | 'referencias'>): { programa: Programa; referencia: string; nombre: string }[] {
  if (!esActivacion(l)) return [];
  return PROGRAMAS.filter((p) => l.referencias?.[p.clave]).map((p) => ({ programa: p.programa, referencia: l.referencias![p.clave]!, nombre: nombrePrograma(p.programa, l.referencias) }));
}

/** Diplomas de la activación que van en MY_SIG (el ADIF solo admite uno por QSO). */
export const diplomasSig = (l: Pick<Log, 'tipo' | 'actividad' | 'referencias'>) => programasDe(l).filter((p) => definicion(p.programa).adif === 'sig');

/**
 * Programa al que pertenece una referencia, o null si no tiene ningún formato conocido.
 * Hay formatos que se pisan («EA-0289» vale para POTA y para Ermitas): gana el primero de `preferidos`
 * que encaje (los programas de la activación) y, si ninguno, el orden de PROGRAMAS.
 */
export function programaDe(ref: string, preferidos: readonly Programa[] = []): Programa | null {
  const r = ref.trim().toUpperCase();
  const encajan = PROGRAMAS.filter((p) => p.patron?.test(r)).map((p) => p.programa);
  return preferidos.find((p) => encajan.includes(p)) ?? encajan[0] ?? null;
}

const NOMBRES = new Map(PROGRAMAS.filter((p) => p.programa !== 'OTRO').map((p) => [p.programa as string, p.programa]));

/**
 * Lee lo que se escribe en el campo de referencia: una o varias, separadas por comas o espacios
 * («EA-0123, EAFF-0456»). Cada una va a su programa; POTA admite varias (parque a parque doble).
 * Si el formato no basta, se puede poner el programa delante: «DEE EA-0289», «WCA: EA-01234».
 */
export function leerReferencias(texto: string, preferidos: readonly Programa[] = []): Referencias & { errores: string[] } {
  const r: Referencias & { errores: string[] } = { errores: [] };
  const pota: string[] = [];
  let forzado: Programa | undefined;
  for (const bruto of texto.toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    const parte = bruto.replace(/:$/, '');
    const pegado = /^([A-Z]{3,4}):(.+)$/.exec(parte);
    if (NOMBRES.has(parte)) { forzado = NOMBRES.get(parte); continue; }
    let ref = parte;
    if (pegado && NOMBRES.has(pegado[1])) { forzado = NOMBRES.get(pegado[1]); ref = pegado[2]; }
    const p = forzado && definicion(forzado).patron!.test(ref) ? forzado : programaDe(ref, preferidos);
    forzado = undefined;
    if (!p) { r.errores.push(ref); continue; }
    if (p === 'POTA') { if (!pota.includes(ref)) pota.push(ref); }
    else r[definicion(p).clave] = ref;
  }
  if (pota.length) r.pota = pota.join(',');
  return r;
}

/** Las referencias en una línea: «EA-0123 · EAFF-0456 · DME 46250». Las que podrían confundirse llevan el programa delante. */
export function textoReferencias(r: Referencias | undefined, conPrograma = false): string {
  if (!r) return '';
  return PROGRAMAS.filter((p) => r[p.clave]).map((p) => {
    const v = p.clave === 'pota' ? r.pota!.replaceAll(',', ', ') : r[p.clave]!;
    return p.adif === 'sig' || conPrograma ? `${nombrePrograma(p.programa, r)} ${v}` : v;
  }).join(' · ');
}

/** Campos del QSO con las referencias del corresponsal. Solo cabe un diploma «SIG»: el primero. */
export interface RefsQso { refPota?: string; refSota?: string; refWwff?: string; refIota?: string; sig?: string; sigInfo?: string }

export function refsAQso(r: Referencias): RefsQso {
  const sig = PROGRAMAS.find((p) => p.adif === 'sig' && p.programa !== 'OTRO' && r[p.clave]);
  return { refPota: r.pota, refSota: r.sota, refWwff: r.wwff, refIota: r.iota, sig: sig?.programa, sigInfo: sig && r[sig.clave] };
}

export function refsDeQso(q: RefsQso): Referencias {
  const r: Referencias = { pota: q.refPota, sota: q.refSota, wwff: q.refWwff, iota: q.refIota };
  if (q.sig && q.sigInfo) {
    const def = PROGRAMAS.find((p) => p.programa === q.sig!.toUpperCase() && p.adif === 'sig' && p.programa !== 'OTRO');
    if (def) r[def.clave] = q.sigInfo; else { r.otro = q.sigInfo; r.otroNombre = q.sig; }
  }
  return r;
}

// ---------- locator ----------

const LOCATOR = /^[A-R]{2}[0-9]{2}([A-X]{2}([0-9]{2})?)?$/;

/** «in80dk» → «IN80DK»; null si no es un locator Maidenhead de 4, 6 u 8 caracteres. */
export function normalizarLocator(texto: string): string | null {
  const t = texto.trim().toUpperCase();
  return LOCATOR.test(t) ? t : null;
}

/** Centro de la cuadrícula del locator, en grados (norte y este positivos). */
export function centroLocator(loc: string): { lat: number; lon: number } | null {
  const l = normalizarLocator(loc);
  if (!l) return null;
  const A = 'A'.charCodeAt(0);
  let lon = (l.charCodeAt(0) - A) * 20 - 180 + Number(l[2]) * 2;
  let lat = (l.charCodeAt(1) - A) * 10 - 90 + Number(l[3]);
  let paso = [2, 1];
  if (l.length >= 6) {
    lon += (l.charCodeAt(4) - A) * (2 / 24);
    lat += (l.charCodeAt(5) - A) * (1 / 24);
    paso = [2 / 24, 1 / 24];
  }
  if (l.length >= 8) {
    lon += Number(l[6]) * (2 / 240);
    lat += Number(l[7]) * (1 / 240);
    paso = [2 / 240, 1 / 240];
  }
  return { lat: lat + paso[1] / 2, lon: lon + paso[0] / 2 };
}

const rad = (g: number) => (g * Math.PI) / 180;

/** Distancia (km, círculo máximo) y rumbo inicial (grados desde el norte) entre dos locators. */
export function distanciaRumbo(desde: string, hasta: string): { km: number; rumbo: number } | null {
  const a = centroLocator(desde);
  const b = centroLocator(hasta);
  if (!a || !b) return null;
  const f1 = rad(a.lat), f2 = rad(b.lat), dl = rad(b.lon - a.lon);
  const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  const rumbo = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return { km: Math.round(km), rumbo: Math.round(rumbo) % 360 };
}
