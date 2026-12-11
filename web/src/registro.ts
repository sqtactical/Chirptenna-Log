// Chirptenna Log web — pantalla de registro de QSOs.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Teclado: Enter guarda · Ctrl+Enter guarda aunque sea repetido · Esc limpia.
// Cada QSO se guarda en IndexedDB al momento.

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';
import { BANDAS, GRUPOS_BANDA, MODOS_ELEGIBLES, bandasElegibles, bandaDeFrecuencia, bandaPermitida, datosBanda, nombreModo, type GrupoBanda, type ModoElegible } from '../../nucleo/src/bandas.ts';
import { resolverDxcc, comprobarEspecial, nivelRareza, urlQrz, normalizar } from '../../nucleo/src/indicativos.ts';
import { decidirRepetido, vecesTrabajado } from '../../nucleo/src/repetidos.ts';
import { qsosDeLog, guardarQso, guardarLog, guardarUltimoLog } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { h, poner, avisar, grupoBotones, uuid } from './ui.ts';

/** Frecuencias sugeridas (MHz) por banda y modo. Solo las de uso claro; si no hay, se escribe a mano. */
const SUGERIDAS: Record<string, number> = {
  '160m FT8': 1.84, '80m FT8': 3.573, '40m FT8': 7.074, '30m FT8': 10.136, '20m FT8': 14.074, '17m FT8': 18.1,
  '15m FT8': 21.074, '12m FT8': 24.915, '10m FT8': 28.074, '6m FT8': 50.313, '2m FT8': 144.174, '70cm FT8': 432.174,
  '80m FT4': 3.575, '40m FT4': 7.0475, '20m FT4': 14.08, '15m FT4': 21.14, '10m FT4': 28.18,
  '10m FM': 29.6, '2m FM': 145.5, '70cm FM': 433.5,
  '2m SSB': 144.3, '70cm SSB': 432.2, '2m CW': 144.05, '70cm CW': 432.05,
};

const RST_POR_DEFECTO = (m: ModoElegible) => (m.tipo === 'Digital' ? '-10' : m.tipo === 'Telegrafía' ? '599' : '59');
const HORA = /^([01]\d|2[0-3]):?([0-5]\d)$/;

