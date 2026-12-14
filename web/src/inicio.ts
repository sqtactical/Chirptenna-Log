// Chirptenna Log web — inicio: diario, concursos y seguir con el último, como en el prototipo de escritorio.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';
import { nombreModo } from '../../nucleo/src/bandas.ts';
import { VERSION } from '../../nucleo/src/version.ts';
import { listarLogs, guardarLog, leerUltimoLog, qsosDeLog, contarSinExportar } from './almacen.ts';
import { h, uuid, icono } from './ui.ts';
import { programasDe } from '../../nucleo/src/referencias.ts';
import { esEscritorio } from './escritorio.ts';
import { botonEliminar } from './borrar.ts';
import { estadoCopia, permitirCarpeta } from './copia-auto.ts';

/** El logbook diario es único: se crea la primera vez. */
export async function logDiario(perfil: Perfil): Promise<Log> {
  const d = (await listarLogs()).find((l) => l.tipo === 'diario');
  if (d) return d;
  const log: Log = { id: uuid(), tipo: 'diario', nombre: 'Logbook diario', indicativoEstacion: perfil.indicativo, estado: 'abierto' };
  if (perfil.locator) log.locator = perfil.locator;
  await guardarLog(log);
  return log;
}

/** «hace 2 min», «hoy 17:02», «12/09 17:02». */
function haceCuanto(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min >= 0 && min < 60) return min <= 1 ? 'hace un momento' : `hace ${min} min`;
  const hoy = new Date().toISOString().slice(0, 10);
  return iso.slice(0, 10) === hoy ? 'hoy ' + iso.slice(11, 16) : `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

const fechaCorta = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export async function pantallaInicio(perfil: Perfil): Promise<HTMLElement> {
  const logs = await listarLogs();
  const concursos = logs.filter((l) => l.tipo === 'concurso').sort((a, b) => (b.inicio ?? b.id).localeCompare(a.inicio ?? a.id));
  const diario = logs.find((l) => l.tipo === 'diario');
  const idUltimo = await leerUltimoLog();
  const seguir = concursos.find((l) => l.id === idUltimo && l.estado === 'abierto');
  const qsosPorLog = new Map<string, Qso[]>();
  for (const l of logs) qsosPorLog.set(l.id, (await qsosDeLog(l.id)).filter((q) => !q.borrado));
  const de = (l?: Log) => (l ? qsosPorLog.get(l.id) ?? [] : []);
  const sinExportar = await contarSinExportar();
  const copia = await estadoCopia();

  const abrirDiario = async () => { location.hash = '#/log/' + (await logDiario(perfil)).id; };
  const qd = de(diario);
  const ultimoDiario = qd.at(-1);

  const tarjetaSeguir = () => {
    if (!seguir) return null;
    const q = de(seguir);
    const u = q.at(-1);
    return h('a', { class: 'tarjeta-inicio seguir', href: '#/log/' + seguir.id },
      h('span', { class: 'icono-inicio lleno' }, icono('seguir')),
      h('span', { class: 'titulo' }, 'Seguir con concurso / activación'),
      h('span', { class: 'desc' }, 'Retoma el último donde lo dejaste.'),
      h('span', { class: 'meta' }, h('strong', {}, `${seguir.indicativoEstacion} · ${seguir.nombre}`),
        h('span', {}, `${q.length} QSOs` + (u ? ` · último ${haceCuanto(u.inicioUtc)} · ${u.banda} ${nombreModo(u.modo, u.submodo)}` : ''))));
  };

  return h('div', { class: 'inicio' },
    h('div', { class: 'saludo' },
      h('div', {}, h('h1', {}, 'Hola, ', h('span', { class: 'mono' }, perfil.indicativo)),
        h('p', {}, '¿Qué quieres hacer hoy? El logbook diario es uno solo; cada concurso o activación tiene su propio log.')),
      h('a', { class: 'boton', href: '#/arranque' }, icono('usuario'), 'Cambiar datos del operador')),

    copia.estado === 'sin-permiso' && h('div', { class: 'mensaje aviso con-accion', role: 'status' },
      `⚠ La copia automática necesita permiso otra vez para guardar en «${copia.carpeta}».`,
      h('button', { type: 'button', class: 'derecha principal', onclick: async () => { await permitirCarpeta(); window.dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Permitir')),
    copia.estado !== 'activa' && sinExportar >= 50 && h('div', { class: 'mensaje aviso con-accion', role: 'status' },
      `⚠ Llevas ${sinExportar} QSOs sin copia de seguridad. En la versión web los datos viven en este navegador: si se borran sus datos, se pierden.`,
      h('a', { class: 'boton derecha', href: '#/copias' }, 'Hacer una copia')),

    h('div', { class: 'tarjetas-inicio' },
      h('button', { type: 'button', class: 'tarjeta-inicio', onclick: abrirDiario },
        h('span', { class: 'icono-inicio' }, icono('libro')),
        h('span', { class: 'titulo' }, 'Logbook diario'),
        h('span', { class: 'desc' }, 'Tus QSOs de cada día con ficha completa.'),
        h('span', { class: 'meta mono' }, `${qd.length.toLocaleString('es')} QSOs` + (ultimoDiario ? ` · último ${haceCuanto(ultimoDiario.inicioUtc)}` : ''))),
      h('a', { class: 'tarjeta-inicio', href: '#/evento/nuevo' },
        h('span', { class: 'icono-inicio ambar' }, icono('bandera')),
        h('span', { class: 'titulo' }, 'Nuevo concurso / activación'),
        h('span', { class: 'desc' }, 'Crea un log nuevo: indicativo, fechas, bandas, modos y reglas de repetidos.'),
        h('span', { class: 'meta' }, 'Cada evento lleva su propio log')),
      tarjetaSeguir()),

    h('nav', { class: 'mas-opciones', 'aria-label': 'Más opciones' },
      h('a', { class: 'boton', href: '#/limpio' }, icono('lapiz'), 'Pasar a limpio un log en papel'),
      h('a', { class: 'boton', href: '#/confirmaciones' }, icono('ok'), 'LoTW y QRZ: confirmaciones'),
      h('a', { class: 'boton', href: '#/copias' }, icono(copia.estado === 'activa' ? 'ok' : 'aviso'), copia.estado === 'activa' ? 'Copias de seguridad: automáticas' : 'Copias de seguridad'),
      diario && h('a', { class: 'boton', href: '#/exportar/' + diario.id }, icono('importar'), 'Importar o exportar el diario')),

    h('section', { class: 'lista-eventos', 'aria-labelledby': 'h-eventos' },
      h('header', {}, h('h2', { id: 'h-eventos' }, 'Tus concursos y activaciones'), h('a', { href: '#/evento/nuevo' }, 'Nuevo…')),
      concursos.length
        ? concursos.map((l) => h('div', { class: 'fila-evento' },
          h('div', { class: 'nombre' }, h('strong', {}, l.nombre),
            h('span', {}, [l.indicativoEstacion, ...programasDe(l).map((p) => `${p.programa} ${p.referencia}`), [fechaCorta(l.inicio), fechaCorta(l.fin)].filter(Boolean).join(' – ')].filter(Boolean).join(' · '))),
          h('span', { class: 'cuenta' }, `${de(l).length} QSOs`),
          h('span', { class: 'estado' + (l.estado === 'abierto' ? ' abierto' : '') }, l.estado === 'abierto' ? 'En curso' : 'Cerrado'),
          h('span', { class: 'botones' },
            h('a', { class: 'boton principal', href: '#/log/' + l.id }, 'Abrir'),
            h('a', { class: 'boton', href: '#/resumen/' + l.id }, 'Resumen'),
            h('a', { class: 'boton', href: '#/exportar/' + l.id }, 'Exportar'),
            h('a', { class: 'boton', href: '#/evento/' + l.id }, 'Configurar')),
          botonEliminar(l, perfil, () => window.dispatchEvent(new HashChangeEvent('hashchange')), 'Eliminar')))
        : h('div', { class: 'fila-evento suave' }, 'Aún no tienes ninguno. Crea uno con «Nuevo concurso / activación».')),

    h('p', { class: 'pie suave' }, `Chirptenna Log ${VERSION} (${esEscritorio() ? 'escritorio' : 'web'}) · `,
      h('a', { href: 'https://github.com/sqtactical/Chirptenna-Log/blob/main/CHANGELOG.md', rel: 'noopener' }, 'Novedades'), ' · ',
      h('a', { href: 'https://github.com/sqtactical/Chirptenna-Log', rel: 'noopener' }, 'Código (AGPL v3)'), ' · ', h('a', { href: 'datos/cty-LICENCIA.txt' }, 'cty.csv de AD1C (MIT)'), ' · Letras Inter, Space Grotesk y JetBrains Mono (',
      h('a', { href: 'fuentes/OFL-Inter.txt' }, 'OFL'), ')'),
  );
}
