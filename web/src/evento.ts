// Chirptenna Log web — configurar un concurso o activación.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, ReglaRepetidos, Intercambio } from '../../nucleo/src/tipos.ts';
import { BANDAS, GRUPOS_BANDA, MODOS_ELEGIBLES, bandasElegibles, type GrupoBanda } from '../../nucleo/src/bandas.ts';
import { PLANTILLAS } from '../../nucleo/src/repetidos.ts';
import { leerLog, guardarLog, guardarUltimoLog } from './almacen.ts';
import { h, poner, campo, grupoBotones, uuid } from './ui.ts';

const NOMBRES_PLANTILLA: Record<string, string> = {
  'banda-modo-dia': '1 por banda, modo y día', 'banda-modo': '1 por banda y modo', 'dia': '1 al día, cualquier modo', 'sin-repetidos': 'Sin repetidos',
};

/** De "2026-09-12T08:00" (lo que da datetime-local, leído como UTC) a ISO, y al revés. */
const aIso = (v: string) => (v ? v + ':00Z' : undefined);
const deIso = (v?: string) => (v ? v.slice(0, 16) : '');

export async function pantallaEvento(perfil: Perfil, id?: string): Promise<HTMLElement> {
  const existente = id ? await leerLog(id) : undefined;
  const log: Log = existente ?? {
    id: uuid(), tipo: 'concurso', nombre: '', indicativoEstacion: perfil.indicativo, estado: 'abierto',
    bandas: ['80m', '40m', '20m', '15m', '10m'], modos: ['SSB', 'CW'], intercambio: 'rst',
    reglaRepetidos: { ...PLANTILLAS['banda-modo'], accion: 'avisar' },
  };
  if (perfil.locator && !existente) log.locator = perfil.locator;
  const estado = {
    grupo: 'HF' as GrupoBanda,
    bandas: new Set(log.bandas ?? []),
    modos: new Set(log.modos ?? []),
    regla: { ...(log.reglaRepetidos ?? { ...PLANTILLAS['banda-modo'], accion: 'avisar' as const }) },
  };

  const nombre = h('input', { value: log.nombre, required: true, placeholder: 'Feria de Albacete' });
  const estacion = h('input', { value: log.indicativoEstacion, class: 'mono', required: true, spellcheck: 'false' });
  estacion.addEventListener('input', () => { estacion.value = estacion.value.toUpperCase().replace(/\s/g, ''); });
  const locator = h('input', { value: log.locator ?? '', class: 'mono', maxlength: '6' });
  const club = h('input', { value: log.club ?? '', class: 'mono' });
  const inicio = h('input', { type: 'datetime-local', value: deIso(log.inicio) });
  const fin = h('input', { type: 'datetime-local', value: deIso(log.fin) });
  const intercambio = h('select', {},
    h('option', { value: 'rst' }, 'Solo RST'), h('option', { value: 'rst-serie' }, 'RST + número de serie'), h('option', { value: 'rst-provincia' }, 'RST + provincia'));
  intercambio.value = log.intercambio ?? 'rst';

  // ---------- bandas ----------
  const cajaBandas = h('div', { class: 'pila-peque' });
  const pintarBandas = () => {
    const delGrupo = BANDAS.filter((b) => b.grupo === estado.grupo && b.region1);
    const permitidas = new Set(bandasElegibles('concurso', estado.grupo).map((b) => b.nombre));
    poner(cajaBandas,
      grupoBotones(GRUPOS_BANDA.map((g) => {
        const n = BANDAS.filter((b) => b.grupo === g && estado.bandas.has(b.nombre)).length;
        return { valor: g, texto: [h('strong', {}, g), h('small', {}, n ? `${n} ${n === 1 ? 'banda' : 'bandas'}` : 'ninguna')] };
      }), estado.grupo, (g) => { estado.grupo = g; pintarBandas(); }, 'Rango de frecuencias'),
      h('div', { class: 'chips' }, delGrupo.map((b) => {
        const rango = b.hastaMhz < 1 ? `${(b.desdeMhz * 1000).toFixed(1)}–${(b.hastaMhz * 1000).toFixed(1)} kHz` : b.desdeMhz >= 1000 ? `${b.desdeMhz / 1000}–${b.hastaMhz / 1000} GHz` : `${b.desdeMhz}–${b.hastaMhz} MHz`;
        if (!permitidas.has(b.nombre)) {
          return h('button', { type: 'button', class: 'chip bloqueado', disabled: true, title: `${b.nombre}: ${b.warc ? 'banda WARC' : 'banda de 60 m'}, no se permite en concursos` },
            h('s', {}, b.nombre), h('small', {}, b.warc ? 'WARC' : 'no en concursos'));
        }
        const on = estado.bandas.has(b.nombre);
        return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: () => { on ? estado.bandas.delete(b.nombre) : estado.bandas.add(b.nombre); pintarBandas(); resumir(); } },
          h('span', {}, (on ? '✓ ' : '') + b.nombre), h('small', {}, rango));
      })),
      estado.grupo === 'HF' && h('p', { class: 'nota' }, '⊘ Las bandas WARC (30, 17 y 12 m) y 60 m no se permiten en concursos, así que no se pueden elegir. En el logbook diario sí están.'),
    );
  };

  // ---------- modos ----------
  const cajaModos = h('div', { class: 'pila-peque' });
  const tipos = [...new Set(MODOS_ELEGIBLES.map((m) => m.tipo))];
  const pintarModos = () => poner(cajaModos, tipos.map((t) => h('div', { class: 'fila-modos' },
    h('span', { class: 'suave etiqueta-fila' }, t),
    h('div', { class: 'chips' }, MODOS_ELEGIBLES.filter((m) => m.tipo === t).map((m) => {
      const on = estado.modos.has(m.nombre);
      return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: () => { on ? estado.modos.delete(m.nombre) : estado.modos.add(m.nombre); pintarModos(); resumir(); } }, (on ? '✓ ' : '') + m.nombre);
    })))));

  const resumen = h('p', { class: 'resumen' });
  const resumir = () => {
    const b = BANDAS.filter((x) => estado.bandas.has(x.nombre)).map((x) => x.nombre);
    const m = MODOS_ELEGIBLES.filter((x) => estado.modos.has(x.nombre)).map((x) => x.nombre);
    resumen.textContent = `${b.length ? b.join(' · ') : 'Ninguna banda'}   |   ${m.length ? m.join(' · ') : 'ningún modo'}`;
  };

  // ---------- repetidos ----------
  const cajaRegla = h('div', { class: 'pila-peque' });
  const pintarRegla = () => {
    const r = estado.regla;
    const actual = Object.entries(PLANTILLAS).find(([, p]) => p.banda === r.banda && p.modo === r.modo && p.dia === r.dia)?.[0] ?? 'personalizada';
    const modo = h('select', { onchange: (e: Event) => { r.modo = (e.target as HTMLSelectElement).value as ReglaRepetidos['modo']; pintarRegla(); } },
      h('option', { value: 'no' }, 'No cuenta el modo'), h('option', { value: 'exacto' }, 'Cada modo aparte (SSB, FM, CW, FT8…)'), h('option', { value: 'grupo' }, 'Por tipo: fonía · CW · digital'));
    modo.value = r.modo;
    const dia = h('select', { onchange: (e: Event) => { r.dia = (e.target as HTMLSelectElement).value as ReglaRepetidos['dia']; if (r.dia === 'local') r.zona = 'Europe/Madrid'; pintarRegla(); } },
      h('option', { value: 'no' }, 'Todo el concurso'), h('option', { value: 'utc' }, 'Uno al día (cambia a las 00:00 UTC)'), h('option', { value: 'local' }, 'Uno al día (cambia a las 00:00 hora local)'));
    dia.value = r.dia;
    const accion = h('select', { onchange: (e: Event) => { r.accion = (e.target as HTMLSelectElement).value as ReglaRepetidos['accion']; } },
      h('option', { value: 'avisar' }, 'Avisar (Ctrl+Enter lo guarda marcado)'), h('option', { value: 'bloquear' }, 'No dejar guardarlo'), h('option', { value: 'guardar' }, 'Guardarlo marcado sin avisar'));
    accion.value = r.accion;
    poner(cajaRegla,
      grupoBotones([...Object.keys(PLANTILLAS).map((k) => ({ valor: k, texto: NOMBRES_PLANTILLA[k] })), { valor: 'personalizada', texto: 'Personalizada', desactivado: true }],
        actual, (k) => { if (k in PLANTILLAS) { Object.assign(r, PLANTILLAS[k]); pintarRegla(); } }, 'Reglas habituales'),
      h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: r.banda, onchange: (e: Event) => { r.banda = (e.target as HTMLInputElement).checked; pintarRegla(); } }), ' Cada banda cuenta aparte'),
      campo('Modo', modo), campo('Día', dia), campo('Si es repetido', accion));
  };

  const error = h('p', { class: 'mensaje error', role: 'alert', hidden: true });
  const form = h('form', { class: 'pila', novalidate: true, onsubmit: async (e: Event) => {
    e.preventDefault();
    const fallo = (t: string, el?: HTMLElement) => { error.textContent = '✖ ' + t; error.hidden = false; el?.focus(); };
    if (!nombre.value.trim()) return fallo('Ponle un nombre al concurso o activación.', nombre);
    if (!/^[A-Z0-9/]{3,}$/.test(estacion.value)) return fallo('Falta el indicativo de la estación.', estacion);
    if (!estado.bandas.size) return fallo('Elige al menos una banda.');
    if (!estado.modos.size) return fallo('Elige al menos un modo.');
    log.nombre = nombre.value.trim();
    log.indicativoEstacion = estacion.value;
    log.locator = locator.value.trim() || undefined;
    log.club = club.value.trim().toUpperCase() || undefined;
    log.inicio = aIso(inicio.value);
    log.fin = aIso(fin.value);
    log.intercambio = intercambio.value as Intercambio;
    log.bandas = BANDAS.filter((b) => estado.bandas.has(b.nombre) && b.concurso).map((b) => b.nombre);
    log.modos = MODOS_ELEGIBLES.filter((m) => estado.modos.has(m.nombre)).map((m) => m.nombre);
    log.reglaRepetidos = estado.regla;
    await guardarLog(JSON.parse(JSON.stringify(log)));
    await guardarUltimoLog(log.id);
    location.hash = '#/log/' + log.id;
  } },
    h('div', { class: 'titulo-pagina' }, h('span', { class: 'antetitulo' }, existente ? 'Configurar' : 'Nuevo concurso o activación'), h('h1', {}, existente ? log.nombre : 'Datos del evento')),
    h('section', { class: 'tarjeta formulario rejilla-campos' },
      campo('Nombre', nombre), campo('Indicativo de la estación', estacion, 'Va a STATION_CALLSIGN y a CALLSIGN en Cabrillo.'),
      campo('Locator de la estación', locator), campo('Club organizador', club),
      campo('Empieza (UTC, opcional)', inicio), campo('Termina (UTC, opcional)', fin),
      campo('Intercambio', intercambio)),
    h('fieldset', { class: 'tarjeta' }, h('legend', {}, 'Bandas a operar'), cajaBandas),
    h('fieldset', { class: 'tarjeta' }, h('legend', {}, 'Modos'), cajaModos, resumen),
    h('fieldset', { class: 'tarjeta' }, h('legend', {}, 'Contactos repetidos'), cajaRegla),
    error,
    h('div', { class: 'acciones' }, h('a', { href: '#/' }, 'Cancelar'), h('button', { type: 'submit', class: 'principal' }, existente ? 'Guardar' : 'Crear y empezar →')),
  );
  pintarBandas(); pintarModos(); resumir(); pintarRegla();
  return form;
}
