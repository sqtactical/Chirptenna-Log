// Chirptenna Log web — utilidades de interfaz sin framework.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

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

/** Descarga un texto como archivo. */
export function descargar(nombre: string, contenido: string, tipo: string): void {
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

export const ahoraUtc = (): string => new Date(Math.floor(Date.now() / 60000) * 60000).toISOString().replace(/\.\d{3}Z$/, 'Z');
export const uuid = (): string => crypto.randomUUID();
