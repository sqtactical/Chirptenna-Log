import { t } from './idioma.ts';
// Chirptenna Log — bandas y modos según ADIF 3.1.8.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Grupos del selector de bandas, por rango de frecuencia. */
export type GrupoBanda = 'LF/MF' | 'HF' | 'VHF' | 'UHF' | 'SHF';
export const GRUPOS_BANDA: readonly GrupoBanda[] = ['LF/MF', 'HF', 'VHF', 'UHF', 'SHF'];

export interface Banda {
  /** Nombre ADIF, en minúsculas. */
  nombre: string;
  desdeMhz: number;
  hastaMhz: number;
  grupo: GrupoBanda;
  /** Banda WARC (30m, 17m, 12m): no se permite en concursos. */
  warc: boolean;
  /** Se puede elegir en un concurso. No: las WARC y 60m. */
  concurso: boolean;
  /** Asignada a radioaficionados en la Región 1 de la IARU (Europa y África). 1.25m y 33cm son solo de la Región 2. */
  region1: boolean;
  /** Lo que va en la columna de frecuencia de Cabrillo en VHF y superiores; null en HF (se usa la frecuencia en kHz). */
  cabrillo: string | null;
  /** Valor de CATEGORY-BAND en Cabrillo. */
  categoriaCabrillo: string;
}

type Fila = [nombre: string, desde: number, hasta: number, grupo: GrupoBanda, cabrillo: string | null, categoria: string, opciones?: { warc?: boolean; concurso?: boolean; region1?: boolean }];

/** Bandas de radioaficionado de la tabla Band de ADIF 3.1.8, de LF a SHF. */
const FILAS: Fila[] = [
  ['2190m', 0.1357, 0.1378, 'LF/MF', null, 'ALL'],
  ['630m', 0.472, 0.479, 'LF/MF', null, 'ALL'],
  ['160m', 1.8, 2.0, 'LF/MF', null, '160M'],
  ['80m', 3.5, 4.0, 'HF', null, '80M'],
  ['60m', 5.06, 5.45, 'HF', null, 'ALL', { concurso: false }],
  ['40m', 7.0, 7.3, 'HF', null, '40M'],
  ['30m', 10.1, 10.15, 'HF', null, 'ALL', { warc: true, concurso: false }],
  ['20m', 14.0, 14.35, 'HF', null, '20M'],
  ['17m', 18.068, 18.168, 'HF', null, 'ALL', { warc: true, concurso: false }],
  ['15m', 21.0, 21.45, 'HF', null, '15M'],
  ['12m', 24.89, 24.99, 'HF', null, 'ALL', { warc: true, concurso: false }],
  ['10m', 28.0, 29.7, 'HF', null, '10M'],
  ['6m', 50, 54, 'VHF', '50', '6M'],
  ['4m', 70, 71, 'VHF', '70', '4M'],
  ['2m', 144, 148, 'VHF', '144', '2M'],
  ['1.25m', 222, 225, 'VHF', '222', '222', { region1: false }],
  ['70cm', 420, 450, 'UHF', '432', '432'],
  ['33cm', 902, 928, 'UHF', '902', '902', { region1: false }],
  ['23cm', 1240, 1300, 'UHF', '1.2G', '1.2G'],
  ['13cm', 2300, 2450, 'UHF', '2.3G', '2.3G'],
  ['9cm', 3300, 3500, 'SHF', '3.4G', '3.4G'],
  ['6cm', 5650, 5925, 'SHF', '5.7G', '5.7G'],
  ['3cm', 10000, 10500, 'SHF', '10G', '10G'],
  ['1.25cm', 24000, 24250, 'SHF', '24G', '24G'],
];

export const BANDAS: readonly Banda[] = FILAS.map(([nombre, desdeMhz, hastaMhz, grupo, cabrillo, categoriaCabrillo, o = {}]) => ({
  nombre, desdeMhz, hastaMhz, grupo, cabrillo, categoriaCabrillo,
  warc: o.warc ?? false, concurso: o.concurso ?? true, region1: o.region1 ?? true,
}));

/**
 * Bandas que se ofrecen al elegir, en orden de frecuencia. En un concurso no salen las WARC
 * ni 60m. Por defecto solo las de la Región 1.
 */
export function bandasElegibles(tipo: 'diario' | 'concurso', grupo?: GrupoBanda, op: { region1?: boolean } = {}): Banda[] {
  const r1 = op.region1 ?? true;
  return BANDAS.filter((b) => (!grupo || b.grupo === grupo) && (tipo === 'diario' || b.concurso) && (!r1 || b.region1));
}

/** ¿Se puede usar esta banda en un log de este tipo? (Para avisar al teclear o importar.) */
export function bandaPermitida(tipo: 'diario' | 'concurso', banda: string): boolean {
  const b = datosBanda(banda);
  return !!b && (tipo === 'diario' || b.concurso);
}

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

/** Un botón del selector de modos y cómo se guarda en ADIF. */
export interface ModoElegible {
  /** Lo que se ve en el botón. */
  nombre: string;
  tipo: 'Digital' | 'Telegrafía' | 'Fonía' | 'Voz digital';
  modo: string;
  submodo?: string;
}

