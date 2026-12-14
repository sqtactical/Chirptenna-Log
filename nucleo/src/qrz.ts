// Chirptenna Log — QRZ Logbook: subir QSOs y traer los confirmados con su API.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Funciones puras: preparan el cuerpo de la petición y leen la respuesta; la petición HTTP la hace la
// versión de escritorio (el navegador la bloquea desde otra web). Referencia:
//   https://www.qrz.com/docs/logbook/QRZLogbookAPI.html
// Todas las acciones de la API (INSERT, FETCH, STATUS) piden suscripción de pago a QRZ. La clave de
// API es de cada logbook (un indicativo) y se copia de la web de QRZ.

import type { Log, Perfil, Qso } from './tipos.ts';
import { exportarAdi } from './adif.ts';
import { VERSION, PROGRAMA } from './version.ts';
import { t } from './idioma.ts';

export const URL_API_QRZ = 'https://logbook.qrz.com/api';
/** QRZ pide un User-Agent que identifique al programa y su versión. */
export const AGENTE_QRZ = `${PROGRAMA.replace(/\s+/g, '')}/${VERSION}`;

/** QSOs que faltan por subir a QRZ Logbook. */
export function qsosParaQrz(qsos: readonly Qso[]): Qso[] {
  return qsos.filter((q) => !q.borrado && !q.repetido && !q.qrz?.subido);
}

/** Cuerpo (application/x-www-form-urlencoded) de una petición a la API. */
export function cuerpoQrz(clave: string, accion: 'INSERT' | 'FETCH' | 'STATUS', extra: { adif?: string; opcion?: string } = {}): string {
  const p = new URLSearchParams({ KEY: clave.trim(), ACTION: accion });
  if (extra.adif) p.set('ADIF', extra.adif);
  if (extra.opcion) p.set('OPTION', extra.opcion);
  return p.toString();
}

/** El registro ADIF de un QSO, sin cabecera, como lo pide INSERT (un QSO por petición). */
export function adifParaQrz(q: Qso, log: Log, perfil: Perfil): string {
  const texto = exportarAdi(log, perfil, [q]);
  return texto.slice(texto.search(/<EOH>/i) + 5).trim();
}

/**
 * Lee una respuesta «RESULT=OK&LOGID=…&COUNT=1». ADIF va el último y puede llevar «&» dentro, así
 * que se separa antes; QRZ lo manda con < y > escapados.
 */
export function leerRespuestaQrz(texto: string): Record<string, string> {
  const r: Record<string, string> = {};
  let resto = texto.trim();
  const i = resto.search(/(^|&)ADIF=/);
  if (i >= 0) {
    const desde = resto.indexOf('ADIF=', i) + 5;
    r.ADIF = decodificar(resto.slice(desde)).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    resto = resto.slice(0, i);
  }
  for (const par of resto.split('&')) {
    if (!par) continue;
    const j = par.indexOf('=');
    const k = (j < 0 ? par : par.slice(0, j)).toUpperCase();
    r[k] = decodificar(j < 0 ? '' : par.slice(j + 1));
  }
  return r;
}

function decodificar(v: string): string {
  try { return decodeURIComponent(v.replace(/\+/g, ' ')); } catch { return v; }
}

export type ResultadoSubida =
  | { estado: 'subido'; logid?: string }
  | { estado: 'ya-estaba'; motivo: string }
  | { estado: 'sin-permiso'; motivo: string }
  | { estado: 'error'; motivo: string };

/** Qué ha pasado con un INSERT. Un duplicado cuenta como subido: el QSO ya está en QRZ. */
export function resultadoSubida(r: Record<string, string>): ResultadoSubida {
  const motivo = r.REASON ?? '';
  switch ((r.RESULT ?? '').toUpperCase()) {
    case 'OK': case 'REPLACE': return { estado: 'subido', logid: r.LOGID || r.LOGIDS || undefined };
    case 'AUTH': return { estado: 'sin-permiso', motivo: motivo || t('La clave no tiene permiso: la API de QRZ Logbook pide suscripción.') };
    case 'FAIL':
      if (/duplicate/i.test(motivo)) return { estado: 'ya-estaba', motivo };
      if (/invalid api key|access key|not found/i.test(motivo)) return { estado: 'sin-permiso', motivo: t('Clave de API no válida ({0}).', motivo) };
      return { estado: 'error', motivo: motivo || t('QRZ no ha dicho por qué.') };
    default: return { estado: 'error', motivo: t('Respuesta inesperada de QRZ: {0}', Object.keys(r).length ? JSON.stringify(r).slice(0, 200) : t('vacía')) };
  }
}

/**
 * OPTION de FETCH para traer los confirmados de 250 en 250, como aconseja QRZ. La página siguiente
 * empieza en el logid más alto recibido más uno.
 */
export function opcionConfirmados(despuesDeLogid = 0, max = 250): string {
  return `STATUS:CONFIRMED,MAX:${max},AFTERLOGID:${despuesDeLogid}`;
}
