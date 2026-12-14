// Chirptenna Log — resumen de un concurso o activación.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Mientras no haya fórmula de puntos (pregunta abierta de la especificación), la puntuación
// declarada es el número de QSOs válidos: los que no están marcados como repetidos.

import type { Log, Qso } from './tipos.ts';
import { BANDAS, MODOS_ELEGIBLES, TIPOS_MODO, grupoModo, type ModoElegible } from './bandas.ts';
import { claveIndicativo } from './indicativos.ts';
import { distanciaRumbo, programasDe, minimoDe, cumpleMinimo, type Minimo, type Programa } from './referencias.ts';

type Tipo = ModoElegible['tipo'];

/** Familia de modo de un QSO: Fonía, Voz digital, Digital o Telegrafía. */
export function tipoDeModo(q: Pick<Qso, 'modo' | 'submodo'>): Tipo {
  const m = q.modo.toUpperCase();
  const s = q.submodo?.toUpperCase() ?? '';
  const e = MODOS_ELEGIBLES.find((x) => x.modo === m && (x.submodo ?? '') === s) ?? MODOS_ELEGIBLES.find((x) => x.modo === m);
  if (e) return e.tipo;
  const g = grupoModo(m);
  return g === 'fonia' ? 'Fonía' : g === 'cw' ? 'Telegrafía' : 'Digital';
}

export interface Resumen {
  total: number;
  validos: number;
  repetidos: number;
  /** Estaciones distintas, sin contar sufijos (EA5XXX y EA5XXX/P son la misma). */
  estaciones: number;
  /** Países DXCC distintos (los QSOs sin país no cuentan). */
  paises: number;
  primero?: string;
  ultimo?: string;
  /** Minutos entre el primer y el último QSO. */
  minutos: number;
  /** Familias de modo con QSOs, en el orden de TIPOS_MODO. */
  tipos: Tipo[];
  /** QSOs válidos por banda (orden de BANDAS) y familia de modo. */
  porBanda: { banda: string; porTipo: Partial<Record<Tipo, number>>; total: number }[];
  /** QSOs válidos por hora UTC, del primero al último, con las horas vacías. */
  porHora: { hora: string; n: number }[];
  mejorHora?: { hora: string; n: number };
  /** Países con más QSOs válidos. */
  paisesMas: { pais: string; n: number }[];
  /** Kilómetros de los QSOs válidos con locator (hace falta el locator propio), y el más lejano. */
  distancia?: { qsos: number; km: number; odx: { indicativo: string; locator: string; km: number } };
  /** Programas de la activación (POTA, SOTA, WWFF) con los QSOs que piden y los que hay. */
  /** Por programa: lo que pide, QSOs válidos, minutos del primero al último y si llega (null: no hay mínimo). */
  activacion: { programa: Programa; referencia: string; nombre: string; minimo: Minimo | null; validos: number; minutos: number; cumple: boolean | null }[];
  /** Cosas que conviene revisar antes de enviar el log. */
  revisar: { sinIntercambio: Qso[]; fueraDeBandas: Qso[]; fueraDeFechas: Qso[] };
}

const HORA_MS = 3600000;

