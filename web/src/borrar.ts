// Chirptenna Log web — eliminar un concurso o activación con su log.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Es definitivo: se pide confirmación y se ofrece descargar antes un ADIF.

import type { Log, Perfil } from '../../nucleo/src/tipos.ts';
import { exportarAdi } from '../../nucleo/src/adif.ts';
import { borrarLog, qsosDeLog } from './almacen.ts';
import { h, poner, avisar, descargar } from './ui.ts';
import { nombreArchivo } from './exportar.ts';

/** Botón «Eliminar…» que se convierte en una confirmación en el sitio. */
export function botonEliminar(log: Log, perfil: Perfil, alEliminar: () => void, texto = 'Eliminar…'): HTMLElement {
  const caja = h('div', { class: 'eliminar' });
  const inicial = () => poner(caja, h('button', { type: 'button', class: 'peligro', onclick: preguntar }, texto));
  async function preguntar(): Promise<void> {
    const qsos = (await qsosDeLog(log.id)).filter((q) => !q.borrado);
    const si = h('button', { type: 'button', class: 'principal peligro-lleno', onclick: async () => {
      si.disabled = true;
      const n = await borrarLog(log.id);
      avisar(`«${log.nombre}» eliminado${n ? ` con ${n === 1 ? 'su QSO' : `sus ${n} QSOs`}` : ''}.`);
      alEliminar();
    } }, 'Sí, eliminar');
    poner(caja, h('div', { class: 'confirmar-borrado', role: 'alertdialog', 'aria-label': `Eliminar ${log.nombre}` },
      qsos.length
        ? h('span', {}, h('strong', {}, `¿Eliminar «${log.nombre}» y ${qsos.length === 1 ? 'su QSO' : `sus ${qsos.length} QSOs`}?`),
          ' No se puede deshacer. Si quieres conservarlos, descarga antes un ADIF.')
        : h('span', {}, h('strong', {}, `¿Eliminar «${log.nombre}»?`), ' No tiene QSOs. No se puede deshacer.'),
      h('span', { class: 'botones' },
        qsos.length > 0 && h('button', { type: 'button', onclick: () => { descargar(nombreArchivo(log) + '.adi', exportarAdi(log, perfil, qsos), 'text/plain;charset=us-ascii'); } }, 'Descargar ADIF'),
        h('button', { type: 'button', onclick: inicial }, 'No'),
        si)));
    si.focus();
  }
  inicial();
  return caja;
}
