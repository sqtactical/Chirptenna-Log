// Puntos y multiplicadores: casos sacados de las bases de cada concurso, con la tabla cty real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Log, Qso } from '../src/tipos.ts';
import { leerCtyCsv } from '../src/indicativos.ts';
import { exportarCabrillo } from '../src/cabrillo.ts';
import { CONCURSOS, crearPuntuador, defConcurso, intercambioDe, prefijoWpx, puntuarLog, PROVINCIAS, type ClaveConcurso } from '../src/puntos.ts';
import { claveRepetido } from '../src/repetidos.ts';
import { especiales, perfil } from './ayuda.ts';

const tablas = { cty: leerCtyCsv(fs.readFileSync(new URL('../../datos/cty/cty.csv', import.meta.url), 'utf8')), especiales: especiales() };
const MODOS: Record<string, Partial<Qso>> = { PSK63: { modo: 'PSK', submodo: 'PSK63' } };

const log = (concurso: ClaveConcurso, extra: Partial<Log> = {}): Log => ({
  id: 'l', tipo: 'concurso', nombre: 'Prueba', indicativoEstacion: 'EA5XXX', estado: 'abierto', intercambio: 'rst-otro', puntuacion: { concurso }, ...extra,
});
let n = 0;
/** 'DL1ABC 20m 14' → QSO con ese intercambio recibido, en el modo del concurso. */
function qsos(l: Log, ...lineas: string[]): Qso[] {
  const m = defConcurso(l.puntuacion!.concurso)?.modos[0] ?? 'SSB';
  return lineas.map((x) => {
    const [indicativo, banda, ...rec] = x.split(' ');
    n++;
    return { id: 'p' + n, logId: 'l', indicativo, banda, modo: m, inicioUtc: `2026-09-12T10:${String(n % 60).padStart(2, '0')}:00Z`, rstEnv: '599', rstRec: '599', intercambioRec: rec.join(' '), origen: 'tecleado', ...MODOS[m] };
  });
}
const calc = (c: ClaveConcurso, lineas: string[], extra?: Partial<Log>) => { const l = log(c, extra); return puntuarLog(l, qsos(l, ...lineas), tablas)!; };
/** Puntos de un único QSO. */
const uno = (c: ClaveConcurso, linea: string, extra?: Partial<Log>) => calc(c, [linea], extra).puntos;
const tipos = (p: { porTipo: { tipo: string; n: number }[] }) => Object.fromEntries(p.porTipo.map((x) => [x.tipo, x.n]));

test('puntos: la lista de provincias tiene las 52', () => { assert.equal(PROVINCIAS.length, 52); });

test('puntos: S.M. El Rey (2 EA, 1 DX; provincias + países no españoles por banda)', () => {
  const p = calc('EA-MAJESTAD-SSB', ['EA1AAA 20m LU', 'EA8BBB 20m TF', 'DL1ABC 20m 001', 'DL2ABC 20m 002', 'EF0F 20m SMR', 'DL1ABC 40m 015']);
  assert.equal(p.puntos, 2 + 2 + 1 + 1 + 2 + 1);
  assert.deepEqual(tipos(p), { provincia: 2, pais: 2, sede: 1 });
  assert.equal(p.total, 9 * 5);
  assert.equal(uno('EA-MAJESTAD-CW', 'EA1AAA 20m LU', { indicativoEstacion: 'DL1ABC' }), 3);
  assert.equal(uno('EA-MAJESTAD-CW', 'F1AAA 20m 001', { indicativoEstacion: 'DL1ABC' }), 1);
  const mala = calc('EA-MAJESTAD-CW', ['EA1AAA 20m XX']);
  assert.equal(mala.puntos, 2); assert.equal(mala.mults, 0); assert.equal(mala.avisos.length, 1);
});

test('puntos: EA RTTY y PSK63 (país español y provincia, y las áreas de W, VE, JA y VK)', () => {
  const p = calc('EARTTY', ['EA1AAA 20m LU', 'K5ABC 20m 003', 'VA3XYZ 20m 004', 'EA4URE 20m HQ', 'JA1XX 20m 9', '7K4XX 20m 2']);
  assert.equal(p.puntos, 2 + 1 + 1 + 2 + 1 + 1);
  // EA, K, VE y JA; LU; W5, VE3 y JA1; HQ.
  assert.deepEqual(tipos(p), { pais: 4, provincia: 1, area: 3, sede: 1 });
  assert.equal(uno('EA-PSK', 'EA6AAA 20m IB'), 2);
});

test('puntos: CNCW (sin la provincia ni el distrito propios, un QSO por periodo, sin móviles)', () => {
  const p = calc('CNCW', ['EA5AAA 20m V', 'EA5BBB 20m A', 'EA1AAA 20m LU', 'EA4URE 20m HQ', 'DL1ABC 20m SU', 'EA7AAA/M 20m SE', 'F1AAA 20m 001'], { intercambioEnviado: 'V' });
  assert.equal(p.puntos, 5);
  assert.deepEqual(tipos(p), { provincia: 2, distrito: 1, sede: 2 });
  assert.equal(p.avisos.length, 2);
  assert.match(calc('CNCW', ['EA1AAA 20m LU']).faltaPropio ?? '', /provincia/);
  const regla = { ...defConcurso('CNCW')!.regla, accion: 'avisar' as const };
  const q = { indicativo: 'EA1AAA', banda: '20m', modo: 'CW' };
  assert.notEqual(claveRepetido({ ...q, inicioUtc: '2026-07-18T13:00:00Z' }, regla), claveRepetido({ ...q, inicioUtc: '2026-07-19T06:00:00Z' }, regla));
});

