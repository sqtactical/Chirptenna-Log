// Chirptenna Log web — copia completa y copia automática en una carpeta.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// La copia automática usa la API de acceso a archivos (Chrome y Edge de escritorio): el usuario elige
// una carpeta una vez y, desde entonces, cada cambio en el log escribe ahí la copia del día, poco
// después de guardar. Si la carpeta es de Google Drive, OneDrive o Dropbox, la copia sube a la nube.
// El navegador puede pedir otra vez permiso al volver a abrir la app: entonces se avisa con un botón.
// En la versión de escritorio no hay que elegir nada: la copia va siempre a la carpeta «copias» de los datos.

import { crearCopia, copiaATexto, nombreCopia } from '../../nucleo/src/copia.ts';
import { leerPerfil, listarLogs, todosLosQsos, leerConfig, guardarConfig, cambios } from './almacen.ts';
import { esEscritorio, infoEscritorio, guardarCopiaEscritorio } from './escritorio.ts';
import { t } from '../../nucleo/src/idioma.ts';

interface Carpeta extends FileSystemDirectoryHandle {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  values(): AsyncIterable<FileSystemHandle>;
}
type ConSelector = Window & { showDirectoryPicker?: (o?: Record<string, unknown>) => Promise<Carpeta> };

/** Cuántas copias diarias se guardan en la carpeta; las más viejas se borran. */
export const COPIAS_GUARDADAS = 30;
const ESPERA_MS = 20000;

export const copiaAutomaticaPosible = (): boolean => esEscritorio() || typeof (window as ConSelector).showDirectoryPicker === 'function' && window.isSecureContext;

export async function textoCopiaCompleta(): Promise<{ nombre: string; texto: string; qsos: number; logs: number }> {
  const [perfil, logs, qsos] = await Promise.all([leerPerfil(), listarLogs(), todosLosQsos()]);
  const ahora = new Date();
  return { nombre: nombreCopia(perfil, ahora), texto: copiaATexto(crearCopia({ perfil, logs, qsos }, ahora)), qsos: qsos.filter((q) => !q.borrado).length, logs: logs.length };
}

export const leerCarpeta = () => leerConfig<Carpeta>('carpetaCopia');
export const leerUltimaCopia = async () => (await leerConfig<string>('ultimaCopia')) ?? '';
export const marcarCopia = () => guardarConfig('ultimaCopia', new Date().toISOString());

export type EstadoCopia =
  | { estado: 'sin-soporte' }
  | { estado: 'sin-carpeta' }
  | { estado: 'sin-permiso'; carpeta: string }
  | { estado: 'activa'; carpeta: string };

export async function estadoCopia(): Promise<EstadoCopia> {
  if (esEscritorio()) return { estado: 'activa', carpeta: (await infoEscritorio()).copias };
  if (!copiaAutomaticaPosible()) return { estado: 'sin-soporte' };
  const c = await leerCarpeta();
  if (!c) return { estado: 'sin-carpeta' };
  const p = await c.queryPermission({ mode: 'readwrite' }).catch(() => 'denied' as PermissionState);
  return p === 'granted' ? { estado: 'activa', carpeta: c.name } : { estado: 'sin-permiso', carpeta: c.name };
}

/** Pide la carpeta (tiene que llamarse desde un clic) y hace la primera copia. */
export async function elegirCarpeta(): Promise<string | null> {
  const elegir = (window as ConSelector).showDirectoryPicker;
  if (!elegir) return null;
  let c: Carpeta;
  try { c = await elegir({ id: 'chirptenna-copias', mode: 'readwrite', startIn: 'documents' }); } catch { return null; }
  await guardarConfig('carpetaCopia', c);
  await copiarAhora();
  return c.name;
}

/** Vuelve a pedir permiso para la carpeta ya elegida (desde un clic). */
export async function permitirCarpeta(): Promise<boolean> {
  const c = await leerCarpeta();
  if (!c) return false;
  const ok = (await c.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted';
  if (ok) await copiarAhora();
  return ok;
}

export async function dejarDeCopiar(): Promise<void> {
  await guardarConfig('carpetaCopia', null);
  avisarEstado();
}

let ultimoError = '';
export const errorCopia = () => ultimoError;

/** Escribe la copia del día en la carpeta y borra las que pasen de COPIAS_GUARDADAS. */
export async function copiarAhora(): Promise<boolean> {
  if (esEscritorio()) {
    try {
      const { nombre, texto } = await textoCopiaCompleta();
      await guardarCopiaEscritorio(nombre, texto, COPIAS_GUARDADAS);
      await marcarCopia();
      ultimoError = '';
    } catch (e) { ultimoError = (e as Error).message || String(e); }
    pendiente = false;
    avisarEstado();
    return !ultimoError;
  }
  const c = await leerCarpeta();
  if (!c || (await c.queryPermission({ mode: 'readwrite' }).catch(() => 'denied')) !== 'granted') { avisarEstado(); return false; }
  try {
    const { nombre, texto } = await textoCopiaCompleta();
    const archivo = await c.getFileHandle(nombre, { create: true });
    const w = await archivo.createWritable();
    await w.write(texto);
    await w.close();
    await marcarCopia();
    ultimoError = '';
    await podar(c);
  } catch (e) {
    ultimoError = (e as Error).message || String(e);
    console.warn('Copia automática:', e);
  }
  pendiente = false;
  avisarEstado();
  return !ultimoError;
}

async function podar(c: Carpeta): Promise<void> {
  const copias: string[] = [];
  for await (const e of c.values()) if (e.kind === 'file' && /^chirptenna-log_.+_\d{4}-\d{2}-\d{2}\.json$/.test(e.name)) copias.push(e.name);
  // Por fecha (al final del nombre); si hay varios indicativos, cuenta el total.
  copias.sort((a, b) => a.slice(-15).localeCompare(b.slice(-15)));
  for (const n of copias.slice(0, Math.max(0, copias.length - COPIAS_GUARDADAS))) await c.removeEntry(n).catch(() => undefined);
}

/** Cambios de estado (para el aviso del inicio y la pantalla de copias). */
export const estadoCambia = new EventTarget();
const avisarEstado = () => estadoCambia.dispatchEvent(new Event('cambio'));

let temporizador: number | undefined;
let pendiente = false;

/** Arranca la copia automática: tras cada cambio, espera un poco y copia; al ocultar la página, copia ya. */
export function iniciarCopiaAutomatica(): void {
  if (!copiaAutomaticaPosible()) return;
  cambios.addEventListener('cambio', () => {
    pendiente = true;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { void copiarAhora(); }, ESPERA_MS) as unknown as number;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pendiente) { clearTimeout(temporizador); void copiarAhora(); }
  });
}