export function resumirLog(log: Log, qsos: readonly Qso[], miLocator = log.locator): Resumen {
  const vivos = qsos.filter((q) => !q.borrado).sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc));
  const validos = vivos.filter((q) => !q.repetido);

  const tiposUsados = new Set(validos.map(tipoDeModo));
  const tipos = TIPOS_MODO.map((t) => t.tipo).filter((t) => tiposUsados.has(t));
  const bandas = [...BANDAS.map((b) => b.nombre), ...new Set(validos.map((q) => q.banda))].filter((b, i, a) => a.indexOf(b) === i);
  const porBanda = bandas.map((banda) => {
    const deBanda = validos.filter((q) => q.banda === banda);
    const porTipo: Partial<Record<Tipo, number>> = {};
    for (const q of deBanda) { const t = tipoDeModo(q); porTipo[t] = (porTipo[t] ?? 0) + 1; }
    return { banda, porTipo, total: deBanda.length };
  }).filter((b) => b.total > 0);

  const porHora: { hora: string; n: number }[] = [];
  if (validos.length) {
    const t0 = Math.floor(Date.parse(validos[0].inicioUtc) / HORA_MS) * HORA_MS;
    const t1 = Math.floor(Date.parse(validos.at(-1)!.inicioUtc) / HORA_MS) * HORA_MS;
    // Un log de varios días con huecos largos se queda como mucho en 96 horas, las últimas.
    for (let t = Math.max(t0, t1 - 95 * HORA_MS); t <= t1; t += HORA_MS) porHora.push({ hora: new Date(t).toISOString().slice(0, 13) + ':00Z', n: 0 });
    for (const q of validos) {
      const i = porHora.findIndex((x) => x.hora === q.inicioUtc.slice(0, 13) + ':00Z');
      if (i >= 0) porHora[i].n++;
    }
  }
  const mejorHora = porHora.reduce<{ hora: string; n: number } | undefined>((m, x) => (x.n > (m?.n ?? 0) ? x : m), undefined);

  const cuentaPais = new Map<string, number>();
  for (const q of validos) if (q.pais) cuentaPais.set(q.pais, (cuentaPais.get(q.pais) ?? 0) + 1);
  const paisesMas = [...cuentaPais].map(([pais, n]) => ({ pais, n })).sort((a, b) => b.n - a.n || a.pais.localeCompare(b.pais, 'es')).slice(0, 10);

  const conIntercambio = log.intercambio === 'rst-serie' || log.intercambio === 'rst-provincia';
  const dia = (iso?: string) => iso?.slice(0, 10);
  const revisar = {
    sinIntercambio: conIntercambio ? vivos.filter((q) => !q.intercambioRec?.trim()) : [],
    fueraDeBandas: log.bandas?.length ? vivos.filter((q) => !log.bandas!.includes(q.banda)) : [],
    fueraDeFechas: vivos.filter((q) => (log.inicio && dia(q.inicioUtc)! < dia(log.inicio)!) || (log.fin && dia(q.inicioUtc)! > dia(log.fin)!)),
  };

  let distancia: Resumen['distancia'];
  if (miLocator) {
    for (const q of validos) {
      const d = q.locator ? distanciaRumbo(miLocator, q.locator) : null;
      if (!d) continue;
      distancia ??= { qsos: 0, km: 0, odx: { indicativo: q.indicativo, locator: q.locator!, km: d.km } };
      distancia.qsos++;
      distancia.km += d.km;
      if (d.km > distancia.odx.km) distancia.odx = { indicativo: q.indicativo, locator: q.locator!, km: d.km };
    }
  }
  // Tiempo en el aire: del primer al último QSO válido.
  const minutos = validos.length > 1 ? Math.round((Date.parse(validos.at(-1)!.inicioUtc) - Date.parse(validos[0].inicioUtc)) / 60000) : 0;
  const activacion = programasDe(log).map((p) => {
    const minimo = minimoDe(p.programa, log.referencias);
    return { ...p, minimo, validos: validos.length, minutos, cumple: cumpleMinimo(minimo, validos.length, minutos) };
  });

  return {
    distancia, activacion,
    total: vivos.length,
    validos: validos.length,
    repetidos: vivos.length - validos.length,
    estaciones: new Set(validos.map((q) => claveIndicativo(q.indicativo))).size,
    paises: new Set(validos.map((q) => q.dxcc ?? q.pais).filter(Boolean)).size,
    primero: vivos[0]?.inicioUtc,
    ultimo: vivos.at(-1)?.inicioUtc,
    minutos: vivos.length ? Math.round((Date.parse(vivos.at(-1)!.inicioUtc) - Date.parse(vivos[0].inicioUtc)) / 60000) : 0,
    tipos, porBanda, porHora, mejorHora, paisesMas, revisar,
  };
}