/** Familias de modos en el orden en que se enseñan, con el nombre que ve el usuario. */
export const TIPOS_MODO: readonly { tipo: ModoElegible['tipo']; nombre: string }[] = [
  { tipo: 'Fonía', nombre: t('Fonía') },
  { tipo: 'Voz digital', nombre: t('Voz digital') },
  { tipo: 'Digital', nombre: t('Digitales') },
  { tipo: 'Telegrafía', nombre: 'CW' },
];

/**
 * Modos del selector, por familia. P25 y NXDN no tienen submodo en ADIF 3.1.8: se guardan como
 * DIGITALVOICE y el nombre va en APP_CHIRPTENNA_SUBMODE para no perderlo.
 */
export const MODOS_ELEGIBLES: readonly ModoElegible[] = [
  { nombre: 'SSB', tipo: 'Fonía', modo: 'SSB' },
  { nombre: 'AM', tipo: 'Fonía', modo: 'AM' },
  { nombre: 'FM', tipo: 'Fonía', modo: 'FM' },
  { nombre: 'DMR', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'DMR' },
  { nombre: 'C4FM', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'C4FM' },
  { nombre: 'D-STAR', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'DSTAR' },
  { nombre: 'FreeDV', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'FREEDV' },
  { nombre: 'M17', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'M17' },
  { nombre: 'P25', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'P25' },
  { nombre: 'NXDN', tipo: 'Voz digital', modo: 'DIGITALVOICE', submodo: 'NXDN' },
  { nombre: 'FT8', tipo: 'Digital', modo: 'FT8' },
  { nombre: 'FT4', tipo: 'Digital', modo: 'MFSK', submodo: 'FT4' },
  { nombre: 'RTTY', tipo: 'Digital', modo: 'RTTY' },
  { nombre: 'PSK31', tipo: 'Digital', modo: 'PSK', submodo: 'PSK31' },
  { nombre: 'PSK63', tipo: 'Digital', modo: 'PSK', submodo: 'PSK63' },
  { nombre: 'JS8', tipo: 'Digital', modo: 'MFSK', submodo: 'JS8' },
  { nombre: 'SSTV', tipo: 'Digital', modo: 'SSTV' },
  { nombre: 'CW', tipo: 'Telegrafía', modo: 'CW' },
];

/** Control habitual para cada modo: 59 en fonía, 599 en CW, RTTY y PSK, 595 en SSTV, -10 dB en FT8, FT4 y JS8. */
export function rstPorDefecto(m: Pick<ModoElegible, 'modo'>): string {
  const x = m.modo.toUpperCase();
  if (x === 'FT8' || x === 'MFSK') return '-10';
  if (x === 'SSTV') return '595';
  if (x === 'CW' || x === 'RTTY' || x === 'PSK') return '599';
  return '59';
}

/** Submodos de DIGITALVOICE que define ADIF 3.1.8. Los demás (P25, NXDN) van en un campo propio. */
export const SUBMODOS_VOZ_ADIF = new Set(['C4FM', 'DMR', 'DSTAR', 'FREEDV', 'M17']);

/** Nombre corto para mostrar un QSO: FT4 en vez de MFSK, D-STAR en vez de DIGITALVOICE. */
export function nombreModo(modo: string, submodo?: string): string {
  const e = MODOS_ELEGIBLES.find((m) => m.modo === modo.toUpperCase() && (m.submodo ?? '') === (submodo?.toUpperCase() ?? ''));
  if (e) return e.nombre;
  return modo.toUpperCase() === 'SSB' || !submodo ? modo.toUpperCase() : submodo.toUpperCase();
}

/** Submodo ADIF → su MODE. */
const SUBMODOS: Record<string, string> = {
  USB: 'SSB', LSB: 'SSB',
  DMR: 'DIGITALVOICE', C4FM: 'DIGITALVOICE', DSTAR: 'DIGITALVOICE', 'D-STAR': 'DIGITALVOICE',
  P25: 'DIGITALVOICE', NXDN: 'DIGITALVOICE', FREEDV: 'DIGITALVOICE', M17: 'DIGITALVOICE',
  FT4: 'MFSK', JS8: 'MFSK', Q65: 'MFSK', FST4: 'MFSK', FST4W: 'MFSK',
  PSK31: 'PSK', PSK63: 'PSK', PSK125: 'PSK', BPSK31: 'PSK', QPSK31: 'PSK',
  OLIVIA: 'OLIVIA',
};

/**
 * Convierte lo que escribe el usuario (o lo que trae un ADIF antiguo) a MODE y SUBMODE de ADIF:
 * USB → SSB/USB, FT4 → MFSK/FT4, PSK31 → PSK/PSK31. FT8 es un MODE propio en ADIF.
 */
export function normalizarModo(modo: string, submodo?: string): { modo: string; submodo?: string } {
  const limpio = (x: string) => x.trim().toUpperCase().replace(/^D-STAR$/, 'DSTAR');
  const m = limpio(modo);
  const s = submodo ? limpio(submodo) || undefined : undefined;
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
