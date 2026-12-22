// Chirptenna Log web — QSOs en directo de WSJT-X y JTDX (solo en la versión de escritorio).
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// escritorio/src/main.rs escucha el puerto UDP y manda aquí cada paquete en el evento «wsjtx».
// Viene apagado: el puerto lo puede estar usando ya otro programa (JTAlert, GridTracker…).

import type { Log, Qso } from '../../nucleo/src/tipos.ts';
import { leerPaqueteWsjtx, recibirWsjtx, PUERTO_WSJTX } from '../../nucleo/src/wsjtx.ts';
import { nombreModo } from '../../nucleo/src/bandas.ts';
import { t } from '../../nucleo/src/idioma.ts';
import { guardarConfig, guardarQsos, leerConfig, leerLog, leerPerfil, listarLogs, qsosDeLog } from './almacen.ts';
import { cargarDatos } from './datos.ts';
import { esEscritorio, escucharEvento, wsjtxEscuchar, wsjtxParar } from './escritorio.ts';
import { logDiario } from './inicio.ts';
import { avisar, h, icono, poner } from './ui.ts';

interface Ajustes {
  activo: boolean;
  puerto: number;
  /** Grupo multicast, para compartir los QSOs con otros programas; vacío = solo este ordenador. */
  grupo: string;
  /** Id de un log, o '' para el que esté abierto en pantalla (si no hay, el diario). */
  destino: string;
}
const POR_DEFECTO: Ajustes = { activo: false, puerto: PUERTO_WSJTX, grupo: '', destino: '' };
const leerAjustes = async (): Promise<Ajustes> => ({ ...POR_DEFECTO, ...(await leerConfig<Partial<Ajustes>>('wsjtx')) });

/** WSJT-X manda un latido cada 15 segundos: con tres perdidos se da por cerrado. */
const SILENCIO_MS = 45000;

let ajustes = POR_DEFECTO;
let error = '';
let ultimaSenal = 0;
let programa = '';
let radio = '';
const recibidos: { qso: Qso; log: Log }[] = [];
const cambia = new EventTarget();
const avisarCambio = () => cambia.dispatchEvent(new Event('cambio'));

/** Ha entrado un QSO de WSJT-X: `detail` es el id del log. */
export const entradaWsjtx = new EventTarget();

const textoError = (e: unknown) => (e as Error).message ?? String(e);
const conectado = () => Date.now() - ultimaSenal < SILENCIO_MS;

