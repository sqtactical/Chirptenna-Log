// Chirptenna Log web — selectores de banda y modo agrupados.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { GRUPOS_BANDA, MODOS_ELEGIBLES, TIPOS_MODO, datosBanda, type Banda, type ModoElegible } from '../../nucleo/src/bandas.ts';
import { h, poner } from './ui.ts';
import { t } from '../../nucleo/src/idioma.ts';

export interface Opcion { valor: string; texto: string; grupo: string }

/** Opciones de banda por grupo (LF/MF, HF, VHF…). */
export const opcionesBanda = (bandas: readonly Banda[]): Opcion[] => bandas.map((b) => ({ valor: b.nombre, texto: b.nombre, grupo: b.grupo }));
export const gruposBanda = (): string[] => [...GRUPOS_BANDA];
export const grupoDeBanda = (b: string): string => datosBanda(b)?.grupo ?? 'HF';

/** Opciones de modo por familia (Fonía, Voz digital, Digitales, CW). */
export const opcionesModo = (modos: readonly ModoElegible[]): Opcion[] =>
  modos.map((m) => ({ valor: m.nombre, texto: m.nombre, grupo: TIPOS_MODO.find((t) => t.tipo === m.tipo)!.nombre }));
export const gruposModo = (): string[] => TIPOS_MODO.map((t) => t.nombre);
export const grupoDeModo = (nombre: string): string => {
  const m = MODOS_ELEGIBLES.find((x) => x.nombre === nombre);
  return TIPOS_MODO.find((t) => t.tipo === m?.tipo)?.nombre ?? t('Digitales');
};

/** <option> agrupadas en <optgroup> para una lista desplegable. */
export function opcionesAgrupadas(grupos: string[], opciones: Opcion[]): HTMLElement[] {
  return grupos.filter((g) => opciones.some((o) => o.grupo === g))
    .map((g) => h('optgroup', { label: g }, opciones.filter((o) => o.grupo === g).map((o) => h('option', { value: o.valor }, o.texto))));
}

/**
 * Selector en dos pasos: arriba el grupo (pastillas) y debajo las opciones de ese grupo (segmentos).
 * Si solo hay un grupo no se enseñan las pastillas. Las opciones se enseñan siempre, aunque sea una,
 * salvo cuando esa única opción se llama como el grupo (CW).
 * Al cambiar de grupo se vuelve a la última opción usada en él.
 */
export function selectorDosPasos(etiqueta: string, grupos: string[], opciones: Opcion[], grupoDe: (valor: string) => string, alElegir: (valor: string) => void) {
  const recuerdo = new Map<string, string>();
  let actual = '';
  const filaGrupos = h('div', { class: 'pasos-grupo', role: 'group', 'aria-label': etiqueta + ': grupo' });
  const filaOpciones = h('div', { class: 'segmentos', role: 'group', 'aria-label': etiqueta });
  const el = h('div', { class: 'dos-pasos' }, filaGrupos, filaOpciones);

  function pintar(): void {
    // Un valor que no es del evento (llegado por la frecuencia) se enseña igual, marcado como fuera.
    const todas = opciones.some((o) => o.valor === actual) ? opciones : [...opciones, { valor: actual, texto: actual + ' (fuera)', grupo: grupoDe(actual) }];
    const conOpciones = grupos.filter((g) => todas.some((o) => o.grupo === g));
    const grupo = todas.find((o) => o.valor === actual)?.grupo ?? conOpciones[0];
    const delGrupo = todas.filter((o) => o.grupo === grupo);
    filaGrupos.hidden = conOpciones.length < 2;
    poner(filaGrupos, conOpciones.map((g) => {
      const unica = todas.filter((o) => o.grupo === g);
      return h('button', {
        type: 'button', 'aria-pressed': String(g === grupo),
        title: unica.length === 1 ? unica[0].texto : unica.map((o) => o.texto).join(' · '),
        onclick: () => { if (g !== grupo) alElegir(recuerdo.get(g) ?? unica[0].valor); },
      }, g);
    }));
    // La fila de abajo solo sobra si su única opción se llama igual que el grupo (CW).
    filaOpciones.hidden = delGrupo.length === 1 && delGrupo[0].texto === grupo;
    poner(filaOpciones, delGrupo.map((o) => h('button', { type: 'button', 'aria-pressed': String(o.valor === actual), onclick: () => alElegir(o.valor) }, o.texto)));
  }

  return {
    el,
    poner(valor: string): void {
      actual = valor;
      recuerdo.set(grupoDe(valor), valor);
      pintar();
    },
    enfocar(): void {
      const b = (!filaOpciones.hidden ? filaOpciones : filaGrupos).querySelector<HTMLElement>('[aria-pressed="true"]');
      b?.focus();
    },
  };
}
