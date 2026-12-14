// Chirptenna Log — pruebas de LoTW, QRZ Logbook y confirmaciones.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Los informes de prueba están escritos a mano con el formato documentado por LoTW y QRZ.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cruzarConfirmaciones, fuenteDe, paisesConfirmados } from '../src/confirmaciones.ts';
import { argumentosTqsl, leerSalidaTqsl, urlInformeLotw, leerInformeLotw, qsosParaLotw } from '../src/lotw.ts';
import { cuerpoQrz, leerRespuestaQrz, resultadoSubida, adifParaQrz, opcionConfirmados, AGENTE_QRZ } from '../src/qrz.ts';
import { exportarAdi, leerAdi, registroAQso } from '../src/adif.ts';
import { perfil, logDiario } from './ayuda.ts';
import type { Qso } from '../src/tipos.ts';

const q = (id: string, indicativo: string, inicioUtc: string, banda: string, modo: string, extra: Partial<Qso> = {}): Qso =>
  ({ id, logId: 'log-diario', indicativo, inicioUtc, banda, modo, rstEnv: '59', rstRec: '59', origen: 'tecleado', dxcc: 230, ...extra });

const qsos = [
  q('a', 'DL1ABC', '2026-11-01T10:00:00Z', '20m', 'SSB'),
  q('b', 'DL1ABC', '2026-11-01T10:20:00Z', '20m', 'CW'),
  q('c', 'G4XYZ', '2026-11-02T18:00:00Z', '40m', 'FT8', { dxcc: 223 }),
  q('d', 'EA1AAA', '2026-11-03T09:00:00Z', '40m', 'SSB', { dxcc: 281, lotw: { subido: '2026-11-04', confirmado: '2026-11-05' } }),
];

const informe = [
  'ARRL Logbook of the World Status Report',
  '<PROGRAMID:4>LoTW <APP_LoTW_LASTQSL:19>2026-12-01 10:22:33 <APP_LoTW_NUMREC:1>4 <eoh>',
  // CW con 3 minutos de diferencia: va al QSO de CW, no al de SSB que está más cerca de las 10:00.
  '<CALL:6>DL1ABC <BAND:3>20M <MODE:2>CW <QSO_DATE:8>20261101 <TIME_ON:6>102300 <QSL_RCVD:1>Y <QSLRDATE:8>20261130 <APP_LoTW_RXQSO:19>2026-11-02 08:00:00 <eor>',
  '<CALL:5>G4XYZ <BAND:3>40M <MODE:4>MFSK <QSO_DATE:8>20261102 <TIME_ON:4>1800 <QSL_RCVD:1>N <APP_LoTW_RXQSO:19>2026-11-03 07:00:00 <eor>',
  '<CALL:6>EA1AAA <BAND:3>40M <MODE:3>SSB <QSO_DATE:8>20261103 <TIME_ON:4>0900 <QSL_RCVD:1>Y <QSLRDATE:8>20261105 <eor>',
  '<CALL:5>K1ABC <BAND:3>20M <MODE:3>SSB <QSO_DATE:8>20261101 <TIME_ON:4>1100 <QSL_RCVD:1>Y <QSLRDATE:8>20261130 <eor>',
  '<APP_LoTW_EOF>',
].join('\n');

test('LoTW: el informe confirma, marca subidos y deja fuera lo que no es de este log', () => {
  const l = leerInformeLotw(informe);
  assert.ok(l.ok);
  const archivo = (l as { archivo: ReturnType<typeof leerAdi> }).archivo;
  assert.equal(fuenteDe(archivo), 'lotw');
  const c = cruzarConfirmaciones(archivo, qsos, 'lotw', '2026-12-14');
  assert.equal(c.ultimaQsl, '2026-12-01 10:22:33');
  assert.equal(c.total, 4);
  assert.deepEqual(c.cambios.map((x) => [x.antes.id, x.confirma, x.despues.lotw]), [
    ['b', true, { subido: '2026-11-02', confirmado: '2026-11-30' }],
    ['c', false, { subido: '2026-11-03' }],
  ]);
  assert.equal(c.yaConfirmados, 1);
  assert.deepEqual(c.sinPareja.map((r) => r.CALL), ['K1ABC']);
  // Los QSOs originales no se tocan.
  assert.equal(qsos[1].lotw, undefined);
});