/** El log donde entra un QSO ahora mismo. Si el elegido ya no existe o está cerrado, el diario. */
async function logDestino(): Promise<Log | undefined> {
  const id = ajustes.destino || location.hash.match(/^#\/(?:log|resumen|exportar|evento|limpio)\/([^/]+)/)?.[1];
  const log = id ? await leerLog(id) : undefined;
  if (log?.estado === 'abierto') return log;
  const perfil = await leerPerfil();
  return perfil && logDiario(perfil);
}

async function recibirQso(adif: string): Promise<void> {
  const log = await logDestino();
  if (!log) { avisar(t('✖ Ha llegado un QSO de WSJT-X, pero falta tu perfil de operador.')); return; }
  const datos = await cargarDatos();
  const r = recibirWsjtx(adif, { log, qsos: await qsosDeLog(log.id) }, datos.cty, datos.especiales);
  if (r.errores.length) avisar(t('✖ WSJT-X ha mandado un QSO incompleto: {0}', r.errores.join('; ')));
  if (!r.nuevos.length) return;
  const ahora = new Date().toISOString();
  const nuevos = r.nuevos.map((q) => ({ ...q, creado: ahora, modificado: ahora }));
  await guardarQsos(nuevos);
  recibidos.unshift(...nuevos.map((qso) => ({ qso, log })));
  recibidos.length = Math.min(recibidos.length, 20);
  avisarCambio();
  entradaWsjtx.dispatchEvent(new CustomEvent('qso', { detail: log.id }));
  const q = nuevos[nuevos.length - 1];
  avisar([
    t('✓ {0} de WSJT-X guardado en «{1}»{2}', q.indicativo, log.nombre, q.repetido ? t(' (marcado como repetido)') : ''),
    r.otraEstacion && t('⚠ WSJT-X usa {0} y el log es de {1}', r.otraEstacion, log.indicativoEstacion),
  ].filter(Boolean).join(' · '));
}

// De uno en uno: así un QSO que llega dos veces seguidas ya encuentra guardado el primero.
let cola: Promise<void> = Promise.resolve();
function recibirPaquete(bytes: number[]): void {
  const p = leerPaqueteWsjtx(new Uint8Array(bytes));
  if (!p) return;
  if (p.programa) programa = p.programa;
  ultimaSenal = p.tipo === 'cierre' ? 0 : Date.now();
  if (p.tipo === 'estado') radio = `${p.frecuenciaMhz.toFixed(3)} MHz ${p.modo}`;
  if (p.tipo === 'qso') {
    cola = cola.then(() => recibirQso(p.adif)).catch((e) => {
      console.error(e);
      avisar(t('✖ No se ha podido guardar el QSO de WSJT-X: {0}', textoError(e)));
    });
  }
  avisarCambio();
}

/** Abre o cierra el puerto según los ajustes. */
async function aplicar(): Promise<void> {
  error = '';
  ultimaSenal = 0;
  try {
    if (ajustes.activo) await wsjtxEscuchar(ajustes.puerto, ajustes.grupo);
    else await wsjtxParar();
  } catch (e) { error = textoError(e); }
  avisarCambio();
}

function estado(): { clase: 'bien' | 'aviso' | 'info'; texto: string } {
  if (!ajustes.activo) return { clase: 'info', texto: t('Apagado.') };
  if (error) return { clase: 'aviso', texto: t('No se puede escuchar en el puerto {0}: {1}. Puede que lo esté usando otro programa.', ajustes.puerto, error) };
  if (!conectado()) return { clase: 'info', texto: t('Esperando a WSJT-X en el puerto {0}…', ajustes.puerto) };
  return { clase: 'bien', texto: t('{0} conectado', programa || 'WSJT-X') + (radio && ' · ' + radio) };
}

/** Arranca la recepción y pone el indicador en la cabecera. En la web no hace nada. */
export async function iniciarWsjtx(): Promise<void> {
  if (!esEscritorio()) return;
  const punto = h('a', { class: 'boton-cabecera wsjtx', href: '#/wsjtx', hidden: true });
  document.getElementById('estacion')?.before(punto);
  const pintar = () => {
    const e = estado();
    punto.hidden = !ajustes.activo;
    punto.title = e.texto;
    punto.dataset.estado = e.clase;
    poner(punto, h('span', { class: 'punto', 'aria-hidden': 'true' }), 'WSJT-X', h('span', { class: 'solo-lector' }, e.texto));
  };
  cambia.addEventListener('cambio', pintar);
  setInterval(avisarCambio, 5000); // para notar que WSJT-X ha dejado de mandar latidos
  await escucharEvento<number[]>('wsjtx', recibirPaquete);
  ajustes = await leerAjustes();
  await aplicar();
}

export async function pantallaWsjtx(): Promise<{ el: HTMLElement; limpiar: () => void }> {
  const logs = (await listarLogs()).filter((l) => l.estado === 'abierto' || l.id === ajustes.destino);
  const activo = h('input', { type: 'checkbox', checked: ajustes.activo });
  const puerto = h('input', { class: 'mono', inputmode: 'numeric', maxlength: '5', value: ajustes.puerto });
  const grupo = h('input', { class: 'mono', autocomplete: 'off', placeholder: '224.0.0.1', value: ajustes.grupo });
  const destino = h('select', {},
    h('option', { value: '' }, t('El que tenga abierto en pantalla; si no, el diario')),
    logs.map((l) => h('option', { value: l.id }, `${l.nombre} · ${l.indicativoEstacion}`)));
  destino.value = ajustes.destino;
  if (destino.selectedIndex < 0) destino.value = '';
  const fallo = h('p', { class: 'mensaje error', role: 'alert', hidden: true });
  const cajaEstado = h('div', { role: 'status' });
  const cajaRecibidos = h('div', {});

  const pintar = () => {
    const e = estado();
    poner(cajaEstado, h('span', { class: 'comprobacion ' + e.clase }, icono(e.clase === 'bien' ? 'ok' : e.clase), h('span', { class: 'crece' }, e.texto)));
    poner(cajaRecibidos, recibidos.length
      ? h('ul', { class: 'lista-wsjtx' }, recibidos.map(({ qso: q, log }) => h('li', {},
        h('span', { class: 'mono' }, `${q.inicioUtc.slice(11, 16)} `), h('strong', { class: 'mono' }, q.indicativo), ` ${q.banda} ${nombreModo(q.modo, q.submodo)} · `,
        h('a', { href: '#/log/' + log.id }, log.nombre))))
      : h('p', { class: 'suave nota' }, t('Todavía no ha llegado ninguno desde que abriste el programa.')));
  };
  cambia.addEventListener('cambio', pintar);
  pintar();

  const guardar = async (e: Event) => {
    e.preventDefault();
    const n = Number(puerto.value.trim());
    const g = grupo.value.trim();
    const mal = !Number.isInteger(n) || n < 1024 || n > 65535 ? t('El puerto es un número entre 1024 y 65535.')
      : g && !/^(22[4-9]|23\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(g) ? t('La dirección multicast va de 224.0.0.0 a 239.255.255.255.') : '';
    fallo.hidden = !mal;
    fallo.textContent = '✖ ' + mal;
    if (mal) return;
    ajustes = { activo: activo.checked, puerto: n, grupo: g, destino: destino.value };
    await guardarConfig('wsjtx', ajustes);
    await aplicar();
    if (!error) avisar(ajustes.activo ? t('✓ Escuchando a WSJT-X') : t('✓ Guardado'));
  };

  const el = h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, t('WSJT-X y JTDX en directo')),
        h('p', {}, t('Cada QSO que registras en WSJT-X entra solo en Chirptenna Log, con su país y el aviso de repetido.'))),
      h('a', { href: '#/' }, t('← Volver al inicio'))),
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        h('form', { class: 'tarjeta panel-lateral', novalidate: true, onsubmit: guardar },
          h('h2', { class: 'titulo-seccion' }, t('Recepción')),
          cajaEstado,
          h('label', { class: 'casilla' }, activo, t('Recibir los QSOs de WSJT-X')),
          h('label', { class: 'etiqueta-campo' }, t('Guardar en'), destino),
          h('label', { class: 'etiqueta-campo' }, t('Puerto UDP'), puerto),
          h('details', { open: !!ajustes.grupo }, h('summary', {}, t('Compartir con otros programas (multicast)')),
            h('label', { class: 'etiqueta-campo' }, t('Dirección multicast'), grupo),
            h('p', { class: 'suave nota' }, t('Vacío: solo recibe de este ordenador. Si JTAlert o GridTracker también escuchan a WSJT-X, pon la misma dirección (por ejemplo 224.0.0.1) en WSJT-X y en todos ellos. Windows puede pedir permiso en el cortafuegos.'))),
          fallo,
          h('div', { class: 'acciones izquierda' }, h('button', { type: 'submit', class: 'principal' }, t('Guardar')))),
        h('section', { class: 'tarjeta panel-lateral' }, h('h2', { class: 'titulo-seccion' }, t('Últimos recibidos')), cajaRecibidos)),
      h('div', { class: 'col-estrecha' },
        h('section', { class: 'tarjeta panel-lateral' },
          h('h2', { class: 'titulo-seccion' }, t('En WSJT-X')),
          h('span', {}, t('En File › Settings › Reporting, apartado «UDP Server»: dirección 127.0.0.1 y puerto 2237 (es lo que trae puesto).')),
          h('span', {}, t('Al terminar un contacto, confirma la ventana «Log QSO» con OK: ahí es cuando llega.')),
          h('span', { class: 'suave' }, t('Si el puerto 2237 está ocupado, activa en esa misma página «Secondary UDP Server» con el puerto 2333 y pon 2333 aquí.')),
          h('span', { class: 'suave' }, t('Los QSOs hechos con Chirptenna Log cerrado no llegan: importa después el archivo wsjtx_log.adi. Los que ya estén no se duplican.'))))));
  return { el, limpiar: () => cambia.removeEventListener('cambio', pintar) };
}
