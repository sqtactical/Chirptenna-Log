// Chirptenna Log — exportar CSV para hojas de cálculo.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Qso } from './tipos.ts';
import { formatoFrecuencia } from './adif.ts';

export interface OpcionesCsv {
  /** 'excel-es' (por defecto): punto y coma y coma decimal. 'internacional': coma y punto decimal. */
  estilo?: 'excel-es' | 'internacional';
}

/**
 * Columnas fijas, en español y sin acentos: no cambian con el idioma de la interfaz.
 * Las once primeras son las de la especificación; las demás se añaden al final para no
 * descolocar hojas ya preparadas.
 */
export const COLUMNAS_CSV = [
  'fecha_utc', 'hora_utc', 'indicativo', 'banda', 'frecuencia_mhz', 'modo', 'rst_env', 'rst_rec', 'pais', 'dxcc', 'mi_indicativo',
  'submodo', 'intercambio_env', 'intercambio_rec', 'notas', 'repetido',
] as const;

function celda(v: string, sep: string): string {
  return /["\r\n]/.test(v) || v.includes(sep) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** UTF-8 con BOM (para que Excel lea los acentos), CRLF, una fila de cabecera y una por QSO. */
export function exportarCsv(log: Log, qsos: readonly Qso[], op: OpcionesCsv = {}): string {
  const es = (op.estilo ?? 'excel-es') === 'excel-es';
  const sep = es ? ';' : ',';
  const filas = [COLUMNAS_CSV.join(sep)];
  const lista = qsos.filter((q) => !q.borrado).sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc));
  for (const q of lista) {
    const f = q.frecuenciaMhz !== undefined ? formatoFrecuencia(q.frecuenciaMhz) : '';
    const valores = [
      q.inicioUtc.slice(0, 10), q.inicioUtc.slice(11, 16), q.indicativo, q.banda,
      es ? f.replace('.', ',') : f, q.modo, q.rstEnv, q.rstRec, q.pais ?? '',
      q.dxcc !== undefined ? String(q.dxcc) : '', log.indicativoEstacion,
      q.submodo ?? '', q.intercambioEnv ?? '', q.intercambioRec ?? '', q.notas ?? '', q.repetido ? 'si' : '',
    ];
    filas.push(valores.map((v) => celda(v, sep)).join(sep));
  }
  return '﻿' + filas.join('\r\n') + '\r\n';
}
