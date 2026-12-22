// Chirptenna Log web — editar un QSO ya guardado.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Ventana con todos los campos del QSO. Si cambia el indicativo se vuelve a calcular el país;
// si cambia la frecuencia, la banda. En un concurso se recalcula qué QSOs son repetidos.

import type { Log, Perfil, Qso, ReglaRepetidos } from '../../nucleo/src/tipos.ts';
import { esActivacion, leerReferencias, textoReferencias, normalizarLocator, distanciaRumbo, programasDe, refsAQso, refsDeQso } from '../../nucleo/src/referencias.ts';
import { MODOS_ELEGIBLES, bandaDeFrecuencia, bandasElegibles, datosBanda, nombreModo } from '../../nucleo/src/bandas.ts';
import { resolverDxcc, normalizar } from '../../nucleo/src/indicativos.ts';
import { decidirRepetido } from '../../nucleo/src/repetidos.ts';
import type { Datos } from './datos.ts';
import { h } from './ui.ts';
import { gruposBanda, gruposModo, opcionesAgrupadas, opcionesBanda, opcionesModo } from './selector.ts';
import { etiquetaIntercambio } from '../../nucleo/src/puntos.ts';
import { t, localeNumeros } from '../../nucleo/src/idioma.ts';

const HORA = /^([01]\d|2[0-3]):?([0-5]\d)$/;
const ORIGINAL = '__original';

export type Resultado = { accion: 'guardar'; qso: Qso } | { accion: 'borrar' } | null;

