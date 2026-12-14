// Chirptenna Log web — pantalla de registro de QSOs (diario y concurso), como en el prototipo de escritorio.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Teclado: Enter guarda · Ctrl+Enter guarda aunque sea repetido · Esc limpia ·
// Alt+B banda · Alt+M modo · Alt+F frecuencia · Alt+Q abre QRZ.
// Cada QSO se guarda en IndexedDB al momento.

import type { Log, Perfil, Qso, ReglaRepetidos } from '../../nucleo/src/tipos.ts';
import { BANDAS, MODOS_ELEGIBLES, TIPOS_MODO, bandasElegibles, bandaDeFrecuencia, bandaPermitida, nombreModo, rstPorDefecto, type ModoElegible } from '../../nucleo/src/bandas.ts';
import { resolverDxcc, comprobarEspecial, nivelRareza, urlQrz, normalizar } from '../../nucleo/src/indicativos.ts';
import { decidirRepetido, vecesTrabajado } from '../../nucleo/src/repetidos.ts';
import { trabajadoAntes, type Trabajado } from '../../nucleo/src/trabajado.ts';
import { qsosDeLog, guardarQso, guardarQsos, guardarLog, guardarUltimoLog, leerUltimaExportacion } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { h, poner, avisar, uuid, icono } from './ui.ts';
import { selectorDosPasos, opcionesAgrupadas, opcionesBanda, opcionesModo, gruposBanda, gruposModo, grupoDeBanda, grupoDeModo } from './selector.ts';
import { editarQso, recalcularRepetidos } from './editar.ts';
import { panelPaises } from './paises.ts';
import { esActivacion, programasDe, leerReferencias, textoReferencias, normalizarLocator, distanciaRumbo, definicion, refsAQso, refsDeQso } from '../../nucleo/src/referencias.ts';

/** Frecuencias sugeridas (MHz) por banda y modo. Solo las de uso claro; si no hay, se escribe a mano. */
const SUGERIDAS: Record<string, number> = {
  '160m FT8': 1.84, '80m FT8': 3.573, '40m FT8': 7.074, '30m FT8': 10.136, '20m FT8': 14.074, '17m FT8': 18.1,
  '15m FT8': 21.074, '12m FT8': 24.915, '10m FT8': 28.074, '6m FT8': 50.313, '2m FT8': 144.174, '70cm FT8': 432.174,
  '80m FT4': 3.575, '40m FT4': 7.0475, '20m FT4': 14.08, '15m FT4': 21.14, '10m FT4': 28.18,
  '10m FM': 29.6, '2m FM': 145.5, '70cm FM': 433.5,
  '2m SSB': 144.3, '70cm SSB': 432.2, '2m CW': 144.05, '70cm CW': 432.05,
};

const RST_POR_DEFECTO = (m: ModoElegible) => rstPorDefecto(m);
const HORA = /^([01]\d|2[0-3]):?([0-5]\d)$/;
const HORA_MS = 3600000;

/** «1 por banda, modo y día» a partir de la regla del evento. */
function textoRegla(r: ReglaRepetidos): string {
  const partes = [r.banda && 'banda', r.modo === 'exacto' ? 'modo' : r.modo === 'grupo' ? 'tipo de modo' : '', r.dia !== 'no' && 'día'].filter(Boolean) as string[];
  if (!partes.length) return '1 en todo el concurso';
  return '1 por ' + (partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1) : partes[0]);
}

/** «17:12» si es de hoy; «12/09 17:12» si es de otro día. */
function cuando(iso: string): string {
  const hoy = new Date().toISOString().slice(0, 10);
  const hm = iso.slice(11, 16);
  return iso.slice(0, 10) === hoy ? hm : `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${hm}`;
}

