// Chirptenna Log — bandas y modos según ADIF 3.1.8.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

export interface Banda {
  /** Nombre ADIF, en minúsculas. */
  nombre: string;
  desdeMhz: number;
  hastaMhz: number;
  /** Lo que va en la columna de frecuencia de Cabrillo en VHF y superiores; null en HF (se usa la frecuencia en kHz). */
  cabrillo: string | null;
  /** Valor de CATEGORY-BAND en Cabrillo. */
  categoriaCabrillo: string;
}

/** Bandas de radioaficionado de la tabla Band de ADIF. */
export const BANDAS: readonly Banda[] = [
  { nombre: '2190m', desdeMhz: 0.1357, hastaMhz: 0.1378, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '630m', desdeMhz: 0.472, hastaMhz: 0.479, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '160m', desdeMhz: 1.8, hastaMhz: 2.0, cabrillo: null, categoriaCabrillo: '160M' },
  { nombre: '80m', desdeMhz: 3.5, hastaMhz: 4.0, cabrillo: null, categoriaCabrillo: '80M' },
  { nombre: '60m', desdeMhz: 5.06, hastaMhz: 5.45, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '40m', desdeMhz: 7.0, hastaMhz: 7.3, cabrillo: null, categoriaCabrillo: '40M' },
  { nombre: '30m', desdeMhz: 10.1, hastaMhz: 10.15, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '20m', desdeMhz: 14.0, hastaMhz: 14.35, cabrillo: null, categoriaCabrillo: '20M' },
  { nombre: '17m', desdeMhz: 18.068, hastaMhz: 18.168, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '15m', desdeMhz: 21.0, hastaMhz: 21.45, cabrillo: null, categoriaCabrillo: '15M' },
  { nombre: '12m', desdeMhz: 24.89, hastaMhz: 24.99, cabrillo: null, categoriaCabrillo: 'ALL' },
  { nombre: '10m', desdeMhz: 28.0, hastaMhz: 29.7, cabrillo: null, categoriaCabrillo: '10M' },
  { nombre: '6m', desdeMhz: 50, hastaMhz: 54, cabrillo: '50', categoriaCabrillo: '6M' },
  { nombre: '4m', desdeMhz: 70, hastaMhz: 71, cabrillo: '70', categoriaCabrillo: '4M' },
  { nombre: '2m', desdeMhz: 144, hastaMhz: 148, cabrillo: '144', categoriaCabrillo: '2M' },
  { nombre: '1.25m', desdeMhz: 222, hastaMhz: 225, cabrillo: '222', categoriaCabrillo: '222' },
  { nombre: '70cm', desdeMhz: 420, hastaMhz: 450, cabrillo: '432', categoriaCabrillo: '432' },
  { nombre: '33cm', desdeMhz: 902, hastaMhz: 928, cabrillo: '902', categoriaCabrillo: '902' },
  { nombre: '23cm', desdeMhz: 1240, hastaMhz: 1300, cabrillo: '1.2G', categoriaCabrillo: '1.2G' },
  { nombre: '13cm', desdeMhz: 2300, hastaMhz: 2450, cabrillo: '2.3G', categoriaCabrillo: '2.3G' },
];

export function bandaDeFrecuencia(mhz: number): string | null {
  if (!Number.isFinite(mhz)) return null;
  const b = BANDAS.find((b) => mhz >= b.desdeMhz && mhz <= b.hastaMhz);
  return b ? b.nombre : null;
}

export function datosBanda(nombre: string): Banda | undefined {
  const n = nombre.toLowerCase();
  return BANDAS.find((b) => b.nombre === n);
}

export type GrupoModo = 'fonia' | 'cw' | 'digital';

const FONIA = new Set(['SSB', 'AM', 'FM', 'DIGITALVOICE']);

/** Fonía (SSB, AM, FM), CW o digital (todo lo demás: FT8, MFSK, RTTY, PSK…). */
export function grupoModo(modo: string): GrupoModo {
  const m = modo.toUpperCase();
  if (FONIA.has(m)) return 'fonia';
  if (m === 'CW') return 'cw';
  return 'digital';
}

/** Submodo ADIF → su MODE. */
const SUBMODOS: Record<string, string> = {
  USB: 'SSB', LSB: 'SSB',
  FT4: 'MFSK', JS8: 'MFSK', Q65: 'MFSK', FST4: 'MFSK', FST4W: 'MFSK',
  PSK31: 'PSK', PSK63: 'PSK', PSK125: 'PSK', BPSK31: 'PSK', QPSK31: 'PSK',
  OLIVIA: 'OLIVIA',
};

/**
 * Convierte lo que escribe el usuario (o lo que trae un ADIF antiguo) a MODE y SUBMODE de ADIF:
 * USB → SSB/USB, FT4 → MFSK/FT4, PSK31 → PSK/PSK31. FT8 es un MODE propio en ADIF.
 */
export function normalizarModo(modo: string, submodo?: string): { modo: string; submodo?: string } {
  const m = modo.trim().toUpperCase();
  const s = submodo?.trim().toUpperCase() || undefined;
  if (!s && SUBMODOS[m] && SUBMODOS[m] !== m) return { modo: SUBMODOS[m], submodo: m };
  return s ? { modo: m, submodo: s } : { modo: m };
}

/** Columna de modo de una línea QSO de Cabrillo. */
export function modoCabrillo(modo: string): 'PH' | 'CW' | 'FM' | 'RY' | 'DG' {
  const m = modo.toUpperCase();
  if (m === 'FM') return 'FM';
  if (m === 'SSB' || m === 'AM' || m === 'DIGITALVOICE') return 'PH';
  if (m === 'CW') return 'CW';
  if (m === 'RTTY') return 'RY';
  return 'DG';
}
