// Chirptenna Log — cruzar un informe de LoTW o un ADIF de QRZ Logbook con los QSOs propios.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// El informe de LoTW (lotwreport.adi) trae, por cada QSO, si está confirmado (QSL_RCVD=Y) y cuándo
// (QSLRDATE). El ADIF de QRZ Logbook trae APP_QRZLOG_STATUS=C en los confirmados y su logid. Cada
// registro se empareja con un QSO propio como aconseja LoTW: mismo indicativo, fecha, hora y banda;
// el modo solo desempata. Se admite hasta media hora de diferencia, la misma que tolera LoTW.

import type { Qso } from './tipos.ts';
import type { ArchivoAdif, Registro } from './adif.ts';
import { grupoModo } from './bandas.ts';

export type Fuente = 'lotw' | 'qrz';

export interface Cruce {
  fuente: Fuente;
  /** QSOs que cambian: pasan a confirmados o a subidos. */
  cambios: { antes: Qso; despues: Qso; confirma: boolean }[];
  /** Registros confirmados que ya lo estaban aquí. */
  yaConfirmados: number;
  /** Registros sin QSO propio que les corresponda (de otro indicativo, borrados o mal apuntados). */
  sinPareja: Registro[];
  /** Registros del informe, en total. */
  total: number;
  /** Para pedir a LoTW solo lo nuevo la próxima vez (APP_LoTW_LASTQSL). */
  ultimaQsl?: string;
}

const MEDIA_HORA = 30 * 60 * 1000;

/** LoTW si la cabecera lo dice; QRZ si los registros traen campos de QRZ Logbook. */
export function fuenteDe(archivo: ArchivoAdif): Fuente | null {
  if (/lotw/i.test(archivo.cabecera.PROGRAMID ?? '') || archivo.cabecera.APP_LOTW_LASTQSL || archivo.cabecera.APP_LOTW_NUMREC) return 'lotw';
  if (archivo.registros.some((r) => r.APP_QRZLOG_LOGID || r.APP_QRZLOG_STATUS)) return 'qrz';
  return null;
}

const iso = (fecha8?: string, hora?: string) => {
  if (!fecha8 || !/^\d{8}$/.test(fecha8)) return null;
  const h = (hora ?? '0000').padEnd(6, '0');
  return Date.parse(`${fecha8.slice(0, 4)}-${fecha8.slice(4, 6)}-${fecha8.slice(6, 8)}T${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4, 6)}Z`);
};
/** «2026-12-01» de «20261201» o de «2026-12-01 10:22:33». */
const dia = (v?: string) => {
  const t = v?.trim() ?? '';
  if (/^\d{8}$/.test(t)) return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return undefined;
};

export function cruzarConfirmaciones(archivo: ArchivoAdif, qsos: readonly Qso[], fuente: Fuente, hoy = new Date().toISOString().slice(0, 10)): Cruce {
  const c: Cruce = { fuente, cambios: [], yaConfirmados: 0, sinPareja: [], total: archivo.registros.length };
  if (fuente === 'lotw' && archivo.cabecera.APP_LOTW_LASTQSL) c.ultimaQsl = archivo.cabecera.APP_LOTW_LASTQSL.trim();
  const vivos = qsos.filter((q) => !q.borrado);
  // Índice por indicativo para no recorrer todo el log por cada registro.
  const porIndicativo = new Map<string, Qso[]>();
  for (const q of vivos) {
    const k = q.indicativo.toUpperCase();
    porIndicativo.set(k, [...(porIndicativo.get(k) ?? []), q]);
  }
  // Un QSO puede cambiar dos veces en el mismo informe (subido y luego confirmado): se trabaja sobre la última versión.
  const actual = new Map<string, Qso>();

  for (const r of archivo.registros) {
    const call = r.CALL?.trim().toUpperCase() ?? '';
    const t = iso(r.QSO_DATE?.trim(), r.TIME_ON?.trim());
    const banda = r.BAND?.trim().toLowerCase();
    const candidatos = (porIndicativo.get(call) ?? []).filter((q) => t !== null && q.banda.toLowerCase() === banda && Math.abs(Date.parse(q.inicioUtc) - t) <= MEDIA_HORA);
    if (!candidatos.length) { c.sinPareja.push(r); continue; }
    const modo = grupoModo((r.MODE ?? '').toUpperCase());
    const q0 = candidatos.sort((a, b) =>
      Number(grupoModo(b.modo.toUpperCase()) === modo) - Number(grupoModo(a.modo.toUpperCase()) === modo)
      || Math.abs(Date.parse(a.inicioUtc) - t!) - Math.abs(Date.parse(b.inicioUtc) - t!))[0];
    const q = actual.get(q0.id) ?? q0;

    const confirmado = fuente === 'lotw'
      ? (r.QSL_RCVD?.trim().toUpperCase() === 'Y' ? dia(r.QSLRDATE) ?? dia(r.APP_LOTW_RXQSL) ?? hoy : undefined)
      : (r.APP_QRZLOG_STATUS?.trim().toUpperCase() === 'C' ? dia(r.APP_QRZLOG_QSLDATE) ?? hoy : undefined);
    const subido = fuente === 'lotw' ? dia(r.APP_LOTW_RXQSO) ?? hoy : hoy;
    const estado = { ...(q[fuente] ?? {}) } as NonNullable<Qso['qrz']>;
    let cambia = false;
    // Si está en LoTW o en QRZ es que se subió, aunque fuera desde otro programa.
    if (!estado.subido) { estado.subido = subido; cambia = true; }
    if (fuente === 'qrz' && r.APP_QRZLOG_LOGID && estado.logid !== r.APP_QRZLOG_LOGID.trim()) { estado.logid = r.APP_QRZLOG_LOGID.trim(); cambia = true; }
    const confirma = !!confirmado && !estado.confirmado;
    if (confirma) { estado.confirmado = confirmado; cambia = true; } else if (confirmado) c.yaConfirmados++;
    if (!cambia) continue;
    const despues: Qso = { ...q, [fuente]: estado };
    const previo = c.cambios.find((x) => x.antes.id === q0.id);
    if (previo) { previo.despues = despues; previo.confirma ||= confirma; } else c.cambios.push({ antes: q0, despues, confirma });
    actual.set(q0.id, despues);
  }
  return c;
}

/** Cuántos países (DXCC) hay trabajados y cuántos confirmados por LoTW o QRZ. */
export function paisesConfirmados(qsos: readonly Qso[]): { trabajados: number; confirmados: number } {
  const trabajados = new Set<number>();
  const confirmados = new Set<number>();
  for (const q of qsos) {
    if (q.borrado || !q.dxcc) continue;
    trabajados.add(q.dxcc);
    if (q.lotw?.confirmado || q.qrz?.confirmado) confirmados.add(q.dxcc);
  }
  return { trabajados: trabajados.size, confirmados: confirmados.size };
}
