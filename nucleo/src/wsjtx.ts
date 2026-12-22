// Chirptenna Log — QSOs en directo de WSJT-X, JTDX y compatibles.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// WSJT-X manda por UDP mensajes binarios (enteros en big-endian, textos en UTF-8 con su longitud
// delante): número mágico, versión del esquema, tipo, nombre del programa y los datos del tipo.
// Formato: NetworkMessage.hpp de WSJT-X. Aquí se usan cuatro tipos:
//   0 latido · 1 estado (frecuencia y modo) · 6 cierre · 12 QSO registrado, en ADIF
// El 5 (QSO registrado, en binario) se ignora: llega siempre junto al 12 y duplicaría el QSO.
// El «servidor UDP secundario» de WSJT-X manda el ADIF suelto, sin nada delante: también vale.

import type { Log, Qso } from './tipos.ts';
import type { DatosEspeciales, TablaCty } from './indicativos.ts';
import { analizarImportacion, leerAdi } from './adif.ts';
import { decidirRepetido } from './repetidos.ts';

const MAGICO = 0xadbccbda;
export const PUERTO_WSJTX = 2237;

export type PaqueteWsjtx =
  | { tipo: 'latido' | 'cierre'; programa: string }
  | { tipo: 'estado'; programa: string; frecuenciaMhz: number; modo: string }
  | { tipo: 'qso'; programa: string; adif: string };

/** Interpreta un datagrama. Devuelve null si no es de WSJT-X, está cortado o es de un tipo que no se usa. */
export function leerPaqueteWsjtx(bytes: Uint8Array): PaqueteWsjtx | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || v.getUint32(0) !== MAGICO) {
    const suelto = new TextDecoder().decode(bytes);
    return /<call:\d+/i.test(suelto) && /<eor>/i.test(suelto) ? { tipo: 'qso', programa: '', adif: suelto } : null;
  }
  let i = 12;
  const texto = (): string => {
    const largo = v.getUint32(i);
    i += 4;
    if (largo === 0xffffffff) return ''; // texto nulo de Qt
    if (i + largo > bytes.length) throw new RangeError('paquete cortado');
    i += largo;
    return new TextDecoder().decode(bytes.subarray(i - largo, i));
  };
  try {
    const tipo = v.getUint32(8);
    const programa = texto();
    if (tipo === 0) return { tipo: 'latido', programa };
    if (tipo === 6) return { tipo: 'cierre', programa };
    if (tipo === 1) {
      const hz = Number(v.getBigUint64(i));
      i += 8;
      return { tipo: 'estado', programa, frecuenciaMhz: hz / 1e6, modo: texto() };
    }
    if (tipo === 12) return { tipo: 'qso', programa, adif: texto() };
    return null;
  } catch (e) {
    if (e instanceof RangeError) return null;
    throw e;
  }
}

export interface RecepcionWsjtx {
  /** Para guardar. En un concurso, los repetidos van marcados. */
  nuevos: Qso[];
  yaEstaban: Qso[];
  errores: string[];
  /** Indicativo con el que se ha trabajado, si no es el del log. */
  otraEstacion?: string;
}

/**
 * Prepara los QSOs de un mensaje para el log de destino. El contacto ya se ha hecho, así que un
 * repetido nunca se rechaza: se marca, aunque la regla del concurso sea bloquear.
 */
export function recibirWsjtx(adif: string, destino: { log: Log; qsos: readonly Qso[] }, tabla?: TablaCty, especiales?: DatosEspeciales): RecepcionWsjtx {
  const a = analizarImportacion(leerAdi(adif), destino, tabla, especiales);
  const regla = destino.log.reglaRepetidos;
  const nuevos: Qso[] = [];
  for (const { qso } of a.nuevos) {
    if (regla && decidirRepetido([...destino.qsos, ...nuevos], qso, regla).repetido) qso.repetido = true;
    nuevos.push(qso);
  }
  return { nuevos, yaEstaban: a.yaEstaban.map((y) => y.existente), errores: a.errores.flatMap((e) => e.motivos), otraEstacion: a.otrasEstaciones[0] };
}
