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

const cuando = (iso: string) => {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  const hoy = new Date().toDateString() === d.toDateString();
  return (hoy ? 'hoy' : d.toLocaleDateString('es')) + ' a las ' + d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
};
/** «de hoy a las 16:05» o «del 10/12/2026 a las 16:05». */
const delDia = (iso: string) => { const c = cuando(iso); return c.startsWith('hoy') ? 'de ' + c : 'del ' + c; };
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es')} ${n === 1 ? uno : varios}`;

export async function pantallaCopias(): Promise<HTMLElement> {
  // ---------- copia completa ----------
  const infoCompleta = h('span', { class: 'suave' });
  const pintarInfo = async () => {
    const [logs, qsos] = await Promise.all([listarLogs(), todosLosQsos()]);
    poner(infoCompleta, `${plural(logs.length, 'log', 'logs')} y ${plural(qsos.filter((q) => !q.borrado).length, 'QSO', 'QSOs')} · última copia: ${cuando(await leerUltimaCopia())}`);
  };
  const descargarCopia = async () => {
    const c = await textoCopiaCompleta();
    descargar(c.nombre, c.texto, 'application/octet-stream');
    await marcarCopia();
    avisar(`✓ ${c.nombre} descargado (${plural(c.qsos, 'QSO', 'QSOs')})`);
    void pintarInfo();
  };

  // ---------- copia automática ----------
  const cajaAuto = h('div', { class: 'pila-peque' });
  async function pintarAuto(): Promise<void> {
    const e = await estadoCopia();
    const ultima = await leerUltimaCopia();
    const fallo = errorCopia();
    if (e.estado === 'sin-soporte') {
      poner(cajaAuto, h('p', { class: 'mensaje aviso' }, '⚠ Este navegador no deja a las webs escribir en una carpeta. Funciona en Chrome y Edge de ordenador; en Safari, Firefox y en el móvil, descarga la copia completa de vez en cuando.'));
      return;
    }
    if (e.estado === 'sin-carpeta') {
      poner(cajaAuto,
        h('p', {}, 'Elige una carpeta y Chirptenna Log guardará ahí una copia completa cada vez que cambie algo, unos segundos después. Si la carpeta es de Google Drive, OneDrive o Dropbox, la copia sube sola a la nube.'),
        h('p', { class: 'suave nota' }, `Se guarda un archivo por día y se conservan los ${COPIAS_GUARDADAS} últimos.`),
        h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', class: 'principal', onclick: async () => { const n = await elegirCarpeta(); if (n) avisar(`✓ Copia automática en «${n}»`); void pintarTodo(); } }, 'Elegir carpeta…')));
      return;
    }
    if (e.estado === 'sin-permiso') {
      poner(cajaAuto,
        h('p', { class: 'mensaje aviso con-accion' }, `⚠ El navegador pide permiso otra vez para guardar en «${e.carpeta}».`,
          h('button', { type: 'button', class: 'derecha principal', onclick: async () => { if (await permitirCarpeta()) avisar('✓ Copia automática activa'); void pintarTodo(); } }, 'Permitir')),
        h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', onclick: async () => { await elegirCarpeta(); void pintarTodo(); } }, 'Elegir otra carpeta…'),
          h('button', { type: 'button', class: 'enlace', onclick: async () => { await dejarDeCopiar(); void pintarTodo(); } }, 'Dejar de hacer copias')));
      return;
    }
    poner(cajaAuto,
      h('span', { class: 'comprobacion ' + (fallo ? 'aviso' : 'bien') }, icono(fallo ? 'aviso' : 'ok'),
        h('span', { class: 'crece' }, fallo ? `No se pudo guardar la última copia en «${e.carpeta}»: ${fallo}` : `Activa en «${e.carpeta}». Última copia: ${cuando(ultima)}.`)),
      h('p', { class: 'suave nota' }, `Se guarda unos segundos después de cada cambio y al salir de la app. Un archivo por día; se conservan los ${COPIAS_GUARDADAS} últimos.`),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', onclick: async () => { if (await copiarAhora()) avisar('✓ Copia guardada'); void pintarTodo(); } }, 'Copiar ahora'),
        !esEscritorio() && h('button', { type: 'button', onclick: async () => { const n = await elegirCarpeta(); if (n) avisar(`✓ Copia automática en «${n}»`); void pintarTodo(); } }, 'Cambiar de carpeta…'),
        !esEscritorio() && h('button', { type: 'button', class: 'enlace', onclick: async () => { await dejarDeCopiar(); avisar('Copia automática desactivada. La carpeta y sus copias no se tocan.'); void pintarTodo(); } }, 'Dejar de hacer copias')));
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
      avisar(`✓ Restaurado: ${plural(p.logsNuevos.length, 'log nuevo', 'logs nuevos')} y ${plural(p.qsosNuevos.length, 'QSO nuevo', 'QSOs nuevos')}`);
      location.hash = '#/';
    };
    const sustituir = async () => {
      if (!confirm(`¿Sustituir todo lo de este navegador por la copia ${delDia(c.creada)}? Se borran los ${plural(actual.qsos.filter((q) => !q.borrado).length, 'QSO', 'QSOs')} y ${plural(actual.logs.length, 'log', 'logs')} que hay ahora y no se puede deshacer.`)) return;
      await restaurar({ logs: c.logs, qsos: c.qsos, perfil: c.perfil, sustituir: true });
      avisar(`✓ Copia restaurada: ${plural(c.logs.length, 'log', 'logs')} y ${plural(vivos, 'QSO', 'QSOs')}`);
      location.hash = '#/';
    };
    const nada = !p.logsNuevos.length && !p.qsosNuevos.length && !p.qsosMasRecientes.length;
    poner(resultado,
      h('p', {}, h('strong', {}, `Copia ${delDia(c.creada)}`), ` · ${c.perfil?.indicativo ?? 'sin indicativo'} · ${plural(c.logs.length, 'log', 'logs')} y ${plural(vivos, 'QSO', 'QSOs')} · Chirptenna Log ${c.versionPrograma ?? ''}`),
      h('div', { class: 'cifras' },
        h('div', { class: 'cifra' }, h('span', {}, 'Logs nuevos'), h('strong', {}, p.logsNuevos.length)),
        h('div', { class: 'cifra' }, h('span', {}, 'QSOs nuevos'), h('strong', {}, p.qsosNuevos.length)),
        h('div', { class: 'cifra', title: 'Ya estaban, pero en la copia están editados o borrados más tarde' }, h('span', {}, 'Más recientes en la copia'), h('strong', {}, p.qsosMasRecientes.length)),
        h('div', { class: 'cifra' }, h('span', {}, 'Ya estaban'), h('strong', {}, p.qsosQueYaEstaban))),
      c.descartados > 0 && h('p', { class: 'mensaje aviso' }, `⚠ ${plural(c.descartados, 'QSO dañado no se restaurará', 'QSOs dañados no se restaurarán')}.`),
      h('p', { class: 'suave nota' }, '«Añadir lo que falta» no borra nada de este navegador. «Sustituir todo» deja el navegador exactamente como estaba en la copia.'),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', class: 'principal', disabled: nada, onclick: anadir }, nada ? 'No hay nada nuevo que añadir' : 'Añadir lo que falta'),
        h('button', { type: 'button', class: 'peligro', onclick: sustituir }, 'Sustituir todo…')));
  });

  async function pintarTodo(): Promise<void> { await Promise.all([pintarInfo(), pintarAuto()]); }
  // Se repinta si la copia automática cambia de estado mientras se mira la pantalla.
  const repintar = () => { if (document.body.contains(cajaAuto)) void pintarTodo(); else estadoCambia.removeEventListener('cambio', repintar); };
  estadoCambia.addEventListener('cambio', repintar);
  await pintarTodo();

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, 'Copias de seguridad'),
        h('p', {}, esEscritorio() ? 'Los QSOs se guardan en la carpeta de datos del programa, y cada día se hace solo una copia completa. Una copia completa' : 'En la versión web los QSOs viven en este navegador. Una copia completa guarda todo (perfil, diario, concursos con su configuración y QSOs) para recuperarlo aquí o en otro ordenador.')),
      h('a', { href: '#/' }, '← Volver al inicio')),
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-auto' },
          h('h2', { id: 'h-auto', class: 'titulo-seccion' }, 'Copia automática en una carpeta'), cajaAuto),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-restaurar' },
          h('h2', { id: 'h-restaurar', class: 'titulo-seccion' }, 'Restaurar una copia'),
          h('span', { class: 'suave' }, 'Abre un archivo de copia (.json) de Chirptenna Log. Antes de tocar nada se enseña qué hay en él.'),
          h('label', { class: 'etiqueta-campo' }, 'Archivo de copia', archivo), resultado)),
      h('div', { class: 'col-estrecha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-completa' },
          h('h2', { id: 'h-completa', class: 'titulo-seccion' }, 'Copia completa'),
          h('span', {}, 'Un archivo con todo, para guardarlo donde quieras o pasarlo a otro ordenador.'),
          infoCompleta,
          h('div', { class: 'acciones izquierda' }, h('button', { type: 'button', class: 'principal', onclick: descargarCopia }, icono('importar'), 'Descargar copia completa'))),
        h('section', { class: 'tarjeta panel-lateral' },
          h('h2', { class: 'titulo-seccion' }, '¿Y el ADIF?'),
          h('span', { class: 'suave' }, 'El ADIF es para llevar los QSOs a otros programas, LoTW o QRZ, pero no guarda la configuración de los concursos. Para recuperarlo todo, usa la copia completa.')))));
}
