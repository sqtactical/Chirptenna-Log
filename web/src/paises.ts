// Chirptenna Log web — panel «Países trabajados»: lista por continente o mapamundi, coloreados por QSOs.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Cada país sale en el punto central que trae cty.csv. El color va por tramos (1, 2–3, 4–7, 8–15, 16 o más)
// y en el mapa el círculo también crece con los QSOs. Vista, tamaño y si está oculto se recuerdan.

import type { Qso } from '../../nucleo/src/tipos.ts';
import type { Entidad } from '../../nucleo/src/indicativos.ts';
import type { Datos } from './datos.ts';
import { CONTINENTES } from './mapa.ts';
import { h, poner } from './ui.ts';
import { t } from '../../nucleo/src/idioma.ts';

const NS = 'http://www.w3.org/2000/svg';
const CONTINENTE: Record<string, string> = { EU: t('Europa'), NA: t('Norteamérica'), SA: t('Sudamérica'), AS: t('Asia'), AF: t('África'), OC: t('Oceanía'), AN: t('Antártida') };
const TRAMOS = [{ desde: 16, texto: t('16 o más') }, { desde: 8, texto: '8–15' }, { desde: 4, texto: '4–7' }, { desde: 2, texto: '2–3' }, { desde: 1, texto: '1' }];
/** Tramo de color: 1 (un QSO) a 5 (16 o más). */
const tramo = (n: number) => 5 - TRAMOS.findIndex((tr) => n >= tr.desde);
/** Zona ampliada: Europa, de 12° O a 32° E y de 64° N a 34° N. */
const ZOOM = { x: 168, y: 16, ancho: 44, alto: 30 };

interface Pais { entidad: Entidad; n: number }
type Vista = 'lista' | 'mapa';

function leerPreferencias(): { vista: Vista; oculto: boolean; grande: boolean } {
  try { return { vista: 'lista', oculto: false, grande: false, ...JSON.parse(localStorage.getItem('chirptenna-paises') ?? '{}') }; }
  catch { return { vista: 'lista', oculto: false, grande: false }; }
}

function svg<K extends keyof SVGElementTagNameMap>(etiqueta: K, attrs: Record<string, string | number>, ...hijos: (SVGElement | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, etiqueta);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of hijos) el.append(c);
  return el;
}

