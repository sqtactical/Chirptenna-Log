// Chirptenna Log — tests del resumen de concurso.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Log, Qso } from '../src/tipos.ts';
import { resumirLog, tipoDeModo } from '../src/resumen.ts';

const log: Log = {
  id: 'l', tipo: 'concurso', nombre: 'Prueba', indicativoEstacion: 'EA5ZZZ', estado: 'abierto',
  inicio: '2026-09-12T00:00:00Z', fin: '2026-09-12T23:59:00Z', bandas: ['40m', '20m'], intercambio: 'rst-serie',
};
let n = 0;
const qso = (indicativo: string, hora: string, banda: string, modo: string, extra: Partial<Qso> = {}): Qso => ({
  id: String(++n), logId: 'l', indicativo, inicioUtc: `2026-09-12T${hora}:00Z`, banda, modo, rstEnv: '59', rstRec: '59',
  origen: 'tecleado', intercambioRec: '001', pais: 'Spain', dxcc: 281, ...extra,
});

test('tipo de modo de un QSO', () => {
  assert.equal(tipoDeModo({ modo: 'MFSK', submodo: 'FT4' }), 'Digital');
  assert.equal(tipoDeModo({ modo: 'DIGITALVOICE', submodo: 'DMR' }), 'Voz digital');
  assert.equal(tipoDeModo({ modo: 'CW' }), 'Telegrafía');
  assert.equal(tipoDeModo({ modo: 'SSB', submodo: 'USB' }), 'Fonía');
  assert.equal(tipoDeModo({ modo: 'OLIVIA' }), 'Digital');
});

test('resumen: válidos, repetidos, estaciones, horas y cosas que revisar', () => {
  const qsos = [
    qso('EA1AAA', '10:05', '40m', 'SSB'),
    qso('EA1AAA/P', '10:20', '40m', 'SSB', { repetido: true }),
    qso('EA1AAA', '10:40', '20m', 'CW'),
    qso('DL1ABC', '12:10', '20m', 'SSB', { pais: 'Fed. Rep. of Germany', dxcc: 230, intercambioRec: '' }),
    qso('F5XYZ', '12:30', '15m', 'FT8', { pais: 'France', dxcc: 227 }),
    qso('G0AAA', '12:40', '20m', 'SSB', { borrado: '2026-09-12T13:00:00Z' }),
  ];
  const r = resumirLog(log, qsos);
  assert.equal(r.total, 5);
  assert.equal(r.validos, 4);
  assert.equal(r.repetidos, 1);
  assert.equal(r.estaciones, 3);
  assert.equal(r.paises, 3);
  assert.equal(r.minutos, 145);
  assert.deepEqual(r.tipos, ['Fonía', 'Digital', 'Telegrafía']);
  assert.deepEqual(r.porBanda.map((b) => [b.banda, b.total]), [['40m', 1], ['20m', 2], ['15m', 1]]);
  assert.deepEqual(r.porBanda[1].porTipo, { 'Telegrafía': 1, 'Fonía': 1 });
  assert.deepEqual(r.porHora.map((x) => x.n), [2, 0, 2]);
  assert.deepEqual(r.mejorHora, { hora: '2026-09-12T10:00Z', n: 2 });
  assert.equal(r.paisesMas[0].pais, 'Spain');
  assert.deepEqual(r.revisar.sinIntercambio.map((q) => q.indicativo), ['DL1ABC']);
  assert.deepEqual(r.revisar.fueraDeBandas.map((q) => q.indicativo), ['F5XYZ']);
  assert.equal(r.revisar.fueraDeFechas.length, 0);
});

test('resumen de un log vacío', () => {
  const r = resumirLog(log, []);
  assert.equal(r.total, 0);
  assert.deepEqual(r.porHora, []);
  assert.equal(r.mejorHora, undefined);
});