test('LoTW: página de error en vez de informe, URL y TQSL', () => {
  const e = leerInformeLotw('<html><body>Username/password incorrect</body></html>');
  assert.ok(!e.ok);
  assert.match((e as { error: string }).error, /usuario y la contraseña.*Username\/password incorrect/);
  const u = new URL(urlInformeLotw({ usuario: 'ea5xxx', contrasena: 'a&b c', desde: '2026-12-01 10:22:33' }));
  assert.equal(u.searchParams.get('password'), 'a&b c');
  assert.equal(u.searchParams.get('qso_qslsince'), '2026-12-01 10:22:33');
  assert.equal(u.searchParams.get('qso_query'), '1');
  assert.deepEqual(argumentosTqsl({ archivo: 'C:\\t\\log.adi', ubicacion: 'Casa' }), ['-d', '-u', '-a', 'compliant', '-x', '-l', 'Casa', 'C:\\t\\log.adi']);
  assert.deepEqual(leerSalidaTqsl('algo\n10:22:01 AM Final Status: Success (0)\n'), { codigo: 0, ok: true, texto: 'Firmado y subido a LoTW.' });
  assert.equal(leerSalidaTqsl('10:22:01 AM Final Status: No QSOs were uploaded (8)').ok, true);
  assert.equal(leerSalidaTqsl('10:22:01 AM Final Status: Upload rejected (2)').ok, false);
  assert.equal(leerSalidaTqsl('nada').codigo, null);
  assert.deepEqual(qsosParaLotw([...qsos, q('e', 'X', '2026-11-04T00:00:00Z', '20m', 'CW', { repetido: true })]).map((x) => x.id), ['a', 'b', 'c']);
});

test('QRZ: petición, respuestas y confirmados', () => {
  const cuerpo = new URLSearchParams(cuerpoQrz(' ABCD-0A0B ', 'INSERT', { adif: '<call:4>XX1X<eor>' }));
  assert.equal(cuerpo.get('KEY'), 'ABCD-0A0B');
  assert.equal(cuerpo.get('ACTION'), 'INSERT');
  assert.equal(cuerpo.get('ADIF'), '<call:4>XX1X<eor>');
  assert.match(AGENTE_QRZ, /^ChirptennaLog\/\S+$/);
  assert.deepEqual(resultadoSubida(leerRespuestaQrz('RESULT=OK&LOGID=130877825&COUNT=1')), { estado: 'subido', logid: '130877825' });
  assert.equal(resultadoSubida(leerRespuestaQrz('RESULT=FAIL&REASON=Unable to add QSO to database: duplicate&EXTENDED=')).estado, 'ya-estaba');
  assert.equal(resultadoSubida(leerRespuestaQrz('RESULT=AUTH&REASON=insufficient privileges')).estado, 'sin-permiso');
  assert.equal(resultadoSubida(leerRespuestaQrz('RESULT=FAIL&REASON=invalid api key ABCD')).estado, 'sin-permiso');
  assert.equal(opcionConfirmados(), 'STATUS:CONFIRMED,MAX:250,AFTERLOGID:0');
  const adif = adifParaQrz(qsos[0], logDiario, perfil);
  assert.match(adif, /^<CALL:6>DL1ABC/);
  assert.doesNotMatch(adif, /EOH|ADIF_VER/);

  const fetch = leerRespuestaQrz('RESULT=OK&COUNT=1&ADIF=&lt;call:6&gt;DL1ABC&lt;band:3&gt;20m&lt;mode:3&gt;SSB&lt;qso_date:8&gt;20261101&lt;time_on:4&gt;1001&lt;app_qrzlog_logid:9&gt;123456789&lt;app_qrzlog_status:1&gt;C&lt;app_qrzlog_qsldate:8&gt;20261201&lt;eor&gt;');
  assert.equal(fetch.COUNT, '1');
  const archivo = leerAdi(fetch.ADIF);
  assert.equal(fuenteDe(archivo), 'qrz');
  const c = cruzarConfirmaciones(archivo, qsos, 'qrz', '2026-12-14');
  assert.deepEqual(c.cambios.map((x) => [x.antes.id, x.despues.qrz]), [['a', { subido: '2026-12-14', logid: '123456789', confirmado: '2026-12-01' }]]);
});

test('ADIF: el estado de LoTW y QRZ sale y vuelve a entrar', () => {
  const con: Qso = { ...qsos[0], lotw: { subido: '2026-11-02', confirmado: '2026-11-30' }, qrz: { subido: '2026-11-02', logid: '42' } };
  const texto = exportarAdi(logDiario, perfil, [con]);
  for (const campo of ['<LOTW_QSL_SENT:1>Y', '<LOTW_QSLSDATE:8>20261102', '<LOTW_QSL_RCVD:1>Y', '<LOTW_QSLRDATE:8>20261130', '<QRZCOM_QSO_UPLOAD_STATUS:1>Y', '<APP_QRZLOG_LOGID:2>42']) assert.ok(texto.includes(campo), campo);
  const vuelta = registroAQso(leerAdi(texto).registros[0], 'x').qso!;
  assert.deepEqual(vuelta.lotw, con.lotw);
  assert.deepEqual(vuelta.qrz, { subido: '2026-11-02', logid: '42' });
  assert.deepEqual(Object.keys(vuelta.camposExtra ?? {}).filter((k) => /LOTW|QRZ/.test(k)), []);
  // Un estado que no es «Y» se conserva tal cual.
  const pedido = registroAQso(leerAdi('<CALL:4>XX1X <QSO_DATE:8>20261101 <TIME_ON:4>1000 <BAND:3>20m <MODE:2>CW <LOTW_QSL_SENT:1>R <eor>').registros[0], 'x').qso!;
  assert.equal(pedido.lotw, undefined);
  assert.equal(pedido.camposExtra?.LOTW_QSL_SENT, 'R');
  assert.deepEqual(paisesConfirmados(qsos), { trabajados: 3, confirmados: 1 });
});
