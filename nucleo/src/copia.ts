// Chirptenna Log — copia de seguridad completa: perfil, logs (con su configuración) y QSOs.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Es un JSON propio del programa. A diferencia de un ADIF, guarda también la configuración de cada
// concurso (bandas, modos, intercambio, regla de repetidos, cabecera Cabrillo) y los QSOs borrados,
// para poder restaurarlo todo tal cual en otro navegador u ordenador.

import type { Log, Perfil, Qso } from './tipos.ts';
import { PROGRAMA, VERSION } from './version.ts';
import { t } from './idioma.ts';

export const FORMATO_COPIA = 'chirptenna-log-copia';
export const VERSION_COPIA = 1;

export interface Copia {
  formato: typeof FORMATO_COPIA;
  version: number;
  programa: string;
  versionPrograma: string;
  /** ISO UTC del momento de la copia. */
  creada: string;
  perfil?: Perfil;
  logs: Log[];
  qsos: Qso[];
}

export function crearCopia(datos: { perfil?: Perfil; logs: readonly Log[]; qsos: readonly Qso[] }, ahora = new Date()): Copia {
  const c: Copia = {
    formato: FORMATO_COPIA, version: VERSION_COPIA, programa: PROGRAMA, versionPrograma: VERSION,
    creada: ahora.toISOString(), logs: [...datos.logs], qsos: [...datos.qsos],
  };
  if (datos.perfil) c.perfil = datos.perfil;
  return c;
}

/** El archivo: un QSO por línea, para que se pueda abrir y comparar sin problemas. */
export function copiaATexto(c: Copia): string {
  const { qsos, ...resto } = c;
  const cabeza = JSON.stringify(resto, null, 1).replace(/\n\}$/, '');
  return `${cabeza},\n "qsos": [\n${qsos.map((q) => '  ' + JSON.stringify(q)).join(',\n')}\n ]\n}\n`;
}

export function nombreCopia(perfil: Perfil | undefined, ahora = new Date()): string {
  const ind = (perfil?.indicativo ?? 'sin-indicativo').replace(/[^A-Za-z0-9]+/g, '-');
  return `chirptenna-log_${ind}_${ahora.toISOString().slice(0, 10)}.json`;
}

const texto = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/** Lee y comprueba una copia. Lanza un error con el motivo, en castellano, si no es válida. */
export function leerCopia(contenido: string): Copia & { descartados: number } {
  let c: Partial<Copia>;
  try { c = JSON.parse(contenido.replace(/^﻿/, '')); } catch { throw new Error(t('No es un archivo de copia de Chirptenna Log (no es JSON).')); }
  if (!c || c.formato !== FORMATO_COPIA) throw new Error(t('No es un archivo de copia de Chirptenna Log.'));
  if (typeof c.version !== 'number' || c.version > VERSION_COPIA) throw new Error(t('La copia es de una versión más nueva del programa ({0}). Actualiza Chirptenna Log para abrirla.', c.versionPrograma ?? '?'));
  if (!Array.isArray(c.logs) || !Array.isArray(c.qsos)) throw new Error(t('La copia está incompleta: faltan los logs o los QSOs.'));
  const logs = c.logs.filter((l): l is Log => !!l && texto(l.id) && (l.tipo === 'diario' || l.tipo === 'concurso') && typeof l.nombre === 'string');
  if (logs.length !== c.logs.length) throw new Error(t('La copia tiene logs dañados.'));
  const ids = new Set(logs.map((l) => l.id));
  const qsos = c.qsos.filter((q): q is Qso => !!q && texto(q.id) && ids.has(q.logId) && texto(q.indicativo) && texto(q.inicioUtc) && texto(q.banda) && texto(q.modo));
  return { ...(c as Copia), logs, qsos, descartados: c.qsos.length - qsos.length };
}

export interface PlanRestauracion {
  logsNuevos: Log[];
  logsQueYaEstaban: number;
  qsosNuevos: Qso[];
  /** QSOs que ya estaban, pero la copia tiene un cambio más reciente (editados o borrados después). */
  qsosMasRecientes: Qso[];
  qsosQueYaEstaban: number;
}

const marca = (q: Qso) => q.modificado ?? q.creado ?? '';

/**
 * Qué añadiría la copia a lo que ya hay, sin quitar nada. El diario es único: los QSOs del diario de
 * la copia van al diario de este navegador aunque tengan otro id.
 */
export function planRestaurar(actual: { logs: readonly Log[]; qsos: readonly Qso[] }, copia: Pick<Copia, 'logs' | 'qsos'>): PlanRestauracion {
  const logsActuales = new Map(actual.logs.map((l) => [l.id, l]));
  const diarioActual = actual.logs.find((l) => l.tipo === 'diario');
  const diarioCopia = copia.logs.find((l) => l.tipo === 'diario');
  const otroId = (logId: string) => (diarioActual && diarioCopia && logId === diarioCopia.id ? diarioActual.id : logId);

  const logsNuevos = copia.logs.filter((l) => !logsActuales.has(l.id) && !(l.tipo === 'diario' && diarioActual));
  const qsosActuales = new Map(actual.qsos.map((q) => [q.id, q]));
  const qsosNuevos: Qso[] = [];
  const qsosMasRecientes: Qso[] = [];
  for (const q0 of copia.qsos) {
    const q = { ...q0, logId: otroId(q0.logId) };
    const ya = qsosActuales.get(q.id);
    if (!ya) qsosNuevos.push(q);
    else if (marca(q) > marca(ya)) qsosMasRecientes.push(q);
  }
  return {
    logsNuevos, logsQueYaEstaban: copia.logs.length - logsNuevos.length,
    qsosNuevos, qsosMasRecientes, qsosQueYaEstaban: copia.qsos.length - qsosNuevos.length - qsosMasRecientes.length,
  };
}
