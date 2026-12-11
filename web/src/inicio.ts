// Chirptenna Log web — inicio: diario, concursos y seguir con el último.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil } from '../../nucleo/src/tipos.ts';
import { listarLogs, guardarLog, leerUltimoLog, qsosDeLog, contarSinExportar } from './almacen.ts';
import { h, uuid } from './ui.ts';

/** El logbook diario es único: se crea la primera vez. */
export async function logDiario(perfil: Perfil): Promise<Log> {
  const d = (await listarLogs()).find((l) => l.tipo === 'diario');
  if (d) return d;
  const log: Log = { id: uuid(), tipo: 'diario', nombre: 'Logbook diario', indicativoEstacion: perfil.indicativo, estado: 'abierto' };
  if (perfil.locator) log.locator = perfil.locator;
  await guardarLog(log);
  return log;
}

export async function pantallaInicio(perfil: Perfil): Promise<HTMLElement> {
  const logs = await listarLogs();
  const concursos = logs.filter((l) => l.tipo === 'concurso').sort((a, b) => (b.inicio ?? b.id).localeCompare(a.inicio ?? a.id));
  const diario = logs.find((l) => l.tipo === 'diario');
  const idUltimo = await leerUltimoLog();
  const seguir = concursos.find((l) => l.id === idUltimo && l.estado === 'abierto');
  const cuenta = async (l?: Log) => l ? (await qsosDeLog(l.id)).filter((q) => !q.borrado).length : 0;
  const sinExportar = await contarSinExportar();

  const abrirDiario = async () => { location.hash = '#/log/' + (await logDiario(perfil)).id; };

  return h('div', { class: 'pila' },
    h('div', { class: 'titulo-pagina' }, h('span', { class: 'antetitulo' }, 'Hola, ' + perfil.indicativo), h('h1', {}, '¿Qué vas a hacer hoy?')),
    sinExportar >= 50 && h('div', { class: 'mensaje aviso', role: 'status' },
      `⚠ Llevas ${sinExportar} QSOs sin exportar. En la versión web los datos viven en este navegador: si se borran sus datos, se pierden. Exporta un ADIF de vez en cuando.`),
    h('div', { class: 'rejilla-2' },
      h('button', { type: 'button', class: 'tarjeta tarjeta-accion', onclick: abrirDiario },
        h('span', { class: 'icono', 'aria-hidden': 'true' }, '📒'),
        h('strong', {}, 'Logbook diario'),
        h('span', { class: 'suave' }, diario ? `${await cuenta(diario)} QSOs` : 'El log del día a día, sin reglas de concurso')),
      h('a', { class: 'tarjeta tarjeta-accion', href: '#/evento/nuevo' },
        h('span', { class: 'icono', 'aria-hidden': 'true' }, '🏁'),
        h('strong', {}, 'Concurso o activación'),
        h('span', { class: 'suave' }, 'Un log aparte, con sus bandas, modos y reglas de repetidos')),
    ),
    seguir && h('a', { class: 'tarjeta seguir', href: '#/log/' + seguir.id },
      h('span', {}, 'Seguir con ', h('strong', {}, seguir.nombre), ` · ${seguir.indicativoEstacion} · ${await cuenta(seguir)} QSOs`), h('span', { 'aria-hidden': 'true' }, '→')),
    concursos.length > 0 && h('section', { class: 'tarjeta' },
      h('h2', {}, 'Concursos y activaciones'),
      h('ul', { class: 'lista-logs' }, await Promise.all(concursos.map(async (l) => h('li', {},
        h('a', { href: '#/log/' + l.id }, h('strong', {}, l.nombre), ' · ', h('span', { class: 'mono' }, l.indicativoEstacion)),
        h('span', { class: 'suave' }, `${await cuenta(l)} QSOs${l.estado === 'cerrado' ? ' · cerrado' : ''}`),
        h('span', { class: 'acciones-fila' }, h('a', { href: '#/evento/' + l.id }, 'Configurar'), h('a', { href: '#/exportar/' + l.id }, 'Exportar'))))))),
    h('p', { class: 'pie suave' }, h('a', { href: '#/arranque' }, 'Cambiar datos del operador'), ' · Chirptenna Log 0.1-beta (web) · ',
      h('a', { href: 'https://github.com/sqtactical/Chirptenna-Log', rel: 'noopener' }, 'Código (AGPL v3)'), ' · ', h('a', { href: 'datos/cty-LICENCIA.txt' }, 'cty.csv de AD1C (MIT)')),
  );
}