test('puntos: Municipios Españoles (1 punto; un multiplicador por DME y banda)', () => {
  const p = calc('CME', ['EA1AAA 20m 27028', 'EA1BBB 20m 27028', 'EA1AAA 40m 27028', 'DL1ABC 20m 12345', 'EA4URE 20m HQ', 'EA2AAA 20m 99999']);
  assert.equal(p.puntos, 6);
  assert.deepEqual(tipos(p), { municipio: 2, sede: 1 });
  assert.equal(p.avisos.length, 1);
});

test('puntos: CQ WW (3/1/0, la excepción de Norteamérica, WAE y /MM)', () => {
  assert.equal(uno('CQ-WW-SSB', 'K1AR 20m 5'), 3);
  assert.equal(uno('CQ-WW-SSB', 'DL1ABC 20m 14'), 1);
  assert.equal(uno('CQ-WW-SSB', 'EA8AAA 20m 33'), 3);
  assert.equal(uno('CQ-WW-SSB', 'EA6AAA 20m 14'), 1);
  assert.equal(uno('CQ-WW-SSB', 'VE3AA 20m 4', { indicativoEstacion: 'K1AR' }), 2);
  const p = calc('CQ-WW-CW', ['EA1AAA 20m 14', 'I2AAA 20m 15', 'IT9AAA 20m 15', 'EA1AAA/MM 20m 36', 'DL1ABC 40m 14']);
  assert.equal(p.puntos, 0 + 1 + 1 + 0 + 1);
  assert.deepEqual(tipos(p), { zona: 4, pais: 4 }); // 14, 15, 36 y 14 en 40 m; EA, I, IT9 y DL
  assert.equal(p.total, 24);
  // La zona recibida manda sobre la de la tabla.
  assert.deepEqual([...calc('CQ-WW-SSB', ['K6XX 20m 3']).porQso.values()][0].nuevos[0], { tipo: 'zona', valor: '03' });
});

test('puntos: CQ WW RTTY (3/2/1 y los estados)', () => {
  const p = calc('CQ-WW-RTTY', ['K1AR 20m 5 MA', 'DL1ABC 20m 14', 'EA1AAA 20m 14', 'VO1AA 20m 5 NL', 'KH6AA 20m 31']);
  assert.equal(p.puntos, 3 + 2 + 1 + 3 + 3);
  assert.deepEqual(tipos(p), { zona: 3, pais: 5, estado: 2 });
  assert.equal(calc('CQ-WW-RTTY', ['K1AR 20m 5']).avisos.length, 1);
});

test('puntos: prefijos WPX', () => {
  for (const [ind, pre] of Object.entries({
    N8BJQ: 'N8', LY1000A: 'LY1000', 'PA/N8BJQ': 'PA0', XEFTJW: 'XE0', 'N8BJQ/4': 'N4', EA5XXX: 'EA5', 'EA5XXX/P': 'EA5', 'EA8/DL1ABC': 'EA8',
    '4X1AB': '4X1', '9A1AA': '9A1', S57AW: 'S57', AM70URE: 'AM70', '3DA0RS': '3DA0', '2E1ABC': '2E1', 'DL1ABC/MM': 'DL1', 'VP2E/K1XX': 'VP2',
  })) assert.equal(prefijoWpx(ind), pre, ind);
});

test('puntos: CQ WPX (doble en las bandas bajas; cada prefijo una sola vez)', () => {
  assert.equal(uno('CQ-WPX-SSB', 'K1AR 20m 1'), 3);
  assert.equal(uno('CQ-WPX-SSB', 'K1AR 40m 1'), 6);
  assert.equal(uno('CQ-WPX-SSB', 'DL1ABC 40m 1'), 2);
  assert.equal(uno('CQ-WPX-SSB', 'EA1AAA 40m 1'), 1);
  assert.equal(uno('CQ-WPX-RTTY', 'EA1AAA 40m 1'), 2);
  assert.equal(uno('CQ-WPX-RTTY', 'DL1ABC 40m 1'), 4);
  assert.equal(uno('CQ-WPX-SSB', 'VE3AA 40m 1', { indicativoEstacion: 'K1AR' }), 4);
  const p = calc('CQ-WPX-CW', ['DL1ABC 20m 1', 'DL1ABC 40m 2', 'DL1XX 20m 3']);
  assert.equal(p.mults, 1); assert.equal(p.total, 4);
});

