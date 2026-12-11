// Chirptenna Log — referencias de activación (POTA, SOTA, WWFF) y locator Maidenhead.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log } from './tipos.ts';

export type Programa = 'POTA' | 'SOTA' | 'WWFF';
export const PROGRAMAS: readonly { programa: Programa; clave: 'pota' | 'sota' | 'wwff'; nombre: string; ejemplo: string }[] = [
  { programa: 'POTA', clave: 'pota', nombre: 'Parks on the Air', ejemplo: 'EA-0123' },
  { programa: 'SOTA', clave: 'sota', nombre: 'Summits on the Air', ejemplo: 'EA4/MD-001' },
  { programa: 'WWFF', clave: 'wwff', nombre: 'World Wide Flora & Fauna', ejemplo: 'EAFF-0123' },
];

/** Un log de evento que es una activación (no un concurso). */
export const esActivacion = (l: Pick<Log, 'tipo' | 'actividad'>): boolean => l.tipo === 'concurso' && l.actividad === 'activacion';

/** Programas elegidos en una activación, con su referencia. */
export function programasDe(l: Pick<Log, 'tipo' | 'actividad' | 'referencias'>): { programa: Programa; referencia: string }[] {
  if (!esActivacion(l)) return [];
  return PROGRAMAS.filter((p) => l.referencias?.[p.clave]).map((p) => ({ programa: p.programa, referencia: l.referencias![p.clave]! }));
}

export interface Referencias { pota?: string; sota?: string; wwff?: string }

/** Formatos: POTA «EA-0123» o «US-12345»; WWFF «EAFF-0123»; SOTA «EA4/MD-001». */
const PATRONES: [Programa, RegExp][] = [
  ['WWFF', /^[A-Z0-9]{1,4}FF-\d{4}$/],
  ['SOTA', /^[A-Z0-9]{1,4}\/[A-Z0-9]{2}-\d{3}$/],
  ['POTA', /^[A-Z0-9]{1,4}-\d{4,5}$/],
];

/** Programa al que pertenece una referencia, o null si no tiene ningún formato conocido. */
export function programaDe(ref: string): Programa | null {
  const r = ref.trim().toUpperCase();
  return PATRONES.find(([, re]) => re.test(r))?.[0] ?? null;
}

/**
 * Lee lo que se escribe en el campo de referencia: una o varias, separadas por comas o espacios
 * («EA-0123, EAFF-0456»). Cada una va a su programa; POTA admite varias (parque a parque doble).
 */
export function leerReferencias(texto: string): Referencias & { errores: string[] } {
  const r: Referencias & { errores: string[] } = { errores: [] };
  const pota: string[] = [];
  for (const parte of texto.toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    const p = programaDe(parte);
    if (p === 'POTA') { if (!pota.includes(parte)) pota.push(parte); }
    else if (p === 'SOTA') r.sota = parte;
    else if (p === 'WWFF') r.wwff = parte;
    else r.errores.push(parte);
  }
  if (pota.length) r.pota = pota.join(',');
  return r;
}

/** Las referencias en una línea: «EA-0123 · EAFF-0456». */
export function textoReferencias(r: Referencias | undefined): string {
  return r ? [r.pota?.replaceAll(',', ', '), r.sota, r.wwff].filter(Boolean).join(' · ') : '';
}

/** QSOs que pide cada programa para que una activación cuente. */
export const MINIMO_ACTIVACION: Record<Programa, number> = { POTA: 10, SOTA: 4, WWFF: 44 };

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
