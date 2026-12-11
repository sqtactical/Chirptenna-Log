// Chirptenna Log — horas: UTC, hora local y pasar a limpio logs en papel.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Las conversiones usan la base de zonas IANA del sistema (Intl), que ya aplica la regla europea
// de horario de verano: del último domingo de marzo al último domingo de octubre.

import type { Qso } from './tipos.ts';

/** Zonas que se ofrecen en la v0.1. Cualquier zona IANA funciona igual. */
export const ZONAS_ES = [
  { id: 'Europe/Madrid', nombre: 'Península, Baleares, Ceuta y Melilla' },
  { id: 'Atlantic/Canary', nombre: 'Canarias' },
] as const;

const formateadores = new Map<string, Intl.DateTimeFormat>();
function formateador(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zona, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formateadores.set(zona, f);
  }
  return f;
}

/** Fecha y hora de pared en una zona: { fecha: 'AAAA-MM-DD', hora: 'HH:MM:SS' }. */
export function enZona(instanteMs: number, zona: string): { fecha: string; hora: string } {
  const p: Record<string, string> = {};
  for (const x of formateador(zona).formatToParts(new Date(instanteMs))) p[x.type] = x.value;
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}:${p.second}` };
}

/** Minutos que la zona va por delante de UTC en ese instante (Madrid en verano: 120). */
export function desfaseMinutos(instanteMs: number, zona: string): number {
  const { fecha, hora } = enZona(instanteMs, zona);
  const comoUtc = Date.parse(`${fecha}T${hora}Z`);
  return Math.round((comoUtc - Math.floor(instanteMs / 1000) * 1000) / 60000);
}

/** Día local (AAAA-MM-DD) de un instante ISO en UTC. */
export function diaLocal(isoUtc: string, zona: string): string {
  return enZona(Date.parse(isoUtc), zona).fecha;
}

/** Convierte una fecha y hora de pared en la zona a ISO UTC. */
export function localAUtc(fecha: string, minutosDelDia: number, zona: string): string {
  const pared = Date.parse(`${fecha}T00:00:00Z`) + minutosDelDia * 60000;
  // Dos pasadas: el desfase puede cambiar entre la suposición y el resultado (cambio de hora).
  let t = pared - desfaseMinutos(pared, zona) * 60000;
  t = pared - desfaseMinutos(t, zona) * 60000;
  return isoMinuto(t);
}

export function isoMinuto(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** "1814", "18:14", "814" o "8:14" → minutos desde medianoche; null si no es una hora válida. */
export function leerHora(texto: string): number | null {
  const t = texto.trim();
  const m = t.match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 864e5).toISOString().slice(0, 10);
}

export function fechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const t = Date.parse(`${fecha}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === fecha;
}

/** Una línea del log en papel. Banda, modo y RST se heredan de la línea anterior si faltan. */
export interface LineaPapel {
  hora: string;
  indicativo: string;
  banda?: string;
  modo?: string;
  rstEnv?: string;
  rstRec?: string;
  intercambioEnv?: string;
  intercambioRec?: string;
  notas?: string;
}

export interface OpcionesPapel {
  logId: string;
  /** Fecha de la primera línea, tal como está en el papel (local o UTC según referencia). */
  fecha: string;
  referencia: 'local' | 'utc';
  /** Zona IANA si referencia = 'local'. */
  zona?: string;
}

export interface ResultadoPapel {
  qsos: Qso[];
  errores: { linea: number; motivo: string }[];
}

/**
 * Pasa a limpio un log en papel. Si una hora es menor que la de la línea anterior se entiende
 * que pasó la medianoche y la fecha avanza un día. En hora local, una hora que en UTC cae
 * antes de medianoche pasa al día anterior: 01:30 CEST del 13/09 = 23:30 UTC del 12/09.
 */
export function pasarALimpio(lineas: LineaPapel[], op: OpcionesPapel): ResultadoPapel {
  if (!fechaValida(op.fecha)) throw new Error('Fecha no válida: ' + op.fecha);
  if (op.referencia === 'local' && !op.zona) throw new Error('Falta la zona horaria para hora local');
  const qsos: Qso[] = [];
  const errores: { linea: number; motivo: string }[] = [];
  let fecha = op.fecha;
  let anterior: number | null = null;
  let banda: string | undefined;
  let modo: string | undefined;
  let rstEnv: string | undefined;
  let rstRec: string | undefined;
  lineas.forEach((l, i) => {
    const n = i + 1;
    banda = l.banda?.trim() || banda;
    modo = l.modo?.trim() || modo;
    rstEnv = l.rstEnv?.trim() || rstEnv;
    rstRec = l.rstRec?.trim() || rstRec;
    const minutos = leerHora(l.hora);
    if (minutos === null) { errores.push({ linea: n, motivo: `Hora no válida: «${l.hora}»` }); return; }
    if (!l.indicativo?.trim()) { errores.push({ linea: n, motivo: 'Falta el indicativo' }); return; }
    if (!banda || !modo) { errores.push({ linea: n, motivo: 'Falta la banda o el modo (no hay ninguno en líneas anteriores)' }); return; }
    if (anterior !== null && minutos < anterior) fecha = sumarDias(fecha, 1);
    anterior = minutos;
    const inicioUtc = op.referencia === 'utc'
      ? isoMinuto(Date.parse(`${fecha}T00:00:00Z`) + minutos * 60000)
      : localAUtc(fecha, minutos, op.zona as string);
    const qso: Qso = {
      id: crypto.randomUUID(), logId: op.logId,
      indicativo: l.indicativo.trim().toUpperCase(), inicioUtc,
      banda: banda.toLowerCase(), modo: modo.toUpperCase(),
      rstEnv: rstEnv ?? (modo.toUpperCase() === 'CW' ? '599' : '59'),
      rstRec: rstRec ?? (modo.toUpperCase() === 'CW' ? '599' : '59'),
      origen: 'pasado-a-limpio',
      horaApuntada: `${fecha} ${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`,
      referencia: op.referencia,
    };
    if (l.intercambioEnv) qso.intercambioEnv = l.intercambioEnv.trim();
    if (l.intercambioRec) qso.intercambioRec = l.intercambioRec.trim();
    if (l.notas) qso.notas = l.notas;
    qsos.push(qso);
  });
  return { qsos, errores };
}
