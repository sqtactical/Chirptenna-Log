// Chirptenna Log web — pasar a limpio un log en papel.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Una rejilla como la hoja de papel: hora, indicativo, banda o frecuencia, modo, RST, intercambio y
// notas. Banda, modo y RST se heredan de la línea anterior (se ven en gris). Cada línea enseña al
// momento la hora UTC en la que se guardará y el país, o qué le falta. Se puede pegar desde una hoja
// de cálculo. El borrador se guarda en el navegador hasta que se guardan los QSOs.

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';
import { ZONAS_ES, pasarALimpio, fechaValida, type LineaPapel } from '../../nucleo/src/horas.ts';
import { resolverDxcc } from '../../nucleo/src/indicativos.ts';
import { decidirRepetido } from '../../nucleo/src/repetidos.ts';
import { nombreModo } from '../../nucleo/src/bandas.ts';
import { listarLogs, leerLog, qsosDeLog, guardarQsos } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { logDiario } from './inicio.ts';
import { recalcularRepetidos } from './editar.ts';
import { h, poner, avisar, grupoBotones, icono } from './ui.ts';
import { etiquetaIntercambio } from '../../nucleo/src/puntos.ts';
import { t } from '../../nucleo/src/idioma.ts';

type Columna = keyof LineaPapel;
const CLAVE_BORRADOR = 'chirptenna-limpio';
const FILAS_INICIALES = 12;

interface Borrador { logId?: string; fecha?: string; referencia?: 'local' | 'utc'; zona?: string; filas?: Partial<Record<Columna, string>>[] }
function leerBorrador(): Borrador {
  try { return JSON.parse(localStorage.getItem(CLAVE_BORRADOR) ?? '{}') as Borrador; } catch { return {}; }
}

const fechaHora = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;

