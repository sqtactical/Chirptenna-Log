// Chirptenna Log — pruebas de referencias POTA/SOTA/WWFF y locator.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { programaDe, leerReferencias, programasDe, esActivacion, normalizarLocator, distanciaRumbo } from '../src/referencias.ts';
import { exportarAdi, leerAdi, registroAQso } from '../src/adif.ts';
import { resumirLog } from '../src/resumen.ts';
import type { Log, Perfil, Qso } from '../src/tipos.ts';

test('referencias: cada programa por su formato', () => {
  assert.equal(programaDe('EA-0123'), 'POTA');
  assert.equal(programaDe('us-12345'), 'POTA');
  assert.equal(programaDe('EAFF-0123'), 'WWFF');
  assert.equal(programaDe('EA4/MD-001'), 'SOTA');
  assert.equal(programaDe('EA0123'), null);
  const r = leerReferencias('ea-0123, EA-0456 eaff-0789 XX');
  assert.equal(r.pota, 'EA-0123,EA-0456');
  assert.equal(r.wwff, 'EAFF-0789');
  assert.deepEqual(r.errores, ['XX']);
});

test('locator: normalizar, distancia y rumbo', () => {
  assert.equal(normalizarLocator(' in80dk '), 'IN80DK');
  assert.equal(normalizarLocator('IN8'), null);
  assert.equal(normalizarLocator('ZZ00'), null);
  assert.deepEqual(distanciaRumbo('IN80', 'IN80'), { km: 0, rumbo: 0 });
  // Madrid (IN80) a Londres (IO91): unos 1.250 km hacia el norte-noreste.
  const d = distanciaRumbo('IN80dk', 'IO91wm')!;
  assert.ok(d.km > 1200 && d.km < 1300, String(d.km));
  assert.ok(d.rumbo > 0 && d.rumbo < 30, String(d.rumbo));
});

const perfil: Perfil = { indicativo: 'EA5XXX', idioma: 'es', locator: 'IM98' };
const base = { id: 'a', tipo: 'concurso' as const, nombre: 'Parque', indicativoEstacion: 'EA5XXX/P', estado: 'abierto' as const };
const qso = (i: number, extra: Partial<Qso> = {}): Qso => ({
  id: 'q' + i, logId: 'a', indicativo: 'EA1AA' + String.fromCharCode(65 + i), inicioUtc: `2026-06-01T10:0${i}:00Z`,
  banda: '40m', modo: 'SSB', rstEnv: '59', rstRec: '59', origen: 'tecleado', ...extra,
});

test('activación: referencias en el ADIF y QSOs que faltan', () => {
  const log: Log = { ...base, actividad: 'activacion', referencias: { pota: 'EA-0123', wwff: 'EAFF-0123' } };
  assert.ok(esActivacion(log));
  assert.deepEqual(programasDe(log).map((p) => p.programa), ['POTA', 'WWFF']);
  // Un concurso con referencias guardadas no es activación: no las exporta.
  assert.deepEqual(programasDe({ ...log, actividad: 'concurso' }), []);

  const qsos = [qso(1, { refPota: 'EA-0456', locator: 'IN80' }), qso(2)];
  const adi = exportarAdi(log, perfil, qsos);
  assert.match(adi, /<MY_POTA_REF:7>EA-0123/);
  assert.match(adi, /<MY_WWFF_REF:9>EAFF-0123/);
  assert.match(adi, /<POTA_REF:7>EA-0456/);
  assert.match(adi, /<GRIDSQUARE:4>IN80/);
  assert.match(adi, /<DISTANCE:\d+>\d+/);
  assert.doesNotMatch(exportarAdi({ ...log, actividad: 'concurso' }, perfil, qsos), /MY_POTA_REF/);

  const leidos = leerAdi(adi).registros.map((r) => registroAQso(r, 'b').qso!);
  assert.equal(leidos[0].refPota, 'EA-0456');
  assert.equal(leidos[0].locator, 'IN80');
  // La distancia importada se guarda como vino y no sale dos veces al volver a exportar.
  assert.equal(exportarAdi(log, perfil, leidos).match(/<DISTANCE:/g)?.length, 1);

  const r = resumirLog(log, qsos, perfil.locator);
  assert.deepEqual(r.activacion.map((a) => [a.programa, a.minimo, a.validos]), [['POTA', 10, 2], ['WWFF', 44, 2]]);
  assert.equal(r.distancia?.qsos, 1);
  assert.equal(r.distancia?.odx.indicativo, qsos[0].indicativo);
});