export function panelPaises(datos: Datos) {
  const pref = leerPreferencias();
  const guardar = () => { try { localStorage.setItem('chirptenna-paises', JSON.stringify(pref)); } catch { /* sin almacenamiento */ } };
  // Entidades por número DXCC y por nombre, para los QSOs importados que solo traen uno de los dos.
  const porDxcc = new Map<number, Entidad>(), porNombre = new Map<string, Entidad>();
  for (const e of datos.cty.entidades) { if (e.wae) continue; if (e.dxcc) porDxcc.set(e.dxcc, e); porNombre.set(e.nombre, e); }

  const resumen = h('span', { class: 'suave' });
  const botones = h('span', { class: 'botones-paises' });
  const cuerpo = h('div', { id: 'cuerpo-paises' });
  const el = h('section', { class: 'tarjeta panel-paises', 'aria-labelledby': 'h-paises' },
    h('header', {}, h('h2', { id: 'h-paises' }, t('Países trabajados')), resumen, botones), cuerpo);
  let paises: Pais[] = [];

  function pintar(): void {
    const total = paises.reduce((s, p) => s + p.n, 0);
    resumen.textContent = `${paises.length} ${paises.length === 1 ? t('país') : t('países')} · ${total} ${total === 1 ? 'QSO' : 'QSOs'}`;
    const cambiar = (f: () => void) => () => { f(); guardar(); pintar(); };
    poner(botones,
      !pref.oculto && h('span', { class: 'segmentos', role: 'group', 'aria-label': t('Vista') },
        (['lista', 'mapa'] as const).map((v) => h('button', { type: 'button', 'aria-pressed': String(pref.vista === v), onclick: cambiar(() => { pref.vista = v; }) }, v === 'lista' ? t('Lista') : t('Mapa')))),
      !pref.oculto && pref.vista === 'lista' && h('button', { type: 'button', onclick: cambiar(() => { pref.grande = !pref.grande; }) }, pref.grande ? t('Reducir') : t('Ampliar')),
      h('button', { type: 'button', 'aria-expanded': String(!pref.oculto), 'aria-controls': 'cuerpo-paises', onclick: cambiar(() => { pref.oculto = !pref.oculto; }) }, pref.oculto ? t('Mostrar') : t('Ocultar')));
    cuerpo.hidden = pref.oculto;
    if (pref.oculto) return;
    if (!paises.length) { poner(cuerpo, h('p', { class: 'suave vacio-paises' }, t('Aún no hay países: aparecerán al guardar QSOs.'))); return; }
    poner(cuerpo, pref.vista === 'mapa' ? mapa() : lista());
  }

  function lista(): HTMLElement {
    const grupos = Object.entries(CONTINENTE).map(([c, nombre]) => ({ nombre, paises: paises.filter((p) => p.entidad.continente === c) })).filter((g) => g.paises.length)
      .sort((a, b) => b.paises.reduce((s, p) => s + p.n, 0) - a.paises.reduce((s, p) => s + p.n, 0));
    return h('div', { class: 'lista-paises' + (pref.grande ? ' grande' : '') }, grupos.map((g) => h('div', { class: 'fila-continente' },
      h('span', { class: 'nombre-continente' }, g.nombre),
      h('div', { class: 'baldosas' }, g.paises.map((p) => {
        const tip = `${p.entidad.nombre} · ${p.n} ${p.n === 1 ? 'QSO' : 'QSOs'}`;
        return h('span', { class: `baldosa calor-${tramo(p.n)}`, title: tip, 'aria-label': tip },
          h('span', { class: 'cifra-baldosa' }, h('span', {}, p.entidad.prefijo), h('span', {}, p.n)),
          pref.grande && h('span', { class: 'nombre-baldosa' }, p.entidad.nombre));
      })))));
  }

  function mapa(): HTMLElement {
    const conPunto = paises.filter((p) => p.entidad.lat !== undefined && p.entidad.lon !== undefined);
    const circulos = (escala: number) => conPunto.slice().sort((a, b) => b.n - a.n).map((p) => svg('circle', {
      cx: (180 + p.entidad.lon!).toFixed(1), cy: (80 - p.entidad.lat!).toFixed(1),
      r: ((1.3 + 0.43 * Math.sqrt(p.n)) * escala).toFixed(2), class: `calor-${tramo(p.n)}`, 'stroke-width': (0.35 * escala).toFixed(2),
    }, svg('title', {}, `${p.entidad.nombre} (${p.entidad.prefijo}) · ${p.n} ${p.n === 1 ? 'QSO' : 'QSOs'}`)));
    const tierra = () => svg('path', { d: CONTINENTES, class: 'tierra', 'stroke-width': 0.15, 'stroke-linejoin': 'round' });
    const europa = conPunto.filter((p) => p.entidad.continente === 'EU').length;
    const mundo = svg('svg', { viewBox: '0 0 360 140', role: 'img', 'aria-label': t('Mapamundi de QSOs por país: {0} países, {1} en Europa', paises.length, europa) },
      tierra(), svg('rect', { x: ZOOM.x, y: ZOOM.y, width: ZOOM.ancho, height: ZOOM.alto, class: 'recuadro-zoom', 'stroke-width': 0.4, 'stroke-dasharray': '1.5 1' }), ...circulos(1));
    const zoom = svg('svg', { viewBox: `${ZOOM.x} ${ZOOM.y} ${ZOOM.ancho} ${ZOOM.alto}`, role: 'img', 'aria-label': t('Europa ampliada: {0} países', europa) }, tierra(), ...circulos(0.45));
    return h('div', { class: 'mapa-paises' },
      h('div', { class: 'mapas' },
        h('figure', { class: 'mapa-mundo' }, mundo, h('figcaption', {}, t('Mapamundi · el recuadro discontinuo es la zona ampliada'))),
        h('figure', { class: 'mapa-zoom' }, zoom, h('figcaption', {}, t('Europa ampliada')))),
      h('div', { class: 'leyenda-calor' }, h('span', {}, t('QSOs:')),
        TRAMOS.slice().reverse().map((tr, i) => [h('span', { class: `punto-calor calor-${i + 1}`, 'aria-hidden': 'true' }), h('span', {}, tr.texto)]),
        h('span', { class: 'suave' }, t('El círculo también crece con los QSOs. Pasa el ratón para ver el país.'))),
      conPunto.length < paises.length && h('p', { class: 'suave' }, t('{0} países sin coordenadas no salen en el mapa.', paises.length - conPunto.length)));
  }

  return {
    el,
    /** Vuelve a contar los países con los QSOs del log. */
    actualizar(qsos: readonly Qso[]): void {
      const cuenta = new Map<Entidad, number>();
      for (const q of qsos) {
        if (q.borrado) continue;
        const e = (q.dxcc && porDxcc.get(q.dxcc)) || (q.pais && porNombre.get(q.pais));
        if (e) cuenta.set(e, (cuenta.get(e) ?? 0) + 1);
      }
      paises = [...cuenta].map(([entidad, n]) => ({ entidad, n })).sort((a, b) => b.n - a.n || a.entidad.nombre.localeCompare(b.entidad.nombre));
      pintar();
    },
  };
}