export async function pantallaLimpio(perfil: Perfil, logIdPedido?: string): Promise<HTMLElement> {
  const datos = await cargarDatos();
  const diario = await logDiario(perfil);
  const logs = await listarLogs();
  const concursos = logs.filter((l) => l.tipo === 'concurso').sort((a, b) => (b.inicio ?? b.id).localeCompare(a.inicio ?? a.id));
  const borrador = leerBorrador();
  let log: Log = (logIdPedido && await leerLog(logIdPedido)) || (borrador.logId && logs.find((l) => l.id === borrador.logId)) || diario;
  let existentes = (await qsosDeLog(log.id)).filter((q) => !q.borrado);

  const estado = {
    referencia: borrador.referencia ?? 'local' as 'local' | 'utc',
    zona: borrador.zona ?? ZONAS_ES[0].id,
  };

  // ---------- opciones ----------
  const destino = h('select', {},
    h('option', { value: diario.id }, t('Logbook diario')),
    concursos.length > 0 && h('optgroup', { label: t('Concursos y activaciones') },
      concursos.map((l) => h('option', { value: l.id }, `${l.nombre} · ${l.indicativoEstacion}${l.estado === 'cerrado' ? ' (cerrado)' : ''}`))));
  destino.value = log.id;
  const fechaPorDefecto = () => (log.tipo === 'concurso' && log.inicio ? log.inicio.slice(0, 10) : new Date().toISOString().slice(0, 10));
  const fecha = h('input', { type: 'date', value: borrador.fecha && fechaValida(borrador.fecha) ? borrador.fecha : fechaPorDefecto() });
  const zona = h('select', {}, ZONAS_ES.map((z) => h('option', { value: z.id }, z.nombre)));
  zona.value = estado.zona;
  const cajaReferencia = h('div', {});
  const campoZona = h('label', { class: 'etiqueta-campo' }, t('Zona horaria'), zona);
  const pintarReferencia = () => {
    poner(cajaReferencia, grupoBotones([
      { valor: 'local', texto: t('Hora local'), titulo: t('Lo que marcaba el reloj de casa; se pasa a UTC con el horario de verano') },
      { valor: 'utc', texto: 'UTC', titulo: t('Ya apuntada en UTC: se guarda tal cual') },
    ] as const, estado.referencia, (v) => { estado.referencia = v; pintarReferencia(); recalcular(); }, t('Referencia de la hora')));
    campoZona.hidden = estado.referencia === 'utc';
  };

  // ---------- columnas según el log ----------
  const conIntercambio = () => log.tipo === 'concurso' && !!log.intercambio && log.intercambio !== 'rst';
  const columnas = (): { clave: Columna; titulo: string; ancho: string; ayuda?: string }[] => [
    { clave: 'hora', titulo: t('Hora'), ancho: '4.4em', ayuda: '1814 o 18:14' },
    { clave: 'indicativo', titulo: t('Indicativo'), ancho: '7.6em' },
    { clave: 'banda', titulo: t('Banda o MHz'), ancho: '5.2em', ayuda: '40m, 40 o 7.074' },
    { clave: 'modo', titulo: t('Modo'), ancho: '4.4em', ayuda: 'SSB, CW, FT8, FM…' },
    { clave: 'rstEnv', titulo: t('RST env.'), ancho: '3.4em' },
    { clave: 'rstRec', titulo: t('RST rec.'), ancho: '3.4em' },
    ...(conIntercambio() ? [
      { clave: 'intercambioEnv' as Columna, titulo: t('{0} env.', etiquetaIntercambio(log.intercambio)), ancho: '3.8em', ayuda: log.intercambio === 'rst-serie' ? t('Vacío: se numera solo') : log.intercambioEnviado ? t('Vacío: {0}', log.intercambioEnviado) : undefined },
      { clave: 'intercambioRec' as Columna, titulo: t('{0} rec.', etiquetaIntercambio(log.intercambio)), ancho: '3.8em' },
    ] : []),
    { clave: 'notas', titulo: t('Notas'), ancho: '7em' },
  ];

  // ---------- rejilla ----------
  type Fila = { tr: HTMLTableRowElement; celdas: Partial<Record<Columna, HTMLInputElement>>; resultado: HTMLTableCellElement; valores: Partial<Record<Columna, string>> };
  let filas: Fila[] = [];
  const cuerpo = h('tbody', {});
  const cabeza = h('thead', {});
  const resumen = h('div', { class: 'resumen-limpio', role: 'status' });
  const botonGuardar = h('button', { type: 'button', class: 'principal grande' });

  function nuevaFila(valores: Partial<Record<Columna, string>> = {}): Fila {
    const fila: Fila = { tr: h('tr', {}), celdas: {}, resultado: h('td', { class: 'resultado-linea' }), valores };
    fila.tr.append(h('td', { class: 'num suave' }, String(filas.length + 1)));
    for (const c of columnas()) {
      const input = h('input', {
        class: c.clave === 'notas' ? '' : 'mono', value: valores[c.clave] ?? '', autocomplete: 'off', spellcheck: 'false',
        'aria-label': t('{0}, línea {1}', c.titulo, filas.length + 1), style: `width: ${c.ancho}`,
        inputmode: c.clave === 'hora' ? 'numeric' : undefined,
      });
      input.addEventListener('input', () => {
        if (c.clave !== 'notas') { const p = input.selectionStart; input.value = input.value.toUpperCase(); input.setSelectionRange(p, p); }
        fila.valores[c.clave] = input.value;
        recalcular();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); irA(filas.indexOf(fila) + 1, 'hora'); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); irA(filas.indexOf(fila) + 1, c.clave); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); irA(filas.indexOf(fila) - 1, c.clave); }
      });
      input.addEventListener('paste', (e) => pegar(e, fila, c.clave));
      fila.celdas[c.clave] = input;
      fila.tr.append(h('td', {}, input));
    }
    fila.tr.append(fila.resultado);
    return fila;
  }

  function irA(i: number, clave: Columna): void {
    if (i < 0) return;
    while (i >= filas.length) anadirFilas(1);
    filas[i].celdas[clave]?.focus();
  }

  function anadirFilas(n: number, valores: Partial<Record<Columna, string>>[] = []): void {
    for (let k = 0; k < n; k++) { const f = nuevaFila(valores[k] ?? {}); filas.push(f); cuerpo.append(f.tr); }
  }

  function montarRejilla(valores: Partial<Record<Columna, string>>[]): void {
    const cols = columnas();
    poner(cabeza, h('tr', {}, h('th', { scope: 'col' }, '#'),
      cols.map((c) => h('th', { scope: 'col', title: c.ayuda }, c.titulo)), h('th', { scope: 'col' }, t('Se guardará como'))));
    filas = [];
    cuerpo.replaceChildren();
    anadirFilas(Math.max(FILAS_INICIALES, valores.length + 3), valores);
  }

  /** Pegar varias celdas (de una hoja de cálculo: tabuladores y saltos de línea) a partir de la celda actual. */
  function pegar(e: ClipboardEvent, fila: Fila, clave: Columna): void {
    const texto = e.clipboardData?.getData('text/plain') ?? '';
    if (!/[\t\n]/.test(texto.trim())) return;
    e.preventDefault();
    const cols = columnas().map((c) => c.clave);
    const desdeCol = cols.indexOf(clave);
    const lineas = texto.replace(/\r/g, '').replace(/\n$/, '').split('\n');
    const desdeFila = filas.indexOf(fila);
    while (filas.length < desdeFila + lineas.length + 2) anadirFilas(1);
    lineas.forEach((l, i) => {
      const f = filas[desdeFila + i];
      l.split('\t').forEach((v, j) => {
        const k = cols[desdeCol + j];
        if (!k) return;
        const valor = k === 'notas' ? v.trim() : v.trim().toUpperCase();
        f.valores[k] = valor;
        f.celdas[k]!.value = valor;
      });
    });
    recalcular();
  }

  // ---------- conversión en vivo ----------
  let listos: Qso[] = [];
  let filasListas: Fila[] = [];

  const usadas = () => filas.filter((f) => Object.entries(f.valores).some(([k, v]) => k !== 'notas' && v?.trim()));

  function recalcular(): void {
    estado.zona = zona.value;
    guardarBorrador();
    const usa = usadas();
    // Lo heredado se enseña en gris en las celdas vacías.
    let heredado: Partial<Record<Columna, string>> = {};
    for (const f of filas) {
      for (const k of ['banda', 'modo', 'rstEnv', 'rstRec'] as Columna[]) {
        const input = f.celdas[k]!;
        input.placeholder = usa.includes(f) && !input.value ? heredado[k] ?? '' : '';
        if (input.value.trim()) heredado = { ...heredado, [k]: input.value.trim() };
      }
    }
    listos = []; filasListas = [];
    for (const f of filas) { f.resultado.replaceChildren(); f.tr.classList.remove('con-error', 'lista'); }
    if (!fechaValida(fecha.value)) { poner(resumen, h('p', { class: 'mensaje error' }, t('✖ Elige la fecha de la primera línea.'))); botonGuardar.disabled = true; botonGuardar.textContent = t('Guardar'); return; }

    const lineas: LineaPapel[] = usa.map((f) => ({ hora: '', indicativo: '', ...f.valores }) as LineaPapel);
    const r = pasarALimpio(lineas, { logId: log.id, fecha: fecha.value, referencia: estado.referencia, zona: estado.referencia === 'local' ? estado.zona : undefined });
    const errores = new Map(r.errores.map((e) => [e.linea, e.motivo]));
    let k = 0;
    let serie = existentes.length;
    const anteriores = [...existentes];
    let repetidos = 0;
    let fueraDeFechas = 0;
    usa.forEach((f, i) => {
      const motivo = errores.get(i + 1);
      if (motivo) { f.tr.classList.add('con-error'); poner(f.resultado, h('span', { class: 'error-linea' }, icono('aviso'), motivo)); return; }
      const q = r.qsos[k++];
      if (log.intercambio === 'rst-serie' && log.tipo === 'concurso') {
        serie++;
        const env = f.celdas.intercambioEnv;
        if (env) env.placeholder = env.value ? '' : String(serie).padStart(3, '0');
        if (!q.intercambioEnv) q.intercambioEnv = String(serie).padStart(3, '0');
      } else if (conIntercambio() && log.intercambioEnviado && !q.intercambioEnv) q.intercambioEnv = log.intercambioEnviado;
      const d = resolverDxcc(datos.cty, q.indicativo, datos.especiales);
      if (d) { if (d.entidad.dxcc) q.dxcc = d.entidad.dxcc; q.pais = d.entidad.nombre; q.zonaCq = d.cq; }
      const notas: string[] = [];
      if (log.tipo === 'concurso' && log.reglaRepetidos && decidirRepetido(anteriores, q, log.reglaRepetidos).repetido) { q.repetido = true; repetidos++; notas.push('repetido'); }
      const dia = q.inicioUtc.slice(0, 10);
      if (log.tipo === 'concurso' && ((log.inicio && dia < log.inicio.slice(0, 10)) || (log.fin && dia > log.fin.slice(0, 10)))) { fueraDeFechas++; notas.push(t('fuera de las fechas')); }
      if (conIntercambio() && !q.intercambioRec) notas.push(t('sin intercambio recibido'));
      anteriores.push(q);
      listos.push(q); filasListas.push(f);
      f.tr.classList.add('lista');
      poner(f.resultado,
        h('span', { class: 'mono' }, fechaHora(q.inicioUtc), ' UTC'), ' · ',
        `${q.banda} ${nombreModo(q.modo, q.submodo)} · `,
        h('span', { class: d ? '' : 'suave' }, d ? d.entidad.nombre : t('país desconocido')),
        notas.length > 0 && h('span', { class: 'nota-linea' }, ' · ' + notas.join(', ')));
      f.resultado.title = t('Apuntado: {0} {1}', q.horaApuntada, estado.referencia === 'utc' ? 'UTC' : 'hora local');
    });

    const nErr = r.errores.length;
    if (!usa.length) { resumen.replaceChildren(); botonGuardar.textContent = t('Guardar'); botonGuardar.disabled = true; return; }
    poner(resumen,
      h('strong', {}, t('{0} QSO{1} listo{2}', listos.length, listos.length === 1 ? '' : 's', listos.length === 1 ? '' : 's')),
      nErr > 0 && ' · ', nErr > 0 && h('span', { class: 'error-linea' }, t('{0} línea{1} con errores: no se guardan hasta corregirlas', nErr, nErr === 1 ? '' : 's')),
      repetidos > 0 && h('span', {}, t(' · {0} repetido{1} (se guardan marcados)', repetidos, repetidos === 1 ? '' : 's')),
      fueraDeFechas > 0 && h('span', { class: 'aviso-linea' }, t(' · {0} fuera de las fechas del concurso: revisa la fecha de la primera línea', fueraDeFechas)));
    botonGuardar.textContent = listos.length ? t('Guardar {0} QSO{1} en «{2}»', listos.length, listos.length === 1 ? '' : 's', log.nombre) : t('Guardar');
    botonGuardar.disabled = !listos.length;
  }

  function guardarBorrador(): void {
    const b: Borrador = { logId: log.id, fecha: fecha.value, referencia: estado.referencia, zona: estado.zona, filas: filas.map((f) => f.valores) };
    while (b.filas!.length && !Object.values(b.filas!.at(-1)!).some((v) => v?.trim())) b.filas!.pop();
    try { localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b)); } catch { /* sin almacenamiento */ }
  }

  botonGuardar.addEventListener('click', async () => {
    if (!listos.length) return;
    if (log.estado === 'cerrado' && !confirm(t('«{0}» está cerrado. ¿Añadir igualmente {1} QSOs?', log.nombre, listos.length))) return;
    const ahora = new Date().toISOString();
    const nuevos = listos.map((q) => ({ ...q, creado: ahora }));
    // Las líneas del papel pueden ser anteriores a QSOs ya tecleados: los repetidos se vuelven a
    // marcar en orden de hora sobre todo el log, y se guardan también los ya existentes que cambian.
    let cambiados: Qso[] = [];
    if (log.tipo === 'concurso' && log.reglaRepetidos) {
      cambiados = recalcularRepetidos([...existentes, ...nuevos], log.reglaRepetidos);
      const porId = new Map(cambiados.map((c) => [c.id, c]));
      nuevos.forEach((q, i) => { const c = porId.get(q.id); if (c) { nuevos[i] = c; porId.delete(q.id); } });
      cambiados = [...porId.values()].map((c) => ({ ...c, modificado: ahora }));
    }
    await guardarQsos([...nuevos, ...cambiados]);
    const guardadas = new Set(filasListas);
    const quedan = filas.filter((f) => !guardadas.has(f) && Object.values(f.valores).some((v) => v?.trim())).map((f) => f.valores);
    existentes = (await qsosDeLog(log.id)).filter((q) => !q.borrado);
    montarRejilla(quedan);
    recalcular();
    avisar(t('✓ {0} QSOs guardados en «{1}»{2}{3}', nuevos.length, log.nombre, cambiados.length ? t(' ({0} marcas de repetido actualizadas en los que ya había)', cambiados.length) : '', quedan.length ? t('. Quedan {0} líneas por corregir.', quedan.length) : ''),
      { texto: t('Ver el log'), accion: () => { location.hash = '#/log/' + log.id; } });
    if (!quedan.length) { try { localStorage.removeItem(CLAVE_BORRADOR); } catch { /* nada */ } }
  });

  const vaciar = h('button', {
    type: 'button', onclick: () => {
      if (usadas().length && !confirm(t('¿Vaciar la hoja? Se borran las líneas que no has guardado.'))) return;
      montarRejilla([]); recalcular(); filas[0].celdas.hora?.focus();
    },
  }, t('Vaciar la hoja'));

  destino.addEventListener('change', async () => {
    const valores = filas.map((f) => f.valores);
    log = (await leerLog(destino.value)) ?? diario;
    existentes = (await qsosDeLog(log.id)).filter((q) => !q.borrado);
    if (log.tipo === 'concurso' && log.inicio && !usadas().length) fecha.value = log.inicio.slice(0, 10);
    montarRejilla(valores.filter((v) => Object.values(v).some((x) => x?.trim())));
    recalcular();
  });
  fecha.addEventListener('input', recalcular);
  zona.addEventListener('change', recalcular);

  montarRejilla(borrador.logId === log.id ? borrador.filas ?? [] : []);
  pintarReferencia();
  recalcular();

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, t('Pasar a limpio un log en papel')),
        h('p', {}, t('Copia tu hoja tal como la apuntaste. Banda, modo y RST se mantienen de una línea a la siguiente; si la hora baja, se entiende que pasó la medianoche. Lo que escribes se guarda como borrador en este navegador.'))),
      h('a', { href: '#/' }, t('← Volver al inicio'))),
    h('section', { class: 'tarjeta opciones-limpio', 'aria-label': t('Dónde y cuándo') },
      h('label', { class: 'etiqueta-campo crece' }, t('Guardar en'), destino),
      h('label', { class: 'etiqueta-campo' }, t('Fecha de la primera línea'), fecha),
      h('div', { class: 'etiqueta-campo' }, h('span', {}, t('La hora está en')), cajaReferencia),
      campoZona),
    h('section', { class: 'panel-tabla', 'aria-labelledby': 'h-hoja' },
      h('header', {}, h('h2', { id: 'h-hoja', class: 'titulo-seccion' }, t('Hoja')),
        h('span', { class: 'suave' }, t('Enter: línea siguiente · ↑ ↓: moverse · se puede pegar desde Excel o LibreOffice'))),
      h('div', { class: 'desplaza' }, h('table', { class: 'hoja-limpio' }, cabeza, cuerpo)),
      h('div', { class: 'pie-hoja' }, h('button', { type: 'button', onclick: () => { anadirFilas(10); recalcular(); } }, t('Añadir 10 líneas')), vaciar)),
    resumen,
    h('div', { class: 'acciones' }, h('a', { class: 'boton grande', href: '#/' }, t('Cancelar')), botonGuardar));
}
