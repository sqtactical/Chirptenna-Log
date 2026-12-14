// Chirptenna Log — ADIF 3.1.8: exportar .adi y .adx, importar .adi y .adx.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Log, Perfil, Qso } from './tipos.ts';
import { bandaDeFrecuencia, normalizarModo, SUBMODOS_VOZ_ADIF } from './bandas.ts';
import { resolverDxcc, type TablaCty, type DatosEspeciales } from './indicativos.ts';
import { fechaValida } from './horas.ts';
import { VERSION, PROGRAMA } from './version.ts';
import { distanciaRumbo, normalizarLocator, esActivacion, diplomasSig, definicion } from './referencias.ts';
import { t } from './idioma.ts';

export const ADIF_VER = '3.1.8';

// ---------- utilidades ----------

/** Texto para .adi: solo ASCII imprimible. Quita acentos (á → a, ñ → n) y cambia saltos de línea por espacios. */
export function aAscii(texto: string): string {
  return texto
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7e]/g, '?');
}

function esAscii(texto: string): boolean {
  return /^[\x20-\x7e]*$/.test(texto);
}

export function formatoFrecuencia(mhz: number): string {
  const s = mhz.toFixed(6).replace(/0+$/, '');
  const [ent, dec = ''] = s.split('.');
  return `${ent}.${dec.padEnd(3, '0')}`;
}

function fechaAdif(iso: string): string { return iso.slice(0, 10).replaceAll('-', ''); }
function horaAdif(iso: string): string {
  const hhmm = iso.slice(11, 13) + iso.slice(14, 16);
  const ss = iso.slice(17, 19);
  return ss && ss !== '00' ? hhmm + ss : hhmm;
}

/** Campos de un QSO en orden de salida. Los valores son texto completo (con acentos si los hay). */
function camposQso(q: Qso, log: Log, perfil: Perfil): [string, string][] {
  const c: [string, string][] = [];
  const add = (k: string, v: string | number | undefined | null) => {
    if (v === undefined || v === null || v === '') return;
    c.push([k, String(v)]);
  };
  add('CALL', q.indicativo.toUpperCase());
  add('QSO_DATE', fechaAdif(q.inicioUtc));
  add('TIME_ON', horaAdif(q.inicioUtc));
  add('BAND', q.banda.toLowerCase());
  if (q.frecuenciaMhz !== undefined) add('FREQ', formatoFrecuencia(q.frecuenciaMhz));
  add('MODE', q.modo.toUpperCase());
  const submodo = q.submodo?.toUpperCase();
  // P25 y NXDN no son submodos de ADIF 3.1.8: salen como DIGITALVOICE y el nombre va en un campo propio.
  const submodoPropio = submodo && q.modo.toUpperCase() === 'DIGITALVOICE' && !SUBMODOS_VOZ_ADIF.has(submodo);
  if (!submodoPropio) add('SUBMODE', submodo);
  add('RST_SENT', q.rstEnv);
  add('RST_RCVD', q.rstRec);
  add('STATION_CALLSIGN', log.indicativoEstacion.toUpperCase());
  add('OPERATOR', perfil.indicativo.toUpperCase());
  add('MY_GRIDSQUARE', log.locator || perfil.locator);
  add('DXCC', q.dxcc);
  add('COUNTRY', q.pais);
  add('CQZ', q.zonaCq);
  const miLocator = log.locator || perfil.locator;
  add('GRIDSQUARE', q.locator);
  if (q.locator && miLocator && !q.camposExtra?.DISTANCE) add('DISTANCE', distanciaRumbo(miLocator, q.locator)?.km);
  add('POTA_REF', q.refPota);
  add('SOTA_REF', q.refSota);
  add('WWFF_REF', q.refWwff);
  add('IOTA', q.refIota);
  if (q.sig && q.sigInfo) { add('SIG', q.sig); add('SIG_INFO', q.sigInfo); }
  const mias = esActivacion(log) ? log.referencias : undefined;
  add('MY_POTA_REF', mias?.pota);
  add('MY_SOTA_REF', mias?.sota);
  add('MY_WWFF_REF', mias?.wwff);
  add('MY_IOTA', mias?.iota);
  // Solo cabe un diploma en MY_SIG: el elegido al exportar o, si no, el primero.
  const sigs = diplomasSig(log);
  const sig = sigs.find((p) => definicion(p.programa).clave === log.sigAdif) ?? sigs[0];
  if (sig) { add('MY_SIG', sig.nombre); add('MY_SIG_INFO', sig.referencia); }
  const serie = log.intercambio === 'rst-serie';
  for (const [valor, campo, campoTexto] of [[q.intercambioEnv, 'STX', 'STX_STRING'], [q.intercambioRec, 'SRX', 'SRX_STRING']] as const) {
    if (!valor) continue;
    if (serie && /^\d+$/.test(valor)) add(campo, valor); else add(campoTexto, valor);
  }
  add('COMMENT', q.notas);
  const dia = (iso?: string) => iso && iso.slice(0, 10).replaceAll('-', '');
  if (q.lotw?.subido) { add('LOTW_QSL_SENT', 'Y'); add('LOTW_QSLSDATE', dia(q.lotw.subido)); }
  if (q.lotw?.confirmado) { add('LOTW_QSL_RCVD', 'Y'); add('LOTW_QSLRDATE', dia(q.lotw.confirmado)); }
  if (q.qrz?.subido) { add('QRZCOM_QSO_UPLOAD_STATUS', 'Y'); add('QRZCOM_QSO_UPLOAD_DATE', dia(q.qrz.subido)); }
  add('APP_QRZLOG_LOGID', q.qrz?.logid);
  if (q.qrz?.confirmado) { add('APP_QRZLOG_STATUS', 'C'); add('APP_QRZLOG_QSLDATE', dia(q.qrz.confirmado)); }
  if (submodoPropio) add('APP_CHIRPTENNA_SUBMODE', submodo);
  if (q.repetido) add('APP_CHIRPTENNA_DUPE', 'Y');
  const usados = new Set(c.map(([k]) => k));
  for (const [k, v] of Object.entries(q.camposExtra ?? {})) {
    const K = k.toUpperCase();
    if (!usados.has(K)) add(K, v);
  }
  return c;
}

