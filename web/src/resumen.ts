// Chirptenna Log web — resumen y cierre de un concurso o activación.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Cifras, QSOs válidos por banda y familia de modo, ritmo por hora, países y lo que conviene
// revisar antes de enviar el Cabrillo. Desde aquí se cierra el log (y se vuelve a abrir).

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';
import { TIPOS_MODO, nombreModo } from '../../nucleo/src/bandas.ts';
import { resumirLog } from '../../nucleo/src/resumen.ts';
import { esActivacion, programasDe, definicion, textoMinimo } from '../../nucleo/src/referencias.ts';
import { qsosDeLog, guardarLog } from './almacen.ts';
import { h, avisar, icono } from './ui.ts';

const fecha = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const fechaHora = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
const duracion = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es')} ${n === 1 ? uno : varios}`;

export async function pantallaResumen(perfil: Perfil, log: Log): Promise<HTMLElement> {
  const qsos = await qsosDeLog(log.id);
  const r = resumirLog(log, qsos, log.locator || perfil.locator);
  const activacion = esActivacion(log);
  const nombreTipo = (t: string) => TIPOS_MODO.find((x) => x.tipo === t)?.nombre ?? t;

  // ---------- cifras ----------
  const cifra = (texto: string, valor: string | number, titulo?: string, debajo?: string) =>
    h('div', { class: 'cifra', title: titulo }, h('span', {}, texto), h('strong', {}, valor), debajo && h('small', {}, debajo));
  const cifras = h('div', { class: 'cifras' },
    cifra('QSOs válidos', r.validos, 'Puntuación declarada en el Cabrillo (CLAIMED-SCORE) mientras no haya fórmula de puntos'),
    cifra('Repetidos', r.repetidos, 'Salen en el Cabrillo marcados; los correctores los descuentan sin penalizar'),
    cifra('Estaciones', r.estaciones, 'Indicativos distintos; EA5XXX y EA5XXX/P cuentan como uno'),
    cifra('Países (DXCC)', r.paises),
    r.distancia && cifra('ODX', `${r.distancia.odx.km.toLocaleString('es')} km`, `El QSO más lejano con locator. En total, ${r.distancia.km.toLocaleString('es')} km en ${plural(r.distancia.qsos, 'QSO', 'QSOs')} con locator`, `${r.distancia.odx.indicativo} · ${r.distancia.odx.locator}`),
    cifra('Tiempo en el aire', r.total ? duracion(r.minutos) : '—', r.primero ? `Del primer QSO (${fechaHora(r.primero)} UTC) al último (${fechaHora(r.ultimo!)} UTC)` : undefined,
      r.primero ? `de ${fechaHora(r.primero)} a ${fechaHora(r.ultimo!)} UTC` : undefined),
    cifra('Mejor hora', r.mejorHora ? `${r.mejorHora.n}` : '—', r.mejorHora ? `QSOs válidos entre las ${r.mejorHora.hora.slice(11, 13)}:00 y las ${r.mejorHora.hora.slice(11, 13)}:59 UTC del ${fecha(r.mejorHora.hora)}` : undefined,
      r.mejorHora ? `QSOs a las ${r.mejorHora.hora.slice(11, 13)}h UTC` : undefined));

  // ---------- banda × familia de modo ----------
  const tablaBandas = r.porBanda.length
    ? h('div', { class: 'desplaza' }, h('table', { class: 'tabla-resumen' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Banda'), r.tipos.map((t) => h('th', { scope: 'col', class: 'num' }, nombreTipo(t))), h('th', { scope: 'col', class: 'num' }, 'Total'))),
      h('tbody', {}, r.porBanda.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.banda),
        r.tipos.map((t) => h('td', { class: 'num' }, b.porTipo[t] ?? '·')), h('td', { class: 'num tot' }, b.total)))),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Total'),
        r.tipos.map((t) => h('td', { class: 'num' }, r.porBanda.reduce((s, b) => s + (b.porTipo[t] ?? 0), 0))),
        h('td', { class: 'num tot' }, r.validos)))))
    : h('p', { class: 'suave' }, 'Aún no hay QSOs válidos.');

  // ---------- ritmo por hora ----------
  const max = Math.max(1, ...r.porHora.map((x) => x.n));
  const cadaCuantas = Math.ceil(r.porHora.length / 12);
  const ritmo = r.porHora.length
    ? h('div', {},
      h('div', { class: 'barras barras-resumen', role: 'img', 'aria-label': 'QSOs válidos por hora UTC: ' + r.porHora.map((x) => `${fechaHora(x.hora)}, ${x.n}`).join('; ') },
        r.porHora.map((x) => h('span', { class: x === r.mejorHora ? 'ahora' : undefined, style: `height: ${x.n ? Math.max(4, (x.n / max) * 100) : 2}%`, title: `${fechaHora(x.hora)} UTC · ${plural(x.n, 'QSO', 'QSOs')}` }))),
      h('div', { class: 'ejes-barras', 'aria-hidden': 'true' }, r.porHora.map((x, i) => h('span', {}, i % cadaCuantas === 0 ? x.hora.slice(11, 13) + 'h' : ''))),
      h('p', { class: 'nota-panel' }, `Horas UTC del ${fecha(r.porHora[0].hora)}${r.porHora.at(-1)!.hora.slice(0, 10) !== r.porHora[0].hora.slice(0, 10) ? ` al ${fecha(r.porHora.at(-1)!.hora)}` : ''}. Resaltada, la mejor hora. Pasa el ratón por una barra para ver su cifra.`))
    : h('p', { class: 'suave' }, 'Sin QSOs todavía.');

  // ---------- países ----------
  const paises = r.paisesMas.length
    ? h('ol', { class: 'lista-resumen' }, r.paisesMas.map((p) => h('li', {}, h('span', {}, p.pais), h('strong', { class: 'mono' }, p.n))))
    : h('p', { class: 'suave' }, 'Sin países todavía.');

  // ---------- revisar ----------
  const lista = (qs: Qso[]) => qs.slice(0, 5).map((q) => `${q.indicativo} (${fechaHora(q.inicioUtc)} ${q.banda} ${nombreModo(q.modo, q.submodo)})`).join(', ') + (qs.length > 5 ? '…' : '');
  const linea = (clase: 'bien' | 'aviso' | 'info', texto: string) =>
    h('span', { class: 'comprobacion ' + clase }, icono(clase === 'bien' ? 'ok' : clase === 'aviso' ? 'aviso' : 'info'), h('span', { class: 'crece' }, texto));
  const { sinIntercambio, fueraDeBandas, fueraDeFechas } = r.revisar;
  const evento = activacion ? 'de la activación' : 'del concurso';
  const revisar = h('div', { class: 'comprobaciones' },
    h('h2', { class: 'titulo-seccion' }, 'Antes de enviarlo'),
    !r.total && linea('info', 'El log está vacío.'),
    r.activacion.map((a) => {
      const tiempo = a.minutos >= 60 ? `${Math.floor(a.minutos / 60)} h ${a.minutos % 60} min` : `${a.minutos} min`;
      const hecho = `${a.nombre} ${a.referencia}: ${plural(a.validos, 'QSO válido', 'QSOs válidos')}${a.minimo?.minutos ? ` en ${tiempo}` : ''}`;
      if (a.cumple === null) return linea('info', `${hecho}. ${a.programa === 'OTRO' ? 'Sin mínimo apuntado.' : 'No pide un mínimo de QSOs.'}`);
      if (a.cumple) return linea('bien', `${hecho}, la activación cuenta (pide ${textoMinimo(a.minimo)}).`);
      const faltan = a.minimo!.qsos !== undefined && a.validos < a.minimo!.qsos ? `faltan ${a.minimo!.qsos - a.validos} QSOs` : '';
      const faltaTiempo = a.minimo!.minutos !== undefined && a.minutos < a.minimo!.minutos ? `faltan ${a.minimo!.minutos - a.minutos} min en el aire` : '';
      return linea('aviso', `${hecho}. Pide ${textoMinimo(a.minimo)}: ${[faltan, faltaTiempo].filter(Boolean).join(a.minimo!.cualquiera ? ' o ' : ' y ')}.`);
    }),
    r.activacion.map((a) => definicion(a.programa).nota && h('span', { class: 'suave nota' }, `${a.nombre}: ${definicion(a.programa).nota}`)),
    sinIntercambio.length > 0 && linea('aviso', `${plural(sinIntercambio.length, 'QSO', 'QSOs')} sin intercambio recibido: ${lista(sinIntercambio)}`),
    fueraDeBandas.length > 0 && linea('aviso', `${plural(fueraDeBandas.length, 'QSO', 'QSOs')} fuera de las bandas ${evento}: ${lista(fueraDeBandas)}`),
    fueraDeFechas.length > 0 && linea('aviso', `${plural(fueraDeFechas.length, 'QSO', 'QSOs')} fuera de las fechas ${evento}: ${lista(fueraDeFechas)}`),
    r.total > 0 && !sinIntercambio.length && !fueraDeBandas.length && !fueraDeFechas.length && linea('bien', activacion ? 'Todos están dentro de las bandas y las fechas de la activación.' : 'Todos tienen intercambio y están dentro de las bandas y las fechas del concurso.'),
    r.repetidos > 0 && !activacion && linea('info', `${plural(r.repetidos, 'repetido sale', 'repetidos salen')} en el Cabrillo marcado${r.repetidos === 1 ? '' : 's'} y no cuenta${r.repetidos === 1 ? '' : 'n'} en la puntuación.`),
    (sinIntercambio.length > 0 || fueraDeBandas.length > 0 || fueraDeFechas.length > 0) && h('span', { class: 'suave nota' }, 'Se corrigen en el log pulsando sobre el indicativo.'));

  // ---------- cierre ----------
  const cerrado = log.estado === 'cerrado';
  const cambiarEstado = async () => {
    if (!cerrado && !confirm(`¿Cerrar «${log.nombre}»? Se puede seguir consultando y exportando; para añadir QSOs habrá que volver a abrirlo.`)) return;
    log.estado = cerrado ? 'abierto' : 'cerrado';
    await guardarLog(log);
    avisar(cerrado ? `«${log.nombre}» vuelve a estar abierto.` : `✓ «${log.nombre}» cerrado.`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
  const cierre = h('section', { class: 'tarjeta panel-lateral cierre', 'aria-labelledby': 'h-cierre' },
    h('h2', { id: 'h-cierre', class: 'titulo-seccion' }, cerrado ? 'Log cerrado' : 'Cerrar el log'),
    h('span', { class: 'suave' }, cerrado
      ? 'No se pueden añadir QSOs desde el registro. Puedes exportarlo cuando quieras o volver a abrirlo.'
      : activacion ? 'Cuando acabes: exporta el ADIF, mándalo a cada programa o diploma y a tu logbook, y cierra el log para que no se añadan QSOs por error.'
      : 'Cuando acabes: exporta el Cabrillo para el corrector y el ADIF para tu logbook, y cierra el log para que no se añadan QSOs por error.'),
    h('div', { class: 'botones-cierre' },
      h('a', { class: 'boton principal', href: '#/exportar/' + log.id }, icono('importar'), activacion ? 'Exportar ADIF' : 'Exportar Cabrillo o ADIF'),
      h('button', { type: 'button', onclick: cambiarEstado }, cerrado ? 'Volver a abrirlo' : 'Cerrar el log')));

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {},
        h('h1', {}, 'Resumen de ', log.nombre),
        h('p', {}, [log.indicativoEstacion, ...programasDe(log).map((p) => `${p.nombre} ${p.referencia}`), [fecha(log.inicio), fecha(log.fin)].filter(Boolean).join(' – '), plural(r.total, 'QSO', 'QSOs'), cerrado ? 'cerrado' : 'en curso'].filter(Boolean).join(' · '))),
      h('a', { href: '#/log/' + log.id }, '← Volver al log')),
    cifras,
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-bandas' }, h('h2', { id: 'h-bandas', class: 'titulo-seccion' }, 'QSOs válidos por banda y modo'), tablaBandas),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-ritmo' }, h('h2', { id: 'h-ritmo', class: 'titulo-seccion' }, 'Ritmo por hora'), ritmo)),
      h('div', { class: 'col-estrecha' },
        cierre,
        h('section', { class: 'tarjeta panel-lateral' }, revisar),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-paises' }, h('h2', { id: 'h-paises', class: 'titulo-seccion' }, 'Países con más QSOs'), paises))));
}
