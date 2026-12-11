// Chirptenna Log — pruebas de «trabajado antes» por banda y modo.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trabajadoAntes } from '../src/trabajado.ts';
import type { Qso } from '../src/tipos.ts';

let n = 0;
const qso = (indicativo: string, banda: string, modo: string, extra: Partial<Qso> = {}): Qso => ({
  id: 'q' + ++n, logId: 'd', indicativo, inicioUtc: '2026-06-01T10:00:00Z', banda, modo, rstEnv: '59', rstRec: '59',
  origen: 'tecleado', dxcc: 230, pais: 'Germany', ...extra,
});

test('trabajado antes: estación y país por banda y familia de modo', () => {
  const qsos = [
    qso('DL1ABC', '20m', 'SSB', { submodo: 'USB' }),
    qso('DL1ABC/P', '40m', 'CW'),
    qso('DL9ZZZ', '20m', 'FT8'),
    qso('DL9ZZZ', '15m', 'FT8', { borrado: '2026-06-02T00:00:00Z' }),
    qso('EA1AAA', '20m', 'FT8', { dxcc: 281, pais: 'Spain' }),
  ];
  const t = trabajadoAntes(qsos, { indicativo: 'DL1ABC', dxcc: 230, banda: '20m', tipo: 'Fonía' });
  assert.deepEqual(t.celda('20m', 'Fonía'), { indicativo: 1, pais: 1 });
  // /P es la misma estación.
  assert.deepEqual(t.celda('40m', 'Telegrafía'), { indicativo: 1, pais: 1 });
  // Solo el país (otra estación alemana); el QSO borrado y el español no cuentan.
  assert.deepEqual(t.celda('20m', 'Digital'), { indicativo: 0, pais: 1 });
  assert.deepEqual(t.celda('15m', 'Digital'), { indicativo: 0, pais: 0 });
  assert.equal(t.totalIndicativo, 2);
  assert.equal(t.totalPais, 3);
  // Columnas HF siempre; filas sin Voz digital si no hay ninguno.
  assert.ok(t.bandas.includes('160m') && t.bandas.includes('10m'));
  assert.ok(!t.bandas.includes('2m'));
  assert.deepEqual(t.tipos.map((x) => x.tipo), ['Fonía', 'Digital', 'Telegrafía']);
});

test('trabajado antes: bandas de VHF y voz digital solo si hacen falta', () => {
  const qsos = [qso('DL1ABC', '2m', 'FM')];
  const t = trabajadoAntes(qsos, { indicativo: 'DL1ABC', dxcc: 230, banda: '70cm', tipo: 'Voz digital' });
  assert.ok(t.bandas.includes('2m') && t.bandas.includes('70cm'));
  assert.ok(t.bandas.indexOf('10m') < t.bandas.indexOf('2m'));
  assert.ok(t.tipos.some((x) => x.tipo === 'Voz digital'));
  // Sin DXCC se compara por nombre del país.
  const s = trabajadoAntes([qso('DL2X', '20m', 'CW', { dxcc: undefined })], { indicativo: 'DL5Y', pais: 'Germany' });
  assert.deepEqual(s.celda('20m', 'Telegrafía'), { indicativo: 0, pais: 1 });
});