function vivos(qsos: readonly Qso[]): Qso[] {
  return qsos.filter((q) => !q.borrado).sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc));
}

function marcaTiempo(ahora: Date): string {
  const i = ahora.toISOString();
  return `${fechaAdif(i)} ${i.slice(11, 13)}${i.slice(14, 16)}${i.slice(17, 19)}`;
}

// ---------- exportar .adi ----------

function etiqueta(nombre: string, valor: string): string {
  const v = aAscii(valor);
  return `<${nombre}:${v.length}>${v}`;
}

export function exportarAdi(log: Log, perfil: Perfil, qsos: readonly Qso[], ahora = new Date()): string {
  const out: string[] = [];
  out.push(t('Exportado con {0} {1}', PROGRAMA, VERSION));
  out.push([etiqueta('ADIF_VER', ADIF_VER), etiqueta('PROGRAMID', PROGRAMA), etiqueta('PROGRAMVERSION', VERSION)].join(' '));
  out.push(etiqueta('CREATED_TIMESTAMP', marcaTiempo(ahora)));
  out.push('<EOH>', '');
  for (const q of vivos(qsos)) {
    out.push(camposQso(q, log, perfil).map(([k, v]) => etiqueta(k, v)).join(' ') + ' <EOR>');
  }
  return out.join('\r\n') + '\r\n';
}

// ---------- exportar .adx ----------

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Campos con versión internacional en ADX: el normal va en ASCII y el _INTL con el texto completo. */
const INTL: Record<string, string> = { COMMENT: 'COMMENT_INTL', COUNTRY: 'COUNTRY_INTL', NOTES: 'NOTES_INTL', NAME: 'NAME_INTL', QTH: 'QTH_INTL' };

export function exportarAdx(log: Log, perfil: Perfil, qsos: readonly Qso[], ahora = new Date()): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<ADX>', '  <HEADER>'];
  out.push(`    <ADIF_VER>${ADIF_VER}</ADIF_VER>`, `    <PROGRAMID>${xml(PROGRAMA)}</PROGRAMID>`, `    <PROGRAMVERSION>${xml(VERSION)}</PROGRAMVERSION>`);
  out.push(`    <CREATED_TIMESTAMP>${marcaTiempo(ahora)}</CREATED_TIMESTAMP>`, '  </HEADER>', '  <RECORDS>');
  for (const q of vivos(qsos)) {
    out.push('    <RECORD>');
    for (const [k, v] of camposQso(q, log, perfil)) {
      const app = k.match(/^APP_([^_]+)_(.+)$/);
      if (app) {
        out.push(`      <APP PROGRAMID="${xml(app[1])}" FIELDNAME="${xml(app[2])}" TYPE="S">${xml(v)}</APP>`);
      } else if (INTL[k] && !esAscii(v)) {
        out.push(`      <${k}>${xml(aAscii(v))}</${k}>`, `      <${INTL[k]}>${xml(v)}</${INTL[k]}>`);
      } else {
        out.push(`      <${k}>${xml(v)}</${k}>`);
      }
    }
    out.push('    </RECORD>');
  }
  out.push('  </RECORDS>', '</ADX>');
  return out.join('\r\n') + '\r\n';
}

