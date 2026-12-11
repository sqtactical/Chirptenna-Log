import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolverDxcc, indicativoBase, claveIndicativo, comprobarEspecial, urlQrz, nivelRareza, type DatosRareza } from '../src/indicativos.ts';
import { tablaDat, tablaCsv, especiales } from './ayuda.ts';

const pais = (c: string) => resolverDxcc(tablaDat(), c, especiales())?.entidad.nombre ?? null;

test('reglas DXCC de la especificación', () => {
  assert.equal(pais('ea5xxx'), 'Spain');
  assert.equal(pais(' EA5XXX/P '), 'Spain');
  assert.equal(pais('EA5XXX/M'), 'Spain');
  assert.equal(pais('EA5XXX/QRP'), 'Spain');
  assert.equal(pais('EA5XXX/8'), 'Canary Islands');
  assert.equal(pais('EA8/EA5XXX'), 'Canary Islands');
  assert.equal(pais('EA8/EA5XXX/P'), 'Canary Islands');
  assert.equal(pais('DE/EA4XYZ'), 'Fed. Rep. of Germany');
  assert.equal(pais('EA4XYZ/DL'), 'Fed. Rep. of Germany');
  assert.equal(pais('EA5XXX/MM'), null);
  assert.equal(pais('EA5XXX/AM'), null);
  assert.equal(pais('AM8ABC'), 'Canary Islands');
  assert.equal(pais('AO5FAB'), 'Spain');
  assert.equal(pais('W1AW'), 'United States');
});

test('excepciones exactas y zonas cambiadas por prefijo', () => {
  assert.equal(pais('DU0K'), 'Spratly Islands');
  assert.equal(pais('EA5ZZZ/CAN'), 'Canary Islands');
  const kh6 = resolverDxcc(tablaDat(), 'KH6ABC');
  assert.equal(kh6?.cq, 31);
  assert.equal(kh6?.itu, 61);
  assert.equal(resolverDxcc(tablaDat(), 'W1AW')?.cq, 5);
});

test('cty.csv trae el número DXCC', () => {
  assert.equal(resolverDxcc(tablaCsv(), 'DL1ABC')?.entidad.dxcc, 230);
  assert.equal(resolverDxcc(tablaCsv(), 'EA5XXX/8')?.entidad.dxcc, 29);
  assert.equal(resolverDxcc(tablaCsv(), 'KH6ABC')?.cq, 31);
  assert.equal(resolverDxcc(tablaDat(), 'DL1ABC')?.entidad.dxcc, undefined);
});

test('indicativo base y QRZ', () => {
  assert.equal(indicativoBase('DE/EA4XYZ/P'), 'EA4XYZ');
  assert.equal(indicativoBase('ea8/ea5xxx'), 'EA5XXX');
  assert.equal(urlQrz('EA5XXX/P'), 'https://www.qrz.com/db/EA5XXX');
});

test('clave de repetidos: sufijos fuera, prefijo dentro', () => {
  for (const c of ['EA5XXX', 'EA5XXX/P', 'EA5XXX/M', 'EA5XXX/8', 'ea5xxx/qrp']) assert.equal(claveIndicativo(c), 'EA5XXX');
  assert.equal(claveIndicativo('EA8/EA5XXX'), 'EA8/EA5XXX');
  assert.equal(claveIndicativo('EA8/EA5XXX/P'), 'EA8/EA5XXX');
});

test('indicativos especiales', () => {
  const e = especiales();
  assert.equal(comprobarEspecial(e, 'AM5FAB')?.etiqueta, 'Indicativo especial');
  assert.equal(comprobarEspecial(e, 'AM5FAB/P')?.pais, 'España');
  assert.equal(comprobarEspecial(e, 'ED5R')?.etiqueta, 'Indicativo de concurso');
  assert.equal(comprobarEspecial(e, 'TM50XYZ')?.pais, 'Francia');
  assert.equal(comprobarEspecial(e, 'K1A')?.pais, 'Estados Unidos');
  assert.equal(comprobarEspecial(e, 'K1AB'), null);
  assert.equal(comprobarEspecial(e, 'DL22PEACE')?.etiqueta, 'Posible indicativo especial');
  assert.equal(comprobarEspecial(e, 'W100AW')?.etiqueta, 'Posible indicativo especial');
  assert.equal(comprobarEspecial(e, 'EA5XXX'), null);
});

test('rareza con el rareza.json del repositorio', () => {
  const r: DatosRareza = JSON.parse(fs.readFileSync(new URL('../../herramientas/rareza/rareza.json', import.meta.url), 'utf8'));
  const spratly = resolverDxcc(tablaDat(), '9M0SI')!.entidad;
  assert.equal(nivelRareza(r, spratly)?.nivel, 'muy raro');
  assert.equal(nivelRareza(r, resolverDxcc(tablaDat(), 'EA5XXX')!.entidad), null);
});
