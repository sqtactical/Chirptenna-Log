// Chirptenna Log web — aviso de otra pestaña abierta.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Con la app abierta en dos pestañas (o en la app instalada y una pestaña), cada una cuenta los
// números de serie con lo que cargó al abrirse y no ve lo que guarda la otra. La primera pestaña se
// queda con un bloqueo del navegador (Web Locks) mientras está abierta; las demás avisan. Cuando la
// primera se cierra, la siguiente toma el bloqueo y quita el aviso.

import { h, avisar } from './ui.ts';
import { t } from '../../nucleo/src/idioma.ts';

const BLOQUEO = 'chirptenna-log-pestana';
const quedarse = () => new Promise<void>(() => { /* se mantiene mientras viva la pestaña */ });

let aviso: HTMLElement | null = null;

function mostrarAviso(): void {
  if (aviso) return;
  aviso = h('div', { class: 'aviso-pestana', role: 'alert' },
    h('span', {}, h('strong', {}, t('Chirptenna Log ya está abierto en otra pestaña o ventana. ')),
      t('Usa solo una: cada pestaña no ve lo que guarda la otra y, en un concurso, los números de serie se pueden repetir.')),
    h('button', { type: 'button', onclick: () => { aviso?.remove(); } }, t('Entendido')));
  document.body.prepend(aviso);
}

function quitarAviso(): void {
  if (!aviso) return;
  aviso.remove();
  aviso = null;
  avisar(t('La otra pestaña se ha cerrado. Si guardaste QSOs en ella, recarga esta para verlos.'), { texto: t('Recargar'), accion: () => location.reload() });
}

export function vigilarPestanas(): void {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks) return;
  void locks.request(BLOQUEO, { ifAvailable: true }, (lock) => {
    if (lock) return quedarse();
    mostrarAviso();
    // Se pone a la cola: cuando la otra pestaña se cierre, esta pasa a ser la principal.
    void locks.request(BLOQUEO, () => { quitarAviso(); return quedarse(); });
    return undefined;
  });
}
