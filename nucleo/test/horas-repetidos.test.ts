import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localAUtc, leerHora, pasarALimpio, desfaseMinutos, leerBandaPapel } from '../src/horas.ts';
import { buscarRepetido, decidirRepetido, vecesTrabajado, PLANTILLAS } from '../src/repetidos.ts';
import { bandaDeFrecuencia, normalizarModo, grupoModo, nombreModo, bandasElegibles, bandaPermitida, BANDAS, MODOS_ELEGIBLES, TIPOS_MODO, rstPorDefecto, type GrupoBanda } from '../src/bandas.ts';
import type { ReglaRepetidos } from '../src/tipos.ts';
import { qso } from './ayuda.ts';

test('horario de verano europeo', () => {
  assert.equal(desfaseMinutos(Date.parse('2026-01-15T12:00:00Z'), 'Europe/Madrid'), 60);
  assert.equal(desfaseMinutos(Date.parse('2026-07-15T12:00:00Z'), 'Europe/Madrid'), 120);
  assert.equal(desfaseMinutos(Date.parse('2026-01-15T12:00:00Z'), 'Atlantic/Canary'), 0);
  assert.equal(desfaseMinutos(Date.parse('2026-07-15T12:00:00Z'), 'Atlantic/Canary'), 60);
  // 2026: cambio el 29 de marzo y el 25 de octubre a la 01:00 UTC.
  assert.equal(localAUtc('2026-03-29', 3 * 60 + 30, 'Europe/Madrid'), '2026-03-29T01:30:00Z');
  assert.equal(localAUtc('2026-03-28', 23 * 60, 'Europe/Madrid'), '2026-03-28T22:00:00Z');
  assert.equal(localAUtc('2026-10-25', 12 * 60, 'Europe/Madrid'), '2026-10-25T11:00:00Z');
});

test('01:30 CEST del 13/09 es 23:30 UTC del 12/09', () => {
  assert.equal(localAUtc('2026-09-13', 90, 'Europe/Madrid'), '2026-09-12T23:30:00Z');
});

test('leer horas', () => {
  assert.equal(leerHora('1814'), 18 * 60 + 14);
  assert.equal(leerHora('18:14'), 18 * 60 + 14);
  assert.equal(leerHora('814'), 8 * 60 + 14);
  assert.equal(leerHora('2460'), null);
  assert.equal(leerHora('25:00'), null);
  assert.equal(leerHora('abc'), null);
});

test('pasar a limpio: herencia, medianoche y errores', () => {
  const r = pasarALimpio([
    { hora: '2350', indicativo: 'ea1aaa', banda: '40m', modo: 'SSB', rstEnv: '59', rstRec: '57' },
    { hora: '23:58', indicativo: 'DL1ABC' },
    { hora: '0005', indicativo: 'F5XYZ', modo: 'CW', rstEnv: '599', rstRec: '579' },
    { hora: '99', indicativo: 'G0AAA' },
    { hora: '0010', indicativo: '' },
  ], { logId: 'l', fecha: '2026-09-12', referencia: 'local', zona: 'Europe/Madrid' });
  assert.deepEqual(r.qsos.map((q) => q.inicioUtc), ['2026-09-12T21:50:00Z', '2026-09-12T21:58:00Z', '2026-09-12T22:05:00Z']);
  assert.equal(r.qsos[1].banda, '40m');
  assert.equal(r.qsos[1].rstRec, '57');
  assert.equal(r.qsos[2].modo, 'CW');
  assert.equal(r.qsos[2].horaApuntada, '2026-09-13 00:05');
  assert.equal(r.qsos[2].referencia, 'local');
  assert.equal(r.qsos[0].origen, 'pasado-a-limpio');
  assert.deepEqual(r.errores.map((e) => e.linea), [4, 5]);
});

test('pasar a limpio en UTC', () => {
  const r = pasarALimpio([{ hora: '1714', indicativo: 'DL1ABC', banda: '40m', modo: 'SSB' }], { logId: 'l', fecha: '2026-09-12', referencia: 'utc' });
  assert.equal(r.qsos[0].inicioUtc, '2026-09-12T17:14:00Z');
});

