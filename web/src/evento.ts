// Chirptenna Log web — configurar un concurso o activación, como en el prototipo de escritorio.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, Qso, ReglaRepetidos, Intercambio } from '../../nucleo/src/tipos.ts';
import { BANDAS, GRUPOS_BANDA, MODOS_ELEGIBLES, TIPOS_MODO, bandasElegibles, type GrupoBanda } from '../../nucleo/src/bandas.ts';
import { PLANTILLAS, decidirRepetido } from '../../nucleo/src/repetidos.ts';
import { exportarAdi } from '../../nucleo/src/adif.ts';
import { PROGRAMAS, programaDe, MINIMO_ACTIVACION } from '../../nucleo/src/referencias.ts';
import { leerLog, guardarLog, guardarUltimoLog } from './almacen.ts';
import { h, poner, uuid } from './ui.ts';
import { botonEliminar } from './borrar.ts';

const NOMBRES_PLANTILLA: Record<string, string> = {
  'banda-modo-dia': '1 por banda, modo y día', 'banda-modo': '1 por banda y modo', 'dia': '1 al día, cualquier modo', 'sin-repetidos': 'Sin repetidos',
};

/** De "2026-09-12T08:00" (lo que da datetime-local, leído como UTC) a ISO, y al revés. */
const aIso = (v: string) => (v ? v + ':00Z' : undefined);
const deIso = (v?: string) => (v ? v.slice(0, 16) : '');

/** Etiqueta encima del control, como en el prototipo. */
const etiqueta = (texto: string, control: HTMLElement, ayuda?: string) =>
  h('label', { class: 'campo-evento' }, h('span', {}, texto), control, ayuda && h('small', {}, ayuda));