// ---------- leer ADIF ----------

export type Registro = Record<string, string>;
export interface ArchivoAdif { cabecera: Registro; registros: Registro[] }

/** Lee un .adi. Las longitudes se cuentan en caracteres; los nombres de campo se pasan a mayúsculas. */
export function leerAdi(texto: string): ArchivoAdif {
  const cabecera: Registro = {};
  const registros: Registro[] = [];
  let actual: Registro = {};
  let enCabecera = !texto.trimStart().startsWith('<');
  let i = 0;
  while (i < texto.length) {
    const lt = texto.indexOf('<', i);
    if (lt < 0) break;
    const gt = texto.indexOf('>', lt);
    if (gt < 0) break;
    const partes = texto.slice(lt + 1, gt).split(':');
    const nombre = partes[0].trim().toUpperCase();
    i = gt + 1;
    if (nombre === 'EOH') { enCabecera = false; actual = {}; continue; }
    if (nombre === 'EOR') {
      if (Object.keys(actual).length) registros.push(actual);
      actual = {};
      continue;
    }
    if (partes.length < 2) continue; // etiqueta sin longitud: se ignora
    const largo = Number(partes[1]);
    if (!Number.isInteger(largo) || largo < 0) continue;
    const valor = texto.slice(i, i + largo);
    i += largo;
    (enCabecera ? cabecera : actual)[nombre] = valor;
  }
  return { cabecera, registros };
}

function desescapar(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** Lee un .adx (XML). Sin dependencias: ADX es un XML plano de dos niveles. */
export function leerAdx(texto: string): ArchivoAdif {
  const leerBloque = (bloque: string): Registro => {
    const r: Registro = {};
    const re = /<APP\s+([^>]*)>([\s\S]*?)<\/APP>|<([A-Za-z0-9_]+)(?:\s[^>]*)?>([\s\S]*?)<\/\3>/g;
    for (const m of bloque.matchAll(re)) {
      if (m[1] !== undefined) {
        const prog = m[1].match(/PROGRAMID="([^"]*)"/i)?.[1];
        const campo = m[1].match(/FIELDNAME="([^"]*)"/i)?.[1];
        if (prog && campo) r[`APP_${prog}_${campo}`.toUpperCase()] = desescapar(m[2]);
      } else if (m[3] !== undefined) {
        r[m[3].toUpperCase()] = desescapar(m[4]);
      }
    }
    return r;
  };
  const cab = texto.match(/<HEADER>([\s\S]*?)<\/HEADER>/i);
  const registros = [...texto.matchAll(/<RECORD>([\s\S]*?)<\/RECORD>/gi)].map((m) => leerBloque(m[1]));
  return { cabecera: cab ? leerBloque(cab[1]) : {}, registros };
}

/** Lee .adi o .adx según el contenido. */
export function leerAdif(texto: string): ArchivoAdif {
  const t = texto.replace(/^﻿/, '');
  return /^\s*<\?xml|<ADX>/i.test(t.slice(0, 500)) ? leerAdx(t) : leerAdi(t);
}

// ---------- registro ADIF → QSO ----------

/** Campos que el núcleo convierte a campos propios; el resto va a camposExtra. */
const PROPIOS = new Set([
  'CALL', 'QSO_DATE', 'TIME_ON', 'BAND', 'FREQ', 'MODE', 'SUBMODE', 'RST_SENT', 'RST_RCVD',
  'STX', 'SRX', 'STX_STRING', 'SRX_STRING', 'DXCC', 'COUNTRY', 'COUNTRY_INTL', 'CQZ',
  'COMMENT', 'COMMENT_INTL', 'APP_CHIRPTENNA_DUPE', 'APP_CHIRPTENNA_SUBMODE',
  'GRIDSQUARE', 'POTA_REF', 'SOTA_REF', 'WWFF_REF', 'IOTA',
]);

export interface Conversion {
  qso?: Qso;
  errores: string[];
  correcciones: string[];
  stationCallsign?: string;
}