test('pasar a limpio: frecuencias, modos ADIF y RST del modo', () => {
  assert.deepEqual(leerBandaPapel('40'), { banda: '40m' });
  assert.deepEqual(leerBandaPapel('70CM'), { banda: '70cm' });
  assert.deepEqual(leerBandaPapel('7.074'), { banda: '40m', frecuenciaMhz: 7.074 });
  assert.deepEqual(leerBandaPapel('145,500'), { banda: '2m', frecuenciaMhz: 145.5 });
  assert.equal(leerBandaPapel('8'), null);
  const r = pasarALimpio([
    { hora: '1000', indicativo: 'ea1aaa', banda: '14.074', modo: 'ft4' },
    { hora: '1005', indicativo: 'EA2/F5ABC', banda: '9', modo: 'SSB' },
    { hora: '1010', indicativo: 'EA 3', banda: '20' },
  ], { logId: 'l', fecha: '2026-09-12', referencia: 'utc' });
  assert.equal(r.qsos[0].modo, 'MFSK');
  assert.equal(r.qsos[0].submodo, 'FT4');
  assert.equal(r.qsos[0].rstEnv, '-10');
  assert.equal(r.qsos[0].frecuenciaMhz, 14.074);
  assert.deepEqual(r.errores.map((e) => e.linea), [2, 3]);
});

test('bandas y modos', () => {
  assert.equal(bandaDeFrecuencia(7.150), '40m');
  assert.equal(bandaDeFrecuencia(144.300), '2m');
  assert.equal(bandaDeFrecuencia(433.5), '70cm');
  assert.equal(bandaDeFrecuencia(8), null);
  assert.deepEqual(normalizarModo('usb'), { modo: 'SSB', submodo: 'USB' });
  assert.deepEqual(normalizarModo('FT4'), { modo: 'MFSK', submodo: 'FT4' });
  assert.deepEqual(normalizarModo('FT8'), { modo: 'FT8' });
  assert.equal(grupoModo('FM'), 'fonia');
  assert.equal(grupoModo('RTTY'), 'digital');
  assert.equal(grupoModo('DIGITALVOICE'), 'fonia');
  assert.deepEqual(normalizarModo('D-STAR'), { modo: 'DIGITALVOICE', submodo: 'DSTAR' });
  assert.deepEqual(normalizarModo('C4FM'), { modo: 'DIGITALVOICE', submodo: 'C4FM' }, 'MODE C4FM antiguo (obsoleto en ADIF)');
  assert.deepEqual(normalizarModo('DIGITALVOICE', 'p25'), { modo: 'DIGITALVOICE', submodo: 'P25' });
  assert.equal(nombreModo('MFSK', 'FT4'), 'FT4');
  assert.equal(nombreModo('DIGITALVOICE', 'DSTAR'), 'D-STAR');
  assert.equal(nombreModo('SSB', 'USB'), 'SSB');
  assert.equal(nombreModo('MFSK', 'JS8'), 'JS8');
});

test('grupos de bandas y bandas de concurso', () => {
  const nombres = (t: 'diario' | 'concurso', g?: GrupoBanda) => bandasElegibles(t, g).map((b) => b.nombre);
  assert.deepEqual(nombres('diario', 'LF/MF'), ['2190m', '630m', '160m']);
  assert.deepEqual(nombres('diario', 'HF'), ['80m', '60m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']);
  assert.deepEqual(nombres('concurso', 'HF'), ['80m', '40m', '20m', '15m', '10m'], 'sin WARC ni 60m');
  assert.deepEqual(nombres('concurso', 'VHF'), ['6m', '4m', '2m'], '1.25m es de la Región 2');
  assert.deepEqual(nombres('concurso', 'UHF'), ['70cm', '23cm', '13cm']);
  assert.deepEqual(nombres('concurso', 'SHF'), ['9cm', '6cm', '3cm', '1.25cm']);
  assert.ok(bandasElegibles('diario', 'VHF', { region1: false }).some((b) => b.nombre === '1.25m'));
  assert.deepEqual(BANDAS.filter((b) => b.warc).map((b) => b.nombre), ['30m', '17m', '12m']);
  assert.equal(bandaPermitida('concurso', '17m'), false);
  assert.equal(bandaPermitida('diario', '17m'), true);
  assert.equal(bandaPermitida('concurso', '40M'), true);
  assert.equal(bandaDeFrecuencia(10368.1), '3cm');
  assert.deepEqual(MODOS_ELEGIBLES.map((m) => m.nombre), ['SSB', 'AM', 'FM', 'DMR', 'C4FM', 'D-STAR', 'FreeDV', 'M17', 'P25', 'NXDN', 'FT8', 'FT4', 'RTTY', 'PSK31', 'PSK63', 'JS8', 'SSTV', 'CW']);
  // Cada modo del selector sale con su nombre corto y cae en una familia conocida.
  for (const m of MODOS_ELEGIBLES) {
    assert.equal(nombreModo(m.modo, m.submodo), m.nombre);
    assert.ok(TIPOS_MODO.some((t) => t.tipo === m.tipo));
  }
  assert.deepEqual(['SSB', 'CW', 'FT8', 'FT4', 'JS8', 'RTTY', 'PSK31', 'SSTV', 'DMR'].map((n) => rstPorDefecto(MODOS_ELEGIBLES.find((m) => m.nombre === n)!)),
    ['59', '599', '-10', '-10', '-10', '599', '599', '595', '59']);
});