test('puntos: ARRL DX (desde EA solo valen W/VE; Alaska y Hawái no)', () => {
  const p = calc('ARRL-DX-CW', ['K1AR 20m MA', 'K1AR 40m MA', 'W3LPL 20m DC', 'VO2AA 20m LB', 'KL7AA 20m AK', 'DL1ABC 20m 100']);
  assert.equal(p.puntos, 12); assert.equal(p.mults, 4); assert.equal(p.total, 48); assert.equal(p.avisos.length, 2);
  const w = calc('ARRL-DX-CW', ['EA5XXX 20m 100', 'KH6AA 20m 100', 'K2AA 20m NY'], { indicativoEstacion: 'K1AR' });
  assert.equal(w.puntos, 6); assert.deepEqual(tipos(w), { estado: 0, pais: 2 });
});

test('puntos: IARU HF (1/3/5, HQ aparte y multiplicador por banda, no por modo)', () => {
  assert.equal(uno('IARU-HF', 'EA1AAA 20m 37'), 1);
  assert.equal(uno('IARU-HF', 'DL1ABC 20m 28'), 3);
  assert.equal(uno('IARU-HF', 'K1AR 20m 8'), 5);
  assert.equal(uno('IARU-HF', 'CN8AA 20m 37'), 1);
  const l = log('IARU-HF');
  const [a, b, c] = qsos(l, 'DL1ABC 20m 28', 'DL1ABC 20m 28', 'W1AW 20m ARRL');
  b.modo = 'CW';
  const p = puntuarLog(l, [a, b, c], tablas)!;
  assert.equal(p.puntos, 7); assert.deepEqual(tipos(p), { zona: 1, sede: 1 });
});

test('puntos: repetidos, borrados, bandas y modos que no son del concurso no puntúan', () => {
  const l = log('CQ-WW-SSB');
  const q = qsos(l, 'K1AR 20m 5', 'K1AR 20m 5', 'K2AA 20m 5', 'K3AA 30m 5', 'K4AA 20m 5');
  q[1].repetido = true; q[2].borrado = 'x'; q[4].modo = 'CW';
  const p = puntuarLog(l, q, tablas)!;
  assert.equal(p.puntos, 3); assert.equal(p.mults, 2); assert.equal(p.avisos.length, 2);
});

test('puntos: fórmula propia', () => {
  const propio = { mismoPais: 1, otroPais: 2, otroContinente: 3, mult: 'pais' as const, porBanda: false };
  const p = calc('PROPIO', ['EA1AAA 2m', 'F1AAA 40m', 'K1AR 20m', 'F1AAA 20m'], { puntuacion: { concurso: 'PROPIO', propio }, indicativoEstacion: 'AM5FAB' });
  assert.equal(p.puntos, 8); assert.equal(p.mults, 3); assert.equal(p.total, 24);
  const sin = calc('PROPIO', ['EA1AAA 2m', 'F1AAA 40m'], { puntuacion: { concurso: 'PROPIO', propio: { ...propio, mult: 'ninguno' } } });
  assert.equal(sin.total, 3); assert.equal(sin.conMults, false);
});

test('puntos: lo que daría el siguiente QSO', () => {
  const l = log('CQ-WW-SSB');
  const p = crearPuntuador(l, tablas)!;
  p.calcular(qsos(l, 'K1AR 20m 5'));
  const [mismo, otra] = qsos(l, 'K2AA 20m 5', 'K2AA 15m 5');
  assert.deepEqual(p.siguiente(mismo), { puntos: 3, nuevos: [] });
  assert.equal(p.siguiente(otra).nuevos.length, 2);
  assert.equal(p.siguiente(otra).nuevos.length, 2, 'preguntar no gasta el multiplicador');
});

test('puntos: sin fórmula o en una activación no hay puntuación', () => {
  assert.equal(puntuarLog({ ...log('CQ-WW-SSB'), puntuacion: undefined }, [], tablas), null);
  assert.equal(puntuarLog({ ...log('CQ-WW-SSB'), actividad: 'activacion' }, [], tablas), null);
});

test('puntos: el Cabrillo lleva el nombre del concurso y la puntuación', () => {
  const l = log('CQ-WW-SSB');
  const q = qsos(l, 'K1AR 20m 5', 'DL1ABC 20m 14');
  const cab = exportarCabrillo(l, perfil, q, {}, puntuarLog(l, q, tablas)!.total).split('\r\n');
  assert.ok(cab.includes('CONTEST: CQ-WW-SSB'));
  assert.ok(cab.includes('CLAIMED-SCORE: 16'));
});

test('puntos: el intercambio que pide cada concurso', () => {
  const de = (c: ClaveConcurso, ind: string) => intercambioDe(defConcurso(c)!, ind, tablas);
  assert.deepEqual(de('CQ-WW-CW', 'EA8AAA'), { tipo: 'rst-zona', envio: '33' });
  assert.deepEqual(de('IARU-HF', 'EA5XXX'), { tipo: 'rst-zona', envio: '37' });
  assert.equal(de('EARTTY', 'EA5XXX').tipo, 'rst-provincia');
  assert.equal(de('EARTTY', 'DL1ABC').tipo, 'rst-serie');
  assert.equal(new Set(CONCURSOS.map((c) => c.clave)).size, 15);
});
