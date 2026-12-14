// Chirptenna Log — pruebas de referencias de activación (POTA, SOTA, WWFF, IOTA, diplomas) y locator.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { programaDe, leerReferencias, programasDe, esActivacion, normalizarLocator, distanciaRumbo, refsAQso, refsDeQso, textoReferencias, textoMinimo, cumpleMinimo } from '../src/referencias.ts';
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
  assert.deepEqual(r.activacion.map((a) => [a.programa, a.minimo?.qsos, a.validos, a.cumple]), [['POTA', 10, 2, false], ['WWFF', 44, 2, false]]);
  assert.equal(r.distancia?.qsos, 1);
  assert.equal(r.distancia?.odx.indicativo, qsos[0].indicativo);
});

test('referencias: IOTA y diplomas, con formatos que se pisan', () => {
  assert.equal(programaDe('eu-001'), 'IOTA');
  assert.equal(programaDe('46250'), 'DME');
  assert.equal(programaDe('EVA-001'), 'DEE');
  assert.equal(programaDe('VGCR-155'), 'DVGE');
  assert.equal(programaDe('CM-001'), 'DCE');
  assert.equal(programaDe('EA-03876'), 'POTA'); // vale para POTA y WCA: sin más, POTA
  assert.equal(programaDe('EA-03876', ['WCA']), 'WCA');
  assert.equal(programaDe('EA-0289'), 'POTA');
  assert.equal(programaDe('EA-0289', ['DEE']), 'DEE');
  // Con el programa delante no hay duda.
  const r = leerReferencias('DEE EA-0289, wca:EA-03876 EU-001 DME 99');
  assert.equal(r.dee, 'EA-0289');
  assert.equal(r.wca, 'EA-03876');
  assert.equal(r.iota, 'EU-001');
  assert.deepEqual(r.errores, ['99']);
  // En el QSO solo cabe un SIG: el primero; ida y vuelta.
  const q = refsAQso(leerReferencias('EA-0123 DME 46250'));
  assert.deepEqual([q.refPota, q.sig, q.sigInfo], ['EA-0123', 'DME', '46250']);
  assert.equal(textoReferencias(refsDeQso(q)), 'EA-0123 · DME 46250');
  assert.deepEqual(refsDeQso({ sig: 'DEFE', sigInfo: 'X-1' }), { pota: undefined, sota: undefined, wwff: undefined, iota: undefined, otro: 'X-1', otroNombre: 'DEFE' });
});

test('mínimos: horas, QSOs o las dos cosas', () => {
  assert.equal(textoMinimo({ qsos: 100, minutos: 60, cualquiera: true }), '1 hora o 100 QSOs');
  assert.equal(textoMinimo({ qsos: 125, minutos: 90 }), '1,5 horas y 125 QSOs');
  assert.equal(cumpleMinimo({ qsos: 100, minutos: 60, cualquiera: true }, 40, 61), true);
  assert.equal(cumpleMinimo({ qsos: 125, minutos: 90 }, 130, 80), false);
  assert.equal(cumpleMinimo(null, 5, 5), null);
});

test('activación con diplomas: MY_SIG, IOTA y SIG del corresponsal', () => {
  const log: Log = { ...base, actividad: 'activacion', referencias: { iota: 'EU-078', dme: '07040', dce: 'CIB-012', otro: 'R-7', otroNombre: 'FAROS', otroMinimo: 2 } };
  const qsos = [qso(1, { sig: 'DVGE', sigInfo: 'VGV-243', refIota: 'EU-004' }), qso(2)];
  const adi = exportarAdi(log, perfil, qsos);
  assert.match(adi, /<MY_IOTA:6>EU-078/);
  assert.match(adi, /<MY_SIG:3>DME <MY_SIG_INFO:5>07040/);
  assert.match(adi, /<IOTA:6>EU-004/);
  assert.match(adi, /<SIG:4>DVGE <SIG_INFO:7>VGV-243/);
  assert.match(exportarAdi({ ...log, sigAdif: 'otro' }, perfil, qsos), /<MY_SIG:5>FAROS <MY_SIG_INFO:3>R-7/);
  const leido = registroAQso(leerAdi(adi).registros[0], 'b').qso!;
  assert.deepEqual([leido.refIota, leido.sig, leido.sigInfo, leido.camposExtra?.SIG], ['EU-004', 'DVGE', 'VGV-243', undefined]);
  const r = resumirLog(log, qsos);
  assert.deepEqual(r.activacion.map((a) => [a.nombre, a.cumple]), [['IOTA', null], ['DME', false], ['DCE', false], ['FAROS', true]]);
});