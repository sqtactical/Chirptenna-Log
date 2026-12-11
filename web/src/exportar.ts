// Chirptenna Log web — importar ADIF y exportar ADIF, Cabrillo y CSV.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, CabeceraCabrillo } from '../../nucleo/src/tipos.ts';
import { exportarAdi, exportarAdx, leerAdif, analizarImportacion, type AnalisisImportacion } from '../../nucleo/src/adif.ts';
import { exportarCabrillo } from '../../nucleo/src/cabrillo.ts';
import { exportarCsv } from '../../nucleo/src/csv.ts';
import { nombreModo } from '../../nucleo/src/bandas.ts';
import { qsosDeLog, guardarQsos, guardarLog, marcarExportado } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { h, poner, campo, descargar, avisar } from './ui.ts';

/** Nombre de archivo sin caracteres raros: EA5XXX_Feria-de-Albacete_2026-09-12. */
function nombreArchivo(log: Log): string {
  const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${limpio(log.indicativoEstacion.replace(/\//g, '-'))}_${limpio(log.nombre)}_${new Date().toISOString().slice(0, 10)}`;
}

export async function pantallaExportar(perfil: Perfil, log: Log): Promise<HTMLElement> {
  const datos = await cargarDatos();
  let qsos = await qsosDeLog(log.id);
  const vivos = () => qsos.filter((q) => !q.borrado);
  const base = nombreArchivo(log);
  const concurso = log.tipo === 'concurso';

  const hecho = async (nombre: string) => { await marcarExportado(); avisar(`✓ ${nombre} descargado`); };

  // ---------- exportar ----------
  const estiloCsv = h('select', {}, h('option', { value: 'excel-es' }, 'Excel en español (punto y coma, coma decimal)'), h('option', { value: 'internacional' }, 'Internacional (coma, punto decimal)'));
  const cab: CabeceraCabrillo = { ...(log.cabeceraCabrillo ?? {}) };
  const contest = h('input', { value: cab.contest ?? log.nombre.toUpperCase().replace(/\s+/g, '-'), class: 'mono' });
  const potencia = h('select', {}, h('option', { value: '' }, '—'), h('option', { value: 'QRP' }, 'QRP'), h('option', { value: 'LOW' }, 'LOW'), h('option', { value: 'HIGH' }, 'HIGH'));
  potencia.value = cab.categoryPower ?? '';
  const estacion = h('select', {}, h('option', { value: '' }, '—'), h('option', { value: 'FIXED' }, 'FIXED (fija)'), h('option', { value: 'PORTABLE' }, 'PORTABLE (portátil)'), h('option', { value: 'MOBILE' }, 'MOBILE (móvil)'));
  estacion.value = cab.categoryStation ?? '';
  const nombre = h('input', { value: cab.name ?? '', placeholder: perfil.nombre ?? '' });
  const email = h('input', { type: 'email', value: cab.email ?? '' });
  const soapbox = h('textarea', { rows: '2' }, cab.soapbox ?? '');

  const exportarCab = async () => {
    const c: CabeceraCabrillo = { contest: contest.value.trim() || undefined };
    if (potencia.value) c.categoryPower = potencia.value as CabeceraCabrillo['categoryPower'];
    if (estacion.value) c.categoryStation = estacion.value as CabeceraCabrillo['categoryStation'];
    if (nombre.value.trim()) c.name = nombre.value.trim();
    if (email.value.trim()) c.email = email.value.trim();
    if (soapbox.value.trim()) c.soapbox = soapbox.value.trim();
    log.cabeceraCabrillo = JSON.parse(JSON.stringify(c));
    await guardarLog(log);
    descargar(base + '.log', exportarCabrillo(log, perfil, qsos, c), 'text/plain;charset=us-ascii');
    await hecho(base + '.log');
  };

  const repetidos = vivos().filter((q) => q.repetido).length;
  const exportar = h('section', { class: 'tarjeta pila-peque' },
    h('h2', {}, 'Exportar'),
    h('p', { class: 'suave' }, `${vivos().length} QSOs${repetidos ? `, ${repetidos} marcados como repetidos (salen marcados)` : ''}. Los archivos se crean en tu navegador; no se sube nada.`),
    h('div', { class: 'rejilla-botones' },
      h('button', { type: 'button', class: 'principal', disabled: !vivos().length, onclick: async () => { descargar(base + '.adi', exportarAdi(log, perfil, qsos), 'text/plain;charset=us-ascii'); await hecho(base + '.adi'); } },
        h('strong', {}, 'ADIF .adi'), h('small', {}, 'Para LoTW, QRZ, Club Log y otros loggers. Solo ASCII.')),
      h('button', { type: 'button', disabled: !vivos().length, onclick: async () => { descargar(base + '.adx', exportarAdx(log, perfil, qsos), 'application/xml;charset=utf-8'); await hecho(base + '.adx'); } },
        h('strong', {}, 'ADIF .adx'), h('small', {}, 'XML, con acentos completos.')),
      h('div', { class: 'boton-con-opcion' },
        h('button', { type: 'button', disabled: !vivos().length, onclick: async () => { descargar(base + '.csv', exportarCsv(log, qsos, { estilo: estiloCsv.value as 'excel-es' | 'internacional' }), 'text/csv;charset=utf-8'); await hecho(base + '.csv'); } },
          h('strong', {}, 'CSV'), h('small', {}, 'Para hojas de cálculo.')),
        estiloCsv)),
    concurso && h('details', { class: 'cabrillo', open: true },
      h('summary', {}, h('strong', {}, 'Cabrillo 3.0'), h('span', { class: 'suave' }, ' — para enviar el log al corrector del concurso')),
      h('div', { class: 'rejilla-campos' },
        campo('CONTEST', contest, 'El nombre que pida el organizador.'),
        campo('CATEGORY-POWER', potencia), campo('CATEGORY-STATION', estacion),
        campo('NAME (opcional)', nombre), campo('EMAIL (opcional)', email), campo('SOAPBOX (opcional)', soapbox)),
      h('button', { type: 'button', class: 'principal', disabled: !vivos().length, onclick: exportarCab }, 'Descargar Cabrillo (.log)')),
  );

  // ---------- importar ----------
  const archivo = h('input', { type: 'file', accept: '.adi,.adif,.adx,.xml,text/plain' });
  const resultado = h('div', { class: 'pila-peque' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0];
    if (!f) return;
    let a: AnalisisImportacion;
    try {
      a = analizarImportacion(leerAdif(await f.text()), { log, qsos }, datos.cty, datos.especiales);
    } catch (e) {
      poner(resultado, h('p', { class: 'mensaje error' }, `✖ No se puede leer ${f.name}: ${(e as Error).message}`));
      return;
    }
    const importar = async () => {
      const ahora = new Date().toISOString();
      await guardarQsos(a.nuevos.map((n) => ({ ...n.qso, creado: ahora })));
      qsos = await qsosDeLog(log.id);
      avisar(`✓ ${a.nuevos.length} QSOs importados en «${log.nombre}»`);
      location.hash = '#/log/' + log.id;
    };
    poner(resultado,
      h('ul', { class: 'resumen-importacion' },
        h('li', {}, h('strong', {}, a.nuevos.length), ' nuevos'),
        h('li', {}, h('strong', {}, a.yaEstaban.length), ' ya estaban (mismo indicativo, banda y modo con menos de 2 minutos de diferencia): no se importan'),
        h('li', {}, h('strong', {}, a.errores.length), ' con errores: no se importan')),
      a.otrasEstaciones.length > 0 && h('p', { class: 'mensaje aviso' }, `⚠ El archivo trae QSOs de otra estación (${a.otrasEstaciones.join(', ')}), no de ${log.indicativoEstacion}. Comprueba que es el log correcto.`),
      a.errores.length > 0 && h('details', {}, h('summary', {}, 'Ver errores'), h('ul', {}, a.errores.slice(0, 100).map((e) => h('li', {}, `Registro ${e.numero} (${e.registro.CALL ?? 'sin indicativo'}): ${e.motivos.join('; ')}`)))),
      a.nuevos.length > 0 && h('details', {}, h('summary', {}, 'Ver los nuevos'), h('ul', { class: 'mono' }, a.nuevos.slice(0, 200).map((n) =>
        h('li', {}, `${n.qso.inicioUtc.slice(0, 16).replace('T', ' ')} ${n.qso.indicativo} ${n.qso.banda} ${nombreModo(n.qso.modo, n.qso.submodo)}`, n.correcciones.length ? h('span', { class: 'suave' }, ' · ' + n.correcciones.join('; ')) : null)))),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'principal', disabled: !a.nuevos.length, onclick: importar }, `Importar ${a.nuevos.length} QSOs`)),
    );
  });

  const importar = h('section', { class: 'tarjeta pila-peque' },
    h('h2', {}, 'Importar ADIF'),
    h('p', { class: 'suave' }, `Añade a «${log.nombre}» los QSOs de un archivo .adi o .adx. Antes de importar se muestra qué es nuevo, qué ya estaba y qué tiene errores.`),
    campo('Archivo', archivo), resultado);

  return h('div', { class: 'pila' },
    h('div', { class: 'barra' },
      h('div', {}, h('span', { class: 'antetitulo' }, 'Importar y exportar'), h('h1', {}, log.nombre)),
      h('div', { class: 'acciones-fila' }, h('a', { href: '#/log/' + log.id }, '← Volver al log'), h('a', { href: '#/' }, 'Inicio'))),
    exportar, importar);
}
