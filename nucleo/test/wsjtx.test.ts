// Chirptenna Log — pruebas de la recepción de WSJT-X.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Los paquetes se montan aquí a mano con el formato documentado en NetworkMessage.hpp.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPaqueteWsjtx, recibirWsjtx } from '../src/wsjtx.ts';
import type { Log } from '../src/tipos.ts';
import { logConcurso, logDiario, tablaCsv } from './ayuda.ts';

const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const texto = (s: string) => Buffer.concat([u32(Buffer.byteLength(s)), Buffer.from(s)]);
const paquete = (tipo: number, ...datos: Buffer[]) =>
  new Uint8Array(Buffer.concat([u32(0xadbccbda), u32(2), u32(tipo), texto('WSJT-X'), ...datos]));

const CAMPOS = '<call:6>DL1ABC <gridsquare:4>JO62 <mode:4>MFSK <submode:3>FT4 <rst_sent:3>-07 <rst_rcvd:3>-12 ' +
  '<qso_date:8>20261220 <time_on:6>101530 <qso_date_off:8>20261220 <time_off:6>101630 <band:3>20m <freq:9>14.081500 ' +
  '<station_callsign:6>EA5XXX <my_gridsquare:6>IM98xx <EOR>';
const ADIF = '\n<adif_ver:5>3.1.0\n<programid:6>WSJT-X\n<EOH>\n' + CAMPOS;

test('WSJT-X: latido, estado, cierre y QSO', () => {
  assert.deepEqual(leerPaqueteWsjtx(paquete(0, u32(3))), { tipo: 'latido', programa: 'WSJT-X' });
  assert.deepEqual(leerPaqueteWsjtx(paquete(6)), { tipo: 'cierre', programa: 'WSJT-X' });
  assert.deepEqual(leerPaqueteWsjtx(paquete(1, u32(0), u32(14074000), texto('FT8'))),
    { tipo: 'estado', programa: 'WSJT-X', frecuenciaMhz: 14.074, modo: 'FT8' });
  assert.deepEqual(leerPaqueteWsjtx(paquete(12, texto(ADIF))), { tipo: 'qso', programa: 'WSJT-X', adif: ADIF });
});

test('WSJT-X: frecuencias de más de 4,29 GHz (64 bits)', () => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(10368200000n);
  const p = leerPaqueteWsjtx(paquete(1, b, texto('Q65')));
  assert.equal(p?.tipo === 'estado' && p.frecuenciaMhz, 10368.2);
});

test('WSJT-X: el tipo 5, lo ajeno y lo cortado se ignoran', () => {
  assert.equal(leerPaqueteWsjtx(paquete(5)), null);
  assert.equal(leerPaqueteWsjtx(new Uint8Array()), null);
  assert.equal(leerPaqueteWsjtx(new TextEncoder().encode('hola, no soy WSJT-X')), null);
  const entero = paquete(12, texto(ADIF));
  for (const n of [4, 11, 12, 14, 20, entero.length - 1]) assert.equal(leerPaqueteWsjtx(entero.slice(0, n)), null, `${n} bytes`);
  // Un nombre de programa nulo (0xffffffff) es válido en Qt.
  const sinNombre = new Uint8Array(Buffer.concat([u32(0xadbccbda), u32(2), u32(0), u32(0xffffffff)]));
  assert.deepEqual(leerPaqueteWsjtx(sinNombre), { tipo: 'latido', programa: '' });
});

test('WSJT-X: ADIF suelto del servidor UDP secundario, con o sin cabecera', () => {
  for (const adif of [ADIF, CAMPOS]) {
    const p = leerPaqueteWsjtx(new TextEncoder().encode(adif));
    assert.ok(p?.tipo === 'qso');
    assert.equal(recibirWsjtx(p.adif, { log: logDiario, qsos: [] }).nuevos.length, 1);
  }
});

test('WSJT-X: el QSO entra con país y no se repite si llega dos veces', () => {
  const r = recibirWsjtx(ADIF, { log: logDiario, qsos: [] }, tablaCsv());
  assert.equal(r.nuevos.length, 1);
  const q = r.nuevos[0];
  assert.deepEqual([q.indicativo, q.banda, q.modo, q.submodo, q.rstEnv, q.rstRec, q.inicioUtc, q.locator, q.dxcc, q.frecuenciaMhz],
    ['DL1ABC', '20m', 'MFSK', 'FT4', '-07', '-12', '2026-12-20T10:15:30Z', 'JO62', 230, 14.0815]);
  assert.equal(r.otraEstacion, undefined);
  const otra = recibirWsjtx(ADIF, { log: logDiario, qsos: r.nuevos }, tablaCsv());
  assert.deepEqual([otra.nuevos.length, otra.yaEstaban.length], [0, 1]);
});

test('WSJT-X: en un concurso el repetido se guarda marcado aunque la regla sea bloquear', () => {
  const log: Log = { ...logConcurso, reglaRepetidos: { banda: true, modo: 'exacto', dia: 'no', accion: 'bloquear' } };
  const primero = recibirWsjtx(ADIF, { log, qsos: [] }).nuevos;
  assert.equal(primero[0].repetido, undefined);
  const r = recibirWsjtx(ADIF.replace('101530', '141530'), { log, qsos: primero });
  assert.equal(r.nuevos[0].repetido, true);
  assert.equal(r.otraEstacion, 'EA5XXX');
});

test('WSJT-X: un ADIF incompleto da el motivo', () => {
  const r = recibirWsjtx('<call:6>DL1ABC <EOR>', { log: logDiario, qsos: [] });
  assert.equal(r.nuevos.length, 0);
  assert.ok(r.errores.length > 0);
});