export async function pantallaEvento(perfil: Perfil, id?: string): Promise<HTMLElement> {
  const existente = id ? await leerLog(id) : undefined;
  const log: Log = existente ?? {
    id: uuid(), tipo: 'concurso', nombre: '', indicativoEstacion: perfil.indicativo, estado: 'abierto',
    bandas: ['80m', '40m', '20m', '15m', '10m'], modos: ['SSB', 'CW'], intercambio: 'rst',
    reglaRepetidos: { ...PLANTILLAS['banda-modo'], accion: 'avisar' },
  };
  if (perfil.locator && !existente) log.locator = perfil.locator;
  const estado = {
    actividad: (log.actividad ?? 'concurso') as 'concurso' | 'activacion',
    grupo: 'HF' as GrupoBanda,
    bandas: new Set(log.bandas ?? []),
    modos: new Set(log.modos ?? []),
    regla: { ...(log.reglaRepetidos ?? { ...PLANTILLAS['banda-modo'], accion: 'avisar' as const }) } as ReglaRepetidos,
  };
  // Al abrir, el rango que tenga bandas elegidas (HF si hay varios).
  estado.grupo = GRUPOS_BANDA.find((g) => g === 'HF' && BANDAS.some((b) => b.grupo === g && estado.bandas.has(b.nombre)))
    ?? GRUPOS_BANDA.find((g) => BANDAS.some((b) => b.grupo === g && estado.bandas.has(b.nombre))) ?? 'HF';

  // ---------- concurso o activación ----------
  const cajaTipo = h('div', { class: 'pila-peque' });
  const refs = Object.fromEntries(PROGRAMAS.map((p) => [p.clave, h('input', { value: log.referencias?.[p.clave] ?? '', class: 'mono', placeholder: p.ejemplo, spellcheck: 'false', autocomplete: 'off', 'aria-label': `Referencia ${p.programa}` })])) as Record<'pota' | 'sota' | 'wwff', HTMLInputElement>;
  const marcados = new Set(PROGRAMAS.filter((p) => log.referencias?.[p.clave]).map((p) => p.clave));
  for (const [clave, input] of Object.entries(refs)) input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/\s/g, ''); if (input.value) marcados.add(clave as 'pota'); previsualizar(); });
  const bloqueIntercambio = h('div', {});
  const pintarTipo = () => {
    const act = estado.actividad === 'activacion';
    poner(cajaTipo,
      h('div', { class: 'grupos-banda tipo-evento', role: 'group', 'aria-label': 'Tipo de evento' },
        h('button', { type: 'button', 'aria-pressed': String(!act), onclick: () => { cambiarTipo('concurso'); } }, h('strong', {}, 'Concurso'), h('small', {}, 'Intercambio, repetidos y Cabrillo')),
        h('button', { type: 'button', 'aria-pressed': String(act), onclick: () => { cambiarTipo('activacion'); } }, h('strong', {}, 'Activación'), h('small', {}, 'POTA, SOTA o WWFF'))),
      act && h('div', { class: 'programas' }, PROGRAMAS.map((p) => h('div', { class: 'fila-programa' },
        h('label', { class: 'casilla-caja' }, h('input', { type: 'checkbox', checked: marcados.has(p.clave), onchange: (e: Event) => { (e.target as HTMLInputElement).checked ? marcados.add(p.clave) : marcados.delete(p.clave); pintarTipo(); previsualizar(); } }), h('strong', {}, p.programa), h('span', { class: 'suave' }, `  ${p.nombre}`)),
        marcados.has(p.clave) && refs[p.clave],
        marcados.has(p.clave) && h('small', { class: 'suave' }, `Cuenta con ${MINIMO_ACTIVACION[p.programa]} QSOs`)))),
      act && h('p', { class: 'nota' }, 'Se pueden elegir varios: un parque que es POTA y WWFF a la vez cuenta para los dos. Tu referencia va en el ADIF (MY_POTA_REF, MY_SOTA_REF, MY_WWFF_REF) y en cada QSO puedes apuntar la del otro si también está activando.'));
    bloqueIntercambio.hidden = act;
  };
  const cambiarTipo = (a: 'concurso' | 'activacion') => {
    if (a === estado.actividad) return;
    estado.actividad = a;
    // En una activación cuentan una vez por banda, modo y día UTC, y valen las WARC y 60 m.
    if (a === 'activacion' && !existente) { Object.assign(estado.regla, PLANTILLAS['banda-modo-dia'], { dia: 'utc' }); intercambio.value = 'rst'; }
    pintarTipo(); pintarBandas(); pintarRegla(); resumir();
  };
  const referencias = () => {
    if (estado.actividad !== 'activacion') return undefined;
    const r: NonNullable<Log['referencias']> = {};
    for (const p of PROGRAMAS) if (marcados.has(p.clave) && refs[p.clave].value) r[p.clave] = refs[p.clave].value;
    return Object.keys(r).length ? r : undefined;
  };

  const estacion = h('input', { value: log.indicativoEstacion, class: 'mono indicativo-evento', required: true, spellcheck: 'false', autocomplete: 'off' });
  estacion.addEventListener('input', () => { estacion.value = estacion.value.toUpperCase().replace(/\s/g, ''); previsualizar(); });
  const nombre = h('input', { value: log.nombre, required: true, placeholder: 'Feria de Albacete', class: 'alto' });
  const locator = h('input', { value: log.locator ?? '', class: 'mono', maxlength: '6', placeholder: 'IM98', spellcheck: 'false' });
  const club = h('input', { value: log.club ?? '', class: 'mono', spellcheck: 'false' });
  const inicio = h('input', { type: 'datetime-local', value: deIso(log.inicio), class: 'mono' });
  const fin = h('input', { type: 'datetime-local', value: deIso(log.fin), class: 'mono' });
  const intercambio = h('select', {},
    h('option', { value: 'rst' }, 'Solo RST'), h('option', { value: 'rst-serie' }, 'RST + nº de serie'), h('option', { value: 'rst-provincia' }, 'RST + provincia'));
  intercambio.value = log.intercambio ?? 'rst';
  const accion = h('select', { onchange: () => { estado.regla.accion = accion.value as ReglaRepetidos['accion']; } },
    h('option', { value: 'avisar' }, 'Avisar y dejar guardar marcado (Ctrl+Enter)'), h('option', { value: 'bloquear' }, 'No dejar guardar'), h('option', { value: 'guardar' }, 'Guardar marcado sin avisar'));
  accion.value = estado.regla.accion;

  // ---------- bandas ----------
  const cajaBandas = h('div', { class: 'pila-peque' });
  const pintarBandas = () => {
    const delGrupo = BANDAS.filter((b) => b.grupo === estado.grupo && b.region1);
    const permitidas = new Set(bandasElegibles(estado.actividad === 'activacion' ? 'diario' : 'concurso', estado.grupo).map((b) => b.nombre));
    poner(cajaBandas,
      h('div', { class: 'grupos-banda', role: 'group', 'aria-label': 'Rango de frecuencias' }, GRUPOS_BANDA.map((g) => {
        const n = BANDAS.filter((b) => b.grupo === g && estado.bandas.has(b.nombre)).length;
        return h('button', { type: 'button', 'aria-pressed': String(g === estado.grupo), onclick: () => { estado.grupo = g; pintarBandas(); } },
          h('strong', {}, g), h('small', {}, n ? `${n} ${n === 1 ? 'banda' : 'bandas'}` : 'ninguna'));
      })),
      h('div', { class: 'chips-cuadrados' }, delGrupo.map((b) => {
        const rango = b.hastaMhz < 1 ? `${(b.desdeMhz * 1000).toFixed(1)}–${(b.hastaMhz * 1000).toFixed(1)} kHz` : b.desdeMhz >= 1000 ? `${b.desdeMhz / 1000}–${b.hastaMhz / 1000} GHz` : `${b.desdeMhz}–${b.hastaMhz} MHz`;
        if (!permitidas.has(b.nombre)) {
          return h('button', { type: 'button', class: 'bloqueado', disabled: true, title: `${b.nombre}: ${b.warc ? 'banda WARC' : 'banda de 60 m'}, no se permite en concursos` },
            h('s', {}, b.nombre), h('small', {}, b.warc ? 'WARC' : 'no en concursos'));
        }
        const on = estado.bandas.has(b.nombre);
        return h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { on ? estado.bandas.delete(b.nombre) : estado.bandas.add(b.nombre); pintarBandas(); resumir(); } },
          h('span', {}, (on ? '✓ ' : '') + b.nombre), h('small', {}, rango));
      })),
      estado.grupo === 'HF' && estado.actividad !== 'activacion' && h('p', { class: 'nota' }, '⊘ Las bandas WARC (30, 17 y 12 m) y 60 m no se permiten en concursos, así que no se pueden elegir. En el logbook diario sí están.'),
    );
  };

  // ---------- modos ----------
  const cajaModos = h('div', { class: 'pila-peque' });
  const pintarModos = () => poner(cajaModos, TIPOS_MODO.map(({ tipo: t, nombre }) => h('div', { class: 'fila-modos' },
    h('span', { class: 'etiqueta-fila' }, nombre),
    h('div', { class: 'chips-cuadrados' }, MODOS_ELEGIBLES.filter((m) => m.tipo === t).map((m) => {
      const on = estado.modos.has(m.nombre);
      return h('button', { type: 'button', class: 'bajo', 'aria-pressed': String(on), onclick: () => { on ? estado.modos.delete(m.nombre) : estado.modos.add(m.nombre); pintarModos(); resumir(); } }, (on ? '✓ ' : '') + m.nombre);
    })))));

  const resumen = h('p', { class: 'resumen-evento' });
  const resumir = () => {
    const b = BANDAS.filter((x) => estado.bandas.has(x.nombre)).map((x) => x.nombre);
    const m = MODOS_ELEGIBLES.filter((x) => estado.modos.has(x.nombre)).map((x) => x.nombre);
    poner(resumen, h('strong', {}, `${b.length ? b.join(' · ') : 'Ninguna banda'}  |  ${m.length ? m.join(' · ') : 'ningún modo'}`));
    previsualizar();
  };

  // ---------- repetidos ----------
  const cajaRegla = h('div', { class: 'pila-peque' });
  const pintarRegla = () => {
    const r = estado.regla;
    const actual = Object.entries(PLANTILLAS).find(([, p]) => p.banda === r.banda && p.modo === r.modo && p.dia === r.dia)?.[0];
    const casilla = (texto: string, marcada: boolean, cambiar: (v: boolean) => void) =>
      h('label', { class: 'casilla-caja' }, h('input', { type: 'checkbox', checked: marcada, onchange: (e: Event) => { cambiar((e.target as HTMLInputElement).checked); pintarRegla(); } }), texto);
    const tipoModo = h('select', { onchange: () => { r.modo = tipoModo.value as ReglaRepetidos['modo']; pintarRegla(); } },
      h('option', { value: 'grupo' }, 'Por tipo: fonía · CW · digital'), h('option', { value: 'exacto' }, 'Cada modo (SSB, FM, CW, FT8…)'));
    tipoModo.value = r.modo === 'no' ? 'exacto' : r.modo;
    const cambioDia = h('select', { onchange: () => { r.dia = cambioDia.value as ReglaRepetidos['dia']; if (r.dia === 'local') r.zona = 'Europe/Madrid'; pintarRegla(); } },
      h('option', { value: 'utc' }, '00:00 UTC'), h('option', { value: 'local' }, '00:00 hora local (España)'));
    cambioDia.value = r.dia === 'no' ? 'utc' : r.dia;
    poner(cajaRegla,
      h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Reglas habituales' },
        Object.keys(PLANTILLAS).map((k) => h('button', { type: 'button', 'aria-pressed': String(k === actual), onclick: () => { Object.assign(r, PLANTILLAS[k]); pintarRegla(); } }, NOMBRES_PLANTILLA[k])),
        !actual && h('span', { class: 'pastilla-personalizada' }, 'Personalizada')),
      h('span', { class: 'texto-2' }, 'La misma estación puntúa otra vez si cambia…'),
      h('div', { class: 'casillas' },
        casilla('la banda', r.banda, (v) => { r.banda = v; }),
        casilla('el modo', r.modo !== 'no', (v) => { r.modo = v ? 'exacto' : 'no'; }),
        casilla('el día', r.dia !== 'no', (v) => { r.dia = v ? 'utc' : 'no'; })),
      (r.modo !== 'no' || r.dia !== 'no') && h('div', { class: 'rejilla-evento' },
        r.modo !== 'no' && etiqueta('Qué cuenta como modo distinto', tipoModo),
        r.dia !== 'no' && etiqueta('El día cambia a las', cambioDia)));
    puntuar();
  };

  // ---------- panel «Así puntúa» con casos calculados por el núcleo ----------
  const casos = h('div', { class: 'pila-peque' });
  function puntuar(): void {
    const r = estado.regla;
    const base: Qso = { id: 'base', logId: log.id, indicativo: 'EA1AAA', inicioUtc: '2026-09-12T10:00:00Z', banda: '40m', modo: 'CW', rstEnv: '599', rstRec: '599', origen: 'tecleado' };
    const prueba = (texto: string, cambios: Partial<Qso>) => {
      const rep = decidirRepetido([base], { ...base, id: 'nuevo', ...cambios }, r).repetido;
      return h('li', {}, h('span', { class: 'mono' }, texto), h('span', { class: rep ? 'insignia mal' : 'insignia bien' }, rep ? 'Repetido' : 'Puntúa'));
    };
    const partes = [r.banda && 'banda', r.modo === 'exacto' ? 'modo' : r.modo === 'grupo' ? 'tipo de modo' : '', r.dia !== 'no' && 'día'].filter(Boolean) as string[];
    poner(casos,
      h('strong', {}, partes.length ? `Un contacto por ${partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1) : partes[0]}.` : 'Un solo contacto con cada estación en todo el evento.'),
      h('span', { class: 'suave' }, 'Ya tienes en el log: ', h('span', { class: 'mono texto' }, 'EA1AAA · 40m CW · sábado')),
      h('ul', { class: 'casos' },
        prueba('EA1AAA · 40m CW · sábado', { inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba('EA1AAA · 20m CW · sábado', { banda: '20m', inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba('EA1AAA · 40m SSB · sábado', { modo: 'SSB', inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba('EA1AAA · 40m CW · domingo', { inicioUtc: '2026-09-13T10:00:00Z' })));
  }

  // ---------- panel «Así se exportará»: un QSO de ejemplo por el exportador real ----------
  const vista = h('pre', { class: 'vista-previa corta' });
  function previsualizar(): void {
    const ejemplo: Qso = { id: 'ej', logId: log.id, indicativo: 'DL1ABC', inicioUtc: '2026-09-12T10:00:00Z', banda: '20m', modo: 'SSB', rstEnv: '59', rstRec: '59', origen: 'tecleado' };
    const prueba: Log = { ...log, indicativoEstacion: estacion.value || log.indicativoEstacion, actividad: estado.actividad, referencias: referencias() };
    const texto = exportarAdi(prueba, perfil, [ejemplo]);
    const registro = texto.slice(texto.indexOf('<EOH>') + 5).trim();
    vista.textContent = registro.replace(/\s*</g, '\n<').trim();
  }

  const error = h('p', { class: 'mensaje error', role: 'alert', hidden: true });
  const form = h('form', { class: 'tarjeta formulario-evento', novalidate: true, id: 'form-evento' },
    h('fieldset', { class: 'bloque' }, h('legend', {}, 'Qué es'), cajaTipo),
    h('div', { class: 'rejilla-evento' },
      etiqueta('Indicativo del evento', estacion, 'Va a STATION_CALLSIGN en ADIF y a CALLSIGN en Cabrillo.'),
      etiqueta('Nombre del evento', nombre),
      etiqueta('Inicio (UTC, opcional)', inicio), etiqueta('Fin (UTC, opcional)', fin),
      etiqueta('Locator de la estación', locator), etiqueta('Club organizador', club)),
    h('fieldset', { class: 'bloque' }, h('legend', {}, 'Bandas a operar'), cajaBandas),
    h('fieldset', { class: 'bloque' }, h('legend', {}, 'Modos'), cajaModos, resumen),
    h('fieldset', { class: 'bloque' }, h('legend', {}, 'Contactos repetidos'), cajaRegla),
    h('div', { class: 'rejilla-evento' }, etiqueta('Si es repetido', accion), bloqueIntercambio),
    error);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fallo = (t: string, el?: HTMLElement) => { error.textContent = '✖ ' + t; error.hidden = false; (el ?? error).focus?.(); error.scrollIntoView({ block: 'nearest' }); };
    if (!/^[A-Z0-9/]{3,}$/.test(estacion.value)) return fallo('Falta el indicativo del evento.', estacion);
    if (!nombre.value.trim()) return fallo('Ponle un nombre al concurso o activación.', nombre);
    if (estado.actividad === 'activacion') {
      if (!marcados.size) return fallo('Elige al menos un programa: POTA, SOTA o WWFF.');
      for (const p of PROGRAMAS) {
        if (!marcados.has(p.clave)) continue;
        const v = refs[p.clave].value;
        if (!v) return fallo(`Falta tu referencia ${p.programa}, por ejemplo ${p.ejemplo}.`, refs[p.clave]);
        if (programaDe(v) !== p.programa) return fallo(`«${v}» no parece una referencia ${p.programa}: se escribe como ${p.ejemplo}.`, refs[p.clave]);
      }
    }
    if (!estado.bandas.size) return fallo('Elige al menos una banda.');
    if (!estado.modos.size) return fallo('Elige al menos un modo.');
    log.nombre = nombre.value.trim();
    log.indicativoEstacion = estacion.value;
    log.locator = locator.value.trim().toUpperCase() || undefined;
    log.club = club.value.trim().toUpperCase() || undefined;
    log.inicio = aIso(inicio.value);
    log.fin = aIso(fin.value);
    log.intercambio = intercambio.value as Intercambio;
    log.bandas = BANDAS.filter((b) => estado.bandas.has(b.nombre) && (b.concurso || estado.actividad === 'activacion')).map((b) => b.nombre);
    log.modos = MODOS_ELEGIBLES.filter((m) => estado.modos.has(m.nombre)).map((m) => m.nombre);
    log.reglaRepetidos = estado.regla;
    log.actividad = estado.actividad;
    log.referencias = referencias();
    if (log.actividad === 'activacion') log.intercambio = 'rst';
    await guardarLog(JSON.parse(JSON.stringify(log)));
    await guardarUltimoLog(log.id);
    location.hash = '#/log/' + log.id;
  });

  const aside = h('aside', { class: 'col-estrecha', style: 'flex-basis: 300px' },
    h('section', { class: 'tarjeta panel-lateral' }, h('span', { class: 'antetitulo' }, 'Así puntúa'), casos),
    h('section', { class: 'tarjeta panel-lateral' }, h('span', { class: 'antetitulo' }, 'Así se exportará'), vista,
      h('span', { class: 'suave' }, `El operador eres tú (${perfil.indicativo}, de tu perfil). Este evento tiene su propio log, separado del diario.`)),
    h('div', { class: 'acciones' },
      h('a', { href: existente ? '#/log/' + log.id : '#/' }, 'Cancelar'),
      h('button', { type: 'submit', form: 'form-evento', class: 'principal grande' }, existente ? 'Guardar cambios' : 'Crear y empezar →')),
    existente && h('section', { class: 'tarjeta panel-lateral zona-peligro' }, h('span', { class: 'antetitulo' }, 'Eliminar'),
      h('span', { class: 'suave' }, 'Borra este evento y todos sus QSOs de este navegador.'),
      botonEliminar(log, perfil, () => { location.hash = '#/'; }, 'Eliminar este log…')));

  poner(bloqueIntercambio, etiqueta('Intercambio', intercambio));
  pintarTipo(); pintarBandas(); pintarModos(); resumir(); pintarRegla();
  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('h1', {}, existente ? `Configurar «${log.nombre}»` : 'Nuevo concurso o activación'),
      h('p', {}, 'Indicativo, fechas, bandas, modos y cómo se cuentan los repetidos. Se puede cambiar después.')),
    h('div', { class: 'columnas' }, h('div', { class: 'col-ancha' }, form), aside));
}