export function registroAQso(r: Registro, logId: string, tabla?: TablaCty, especiales?: DatosEspeciales): Conversion {
  const errores: string[] = [];
  const correcciones: string[] = [];
  const call = r.CALL?.trim().toUpperCase();
  if (!call) errores.push(t('Falta CALL'));
  const d = r.QSO_DATE?.trim() ?? '';
  const fecha = /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
  if (!d) errores.push(t('Falta QSO_DATE'));
  else if (!fechaValida(fecha)) errores.push(t('Fecha que no existe: {0}', d));
  const h = r.TIME_ON?.trim() ?? '';
  let hora = '';
  if (!h) errores.push(t('Falta TIME_ON'));
  else if (/^\d{4}(\d{2})?$/.test(h) && Number(h.slice(0, 2)) < 24 && Number(h.slice(2, 4)) < 60 && Number(h.slice(4, 6) || 0) < 60) {
    hora = `${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4, 6) || '00'}`;
  } else errores.push(t('Hora no válida: {0}', h));
  const freq = r.FREQ ? Number(r.FREQ) : undefined;
  let banda = r.BAND?.trim().toLowerCase();
  if (!banda && freq !== undefined) {
    const b = bandaDeFrecuencia(freq);
    if (b) { banda = b; correcciones.push(t('Banda {0} sacada de la frecuencia', b)); }
  }
  if (!banda) errores.push(t('Falta BAND y no hay FREQ para deducirla'));
  if (!r.MODE?.trim()) errores.push(t('Falta MODE'));
  const stationCallsign = r.STATION_CALLSIGN?.trim().toUpperCase() || undefined;
  if (errores.length) return { errores, correcciones, stationCallsign };

  const { modo, submodo } = normalizarModo(r.MODE, r.SUBMODE || r.APP_CHIRPTENNA_SUBMODE);
  const qso: Qso = {
    id: crypto.randomUUID(), logId,
    indicativo: call as string,
    inicioUtc: `${fecha}T${hora}Z`,
    banda: banda as string, modo,
    rstEnv: r.RST_SENT?.trim() ?? '', rstRec: r.RST_RCVD?.trim() ?? '',
    origen: 'importado',
  };
  if (submodo) qso.submodo = submodo;
  if (freq !== undefined && Number.isFinite(freq)) qso.frecuenciaMhz = freq;
  const env = r.STX_STRING ?? r.STX;
  const rec = r.SRX_STRING ?? r.SRX;
  if (env) qso.intercambioEnv = env.trim();
  if (rec) qso.intercambioRec = rec.trim();
  const notas = r.COMMENT_INTL ?? r.COMMENT;
  if (notas) qso.notas = notas;
  if (r.APP_CHIRPTENNA_DUPE?.toUpperCase() === 'Y') qso.repetido = true;
  const loc = r.GRIDSQUARE && normalizarLocator(r.GRIDSQUARE);
  if (loc) qso.locator = loc;
  if (r.POTA_REF?.trim()) qso.refPota = r.POTA_REF.trim().toUpperCase();
  if (r.SOTA_REF?.trim()) qso.refSota = r.SOTA_REF.trim().toUpperCase();
  if (r.WWFF_REF?.trim()) qso.refWwff = r.WWFF_REF.trim().toUpperCase();
  if (r.IOTA?.trim()) qso.refIota = r.IOTA.trim().toUpperCase();
  const sig = (r.SIG_INTL ?? r.SIG)?.trim(), sigInfo = (r.SIG_INFO_INTL ?? r.SIG_INFO)?.trim();
  if (sig && sigInfo) { qso.sig = sig.toUpperCase(); qso.sigInfo = sigInfo.toUpperCase(); }
  const fecha8 = (v?: string) => (v && /^\d{8}$/.test(v.trim()) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : undefined);
  const si = (v?: string) => v?.trim().toUpperCase() === 'Y';
  // Sin fecha se apunta la del QSO: se sabe que está subido o confirmado, no cuándo.
  const lotw = { subido: si(r.LOTW_QSL_SENT) ? fecha8(r.LOTW_QSLSDATE) ?? fecha : undefined, confirmado: si(r.LOTW_QSL_RCVD) ? fecha8(r.LOTW_QSLRDATE) ?? fecha : undefined };
  if (lotw.subido || lotw.confirmado) qso.lotw = limpio(lotw);
  // Solo se quitan de los campos extra los que se han leído: un LOTW_QSL_SENT=R (pedido) se conserva.
  const leidos = new Set<string>();
  if (qso.sig) for (const k of ['SIG', 'SIG_INFO', 'SIG_INTL', 'SIG_INFO_INTL']) leidos.add(k);
  if (lotw.subido) leidos.add('LOTW_QSL_SENT').add('LOTW_QSLSDATE');
  if (lotw.confirmado) leidos.add('LOTW_QSL_RCVD').add('LOTW_QSLRDATE');
  const qrz = {
    subido: si(r.QRZCOM_QSO_UPLOAD_STATUS) || r.APP_QRZLOG_LOGID ? fecha8(r.QRZCOM_QSO_UPLOAD_DATE) ?? fecha : undefined,
    logid: r.APP_QRZLOG_LOGID?.trim() || undefined,
    confirmado: r.APP_QRZLOG_STATUS?.trim().toUpperCase() === 'C' ? fecha8(r.APP_QRZLOG_QSLDATE) ?? fecha : undefined,
  };
  if (qrz.subido || qrz.confirmado) qso.qrz = limpio(qrz);
  if (qrz.subido) leidos.add('QRZCOM_QSO_UPLOAD_STATUS').add('QRZCOM_QSO_UPLOAD_DATE').add('APP_QRZLOG_LOGID');
  if (qrz.confirmado) leidos.add('APP_QRZLOG_STATUS').add('APP_QRZLOG_QSLDATE');
  if (r.DXCC) {
    qso.dxcc = Number(r.DXCC);
    if (r.COUNTRY_INTL ?? r.COUNTRY) qso.pais = r.COUNTRY_INTL ?? r.COUNTRY;
    if (r.CQZ) qso.zonaCq = Number(r.CQZ);
  } else if (tabla) {
    const res = resolverDxcc(tabla, qso.indicativo, especiales);
    if (res) {
      if (res.entidad.dxcc) qso.dxcc = res.entidad.dxcc;
      qso.pais = res.entidad.nombre;
      qso.zonaCq = res.cq;
      correcciones.push(t('País calculado: {0}', res.entidad.nombre));
    }
  }
  const extra: Record<string, string> = {};
  for (const [k, v] of Object.entries(r)) if (!PROPIOS.has(k) && !leidos.has(k)) extra[k] = v;
  // Un locator mal escrito no se pierde: vuelve a salir tal cual al exportar.
  if (r.GRIDSQUARE && !loc) extra.GRIDSQUARE = r.GRIDSQUARE;
  if (Object.keys(extra).length) qso.camposExtra = extra;
  return { qso, errores, correcciones, stationCallsign };
}

