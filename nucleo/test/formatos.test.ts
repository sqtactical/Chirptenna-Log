import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportarAdi, exportarAdx, leerAdif, leerAdi, registroAQso, analizarImportacion, aAscii, formatoFrecuencia } from '../src/adif.ts';
import { exportarCabrillo, frecuenciaCabrillo, categoriaModo } from '../src/cabrillo.ts';
import { exportarCsv } from '../src/csv.ts';
import { VERSION } from '../src/version.ts';
import { qso, perfil, logConcurso, logDiario, tablaCsv, especiales } from './ayuda.ts';

const AHORA = new Date('2026-09-14T18:03:00Z');
const qsos = [
  qso({ indicativo: 'DL1ABC', inicioUtc: '2026-09-12T17:14:00Z', frecuenciaMhz: 7.15, submodo: 'USB', dxcc: 230, pais: 'Fed. Rep. of Germany', zonaCq: 14, notas: 'Club EB5RCA, saludos a Peñas de San Pedro' }),
  qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T16:48:00Z', frecuenciaMhz: 7.025, modo: 'CW', rstEnv: '599', rstRec: '579', dxcc: 281, pais: 'España' }),
  qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T18:00:00Z', frecuenciaMhz: 7.026, modo: 'CW', rstEnv: '599', rstRec: '599', repetido: true }),
  qso({ indicativo: 'F5XYZ', inicioUtc: '2026-09-12T19:00:00Z', banda: '20m', modo: 'MFSK', submodo: 'FT4', rstEnv: '-10', rstRec: '-12', camposExtra: { APP_WSJTX_X: 'algo', GRIDSQUARE: 'JN18' } }),
  qso({ indicativo: 'G0AAA', inicioUtc: '2026-09-12T19:30:00Z', borrado: '2026-09-12T19:31:00Z' }),
];

test('ADIF .adi: cabecera, longitudes, ASCII y orden', () => {
  const adi = exportarAdi(logConcurso, perfil, qsos, AHORA);
  const lineas = adi.split('\r\n');
  assert.equal(lineas[0], `Exportado con Chirptenna Log ${VERSION}`);
  assert.equal(lineas[1], `<ADIF_VER:5>3.1.8 <PROGRAMID:14>Chirptenna Log <PROGRAMVERSION:${VERSION.length}>${VERSION}`);
  assert.equal(lineas[2], '<CREATED_TIMESTAMP:15>20260914 180300');
  assert.ok(/^[\x00-\x7f]*$/.test(adi), 'solo ASCII');
  assert.match(adi, /<CALL:6>EA1AAA <QSO_DATE:8>20260912 <TIME_ON:4>1648 <BAND:3>40m <FREQ:5>7.025 <MODE:2>CW/);
  assert.match(adi, /<FREQ:5>7.150 <MODE:3>SSB <SUBMODE:3>USB/);
  assert.match(adi, /<STATION_CALLSIGN:6>AM5FAB <OPERATOR:6>EA5XXX <MY_GRIDSQUARE:4>IM98/);
  assert.match(adi, /<COUNTRY:6>Espana/);
  assert.match(adi, /<COMMENT:41>Club EB5RCA, saludos a Penas de San Pedro/);
  assert.match(adi, /<APP_CHIRPTENNA_DUPE:1>Y <EOR>/);
  assert.match(adi, /<MODE:4>MFSK <SUBMODE:3>FT4/);
  assert.match(adi, /<APP_WSJTX_X:4>algo <GRIDSQUARE:4>JN18 <EOR>/);
  assert.ok(!adi.includes('G0AAA'), 'los borrados no salen');
  assert.equal((adi.match(/<EOR>/g) ?? []).length, 4);
  // Todas las longitudes declaradas coinciden con el valor.
  for (const m of adi.matchAll(/<([A-Z_]+):(\d+)>([^<]*)/g)) assert.equal(m[3].trimEnd().length <= Number(m[2]) && m[3].slice(0, Number(m[2])).length, Number(m[2]), m[1]);
});

test('ADIF: exportar y volver a leer da los mismos QSOs', () => {
  const leidos = leerAdif(exportarAdi(logConcurso, perfil, qsos, AHORA));
  assert.equal(leidos.cabecera.ADIF_VER, '3.1.8');
  assert.equal(leidos.registros.length, 4);
  const vuelta = leidos.registros.map((r) => registroAQso(r, 'x').qso!);
  assert.deepEqual(vuelta.map((q) => q.indicativo), ['EA1AAA', 'DL1ABC', 'EA1AAA', 'F5XYZ']);
  assert.equal(vuelta[1].frecuenciaMhz, 7.15);
  assert.equal(vuelta[1].submodo, 'USB');
  assert.equal(vuelta[2].repetido, true);
  assert.equal(vuelta[3].submodo, 'FT4');
  assert.equal(vuelta[3].camposExtra?.APP_WSJTX_X, 'algo');
  assert.equal(vuelta[0].inicioUtc, '2026-09-12T16:48:00Z');
});