export async function pantallaRegistro(perfil: Perfil, log: Log): Promise<{ el: HTMLElement; enfocar: () => void; limpiar: () => void }> {
  await guardarUltimoLog(log.id);
  const datos = await cargarDatos();
  const ultimaExportacion = await leerUltimaExportacion();
  let qsos = await qsosDeLog(log.id);
  const concurso = log.tipo === 'concurso';
  const vivos = () => qsos.filter((q) => !q.borrado);

  // Bandas y modos que se ofrecen: los del evento, o todos en el diario.
  const bandasLog = concurso && log.bandas?.length ? BANDAS.filter((b) => log.bandas!.includes(b.nombre)) : bandasElegibles('diario');
  const modosLog = concurso && log.modos?.length ? MODOS_ELEGIBLES.filter((m) => log.modos!.includes(m.nombre)) : MODOS_ELEGIBLES;
  const ultimo = vivos().at(-1);
  const sel = {
    banda: (ultimo && bandasLog.find((b) => b.nombre === ultimo.banda)?.nombre) ?? (bandasLog.find((b) => b.nombre === '20m') ?? bandasLog[0])?.nombre ?? '20m',
    modo: (ultimo && modosLog.find((m) => m.nombre === nombreModo(ultimo.modo, ultimo.submodo))) ?? modosLog.find((m) => m.nombre === 'FT8') ?? modosLog[0],
  };

  // ---------- controles ----------
  // Diario: listas desplegables agrupadas. Concurso: grupo y luego banda o modo, en botones.
  const selBanda = h('select', { id: 'r-banda', title: 'Banda · Alt+B' });
  const selModo = h('select', { id: 'r-modo', title: 'Modo · Alt+M' }, opcionesAgrupadas(gruposModo(), opcionesModo(modosLog)));
  const pasosBanda = selectorDosPasos('Banda', gruposBanda(), opcionesBanda(bandasLog), grupoDeBanda, (b) => elegirBanda(b, true));
  const pasosModo = selectorDosPasos('Modo', gruposModo(), opcionesModo(modosLog), grupoDeModo, (n) => { const m = modosLog.find((x) => x.nombre === n); if (m) elegirModo(m); });
  const frec = h('input', { id: 'r-frec', class: 'mono', inputmode: 'decimal', autocomplete: 'off', placeholder: 'MHz', title: 'Frecuencia · Alt+F' });
  const ind = h('input', { id: 'r-ind', class: 'indicativo', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
  const rstEnv = h('input', { id: 'r-rste', inputmode: 'numeric', autocomplete: 'off' });
  const rstRec = h('input', { id: 'r-rstr', inputmode: 'numeric', autocomplete: 'off' });
  const intEnv = h('input', { id: 'r-inte', autocomplete: 'off' });
  const intRec = h('input', { id: 'r-intr', autocomplete: 'off' });
  const hora = h('input', { id: 'r-hora', class: 'mono', inputmode: 'numeric', autocomplete: 'off', placeholder: 'ahora', maxlength: '5', title: 'Vacío = la hora de ahora en UTC (la que se ve en gris). Escribe HHMM o HH:MM para apuntar otra.' });
  const fecha = h('input', { id: 'r-fecha', type: 'date', title: 'Hoy en UTC: cambia sola a las 00:00 UTC. Cámbiala para apuntar otro día; vacía vuelve a hoy.' });
  // La fecha se rellena sola con la de hoy (UTC) y avanza a medianoche, salvo que se haya puesto otra a mano.
  const hoyUtc = () => new Date().toISOString().slice(0, 10);
  let fechaManual = false;
  const ponerFechaAuto = () => {
    if (!fechaManual && fecha.value !== hoyUtc()) fecha.value = hoyUtc();
    hora.placeholder = new Date().toISOString().slice(11, 16);
  };
  fecha.addEventListener('input', () => { fechaManual = !!fecha.value && fecha.value !== hoyUtc(); ponerFechaAuto(); });
  const notas = h('input', { id: 'r-notas', autocomplete: 'off', placeholder: 'Notas' });
  const refOtro = h('input', { id: 'r-ref', class: 'mono', autocomplete: 'off', spellcheck: 'false', title: 'Si el otro también está activando: su referencia POTA, SOTA o WWFF (una o varias, separadas por comas)' });
  const ayudaRef = h('small', { class: 'ayuda-campo', 'aria-live': 'polite' });
  const locOtro = h('input', { id: 'r-loc', class: 'mono', autocomplete: 'off', spellcheck: 'false', maxlength: '8', placeholder: 'IN80' });
  const ayudaLoc = h('small', { class: 'ayuda-campo', 'aria-live': 'polite' });
  const qrz = h('a', { class: concurso ? 'boton-qrz' : 'boton-qrz peque', target: '_blank', rel: 'noopener noreferrer', title: 'Abrir en qrz.com · Alt+Q', 'aria-disabled': 'true' }, 'QRZ', icono('externo'));
  const info = h('div', { class: concurso ? 'info-indicativo' : 'ficha-pais', 'aria-live': 'polite' });
  const repetido = h('div', { class: 'mensaje aviso con-accion', role: 'alert', hidden: true });
  const mensaje = h('p', { class: 'mensaje', role: 'alert', hidden: true });
  const lista = h('tbody');
  const buscar = h('input', { type: 'search', class: 'buscar-log', placeholder: 'Buscar en todo el log…', title: 'Indicativo, país, banda, modo, intercambio o nota', 'aria-label': 'Buscar en todo el log', oninput: () => pintarLista() });
  const panelContadores = h('section', { class: 'tarjeta contadores', 'aria-label': 'QSOs por banda y modo' });
  const panelRitmo = h('section', { class: 'tarjeta ritmo', 'aria-label': 'Ritmo' });
  const cifras = h('div', { class: 'cifras' });
  const resultadoBusqueda = h('p', { class: 'resultado-busqueda', 'aria-live': 'polite' });
  const paises = panelPaises(datos);
  const cuentaPie = h('span');

  const conIntercambio = concurso && log.intercambio && log.intercambio !== 'rst';
  const activacion = esActivacion(log);
  const programas = programasDe(log);
  const conLocator = !!perfil.opciones?.locatorCorresponsal;
  const miLocator = log.locator || perfil.locator;
  refOtro.placeholder = programas.filter((p) => p.programa !== 'OTRO').map((p) => definicion(p.programa).ejemplo).join(', ') || 'EA-0123';
  // Si un formato vale para dos programas (EA-0289: POTA o Ermitas), gana el de esta activación.
  const preferidos = programas.map((p) => p.programa);
  const etiquetaInt = log.intercambio === 'rst-serie' ? 'N.º' : 'Prov.';

  const pintarBanda = () => {
    if (concurso) { pasosBanda.poner(sel.banda); return; }
    poner(selBanda, opcionesAgrupadas(gruposBanda(), opcionesBanda(bandasLog)));
    // Una frecuencia puede llevar a una banda que no está en la lista: se enseña igual, marcada.
    if (!bandasLog.some((b) => b.nombre === sel.banda)) selBanda.append(h('option', { value: sel.banda }, sel.banda + ' (fuera)'));
    selBanda.value = sel.banda;
  };
  const pintarModo = () => {
    if (concurso) pasosModo.poner(sel.modo.nombre);
    else selModo.value = sel.modo.nombre;
  };
  const sugerir = () => {
    const s = SUGERIDAS[`${sel.banda} ${sel.modo.nombre}`];
    frec.placeholder = s ? String(s) : 'MHz';
    frec.title = s ? `Sugerida para ${sel.banda} ${sel.modo.nombre}: ${s} MHz (escríbela o déjala vacía) · Alt+F` : `Sin frecuencia sugerida para ${sel.banda} ${sel.modo.nombre}: escribe la del repetidor o la acordada · Alt+F`;
  };
  const elegirBanda = (b: string, borrarFrec: boolean) => {
    sel.banda = b;
    if (borrarFrec) frec.value = '';
    pintarBanda(); sugerir(); comprobar(); pintarPaneles(); ind.focus();
  };
  const elegirModo = (m: ModoElegible) => {
    const rstAntes = RST_POR_DEFECTO(sel.modo);
    sel.modo = m;
    if (!rstEnv.value || rstEnv.value === rstAntes) rstEnv.value = RST_POR_DEFECTO(m);
    if (!rstRec.value || rstRec.value === rstAntes) rstRec.value = RST_POR_DEFECTO(m);
    pintarModo(); sugerir(); comprobar(); pintarPaneles(); ind.focus();
  };
  selBanda.addEventListener('change', () => elegirBanda(selBanda.value, true));
  selModo.addEventListener('change', () => { const m = modosLog.find((x) => x.nombre === selModo.value); if (m) elegirModo(m); });

  frec.addEventListener('input', () => {
    const f = Number(frec.value.replace(',', '.'));
    const b = frec.value && Number.isFinite(f) ? bandaDeFrecuencia(f) : null;
    if (b && b !== sel.banda) { sel.banda = b; pintarBanda(); sugerir(); pintarPaneles(); }
    comprobar();
  });

  // ---------- comprobaciones mientras se escribe ----------
  function borrador(): Qso | null {
    const call = normalizar(ind.value);
    if (!call) return null;
    const f = frec.value ? Number(frec.value.replace(',', '.')) : undefined;
    const ahora = new Date();
    const dia = (fechaManual && fecha.value) || ahora.toISOString().slice(0, 10);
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
    if (activacion && refOtro.value.trim()) {
      for (const [k, v] of Object.entries(refsAQso(leerReferencias(refOtro.value, preferidos)))) if (v) (q as unknown as Record<string, string>)[k] = v;
    }
    const loc = conLocator && normalizarLocator(locOtro.value);
    if (loc) q.locator = loc;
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
    if (concurso && !activacion && !bandaPermitida('concurso', sel.banda)) return { aviso: `${sel.banda} no se permite en concursos.` };
    if (concurso && log.bandas?.length && !log.bandas.includes(sel.banda)) return { aviso: `${sel.banda} está fuera de las bandas del evento.` };
    if (q && !/^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(q.indicativo)) return { error: 'El indicativo solo puede llevar letras, cifras y /.' };
    if (activacion && refOtro.value.trim()) {
      const malas = leerReferencias(refOtro.value, preferidos).errores;
      if (malas.length) return { error: `No se reconoce la referencia ${malas.join(', ')}. Se escriben como EA-0123 (POTA), EA4/MD-001 (SOTA), EAFF-0123 (WWFF), EU-001 (IOTA) o con el diploma delante: DME 46250, DEE EVA-001.` };
    }
    if (conLocator && locOtro.value.trim() && !normalizarLocator(locOtro.value)) return { error: 'El locator tiene 4, 6 u 8 caracteres, por ejemplo IN80 o IN80dk.' };
    return {};
  }

  function pintarAyudas(): void {
    if (activacion) {
      const r = refsDeQso(refsAQso(leerReferencias(refOtro.value, preferidos)));
      ayudaRef.textContent = refOtro.value.trim() ? (leerReferencias(refOtro.value, preferidos).errores.length ? '' : 'Se guarda: ' + textoReferencias(r, true)) : 'Solo si el otro también está activando';
    }
    if (conLocator) {
      const loc = normalizarLocator(locOtro.value);
      const d = loc && miLocator ? distanciaRumbo(miLocator, loc) : null;
      ayudaLoc.textContent = d ? `${d.km.toLocaleString('es')} km · rumbo ${d.rumbo}°` : loc && !miLocator ? 'Pon tu locator en tus datos para ver la distancia' : '';
    }
  }
  function comprobar(): void {
    pintarAyudas();
    const q = borrador();
    const p = problemas(q);
    mensaje.hidden = !p.error && !p.aviso;
    mensaje.className = 'mensaje ' + (p.error ? 'error' : 'aviso');
    mensaje.textContent = p.error ? '✖ ' + p.error : p.aviso ? '⚠ ' + p.aviso : '';
    repetido.hidden = true;
    qrz.setAttribute('aria-disabled', String(!q));
    if (q) qrz.setAttribute('href', urlQrz(q.indicativo)); else qrz.removeAttribute('href');

    if (!q) {
      if (concurso) poner(info, h('span', { class: 'suave' }, 'Escribe el indicativo y pulsa Enter. Esc limpia.'));
      else poner(info, h('div', { class: 'linea1' }, h('strong', { class: 'suave' }, 'Escribe un indicativo')),
        h('span', { class: 'detalle' }, 'Aquí verás el país, la zona y si es raro, especial o nuevo. Enter guarda · Esc limpia.'));
      return;
    }
    const r = resolverDxcc(datos.cty, q.indicativo, datos.especiales);
    const esp = comprobarEspecial(datos.especiales, q.indicativo);
    const rara = r ? nivelRareza(datos.rareza, r.entidad) : null;
    const nombrePais = r ? r.entidad.nombre : q.indicativo.includes('/MM') || q.indicativo.includes('/AM') ? 'Marítimo o aéreo: sin país DXCC' : 'País desconocido';
    const detalle = r ? `${r.entidad.prefijo} · CQ ${r.cq} · ${r.entidad.continente}${r.wae ? ` · WAE: ${r.wae.nombre}` : ''}` : '';
    const etiquetas: HTMLElement[] = [];
    if (rara) etiquetas.push(h('span', { class: 'etiqueta ' + (rara.nivel === 'muy raro' ? 'muy-rara' : 'rara'), title: rara.motivo }, icono('aviso'), rara.nivel === 'muy raro' ? 'DXCC muy raro' : 'DXCC raro'));
    if (esp) etiquetas.push(h('span', { class: 'etiqueta especial', title: esp.motivo + (esp.fuente ? ` (${esp.fuente})` : '') }, icono('megafono'), esp.etiqueta));

    if (concurso) {
      poner(info, h('span', { class: 'pais' }, h('strong', {}, nombrePais), detalle && ` · ${detalle}`), etiquetas);
      if (log.reglaRepetidos && !p.error) {
        const d = decidirRepetido(qsos, q, log.reglaRepetidos);
        if (d.repetido) {
          const regla = log.reglaRepetidos;
          const otra = [regla.banda && 'en otra banda', regla.modo !== 'no' && 'en otro modo', regla.dia !== 'no' && 'mañana'].filter(Boolean) as string[];
          const derecha = d.accion === 'bloquear' ? 'Esta regla no deja guardarlo' : d.accion === 'guardar' ? 'Se guardará marcado como repetido' : 'Ctrl+Enter para guardar igualmente';
          poner(repetido, icono('aviso'),
            h('span', {}, h('strong', {}, 'Repetido: '), `${q.indicativo} ya trabajado a las ${d.anterior.inicioUtc.slice(11, 16)} UTC del ${d.anterior.inicioUtc.slice(8, 10)}/${d.anterior.inicioUtc.slice(5, 7)} en ${d.anterior.banda} ${nombreModo(d.anterior.modo, d.anterior.submodo)}.`,
              otra.length ? ` ${otra.join(', ').replace(/, ([^,]*)$/, ' o $1').replace(/^./, (c) => c.toUpperCase())} sí puntúa.` : ''),
            h('span', { class: 'derecha' }, derecha));
          repetido.hidden = false;
        }
      }
      return;
    }
    // Diario: ficha con el país, si es nuevo y cuántas veces se ha trabajado.
    const anteriores = vivos();
    const n = vecesTrabajado(qsos, q.indicativo);
    const tipo = sel.modo?.tipo;
    const t = trabajadoAntes(anteriores, { indicativo: q.indicativo, dxcc: r?.entidad.dxcc, pais: r?.entidad.nombre, banda: sel.banda, tipo });
    const nombreTipo = (x?: string) => TIPOS_MODO.find((m) => m.tipo === x)?.nombre ?? '';
    if (r && !anteriores.some((x) => x.pais === r.entidad.nombre)) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, 'País nuevo'));
    else if (r && !anteriores.some((x) => x.pais === r.entidad.nombre && x.banda === sel.banda)) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, `Nuevo en ${sel.banda}`));
    else if (r && tipo && !t.celda(sel.banda, tipo).pais) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, `Nuevo en ${sel.banda} ${nombreTipo(tipo)}`));
    poner(info,
      h('div', { class: 'linea1' }, h('strong', {}, nombrePais), etiquetas, qrz),
      h('span', { class: 'detalle' }, [detalle, n ? `trabajado ${n} ${n === 1 ? 'vez' : 'veces'}` : 'primera vez en este log'].filter(Boolean).join(' · ')),
      t.totalPais > 0 && tablaTrabajado(t, q.indicativo, r?.entidad.nombre ?? '', sel.banda, tipo));
  }
  for (const c of [ind, rstEnv, rstRec, hora, fecha, intEnv, intRec, refOtro, locOtro]) c.addEventListener('input', comprobar);
  for (const c of [refOtro, locOtro]) c.addEventListener('input', () => { const p = c.selectionStart; c.value = c.value.toUpperCase().replace(/\s/g, c === refOtro ? ' ' : ''); c.setSelectionRange(p, p); });
  ind.addEventListener('input', () => { const p = ind.selectionStart; ind.value = ind.value.toUpperCase().replace(/\s/g, ''); ind.setSelectionRange(p, p); });

  // ---------- guardar ----------
  const siguienteSerie = () => String(vivos().length + 1).padStart(3, '0');
  function limpiarCampos(): void {
    ind.value = ''; intRec.value = ''; notas.value = ''; hora.value = ''; refOtro.value = ''; locOtro.value = '';
    ponerFechaAuto();
    rstEnv.value = RST_POR_DEFECTO(sel.modo); rstRec.value = RST_POR_DEFECTO(sel.modo);
    if (log.intercambio === 'rst-serie') intEnv.value = siguienteSerie();
    comprobar(); ind.focus();
  }
  const fallo = (texto: string, foco: HTMLElement) => { mensaje.hidden = false; mensaje.className = 'mensaje error'; mensaje.textContent = '✖ ' + texto; foco.focus(); };

  async function guardar(forzar: boolean): Promise<void> {
    const q = borrador();
    if (!q) { ind.focus(); return; }
    const p = problemas(q);
    if (p.error) { comprobar(); return; }
    if (!q.rstEnv || !q.rstRec) { fallo('Falta el RST.', q.rstEnv ? rstRec : rstEnv); return; }
    if (conIntercambio && !q.intercambioRec) { fallo(`Falta ${log.intercambio === 'rst-serie' ? 'el número' : 'la provincia'} que te han pasado.`, intRec); return; }
    if (concurso && log.reglaRepetidos) {
      const d = decidirRepetido(qsos, q, log.reglaRepetidos);
      if (d.repetido) {
        if (d.accion === 'bloquear') { avisar(`No se guarda: ${q.indicativo} ya está en ${d.anterior.banda} a las ${d.anterior.inicioUtc.slice(11, 16)} UTC.`); return; }
        if (d.accion === 'avisar' && !forzar) { avisar(`${q.indicativo} es repetido. Ctrl+Enter para guardarlo marcado, Esc para borrarlo.`); return; }
        q.repetido = true;
      }
    }
    q.creado = new Date().toISOString();
    // Se limpia antes de esperar a IndexedDB para poder teclear ya el siguiente.
    qsos = [...qsos, q];
    limpiarCampos();
    try {
      await guardarQso(q);
    } catch (e) {
      qsos = qsos.filter((x) => x !== q);
      pintarLista(); pintarPaneles();
      avisar(`✖ No se ha podido guardar ${q.indicativo}: ${String(e)}`);
      return;
    }
    qsos = await qsosDeLog(log.id);
    pintarLista(); pintarPaneles();
    avisar(`✓ ${q.indicativo} guardado${q.repetido ? ' (marcado como repetido)' : ''}`);
  }

  const etiqueta = (texto: string, control: HTMLElement, clase = '') => h('label', { class: 'etiqueta-campo ' + clase }, texto, control);

  const formulario = concurso
    ? h('form', { class: 'tarjeta entrada', 'aria-label': 'Entrada rápida' },
      h('div', { class: 'fila-entrada' },
        etiqueta('Indicativo', ind, 'crece'), qrz,
        etiqueta('RST env.', rstEnv, 'medio'), etiqueta('RST rec.', rstRec, 'medio'),
        conIntercambio && etiqueta(etiquetaInt + ' env.', intEnv, 'medio'),
        conIntercambio && etiqueta(etiquetaInt + ' rec.', intRec, 'medio'),
        h('button', { type: 'submit', class: 'principal guardar' }, 'Guardar · Enter')),
      h('div', { class: 'fila-secundaria' },
        etiqueta('Frecuencia (MHz) · Alt+F', frec), etiqueta('Hora UTC', hora), etiqueta('Fecha UTC', fecha),
        activacion && h('label', { class: 'etiqueta-campo' }, 'Ref. del otro', refOtro, ayudaRef),
        conLocator && h('label', { class: 'etiqueta-campo' }, 'Locator', locOtro, ayudaLoc),
        etiqueta('Notas', notas, 'crece')),
      info, repetido, mensaje)
    : h('form', { class: 'tarjeta entrada nuevo-qso', 'aria-label': 'Nuevo QSO' },
      h('h2', {}, 'Nuevo QSO'),
      etiqueta('Indicativo', ind),
      info, mensaje,
      h('div', { class: 'rejilla-diario' },
        etiqueta('Frecuencia', frec), etiqueta('Banda · Alt+B', selBanda), etiqueta('Modo · Alt+M', selModo),
        etiqueta('RST env.', rstEnv), etiqueta('RST rec.', rstRec), etiqueta('Hora UTC', hora)),
      h('div', { class: 'fila-secundaria' }, etiqueta('Fecha UTC', fecha), conLocator && h('label', { class: 'etiqueta-campo' }, 'Locator', locOtro, ayudaLoc), etiqueta('Notas', notas, 'crece')),
      h('div', { class: 'botones-qso' },
        h('button', { type: 'submit', class: 'principal' }, 'Guardar · Enter'),
        h('button', { type: 'button', onclick: () => limpiarCampos() }, 'Limpiar · Esc')));
  for (const c of [rstEnv, rstRec, intEnv, intRec]) { c.classList.add('mono'); if (concurso) c.classList.add('alto'); }

  formulario.addEventListener('submit', (e) => { e.preventDefault(); void guardar(false); });
  formulario.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void guardar(true); }
    else if (e.key === 'Escape') { e.preventDefault(); limpiarCampos(); }
  });

  // ---------- lista de QSOs ----------
  function pintarLista(): void {
    const todos = vivos();
    cuentaPie.textContent = `${log.nombre} · ${todos.length} QSOs`;
    // La búsqueda mira todo el log, no solo las filas que se ven.
    const filtro = buscar.value.trim().toUpperCase();
    const coincide = (q: Qso) => [q.indicativo, q.pais ?? '', q.banda, nombreModo(q.modo, q.submodo), q.notas ?? '', q.intercambioRec ?? '']
      .some((t) => t.toUpperCase().includes(filtro));
    const encontrados = filtro ? todos.filter(coincide) : todos;
    const limite = filtro ? 500 : concurso ? 50 : 200;
    const mostrados = encontrados.slice().reverse().slice(0, limite);
    resultadoBusqueda.textContent = filtro
      ? `${encontrados.length} ${encontrados.length === 1 ? 'QSO coincide' : 'QSOs coinciden'}${encontrados.length > limite ? ` · se ven los ${limite} últimos` : ''}`
      : 'Pulsa un indicativo para corregir el QSO.';
    poner(lista, mostrados.map((q) => h('tr', { class: q.repetido ? 'repetido' : undefined },
      h('td', { class: 'hora' }, cuando(q.inicioUtc)),
      h('td', { class: 'ind' }, h('button', { type: 'button', class: 'editar-qso', title: 'Editar este QSO', onclick: () => void editar(q) }, q.indicativo)),
      h('td', {}, q.banda),
      h('td', {}, nombreModo(q.modo, q.submodo)),
      h('td', { class: 'mono' }, q.rstEnv + '/' + q.rstRec),
      conIntercambio ? h('td', { class: 'mono' }, (q.intercambioEnv ?? '') + '/' + (q.intercambioRec ?? '')) : null,
      activacion ? h('td', { class: 'mono' }, textoReferencias(refsDeQso(q))) : null,
      h('td', { class: 'pais' }, q.pais ?? '', q.repetido && h('span', { class: 'etiqueta repetido' }, 'repetido'),
        (q.lotw?.confirmado || q.qrz?.confirmado) && h('span', { class: 'etiqueta confirmado', title: [q.lotw?.confirmado && `Confirmado en LoTW el ${q.lotw.confirmado}`, q.qrz?.confirmado && `Confirmado en QRZ el ${q.qrz.confirmado}`].filter(Boolean).join(' · ') }, '✓ ' + [q.lotw?.confirmado && 'LoTW', q.qrz?.confirmado && 'QRZ'].filter(Boolean).join(' '))),
      !concurso && h('td', { class: 'suave' }, q.notas ?? ''),
      h('td', {}, h('button', { type: 'button', class: 'enlace', title: 'Borrar este QSO', 'aria-label': `Borrar ${q.indicativo}`, onclick: () => borrar(q) }, '✕')))));
    if (!mostrados.length) poner(lista, h('tr', {}, h('td', { colspan: '10', class: 'vacio' }, filtro ? 'Ningún QSO coincide con la búsqueda.' : 'Aún no hay QSOs en este log.')));
  }
  async function editar(q: Qso): Promise<void> {
    const r = await editarQso(q, log, datos, perfil);
    if (!r) return;
    if (r.accion === 'borrar') { await borrar(q); return; }
    await guardarQso(r.qso);
    qsos = await qsosDeLog(log.id);
    // En un concurso, cambiar banda, modo, hora o indicativo puede cambiar qué QSOs son repetidos.
    let cambian = 0;
    if (concurso && log.reglaRepetidos) {
      const cambiados = recalcularRepetidos(qsos, log.reglaRepetidos);
      cambian = cambiados.length;
      if (cambian) { await guardarQsos(cambiados.map((c) => ({ ...c, modificado: new Date().toISOString() }))); qsos = await qsosDeLog(log.id); }
    }
    pintarLista(); pintarPaneles(); comprobar();
    avisar(`✓ QSO con ${r.qso.indicativo} corregido${cambian ? ` · ${cambian} ${cambian === 1 ? 'marca' : 'marcas'} de repetido actualizada${cambian === 1 ? '' : 's'}` : ''}`);
  }
  async function borrar(q: Qso): Promise<void> {
    q.borrado = new Date().toISOString();
    await guardarQso(q);
    qsos = await qsosDeLog(log.id);
    pintarLista(); pintarPaneles();
    avisar(`QSO con ${q.indicativo} borrado.`, { texto: 'Deshacer', accion: async () => { delete q.borrado; await guardarQso(q); qsos = await qsosDeLog(log.id); pintarLista(); pintarPaneles(); } });
  }

  // ---------- contadores y ritmo ----------
  function pintarPaneles(): void {
    const todos = vivos();
    paises.actualizar(todos);
    if (!concurso) {
      const hoy = new Date().toISOString().slice(0, 10);
      const pendientes = todos.filter((q) => (q.creado ?? '') > ultimaExportacion).length;
      poner(cifras,
        h('div', { class: 'cifra' }, h('span', {}, 'QSOs hoy'), h('strong', {}, todos.filter((q) => q.inicioUtc.startsWith(hoy)).length)),
        h('div', { class: 'cifra' }, h('span', {}, 'Total en el log'), h('strong', {}, todos.length.toLocaleString('es'))),
        h('div', { class: 'cifra' }, h('span', {}, 'Países (DXCC)'), h('strong', {}, new Set(todos.map((q) => q.dxcc ?? q.pais).filter(Boolean)).size)),
        h('div', { class: 'cifra', title: 'QSOs guardados después de la última exportación' }, h('span', {}, 'Sin exportar'), h('strong', { class: pendientes ? 'pendiente' : undefined }, pendientes)));
      return;
    }
    // Banda × modo: solo las bandas y modos con QSOs, más los de ahora.
    const bandas = BANDAS.map((b) => b.nombre).filter((b) => b === sel.banda || todos.some((q) => q.banda === b));
    const modoDe = (q: Qso) => nombreModo(q.modo, q.submodo);
    const modos = MODOS_ELEGIBLES.map((m) => m.nombre).filter((m) => m === sel.modo.nombre || todos.some((q) => modoDe(q) === m));
    const celdas: HTMLElement[] = [h('span', { class: 'cab modo' }, 'Modo'), ...bandas.map((b) => h('span', { class: 'cab' }, b)), h('span', { class: 'cab' }, 'Tot.')];
    for (const m of modos) {
      const deModo = todos.filter((q) => modoDe(q) === m);
      celdas.push(h('span', { class: 'modo' }, m));
      for (const b of bandas) {
        const n = deModo.filter((q) => q.banda === b).length;
        celdas.push(h('span', { class: b === sel.banda && m === sel.modo.nombre ? 'actual' : undefined }, n || '·'));
      }
      celdas.push(h('span', { class: 'tot' }, deModo.length));
    }
    const rejilla = h('div', { class: 'rejilla-contadores', style: `grid-template-columns: minmax(3.6em, 1.3fr) repeat(${bandas.length + 1}, minmax(0, 1fr))` }, celdas);
    poner(panelContadores,
      h('div', { class: 'cabecera-panel' }, h('h2', {}, 'QSOs por banda y modo'), h('span', { class: 'total' }, todos.length)),
      rejilla, h('p', { class: 'nota-panel' }, 'Resaltado: la banda y el modo en los que estás ahora.'));

    // Ritmo: QSOs por hora en las 6 últimas horas UTC.
    const ahora = Date.now();
    const horaActual = Math.floor(ahora / HORA_MS) * HORA_MS;
    const tiempos = todos.map((q) => Date.parse(q.inicioUtc));
    const tramos = [5, 4, 3, 2, 1, 0].map((i) => {
      const desde = horaActual - i * HORA_MS;
      return { hora: new Date(desde).toISOString().slice(11, 13), n: tiempos.filter((t) => t >= desde && t < desde + HORA_MS).length, ahora: i === 0 };
    });
    const max = Math.max(1, ...tramos.map((t) => t.n));
    const ultimaHora = tiempos.filter((t) => t > ahora - HORA_MS && t <= ahora).length;
    poner(panelRitmo,
      h('div', { class: 'cabecera-panel' }, h('h2', {}, 'Ritmo'), h('span', {}, h('strong', {}, ultimaHora), ' QSOs en la última hora')),
      h('div', { class: 'barras', role: 'img', 'aria-label': 'QSOs por hora UTC: ' + tramos.map((t) => `${t.hora} h, ${t.n}`).join('; ') },
        tramos.map((t) => h('span', { class: t.ahora ? 'ahora' : undefined, style: `height: ${Math.max(3, (t.n / max) * 100)}%`, title: `${t.hora}:00 UTC · ${t.n} QSOs` }))),
      h('div', { class: 'ejes-barras', 'aria-hidden': 'true' }, tramos.map((t) => h('span', {}, t.hora + 'h'))),
      h('p', { class: 'nota-panel' }, 'Últimas 6 horas UTC; la barra resaltada es la hora en curso.'));
  }

  // ---------- estructura ----------
  const cerrado = log.estado === 'cerrado';
  const avisoCerrado = h('div', { class: 'mensaje aviso con-accion' }, 'Este log está cerrado: se puede consultar y exportar.',
    h('button', { type: 'button', class: 'derecha', onclick: async () => { log.estado = 'abierto'; await guardarLog(log); location.reload(); } }, 'Volver a abrirlo'));

  const columnasTabla = ['UTC', 'Indicativo', 'Banda', 'Modo', 'RST e/r', conIntercambio ? 'Interc. e/r' : null, activacion ? 'Ref.' : null, 'País', concurso ? null : 'Notas', ''].filter((x) => x !== null) as string[];
  const tabla = h('section', { class: 'panel-tabla', 'aria-labelledby': 'h-lista' },
    h('header', {}, h('h2', { id: 'h-lista' }, concurso ? 'Últimas estaciones' : 'Últimos QSOs'), buscar),
    resultadoBusqueda,
    h('div', { class: 'desplaza' }, h('table', {},
      h('thead', {}, h('tr', {}, columnasTabla.map((t) => h('th', { scope: 'col' }, t)))), lista)));

  const pie = h('footer', { class: 'pie-log' },
    h('span', { class: 'punto' }, 'Guardado en este navegador'), cuentaPie,
    h('span', { class: 'derecha' },
      concurso && h('a', { class: 'boton', href: '#/evento/' + log.id }, 'Configurar'),
      h('a', { class: 'boton', href: '#/limpio/' + log.id, title: 'Añadir a este log QSOs apuntados en papel' }, 'Pasar a limpio…'),
      concurso && h('a', { class: 'boton', href: '#/resumen/' + log.id }, 'Resumen y cierre…'),
      h('a', { class: 'boton principal', href: '#/exportar/' + log.id }, 'Importar / exportar…')));

  let el: HTMLElement;
  if (concurso) {
    const barra = h('div', { class: 'barra-estacion' },
      h('div', { class: 'estacion-evento' }, h('span', { class: 'indicativo-evento' }, log.indicativoEstacion), h('span', {}, [log.nombre, log.club && 'club ' + log.club, ...programas.map((p) => `${p.nombre} ${p.referencia}`)].filter(Boolean).join(' · '))),
      log.reglaRepetidos && h('a', { class: 'pastilla-regla', href: '#/evento/' + log.id, title: 'Cambiar la regla en la configuración del concurso' }, icono('repetir'), textoRegla(log.reglaRepetidos)),
      h('div', { class: 'controles-estacion', role: 'group', 'aria-label': 'Banda, modo y frecuencia actuales' },
        h('div', { class: 'etiqueta-campo' }, h('span', {}, 'Banda · Alt+B'), pasosBanda.el),
        h('div', { class: 'etiqueta-campo' }, h('span', {}, 'Modo · Alt+M'), pasosModo.el)));
    el = h('div', { class: 'pila' }, barra, cerrado ? avisoCerrado : formulario,
      h('div', { class: 'columnas' }, h('div', { class: 'col-ancha' }, tabla), h('div', { class: 'col-estrecha' }, panelContadores, panelRitmo)),
      paises.el, pie);
  } else {
    el = h('div', { class: 'pila' },
      h('div', { class: 'columnas' },
        h('div', { class: 'col-estrecha', style: 'flex-basis: 380px' }, formulario),
        h('div', { class: 'col-ancha' }, cifras, tabla)),
      paises.el, pie);
  }

  // ---------- atajos ----------
  const atajos = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const accion: Record<string, () => void> = {
      KeyB: () => (concurso ? pasosBanda.enfocar() : selBanda.focus()),
      KeyM: () => (concurso ? pasosModo.enfocar() : selModo.focus()),
      KeyF: () => frec.focus(),
      KeyQ: () => { if (qrz.getAttribute('href')) window.open(qrz.getAttribute('href')!, '_blank', 'noopener'); },
    };
    const f = accion[e.code];
    if (f) { e.preventDefault(); f(); }
  };
  document.addEventListener('keydown', atajos);

  rstEnv.value = RST_POR_DEFECTO(sel.modo); rstRec.value = RST_POR_DEFECTO(sel.modo);
  if (log.intercambio === 'rst-serie') intEnv.value = siguienteSerie();
  pintarBanda(); pintarModo(); sugerir(); pintarLista(); pintarPaneles(); comprobar();
  ponerFechaAuto();
  const relojFecha = setInterval(ponerFechaAuto, 15000);

  return { el, enfocar: () => ind.focus(), limpiar: () => { document.removeEventListener('keydown', atajos); clearInterval(relojFecha); } };
}

