// Pruebas con el cty.csv real que va en datos/cty/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leerCtyCsv, resolverDxcc } from '../src/indicativos.ts';
import { especiales } from './ayuda.ts';

const tabla = leerCtyCsv(fs.readFileSync(new URL('../../datos/cty/cty.csv', import.meta.url), 'utf8'));
const r = (c: string) => resolverDxcc(tabla, c, especiales());

test('cty.csv real: todas las entidades tienen número DXCC', () => {
  assert.ok(tabla.entidades.length > 330);
  assert.deepEqual(tabla.entidades.filter((e) => !e.dxcc).map((e) => e.prefijo), []);
});

test('cty.csv real: coordenadas con el este y el norte positivos', () => {
  assert.deepEqual(tabla.entidades.filter((e) => e.lat === undefined || e.lon === undefined).map((e) => e.prefijo), []);
  const punto = (c: string) => { const e = r(c)!.entidad; return [Math.round(e.lat!), Math.round(e.lon!)]; };
  assert.deepEqual(punto('EA5XXX'), [40, -3], 'España: oeste negativo');
  assert.deepEqual(punto('JA1ABC'), [36, 138], 'Japón: este positivo');
  assert.deepEqual(punto('W1AW'), [38, -92]);
  assert.deepEqual(punto('VK2ABC'), [-24, 132]);
});

test('cty.csv real: ejemplos de la especificación', () => {
  const casos: [string, number, string, number][] = [
    ['EA5XXX', 281, 'Spain', 14],
    ['EA5XXX/P', 281, 'Spain', 14],
    ['EA5XXX/8', 29, 'Canary Islands', 33],
    ['EA8/EA5XXX', 29, 'Canary Islands', 33],
    ['AM8ABC', 29, 'Canary Islands', 33],
    ['AM5FAB', 281, 'Spain', 14],
    ['EA6AB', 21, 'Balearic Islands', 14],
    ['EA9AB', 32, 'Ceuta & Melilla', 33],
    ['DL/EA4XYZ', 230, 'Fed. Rep. of Germany', 14],
    ['DL1ABC', 230, 'Fed. Rep. of Germany', 14],
    ['CT3AB', 256, 'Madeira Islands', 33],
    ['W1AW', 291, 'United States', 5],
    ['KH6ABC', 110, 'Hawaii', 31],
  ];
  for (const [c, dxcc, nombre, cq] of casos) {
    const x = r(c);
    assert.equal(x?.entidad.dxcc, dxcc, c);
    assert.equal(x?.entidad.nombre, nombre, c);
    assert.equal(x?.cq, cq, c);
  }
  assert.equal(r('EA5XXX/MM'), null);
});

test('cty.csv real: las entidades WAE pasan a su entidad DXCC', () => {
  const sicilia = r('IT9ABC')!;
  assert.equal(sicilia.entidad.nombre, 'Italy');
  assert.equal(sicilia.entidad.dxcc, 248);
  assert.equal(sicilia.wae?.nombre, 'Sicily');
  assert.equal(sicilia.cq, 15);
  assert.equal(r('GM3ABC')?.entidad.nombre, 'Scotland', 'Escocia sí es entidad DXCC');
  assert.equal(r('GM3ABC')?.wae, undefined);
});

test('cty real: un prefijo portable que acaba en letra no se toma por el indicativo', () => {
  assert.equal(resolverDxcc(tabla, 'VP2E/K1XX', especiales())?.entidad.nombre, 'Anguilla');
});
