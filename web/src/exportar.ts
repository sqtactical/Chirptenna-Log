// Chirptenna Log web — exportar ADIF, Cabrillo y CSV, e importar ADIF, como en el prototipo de escritorio.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, Qso, CabeceraCabrillo } from '../../nucleo/src/tipos.ts';
import { exportarAdi, exportarAdx, leerAdif, analizarImportacion, type AnalisisImportacion } from '../../nucleo/src/adif.ts';
import { exportarCabrillo } from '../../nucleo/src/cabrillo.ts';
import { exportarCsv } from '../../nucleo/src/csv.ts';
import { nombreModo, bandaDeFrecuencia } from '../../nucleo/src/bandas.ts';
import { qsosDeLog, guardarQsos, guardarLog, marcarExportado, leerUltimaExportacion } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { diplomasSig, definicion, type ClavePrograma } from '../../nucleo/src/referencias.ts';
import { h, poner, descargar, avisar, icono } from './ui.ts';

/** Nombre de archivo sin caracteres raros: EA5XXX_Feria-de-Albacete_2026-09-12. */
export function nombreArchivo(log: Log): string {
  const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${limpio(log.indicativoEstacion.replace(/\//g, '-'))}_${limpio(log.nombre)}_${new Date().toISOString().slice(0, 10)}`;
}

type Formato = 'adi' | 'adx' | 'csv' | 'cabrillo';
type Alcance = 'todos' | 'pendientes' | 'fechas';

const FORMATOS: { valor: Formato; nombre: string; desc: string; ext: string; tipo: string }[] = [
  { valor: 'adi', nombre: 'ADIF', desc: 'Para LoTW, QRZ, Club Log y otros programas. Solo ASCII.', ext: '.adi', tipo: 'application/octet-stream' },
  { valor: 'adx', nombre: 'ADX', desc: 'ADIF en XML, con acentos completos.', ext: '.adx', tipo: 'application/xml;charset=utf-8' },
  { valor: 'csv', nombre: 'CSV', desc: 'Para Excel y otras hojas de cálculo.', ext: '.csv', tipo: 'text/csv;charset=utf-8' },
  { valor: 'cabrillo', nombre: 'Cabrillo', desc: 'Para enviar el log al corrector del concurso.', ext: '.log', tipo: 'application/octet-stream' },
];

/** Etiqueta encima del control. */
const etiqueta = (texto: string, control: HTMLElement) => h('label', { class: 'campo-evento peque' }, h('span', {}, texto), control);

export async function pantallaExportar(perfil: Perfil, log: Log): Promise<HTMLElement> {
  const datos = await cargarDatos();
  const ultimaExportacion = await leerUltimaExportacion();
  let qsos = await qsosDeLog(log.id);
  const vivos = () => qsos.filter((q) => !q.borrado);
  // El ADIF solo admite un diploma en MY_SIG: si la activación tiene varios, se elige y se saca un archivo por cada uno.
  const sigs = diplomasSig(log);
  let sigElegido: ClavePrograma | undefined = sigs.find((s) => definicion(s.programa).clave === log.sigAdif) ? log.sigAdif : sigs[0] && definicion(sigs[0].programa).clave;
  const conSig = (): Log => ({ ...log, sigAdif: sigElegido });
  const nombreSig = () => sigs.length > 1 ? '_' + (sigs.find((s) => definicion(s.programa).clave === sigElegido)?.nombre ?? '').replace(/[^A-Za-z0-9]+/g, '-') : '';
  const base0 = nombreArchivo(log);
  let base = base0;
  // Cabrillo solo para concursos: una activación se sube en ADIF a la web del programa.
  const concurso = log.tipo === 'concurso' && log.actividad !== 'activacion';

  const estado: { formato: Formato; alcance: Alcance; csv: 'excel-es' | 'internacional' } = { formato: concurso ? 'cabrillo' : 'adi', alcance: 'todos', csv: 'excel-es' };
  const hoy = new Date().toISOString().slice(0, 10);
  const primero = vivos()[0]?.inicioUtc.slice(0, 10) ?? hoy;
  const desde = h('input', { type: 'date', value: primero, oninput: () => pintar() });
  const hasta = h('input', { type: 'date', value: hoy, oninput: () => pintar() });

  // ---------- cabecera Cabrillo ----------
  const cab: CabeceraCabrillo = { ...(log.cabeceraCabrillo ?? {}) };
  const contest = h('input', { value: cab.contest ?? log.nombre.toUpperCase().replace(/\s+/g, '-'), class: 'mono', style: 'text-transform: uppercase', oninput: () => pintar() });
  const potencia = h('select', { onchange: () => pintar() }, h('option', { value: '' }, '—'), h('option', { value: 'QRP' }, 'QRP (hasta 5 W)'), h('option', { value: 'LOW' }, 'Baja (hasta 100 W)'), h('option', { value: 'HIGH' }, 'Alta (más de 100 W)'));
  potencia.value = cab.categoryPower ?? '';
  const tipoEstacion = h('select', { onchange: () => pintar() }, h('option', { value: '' }, '—'), h('option', { value: 'FIXED' }, 'Fija'), h('option', { value: 'PORTABLE' }, 'Portable'), h('option', { value: 'MOBILE' }, 'Móvil'));
  tipoEstacion.value = cab.categoryStation ?? '';
  const nombre = h('input', { value: cab.name ?? '', placeholder: 'Si las bases lo piden', oninput: () => pintar() });
  const email = h('input', { type: 'email', value: cab.email ?? '', placeholder: 'Para el acuse de recibo', oninput: () => pintar() });
  const soapbox = h('input', { value: cab.soapbox ?? '', placeholder: 'Antena, condiciones, agradecimientos…', oninput: () => pintar() });
  const cabecera = (): CabeceraCabrillo => {
    const c: CabeceraCabrillo = { contest: contest.value.trim().toUpperCase() || undefined };
    if (potencia.value) c.categoryPower = potencia.value as CabeceraCabrillo['categoryPower'];
    if (tipoEstacion.value) c.categoryStation = tipoEstacion.value as CabeceraCabrillo['categoryStation'];
    if (nombre.value.trim()) c.name = nombre.value.trim();
    if (email.value.trim()) c.email = email.value.trim();
    if (soapbox.value.trim()) c.soapbox = soapbox.value.trim();
    return c;
  };

  // ---------- qué QSOs y cómo sale el archivo ----------
  const seleccion = (): Qso[] => {
    const v = vivos();
    if (estado.formato === 'cabrillo' || estado.alcance === 'todos') return v;
    if (estado.alcance === 'pendientes') return v.filter((q) => (q.creado ?? '') > ultimaExportacion);
    return v.filter((q) => (!desde.value || q.inicioUtc.slice(0, 10) >= desde.value) && (!hasta.value || q.inicioUtc.slice(0, 10) <= hasta.value));
  };
  const generar = (lista: Qso[]): string => {
    if (estado.formato === 'adi') return exportarAdi(conSig(), perfil, lista);
    if (estado.formato === 'adx') return exportarAdx(conSig(), perfil, lista);
    if (estado.formato === 'csv') return exportarCsv(log, lista, { estilo: estado.csv });
    return exportarCabrillo(log, perfil, lista, cabecera());
  };
  const formato = () => FORMATOS.find((f) => f.valor === estado.formato)!;

  const colIzq = h('div', { class: 'col-estrecha', style: 'flex-basis: 440px' });
  const vista = h('pre', { class: 'vista-previa alta' });
  const nombreVista = h('span', { class: 'mono suave' });
  const pieVista = h('div', { class: 'pie-vista' });
  const comprobaciones = h('div', { class: 'comprobaciones' });
  const botonExportar = h('button', { type: 'button', class: 'principal grande' });

  function pintar(): void {
    base = base0 + (estado.formato === 'adi' || estado.formato === 'adx' ? nombreSig() : '');
    const lista = seleccion();
    const f = formato();
    const v = vivos();
    const pendientes = v.filter((q) => (q.creado ?? '') > ultimaExportacion).length;
    const opcion = (activa: boolean, alElegir: () => void, ...hijos: (HTMLElement | string)[]) =>
      h('button', { type: 'button', class: 'opcion-radio', 'aria-pressed': String(activa), onclick: alElegir }, h('span', { class: 'radio', 'aria-hidden': 'true' }), ...hijos);

    poner(colIzq,
      h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-formato' },
        h('h2', { id: 'h-formato', class: 'titulo-seccion' }, 'Formato'),
        h('div', { class: 'formatos', role: 'group', 'aria-label': 'Formato' },
          FORMATOS.filter((x) => x.valor !== 'cabrillo' || concurso).map((x) =>
            h('button', { type: 'button', 'aria-pressed': String(x.valor === estado.formato), onclick: () => { estado.formato = x.valor; pintar(); } },
              h('strong', {}, x.nombre), h('small', {}, x.desc))))),
      h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-alcance' },
        h('h2', { id: 'h-alcance', class: 'titulo-seccion' }, 'Qué QSOs'),
        estado.formato === 'cabrillo'
          ? h('span', { class: 'nota-caja' }, 'Cabrillo sirve para enviar un concurso, así que exporta el log de ', h('strong', {}, `${log.indicativoEstacion} · ${log.nombre}`), ' entero.')
          : h('div', { class: 'pila-peque' },
            opcion(estado.alcance === 'todos', () => { estado.alcance = 'todos'; pintar(); }, h('span', { class: 'crece' }, 'Todo el log'), h('span', { class: 'mono suave' }, v.length)),
            opcion(estado.alcance === 'pendientes', () => { estado.alcance = 'pendientes'; pintar(); }, h('span', { class: 'crece' }, 'Solo los que aún no he exportado'), h('span', { class: 'mono suave' }, pendientes)),
            opcion(estado.alcance === 'fechas', () => { estado.alcance = 'fechas'; pintar(); }, h('span', { class: 'crece' }, 'Entre dos fechas (UTC)'), h('span', { class: 'mono suave' }, estado.alcance === 'fechas' ? lista.length : '')),
            estado.alcance === 'fechas' && h('div', { class: 'fechas' }, etiqueta('Desde', desde), etiqueta('Hasta', hasta)))),
      estado.formato === 'cabrillo' && h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-cab' },
        h('div', {}, h('h2', { id: 'h-cab', class: 'titulo-seccion' }, 'Cabecera Cabrillo'),
          h('span', { class: 'suave' }, 'Lo que piden las bases. Banda y modo se rellenan solos con tus QSOs.')),
        h('div', { class: 'rejilla-evento' },
          etiqueta('Nombre del concurso (CONTEST)', contest), etiqueta('Potencia', potencia),
          etiqueta('Estación', tipoEstacion), etiqueta('Tu nombre (opcional)', nombre), etiqueta('Correo (opcional)', email)),
        etiqueta('Comentario (SOAPBOX)', soapbox)),
      sigs.length > 1 && (estado.formato === 'adi' || estado.formato === 'adx') && h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-sig' },
        h('h2', { id: 'h-sig', class: 'titulo-seccion' }, 'Diploma de este archivo'),
        h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Diploma en MY_SIG' },
          sigs.map((s) => { const clave = definicion(s.programa).clave; return h('button', { type: 'button', 'aria-pressed': String(clave === sigElegido), onclick: () => { sigElegido = clave; pintar(); } }, `${s.nombre} ${s.referencia}`); })),
        h('span', { class: 'suave' }, 'El ADIF solo lleva un diploma en MY_SIG. Saca un archivo para cada uno y mándalo a su diploma; POTA, SOTA, WWFF e IOTA van siempre en sus campos.')),
      estado.formato === 'csv' && h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-csv' },
        h('h2', { id: 'h-csv', class: 'titulo-seccion' }, 'Separador'),
        h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Separador' },
          h('button', { type: 'button', 'aria-pressed': String(estado.csv === 'excel-es'), onclick: () => { estado.csv = 'excel-es'; pintar(); } }, 'Punto y coma (Excel en español)'),
          h('button', { type: 'button', 'aria-pressed': String(estado.csv === 'internacional'), onclick: () => { estado.csv = 'internacional'; pintar(); } }, 'Coma (internacional)')),
        h('span', { class: 'suave' }, 'El Excel en español abre bien el punto y coma; Google Sheets y LibreOffice, cualquiera de los dos.')),
    );

    // Vista previa: el archivo real con los 3 primeros QSOs.
    nombreVista.textContent = base + f.ext;
    vista.textContent = lista.length ? generar(lista.slice(0, 3)) : 'No hay QSOs que exportar con esta selección.';
    pieVista.textContent = lista.length > 3 ? `Primeros 3 QSOs de ${lista.length}` : `${lista.length} QSOs`;

    // Comprobaciones.
    const incompletos = lista.filter((q) => !q.indicativo || !q.inicioUtc || !q.banda || !q.modo || !q.rstEnv || !q.rstRec);
    const fueraBanda = lista.filter((q) => q.frecuenciaMhz !== undefined && bandaDeFrecuencia(q.frecuenciaMhz) !== q.banda);
    const repetidos = lista.filter((q) => q.repetido).length;
    const linea = (clase: 'bien' | 'aviso' | 'info', texto: string, enlace?: HTMLElement) =>
      h('span', { class: 'comprobacion ' + clase }, icono(clase === 'bien' ? 'ok' : clase === 'aviso' ? 'aviso' : 'info'), h('span', { class: 'crece' }, texto), enlace);
    poner(comprobaciones,
      h('h2', { class: 'titulo-seccion' }, 'Comprobaciones'),
      incompletos.length
        ? linea('aviso', `${incompletos.length} QSO${incompletos.length === 1 ? '' : 's'} sin algún dato obligatorio (indicativo, fecha, hora, banda, modo o RST): ${incompletos.slice(0, 3).map((q) => q.indicativo || '¿?').join(', ')}`)
        : linea('bien', 'Todos tienen indicativo, fecha, hora UTC, banda, modo y RST'),
      fueraBanda.length > 0 && linea('aviso', `${fueraBanda.length} con la frecuencia fuera de su banda: ${fueraBanda.slice(0, 3).map((q) => `${q.indicativo} en ${q.frecuenciaMhz} MHz (${q.banda})`).join(', ')}`,
        h('a', { href: '#/log/' + log.id }, 'Revisar')),
      linea('info', repetidos === 1 ? '1 QSO marcado como repetido: sale en el archivo, marcado.' : repetidos ? `${repetidos} QSOs marcados como repetidos: salen en el archivo, marcados.` : 'Ningún QSO marcado como repetido.'),
      estado.formato === 'cabrillo' && !contest.value.trim() && linea('aviso', 'Falta el nombre del concurso (CONTEST).'));

    botonExportar.textContent = `Exportar ${lista.length} QSOs`;
    botonExportar.disabled = !lista.length;
  }

  botonExportar.addEventListener('click', async () => {
    const lista = seleccion();
    const f = formato();
    if (estado.formato === 'cabrillo') { log.cabeceraCabrillo = JSON.parse(JSON.stringify(cabecera())); await guardarLog(log); }
    descargar(base + f.ext, generar(lista), f.tipo);
    await marcarExportado();
    avisar(`✓ ${base + f.ext} descargado (${lista.length} QSOs)`);
  });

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
      h('div', { class: 'cifras' },
        h('div', { class: 'cifra' }, h('span', {}, 'Nuevos'), h('strong', {}, a.nuevos.length)),
        h('div', { class: 'cifra', title: 'Mismo indicativo, banda y modo con menos de 2 minutos de diferencia: no se importan' }, h('span', {}, 'Ya estaban'), h('strong', {}, a.yaEstaban.length)),
        h('div', { class: 'cifra' }, h('span', {}, 'Con errores'), h('strong', { class: a.errores.length ? 'pendiente' : undefined }, a.errores.length))),
      h('p', { class: 'suave nota' }, '«Ya estaban»: mismo indicativo, banda y modo con menos de 2 minutos de diferencia. Ni esos ni los que tienen errores se importan.'),
      a.otrasEstaciones.length > 0 && h('p', { class: 'mensaje aviso' }, `⚠ El archivo trae QSOs de otra estación (${a.otrasEstaciones.join(', ')}), no de ${log.indicativoEstacion}. Comprueba que es el log correcto.`),
      a.errores.length > 0 && h('details', {}, h('summary', {}, 'Ver errores'), h('ul', {}, a.errores.slice(0, 100).map((e) => h('li', {}, `Registro ${e.numero} (${e.registro.CALL ?? 'sin indicativo'}): ${e.motivos.join('; ')}`)))),
      a.nuevos.length > 0 && h('details', {}, h('summary', {}, 'Ver los nuevos'), h('ul', { class: 'mono' }, a.nuevos.slice(0, 200).map((n) =>
        h('li', {}, `${n.qso.inicioUtc.slice(0, 16).replace('T', ' ')} ${n.qso.indicativo} ${n.qso.banda} ${nombreModo(n.qso.modo, n.qso.submodo)}`, n.correcciones.length ? h('span', { class: 'suave' }, ' · ' + n.correcciones.join('; ')) : null)))),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'principal grande', disabled: !a.nuevos.length, onclick: importar }, `Importar ${a.nuevos.length} QSOs`)),
    );
  });

  pintar();
  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, 'Exportar'), h('p', {}, `${log.indicativoEstacion} · ${log.nombre}. Elige formato y qué QSOs; en la vista previa ves el archivo tal como saldrá. Se crea en tu navegador: no se sube nada.`)),
      h('a', { href: '#/log/' + log.id }, '← Volver al log')),
    h('div', { class: 'columnas' },
      colIzq,
      h('div', { class: 'col-ancha', style: 'flex-basis: 520px' },
        h('section', { class: 'panel-tabla', 'aria-labelledby': 'h-vista' },
          h('header', {}, h('h2', { id: 'h-vista', class: 'titulo-seccion' }, 'Vista previa'), nombreVista), vista, pieVista),
        h('section', { class: 'tarjeta panel-lateral' }, comprobaciones),
        h('div', { class: 'acciones' }, h('a', { class: 'boton grande', href: '#/log/' + log.id }, 'Cancelar'), botonExportar))),
    h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-importar' },
      h('h2', { id: 'h-importar' }, 'Importar ADIF'),
      h('span', { class: 'suave' }, `Añade a «${log.nombre}» los QSOs de un archivo .adi o .adx. Antes de importar se muestra qué es nuevo, qué ya estaba y qué tiene errores.`),
      etiqueta('Archivo', archivo), resultado));
}
