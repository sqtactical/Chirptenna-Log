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
import { t } from '../../nucleo/src/idioma.ts';

/** Botón «Eliminar…» que se convierte en una confirmación en el sitio. */
export function botonEliminar(log: Log, perfil: Perfil, alEliminar: () => void, texto = t('Eliminar…')): HTMLElement {
  const caja = h('div', { class: 'eliminar' });
  const inicial = () => poner(caja, h('button', { type: 'button', class: 'peligro', onclick: preguntar }, texto));
  async function preguntar(): Promise<void> {
    const qsos = (await qsosDeLog(log.id)).filter((q) => !q.borrado);
    const si = h('button', { type: 'button', class: 'principal peligro-lleno', onclick: async () => {
      si.disabled = true;
      const n = await borrarLog(log.id);
      avisar(t('«{0}» eliminado{1}.', log.nombre, n ? t(' con {0}', n === 1 ? t('su QSO') : t('sus {0} QSOs', n)) : ''));
      alEliminar();
    } }, t('Sí, eliminar'));
    poner(caja, h('div', { class: 'confirmar-borrado', role: 'alertdialog', 'aria-label': t('Eliminar {0}', log.nombre) },
      qsos.length
        ? h('span', {}, h('strong', {}, t('¿Eliminar «{0}» y {1}?', log.nombre, qsos.length === 1 ? t('su QSO') : t('sus {0} QSOs', qsos.length))),
          t(' No se puede deshacer. Si quieres conservarlos, descarga antes un ADIF.'))
        : h('span', {}, h('strong', {}, t('¿Eliminar «{0}»?', log.nombre)), t(' No tiene QSOs. No se puede deshacer.')),
      h('span', { class: 'botones' },
        qsos.length > 0 && h('button', { type: 'button', onclick: () => { descargar(nombreArchivo(log) + '.adi', exportarAdi(log, perfil, qsos), 'application/octet-stream'); } }, t('Descargar ADIF')),
        h('button', { type: 'button', onclick: inicial }, 'No'),
        si)));
    si.focus();
  }
  inicial();
  return caja;
}
