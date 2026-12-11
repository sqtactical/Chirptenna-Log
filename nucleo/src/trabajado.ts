// Chirptenna Log — «trabajado antes» por banda y modo, para la ficha del diario.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Para el indicativo que se está escribiendo, una tabla banda × familia de modo que dice en qué
// casillas ya se ha trabajado esa estación y en cuáles solo su país. Así se ve de un vistazo si el
// QSO que vas a hacer es nuevo para esa banda o ese modo.

import type { Qso } from './tipos.ts';
import { BANDAS, TIPOS_MODO, type ModoElegible } from './bandas.ts';
import { claveIndicativo } from './indicativos.ts';
import { tipoDeModo } from './resumen.ts';

type Tipo = ModoElegible['tipo'];

export interface Celda { indicativo: number; pais: number }

export interface Trabajado {
  /** Columnas: 160 m y las bandas HF siempre, y las demás si tienen QSOs o son la banda elegida. */
  bandas: string[];
  /** Filas: Fonía, Digitales y CW siempre; Voz digital solo si tiene QSOs o es el modo elegido. */
  tipos: { tipo: Tipo; nombre: string }[];
  celda(banda: string, tipo: Tipo): Celda;
  /** QSOs con la estación (EA5XXX y EA5XXX/P cuentan como la misma) y con su país. */
  totalIndicativo: number;
  totalPais: number;
}

export interface Busqueda {
  indicativo: string;
  /** País por número DXCC si se conoce; si no, por nombre. */
  dxcc?: number;
  pais?: string;
  /** Banda y familia de modo elegidas ahora, para que su fila y su columna salgan siempre. */
  banda?: string;
  tipo?: Tipo;
}

export function trabajadoAntes(qsos: readonly Qso[], b: Busqueda): Trabajado {
  const clave = claveIndicativo(b.indicativo);
  const mismoPais = (q: Qso) => (b.dxcc && q.dxcc ? q.dxcc === b.dxcc : !!b.pais && q.pais === b.pais);
  const celdas = new Map<string, Celda>();
  let totalIndicativo = 0;
  let totalPais = 0;
  for (const q of qsos) {
    if (q.borrado) continue;
    const esIndicativo = !!clave && claveIndicativo(q.indicativo) === clave;
    const esPais = mismoPais(q);
    if (!esIndicativo && !esPais) continue;
    const k = q.banda + '|' + tipoDeModo(q);
    const c = celdas.get(k) ?? { indicativo: 0, pais: 0 };
    if (esIndicativo) { c.indicativo++; totalIndicativo++; }
    if (esPais || esIndicativo) { c.pais++; totalPais++; }
    celdas.set(k, c);
  }
  const usadas = new Set([...celdas.keys()].map((k) => k.split('|')[0]));
  const tiposUsados = new Set([...celdas.keys()].map((k) => k.split('|')[1]));
  const bandas = BANDAS.filter((x) => (x.grupo === 'HF' && x.region1) || x.nombre === '160m' || usadas.has(x.nombre) || x.nombre === b.banda).map((x) => x.nombre);
  // Una banda rara que no esté en la tabla (importada) va al final.
  for (const u of usadas) if (!bandas.includes(u)) bandas.push(u);
  const tipos = TIPOS_MODO.filter((t) => t.tipo !== 'Voz digital' || tiposUsados.has(t.tipo) || b.tipo === t.tipo);
  return {
    bandas, tipos, totalIndicativo, totalPais,
    celda: (banda, tipo) => celdas.get(banda + '|' + tipo) ?? { indicativo: 0, pais: 0 },
  };
}
