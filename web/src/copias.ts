// Chirptenna Log web — pantalla «Copias de seguridad»: copia completa, copia automática y restaurar.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { leerCopia, planRestaurar, type Copia } from '../../nucleo/src/copia.ts';
import { listarLogs, todosLosQsos, restaurar, leerPerfil } from './almacen.ts';
import {
  textoCopiaCompleta, estadoCopia, elegirCarpeta, permitirCarpeta, dejarDeCopiar,
  copiarAhora, leerUltimaCopia, marcarCopia, errorCopia, estadoCambia, COPIAS_GUARDADAS,
} from './copia-auto.ts';
import { h, poner, avisar, descargar, icono } from './ui.ts';
import { esEscritorio } from './escritorio.ts';
import { t, plural, localeNumeros } from '../../nucleo/src/idioma.ts';

const partesFecha = (iso: string) => {
  const d = new Date(iso);
  return { hoy: d.toDateString() === new Date().toDateString(), dia: d.toLocaleDateString(localeNumeros()), hora: d.toLocaleTimeString(localeNumeros(), { hour: '2-digit', minute: '2-digit' }) };
};
/** «hoy a las 16:05» o «el 10/12/2026 a las 16:05». */
const cuando = (iso: string) => {
  if (!iso) return t('nunca');
  const p = partesFecha(iso);
  return p.hoy ? t('hoy a las {0}', p.hora) : t('el {0} a las {1}', p.dia, p.hora);
};
/** «de hoy a las 16:05» o «del 10/12/2026 a las 16:05». */
const delDia = (iso: string) => {
  const p = partesFecha(iso);
  return p.hoy ? t('de hoy a las {0}', p.hora) : t('del {0} a las {1}', p.dia, p.hora);
};

