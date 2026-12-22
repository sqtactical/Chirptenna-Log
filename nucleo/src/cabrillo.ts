// Chirptenna Log — exportar Cabrillo 3.0.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { CabeceraCabrillo, Log, Perfil, Qso } from './tipos.ts';
import { datosBanda, grupoModo, modoCabrillo } from './bandas.ts';
import { aAscii } from './adif.ts';
import { defConcurso } from './puntos.ts';
import { PROGRAMA, VERSION } from './version.ts';
import { t } from './idioma.ts';

/** Columna de frecuencia: kHz en HF (alineado a 5); la banda en VHF y superiores (144 para 2 m). */
export function frecuenciaCabrillo(q: Pick<Qso, 'banda' | 'frecuenciaMhz'>): string {
  const b = datosBanda(q.banda);
  if (b?.cabrillo) return b.cabrillo;
  if (q.frecuenciaMhz !== undefined) return String(Math.round(q.frecuenciaMhz * 1000));
  if (b) return String(Math.round(b.desdeMhz * 1000));
  throw new Error(t('Banda desconocida para Cabrillo: {0}', q.banda));
}

export function categoriaBanda(qsos: readonly Qso[]): string {
  const bandas = new Set(qsos.map((q) => q.banda.toLowerCase()));
  if (bandas.size !== 1) return 'ALL';
  return datosBanda([...bandas][0])?.categoriaCabrillo ?? 'ALL';
}

export function categoriaModo(qsos: readonly Qso[]): string {
  const modos = new Set(qsos.map((q) => {
    const m = q.modo.toUpperCase();
    if (m === 'FM') return 'FM';
    if (m === 'RTTY') return 'RTTY';
    const g = grupoModo(m);
    return g === 'fonia' ? 'SSB' : g === 'cw' ? 'CW' : 'DIGI';
  }));
  return modos.size === 1 ? [...modos][0] : 'MIXED';
}

function lineaQso(q: Qso, miIndicativo: string, conIntercambio: boolean): string {
  const fecha = q.inicioUtc.slice(0, 10);
  const hora = q.inicioUtc.slice(11, 13) + q.inicioUtc.slice(14, 16);
  const col = [
    'QSO:', frecuenciaCabrillo(q).padStart(5), modoCabrillo(q.modo).padEnd(2), fecha, hora,
    miIndicativo.toUpperCase().padEnd(13), q.rstEnv.padEnd(3),
  ];
  if (conIntercambio) col.push(aAscii(q.intercambioEnv ?? '').toUpperCase().padEnd(6));
  col.push(q.indicativo.toUpperCase().padEnd(13), q.rstRec.padEnd(3));
  if (conIntercambio) col.push(aAscii(q.intercambioRec ?? '').toUpperCase().padEnd(6));
  return col.join(' ').trimEnd();
}

/**
 * Cabrillo 3.0 de un log de concurso. Exporta el log entero, con los repetidos marcados
 * (los correctores los descuentan sin penalizar). CLAIMED-SCORE = `puntos` o, sin fórmula, QSOs válidos.
 */
export function exportarCabrillo(log: Log, perfil: Perfil, qsos: readonly Qso[], cabecera: CabeceraCabrillo = log.cabeceraCabrillo ?? {}, puntos?: number): string {
  if (log.tipo !== 'concurso') throw new Error(t('Cabrillo solo se exporta para logs de concurso'));
  const lista = qsos.filter((q) => !q.borrado).sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc));
  const conIntercambio = !!log.intercambio && log.intercambio !== 'rst';
  const l: string[] = [];
  const add = (k: string, v: string | number | undefined) => {
    if (v === undefined || v === '') return;
    for (const linea of aAscii(String(v)).split('\n')) l.push(`${k}: ${linea}`);
  };
  add('START-OF-LOG', '3.0');
  add('CREATED-BY', `${PROGRAMA} ${VERSION}`);
  add('CONTEST', (cabecera.contest ?? defConcurso(log.puntuacion?.concurso)?.clave ?? log.nombre).toUpperCase().replace(/\s+/g, '-'));
  add('CALLSIGN', log.indicativoEstacion.toUpperCase());
  add('CATEGORY-OPERATOR', 'SINGLE-OP');
  add('CATEGORY-ASSISTED', 'NON-ASSISTED');
  add('CATEGORY-BAND', categoriaBanda(lista));
  add('CATEGORY-MODE', categoriaModo(lista));
  add('CATEGORY-POWER', cabecera.categoryPower);
  add('CATEGORY-STATION', cabecera.categoryStation);
  if (log.locator) add('GRID-LOCATOR', log.locator);
  add('CLUB', log.club);
  add('OPERATORS', perfil.indicativo.toUpperCase());
  add('CLAIMED-SCORE', puntos ?? lista.filter((q) => !q.repetido).length);
  add('NAME', cabecera.name);
  add('EMAIL', cabecera.email);
  if (cabecera.soapbox) for (const s of cabecera.soapbox.split(/\r?\n/)) add('SOAPBOX', s);
  for (const q of lista) l.push(lineaQso(q, log.indicativoEstacion, conIntercambio));
  l.push('END-OF-LOG:');
  return l.join('\r\n') + '\r\n';
}
