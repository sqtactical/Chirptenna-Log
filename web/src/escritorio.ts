import { t } from '../../nucleo/src/idioma.ts';
// Chirptenna Log web — puente con la versión de escritorio (Tauri).
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// La misma web corre en el navegador y dentro del programa de escritorio. Dentro, Tauri pone
// window.__TAURI__ y estas funciones llaman a las órdenes de escritorio/src/main.rs. En el
// navegador esEscritorio() es false y nada de esto se usa.

type Tauri = {
  core: { invoke<T>(orden: string, args?: Record<string, unknown>): Promise<T> };
  event: { listen<T>(evento: string, f: (e: { payload: T }) => void): Promise<() => void> };
};
const tauri = (): Tauri | undefined => (window as unknown as { __TAURI__?: Tauri }).__TAURI__;

export const esEscritorio = (): boolean => !!tauri()?.core?.invoke;

export function llamar<T>(orden: string, args?: Record<string, unknown>): Promise<T> {
  const ta = tauri();
  if (!ta) return Promise.reject(new Error(t('Esto solo funciona en la versión de escritorio.')));
  return ta.core.invoke<T>(orden, args);
}

/** Recibe un evento mandado por el programa. */
export async function escucharEvento<T>(evento: string, f: (datos: T) => void): Promise<void> {
  await tauri()?.event.listen<T>(evento, (e) => f(e.payload));
}

export interface InfoEscritorio { datos: string; copias: string; portable: boolean; version: string; tqsl: string | null }

let info: Promise<InfoEscritorio> | undefined;
export const infoEscritorio = (): Promise<InfoEscritorio> => (info ??= llamar<InfoEscritorio>('info'));

/** «Guardar como…» del sistema. Devuelve la ruta, o null si se cancela. */
export const guardarComo = (nombre: string, contenido: string) => llamar<string | null>('guardar_como', { nombre, contenido });

export const guardarCopiaEscritorio = (nombre: string, contenido: string, conservar: number) =>
  llamar<string>('guardar_copia', { nombre, contenido, conservar });

/** Petición HTTPS a LoTW o QRZ Logbook (solo esos dos servidores). */
export const peticion = (url: string, agente: string, cuerpo?: string) =>
  llamar<{ estado: number; texto: string }>('peticion', { url, agente, cuerpo: cuerpo ?? null });

export const subirConTqsl = (adif: string, ubicacion: string, tqsl?: string) =>
  llamar<{ codigo: number | null; salida: string }>('subir_lotw', { adif, ubicacion, tqsl: tqsl || null });

/** Escucha a WSJT-X en un puerto UDP; los paquetes llegan en el evento «wsjtx». */
export const wsjtxEscuchar = (puerto: number, grupo: string) => llamar<void>('wsjtx_escuchar', { puerto, grupo: grupo || null });
export const wsjtxParar = () => llamar<void>('wsjtx_parar');

/** Contraseña de LoTW y clave de API de QRZ, en el almacén seguro del sistema. */
export const secretos = {
  guardar: (clave: 'lotw' | 'qrz', valor: string) => llamar<void>('secreto_guardar', { clave, valor }),
  leer: (clave: 'lotw' | 'qrz') => llamar<string | null>('secreto_leer', { clave }),
  borrar: (clave: 'lotw' | 'qrz') => llamar<void>('secreto_borrar', { clave }),
};