export async function pantallaRegistro(perfil: Perfil, log: Log): Promise<{ el: HTMLElement; enfocar: () => void; limpiar: () => void }> {
  await guardarUltimoLog(log.id);
  const datos = await cargarDatos();
  let qsos = await qsosDeLog(log.id);
  const concurso = log.tipo === 'concurso';

  // Bandas y modos que se ofrecen: los del evento, o todas en el diario.
  const bandasLog = concurso && log.bandas?.length ? BANDAS.filter((b) => log.bandas!.includes(b.nombre)) : bandasElegibles('diario');
  const modosLog = concurso && log.modos?.length ? MODOS_ELEGIBLES.filter((m) => log.modos!.includes(m.nombre)) : MODOS_ELEGIBLES;
  const ultimo = qsos.filter((q) => !q.borrado).at(-1);
  const sel = {
    banda: (ultimo && bandasLog.find((b) => b.nombre === ultimo.banda)?.nombre) ?? bandasLog[0]?.nombre ?? '20m',
    modo: (ultimo && modosLog.find((m) => m.nombre === nombreModo(ultimo.modo, ultimo.submodo))) ?? modosLog[0],
    grupo: 'HF' as GrupoBanda,
  };
  sel.grupo = datosBanda(sel.banda)?.grupo ?? 'HF';

  // ---------- controles ----------
  const cajaBanda = h('div', { class: 'selector' });
  const cajaModo = h('div', { class: 'selector' });
  const frec = h('input', { class: 'mono', inputmode: 'decimal', autocomplete: 'off', placeholder: 'MHz', 'aria-label': 'Frecuencia en MHz', size: '9' });
  const ind = h('input', { class: 'mono indicativo', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', placeholder: 'Indicativo', 'aria-label': 'Indicativo' });
  const rstEnv = h('input', { class: 'mono corto', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'RST enviado' });
  const rstRec = h('input', { class: 'mono corto', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'RST recibido' });
  const intEnv = h('input', { class: 'mono corto', autocomplete: 'off', 'aria-label': 'Intercambio enviado' });
  const intRec = h('input', { class: 'mono corto', autocomplete: 'off', 'aria-label': 'Intercambio recibido' });
  const hora = h('input', { class: 'mono corto', inputmode: 'numeric', autocomplete: 'off', placeholder: 'ahora', 'aria-label': 'Hora UTC (vacío = ahora)', maxlength: '5' });
  const fecha = h('input', { type: 'date', 'aria-label': 'Fecha UTC' });
  const notas = h('input', { autocomplete: 'off', placeholder: 'Notas', 'aria-label': 'Notas' });
  const info = h('div', { class: 'info-indicativo', 'aria-live': 'polite' });
  const mensaje = h('p', { class: 'mensaje', role: 'alert', hidden: true });
  const lista = h('tbody');
  const contador = h('span', { class: 'suave' });
  const reloj = h('span', { class: 'mono reloj' });

  const conIntercambio = concurso && log.intercambio && log.intercambio !== 'rst';
  const etiquetaInt = log.intercambio === 'rst-serie' ? 'N.º' : 'Prov.';

  const pintarBanda = () => {
    const grupos = GRUPOS_BANDA.filter((g) => bandasLog.some((b) => b.grupo === g));
    poner(cajaBanda,
      grupos.length > 1 && grupoBotones(grupos.map((g) => ({ valor: g, texto: g })), sel.grupo, (g) => { sel.grupo = g; pintarBanda(); }, 'Rango'),
      h('div', { class: 'chips' }, bandasLog.filter((b) => b.grupo === sel.grupo).map((b) =>
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(b.nombre === sel.banda), onclick: () => elegirBanda(b.nombre, true) }, b.nombre))));
  };
  const pintarModo = () => poner(cajaModo, h('div', { class: 'chips' }, modosLog.map((m) =>
    h('button', { type: 'button', class: 'chip', 'aria-pressed': String(m === sel.modo), onclick: () => elegirModo(m) }, m.nombre))));

  const sugerir = () => {
    const s = SUGERIDAS[`${sel.banda} ${sel.modo.nombre}`];
    frec.placeholder = s ? String(s) : 'MHz';
    frec.title = s ? `Sugerida para ${sel.banda} ${sel.modo.nombre}: ${s} MHz (escríbela o déjala vacía)` : `Sin frecuencia sugerida para ${sel.banda} ${sel.modo.nombre}: escribe la del repetidor o la acordada.`;
  };
  const elegirBanda = (b: string, borrarFrec: boolean) => {
    sel.banda = b;
    sel.grupo = datosBanda(b)?.grupo ?? sel.grupo;
    if (borrarFrec) frec.value = '';
    pintarBanda(); sugerir(); comprobar(); ind.focus();
  };
  const elegirModo = (m: ModoElegible) => {
    const rstAntes = RST_POR_DEFECTO(sel.modo);
    sel.modo = m;
    if (!rstEnv.value || rstEnv.value === rstAntes) rstEnv.value = RST_POR_DEFECTO(m);
    if (!rstRec.value || rstRec.value === rstAntes) rstRec.value = RST_POR_DEFECTO(m);
    pintarModo(); sugerir(); comprobar(); ind.focus();
  };

  frec.addEventListener('input', () => {
    const f = Number(frec.value.replace(',', '.'));
    const b = frec.value && Number.isFinite(f) ? bandaDeFrecuencia(f) : null;
    if (b && b !== sel.banda) { sel.banda = b; sel.grupo = datosBanda(b)?.grupo ?? sel.grupo; pintarBanda(); sugerir(); }
    comprobar();
  });

  // ---------- comprobaciones mientras se escribe ----------
  function borrador(): Qso | null {
    const call = normalizar(ind.value);
    if (!call) return null;
    const f = frec.value ? Number(frec.value.replace(',', '.')) : undefined;
    const ahora = new Date();
    const dia = fecha.value || ahora.toISOString().slice(0, 10);
    const m = HORA.exec(hora.value.trim());
    const inicioUtc = m ? `${dia}T${m[1]}:${m[2]}:00Z` : `${dia}T${ahora.toISOString().slice(11, 16)}:00Z`;
    const q: Qso = {
      id: uuid(), logId: log.id, indicativo: call, inicioUtc, banda: sel.banda,
      modo: sel.modo.modo, rstEnv: rstEnv.value.trim(), rstRec: rstRec.value.trim(), origen: 'tecleado',
    };
    if (sel.modo.submodo) q.submodo = sel.modo.submodo;
    if (f !== undefined && Number.isFinite(f)) q.frecuenciaMhz = f;
    if (intEnv.value.trim()) q.intercambioEnv = intEnv.value.trim().toUpperCase();
    if (intRec.value.trim()) q.intercambioRec = intRec.value.trim().toUpperCase();
    if (notas.value.trim()) q.notas = notas.value.trim();
    if (hora.value.trim()) { q.horaApuntada = hora.value.trim(); q.referencia = 'utc'; }
    const r = resolverDxcc(datos.cty, call, datos.especiales);
    if (r) { if (r.entidad.dxcc) q.dxcc = r.entidad.dxcc; q.pais = r.entidad.nombre; q.zonaCq = r.cq; }
    return q;
  }

  function problemas(q: Qso | null): { error?: string; aviso?: string } {
    if (hora.value.trim() && !HORA.test(hora.value.trim())) return { error: 'Hora no válida: escribe HHMM o HH:MM en UTC, o déjala vacía para usar la de ahora.' };
    if (frec.value) {
      const f = Number(frec.value.replace(',', '.'));
      if (!Number.isFinite(f) || !bandaDeFrecuencia(f)) return { error: `${frec.value} MHz no está en ninguna banda de radioaficionado.` };
    }
    if (concurso && !bandaPermitida('concurso', sel.banda)) return { aviso: `${sel.banda} no se permite en concursos.` };
    if (concurso && log.bandas?.length && !log.bandas.includes(sel.banda)) return { aviso: `${sel.banda} está fuera de las bandas del evento.` };
    if (q && !/^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(q.indicativo)) return { error: 'El indicativo solo puede llevar letras, cifras y /.' };
    return {};
  }

  function comprobar(): void {
    const q = borrador();
    const p = problemas(q);
    mensaje.hidden = !p.error && !p.aviso;
    mensaje.className = 'mensaje ' + (p.error ? 'error' : 'aviso');
    mensaje.textContent = p.error ? '✖ ' + p.error : p.aviso ? '⚠ ' + p.aviso : '';
    if (!q) { poner(info, h('span', { class: 'suave' }, concurso ? 'Escribe el indicativo y pulsa Enter.' : 'Escribe el indicativo y pulsa Enter. Ctrl+Mayús+N: modo noche.')); return; }
    const r = resolverDxcc(datos.cty, q.indicativo, datos.especiales);
    const esp = comprobarEspecial(datos.especiales, q.indicativo);
    const rara = r ? nivelRareza(datos.rareza, r.entidad) : null;
    const partes: (HTMLElement | string | false | null)[] = [];
    partes.push(r ? h('span', { class: 'pais' }, h('strong', {}, r.entidad.nombre), ` · ${r.entidad.prefijo} · CQ ${r.cq} · ${r.entidad.continente}`, r.wae && h('span', { class: 'suave' }, ` (WAE: ${r.wae.nombre})`))
      : h('span', { class: 'suave' }, q.indicativo.includes('/MM') || q.indicativo.includes('/AM') ? 'Marítimo o aéreo: sin país DXCC' : 'País desconocido'));
    if (rara) partes.push(h('span', { class: 'etiqueta ' + (rara.nivel === 'muy raro' ? 'muy-rara' : 'rara'), title: rara.motivo }, rara.nivel === 'muy raro' ? '★★ Muy raro' : '★ Raro'));
    if (esp) partes.push(h('span', { class: 'etiqueta especial', title: esp.motivo + (esp.fuente ? ` (${esp.fuente})` : '') }, esp.etiqueta));
    if (concurso && log.reglaRepetidos && !p.error) {
      const d = decidirRepetido(qsos, q, log.reglaRepetidos);
      if (d.repetido) partes.push(h('span', { class: 'etiqueta repetido' }, `⚠ Repetido: ya a las ${d.anterior.inicioUtc.slice(11, 16)} UTC del ${d.anterior.inicioUtc.slice(0, 10)} en ${d.anterior.banda} ${nombreModo(d.anterior.modo, d.anterior.submodo)}`));
    } else if (!concurso) {
      const n = vecesTrabajado(qsos, q.indicativo);
      if (n) partes.push(h('span', { class: 'etiqueta' }, `Trabajado ${n} ${n === 1 ? 'vez' : 'veces'}`));
    }
    partes.push(h('a', { href: urlQrz(q.indicativo), target: '_blank', rel: 'noopener noreferrer', class: 'qrz' }, 'QRZ ↗'));
    poner(info, partes);
  }
  for (const c of [ind, rstEnv, rstRec, hora, fecha, intEnv, intRec]) c.addEventListener('input', comprobar);
  ind.addEventListener('input', () => { const p = ind.selectionStart; ind.value = ind.value.toUpperCase().replace(/\s/g, ''); ind.setSelectionRange(p, p); });

  // ---------- guardar ----------
  const siguienteSerie = () => String(qsos.filter((q) => !q.borrado).length + 1).padStart(3, '0');
  function limpiarCampos(): void {
    ind.value = ''; intRec.value = ''; notas.value = ''; hora.value = '';
    rstEnv.value = RST_POR_DEFECTO(sel.modo); rstRec.value = RST_POR_DEFECTO(sel.modo);
    if (log.intercambio === 'rst-serie') intEnv.value = siguienteSerie();
    comprobar(); ind.focus();
  }

  async function guardar(forzar: boolean): Promise<void> {
    const q = borrador();
    if (!q) { ind.focus(); return; }
    const p = problemas(q);
    if (p.error) { comprobar(); return; }
    if (!q.rstEnv || !q.rstRec) { mensaje.hidden = false; mensaje.className = 'mensaje error'; mensaje.textContent = '✖ Falta el RST.'; (q.rstEnv ? rstRec : rstEnv).focus(); return; }
    if (conIntercambio && !q.intercambioRec) { mensaje.hidden = false; mensaje.className = 'mensaje error'; mensaje.textContent = `✖ Falta ${log.intercambio === 'rst-serie' ? 'el número' : 'la provincia'} que te han pasado.`; intRec.focus(); return; }
    if (concurso && log.reglaRepetidos) {
      const d = decidirRepetido(qsos, q, log.reglaRepetidos);
      if (d.repetido) {
        if (d.accion === 'bloquear') { avisar(`No se guarda: ${q.indicativo} ya está en ${d.anterior.banda} a las ${d.anterior.inicioUtc.slice(11, 16)} UTC.`); return; }
        if (d.accion === 'avisar' && !forzar) { avisar(`${q.indicativo} es repetido. Ctrl+Enter para guardarlo marcado, Esc para borrarlo.`); return; }
        q.repetido = true;
      }
    }
    q.creado = new Date().toISOString();
    await guardarQso(q);
    qsos = await qsosDeLog(log.id);
    pintarLista();
    avisar(`✓ ${q.indicativo} guardado${q.repetido ? ' (marcado como repetido)' : ''}`);
    limpiarCampos();
  }

  const formulario = h('form', { class: 'tarjeta entrada', autocomplete: 'off', onsubmit: (e: Event) => { e.preventDefault(); void guardar(false); } },
    h('div', { class: 'fila-selector' }, h('span', { class: 'etiqueta-fila' }, 'Banda'), cajaBanda),
    h('div', { class: 'fila-selector' }, h('span', { class: 'etiqueta-fila' }, 'Modo'), cajaModo),
    h('div', { class: 'fila-campos' },
      h('label', { class: 'mini' }, 'Frec.', frec),
      h('label', { class: 'mini crece' }, 'Indicativo', ind),
      h('label', { class: 'mini' }, 'RST env', rstEnv),
      h('label', { class: 'mini' }, 'RST rec', rstRec),
      conIntercambio && h('label', { class: 'mini' }, etiquetaInt + ' env', intEnv),
      conIntercambio && h('label', { class: 'mini' }, etiquetaInt + ' rec', intRec),
      h('label', { class: 'mini' }, 'Hora UTC', hora),
      h('label', { class: 'mini' }, 'Fecha UTC', fecha),
      h('button', { type: 'submit', class: 'principal' }, 'Guardar ↵')),
    h('div', { class: 'fila-campos' }, h('label', { class: 'mini crece' }, 'Notas', notas)),
    info, mensaje);

  formulario.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void guardar(true); }
    else if (e.key === 'Escape') { e.preventDefault(); limpiarCampos(); }
  });

  // ---------- lista de QSOs ----------
  function pintarLista(): void {
    const vivos = qsos.filter((q) => !q.borrado);
    contador.textContent = `${vivos.length} QSOs`;
    poner(lista, vivos.slice().reverse().slice(0, 300).map((q) => h('tr', { class: q.repetido ? 'repetido' : undefined },
      h('td', { class: 'mono' }, q.inicioUtc.slice(5, 10).replace('-', '/') + ' ' + q.inicioUtc.slice(11, 16)),
      h('td', { class: 'mono fuerte' }, q.indicativo),
      h('td', {}, q.banda),
      h('td', {}, nombreModo(q.modo, q.submodo)),
      h('td', { class: 'mono' }, q.frecuenciaMhz ?? ''),
      h('td', { class: 'mono' }, q.rstEnv + ' / ' + q.rstRec),
      conIntercambio ? h('td', { class: 'mono' }, (q.intercambioEnv ?? '') + ' / ' + (q.intercambioRec ?? '')) : null,
      h('td', {}, q.pais ?? '', q.repetido && h('span', { class: 'etiqueta repetido' }, 'repetido')),
      h('td', { class: 'suave' }, q.notas ?? ''),
      h('td', {}, h('button', { type: 'button', class: 'enlace', title: 'Borrar este QSO', 'aria-label': `Borrar ${q.indicativo}`, onclick: () => borrar(q) }, '✕')))));
    if (!vivos.length) poner(lista, h('tr', {}, h('td', { colspan: '10', class: 'suave vacio' }, 'Aún no hay QSOs en este log.')));
  }
  async function borrar(q: Qso): Promise<void> {
    q.borrado = new Date().toISOString();
    await guardarQso(q);
    qsos = await qsosDeLog(log.id);
    pintarLista();
    avisar(`${q.indicativo} borrado`, { texto: 'Deshacer', accion: async () => { delete q.borrado; await guardarQso(q); qsos = await qsosDeLog(log.id); pintarLista(); } });
  }

  const cerrar = async () => {
    if (!confirm(`¿Cerrar «${log.nombre}»? Se puede seguir exportando; para añadir QSOs habrá que volver a abrirlo.`)) return;
    log.estado = 'cerrado'; await guardarLog(log); location.hash = '#/';
  };

  const el = h('div', { class: 'pila' },
    h('div', { class: 'barra' },
      h('div', {}, h('span', { class: 'antetitulo' }, concurso ? 'Concurso o activación' : 'Logbook diario'), h('h1', {}, log.nombre, ' ', contador)),
      h('div', { class: 'acciones-fila' }, reloj,
        concurso && h('a', { href: '#/evento/' + log.id }, 'Configurar'),
        h('a', { href: '#/exportar/' + log.id, class: 'boton' }, 'Importar / exportar'),
        concurso && log.estado === 'abierto' && h('button', { type: 'button', class: 'enlace', onclick: cerrar }, 'Cerrar'),
        h('a', { href: '#/' }, 'Inicio'))),
    log.estado === 'cerrado' ? h('div', { class: 'mensaje aviso' }, 'Este log está cerrado. ', h('button', { type: 'button', class: 'enlace', onclick: async () => { log.estado = 'abierto'; await guardarLog(log); location.reload(); } }, 'Volver a abrirlo')) : formulario,
    h('div', { class: 'tarjeta tabla-qsos' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Fecha · UTC', 'Indicativo', 'Banda', 'Modo', 'MHz', 'RST', conIntercambio ? 'Intercambio' : null, 'País', 'Notas', ''].filter((x) => x !== null).map((t) => h('th', { scope: 'col' }, t)))),
      lista)),
  );

  rstEnv.value = RST_POR_DEFECTO(sel.modo); rstRec.value = RST_POR_DEFECTO(sel.modo);
  if (log.intercambio === 'rst-serie') intEnv.value = siguienteSerie();
  pintarBanda(); pintarModo(); sugerir(); pintarLista(); comprobar();

  const tic = () => { reloj.textContent = new Date().toISOString().slice(11, 16) + ' UTC'; };
  tic();
  const intervalo = setInterval(tic, 10000);
  return { el, enfocar: () => ind.focus(), limpiar: () => clearInterval(intervalo) };
}