/** Abre la ventana de edición. Devuelve el QSO cambiado (sin guardar), 'borrar' o null si se cancela. */
export function editarQso(q: Qso, log: Log, datos: Datos, perfil?: Perfil): Promise<Resultado> {
  const concurso = log.tipo === 'concurso';
  const conIntercambio = concurso && log.intercambio && log.intercambio !== 'rst';
  const etiquetaInt = etiquetaIntercambio(log.intercambio);

  const ind = h('input', { class: 'indicativo', value: q.indicativo, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
  const fecha = h('input', { type: 'date', value: q.inicioUtc.slice(0, 10), required: true });
  const hora = h('input', { class: 'mono', value: q.inicioUtc.slice(11, 16), inputmode: 'numeric', maxlength: '5', autocomplete: 'off' });
  const bandas = bandasElegibles('diario');
  const selBanda = h('select', {}, opcionesAgrupadas(gruposBanda(), opcionesBanda(bandas)));
  if (!bandas.some((b) => b.nombre === q.banda)) selBanda.append(h('option', { value: q.banda }, q.banda));
  selBanda.value = q.banda;
  const elegible = MODOS_ELEGIBLES.find((m) => m.modo === q.modo.toUpperCase() && (m.submodo ?? '') === (q.submodo?.toUpperCase() ?? ''));
  const selModo = h('select', {}, opcionesAgrupadas(gruposModo(), opcionesModo(MODOS_ELEGIBLES)));
  // Un modo importado que no está en la lista (OLIVIA, Q65…) se conserva tal cual.
  if (!elegible) selModo.prepend(h('option', { value: ORIGINAL }, nombreModo(q.modo, q.submodo) + t(' (como se importó)')));
  selModo.value = elegible ? elegible.nombre : ORIGINAL;
  const frec = h('input', { class: 'mono', inputmode: 'decimal', autocomplete: 'off', value: q.frecuenciaMhz ?? '', placeholder: 'MHz' });
  const rstEnv = h('input', { class: 'mono', value: q.rstEnv, autocomplete: 'off' });
  const rstRec = h('input', { class: 'mono', value: q.rstRec, autocomplete: 'off' });
  const intEnv = h('input', { class: 'mono', value: q.intercambioEnv ?? '', autocomplete: 'off' });
  const intRec = h('input', { class: 'mono', value: q.intercambioRec ?? '', autocomplete: 'off' });
  const notas = h('input', { value: q.notas ?? '', autocomplete: 'off' });
  // Se enseñan si el log es una activación o la opción está puesta, y siempre que el QSO ya los tenga.
  const verRef = esActivacion(log) || !!(q.refPota || q.refSota || q.refWwff || q.refIota || q.sig);
  // Un SIG de un diploma que Chirptenna Log no conoce (importado) no se toca: se conserva tal cual.
  const { otro: sigAjeno, otroNombre: _n, ...refsConocidas } = refsDeQso(q);
  const preferidos = programasDe(log).map((p) => p.programa);
  const verLoc = !!perfil?.opciones?.locatorCorresponsal || !!q.locator;
  const refOtro = h('input', { class: 'mono', value: textoReferencias(refsConocidas).replace(/ · /g, ', '), autocomplete: 'off', spellcheck: 'false', placeholder: 'EA-0123' });
  const locOtro = h('input', { class: 'mono', value: q.locator ?? '', autocomplete: 'off', spellcheck: 'false', maxlength: '8', placeholder: 'IN80' });
  const ayudaLoc = h('small', { class: 'ayuda-campo' });
  const miLoc = log.locator || perfil?.locator;
  const verDistancia = () => { const l = normalizarLocator(locOtro.value); const d = l && miLoc ? distanciaRumbo(miLoc, l) : null; ayudaLoc.textContent = d ? t('{0} km · rumbo {1}°', d.km.toLocaleString(localeNumeros()), d.rumbo) : ''; };
  locOtro.addEventListener('input', () => { locOtro.value = locOtro.value.toUpperCase().replace(/\s/g, ''); verDistancia(); });
  verDistancia();
  const pais = h('p', { class: 'suave pais-edicion', 'aria-live': 'polite' });
  const error = h('p', { class: 'mensaje error', role: 'alert', hidden: true });

  const verPais = () => {
    const call = normalizar(ind.value);
    const r = call ? resolverDxcc(datos.cty, call, datos.especiales) : null;
    pais.textContent = r ? `${r.entidad.nombre} · ${r.entidad.prefijo} · CQ ${r.cq}` : call ? t('País desconocido') : '';
  };
  ind.addEventListener('input', () => { const p = ind.selectionStart; ind.value = ind.value.toUpperCase().replace(/\s/g, ''); ind.setSelectionRange(p, p); verPais(); });
  frec.addEventListener('input', () => {
    const b = bandaDeFrecuencia(Number(frec.value.replace(',', '.')));
    if (frec.value && b && [...selBanda.options].some((o) => o.value === b)) selBanda.value = b;
  });

  const campo = (texto: string, control: HTMLElement, clase = '') => h('label', { class: 'etiqueta-campo ' + clase }, texto, control);
  const dialogo = h('dialog', { class: 'dialogo-edicion', 'aria-labelledby': 'titulo-edicion' });
  const formulario = h('form', { method: 'dialog' },
    h('h2', { id: 'titulo-edicion' }, t('Editar QSO')),
    h('p', { class: 'suave' }, t('Guardado el {0}{1}{2}{3}{4}', (q.creado ?? q.inicioUtc).slice(0, 10), q.origen === 'importado' ? ' · importado' : '', q.lotw?.confirmado ? t(' · confirmado en LoTW el {0}', q.lotw.confirmado) : q.lotw?.subido ? t(' · subido a LoTW') : '', q.qrz?.confirmado ? t(' · confirmado en QRZ el {0}', q.qrz.confirmado) : q.qrz?.subido ? t(' · subido a QRZ') : '', q.modificado && q.modificado !== q.creado ? t(' · último cambio {0} UTC', q.modificado.slice(0, 16).replace('T', ' ')) : '')),
    campo(t('Indicativo'), ind), pais,
    h('div', { class: 'rejilla-edicion' },
      campo(t('Fecha UTC'), fecha), campo(t('Hora UTC'), hora), campo(t('Frecuencia (MHz)'), frec),
      campo(t('Banda'), selBanda), campo(t('Modo'), selModo),
      campo(t('RST env.'), rstEnv), campo(t('RST rec.'), rstRec),
      conIntercambio && campo(t('{0} env.', etiquetaInt), intEnv), conIntercambio && campo(t('{0} rec.', etiquetaInt), intRec)),
    (verRef || verLoc) && h('div', { class: 'rejilla-edicion' },
      verRef && campo(t('Ref. del otro'), refOtro),
      verLoc && h('label', { class: 'etiqueta-campo' }, t('Locator'), locOtro, ayudaLoc)),
    campo(t('Notas'), notas),
    error,
    h('div', { class: 'botones-edicion' },
      h('button', { type: 'button', class: 'peligro', value: 'borrar', onclick: () => cerrar({ accion: 'borrar' }) }, t('Borrar QSO')),
      h('span', { class: 'crece' }),
      h('button', { type: 'button', onclick: () => cerrar(null) }, t('Cancelar')),
      h('button', { type: 'submit', class: 'principal' }, t('Guardar cambios'))));
  dialogo.append(formulario);
  verPais();

  let resolver!: (r: Resultado) => void;
  const promesa = new Promise<Resultado>((ok) => { resolver = ok; });
  function cerrar(r: Resultado): void { resolver(r); dialogo.close(); dialogo.remove(); }
  dialogo.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(null); });

  const fallo = (texto: string, foco: HTMLElement) => { error.hidden = false; error.textContent = '✖ ' + texto; foco.focus(); };
  formulario.addEventListener('submit', (e) => {
    e.preventDefault();
    const call = normalizar(ind.value);
    if (!call || !/^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(call)) return fallo(t('El indicativo solo puede llevar letras, cifras y /.'), ind);
    if (!fecha.value) return fallo(t('Falta la fecha.'), fecha);
    const m = HORA.exec(hora.value.trim());
    if (!m) return fallo(t('Hora no válida: escribe HHMM o HH:MM en UTC.'), hora);
    let f: number | undefined;
    if (frec.value.trim()) {
      f = Number(frec.value.replace(',', '.'));
      const b = Number.isFinite(f) ? bandaDeFrecuencia(f) : null;
      if (!b) return fallo(t('{0} MHz no está en ninguna banda de radioaficionado.', frec.value), frec);
      if (b !== selBanda.value) return fallo(t('{0} MHz es de {1}, no de {2}.', frec.value, b, selBanda.value), selBanda);
    }
    if (!rstEnv.value.trim() || !rstRec.value.trim()) return fallo(t('Falta el RST.'), rstEnv.value.trim() ? rstRec : rstEnv);
    const refs = leerReferencias(refOtro.value, preferidos);
    if (verRef && refs.errores.length) return fallo(t('No se reconoce la referencia {0}. Pon el programa delante si hace falta: DME 46250, DEE EVA-001.', refs.errores.join(', ')), refOtro);
    if (verLoc && locOtro.value.trim() && !normalizarLocator(locOtro.value)) return fallo(t('El locator tiene 4, 6 u 8 caracteres, por ejemplo IN80 o IN80dk.'), locOtro);
    if (concurso && !esActivacion(log) && !datosBanda(selBanda.value)?.concurso) return fallo(t('{0} no se permite en concursos.', selBanda.value), selBanda);

    const nuevo: Qso = { ...q, indicativo: call, banda: selBanda.value, rstEnv: rstEnv.value.trim(), rstRec: rstRec.value.trim() };
    const segundos = q.inicioUtc.slice(17, 19) || '00';
    nuevo.inicioUtc = `${fecha.value}T${m[1]}:${m[2]}:${segundos}Z`;
    if (nuevo.inicioUtc.slice(0, 16) !== q.inicioUtc.slice(0, 16)) { nuevo.horaApuntada = `${m[1]}:${m[2]}`; nuevo.referencia = 'utc'; }
    if (selModo.value !== ORIGINAL) {
      const e = MODOS_ELEGIBLES.find((x) => x.nombre === selModo.value)!;
      nuevo.modo = e.modo;
      if (e.submodo) nuevo.submodo = e.submodo; else delete nuevo.submodo;
    }
    if (f !== undefined) nuevo.frecuenciaMhz = f; else delete nuevo.frecuenciaMhz;
    const texto = (v: string) => v.trim().toUpperCase() || undefined;
    if (conIntercambio) { nuevo.intercambioEnv = texto(intEnv.value); nuevo.intercambioRec = texto(intRec.value); }
    nuevo.notas = notas.value.trim() || undefined;
    if (verRef) {
      const r = refsAQso(refs);
      Object.assign(nuevo, r);
      if (!r.sig && sigAjeno) { nuevo.sig = q.sig; nuevo.sigInfo = q.sigInfo; }
    }
    if (verLoc) nuevo.locator = normalizarLocator(locOtro.value) ?? undefined;
    if (call !== q.indicativo) {
      const r = resolverDxcc(datos.cty, call, datos.especiales);
      delete nuevo.dxcc; delete nuevo.pais; delete nuevo.zonaCq;
      if (r) { if (r.entidad.dxcc) nuevo.dxcc = r.entidad.dxcc; nuevo.pais = r.entidad.nombre; nuevo.zonaCq = r.cq; }
    }
    for (const k of Object.keys(nuevo) as (keyof Qso)[]) if (nuevo[k] === undefined) delete nuevo[k];
    cerrar({ accion: 'guardar', qso: nuevo });
  });

  document.body.append(dialogo);
  dialogo.showModal();
  ind.focus();
  ind.select();
  return promesa;
}

/**
 * Vuelve a marcar los repetidos de un concurso en orden de hora: cada QSO se compara con los anteriores.
 * Devuelve solo los QSOs cuya marca cambia, para guardarlos.
 */
export function recalcularRepetidos(qsos: readonly Qso[], regla: ReglaRepetidos): Qso[] {
  const vivos = qsos.filter((q) => !q.borrado).slice()
    .sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc) || (a.creado ?? '').localeCompare(b.creado ?? ''));
  const cambiados: Qso[] = [];
  vivos.forEach((q, i) => {
    const rep = decidirRepetido(vivos.slice(0, i), q, regla).repetido;
    if (rep !== !!q.repetido) {
      const c = { ...q };
      if (rep) c.repetido = true; else delete c.repetido;
      cambiados.push(c);
    }
  });
  return cambiados;
}
