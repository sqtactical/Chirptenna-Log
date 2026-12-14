// Chirptenna Log — horas: UTC, hora local y pasar a limpio logs en papel.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Las conversiones usan la base de zonas IANA del sistema (Intl), que ya aplica la regla europea
// de horario de verano: del último domingo de marzo al último domingo de octubre.

import type { Qso } from './tipos.ts';
import { bandaDeFrecuencia, datosBanda, normalizarModo, rstPorDefecto } from './bandas.ts';
import { t } from './idioma.ts';

/**
 * Lo que se apunta en la columna de banda de un log en papel: «40m», «40», «70cm» o una frecuencia
 * en MHz («7.150», «145,500»). Devuelve la banda ADIF y, si era una frecuencia, la frecuencia.
 */
export function leerBandaPapel(texto: string): { banda: string; frecuenciaMhz?: number } | null {
  const t = texto.trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  if (datosBanda(t)) return { banda: t };
  if (/^\d+$/.test(t) && datosBanda(t + 'm')) return { banda: t + 'm' };
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const f = Number(t.replace(',', '.'));
  const b = bandaDeFrecuencia(f);
  return b ? { banda: b, frecuenciaMhz: f } : null;
}

/** Zonas que se ofrecen en la v0.1. Cualquier zona IANA funciona igual. */
export const ZONAS_ES = [
  { id: 'Europe/Madrid', nombre: t('Península, Baleares, Ceuta y Melilla') },
  { id: 'Atlantic/Canary', nombre: t('Canarias') },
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
 * La banda admite frecuencias (ver leerBandaPapel); el modo se guarda como en ADIF (FT4 → MFSK/FT4)
 * y, si no hay RST en ninguna línea anterior, se pone el habitual del modo.
 */
export function pasarALimpio(lineas: LineaPapel[], op: OpcionesPapel): ResultadoPapel {
  if (!fechaValida(op.fecha)) throw new Error(t('Fecha no válida: ') + op.fecha);
  if (op.referencia === 'local' && !op.zona) throw new Error(t('Falta la zona horaria para hora local'));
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
    // Una banda mal escrita no se hereda: la línea siguiente sigue con la última buena.
    if (l.banda?.trim() && !leerBandaPapel(l.banda)) { errores.push({ linea: n, motivo: t('Banda o frecuencia desconocida: «{0}»', l.banda.trim()) }); return; }
    banda = l.banda?.trim() || banda;
    modo = l.modo?.trim() || modo;
    rstEnv = l.rstEnv?.trim() || rstEnv;
    rstRec = l.rstRec?.trim() || rstRec;
    const minutos = leerHora(l.hora);
    if (minutos === null) { errores.push({ linea: n, motivo: t('Hora no válida: «{0}»', l.hora) }); return; }
    if (!l.indicativo?.trim()) { errores.push({ linea: n, motivo: t('Falta el indicativo') }); return; }
    if (!banda || !modo) { errores.push({ linea: n, motivo: t('Falta la banda o el modo (no hay ninguno en líneas anteriores)') }); return; }
    const b = leerBandaPapel(banda);
    if (!b) { errores.push({ linea: n, motivo: t('Banda o frecuencia desconocida: «{0}»', banda) }); return; }
    if (!/^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(l.indicativo.trim().toUpperCase())) { errores.push({ linea: n, motivo: t('Indicativo no válido: «{0}»', l.indicativo.trim()) }); return; }
    if (anterior !== null && minutos < anterior) fecha = sumarDias(fecha, 1);
    anterior = minutos;
    const inicioUtc = op.referencia === 'utc'
      ? isoMinuto(Date.parse(`${fecha}T00:00:00Z`) + minutos * 60000)
      : localAUtc(fecha, minutos, op.zona as string);
    const m = normalizarModo(modo);
    const qso: Qso = {
      id: crypto.randomUUID(), logId: op.logId,
      indicativo: l.indicativo.trim().toUpperCase(), inicioUtc,
      banda: b.banda, modo: m.modo,
      rstEnv: rstEnv ?? rstPorDefecto(m),
      rstRec: rstRec ?? rstPorDefecto(m),
      origen: 'pasado-a-limpio',
      horaApuntada: `${fecha} ${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`,
      referencia: op.referencia,
    };
    if (m.submodo) qso.submodo = m.submodo;
    if (b.frecuenciaMhz !== undefined) qso.frecuenciaMhz = b.frecuenciaMhz;
    if (l.intercambioEnv?.trim()) qso.intercambioEnv = l.intercambioEnv.trim().toUpperCase();
    if (l.intercambioRec?.trim()) qso.intercambioRec = l.intercambioRec.trim().toUpperCase();
    if (l.notas?.trim()) qso.notas = l.notas.trim();
    qsos.push(qso);
  });
  return { qsos, errores };
}
