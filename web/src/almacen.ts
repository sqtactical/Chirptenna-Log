// Chirptenna Log web — almacén en IndexedDB.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Tres almacenes: config (perfil y preferencias), logs y qsos (con índice por log).
// Cada QSO se guarda en cuanto se pulsa Enter. Borrar un QSO es lógico (campo borrado) para poder deshacer;
// eliminar un concurso entero (borrarLog) es definitivo y se confirma antes.

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';

const NOMBRE = 'chirptenna-log';
let bd: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  bd ??= new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('config', { keyPath: 'clave' });
      d.createObjectStore('logs', { keyPath: 'id' });
      d.createObjectStore('qsos', { keyPath: 'id' }).createIndex('logId', 'logId');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return bd;
}

function peticion<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
}

async function almacen(nombre: string, modo: IDBTransactionMode = 'readonly'): Promise<IDBObjectStore> {
  return (await abrir()).transaction(nombre, modo).objectStore(nombre);
}

async function leerConfig<T>(clave: string): Promise<T | undefined> {
  const r = await peticion((await almacen('config')).get(clave));
  return r ? (r.valor as T) : undefined;
}
async function guardarConfig(clave: string, valor: unknown): Promise<void> {
  await peticion((await almacen('config', 'readwrite')).put({ clave, valor }));
}

export const leerPerfil = () => leerConfig<Perfil>('perfil');
export const guardarPerfil = (p: Perfil) => guardarConfig('perfil', p);
export const leerUltimoLog = () => leerConfig<string>('ultimoLog');
export const guardarUltimoLog = (id: string) => guardarConfig('ultimoLog', id);

export async function listarLogs(): Promise<Log[]> {
  return peticion((await almacen('logs')).getAll()) as Promise<Log[]>;
}
export async function leerLog(id: string): Promise<Log | undefined> {
  return peticion((await almacen('logs')).get(id)) as Promise<Log | undefined>;
}
export async function guardarLog(log: Log): Promise<void> {
  await peticion((await almacen('logs', 'readwrite')).put(log));
}

/** Borra para siempre un log y todos sus QSOs, en una sola transacción. Devuelve cuántos QSOs se han borrado. */
export async function borrarLog(id: string): Promise<number> {
  const tx = (await abrir()).transaction(['logs', 'qsos', 'config'], 'readwrite');
  let n = 0;
  tx.objectStore('logs').delete(id);
  const cursor = tx.objectStore('qsos').index('logId').openCursor(IDBKeyRange.only(id));
  cursor.onsuccess = () => { const c = cursor.result; if (c) { c.delete(); n++; c.continue(); } };
  const ultimo = tx.objectStore('config').get('ultimoLog');
  ultimo.onsuccess = () => { if (ultimo.result?.valor === id) tx.objectStore('config').delete('ultimoLog'); };
  await new Promise<void>((ok, mal) => { tx.oncomplete = () => ok(); tx.onerror = () => mal(tx.error); tx.onabort = () => mal(tx.error); });
  return n;
}

export async function qsosDeLog(logId: string): Promise<Qso[]> {
  const todos = await peticion((await almacen('qsos')).index('logId').getAll(logId)) as Qso[];
  // Por hora y, dentro del mismo minuto, por orden de entrada.
  return todos.sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc) || (a.creado ?? '').localeCompare(b.creado ?? ''));
}
export async function guardarQso(q: Qso): Promise<void> {
  await peticion((await almacen('qsos', 'readwrite')).put({ ...q, modificado: new Date().toISOString() }));
}
export async function guardarQsos(qsos: Qso[]): Promise<void> {
  const tx = (await abrir()).transaction('qsos', 'readwrite');
  for (const q of qsos) tx.objectStore('qsos').put(q);
  await new Promise<void>((ok, mal) => { tx.oncomplete = () => ok(); tx.onerror = () => mal(tx.error); });
}

/** QSOs sin exportar desde la última copia (para el aviso de la versión web). */
export async function contarSinExportar(): Promise<number> {
  const desde = (await leerConfig<string>('ultimaExportacion')) ?? '';
  const todos = await peticion((await almacen('qsos')).getAll()) as Qso[];
  return todos.filter((q) => !q.borrado && (q.creado ?? '') > desde).length;
}
export const marcarExportado = () => guardarConfig('ultimaExportacion', new Date().toISOString());
/** Fecha de la última exportación ('' si nunca), para contar lo pendiente de un log. */
export const leerUltimaExportacion = async (): Promise<string> => (await leerConfig<string>('ultimaExportacion')) ?? '';