test('ADX: XML UTF-8 con campos internacionales', () => {
  const adx = exportarAdx(logConcurso, perfil, qsos, AHORA);
  assert.match(adx, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(adx, /<COMMENT>Club EB5RCA, saludos a Penas de San Pedro<\/COMMENT>/);
  assert.match(adx, /<COMMENT_INTL>Club EB5RCA, saludos a Peñas de San Pedro<\/COMMENT_INTL>/);
  assert.match(adx, /<COUNTRY_INTL>España<\/COUNTRY_INTL>/);
  assert.match(adx, /<APP PROGRAMID="CHIRPTENNA" FIELDNAME="DUPE" TYPE="S">Y<\/APP>/);
  const leido = leerAdif(adx);
  assert.equal(leido.registros.length, 4);
  const q = registroAQso(leido.registros[1], 'x').qso!;
  assert.equal(q.notas, 'Club EB5RCA, saludos a Peñas de San Pedro');
  assert.equal(registroAQso(leido.registros[2], 'x').qso!.repetido, true);
});

test('importar ADIF de otro programa: correcciones, ya estaban y errores', () => {
  const texto = [
    'WSJT-X ADIF Export<eoh>',
    '<call:6>DL1ABC <qso_date:8>20260912 <time_on:6>171430 <band:3>40m <mode:3>SSB <rst_sent:2>59 <rst_rcvd:2>59 <eor>',
    '<call:5>F5XYZ <qso_date:8>20260913 <time_on:4>0900 <freq:9>14.074000 <mode:3>FT4 <station_callsign:6>EA5YYY <eor>',
    '<call:6>EA5ABC <qso_date:8>20260231 <time_on:4>1000 <band:3>20m <mode:3>FT8 <eor>',
    '<qso_date:8>20260913 <time_on:4>1000 <band:3>20m <mode:3>FT8 <eor>',
    '<call:6>EA5ABC <qso_date:8>20260913 <time_on:4>2561 <band:3>20m <mode:3>FT8 <eor>',
  ].join('\n');
  const a = analizarImportacion(leerAdi(texto), { log: logDiario, qsos }, tablaCsv(), especiales());
  assert.equal(a.yaEstaban.length, 1, 'DL1ABC 30 s después ya estaba');
  assert.equal(a.nuevos.length, 1);
  const f = a.nuevos[0];
  assert.equal(f.qso.banda, '20m');
  assert.equal(f.qso.modo, 'MFSK');
  assert.equal(f.qso.submodo, 'FT4');
  assert.deepEqual(f.correcciones, ['Banda 20m sacada de la frecuencia']);
  assert.deepEqual(a.errores.map((e) => e.numero), [3, 4, 5]);
  assert.match(a.errores[0].motivos[0], /Fecha que no existe/);
  assert.deepEqual(a.errores[1].motivos, ['Falta CALL']);
  assert.deepEqual(a.otrasEstaciones, ['EA5YYY']);
});

test('voz digital: submodos de ADIF y P25/NXDN en campo propio', () => {
  const dv = [
    qso({ indicativo: 'EA5AAA', inicioUtc: '2026-09-12T10:00:00Z', banda: '70cm', modo: 'DIGITALVOICE', submodo: 'DMR' }),
    qso({ indicativo: 'EA5BBB', inicioUtc: '2026-09-12T10:05:00Z', banda: '70cm', modo: 'DIGITALVOICE', submodo: 'P25' }),
  ];
  const adi = exportarAdi(logConcurso, perfil, dv, AHORA);
  assert.match(adi, /<MODE:12>DIGITALVOICE <SUBMODE:3>DMR/);
  assert.match(adi, /<MODE:12>DIGITALVOICE <RST_SENT/);
  assert.match(adi, /<APP_CHIRPTENNA_SUBMODE:3>P25/);
  assert.ok(!adi.includes('<SUBMODE:3>P25'), 'P25 no es un submodo de ADIF 3.1.8');
  const vuelta = leerAdif(adi).registros.map((r) => registroAQso(r, 'x').qso!);
  assert.deepEqual(vuelta.map((q) => q.submodo), ['DMR', 'P25']);
  assert.equal(vuelta[1].camposExtra?.APP_CHIRPTENNA_SUBMODE, undefined);
  assert.ok(exportarCabrillo(logConcurso, perfil, dv).includes('QSO:   432 PH 2026-09-12 1000'));
});

test('importar: país calculado si falta DXCC', () => {
  const r = registroAQso({ CALL: 'EA5XXX/8', QSO_DATE: '20260912', TIME_ON: '1000', BAND: '40m', MODE: 'SSB' }, 'x', tablaCsv(), especiales());
  assert.equal(r.qso?.dxcc, 29);
  assert.equal(r.qso?.zonaCq, 33);
  assert.deepEqual(r.correcciones, ['País calculado: Canary Islands']);
});

test('utilidades ADIF', () => {
  assert.equal(aAscii('Peñas, Albacete — línea\nnueva'), 'Penas, Albacete ? linea nueva');
  assert.equal(formatoFrecuencia(7.15), '7.150');
  assert.equal(formatoFrecuencia(14.0745), '14.0745');
  assert.equal(formatoFrecuencia(144), '144.000');
});

test('Cabrillo 3.0: cabecera y líneas QSO de la especificación', () => {
  const cab = exportarCabrillo(logConcurso, perfil, qsos).split('\r\n');
  assert.equal(cab[0], 'START-OF-LOG: 3.0');
  assert.ok(cab.includes(`CREATED-BY: Chirptenna Log ${VERSION}`));
  assert.ok(cab.includes('CONTEST: FERIA-ALBACETE'));
  assert.ok(cab.includes('CALLSIGN: AM5FAB'));
  assert.ok(cab.includes('CATEGORY-OPERATOR: SINGLE-OP'));
  assert.ok(cab.includes('CATEGORY-BAND: ALL'));
  assert.ok(cab.includes('CATEGORY-MODE: MIXED'));
  assert.ok(cab.includes('CATEGORY-POWER: LOW'));
  assert.ok(cab.includes('CATEGORY-STATION: PORTABLE'));
  assert.ok(cab.includes('CLUB: EB5RCA'));
  assert.ok(cab.includes('OPERATORS: EA5XXX'));
  assert.ok(cab.includes('CLAIMED-SCORE: 3'), 'el repetido no puntúa');
  assert.ok(!cab.some((l) => l.startsWith('NAME:') || l.startsWith('EMAIL:')), 'nombre y correo solo si se rellenan');
  assert.ok(cab.includes('QSO:  7150 PH 2026-09-12 1714 AM5FAB        59  DL1ABC        59'));
  assert.ok(cab.includes('QSO:  7025 CW 2026-09-12 1648 AM5FAB        599 EA1AAA        579'));
  assert.ok(cab.includes('QSO:  7026 CW 2026-09-12 1800 AM5FAB        599 EA1AAA        599'), 'los repetidos salen');
  assert.ok(cab.includes('QSO: 14000 DG 2026-09-12 1900 AM5FAB        -10 F5XYZ         -12'));
  assert.equal(cab.filter((l) => l.startsWith('QSO:')).length, 4);
  assert.equal(cab.at(-2), 'END-OF-LOG:');
});

test('Cabrillo: intercambio, VHF y solo para concursos', () => {
  const log = { ...logConcurso, intercambio: 'rst-serie' as const };
  const q = [qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T10:00:00Z', banda: '2m', modo: 'FM', intercambioEnv: '001', intercambioRec: '012' })];
  const cab = exportarCabrillo(log, perfil, q).split('\r\n');
  assert.ok(cab.includes('QSO:   144 FM 2026-09-12 1000 AM5FAB        59  001    EA1AAA        59  012'));
  assert.ok(cab.includes('CATEGORY-BAND: 2M'));
  assert.ok(cab.includes('CATEGORY-MODE: FM'));
  assert.equal(frecuenciaCabrillo({ banda: '70cm' }), '432');
  assert.equal(categoriaModo([q[0], { ...q[0], modo: 'SSB' }]), 'MIXED');
  assert.throws(() => exportarCabrillo(logDiario, perfil, q), /solo se exporta para logs de concurso/);
});

test('CSV: BOM, separador y coma decimal', () => {
  const csv = exportarCsv(logConcurso, qsos);
  assert.ok(csv.startsWith('﻿fecha_utc;hora_utc;indicativo;banda;frecuencia_mhz;modo;rst_env;rst_rec;pais;dxcc;mi_indicativo;'));
  const filas = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(filas.length, 5);
  assert.equal(filas[2], '2026-09-12;17:14;DL1ABC;40m;7,150;SSB;59;59;Fed. Rep. of Germany;230;AM5FAB;USB;;;Club EB5RCA, saludos a Peñas de San Pedro;');
  assert.ok(filas[1].startsWith('2026-09-12;16:48;EA1AAA;40m;7,025;CW;599;579;España;281;AM5FAB;'));
  assert.ok(filas[3].endsWith(';si'));
  const intl = exportarCsv(logConcurso, qsos, { estilo: 'internacional' }).slice(1).split('\r\n');
  assert.equal(intl[2], '2026-09-12,17:14,DL1ABC,40m,7.150,SSB,59,59,Fed. Rep. of Germany,230,AM5FAB,USB,,,"Club EB5RCA, saludos a Peñas de San Pedro",');
});