const regla = (p: keyof typeof PLANTILLAS, extra: Partial<ReglaRepetidos> = {}): ReglaRepetidos => ({ ...PLANTILLAS[p], accion: 'avisar', ...extra });

// Ejemplo de la especificación: EA1AAA ya trabajado en 40m CW el sábado.
const sabado = qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T16:48:00Z', modo: 'CW', rstEnv: '599', rstRec: '579' });
const log = [sabado];
const ssbSabado = { indicativo: 'EA1AAA', banda: '40m', modo: 'SSB', inicioUtc: '2026-09-12T18:00:00Z' };
const cwDomingo = { indicativo: 'EA1AAA/P', banda: '40m', modo: 'CW', inicioUtc: '2026-09-13T09:00:00Z' };

test('plantillas de repetidos con el ejemplo de la especificación', () => {
  assert.equal(buscarRepetido(log, ssbSabado, regla('banda-modo-dia')), null);
  assert.equal(buscarRepetido(log, cwDomingo, regla('banda-modo-dia')), null);
  assert.equal(buscarRepetido(log, ssbSabado, regla('banda-modo')), null);
  assert.equal(buscarRepetido(log, cwDomingo, regla('banda-modo'))?.id, sabado.id);
  assert.equal(buscarRepetido(log, ssbSabado, regla('dia'))?.id, sabado.id);
  assert.equal(buscarRepetido(log, cwDomingo, regla('dia')), null);
  assert.equal(buscarRepetido(log, cwDomingo, regla('sin-repetidos'))?.id, sabado.id);
});

test('repetidos: prefijo distinto, modo agrupado, día local, borrados y acción', () => {
  assert.equal(buscarRepetido(log, { ...cwDomingo, indicativo: 'EA8/EA1AAA' }, regla('sin-repetidos')), null);
  const fonia = regla('banda-modo', { modo: 'grupo' });
  const conSsb = [qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T10:00:00Z', modo: 'SSB' })];
  assert.ok(buscarRepetido(conSsb, { ...ssbSabado, modo: 'AM' }, fonia));
  assert.equal(buscarRepetido(conSsb, { ...ssbSabado, modo: 'AM' }, regla('banda-modo')), null);
  // 23:30 UTC del 12 es ya día 13 en Madrid.
  const tarde = [qso({ indicativo: 'EA1AAA', inicioUtc: '2026-09-12T23:30:00Z' })];
  const manana = { ...ssbSabado, inicioUtc: '2026-09-13T08:00:00Z' };
  assert.equal(buscarRepetido(tarde, manana, regla('dia')), null);
  assert.ok(buscarRepetido(tarde, manana, regla('dia', { dia: 'local', zona: 'Europe/Madrid' })));
  assert.equal(buscarRepetido([{ ...sabado, borrado: '2026-09-12T17:00:00Z' }], cwDomingo, regla('sin-repetidos')), null);
  assert.equal(buscarRepetido(log, { ...sabado }, regla('sin-repetidos')), null, 'un QSO no es repetido de sí mismo');
  const d = decidirRepetido(log, cwDomingo, regla('sin-repetidos', { accion: 'bloquear' }));
  assert.ok(d.repetido && d.accion === 'bloquear' && d.anterior.inicioUtc === sabado.inicioUtc);
  assert.equal(vecesTrabajado([...log, ...conSsb], 'EA1AAA/M'), 2);
});