export async function pantallaCopias(): Promise<HTMLElement> {
  // ---------- copia completa ----------
  const infoCompleta = h('span', { class: 'suave' });
  const pintarInfo = async () => {
    const [logs, qsos] = await Promise.all([listarLogs(), todosLosQsos()]);
    poner(infoCompleta, t('{0} y {1} · última copia: {2}', plural(logs.length, 'log', 'logs'), plural(qsos.filter((q) => !q.borrado).length, 'QSO', 'QSOs'), cuando(await leerUltimaCopia())));
  };
  const descargarCopia = async () => {
    const c = await textoCopiaCompleta();
    descargar(c.nombre, c.texto, 'application/octet-stream');
    await marcarCopia();
    avisar(t('✓ {0} descargado ({1})', c.nombre, plural(c.qsos, 'QSO', 'QSOs')));
    void pintarInfo();
  };

  // ---------- copia automática ----------
  const cajaAuto = h('div', { class: 'pila-peque' });
  async function pintarAuto(): Promise<void> {
    const e = await estadoCopia();
    const ultima = await leerUltimaCopia();
    const fallo = errorCopia();
    if (e.estado === 'sin-soporte') {
      poner(cajaAuto, h('p', { class: 'mensaje aviso' }, t('⚠ Este navegador no deja a las webs escribir en una carpeta. Funciona en Chrome y Edge de ordenador; en Safari, Firefox y en el móvil, descarga la copia completa de vez en cuando.')));
      return;
    }
    if (e.estado === 'sin-carpeta') {
      poner(cajaAuto,
        h('p', {}, t('Elige una carpeta y Chirptenna Log guardará ahí una copia completa cada vez que cambie algo, unos segundos después. Si la carpeta es de Google Drive, OneDrive o Dropbox, la copia sube sola a la nube.')),
        h('p', { class: 'suave nota' }, t('Se guarda un archivo por día y se conservan los {0} últimos.', COPIAS_GUARDADAS)),
        h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', class: 'principal', onclick: async () => { const n = await elegirCarpeta(); if (n) avisar(t('✓ Copia automática en «{0}»', n)); void pintarTodo(); } }, t('Elegir carpeta…'))));
      return;
    }
    if (e.estado === 'sin-permiso') {
      poner(cajaAuto,
        h('p', { class: 'mensaje aviso con-accion' }, t('⚠ El navegador pide permiso otra vez para guardar en «{0}».', e.carpeta),
          h('button', { type: 'button', class: 'derecha principal', onclick: async () => { if (await permitirCarpeta()) avisar(t('✓ Copia automática activa')); void pintarTodo(); } }, t('Permitir'))),
        h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', onclick: async () => { await elegirCarpeta(); void pintarTodo(); } }, t('Elegir otra carpeta…')),
          h('button', { type: 'button', class: 'enlace', onclick: async () => { await dejarDeCopiar(); void pintarTodo(); } }, t('Dejar de hacer copias'))));
      return;
    }
    poner(cajaAuto,
      h('span', { class: 'comprobacion ' + (fallo ? 'aviso' : 'bien') }, icono(fallo ? 'aviso' : 'ok'),
        h('span', { class: 'crece' }, fallo ? t('No se pudo guardar la última copia en «{0}»: {1}', e.carpeta, fallo) : t('Activa en «{0}». Última copia: {1}.', e.carpeta, cuando(ultima)))),
      h('p', { class: 'suave nota' }, t('Se guarda unos segundos después de cada cambio y al salir de la app. Un archivo por día; se conservan los {0} últimos.', COPIAS_GUARDADAS)),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', onclick: async () => { if (await copiarAhora()) avisar(t('✓ Copia guardada')); void pintarTodo(); } }, t('Copiar ahora')),
        !esEscritorio() && h('button', { type: 'button', onclick: async () => { const n = await elegirCarpeta(); if (n) avisar(t('✓ Copia automática en «{0}»', n)); void pintarTodo(); } }, t('Cambiar de carpeta…')),
        !esEscritorio() && h('button', { type: 'button', class: 'enlace', onclick: async () => { await dejarDeCopiar(); avisar(t('Copia automática desactivada. La carpeta y sus copias no se tocan.')); void pintarTodo(); } }, t('Dejar de hacer copias'))));
  }

  // ---------- restaurar ----------
  const archivo = h('input', { type: 'file', accept: '.json,application/json' });
  const resultado = h('div', { class: 'pila-peque' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0];
    if (!f) return;
    let c: Copia & { descartados: number };
    try { c = leerCopia(await f.text()); } catch (e) { poner(resultado, h('p', { class: 'mensaje error' }, `✖ ${f.name}: ${(e as Error).message}`)); return; }
    const actual = { logs: await listarLogs(), qsos: await todosLosQsos() };
    const p = planRestaurar(actual, c);
    const vivos = c.qsos.filter((q) => !q.borrado).length;
    const anadir = async () => {
      await restaurar({ logs: p.logsNuevos, qsos: [...p.qsosNuevos, ...p.qsosMasRecientes], perfil: (await leerPerfil()) ? undefined : c.perfil, sustituir: false });
      avisar(t('✓ Restaurado: {0} y {1}', plural(p.logsNuevos.length, 'log nuevo', 'logs nuevos'), plural(p.qsosNuevos.length, 'QSO nuevo', 'QSOs nuevos')));
      location.hash = '#/';
    };
    const sustituir = async () => {
      if (!confirm(t('¿Sustituir todo lo de este navegador por la copia {0}? Se borran los {1} y {2} que hay ahora y no se puede deshacer.', delDia(c.creada), plural(actual.qsos.filter((q) => !q.borrado).length, 'QSO', 'QSOs'), plural(actual.logs.length, 'log', 'logs')))) return;
      await restaurar({ logs: c.logs, qsos: c.qsos, perfil: c.perfil, sustituir: true });
      avisar(t('✓ Copia restaurada: {0} y {1}', plural(c.logs.length, 'log', 'logs'), plural(vivos, 'QSO', 'QSOs')));
      location.hash = '#/';
    };
    const nada = !p.logsNuevos.length && !p.qsosNuevos.length && !p.qsosMasRecientes.length;
    poner(resultado,
      h('p', {}, h('strong', {}, t('Copia {0}', delDia(c.creada))), t(' · {0} · {1} y {2} · Chirptenna Log {3}', c.perfil?.indicativo ?? t('sin indicativo'), plural(c.logs.length, 'log', 'logs'), plural(vivos, 'QSO', 'QSOs'), c.versionPrograma ?? '')),
      h('div', { class: 'cifras' },
        h('div', { class: 'cifra' }, h('span', {}, t('Logs nuevos')), h('strong', {}, p.logsNuevos.length)),
        h('div', { class: 'cifra' }, h('span', {}, t('QSOs nuevos')), h('strong', {}, p.qsosNuevos.length)),
        h('div', { class: 'cifra', title: t('Ya estaban, pero en la copia están editados o borrados más tarde') }, h('span', {}, t('Más recientes en la copia')), h('strong', {}, p.qsosMasRecientes.length)),
        h('div', { class: 'cifra' }, h('span', {}, t('Ya estaban')), h('strong', {}, p.qsosQueYaEstaban))),
      c.descartados > 0 && h('p', { class: 'mensaje aviso' }, `⚠ ${plural(c.descartados, t('QSO dañado no se restaurará'), t('QSOs dañados no se restaurarán'))}.`),
      h('p', { class: 'suave nota' }, t('«Añadir lo que falta» no borra nada de este navegador. «Sustituir todo» deja el navegador exactamente como estaba en la copia.')),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', class: 'principal', disabled: nada, onclick: anadir }, nada ? t('No hay nada nuevo que añadir') : t('Añadir lo que falta')),
        h('button', { type: 'button', class: 'peligro', onclick: sustituir }, t('Sustituir todo…'))));
  });

  async function pintarTodo(): Promise<void> { await Promise.all([pintarInfo(), pintarAuto()]); }
  // Se repinta si la copia automática cambia de estado mientras se mira la pantalla.
  const repintar = () => { if (document.body.contains(cajaAuto)) void pintarTodo(); else estadoCambia.removeEventListener('cambio', repintar); };
  estadoCambia.addEventListener('cambio', repintar);
  await pintarTodo();

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, t('Copias de seguridad')),
        h('p', {}, esEscritorio() ? t('Los QSOs se guardan en la carpeta de datos del programa, y cada día se hace sola una copia completa. Una copia completa guarda todo (perfil, diario, concursos con su configuración y QSOs) para recuperarlo aquí o en otro ordenador.') : t('En la versión web los QSOs viven en este navegador. Una copia completa guarda todo (perfil, diario, concursos con su configuración y QSOs) para recuperarlo aquí o en otro ordenador.'))),
      h('a', { href: '#/' }, t('← Volver al inicio'))),
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-auto' },
          h('h2', { id: 'h-auto', class: 'titulo-seccion' }, t('Copia automática en una carpeta')), cajaAuto),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-restaurar' },
          h('h2', { id: 'h-restaurar', class: 'titulo-seccion' }, t('Restaurar una copia')),
          h('span', { class: 'suave' }, t('Abre un archivo de copia (.json) de Chirptenna Log. Antes de tocar nada se enseña qué hay en él.')),
          h('label', { class: 'etiqueta-campo' }, t('Archivo de copia'), archivo), resultado)),
      h('div', { class: 'col-estrecha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-completa' },
          h('h2', { id: 'h-completa', class: 'titulo-seccion' }, t('Copia completa')),
          h('span', {}, t('Un archivo con todo, para guardarlo donde quieras o pasarlo a otro ordenador.')),
          infoCompleta,
          h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', class: 'principal', onclick: descargarCopia }, icono('importar'), t('Descargar copia completa')))),
        h('section', { class: 'tarjeta panel-lateral' },
          h('h2', { class: 'titulo-seccion' }, t('¿Y el ADIF?')),
          h('span', { class: 'suave' }, t('El ADIF es para llevar los QSOs a otros programas, LoTW o QRZ, pero no guarda la configuración de los concursos. Para recuperarlo todo, usa la copia completa.'))))));
}
