// Chirptenna Log — modelo de datos del núcleo.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Todas las fechas y horas son cadenas ISO 8601 en UTC ("2026-09-12T17:14:00Z").

import type { ClavePrograma, Referencias } from './referencias.ts';
import type { ClaveConcurso } from './puntos.ts';

export type Idioma = 'es' | 'en' | 'ca';

export interface Perfil {
  indicativo: string;
  nombre?: string;
  locator?: string;
  idioma: Idioma;
  /** Opciones de pantalla. locatorCorresponsal: pedir el locator del otro y enseñar distancia y rumbo. */
  opciones?: { locatorCorresponsal?: boolean; /** Programas que se ofrecen al crear una activación (si no, POTA, SOTA y WWFF). */ programas?: ClavePrograma[] };
}

export type Intercambio = 'rst' | 'rst-serie' | 'rst-provincia' | 'rst-zona' | 'rst-otro';

/** Fórmula propia, para concursos que no están en la lista. */
export interface PuntosPropios {
  mismoPais: number;
  otroPais: number;
  otroContinente: number;
  mult: 'ninguno' | 'pais' | 'provincia' | 'prefijo' | 'zona' | 'intercambio';
  /** Los multiplicadores cuentan otra vez en cada banda. */
  porBanda: boolean;
}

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
  /** Un log de evento es un concurso (por defecto) o una activación (POTA, SOTA, WWFF, IOTA, diplomas…). */
  actividad?: 'concurso' | 'activacion';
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
  /** Lo que se envía siempre igual: la provincia, la zona, la potencia. Con número de serie no se usa. */
  intercambioEnviado?: string;
  /** Cómo se puntúa: un concurso de la lista o una fórmula propia. Sin esto se cuentan QSOs. */
  puntuacion?: { concurso: ClaveConcurso; propio?: PuntosPropios };
  cabeceraCabrillo?: CabeceraCabrillo;
  /** Referencias propias de una activación (los programas elegidos): MY_POTA_REF, MY_SOTA_REF, MY_WWFF_REF, MY_IOTA y, para los diplomas, MY_SIG/MY_SIG_INFO. */
  referencias?: Referencias;
  /** Diploma que va en MY_SIG al exportar, si la activación tiene varios (el ADIF solo admite uno). */
  sigAdif?: ClavePrograma;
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
  /** Locator del corresponsal (GRIDSQUARE). */
  locator?: string;
  /** Referencias del corresponsal: POTA_REF (una o varias, separadas por comas), SOTA_REF, WWFF_REF e IOTA. */
  refPota?: string;
  refSota?: string;
  refWwff?: string;
  refIota?: string;
  /** Diploma del corresponsal sin campo propio (SIG/SIG_INFO): «DME» y «46250». */
  sig?: string;
  sigInfo?: string;
  /** LoTW: fecha (AAAA-MM-DD) en que se subió y en que llegó la confirmación. LOTW_QSL_SENT/RCVD en ADIF. */
  lotw?: { subido?: string; confirmado?: string };
  /** QRZ Logbook: fechas de subida y confirmación, y el logid que da QRZ al subirlo. */
  qrz?: { subido?: string; confirmado?: string; logid?: string };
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
