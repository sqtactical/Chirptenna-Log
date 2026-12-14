// Chirptenna Log — LoTW: subir con TQSL y pedir el informe de confirmaciones.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Funciones puras: preparan lo que hay que mandar y leen lo que vuelve. Quien las usa (la versión de
// escritorio) lanza TQSL y hace la petición HTTP. Referencias:
//   https://lotw.arrl.org/lotw-help/cmdline/                       (TQSL por línea de órdenes)
//   https://lotw.arrl.org/lotw-help/developer-query-qsos-qsls/    (informe lotwreport.adi)
// La web no puede hacer ninguna de las dos cosas: firmar exige el certificado del usuario en TQSL, y
// el navegador bloquea las peticiones a lotw.arrl.org desde otra web.

import type { Qso } from './tipos.ts';
import { leerAdi, type ArchivoAdif } from './adif.ts';
import { t } from './idioma.ts';

export const URL_INFORME_LOTW = 'https://lotw.arrl.org/lotwuser/lotwreport.adi';

/** QSOs que faltan por subir a LoTW. Los repetidos marcados no se suben: no cuentan para nada. */
export function qsosParaLotw(qsos: readonly Qso[]): Qso[] {
  return qsos.filter((q) => !q.borrado && !q.repetido && !q.lotw?.subido);
}

/**
 * Argumentos para firmar y subir un .adi con TQSL sin ventanas: -d sin preguntar fechas, -u subir,
 * -a compliant (salta los ya subidos y los que no cuadran con la ubicación, firma el resto), -x por lotes.
 */
export function argumentosTqsl(o: { archivo: string; ubicacion: string; contrasena?: string }): string[] {
  const a = ['-d', '-u', '-a', 'compliant', '-x', '-l', o.ubicacion];
  if (o.contrasena) a.push('-p', o.contrasena);
  a.push(o.archivo);
  return a;
}

/** Códigos de la última línea de TQSL («Final Status: … (N)»). */
export const CODIGOS_TQSL: Record<number, { ok: boolean; texto: string }> = {
  0: { ok: true, texto: t('Firmado y subido a LoTW.') },
  1: { ok: false, texto: t('Cancelado.') },
  2: { ok: false, texto: t('LoTW ha rechazado el archivo.') },
  3: { ok: false, texto: t('Respuesta inesperada del servidor de LoTW.') },
  4: { ok: false, texto: t('Error de TQSL.') },
  5: { ok: false, texto: t('Error de TQSL (biblioteca tqsllib).') },
  6: { ok: false, texto: t('TQSL no ha podido abrir el archivo.') },
  7: { ok: false, texto: t('TQSL no ha podido escribir el archivo firmado.') },
  8: { ok: true, texto: t('No había nada nuevo: todos estaban ya subidos o fuera de las fechas del certificado.') },
  9: { ok: true, texto: t('Subidos los nuevos; algunos estaban ya subidos o fuera de las fechas del certificado.') },
  10: { ok: false, texto: t('Orden mal formada para TQSL.') },
  11: { ok: false, texto: t('No se ha podido conectar con LoTW.') },
};

/** Lee la salida de TQSL en modo por lotes. ok también con 8 y 9: lo que había que subir está subido. */
export function leerSalidaTqsl(salida: string): { codigo: number | null; ok: boolean; texto: string } {
  const lineas = salida.trim().split(/\r?\n/);
  for (let i = lineas.length - 1; i >= 0; i--) {
    const m = /Final Status:\s*(.*?)\s*\((\d+)\)\s*$/i.exec(lineas[i]);
    if (!m) continue;
    const codigo = Number(m[2]);
    const conocido = CODIGOS_TQSL[codigo];
    return { codigo, ok: conocido?.ok ?? false, texto: conocido?.texto ?? m[1] };
  }
  return { codigo: null, ok: false, texto: t('TQSL no ha dicho cómo ha terminado.') + (lineas.at(-1) ? t(' Última línea: {0}', lineas.at(-1)) : '') };
}

/**
 * URL del informe de confirmaciones. Con «desde» (el APP_LoTW_LASTQSL de la vez anterior) LoTW
 * devuelve solo las confirmaciones nuevas. El usuario y la contraseña van en la URL porque así lo pide
 * LoTW; la petición va siempre por HTTPS y la URL no se guarda ni se enseña.
 */
export function urlInformeLotw(o: { usuario: string; contrasena: string; desde?: string; indicativo?: string }): string {
  const p = new URLSearchParams({ login: o.usuario, password: o.contrasena, qso_query: '1', qso_qsl: 'yes', qso_qslsince: o.desde ?? '1900-01-01' });
  if (o.indicativo) p.set('qso_owncall', o.indicativo);
  return `${URL_INFORME_LOTW}?${p}`;
}

/** Lee el informe. Si no trae cabecera ADIF, LoTW ha devuelto una página de error (normalmente usuario o contraseña). */
export function leerInformeLotw(texto: string): { ok: true; archivo: ArchivoAdif } | { ok: false; error: string } {
  if (!/<eoh>/i.test(texto)) {
    const explicacion = texto.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    return { ok: false, error: t('LoTW no ha devuelto el informe. Revisa el usuario y la contraseña de LoTW.{0}', explicacion ? t(' LoTW dice: «{0}»', explicacion) : '') };
  }
  return { ok: true, archivo: leerAdi(texto.replace(/<APP_LoTW_EOF>/i, '')) };
}
