// Chirptenna Log web — tablas que van con el programa: cty.csv, especiales y rareza.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { leerCtyCsv, type TablaCty, type DatosEspeciales, type DatosRareza } from '../../nucleo/src/indicativos.ts';

export interface Datos { cty: TablaCty; especiales: DatosEspeciales; rareza: DatosRareza }

let datos: Promise<Datos> | null = null;

export function cargarDatos(): Promise<Datos> {
  datos ??= (async () => {
    const [cty, especiales, rareza] = await Promise.all([
      fetch('datos/cty.csv').then((r) => r.text()),
      fetch('datos/especiales.json').then((r) => r.json()),
      fetch('datos/rareza.json').then((r) => r.json()),
    ]);
    return { cty: leerCtyCsv(cty), especiales, rareza };
  })();
  return datos;
}
