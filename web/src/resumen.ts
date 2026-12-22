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
import { NOMBRES_MULT, defConcurso, puntuarLog } from '../../nucleo/src/puntos.ts';
import { cargarDatos } from './datos.ts';
import { qsosDeLog, guardarLog } from './almacen.ts';
import { h, avisar, icono } from './ui.ts';
import { t, plural, localeNumeros } from '../../nucleo/src/idioma.ts';

const fecha = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const fechaHora = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
const duracion = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);

export async function pantallaResumen(perfil: Perfil, log: Log): Promise<HTMLElement> {
  const qsos = await qsosDeLog(log.id);
  const r = resumirLog(log, qsos, log.locator || perfil.locator);
  const p = puntuarLog(log, qsos, await cargarDatos());
  const num = (n: number) => n.toLocaleString(localeNumeros());
  const activacion = esActivacion(log);
  const nombreTipo = (t: string) => TIPOS_MODO.find((x) => x.tipo === t)?.nombre ?? t;

  // ---------- cifras ----------
  const cifra = (texto: string, valor: string | number, titulo?: string, debajo?: string) =>
    h('div', { class: 'cifra', title: titulo }, h('span', {}, texto), h('strong', {}, valor), debajo && h('small', {}, debajo));
  const cifras = h('div', { class: 'cifras' },
    p && cifra(t('Puntuación'), num(p.total), t('La puntuación reclamada: va en el Cabrillo (CLAIMED-SCORE)'), p.conMults ? `${num(p.puntos)} × ${num(p.mults)}` : undefined),
    cifra(t('QSOs válidos'), r.validos, p || activacion ? undefined : t('Es lo que va en el Cabrillo como puntuación (CLAIMED-SCORE), porque este log no tiene fórmula de puntos')),
    cifra(t('Repetidos'), r.repetidos, t('Salen en el Cabrillo marcados; los correctores los descuentan sin penalizar')),
    cifra(t('Estaciones'), r.estaciones, t('Indicativos distintos; EA5XXX y EA5XXX/P cuentan como uno')),
    cifra(t('Países (DXCC)'), r.paises),
    r.distancia && cifra('ODX', `${r.distancia.odx.km.toLocaleString(localeNumeros())} km`, t('El QSO más lejano con locator. En total, {0} km en {1} con locator', r.distancia.km.toLocaleString(localeNumeros()), plural(r.distancia.qsos, 'QSO', 'QSOs')), `${r.distancia.odx.indicativo} · ${r.distancia.odx.locator}`),
    cifra(t('Tiempo en el aire'), r.total ? duracion(r.minutos) : '—', r.primero ? t('Del primer QSO ({0} UTC) al último ({1} UTC)', fechaHora(r.primero), fechaHora(r.ultimo!)) : undefined,
      r.primero ? t('de {0} a {1} UTC', fechaHora(r.primero), fechaHora(r.ultimo!)) : undefined),
    cifra(t('Mejor hora'), r.mejorHora ? `${r.mejorHora.n}` : '—', r.mejorHora ? t('QSOs válidos entre las {0}:00 y las {1}:59 UTC del {2}', r.mejorHora.hora.slice(11, 13), r.mejorHora.hora.slice(11, 13), fecha(r.mejorHora.hora)) : undefined,
      r.mejorHora ? t('QSOs a las {0}h UTC', r.mejorHora.hora.slice(11, 13)) : undefined));

  // ---------- banda × familia de modo ----------
  const tablaBandas = r.porBanda.length
    ? h('div', { class: 'desplaza' }, h('table', { class: 'tabla-resumen' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('Banda')), r.tipos.map((t) => h('th', { scope: 'col', class: 'num' }, nombreTipo(t))), h('th', { scope: 'col', class: 'num' }, t('Total')))),
      h('tbody', {}, r.porBanda.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.banda),
        r.tipos.map((t) => h('td', { class: 'num' }, b.porTipo[t] ?? '·')), h('td', { class: 'num tot' }, b.total)))),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, t('Total')),
        r.tipos.map((t) => h('td', { class: 'num' }, r.porBanda.reduce((s, b) => s + (b.porTipo[t] ?? 0), 0))),
        h('td', { class: 'num tot' }, r.validos)))))
    : h('p', { class: 'suave' }, t('Aún no hay QSOs válidos.'));

  // ---------- puntos y multiplicadores ----------
  const tablaPuntos = p && p.porBanda.length > 0 && h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-puntos' },
    h('h2', { id: 'h-puntos', class: 'titulo-seccion' }, t('Puntos por banda')),
    h('div', { class: 'desplaza' }, h('table', { class: 'tabla-resumen' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('Banda')), h('th', { scope: 'col', class: 'num' }, 'QSOs'), h('th', { scope: 'col', class: 'num' }, t('Puntos')), p.conMults && h('th', { scope: 'col', class: 'num' }, t('Mult. nuevos')))),
      h('tbody', {}, p.porBanda.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.banda), h('td', { class: 'num' }, num(b.qsos)), h('td', { class: 'num' }, num(b.puntos)), p.conMults && h('td', { class: 'num' }, num(b.mults))))),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, t('Total')), h('td', { class: 'num' }, num(r.validos)), h('td', { class: 'num' }, num(p.puntos)), p.conMults && h('td', { class: 'num' }, num(p.mults)))))),
    p.conMults && h('p', { class: 'nota-panel' }, p.porTipo.map((x) => `${NOMBRES_MULT[x.tipo]}: ${num(x.n)}`).join(' · ')),
    h('p', { class: 'nota-panel' }, defConcurso(log.puntuacion?.concurso)?.nombre ?? t('Fórmula propia'), ' · ', t('puntuación reclamada, antes de que el corrector revise los logs.')));

  // ---------- ritmo por hora ----------
  const max = Math.max(1, ...r.porHora.map((x) => x.n));
  const cadaCuantas = Math.ceil(r.porHora.length / 12);
  const ritmo = r.porHora.length
    ? h('div', {},
      h('div', { class: 'barras barras-resumen', role: 'img', 'aria-label': t('QSOs válidos por hora UTC: ') + r.porHora.map((x) => `${fechaHora(x.hora)}, ${x.n}`).join('; ') },
        r.porHora.map((x) => h('span', { class: x === r.mejorHora ? 'ahora' : undefined, style: `height: ${x.n ? Math.max(4, (x.n / max) * 100) : 2}%`, title: `${fechaHora(x.hora)} UTC · ${plural(x.n, 'QSO', 'QSOs')}` }))),
      h('div', { class: 'ejes-barras', 'aria-hidden': 'true' }, r.porHora.map((x, i) => h('span', {}, i % cadaCuantas === 0 ? x.hora.slice(11, 13) + 'h' : ''))),
      h('p', { class: 'nota-panel' }, t('Horas UTC del {0}{1}. Resaltada, la mejor hora. Pasa el ratón por una barra para ver su cifra.', fecha(r.porHora[0].hora), r.porHora.at(-1)!.hora.slice(0, 10) !== r.porHora[0].hora.slice(0, 10) ? t(' al {0}', fecha(r.porHora.at(-1)!.hora)) : '')))
    : h('p', { class: 'suave' }, t('Sin QSOs todavía.'));

  // ---------- países ----------
  const paises = r.paisesMas.length
    ? h('ol', { class: 'lista-resumen' }, r.paisesMas.map((p) => h('li', {}, h('span', {}, p.pais), h('strong', { class: 'mono' }, p.n))))
    : h('p', { class: 'suave' }, t('Sin países todavía.'));

  // ---------- revisar ----------
  const lista = (qs: Qso[]) => qs.slice(0, 5).map((q) => `${q.indicativo} (${fechaHora(q.inicioUtc)} ${q.banda} ${nombreModo(q.modo, q.submodo)})`).join(', ') + (qs.length > 5 ? '…' : '');
  const linea = (clase: 'bien' | 'aviso' | 'info', texto: string) =>
    h('span', { class: 'comprobacion ' + clase }, icono(clase === 'bien' ? 'ok' : clase === 'aviso' ? 'aviso' : 'info'), h('span', { class: 'crece' }, texto));
  const { sinIntercambio, fueraDeBandas, fueraDeFechas } = r.revisar;
  const evento = activacion ? t('de la activación') : t('del concurso');
  const revisar = h('div', { class: 'comprobaciones' },
    h('h2', { class: 'titulo-seccion' }, t('Antes de enviarlo')),
    !r.total && linea('info', t('El log está vacío.')),
    r.activacion.map((a) => {
      const tiempo = a.minutos >= 60 ? `${Math.floor(a.minutos / 60)} h ${a.minutos % 60} min` : `${a.minutos} min`;
      const hecho = `${a.nombre} ${a.referencia}: ${plural(a.validos, t('QSO válido'), t('QSOs válidos'))}${a.minimo?.minutos ? t(' en {0}', tiempo) : ''}`;
      if (a.cumple === null) return linea('info', `${hecho}. ${a.programa === 'OTRO' ? t('Sin mínimo apuntado.') : t('No pide un mínimo de QSOs.')}`);
      if (a.cumple) return linea('bien', t('{0}, la activación cuenta (pide {1}).', hecho, textoMinimo(a.minimo)));
      const faltan = a.minimo!.qsos !== undefined && a.validos < a.minimo!.qsos ? t('faltan {0} QSOs', a.minimo!.qsos - a.validos) : '';
      const faltaTiempo = a.minimo!.minutos !== undefined && a.minutos < a.minimo!.minutos ? t('faltan {0} min en el aire', a.minimo!.minutos - a.minutos) : '';
      return linea('aviso', t('{0}. Pide {1}: {2}.', hecho, textoMinimo(a.minimo), [faltan, faltaTiempo].filter(Boolean).join(a.minimo!.cualquiera ? t(' o ') : t(' y '))));
    }),
    r.activacion.map((a) => definicion(a.programa).nota && h('span', { class: 'suave nota' }, `${a.nombre}: ${definicion(a.programa).nota}`)),
    p?.faltaPropio && linea('aviso', p.faltaPropio),
    p?.avisos.slice(0, 5).map((a) => linea('aviso', `${a.qso.indicativo} (${fechaHora(a.qso.inicioUtc)} ${a.qso.banda}): ${a.motivo}`)),
    !!p && p.avisos.length > 5 && linea('aviso', t('Y {0} más con algo que revisar en la puntuación.', plural(p.avisos.length - 5, 'QSO', 'QSOs'))),
    sinIntercambio.length > 0 && linea('aviso', t('{0} sin intercambio recibido: {1}', plural(sinIntercambio.length, 'QSO', 'QSOs'), lista(sinIntercambio))),
    fueraDeBandas.length > 0 && linea('aviso', t('{0} fuera de las bandas {1}: {2}', plural(fueraDeBandas.length, 'QSO', 'QSOs'), evento, lista(fueraDeBandas))),
    fueraDeFechas.length > 0 && linea('aviso', t('{0} fuera de las fechas {1}: {2}', plural(fueraDeFechas.length, 'QSO', 'QSOs'), evento, lista(fueraDeFechas))),
    r.total > 0 && !sinIntercambio.length && !fueraDeBandas.length && !fueraDeFechas.length && linea('bien', activacion ? t('Todos están dentro de las bandas y las fechas de la activación.') : t('Todos tienen intercambio y están dentro de las bandas y las fechas del concurso.')),
    r.repetidos > 0 && !activacion && linea('info', t('{0} en el Cabrillo marcado{1} y no cuenta{2} en la puntuación.', plural(r.repetidos, 'repetido sale', 'repetidos salen'), r.repetidos === 1 ? '' : 's', r.repetidos === 1 ? '' : 'n')),
    (sinIntercambio.length > 0 || fueraDeBandas.length > 0 || fueraDeFechas.length > 0) && h('span', { class: 'suave nota' }, t('Se corrigen en el log pulsando sobre el indicativo.')));

  // ---------- cierre ----------
  const cerrado = log.estado === 'cerrado';
  const cambiarEstado = async () => {
    if (!cerrado && !confirm(t('¿Cerrar «{0}»? Se puede seguir consultando y exportando; para añadir QSOs habrá que volver a abrirlo.', log.nombre))) return;
    log.estado = cerrado ? 'abierto' : 'cerrado';
    await guardarLog(log);
    avisar(cerrado ? t('«{0}» vuelve a estar abierto.', log.nombre) : t('✓ «{0}» cerrado.', log.nombre));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
  const cierre = h('section', { class: 'tarjeta panel-lateral cierre', 'aria-labelledby': 'h-cierre' },
    h('h2', { id: 'h-cierre', class: 'titulo-seccion' }, cerrado ? t('Log cerrado') : t('Cerrar el log')),
    h('span', { class: 'suave' }, cerrado
      ? t('No se pueden añadir QSOs desde el registro. Puedes exportarlo cuando quieras o volver a abrirlo.')
      : activacion ? t('Cuando acabes: exporta el ADIF, mándalo a cada programa o diploma y a tu logbook, y cierra el log para que no se añadan QSOs por error.')
      : t('Cuando acabes: exporta el Cabrillo para el corrector y el ADIF para tu logbook, y cierra el log para que no se añadan QSOs por error.')),
    h('div', { class: 'botones-cierre' },
      h('a', { class: 'boton principal', href: '#/exportar/' + log.id }, icono('importar'), activacion ? t('Exportar ADIF') : t('Exportar Cabrillo o ADIF')),
      h('button', { type: 'button', onclick: cambiarEstado }, cerrado ? t('Volver a abrirlo') : t('Cerrar el log'))));

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {},
        h('h1', {}, t('Resumen de {0}', log.nombre)),
        h('p', {}, [log.indicativoEstacion, ...programasDe(log).map((p) => `${p.nombre} ${p.referencia}`), [fecha(log.inicio), fecha(log.fin)].filter(Boolean).join(' – '), plural(r.total, 'QSO', 'QSOs'), cerrado ? t('cerrado') : t('en curso')].filter(Boolean).join(' · '))),
      h('a', { href: '#/log/' + log.id }, t('← Volver al log'))),
    cifras,
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' }, tablaPuntos,
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-bandas' }, h('h2', { id: 'h-bandas', class: 'titulo-seccion' }, t('QSOs válidos por banda y modo')), tablaBandas),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-ritmo' }, h('h2', { id: 'h-ritmo', class: 'titulo-seccion' }, t('Ritmo por hora')), ritmo)),
      h('div', { class: 'col-estrecha' },
        cierre,
        h('section', { class: 'tarjeta panel-lateral' }, revisar),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-paises' }, h('h2', { id: 'h-paises', class: 'titulo-seccion' }, t('Países con más QSOs')), paises))));
}
