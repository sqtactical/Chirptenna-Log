// Chirptenna Log web — configurar un concurso o activación, como en el prototipo de escritorio.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, PuntosPropios, Qso, ReglaRepetidos, Intercambio } from '../../nucleo/src/tipos.ts';
import { BANDAS, GRUPOS_BANDA, MODOS_ELEGIBLES, TIPOS_MODO, bandasElegibles, type GrupoBanda } from '../../nucleo/src/bandas.ts';
import { PLANTILLAS, decidirRepetido } from '../../nucleo/src/repetidos.ts';
import { exportarAdi } from '../../nucleo/src/adif.ts';
import { PROGRAMAS, PROGRAMAS_POR_DEFECTO, definicion, nombrePrograma, textoMinimo, type ClavePrograma, type DefPrograma } from '../../nucleo/src/referencias.ts';
import { CONCURSOS, MULTS_PROPIOS, NOMBRES_MULT, PUNTOS_PROPIOS, defConcurso, intercambioDe, type ClaveConcurso } from '../../nucleo/src/puntos.ts';
import { cargarDatos } from './datos.ts';
import { leerLog, guardarLog, guardarUltimoLog } from './almacen.ts';
import { h, poner, uuid } from './ui.ts';
import { botonEliminar } from './borrar.ts';
import { t } from '../../nucleo/src/idioma.ts';

const NOMBRES_PLANTILLA: Record<string, string> = {
  'banda-modo-dia': t('1 por banda, modo y día'), 'banda-modo': t('1 por banda y modo'), 'dia': t('1 al día, cualquier modo'), 'sin-repetidos': t('Sin repetidos'),
};

/** De "2026-09-12T08:00" (lo que da datetime-local, leído como UTC) a ISO, y al revés. */
const aIso = (v: string) => (v ? v + ':00Z' : undefined);
const deIso = (v?: string) => (v ? v.slice(0, 16) : '');

/** Etiqueta encima del control, como en el prototipo. */
const etiqueta = (texto: string, control: HTMLElement, ayuda?: string) =>
  h('label', { class: 'campo-evento' }, h('span', {}, texto), control, ayuda && h('small', {}, ayuda));