const CORTO: Record<string, string> = { 'Fonía': 'Fonía', 'Voz digital': 'V. dig.', 'Digital': 'Digi', 'Telegrafía': 'CW' };

/** Tabla banda × familia de modo: ● ya trabajada esta estación, ○ solo su país. */
function tablaTrabajado(t: Trabajado, indicativo: string, pais: string, banda: string, tipo?: string): HTMLElement {
  const texto = (c: { indicativo: number; pais: number }) =>
    c.indicativo ? `${c.indicativo} con ${indicativo}${c.pais > c.indicativo ? ` y ${c.pais - c.indicativo} con otras estaciones de ${pais}` : ''}`
      : c.pais ? `${c.pais} con ${pais}, ninguno con ${indicativo}` : 'nunca';
  return h('div', { class: 'trabajado' },
    h('div', { class: 'desplaza' }, h('table', { class: 'tabla-trabajado' },
      h('caption', { class: 'solo-lector' }, `Trabajado antes por banda y modo: ${indicativo} y ${pais}`),
      h('thead', {}, h('tr', {}, h('td', {}), t.bandas.map((b) => h('th', { scope: 'col', class: b === banda ? 'actual' : undefined }, b.replace(/m$/, ''))))),
      h('tbody', {}, t.tipos.map((x) => h('tr', {}, h('th', { scope: 'row', class: x.tipo === tipo ? 'actual' : undefined, title: x.nombre }, CORTO[x.tipo] ?? x.nombre),
        t.bandas.map((b) => {
          const c = t.celda(b, x.tipo);
          const clase = [c.indicativo ? 'est' : c.pais ? 'pais' : '', b === banda && x.tipo === tipo ? 'elegida' : ''].filter(Boolean).join(' ') || undefined;
          return h('td', { class: clase, title: `${b} ${x.nombre}: ${texto(c)}`, 'aria-label': `${b} ${x.nombre}: ${texto(c)}` }, c.indicativo ? '●' : c.pais ? '○' : '·');
        })))))),
    h('span', { class: 'leyenda-trabajado' }, h('span', {}, '● esta estación'), h('span', {}, '○ solo el país'), h('span', {}, '▢ banda y modo elegidos')));
}