// Chirptenna Log web — utilidades de interfaz sin framework.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { esEscritorio, guardarComo } from './escritorio.ts';
import { t } from '../../nucleo/src/idioma.ts';

export type Hijo = Node | string | number | null | undefined | false | Hijo[];
type Atributos = Record<string, unknown>;

/** Crea un elemento: h('button', { class: 'x', onclick: f, disabled: true }, 'Texto'). */
export function h<K extends keyof HTMLElementTagNameMap>(etiqueta: K, attrs: Atributos = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value' && 'value' in el) (el as HTMLInputElement).value = String(v);
    else if (k === 'checked' && 'checked' in el) (el as HTMLInputElement).checked = Boolean(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  anadir(el, hijos);
  return el;
}

function anadir(el: Node, hijos: Hijo[]): void {
  for (const c of hijos) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) anadir(el, c);
    else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
}

/** Sustituye el contenido de un elemento. */
export function poner(el: Element, ...hijos: Hijo[]): void {
  el.replaceChildren();
  anadir(el, hijos);
}

let temporizador: number | undefined;
/** Aviso flotante abajo, con un botón opcional (Deshacer). */
export function avisar(texto: string, boton?: { texto: string; accion: () => void }): void {
  const caja = document.getElementById('aviso') as HTMLElement;
  poner(caja, h('span', {}, texto), boton && h('button', { type: 'button', onclick: () => { caja.hidden = true; boton.accion(); } }, boton.texto));
  caja.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { caja.hidden = true; }, boton ? 8000 : 4000) as unknown as number;
}

/** Descarga un texto como archivo. En la versión de escritorio abre «Guardar como…». */
export function descargar(nombre: string, contenido: string, tipo: string): void {
  if (esEscritorio()) {
    guardarComo(nombre, contenido).then((ruta) => { if (ruta) avisar(t('✓ Guardado en {0}', ruta)); }, (e) => avisar(`✖ ${(e as Error).message ?? e}`));
    return;
  }
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombre });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Botones de opción: uno marcado (aria-pressed). */
export function grupoBotones<T extends string>(opciones: readonly { valor: T; texto: Hijo; titulo?: string; desactivado?: boolean }[], actual: T, alElegir: (v: T) => void, etiqueta: string): HTMLElement {
  return h('div', { class: 'grupo-botones', role: 'group', 'aria-label': etiqueta },
    opciones.map((o) => h('button', {
      type: 'button', class: 'opcion', 'aria-pressed': String(o.valor === actual), title: o.titulo,
      disabled: o.desactivado, onclick: () => alElegir(o.valor),
    }, o.texto)));
}

export function campo(etiqueta: string, control: HTMLElement, ayuda?: string): HTMLElement {
  const id = control.id || 'c' + Math.random().toString(36).slice(2, 8);
  control.id = id;
  return h('div', { class: 'campo' }, h('label', { for: id }, etiqueta), control, ayuda && h('small', {}, ayuda));
}

/** Iconos de trazo (24×24) usados en la interfaz. Texto fijo del programa, no del usuario. */
export const ICONOS = {
  casa: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  libro: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h7M8 11h7"/>',
  bandera: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  seguir: '<circle cx="12" cy="12" r="9"/><path d="M10 8l5 4-5 4z"/>',
  repetir: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  aviso: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  externo: '<path d="M7 17 17 7M9 7h8v8"/>',
  megafono: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  importar: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lapiz: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
} as const;
export function icono(nombre: keyof typeof ICONOS): SVGSVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[nombre]}</svg>`;
  return tpl.content.firstElementChild as SVGSVGElement;
}

export const ahoraUtc =(): string => new Date(Math.floor(Date.now() / 60000) * 60000).toISOString().replace(/\.\d{3}Z$/, 'Z');
export const uuid = (): string => crypto.randomUUID();