export async function pantallaEvento(perfil: Perfil, id?: string): Promise<HTMLElement> {
  const existente = id ? await leerLog(id) : undefined;
  const datos = await cargarDatos();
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
  const refs = Object.fromEntries(PROGRAMAS.map((p) => [p.clave, h('input', { value: log.referencias?.[p.clave] ?? '', class: 'mono', placeholder: p.ejemplo, spellcheck: 'false', autocomplete: 'off', 'aria-label': t('Referencia {0}', p.programa === 'OTRO' ? t('del diploma') : p.programa) })])) as Record<ClavePrograma, HTMLInputElement>;
  const marcados = new Set(PROGRAMAS.filter((p) => log.referencias?.[p.clave]).map((p) => p.clave));
  for (const [clave, input] of Object.entries(refs)) input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/\s/g, ''); if (input.value) marcados.add(clave as ClavePrograma); previsualizar(); });
  // «Otro diploma»: nombre (va en MY_SIG) y, si se quiere, cuántos QSOs pide.
  const otroNombre = h('input', { value: log.referencias?.otroNombre ?? '', placeholder: t('Nombre corto, p. ej. DEFE'), maxlength: '30', spellcheck: 'false', autocomplete: 'off', 'aria-label': t('Nombre del diploma') });
  const otroMinimo = h('input', { type: 'number', min: '0', max: '9999', value: log.referencias?.otroMinimo ? String(log.referencias.otroMinimo) : '', class: 'mono corto', placeholder: '—', 'aria-label': t('QSOs que pide') });
  otroNombre.addEventListener('input', previsualizarLuego);
  // Programas que se ven: los del perfil y los que ya tenga el log; el resto, al pedirlo.
  const favoritos = new Set<ClavePrograma>(perfil.opciones?.programas ?? PROGRAMAS_POR_DEFECTO);
  let verTodos = false;
  const filaPrograma = (p: DefPrograma) => h('div', { class: 'fila-programa' },
    h('label', { class: 'casilla-caja' }, h('input', { type: 'checkbox', checked: marcados.has(p.clave), onchange: (e: Event) => { (e.target as HTMLInputElement).checked ? marcados.add(p.clave) : marcados.delete(p.clave); pintarTipo(); previsualizar(); } }), h('strong', {}, p.programa === 'OTRO' ? t('Otro diploma') : p.programa), p.programa !== 'OTRO' && h('span', { class: 'suave' }, `  ${p.nombre}`)),
    marcados.has(p.clave) && p.programa === 'OTRO' && h('div', { class: 'otro-diploma' },
      h('label', { class: 'etiqueta-campo' }, t('Nombre'), otroNombre),
      h('label', { class: 'etiqueta-campo' }, t('Referencia'), refs.otro),
      h('label', { class: 'etiqueta-campo' }, t('QSOs que pide'), otroMinimo)),
    marcados.has(p.clave) && p.programa !== 'OTRO' && refs[p.clave],
    marcados.has(p.clave) && p.programa !== 'OTRO' && h('small', { class: 'suave' }, `${p.minimo ? t('Pide {0}. ', textoMinimo(p.minimo)) : ''}${p.nota ?? ''}`));
  const bloqueIntercambio = h('div', {});
  const pintarTipo = () => {
    const act = estado.actividad === 'activacion';
    const visibles = PROGRAMAS.filter((p) => verTodos || p.programa === 'OTRO' || favoritos.has(p.clave) || marcados.has(p.clave));
    const ocultos = PROGRAMAS.length - visibles.length;
    const grupo = (ambito: 'mundo' | 'espana', titulo: string) => {
      const lista = visibles.filter((p) => p.ambito === ambito && p.programa !== 'OTRO');
      return lista.length > 0 && [visibles.some((p) => p.ambito !== ambito && p.programa !== 'OTRO') && h('span', { class: 'antetitulo' }, titulo), lista.map(filaPrograma)];
    };
    const sigs = PROGRAMAS.filter((p) => p.adif === 'sig' && marcados.has(p.clave));
    poner(cajaTipo,
      h('div', { class: 'grupos-banda tipo-evento', role: 'group', 'aria-label': t('Tipo de evento') },
        h('button', { type: 'button', 'aria-pressed': String(!act), onclick: () => { cambiarTipo('concurso'); } }, h('strong', {}, t('Concurso')), h('small', {}, t('Intercambio, repetidos y Cabrillo'))),
        h('button', { type: 'button', 'aria-pressed': String(act), onclick: () => { cambiarTipo('activacion'); } }, h('strong', {}, t('Activación')), h('small', {}, 'POTA, SOTA, WWFF, IOTA, diplomas'))),
      act && h('div', { class: 'programas' }, grupo('mundo', t('Programas internacionales')), grupo('espana', t('Diplomas españoles')), filaPrograma(definicion('OTRO')),
        h('div', { class: 'acciones izquierda' },
          ocultos > 0 && h('button', { type: 'button', class: 'enlace', onclick: () => { verTodos = true; pintarTipo(); } }, t('Ver todos los programas ({0} más)', ocultos)),
          h('a', { href: '#/arranque', class: 'suave' }, t('Elegir cuáles salen siempre')))),
      act && h('p', { class: 'nota' }, t('Se pueden elegir varios: un parque que es POTA y WWFF a la vez cuenta para los dos. Tu referencia va en el ADIF (MY_POTA_REF, MY_IOTA…; los diplomas, en MY_SIG) y en cada QSO puedes apuntar la del otro si también está activando.')),
      act && sigs.length > 1 && h('p', { class: 'nota' }, t('El ADIF solo admite un diploma en MY_SIG por QSO: al exportar eliges cuál ({0}) y sacas un archivo para cada uno.', sigs.map((p) => nombrePrograma(p.programa, { otroNombre: otroNombre.value })).join(' o '))));
    bloqueIntercambio.hidden = act;
    bloquePuntos.hidden = act;
  };  const cambiarTipo = (a: 'concurso' | 'activacion') => {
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
    if (r.otro) { r.otroNombre = otroNombre.value.trim() || undefined; r.otroMinimo = Number(otroMinimo.value) || undefined; }
    return Object.keys(r).length ? JSON.parse(JSON.stringify(r)) : undefined;
  };

  const estacion = h('input', { value: log.indicativoEstacion, class: 'mono indicativo-evento', required: true, spellcheck: 'false', autocomplete: 'off' });
  estacion.addEventListener('input', () => { estacion.value = estacion.value.toUpperCase().replace(/\s/g, ''); previsualizar(); });
  const nombre = h('input', { value: log.nombre, required: true, placeholder: t('Feria de Albacete'), class: 'alto' });
  const locator = h('input', { value: log.locator ?? '', class: 'mono', maxlength: '6', placeholder: 'IM98', spellcheck: 'false' });
  const club = h('input', { value: log.club ?? '', class: 'mono', spellcheck: 'false' });
  const inicio = h('input', { type: 'datetime-local', value: deIso(log.inicio), class: 'mono' });
  const fin = h('input', { type: 'datetime-local', value: deIso(log.fin), class: 'mono' });
  const intercambio = h('select', {},
    h('option', { value: 'rst' }, t('Solo RST')), h('option', { value: 'rst-serie' }, t('RST + nº de serie')), h('option', { value: 'rst-provincia' }, t('RST + provincia')),
    h('option', { value: 'rst-zona' }, t('RST + zona')), h('option', { value: 'rst-otro' }, t('RST + otro dato')));
  intercambio.value = log.intercambio ?? 'rst';
  const envio = h('input', { value: log.intercambioEnviado ?? '', class: 'mono', maxlength: '12', spellcheck: 'false', autocomplete: 'off', placeholder: 'AB' });
  envio.addEventListener('input', () => { envio.value = envio.value.toUpperCase(); });
  const campoEnvio = etiqueta(t('Lo que envías'), envio, t('Tu provincia, tu zona o lo que pidan las bases. Sale ya puesto en cada QSO.'));
  const pintarEnvio = () => { campoEnvio.hidden = intercambio.value === 'rst' || intercambio.value === 'rst-serie'; };
  intercambio.addEventListener('change', pintarEnvio);
  const accion = h('select', { onchange: () => { estado.regla.accion = accion.value as ReglaRepetidos['accion']; } },
    h('option', { value: 'avisar' }, t('Avisar y dejar guardar marcado (Ctrl+Enter)')), h('option', { value: 'bloquear' }, t('No dejar guardar')), h('option', { value: 'guardar' }, t('Guardar marcado sin avisar')));
  accion.value = estado.regla.accion;

  // ---------- bandas ----------
  const cajaBandas = h('div', { class: 'pila-peque' });
  const pintarBandas = () => {
    const delGrupo = BANDAS.filter((b) => b.grupo === estado.grupo && b.region1);
    const permitidas = new Set(bandasElegibles(estado.actividad === 'activacion' ? 'diario' : 'concurso', estado.grupo).map((b) => b.nombre));
    poner(cajaBandas,
      h('div', { class: 'grupos-banda', role: 'group', 'aria-label': t('Rango de frecuencias') }, GRUPOS_BANDA.map((g) => {
        const n = BANDAS.filter((b) => b.grupo === g && estado.bandas.has(b.nombre)).length;
        return h('button', { type: 'button', 'aria-pressed': String(g === estado.grupo), onclick: () => { estado.grupo = g; pintarBandas(); } },
          h('strong', {}, g), h('small', {}, n ? `${n} ${n === 1 ? 'banda' : 'bandas'}` : 'ninguna'));
      })),
      h('div', { class: 'chips-cuadrados' }, delGrupo.map((b) => {
        const rango = b.hastaMhz < 1 ? `${(b.desdeMhz * 1000).toFixed(1)}–${(b.hastaMhz * 1000).toFixed(1)} kHz` : b.desdeMhz >= 1000 ? `${b.desdeMhz / 1000}–${b.hastaMhz / 1000} GHz` : `${b.desdeMhz}–${b.hastaMhz} MHz`;
        if (!permitidas.has(b.nombre)) {
          return h('button', { type: 'button', class: 'bloqueado', disabled: true, title: t('{0}: {1}, no se permite en concursos', b.nombre, b.warc ? t('banda WARC') : t('banda de 60 m')) },
            h('s', {}, b.nombre), h('small', {}, b.warc ? 'WARC' : t('no en concursos')));
        }
        const on = estado.bandas.has(b.nombre);
        return h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { on ? estado.bandas.delete(b.nombre) : estado.bandas.add(b.nombre); pintarBandas(); resumir(); } },
          h('span', {}, (on ? '✓ ' : '') + b.nombre), h('small', {}, rango));
      })),
      estado.grupo === 'HF' && estado.actividad !== 'activacion' && h('p', { class: 'nota' }, t('⊘ Las bandas WARC (30, 17 y 12 m) y 60 m no se permiten en concursos, así que no se pueden elegir. En el logbook diario sí están.')),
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
    poner(resumen, h('strong', {}, `${b.length ? b.join(' · ') : t('Ninguna banda')}  |  ${m.length ? m.join(' · ') : t('ningún modo')}`));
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
      h('option', { value: 'grupo' }, t('Por tipo: fonía · CW · digital')), h('option', { value: 'exacto' }, t('Cada modo (SSB, FM, CW, FT8…)')));
    tipoModo.value = r.modo === 'no' ? 'exacto' : r.modo;
    const cambioDia = h('select', { onchange: () => { r.dia = cambioDia.value as ReglaRepetidos['dia']; if (r.dia === 'local') r.zona = 'Europe/Madrid'; pintarRegla(); } },
      h('option', { value: 'utc' }, '00:00 UTC'), h('option', { value: 'local' }, t('00:00 hora local (España)')));
    cambioDia.value = r.dia === 'no' ? 'utc' : r.dia;
    poner(cajaRegla,
      h('div', { class: 'pastillas', role: 'group', 'aria-label': t('Reglas habituales') },
        Object.keys(PLANTILLAS).map((k) => h('button', { type: 'button', 'aria-pressed': String(k === actual), onclick: () => { Object.assign(r, PLANTILLAS[k]); pintarRegla(); } }, NOMBRES_PLANTILLA[k])),
        !actual && h('span', { class: 'pastilla-personalizada' }, t('Personalizada'))),
      h('span', { class: 'texto-2' }, t('La misma estación puntúa otra vez si cambia…')),
      h('div', { class: 'casillas' },
        casilla(t('la banda'), r.banda, (v) => { r.banda = v; }),
        casilla(t('el modo'), r.modo !== 'no', (v) => { r.modo = v ? 'exacto' : 'no'; }),
        casilla(t('el día'), r.dia !== 'no', (v) => { r.dia = v ? 'utc' : 'no'; })),
      (r.modo !== 'no' || r.dia !== 'no') && h('div', { class: 'rejilla-evento' },
        r.modo !== 'no' && etiqueta(t('Qué cuenta como modo distinto'), tipoModo),
        r.dia !== 'no' && etiqueta(t('El día cambia a las'), cambioDia)));
    puntuar();
  };

  // ---------- puntos y multiplicadores ----------
  const propio: PuntosPropios = { ...PUNTOS_PROPIOS, ...log.puntuacion?.propio };
  const cajaPuntos = h('div', { class: 'pila-peque' });
  const bloquePuntos = h('fieldset', { class: 'bloque' }, h('legend', {}, t('Puntuación')), cajaPuntos);
  const concurso = h('select', {},
    h('option', { value: '' }, t('Sin fórmula: se cuentan los QSOs')),
    h('option', { value: 'PROPIO' }, t('Fórmula propia')),
    h('optgroup', { label: t('Concursos de URE') }, CONCURSOS.filter((c) => c.grupo === 'espana').map((c) => h('option', { value: c.clave }, c.nombre))),
    h('optgroup', { label: t('Internacionales') }, CONCURSOS.filter((c) => c.grupo === 'mundo').map((c) => h('option', { value: c.clave }, c.nombre))));
  concurso.value = log.puntuacion?.concurso ?? '';
  const pintarPuntos = () => {
    const def = defConcurso(concurso.value);
    const numero = (k: 'mismoPais' | 'otroPais' | 'otroContinente') => {
      const i = h('input', { type: 'number', min: '0', max: '999', class: 'mono corto', value: String(propio[k]) });
      i.addEventListener('input', () => { propio[k] = Math.max(0, Number(i.value) || 0); });
      return i;
    };
    const mult = h('select', { onchange: () => { propio.mult = mult.value as PuntosPropios['mult']; pintarPuntos(); } },
      MULTS_PROPIOS.map((m) => h('option', { value: m }, m === 'ninguno' ? t('Ninguno: solo puntos') : NOMBRES_MULT[m])));
    mult.value = propio.mult;
    poner(cajaPuntos, etiqueta(t('Concurso'), concurso, t('Al elegir uno se ponen sus bandas, modos, repetidos e intercambio.')),
      def && h('p', { class: 'nota' }, t('Multiplicadores: {0}. Cuentan {1}.', def.tipos.map((x) => NOMBRES_MULT[x]).join(', '), def.porBanda ? t('una vez por banda') : t('una sola vez en todo el concurso')), ' ',
        h('a', { href: def.bases, target: '_blank', rel: 'noopener noreferrer' }, t('Bases ({0})', def.edicion)), '. ', t('Compruébalas antes de cada edición: pueden cambiar.')),
      concurso.value === 'PROPIO' && h('div', { class: 'rejilla-evento' },
        etiqueta(t('Puntos: mismo país'), numero('mismoPais')), etiqueta(t('Puntos: otro país'), numero('otroPais')), etiqueta(t('Puntos: otro continente'), numero('otroContinente')),
        etiqueta(t('Multiplicadores'), mult)),
      concurso.value === 'PROPIO' && propio.mult !== 'ninguno' && h('div', { class: 'casillas' },
        h('label', { class: 'casilla-caja' }, h('input', { type: 'checkbox', checked: propio.porBanda, onchange: (e: Event) => { propio.porBanda = (e.target as HTMLInputElement).checked; } }), t('Los multiplicadores cuentan en cada banda'))));
  };
  concurso.addEventListener('change', () => {
    const def = defConcurso(concurso.value);
    if (def) {
      estado.bandas = new Set(def.bandas); estado.modos = new Set(def.modos); estado.grupo = 'HF';
      Object.assign(estado.regla, def.regla);
      if (!nombre.value.trim() || CONCURSOS.some((c) => c.nombre === nombre.value)) nombre.value = def.nombre;
      const i = intercambioDe(def, estacion.value, datos);
      intercambio.value = i.tipo; envio.value = i.envio ?? '';
      pintarBandas(); pintarModos(); resumir(); pintarRegla(); pintarEnvio();
    }
    pintarPuntos();
  });

  // ---------- panel «Así puntúa» con casos calculados por el núcleo ----------
  const casos = h('div', { class: 'pila-peque' });
  function puntuar(): void {
    const r = estado.regla;
    const base: Qso = { id: 'base', logId: log.id, indicativo: 'EA1AAA', inicioUtc: '2026-09-12T10:00:00Z', banda: '40m', modo: 'CW', rstEnv: '599', rstRec: '599', origen: 'tecleado' };
    const prueba = (texto: string, cambios: Partial<Qso>) => {
      const rep = decidirRepetido([base], { ...base, id: 'nuevo', ...cambios }, r).repetido;
      return h('li', {}, h('span', { class: 'mono' }, texto), h('span', { class: rep ? 'insignia mal' : 'insignia bien' }, rep ? t('Repetido') : t('Puntúa')));
    };
    const partes = [r.banda && t('banda'), r.modo === 'exacto' ? t('modo') : r.modo === 'grupo' ? t('tipo de modo') : '', r.dia !== 'no' && t('día')].filter(Boolean) as string[];
    poner(casos,
      h('strong', {}, partes.length ? t('Un contacto por {0}.', partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1) : partes[0]) : t('Un solo contacto con cada estación en todo el evento.')),
      h('span', { class: 'suave' }, t('Ya tienes en el log: '), h('span', { class: 'mono texto' }, t('EA1AAA · 40m CW · sábado'))),
      h('ul', { class: 'casos' },
        prueba(t('EA1AAA · 40m CW · sábado'), { inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba(t('EA1AAA · 20m CW · sábado'), { banda: '20m', inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba(t('EA1AAA · 40m SSB · sábado'), { modo: 'SSB', inicioUtc: '2026-09-12T15:00:00Z' }),
        prueba('EA1AAA · 40m CW · domingo', { inicioUtc: '2026-09-13T10:00:00Z' })));
  }

  // ---------- panel «Así se exportará»: un QSO de ejemplo por el exportador real ----------
  const vista = h('pre', { class: 'vista-previa corta' });
  function previsualizarLuego(): void { queueMicrotask(previsualizar); }
  function previsualizar(): void {
    const ejemplo: Qso = { id: 'ej', logId: log.id, indicativo: 'DL1ABC', inicioUtc: '2026-09-12T10:00:00Z', banda: '20m', modo: 'SSB', rstEnv: '59', rstRec: '59', origen: 'tecleado' };
    const prueba: Log = { ...log, indicativoEstacion: estacion.value || log.indicativoEstacion, actividad: estado.actividad, referencias: referencias() };
    const texto = exportarAdi(prueba, perfil, [ejemplo]);
    const registro = texto.slice(texto.indexOf('<EOH>') + 5).trim();
    vista.textContent = registro.replace(/\s*</g, '\n<').trim();
  }

  const error = h('p', { class: 'mensaje error', role: 'alert', hidden: true });
  const form = h('form', { class: 'tarjeta formulario-evento', novalidate: true, id: 'form-evento' },
    h('fieldset', { class: 'bloque' }, h('legend', {}, t('Qué es')), cajaTipo),
    h('div', { class: 'rejilla-evento' },
      etiqueta(t('Indicativo del evento'), estacion, t('Va a STATION_CALLSIGN en ADIF y a CALLSIGN en Cabrillo.')),
      etiqueta(t('Nombre del evento'), nombre),
      etiqueta(t('Inicio (UTC, opcional)'), inicio), etiqueta(t('Fin (UTC, opcional)'), fin),
      etiqueta(t('Locator de la estación'), locator), etiqueta(t('Club organizador'), club)),
    bloquePuntos,
    h('fieldset', { class: 'bloque' }, h('legend', {}, t('Bandas a operar')), cajaBandas),
    h('fieldset', { class: 'bloque' }, h('legend', {}, t('Modos')), cajaModos, resumen),
    h('fieldset', { class: 'bloque' }, h('legend', {}, t('Contactos repetidos')), cajaRegla),
    h('div', { class: 'rejilla-evento' }, etiqueta(t('Si es repetido'), accion), bloqueIntercambio),
    error);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fallo = (t: string, el?: HTMLElement) => { error.textContent = '✖ ' + t; error.hidden = false; (el ?? error).focus?.(); error.scrollIntoView({ block: 'nearest' }); };
    if (!/^[A-Z0-9/]{3,}$/.test(estacion.value)) return fallo(t('Falta el indicativo del evento.'), estacion);
    if (!nombre.value.trim()) return fallo(t('Ponle un nombre al concurso o activación.'), nombre);
    if (estado.actividad === 'activacion') {
      if (!marcados.size) return fallo(t('Elige al menos un programa: POTA, SOTA, WWFF, un diploma u «Otro diploma».'));
      for (const p of PROGRAMAS) {
        if (!marcados.has(p.clave)) continue;
        const v = refs[p.clave].value;
        if (p.programa === 'OTRO') {
          if (!otroNombre.value.trim()) return fallo(t('Pon el nombre del diploma (por ejemplo, sus siglas): es lo que va en MY_SIG.'), otroNombre);
          if (!v) return fallo(t('Falta tu referencia en ese diploma.'), refs.otro);
          continue;
        }
        if (!v) return fallo(t('Falta tu referencia {0}, por ejemplo {1}.', p.programa, p.ejemplo), refs[p.clave]);
        if (!p.patron!.test(v)) return fallo(t('«{0}» no parece una referencia {1}: se escribe como {2}.', v, p.programa, p.ejemplo), refs[p.clave]);
      }
    }
    if (!estado.bandas.size) return fallo(t('Elige al menos una banda.'));
    if (!estado.modos.size) return fallo(t('Elige al menos un modo.'));
    log.nombre = nombre.value.trim();
    log.indicativoEstacion = estacion.value;
    log.locator = locator.value.trim().toUpperCase() || undefined;
    log.club = club.value.trim().toUpperCase() || undefined;
    log.inicio = aIso(inicio.value);
    log.fin = aIso(fin.value);
    log.intercambio = intercambio.value as Intercambio;
    log.intercambioEnviado = campoEnvio.hidden ? undefined : envio.value.trim() || undefined;
    // Con otro concurso, el nombre que se guardó para el Cabrillo ya no vale.
    if (concurso.value !== (log.puntuacion?.concurso ?? '')) delete log.cabeceraCabrillo?.contest;
    log.puntuacion = concurso.value ? { concurso: concurso.value as ClaveConcurso, propio: concurso.value === 'PROPIO' ? propio : undefined } : undefined;
    log.bandas = BANDAS.filter((b) => estado.bandas.has(b.nombre) && (b.concurso || estado.actividad === 'activacion')).map((b) => b.nombre);
    log.modos = MODOS_ELEGIBLES.filter((m) => estado.modos.has(m.nombre)).map((m) => m.nombre);
    log.reglaRepetidos = estado.regla;
    log.actividad = estado.actividad;
    log.referencias = referencias();
    if (log.actividad === 'activacion') { log.intercambio = 'rst'; delete log.intercambioEnviado; delete log.puntuacion; }
    await guardarLog(JSON.parse(JSON.stringify(log)));
    await guardarUltimoLog(log.id);
    location.hash = '#/log/' + log.id;
  });

  const aside = h('aside', { class: 'col-estrecha', style: 'flex-basis: 300px' },
    h('section', { class: 'tarjeta panel-lateral' }, h('span', { class: 'antetitulo' }, t('Así puntúa')), casos),
    h('section', { class: 'tarjeta panel-lateral' }, h('span', { class: 'antetitulo' }, t('Así se exportará')), vista,
      h('span', { class: 'suave' }, t('El operador eres tú ({0}, de tu perfil). Este evento tiene su propio log, separado del diario.', perfil.indicativo))),
    h('div', { class: 'acciones' },
      h('a', { href: existente ? '#/log/' + log.id : '#/' }, t('Cancelar')),
      h('button', { type: 'submit', form: 'form-evento', class: 'principal grande' }, existente ? t('Guardar cambios') : t('Crear y empezar →'))),
    existente && h('section', { class: 'tarjeta panel-lateral zona-peligro' }, h('span', { class: 'antetitulo' }, t('Eliminar')),
      h('span', { class: 'suave' }, t('Borra este evento y todos sus QSOs de este navegador.')),
      botonEliminar(log, perfil, () => { location.hash = '#/'; }, t('Eliminar este log…'))));

  poner(bloqueIntercambio, etiqueta(t('Intercambio'), intercambio), campoEnvio);
  pintarEnvio(); pintarPuntos(); pintarTipo(); pintarBandas(); pintarModos(); resumir(); pintarRegla();
  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('h1', {}, existente ? t('Configurar «{0}»', log.nombre) : t('Nuevo concurso o activación')),
      h('p', {}, t('Indicativo, fechas, bandas, modos y cómo se cuentan los repetidos. Se puede cambiar después.'))),
    h('div', { class: 'columnas' }, h('div', { class: 'col-ancha' }, form), aside));
}
