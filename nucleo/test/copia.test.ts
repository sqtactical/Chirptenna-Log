// Chirptenna Log — tests de la copia de seguridad completa.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Log, Qso } from '../src/tipos.ts';
import { crearCopia, copiaATexto, leerCopia, nombreCopia, planRestaurar } from '../src/copia.ts';

const diario: Log = { id: 'd1', tipo: 'diario', nombre: 'Logbook diario', indicativoEstacion: 'EA5ZZZ', estado: 'abierto' };
const concurso: Log = {
  id: 'c1', tipo: 'concurso', nombre: 'Feria', indicativoEstacion: 'EA5ZZZ', estado: 'cerrado', bandas: ['40m'], modos: ['SSB'],
  intercambio: 'rst-serie', reglaRepetidos: { banda: true, modo: 'grupo', dia: 'no', accion: 'avisar' }, cabeceraCabrillo: { contest: 'FERIA' },
};
const qso = (id: string, logId: string, extra: Partial<Qso> = {}): Qso => ({
  id, logId, indicativo: 'EA1AAA', inicioUtc: '2026-09-12T10:00:00Z', banda: '40m', modo: 'SSB', rstEnv: '59', rstRec: '59',
  origen: 'tecleado', creado: '2026-09-12T10:00:05Z', ...extra,
});

test('copia: ida y vuelta con configuración, borrados y acentos', () => {
  const qsos = [qso('q1', 'd1', { notas: 'Señal fuerte, ñ' }), qso('q2', 'c1', { intercambioRec: '012', borrado: '2026-09-12T11:00:00Z' })];
  const texto = copiaATexto(crearCopia({ perfil: { indicativo: 'EA5ZZZ', idioma: 'es' }, logs: [diario, concurso], qsos }, new Date('2026-12-11T10:00:00Z')));
  assert.equal(texto.split('\n').filter((l) => l.startsWith('  {"id"')).length, 2, 'un QSO por línea');
  const c = leerCopia(texto);
  assert.equal(c.creada, '2026-12-11T10:00:00.000Z');
  assert.deepEqual(c.logs, [diario, concurso]);
  assert.deepEqual(c.qsos, qsos);
  assert.equal(c.perfil?.indicativo, 'EA5ZZZ');
  assert.equal(c.descartados, 0);
  assert.equal(nombreCopia(c.perfil, new Date('2026-12-11T10:00:00Z')), 'chirptenna-log_EA5ZZZ_2026-12-11.json');
  assert.equal(nombreCopia({ indicativo: 'EA8/EA5ZZZ', idioma: 'es' }, new Date('2026-12-11T10:00:00Z')), 'chirptenna-log_EA8-EA5ZZZ_2026-12-11.json');
  const vacia = leerCopia(copiaATexto(crearCopia({ logs: [], qsos: [] })));
  assert.deepEqual(vacia.qsos, []);
});

test('copia: archivos que no valen', () => {
  assert.throws(() => leerCopia('hola'), /no es JSON/);
  assert.throws(() => leerCopia('{"formato":"otro"}'), /No es un archivo de copia/);
  assert.throws(() => leerCopia('{"formato":"chirptenna-log-copia","version":9,"versionPrograma":"9.0","logs":[],"qsos":[]}'), /más nueva/);
  assert.throws(() => leerCopia('{"formato":"chirptenna-log-copia","version":1,"logs":[{"id":"x"}],"qsos":[]}'), /dañados/);
  const c = leerCopia(JSON.stringify({ formato: 'chirptenna-log-copia', version: 1, logs: [diario], qsos: [qso('q1', 'd1'), qso('q2', 'no-existe'), { id: 'q3' }] }));
  assert.equal(c.qsos.length, 1);
  assert.equal(c.descartados, 2);
});

test('restaurar: añade lo que falta, respeta el diario único y los cambios más recientes', () => {
  const diarioOtro: Log = { ...diario, id: 'd-otro' };
  const actual = { logs: [diarioOtro], qsos: [qso('q1', 'd-otro'), qso('q5', 'd-otro', { modificado: '2026-12-01T00:00:00Z' })] };
  const copia = {
    logs: [diario, concurso],
    qsos: [
      qso('q1', 'd1'), // ya estaba, igual
      qso('q5', 'd1', { modificado: '2026-12-10T00:00:00Z', notas: 'editado' }), // más reciente en la copia
      qso('q6', 'd1'), // nuevo en el diario
      qso('q7', 'c1'), // nuevo en el concurso
    ],
  };
  const p = planRestaurar(actual, copia);
  assert.deepEqual(p.logsNuevos.map((l) => l.id), ['c1']);
  assert.equal(p.logsQueYaEstaban, 1);
  assert.deepEqual(p.qsosNuevos.map((q) => [q.id, q.logId]), [['q6', 'd-otro'], ['q7', 'c1']]);
  assert.deepEqual(p.qsosMasRecientes.map((q) => [q.id, q.logId, q.notas]), [['q5', 'd-otro', 'editado']]);
  assert.equal(p.qsosQueYaEstaban, 1);
  // Restaurar en un navegador vacío: entra todo tal cual.
  const vacio = planRestaurar({ logs: [], qsos: [] }, copia);
  assert.equal(vacio.logsNuevos.length, 2);
  assert.equal(vacio.qsosNuevos.length, 4);
  assert.equal(vacio.qsosNuevos[0].logId, 'd1');
});