/** Quita las claves sin valor. */
function limpio<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

// ---------- análisis de importación ----------

export interface AnalisisImportacion {
  nuevos: { qso: Qso; correcciones: string[] }[];
  yaEstaban: { qso: Qso; existente: Qso }[];
  errores: { numero: number; motivos: string[]; registro: Registro }[];
  /** STATION_CALLSIGN del archivo que no coinciden con el del log de destino. */
  otrasEstaciones: string[];
}

const DOS_MINUTOS = 2 * 60 * 1000;

/** Mismo MODE; el submodo solo cuenta si los dos lo traen (SSB = SSB/USB, pero MFSK/FT4 ≠ MFSK/JS8). */
function mismoModo(a: Qso, b: Qso): boolean {
  if (a.modo.toUpperCase() !== b.modo.toUpperCase()) return false;
  return !a.submodo || !b.submodo || a.submodo.toUpperCase() === b.submodo.toUpperCase();
}

/**
 * Clasifica los QSOs de un archivo antes de importarlos: nuevos (con sus correcciones), ya
 * estaban (mismo indicativo, banda y modo con menos de 2 minutos de diferencia) y errores.
 */
export function analizarImportacion(
  archivo: ArchivoAdif, destino: { log: Log; qsos: readonly Qso[] },
  tabla?: TablaCty, especiales?: DatosEspeciales,
): AnalisisImportacion {
  const a: AnalisisImportacion = { nuevos: [], yaEstaban: [], errores: [], otrasEstaciones: [] };
  const otras = new Set<string>();
  const existentes = destino.qsos.filter((q) => !q.borrado);
  const aceptados: Qso[] = [];
  archivo.registros.forEach((r, i) => {
    const c = registroAQso(r, destino.log.id, tabla, especiales);
    if (c.stationCallsign && c.stationCallsign !== destino.log.indicativoEstacion.toUpperCase()) otras.add(c.stationCallsign);
    if (!c.qso) { a.errores.push({ numero: i + 1, motivos: c.errores, registro: r }); return; }
    const q = c.qso;
    const t = Date.parse(q.inicioUtc);
    const igual = [...existentes, ...aceptados].find((e) =>
      e.indicativo.toUpperCase() === q.indicativo && e.banda === q.banda &&
      mismoModo(e, q) && Math.abs(Date.parse(e.inicioUtc) - t) < DOS_MINUTOS);
    if (igual) { a.yaEstaban.push({ qso: q, existente: igual }); return; }
    aceptados.push(q);
    a.nuevos.push({ qso: q, correcciones: c.correcciones });
  });
  a.otrasEstaciones = [...otras];
  return a;
}
