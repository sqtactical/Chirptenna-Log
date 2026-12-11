// Chirptenna Log — modelo de datos del núcleo.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Todas las fechas y horas son cadenas ISO 8601 en UTC ("2026-09-12T17:14:00Z").

export type Idioma = 'es' | 'en' | 'ca';

export interface Perfil {
  indicativo: string;
  nombre?: string;
  locator?: string;
  idioma: Idioma;
}

export type Intercambio = 'rst' | 'rst-serie' | 'rst-provincia';

/** Cómo se comparan banda, modo y día para decidir si un QSO es repetido. */
export interface ReglaRepetidos {
  banda: boolean;
  /** 'no': cualquier modo cuenta igual; 'exacto': SSB y FM son distintos; 'grupo': fonía, CW y digital. */
  modo: 'no' | 'exacto' | 'grupo';
  /** 'no': todo el concurso; 'utc' o 'local': un QSO nuevo por día, cambiando a las 00:00 de esa referencia. */
  dia: 'no' | 'utc' | 'local';
  /** Zona IANA para dia = 'local'. */
  zona?: string;
  /** Qué hacer con un repetido. */
  accion: 'avisar' | 'bloquear' | 'guardar';
}

export interface CabeceraCabrillo {
  contest?: string;
  categoryPower?: 'QRP' | 'LOW' | 'HIGH';
  categoryStation?: 'FIXED' | 'PORTABLE' | 'MOBILE';
  name?: string;
  email?: string;
  soapbox?: string;
}

export interface Log {
  id: string;
  tipo: 'diario' | 'concurso';
  nombre: string;
  indicativoEstacion: string;
  inicio?: string;
  fin?: string;
  locator?: string;
  club?: string;
  bandas?: string[];
  modos?: string[];
  reglaRepetidos?: ReglaRepetidos;
  intercambio?: Intercambio;
  cabeceraCabrillo?: CabeceraCabrillo;
  estado: 'abierto' | 'cerrado';
}

export type Origen = 'tecleado' | 'importado' | 'pasado-a-limpio';

export interface Qso {
  id: string;
  logId: string;
  /** Tal como se escribió, con prefijo y sufijo: DE/EA4XYZ, EA5XXX/P. */
  indicativo: string;
  /** ISO 8601 UTC. Precisión de minuto, o de segundo si viene importado. */
  inicioUtc: string;
  /** Banda ADIF en minúsculas: "40m", "2m", "70cm". */
  banda: string;
  frecuenciaMhz?: number;
  /** Modo ADIF: SSB, CW, FM, FT8, MFSK, RTTY… */
  modo: string;
  submodo?: string;
  rstEnv: string;
  rstRec: string;
  intercambioEnv?: string;
  intercambioRec?: string;
  dxcc?: number;
  pais?: string;
  zonaCq?: number;
  notas?: string;
  repetido?: boolean;
  origen: Origen;
  horaApuntada?: string;
  referencia?: 'local' | 'utc';
  /** Campos ADIF que el núcleo no usa; vuelven a salir al exportar. Nombre en mayúsculas → valor. */
  camposExtra?: Record<string, string>;
  creado?: string;
  modificado?: string;
  borrado?: string;
}
