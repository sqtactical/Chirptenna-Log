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
import { NOMBRES_MULT, crearPuntuador, defConcurso, etiquetaIntercambio, type Puntos } from '../../nucleo/src/puntos.ts';
import { trabajadoAntes, type Trabajado } from '../../nucleo/src/trabajado.ts';
import { qsosDeLog, guardarQso, guardarQsos, guardarLog, guardarUltimoLog, leerUltimaExportacion } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { h, poner, avisar, uuid, icono } from './ui.ts';
import { selectorDosPasos, opcionesAgrupadas, opcionesBanda, opcionesModo, gruposBanda, gruposModo, grupoDeBanda, grupoDeModo } from './selector.ts';
import { editarQso, recalcularRepetidos } from './editar.ts';
import { panelPaises } from './paises.ts';
import { entradaWsjtx } from './wsjtx.ts';
import { esActivacion, programasDe, leerReferencias, textoReferencias, normalizarLocator, distanciaRumbo, definicion, refsAQso, refsDeQso } from '../../nucleo/src/referencias.ts';
import { t, localeNumeros, plural } from '../../nucleo/src/idioma.ts';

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
  const partes = [r.banda && t('banda'), r.modo === 'exacto' ? t('modo') : r.modo === 'grupo' ? t('tipo de modo') : '', r.dia !== 'no' && t('día')].filter(Boolean) as string[];
  if (!partes.length) return t('1 en todo el concurso');
  return t('1 por {0}', partes.length > 1 ? partes.slice(0, -1).join(', ') + t(' y ') + partes.at(-1) : partes[0]);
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
  const selBanda = h('select', { id: 'r-banda', title: t('Banda · Alt+B') });
  const selModo = h('select', { id: 'r-modo', title: t('Modo · Alt+M') }, opcionesAgrupadas(gruposModo(), opcionesModo(modosLog)));
  const pasosBanda = selectorDosPasos(t('Banda'), gruposBanda(), opcionesBanda(bandasLog), grupoDeBanda, (b) => elegirBanda(b, true));
  const pasosModo = selectorDosPasos(t('Modo'), gruposModo(), opcionesModo(modosLog), grupoDeModo, (n) => { const m = modosLog.find((x) => x.nombre === n); if (m) elegirModo(m); });
  const frec = h('input', { id: 'r-frec', class: 'mono', inputmode: 'decimal', autocomplete: 'off', placeholder: 'MHz', title: t('Frecuencia · Alt+F') });
  const ind = h('input', { id: 'r-ind', class: 'indicativo', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
  const rstEnv = h('input', { id: 'r-rste', inputmode: 'numeric', autocomplete: 'off' });
  const rstRec = h('input', { id: 'r-rstr', inputmode: 'numeric', autocomplete: 'off' });
  const intEnv = h('input', { id: 'r-inte', autocomplete: 'off' });
  const intRec = h('input', { id: 'r-intr', autocomplete: 'off' });
  const hora = h('input', { id: 'r-hora', class: 'mono', inputmode: 'numeric', autocomplete: 'off', placeholder: 'ahora', maxlength: '5', title: t('Vacío = la hora de ahora en UTC (la que se ve en gris). Escribe HHMM o HH:MM para apuntar otra.') });
  const fecha = h('input', { id: 'r-fecha', type: 'date', title: t('Hoy en UTC: cambia sola a las 00:00 UTC. Cámbiala para apuntar otro día; vacía vuelve a hoy.') });
  // La fecha se rellena sola con la de hoy (UTC) y avanza a medianoche, salvo que se haya puesto otra a mano.
  const hoyUtc = () => new Date().toISOString().slice(0, 10);
  let fechaManual = false;
  const ponerFechaAuto = () => {
    if (!fechaManual && fecha.value !== hoyUtc()) fecha.value = hoyUtc();
    hora.placeholder = new Date().toISOString().slice(11, 16);
  };
  fecha.addEventListener('input', () => { fechaManual = !!fecha.value && fecha.value !== hoyUtc(); ponerFechaAuto(); });
  const notas = h('input', { id: 'r-notas', autocomplete: 'off', placeholder: t('Notas') });
  const refOtro = h('input', { id: 'r-ref', class: 'mono', autocomplete: 'off', spellcheck: 'false', title: t('Si el otro también está activando: su referencia (POTA, SOTA, WWFF, IOTA o un diploma con su nombre delante: DME 46250), una o varias separadas por comas') });
  const ayudaRef = h('small', { class: 'ayuda-campo', 'aria-live': 'polite' });
  const locOtro = h('input', { id: 'r-loc', class: 'mono', autocomplete: 'off', spellcheck: 'false', maxlength: '8', placeholder: 'IN80' });
  const ayudaLoc = h('small', { class: 'ayuda-campo', 'aria-live': 'polite' });
  const qrz = h('a', { class: concurso ? 'boton-qrz' : 'boton-qrz peque', target: '_blank', rel: 'noopener noreferrer', title: t('Abrir en qrz.com · Alt+Q'), 'aria-disabled': 'true' }, 'QRZ', icono('externo'));
  const info = h('div', { class: concurso ? 'info-indicativo' : 'ficha-pais', 'aria-live': 'polite' });
  const repetido = h('div', { class: 'mensaje aviso con-accion', role: 'alert', hidden: true });
  const mensaje = h('p', { class: 'mensaje', role: 'alert', hidden: true });
  const lista = h('tbody');
  const buscar = h('input', { type: 'search', class: 'buscar-log', placeholder: t('Buscar en todo el log…'), title: t('Indicativo, país, banda, modo, intercambio o nota'), 'aria-label': t('Buscar en todo el log'), oninput: () => pintarLista() });
  const panelContadores = h('section', { class: 'tarjeta contadores', 'aria-label': t('QSOs por banda y modo') });
  const panelPuntos = h('section', { class: 'tarjeta puntos', 'aria-label': t('Puntuación') });
  const panelRitmo = h('section', { class: 'tarjeta ritmo', 'aria-label': t('Ritmo') });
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
  const etiquetaInt = etiquetaIntercambio(log.intercambio);
  const puntuador = crearPuntuador(log, datos);
  let puntos: Puntos | null = null;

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
    frec.title = s ? t('Sugerida para {0} {1}: {2} MHz (escríbela o déjala vacía) · Alt+F', sel.banda, sel.modo.nombre, s) : t('Sin frecuencia sugerida para {0} {1}: escribe la del repetidor o la acordada · Alt+F', sel.banda, sel.modo.nombre);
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
    if (hora.value.trim() && !HORA.test(hora.value.trim())) return { error: t('Hora no válida: escribe HHMM o HH:MM en UTC, o déjala vacía para usar la de ahora.') };
    if (frec.value) {
      const f = Number(frec.value.replace(',', '.'));
      if (!Number.isFinite(f) || !bandaDeFrecuencia(f)) return { error: t('{0} MHz no está en ninguna banda de radioaficionado.', frec.value) };
    }
    if (concurso && !activacion && !bandaPermitida('concurso', sel.banda)) return { aviso: t('{0} no se permite en concursos.', sel.banda) };
    if (concurso && log.bandas?.length && !log.bandas.includes(sel.banda)) return { aviso: t('{0} está fuera de las bandas del evento.', sel.banda) };
    if (q && !/^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(q.indicativo)) return { error: t('El indicativo solo puede llevar letras, cifras y /.') };
    if (activacion && refOtro.value.trim()) {
      const malas = leerReferencias(refOtro.value, preferidos).errores;
      if (malas.length) return { error: t('No se reconoce la referencia {0}. Se escriben como EA-0123 (POTA), EA4/MD-001 (SOTA), EAFF-0123 (WWFF), EU-001 (IOTA) o con el diploma delante: DME 46250, DEE EVA-001.', malas.join(', ')) };
    }
    if (conLocator && locOtro.value.trim() && !normalizarLocator(locOtro.value)) return { error: t('El locator tiene 4, 6 u 8 caracteres, por ejemplo IN80 o IN80dk.') };
    return {};
  }

  function pintarAyudas(): void {
    if (activacion) {
      const r = refsDeQso(refsAQso(leerReferencias(refOtro.value, preferidos)));
      ayudaRef.textContent = refOtro.value.trim() ? (leerReferencias(refOtro.value, preferidos).errores.length ? '' : t('Se guarda: ') + textoReferencias(r, true)) : t('Solo si el otro también está activando');
    }
    if (conLocator) {
      const loc = normalizarLocator(locOtro.value);
      const d = loc && miLocator ? distanciaRumbo(miLocator, loc) : null;
      ayudaLoc.textContent = d ? t('{0} km · rumbo {1}°', d.km.toLocaleString(localeNumeros()), d.rumbo) : loc && !miLocator ? t('Pon tu locator en tus datos para ver la distancia') : '';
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
      if (concurso) poner(info, h('span', { class: 'suave' }, t('Escribe el indicativo y pulsa Enter. Esc limpia.')));
      else poner(info, h('div', { class: 'linea1' }, h('strong', { class: 'suave' }, t('Escribe un indicativo'))),
        h('span', { class: 'detalle' }, t('Aquí verás el país, la zona y si es raro, especial o nuevo. Enter guarda · Esc limpia.')));
      return;
    }
    const r = resolverDxcc(datos.cty, q.indicativo, datos.especiales);
    const esp = comprobarEspecial(datos.especiales, q.indicativo);
    const rara = r ? nivelRareza(datos.rareza, r.entidad) : null;
    const nombrePais = r ? r.entidad.nombre : q.indicativo.includes('/MM') || q.indicativo.includes('/AM') ? t('Marítimo o aéreo: sin país DXCC') : t('País desconocido');
    const detalle = r ? `${r.entidad.prefijo} · CQ ${r.cq} · ${r.entidad.continente}${r.wae ? ` · WAE: ${r.wae.nombre}` : ''}` : '';
    const etiquetas: HTMLElement[] = [];
    if (rara) etiquetas.push(h('span', { class: 'etiqueta ' + (rara.nivel === 'muy raro' ? 'muy-rara' : 'rara'), title: rara.motivo }, icono('aviso'), rara.nivel === 'muy raro' ? t('DXCC muy raro') : t('DXCC raro')));
    if (esp) etiquetas.push(h('span', { class: 'etiqueta especial', title: esp.motivo + (esp.fuente ? ` (${esp.fuente})` : '') }, icono('megafono'), esp.etiqueta));

    if (concurso) {
      poner(info, h('span', { class: 'pais' }, h('strong', {}, nombrePais), detalle && ` · ${detalle}`), etiquetas);
      const d = log.reglaRepetidos && !p.error ? decidirRepetido(qsos, q, log.reglaRepetidos) : null;
      if (puntuador && !p.error && !d?.repetido) {
        const s = puntuador.siguiente(q);
        info.append(h('span', { class: 'etiqueta' }, plural(s.puntos, 'punto', 'puntos')));
        if (s.nuevos.length) info.append(h('span', { class: 'etiqueta nuevo', title: s.nuevos.map((m) => NOMBRES_MULT[m.tipo]).join(' · ') }, t('Multiplicador nuevo: {0}', s.nuevos.map((m) => m.valor).join(' · '))));
      }
      if (log.reglaRepetidos && d) {
        if (d.repetido) {
          const regla = log.reglaRepetidos;
          const otra = [regla.banda && t('en otra banda'), regla.modo !== 'no' && t('en otro modo'), regla.dia !== 'no' && t('mañana')].filter(Boolean) as string[];
          const derecha = d.accion === 'bloquear' ? t('Esta regla no deja guardarlo') : d.accion === 'guardar' ? t('Se guardará marcado como repetido') : t('Ctrl+Enter para guardar igualmente');
          poner(repetido, icono('aviso'),
            h('span', {}, h('strong', {}, t('Repetido: ')), t('{0} ya trabajado a las {1} UTC del {2}/{3} en {4} {5}.', q.indicativo, d.anterior.inicioUtc.slice(11, 16), d.anterior.inicioUtc.slice(8, 10), d.anterior.inicioUtc.slice(5, 7), d.anterior.banda, nombreModo(d.anterior.modo, d.anterior.submodo)),
              otra.length ? t(' {0} sí puntúa.', otra.join(', ').replace(/, ([^,]*)$/, ' o $1').replace(/^./, (c) => c.toUpperCase())) : ''),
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
    const tb = trabajadoAntes(anteriores, { indicativo: q.indicativo, dxcc: r?.entidad.dxcc, pais: r?.entidad.nombre, banda: sel.banda, tipo });
    const nombreTipo = (x?: string) => TIPOS_MODO.find((m) => m.tipo === x)?.nombre ?? '';
    if (r && !anteriores.some((x) => x.pais === r.entidad.nombre)) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, t('País nuevo')));
    else if (r && !anteriores.some((x) => x.pais === r.entidad.nombre && x.banda === sel.banda)) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, t('Nuevo en {0}', sel.banda)));
    else if (r && tipo && !tb.celda(sel.banda, tipo).pais) etiquetas.unshift(h('span', { class: 'etiqueta nuevo' }, t('Nuevo en {0} {1}', sel.banda, nombreTipo(tipo))));
    poner(info,
      h('div', { class: 'linea1' }, h('strong', {}, nombrePais), etiquetas, qrz),
      h('span', { class: 'detalle' }, [detalle, n ? (n === 1 ? t('trabajado 1 vez') : t('trabajado {0} veces', n)) : t('primera vez en este log')].filter(Boolean).join(' · ')),
      tb.totalPais > 0 && tablaTrabajado(tb, q.indicativo, r?.entidad.nombre ?? '', sel.banda, tipo));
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
    if (!q.rstEnv || !q.rstRec) { fallo(t('Falta el RST.'), q.rstEnv ? rstRec : rstEnv); return; }
    if (conIntercambio && !q.intercambioRec) { fallo(t('Falta {0} que te han pasado.', log.intercambio === 'rst-serie' ? t('el número') : log.intercambio === 'rst-provincia' ? t('la provincia') : t('el intercambio')), intRec); return; }
    if (concurso && log.reglaRepetidos) {
      const d = decidirRepetido(qsos, q, log.reglaRepetidos);
      if (d.repetido) {
        if (d.accion === 'bloquear') { avisar(t('No se guarda: {0} ya está en {1} a las {2} UTC.', q.indicativo, d.anterior.banda, d.anterior.inicioUtc.slice(11, 16))); return; }
        if (d.accion === 'avisar' && !forzar) { avisar(t('{0} es repetido. Ctrl+Enter para guardarlo marcado, Esc para borrarlo.', q.indicativo)); return; }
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
      avisar(t('✖ No se ha podido guardar {0}: {1}', q.indicativo, String(e)));
      return;
    }
    qsos = await qsosDeLog(log.id);
    pintarLista(); pintarPaneles();
    avisar(t('✓ {0} guardado{1}', q.indicativo, q.repetido ? t(' (marcado como repetido)') : ''));
  }

  const etiqueta = (texto: string, control: HTMLElement, clase = '') => h('label', { class: 'etiqueta-campo ' + clase }, texto, control);

  const formulario = concurso
    ? h('form', { class: 'tarjeta entrada', 'aria-label': t('Entrada rápida') },
      h('div', { class: 'fila-entrada' },
        etiqueta(t('Indicativo'), ind, 'crece'), qrz,
        etiqueta(t('RST env.'), rstEnv, 'medio'), etiqueta(t('RST rec.'), rstRec, 'medio'),
        conIntercambio && etiqueta(t('{0} env.', etiquetaInt), intEnv, 'medio'),
        conIntercambio && etiqueta(t('{0} rec.', etiquetaInt), intRec, 'medio'),
        h('button', { type: 'submit', class: 'principal guardar' }, t('Guardar · Enter'))),
      h('div', { class: 'fila-secundaria' },
        etiqueta(t('Frecuencia (MHz) · Alt+F'), frec), etiqueta(t('Hora UTC'), hora), etiqueta(t('Fecha UTC'), fecha),
        activacion && h('label', { class: 'etiqueta-campo' }, t('Ref. del otro'), refOtro, ayudaRef),
        conLocator && h('label', { class: 'etiqueta-campo' }, t('Locator'), locOtro, ayudaLoc),
        etiqueta(t('Notas'), notas, 'crece')),
      info, repetido, mensaje)
    : h('form', { class: 'tarjeta entrada nuevo-qso', 'aria-label': t('Nuevo QSO') },
      h('h2', {}, t('Nuevo QSO')),
      etiqueta(t('Indicativo'), ind),
      info, mensaje,
      h('div', { class: 'rejilla-diario' },
        etiqueta(t('Frecuencia'), frec), etiqueta(t('Banda · Alt+B'), selBanda), etiqueta(t('Modo · Alt+M'), selModo),
        etiqueta(t('RST env.'), rstEnv), etiqueta(t('RST rec.'), rstRec), etiqueta(t('Hora UTC'), hora)),
      h('div', { class: 'fila-secundaria' }, etiqueta(t('Fecha UTC'), fecha), conLocator && h('label', { class: 'etiqueta-campo' }, t('Locator'), locOtro, ayudaLoc), etiqueta(t('Notas'), notas, 'crece')),
      h('div', { class: 'botones-qso' },
        h('button', { type: 'submit', class: 'principal' }, t('Guardar · Enter')),
        h('button', { type: 'button', onclick: () => limpiarCampos() }, t('Limpiar · Esc'))));
  for (const c of [rstEnv, rstRec, intEnv, intRec]) { c.classList.add('mono'); if (concurso) c.classList.add('alto'); }

  formulario.addEventListener('submit', (e) => { e.preventDefault(); void guardar(false); });
  formulario.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void guardar(true); }
    else if (e.key === 'Escape') { e.preventDefault(); limpiarCampos(); }
  });

  // ---------- lista de QSOs ----------
  function pintarLista(): void {
    const todos = vivos();
    puntos = puntuador?.calcular(todos) ?? null;
    cuentaPie.textContent = `${log.nombre} · ${plural(todos.length, 'QSO', 'QSOs')}`;
    // La búsqueda mira todo el log, no solo las filas que se ven.
    const filtro = buscar.value.trim().toUpperCase();
    const coincide = (q: Qso) => [q.indicativo, q.pais ?? '', q.banda, nombreModo(q.modo, q.submodo), q.notas ?? '', q.intercambioRec ?? '']
      .some((t) => t.toUpperCase().includes(filtro));
    const encontrados = filtro ? todos.filter(coincide) : todos;
    const limite = filtro ? 500 : concurso ? 50 : 200;
    const mostrados = encontrados.slice().reverse().slice(0, limite);
    resultadoBusqueda.textContent = filtro
      ? `${encontrados.length} ${encontrados.length === 1 ? t('QSO coincide') : t('QSOs coinciden')}${encontrados.length > limite ? t(' · se ven los {0} últimos', limite) : ''}`
      : t('Pulsa un indicativo para corregir el QSO.');
    poner(lista, mostrados.map((q) => h('tr', { class: q.repetido ? 'repetido' : undefined },
      h('td', { class: 'hora' }, cuando(q.inicioUtc)),
      h('td', { class: 'ind' }, h('button', { type: 'button', class: 'editar-qso', title: t('Editar este QSO'), onclick: () => void editar(q) }, q.indicativo)),
      h('td', {}, q.banda),
      h('td', {}, nombreModo(q.modo, q.submodo)),
      h('td', { class: 'mono' }, q.rstEnv + '/' + q.rstRec),
      conIntercambio ? h('td', { class: 'mono' }, (q.intercambioEnv ?? '') + '/' + (q.intercambioRec ?? '')) : null,
      activacion ? h('td', { class: 'mono' }, textoReferencias(refsDeQso(q))) : null,
      h('td', { class: 'pais' }, q.pais ?? '', q.repetido && h('span', { class: 'etiqueta repetido' }, 'repetido'),
        !!puntos?.porQso.get(q.id)?.nuevos.length && h('span', { class: 'etiqueta mult', title: t('Multiplicador nuevo: {0}', puntos.porQso.get(q.id)!.nuevos.map((m) => m.valor).join(' · ')) }, 'mult'),
        (q.lotw?.confirmado || q.qrz?.confirmado) && h('span', { class: 'etiqueta confirmado', title: [q.lotw?.confirmado && t('Confirmado en LoTW el {0}', q.lotw.confirmado), q.qrz?.confirmado && t('Confirmado en QRZ el {0}', q.qrz.confirmado)].filter(Boolean).join(' · ') }, '✓ ' + [q.lotw?.confirmado && 'LoTW', q.qrz?.confirmado && 'QRZ'].filter(Boolean).join(' '))),
      !concurso && h('td', { class: 'suave' }, q.notas ?? ''),
      h('td', {}, h('button', { type: 'button', class: 'enlace', title: t('Borrar este QSO'), 'aria-label': t('Borrar {0}', q.indicativo), onclick: () => borrar(q) }, '✕')))));
    if (!mostrados.length) poner(lista, h('tr', {}, h('td', { colspan: '10', class: 'vacio' }, filtro ? t('Ningún QSO coincide con la búsqueda.') : t('Aún no hay QSOs en este log.'))));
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
    avisar(t('✓ QSO con {0} corregido{1}', r.qso.indicativo, cambian ? ' · ' + plural(cambian, 'marca de repetido actualizada', 'marcas de repetido actualizadas') : ''));
  }
  async function borrar(q: Qso): Promise<void> {
    q.borrado = new Date().toISOString();
    await guardarQso(q);
    qsos = await qsosDeLog(log.id);
    pintarLista(); pintarPaneles();
    avisar(t('QSO con {0} borrado.', q.indicativo), { texto: t('Deshacer'), accion: async () => { delete q.borrado; await guardarQso(q); qsos = await qsosDeLog(log.id); pintarLista(); pintarPaneles(); } });
  }

  // ---------- contadores y ritmo ----------
  function pintarPaneles(): void {
    const todos = vivos();
    paises.actualizar(todos);
    if (!concurso) {
      const hoy = new Date().toISOString().slice(0, 10);
      const pendientes = todos.filter((q) => (q.creado ?? '') > ultimaExportacion).length;
      poner(cifras,
        h('div', { class: 'cifra' }, h('span', {}, t('QSOs hoy')), h('strong', {}, todos.filter((q) => q.inicioUtc.startsWith(hoy)).length)),
        h('div', { class: 'cifra' }, h('span', {}, t('Total en el log')), h('strong', {}, todos.length.toLocaleString(localeNumeros()))),
        h('div', { class: 'cifra' }, h('span', {}, t('Países (DXCC)')), h('strong', {}, new Set(todos.map((q) => q.dxcc ?? q.pais).filter(Boolean)).size)),
        h('div', { class: 'cifra', title: t('QSOs guardados después de la última exportación') }, h('span', {}, t('Sin exportar')), h('strong', { class: pendientes ? 'pendiente' : undefined }, pendientes)));
      return;
    }
    // Banda × modo: solo las bandas y modos con QSOs, más los de ahora.
    const bandas = BANDAS.map((b) => b.nombre).filter((b) => b === sel.banda || todos.some((q) => q.banda === b));
    const modoDe = (q: Qso) => nombreModo(q.modo, q.submodo);
    const modos = MODOS_ELEGIBLES.map((m) => m.nombre).filter((m) => m === sel.modo.nombre || todos.some((q) => modoDe(q) === m));
    const celdas: HTMLElement[] = [h('span', { class: 'cab modo' }, t('Modo')), ...bandas.map((b) => h('span', { class: 'cab' }, b)), h('span', { class: 'cab' }, t('Tot.'))];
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
      h('div', { class: 'cabecera-panel' }, h('h2', {}, t('QSOs por banda y modo')), h('span', { class: 'total' }, todos.length)),
      rejilla, h('p', { class: 'nota-panel' }, t('Resaltado: la banda y el modo en los que estás ahora.')));

    pintarPuntos();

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
      h('div', { class: 'cabecera-panel' }, h('h2', {}, t('Ritmo')), h('span', {}, h('strong', {}, ultimaHora), t(' QSOs en la última hora'))),
      h('div', { class: 'barras', role: 'img', 'aria-label': t('QSOs por hora UTC: ') + tramos.map((t) => `${t.hora} h, ${t.n}`).join('; ') },
        tramos.map((t) => h('span', { class: t.ahora ? 'ahora' : undefined, style: `height: ${Math.max(3, (t.n / max) * 100)}%`, title: `${t.hora}:00 UTC · ${t.n} QSOs` }))),
      h('div', { class: 'ejes-barras', 'aria-hidden': 'true' }, tramos.map((t) => h('span', {}, t.hora + 'h'))),
      h('p', { class: 'nota-panel' }, t('Últimas 6 horas UTC; la barra resaltada es la hora en curso.')));
  }

  function pintarPuntos(): void {
    if (!puntos) return;
    const n = (x: number) => x.toLocaleString(localeNumeros());
    poner(panelPuntos,
      h('div', { class: 'cabecera-panel' }, h('h2', {}, t('Puntuación')), h('span', { class: 'total' }, n(puntos.total))),
      puntos.conMults && h('p', { class: 'formula' }, `${plural(puntos.puntos, 'punto', 'puntos')} × ${plural(puntos.mults, 'multiplicador', 'multiplicadores')}`),
      puntos.porTipo.length > 1 && h('ul', { class: 'desglose' }, puntos.porTipo.map((x) => h('li', {}, h('span', {}, NOMBRES_MULT[x.tipo]), h('strong', {}, n(x.n))))),
      puntos.faltaPropio && h('p', { class: 'mensaje aviso' }, '⚠ ' + puntos.faltaPropio),
      puntos.avisos.length > 0 && h('p', { class: 'nota-panel' }, h('a', { href: '#/resumen/' + log.id }, t('{0} por revisar', plural(puntos.avisos.length, 'QSO', 'QSOs')))),
      h('p', { class: 'nota-panel' }, defConcurso(log.puntuacion?.concurso)?.nombre ?? t('Fórmula propia'), ' · ', t('puntuación reclamada, antes de que el corrector revise los logs.')));
  }

  // ---------- estructura ----------
  const cerrado = log.estado === 'cerrado';
  const avisoCerrado = h('div', { class: 'mensaje aviso con-accion' }, t('Este log está cerrado: se puede consultar y exportar.'),
    h('button', { type: 'button', class: 'derecha', onclick: async () => { log.estado = 'abierto'; await guardarLog(log); location.reload(); } }, t('Volver a abrirlo')));

  const columnasTabla = ['UTC', t('Indicativo'), t('Banda'), t('Modo'), t('RST e/r'), conIntercambio ? t('Interc. e/r') : null, activacion ? t('Ref.') : null, t('País'), concurso ? null : t('Notas'), ''].filter((x) => x !== null) as string[];
  const tabla = h('section', { class: 'panel-tabla', 'aria-labelledby': 'h-lista' },
    h('header', {}, h('h2', { id: 'h-lista' }, concurso ? t('Últimas estaciones') : t('Últimos QSOs')), buscar),
    resultadoBusqueda,
    h('div', { class: 'desplaza' }, h('table', {},
      h('thead', {}, h('tr', {}, columnasTabla.map((t) => h('th', { scope: 'col' }, t)))), lista)));

  const pie = h('footer', { class: 'pie-log' },
    h('span', { class: 'punto' }, t('Guardado en este navegador')), cuentaPie,
    h('span', { class: 'derecha' },
      concurso && h('a', { class: 'boton', href: '#/evento/' + log.id }, t('Configurar')),
      h('a', { class: 'boton', href: '#/limpio/' + log.id, title: t('Añadir a este log QSOs apuntados en papel') }, t('Pasar a limpio…')),
      concurso && h('a', { class: 'boton', href: '#/resumen/' + log.id }, t('Resumen y cierre…')),
      h('a', { class: 'boton principal', href: '#/exportar/' + log.id }, t('Importar / exportar…'))));

  let el: HTMLElement;
  if (concurso) {
    const barra = h('div', { class: 'barra-estacion' },
      h('div', { class: 'estacion-evento' }, h('span', { class: 'indicativo-evento' }, log.indicativoEstacion), h('span', {}, [log.nombre, log.club && t('club {0}', log.club), ...programas.map((p) => `${p.nombre} ${p.referencia}`)].filter(Boolean).join(' · '))),
      log.reglaRepetidos && h('a', { class: 'pastilla-regla', href: '#/evento/' + log.id, title: t('Cambiar la regla en la configuración del concurso') }, icono('repetir'), textoRegla(log.reglaRepetidos)),
      h('div', { class: 'controles-estacion', role: 'group', 'aria-label': t('Banda, modo y frecuencia actuales') },
        h('div', { class: 'etiqueta-campo' }, h('span', {}, t('Banda · Alt+B')), pasosBanda.el),
        h('div', { class: 'etiqueta-campo' }, h('span', {}, t('Modo · Alt+M')), pasosModo.el)));
    el = h('div', { class: 'pila' }, barra, cerrado ? avisoCerrado : formulario,
      h('div', { class: 'columnas' }, h('div', { class: 'col-ancha' }, tabla), h('div', { class: 'col-estrecha' }, puntuador && panelPuntos, panelContadores, panelRitmo)),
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
  else if (conIntercambio) intEnv.value = log.intercambioEnviado ?? vivos().findLast((q) => q.intercambioEnv)?.intercambioEnv ?? '';
  pintarBanda(); pintarModo(); sugerir(); pintarLista(); pintarPaneles(); comprobar();
  ponerFechaAuto();
  const relojFecha = setInterval(ponerFechaAuto, 15000);

  // Un QSO de WSJT-X entra en la lista sin tocar lo que se esté escribiendo.
  const alEntrar = async (e: Event) => {
    if ((e as CustomEvent<string>).detail !== log.id) return;
    const serieSola = intEnv.value === siguienteSerie();
    qsos = await qsosDeLog(log.id);
    if (log.intercambio === 'rst-serie' && serieSola) intEnv.value = siguienteSerie();
    pintarLista(); pintarPaneles(); comprobar();
  };
  entradaWsjtx.addEventListener('qso', alEntrar);

  return { el, enfocar: () => ind.focus(), limpiar: () => { document.removeEventListener('keydown', atajos); clearInterval(relojFecha); entradaWsjtx.removeEventListener('qso', alEntrar); } };
}

const CORTO: Record<string, string> = { 'Fonía': t('Fonía'), 'Voz digital': 'V. dig.', 'Digital': t('Digi'), 'Telegrafía': 'CW' };

/** Tabla banda × familia de modo: ● ya trabajada esta estación, ○ solo su país. */
function tablaTrabajado(t: Trabajado, indicativo: string, pais: string, banda: string, tipo?: string): HTMLElement {
  const texto = (c: { indicativo: number; pais: number }) =>
    c.indicativo ? t('{0} con {1}', c.indicativo, indicativo) + `${c.pais > c.indicativo ? t(' y {0} con otras estaciones de {1}', c.pais - c.indicativo, pais) : ''}`
      : c.pais ? t('{0} con {1}, ninguno con {2}', c.pais, pais, indicativo) : 'nunca';
  return h('div', { class: 'trabajado' },
    h('div', { class: 'desplaza' }, h('table', { class: 'tabla-trabajado' },
      h('caption', { class: 'solo-lector' }, t('Trabajado antes por banda y modo: {0} y {1}', indicativo, pais)),
      h('thead', {}, h('tr', {}, h('td', {}), t.bandas.map((b) => h('th', { scope: 'col', class: b === banda ? 'actual' : undefined }, b.replace(/m$/, ''))))),
      h('tbody', {}, t.tipos.map((x) => h('tr', {}, h('th', { scope: 'row', class: x.tipo === tipo ? 'actual' : undefined, title: x.nombre }, CORTO[x.tipo] ?? x.nombre),
        t.bandas.map((b) => {
          const c = t.celda(b, x.tipo);
          const clase = [c.indicativo ? 'est' : c.pais ? 'pais' : '', b === banda && x.tipo === tipo ? 'elegida' : ''].filter(Boolean).join(' ') || undefined;
          return h('td', { class: clase, title: `${b} ${x.nombre}: ${texto(c)}`, 'aria-label': `${b} ${x.nombre}: ${texto(c)}` }, c.indicativo ? '●' : c.pais ? '○' : '·');
        })))))),
    h('span', { class: 'leyenda-trabajado' }, h('span', {}, t('● esta estación')), h('span', {}, t('○ solo el país')), h('span', {}, t('▢ banda y modo elegidos'))));
}