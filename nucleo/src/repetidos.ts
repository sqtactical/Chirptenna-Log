// Chirptenna Log — reglas de repetidos.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Qso, ReglaRepetidos } from './tipos.ts';
import { claveIndicativo } from './indicativos.ts';
import { grupoModo } from './bandas.ts';
import { diaLocal } from './horas.ts';
import { t } from './idioma.ts';

export const PLANTILLAS: Record<string, Omit<ReglaRepetidos, 'accion'>> = {
  'banda-modo-dia': { banda: true, modo: 'exacto', dia: 'utc' },
  'banda-modo': { banda: true, modo: 'exacto', dia: 'no' },
  'dia': { banda: false, modo: 'no', dia: 'utc' },
  'sin-repetidos': { banda: false, modo: 'no', dia: 'no' },
};

type DatosClave = Pick<Qso, 'indicativo' | 'banda' | 'modo' | 'submodo' | 'inicioUtc'>;

/** La clave de un QSO según la regla: indicativo sin sufijos más banda, modo y día si la regla los usa. */
export function claveRepetido(q: DatosClave, regla: ReglaRepetidos): string {
  const partes = [claveIndicativo(q.indicativo)];
  if (regla.banda) partes.push(q.banda.toLowerCase());
  if (regla.modo === 'exacto') partes.push((q.submodo || q.modo).toUpperCase());
  else if (regla.modo === 'grupo') partes.push(grupoModo(q.modo));
  if (regla.dia === 'utc') partes.push(q.inicioUtc.slice(0, 10));
  else if (regla.dia === 'local') {
    if (!regla.zona) throw new Error(t('La regla de día local necesita una zona'));
    partes.push(diaLocal(q.inicioUtc, regla.zona));
  }
  return partes.join('|');
}

/**
 * Devuelve el QSO anterior con la misma clave (para avisar con su hora), o null si no es repetido.
 * No cuenta los borrados ni el propio QSO si ya está guardado.
 */
export function buscarRepetido(qsos: readonly Qso[], nuevo: DatosClave & { id?: string }, regla: ReglaRepetidos): Qso | null {
  const clave = claveRepetido(nuevo, regla);
  let anterior: Qso | null = null;
  for (const q of qsos) {
    if (q.borrado || q.id === nuevo.id) continue;
    if (claveRepetido(q, regla) !== clave) continue;
    if (!anterior || q.inicioUtc < anterior.inicioUtc) anterior = q;
  }
  return anterior;
}

/** Qué hacer al guardar según la regla: guardar sin más, avisar o no dejar guardar. */
export function decidirRepetido(qsos: readonly Qso[], nuevo: DatosClave & { id?: string }, regla: ReglaRepetidos):
  { repetido: false } | { repetido: true; anterior: Qso; accion: ReglaRepetidos['accion'] } {
  const anterior = buscarRepetido(qsos, nuevo, regla);
  return anterior ? { repetido: true, anterior, accion: regla.accion } : { repetido: false };
}

/** Logbook diario: cuántas veces se ha trabajado un indicativo (sin sufijos). */
export function vecesTrabajado(qsos: readonly Qso[], indicativo: string): number {
  const c = claveIndicativo(indicativo);
  return qsos.filter((q) => !q.borrado && claveIndicativo(q.indicativo) === c).length;
}
