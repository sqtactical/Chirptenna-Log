// Chirptenna Log web — primer arranque: indicativo, nombre, locator e idioma.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Perfil } from '../../nucleo/src/tipos.ts';
import { guardarPerfil } from './almacen.ts';
import { PROGRAMAS, PROGRAMAS_POR_DEFECTO, type ClavePrograma } from '../../nucleo/src/referencias.ts';
import { h, campo } from './ui.ts';

const INDICATIVO = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,4}[A-Z](\/[A-Z0-9]+)?$/;
const LOCATOR = /^[A-R]{2}[0-9]{2}([A-X]{2})?$/i;

export async function pantallaArranque(actual?: Perfil): Promise<HTMLElement> {
  const ind = h('input', { value: actual?.indicativo ?? '', autocomplete: 'off', spellcheck: 'false', required: true, class: 'mono grande', placeholder: 'EA5XXX' });
  const nombre = h('input', { value: actual?.nombre ?? '', autocomplete: 'name' });
  const loc = h('input', { value: actual?.locator ?? '', autocomplete: 'off', class: 'mono', placeholder: 'IM98', maxlength: '6' });
  const idioma = h('select', {}, h('option', { value: 'es' }, 'Español'), h('option', { value: 'en' }, 'English (pronto)'), h('option', { value: 'ca' }, 'Català (aviat)'));
  idioma.value = actual?.idioma ?? 'es';
  const conLocator = h('input', { type: 'checkbox', checked: !!actual?.opciones?.locatorCorresponsal });
  const elegidos = new Set<ClavePrograma>(actual?.opciones?.programas ?? PROGRAMAS_POR_DEFECTO);
  const casillaPrograma = (p: (typeof PROGRAMAS)[number]) => h('label', { class: 'casilla-caja' },
    h('input', { type: 'checkbox', checked: elegidos.has(p.clave), onchange: (e: Event) => { (e.target as HTMLInputElement).checked ? elegidos.add(p.clave) : elegidos.delete(p.clave); } }),
    h('span', {}, h('strong', {}, p.programa), ' ', h('small', { class: 'suave' }, p.nombre)));
  const error = h('p', { class: 'mensaje error', role: 'alert', hidden: true });
  ind.addEventListener('input', () => { ind.value = ind.value.toUpperCase().replace(/\s/g, ''); });

  const form = h('form', { class: 'tarjeta formulario estrecho', novalidate: true, onsubmit: async (e: Event) => {
    e.preventDefault();
    const i = ind.value.trim().toUpperCase();
    const l = loc.value.trim();
    if (!INDICATIVO.test(i)) { error.textContent = '✖ Ese indicativo no parece válido. Escríbelo sin espacios, por ejemplo EA5XXX.'; error.hidden = false; ind.focus(); return; }
    if (l && !LOCATOR.test(l)) { error.textContent = '✖ El locator tiene 4 o 6 caracteres, por ejemplo IM98 o IM98xx.'; error.hidden = false; loc.focus(); return; }
    const p: Perfil = { indicativo: i, idioma: idioma.value as Perfil['idioma'] };
    if (nombre.value.trim()) p.nombre = nombre.value.trim();
    const programas = PROGRAMAS.filter((x) => elegidos.has(x.clave)).map((x) => x.clave);
    const opciones = { ...actual?.opciones, locatorCorresponsal: conLocator.checked || undefined, programas: programas.join() === PROGRAMAS_POR_DEFECTO.join() ? undefined : programas };
    if (opciones.locatorCorresponsal || opciones.programas) p.opciones = JSON.parse(JSON.stringify(opciones));
    if (l) p.locator = l.slice(0, 2).toUpperCase() + l.slice(2, 4) + l.slice(4).toLowerCase();
    await guardarPerfil(p);
    location.hash = '#/';
  } },
    h('span', { class: 'antetitulo' }, actual ? 'Tu perfil' : 'Bienvenida'),
    h('h1', {}, actual ? 'Datos del operador' : 'Empecemos por tu indicativo'),
    h('p', { class: 'suave' }, 'Solo se pregunta una vez. Todo se guarda en este navegador: no hay cuentas ni servidor.'),
    campo('Indicativo', ind, 'Va a OPERATOR en el ADIF.'),
    campo('Nombre (opcional)', nombre, 'Solo sale en un Cabrillo si lo pides.'),
    campo('Locator (opcional)', loc),
    campo('Idioma', idioma, 'De momento solo está en español.'),
    actual && h('fieldset', { class: 'bloque opciones-perfil' }, h('legend', {}, 'Opciones'),
      h('label', { class: 'casilla-caja' }, conLocator, h('span', {}, h('strong', {}, 'Pedir el locator del corresponsal'), h('br'), h('small', { class: 'suave' }, 'Añade un campo Locator al apuntar un QSO y enseña la distancia y el rumbo desde tu locator. Va a GRIDSQUARE y DISTANCE en el ADIF.'))),
      h('div', { class: 'pila-peque' },
        h('strong', {}, 'Programas que activo'),
        h('small', { class: 'suave' }, 'Los que salen al crear una activación. Los demás siguen a mano en «Ver todos los programas».'),
        h('div', { class: 'rejilla-programas' }, PROGRAMAS.filter((x) => x.programa !== 'OTRO').map(casillaPrograma)))),
    error,
    h('div', { class: 'acciones' }, actual && h('a', { href: '#/' }, 'Cancelar'), h('button', { type: 'submit', class: 'principal' }, actual ? 'Guardar' : 'Empezar')),
    !actual && h('p', { class: 'suave nota' }, '¿Ya usabas Chirptenna Log en otro navegador? ', h('a', { href: '#/copias' }, 'Restaura una copia de seguridad'), '.'),
  );
  queueMicrotask(() => ind.focus());
  return form;
}
