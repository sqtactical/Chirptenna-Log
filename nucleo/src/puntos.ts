// Chirptenna Log — puntos y multiplicadores de concurso.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Las reglas salen de las bases de cada organizador (campo `bases`), leídas en diciembre de 2026.
// El resultado es la puntuación reclamada: el corrector del concurso puede quitar QSOs después.

import type { Intercambio, Log, PuntosPropios, Qso, ReglaRepetidos } from './tipos.ts';
import { indicativoBase, normalizar, resolverDxcc, type DatosEspeciales, type Resolucion, type TablaCty } from './indicativos.ts';
import { BANDAS } from './bandas.ts';
import { t } from './idioma.ts';

export type TipoMult = 'pais' | 'zona' | 'provincia' | 'distrito' | 'prefijo' | 'estado' | 'area' | 'municipio' | 'sede' | 'intercambio';
export interface Mult { tipo: TipoMult; valor: string }

export const NOMBRES_MULT: Record<TipoMult, string> = {
  pais: t('Países'), zona: t('Zonas'), provincia: t('Provincias'), distrito: t('Distritos'), prefijo: t('Prefijos'),
  estado: t('Estados y provincias W/VE'), area: t('Áreas de W, VE, JA y VK'), municipio: t('Municipios'),
  sede: t('Estaciones oficiales'), intercambio: t('Intercambios distintos'),
};

export type ClaveConcurso =
  | 'EA-MAJESTAD-CW' | 'EA-MAJESTAD-SSB' | 'CNCW' | 'CME' | 'EARTTY' | 'EA-PSK'
  | 'CQ-WW-CW' | 'CQ-WW-SSB' | 'CQ-WW-RTTY' | 'CQ-WPX-CW' | 'CQ-WPX-SSB' | 'CQ-WPX-RTTY'
  | 'ARRL-DX-CW' | 'ARRL-DX-SSB' | 'IARU-HF' | 'PROPIO';

/** Números DXCC de las entidades que las bases nombran. */
const ESPANA = new Set([281, 21, 29, 32]);
const USA = 291, CANADA = 1, JAPON = 339, AUSTRALIA = 150;

const PROVINCIA_DISTRITO: Record<string, string> = {};
for (const [d, lista] of Object.entries({
  EA1: 'AV BU C LE LO LU O OU P PO S SA SG SO VA ZA', EA2: 'BI HU NA SS TE VI Z', EA3: 'B GI L T', EA4: 'BA CC CR CU GU M TO',
  EA5: 'A AB CS MU V', EA6: 'IB', EA7: 'AL CA CO GR H J MA SE', EA8: 'GC TF', EA9: 'CE ML',
})) for (const p of lista.split(' ')) PROVINCIA_DISTRITO[p] = d;
export const PROVINCIAS: readonly string[] = Object.keys(PROVINCIA_DISTRITO);

/** 48 estados contiguos, DC y las 14 áreas de Canadá (Labrador aparte), con las siglas de la ARRL. */
const ESTADOS = new Set(('AL AZ AR CA CO CT DC DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY '
  + 'AB BC LB MB NB NF NS NT NU ON PE QC SK YT').split(' '));
/** Otras siglas que se oyen para la misma área. */
const ESTADO_ALIAS: Record<string, string> = { NL: 'NF', NWT: 'NT', PEI: 'PE', PQ: 'QC' };

const HF6 = ['160m', '80m', '40m', '20m', '15m', '10m'];
const HF5 = HF6.slice(1);
const BAJAS = new Set(['160m', '80m', '40m']);

interface Estacion {
  dxcc?: number;
  /** Prefijo de la entidad DXCC y, si la hay, el de la lista WAE (Sicilia, Escocia…). */
  pais: string;
  paisWae: string;
  continente: string;
  cq: number;
  itu: number;
}

interface Caso {
  q: Qso;
  /** La otra estación; null si no se sabe su país (/MM, prefijo desconocido). */
  el: Estacion | null;
  yo: Estacion;
  /** Intercambio recibido, en mayúsculas, separado en partes. */
  rec: string[];
  /** Lo que envía la propia estación (su provincia, su zona). */
  mio: string;
}
interface Valor { puntos: number; mults: Mult[]; aviso?: string }

export interface DefConcurso {
  clave: ClaveConcurso;
  nombre: string;
  grupo: 'espana' | 'mundo';
  /** Año o versión de las bases leídas y dónde están. */
  edicion: string;
  bases: string;
  bandas: string[];
  /** Modos por su nombre en el selector (MODOS_ELEGIBLES). */
  modos: string[];
  regla: Omit<ReglaRepetidos, 'accion'>;
  porBanda: boolean;
  tipos: TipoMult[];
  /** Lo que se envía según la propia estación. */
  intercambio: (yo: Estacion | null) => { tipo: Intercambio; envio?: string };
  valorar: (c: Caso) => Valor;
}

// ---------- piezas comunes ----------
const zonaValida = (s: string | undefined, max: number) => (s && /^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= max ? Number(s) : undefined);
const dos = (n: number) => String(n).padStart(2, '0');
const esEspana = (e: Estacion | null) => !!e?.dxcc && ESPANA.has(e.dxcc);
const esWve = (e: Estacion | null) => e?.dxcc === USA || e?.dxcc === CANADA;
const estadoDe = (rec: string[]) => rec.map((x) => ESTADO_ALIAS[x] ?? x).find((x) => ESTADOS.has(x));
const sinPais = () => t('no se sabe su país, así que no se le dan puntos');

/** Prefijo WPX: N8BJQ → N8, LY1000A → LY1000, PA/N8BJQ → PA0, XEFTJW → XE0, N8BJQ/4 → N4. */
export function prefijoWpx(indicativo: string): string {
  const partes = normalizar(indicativo).split('/').filter(Boolean);
  const base = indicativoBase(indicativo);
  if (!base) return '';
  const deBase = /^(.*\d)[A-Z]*$/.exec(base)?.[1] ?? '';
  const propio = deBase.length > 1 ? deBase : base.slice(0, 2) + '0';
  // Lo que manda en portable: una cifra cambia el distrito; otro prefijo pasa a ser el prefijo.
  const otra = partes.find((p) => p !== base && !/^(P|M|MM|AM|A|E|J|B|LH|QRP|QRPP)$/.test(p));
  if (!otra) return propio;
  if (/^\d$/.test(otra)) return propio.replace(/\d+$/, '') + otra;
  if (!/\d/.test(otra)) return otra.slice(0, 2) + '0';
  const corto = /^(.*\d)[A-Z]*$/.exec(otra)![1];
  return corto.length > 1 ? corto : otra;
}

/** Área de llamada de W, VE, JA y VK: K1AR → W1, VA3XX → VE3, VO1XX → VO1, 7K1XX → JA1. */
function areaDe(q: Qso, e: Estacion): string | undefined {
  const pais = { [USA]: 'W', [CANADA]: 'VE', [JAPON]: 'JA', [AUSTRALIA]: 'VK' }[e.dxcc ?? 0];
  if (!pais) return undefined;
  const base = indicativoBase(q.indicativo);
  const portable = /\/(\d)(?:\/|$)/.exec(normalizar(q.indicativo))?.[1];
  if (pais === 'JA' && !portable && /^7[K-N]/.test(base)) return 'JA1';
  const cifra = portable ?? /^(?:\d?[A-Z]+)(\d)/.exec(base)?.[1];
  if (!cifra) return undefined;
  const letras = pais === 'VE' && /^V[OY]/.test(base) ? base.slice(0, 2) : pais;
  return letras + cifra;
}

/** S.M. El Rey: provincias, países salvo los españoles y SMR. */
function rey({ q, el, yo, rec }: Caso): Valor {
  if (!el) return { puntos: 0, mults: [], aviso: sinPais() };
  const ea = esEspana(el);
  const puntos = esEspana(yo) ? (ea ? 2 : 1) : ea ? 3 : 1;
  if (!ea) return { puntos, mults: [{ tipo: 'pais', valor: el.pais }] };
  if (rec.includes('SMR')) return { puntos, mults: [{ tipo: 'sede', valor: 'SMR' }] };
  const p = rec.find((x) => x in PROVINCIA_DISTRITO);
  return p ? { puntos, mults: [{ tipo: 'provincia', valor: p }] } : { puntos, mults: [], aviso: avisoProvincia(q) };
}
const avisoProvincia = (q: Qso) => t('«{0}» no es una provincia: no cuenta como multiplicador', q.intercambioRec ?? '');

/** EA RTTY y EA PSK63: país (también los españoles), provincia, área de llamada y HQ. */
function eaDigital({ q, el, yo, rec }: Caso): Valor {
  if (!el) return { puntos: 0, mults: [], aviso: sinPais() };
  const ea = esEspana(el);
  const puntos = esEspana(yo) ? (ea ? 2 : 1) : ea ? 3 : 1;
  const mults: Mult[] = [{ tipo: 'pais', valor: el.pais }];
  const area = areaDe(q, el);
  if (area) mults.push({ tipo: 'area', valor: area });
  if (!ea) return { puntos, mults };
  if (rec.includes('HQ')) { mults.push({ tipo: 'sede', valor: 'HQ' }); return { puntos, mults }; }
  const p = rec.find((x) => x in PROVINCIA_DISTRITO);
  if (p) mults.push({ tipo: 'provincia', valor: p });
  return { puntos, mults, aviso: p ? undefined : avisoProvincia(q) };
}

function cncw({ q, el, rec, mio }: Caso): Valor {
  if (/\/(M|MM|AM)(\/|$)/.test(normalizar(q.indicativo))) return { puntos: 0, mults: [], aviso: t('las estaciones móviles no valen en este concurso') };
  if (rec.includes('SU')) return { puntos: 1, mults: [{ tipo: 'sede', valor: 'SU' }] };
  if (!esEspana(el)) return { puntos: 0, mults: [], aviso: t('solo valen estaciones españolas y socios de URE en el extranjero (SU)') };
  if (rec.includes('HQ')) return { puntos: 1, mults: [{ tipo: 'sede', valor: 'HQ' }] };
  const p = rec.find((x) => x in PROVINCIA_DISTRITO);
  if (!p) return { puntos: 1, mults: [], aviso: avisoProvincia(q) };
  const mults: Mult[] = [];
  if (p !== mio) mults.push({ tipo: 'provincia', valor: p });
  if (PROVINCIA_DISTRITO[p] !== PROVINCIA_DISTRITO[mio]) mults.push({ tipo: 'distrito', valor: PROVINCIA_DISTRITO[p] });
  return { puntos: 1, mults };
}

function cme({ q, el, rec }: Caso): Valor {
  if (!esEspana(el)) return { puntos: 1, mults: [] };
  if (rec.includes('HQ')) return { puntos: 1, mults: [{ tipo: 'sede', valor: 'HQ' }] };
  const dme = rec.find((x) => /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(x));
  return dme ? { puntos: 1, mults: [{ tipo: 'municipio', valor: dme }] }
    : { puntos: 1, mults: [], aviso: t('«{0}» no es una referencia DME (5 cifras): no cuenta como multiplicador', q.intercambioRec ?? '') };
}

/** CQ WW. Las /MM y los países desconocidos solo cuentan por la zona. */
const cqww = (rtty: boolean) => ({ el, yo, rec }: Caso): Valor => {
  const zona = zonaValida(rec.find((x) => /^\d+$/.test(x)), 40) ?? el?.cq;
  const mults: Mult[] = zona ? [{ tipo: 'zona', valor: dos(zona) }] : [];
  if (!el) return { puntos: 0, mults, aviso: sinPais() };
  mults.push({ tipo: 'pais', valor: el.paisWae });
  let aviso: string | undefined;
  if (rtty && esWve(el)) {
    const e = estadoDe(rec);
    if (e) mults.push({ tipo: 'estado', valor: e });
    else aviso = t('falta su estado o provincia (por ejemplo, 05 MA): no cuenta ese multiplicador');
  }
  if (el.paisWae === yo.paisWae) return { puntos: rtty ? 1 : 0, mults, aviso };
  if (el.continente !== yo.continente) return { puntos: 3, mults, aviso };
  return { puntos: rtty || yo.continente === 'NA' ? 2 : 1, mults, aviso };
};

const wpx = (rtty: boolean) => ({ q, el, yo }: Caso): Valor => {
  const mults: Mult[] = [{ tipo: 'prefijo', valor: prefijoWpx(q.indicativo) }];
  if (!el) return { puntos: 0, mults, aviso: sinPais() };
  const baja = BAJAS.has(q.banda) ? 2 : 1;
  if (el.paisWae === yo.paisWae) return { puntos: rtty ? baja : 1, mults };
  if (el.continente !== yo.continente) return { puntos: 3 * baja, mults };
  return { puntos: (rtty || yo.continente === 'NA' ? 2 : 1) * baja, mults };
};

/** ARRL DX: fuera de W/VE solo cuentan los W/VE, por estado o provincia; en W/VE, los países DX. */
function arrlDx({ q, el, yo, rec }: Caso): Valor {
  if (!el) return { puntos: 0, mults: [], aviso: sinPais() };
  if (esWve(yo)) return esWve(el) ? { puntos: 0, mults: [] } : { puntos: 3, mults: [{ tipo: 'pais', valor: el.pais }] };
  if (!esWve(el)) return { puntos: 0, mults: [], aviso: t('en el ARRL DX solo puntúan Estados Unidos y Canadá') };
  const e = estadoDe(rec);
  return e ? { puntos: 3, mults: [{ tipo: 'estado', valor: e }] }
    : { puntos: 3, mults: [], aviso: t('«{0}» no es un estado o provincia: no cuenta como multiplicador', q.intercambioRec ?? '') };
}

/** IARU HF: las sedes (HQ) y los cargos valen 1 punto y son multiplicador aparte de las zonas. */
function iaru({ el, yo, rec, mio }: Caso): Valor {
  const letras = rec.find((x) => /^(?=.*[A-Z])[A-Z0-9]{1,8}$/.test(x));
  if (letras) return { puntos: 1, mults: [{ tipo: 'sede', valor: letras }] };
  const zona = zonaValida(rec[0], 90) ?? el?.itu;
  const mults: Mult[] = zona ? [{ tipo: 'zona', valor: dos(zona) }] : [];
  if (!el || !zona) return { puntos: 0, mults, aviso: sinPais() };
  const miZona = zonaValida(mio, 90) ?? yo.itu;
  return { puntos: zona === miZona ? 1 : el.continente === yo.continente ? 3 : 5, mults };
}

// ---------- los concursos ----------
const UNA_POR_BANDA = { banda: true, modo: 'no', dia: 'no' } as const;
const ure = (ruta: string) => ({ edicion: '2026', bases: `https://concursos.ure.es/${ruta}/bases/`, grupo: 'espana' as const, regla: UNA_POR_BANDA, porBanda: true });
const provinciaOSerie = (yo: Estacion | null) => (esEspana(yo) ? { tipo: 'rst-provincia' as const } : { tipo: 'rst-serie' as const });
const zonaCq = (yo: Estacion | null) => ({ tipo: 'rst-zona' as const, envio: yo ? dos(yo.cq) : undefined });
const SERIE = () => ({ tipo: 'rst-serie' as const });
const arrl = { edicion: '2.0 (2024)', bases: 'https://contests.arrl.org/ContestRules/DX-Rules.pdf', grupo: 'mundo' as const, regla: UNA_POR_BANDA, porBanda: true,
  bandas: HF6, tipos: ['estado', 'pais'] as TipoMult[], valorar: arrlDx, intercambio: (yo: Estacion | null) => ({ tipo: 'rst-otro' as const, envio: esWve(yo) ? undefined : '100' }) };

export const CONCURSOS: readonly DefConcurso[] = [
  { clave: 'EA-MAJESTAD-CW', nombre: 'S.M. El Rey de España CW', ...ure('s-m-el-rey-de-espana-cw'), bandas: HF6, modos: ['CW'], tipos: ['provincia', 'pais', 'sede'], intercambio: provinciaOSerie, valorar: rey },
  { clave: 'EA-MAJESTAD-SSB', nombre: 'S.M. El Rey de España SSB', ...ure('s-m-el-rey-de-espana-ssb'), bandas: HF6, modos: ['SSB'], tipos: ['provincia', 'pais', 'sede'], intercambio: provinciaOSerie, valorar: rey },
  // Un QSO por banda en cada periodo: el sábado de 12 a 23 y el domingo de 5 a 12 UTC, o sea, uno por día UTC.
  { clave: 'CNCW', nombre: 'Concurso Nacional de Telegrafía (CNCW)', ...ure('cncw'), regla: { banda: true, modo: 'no', dia: 'utc' }, bandas: HF5, modos: ['CW'], tipos: ['provincia', 'distrito', 'sede'], intercambio: (yo) => (esEspana(yo) ? { tipo: 'rst-provincia' } : { tipo: 'rst-provincia', envio: 'SU' }), valorar: cncw },
  { clave: 'CME', nombre: 'Concurso Municipios Españoles (CME)', ...ure('cme'), bandas: HF5, modos: ['SSB'], tipos: ['municipio', 'sede'], intercambio: (yo) => (esEspana(yo) ? { tipo: 'rst-otro' } : { tipo: 'rst-serie' as const }), valorar: cme },
  { clave: 'EARTTY', nombre: 'EA RTTY', ...ure('eartty'), bandas: HF5, modos: ['RTTY'], tipos: ['pais', 'provincia', 'area', 'sede'], intercambio: provinciaOSerie, valorar: eaDigital },
  { clave: 'EA-PSK', nombre: 'EA PSK63', ...ure('eapsk63'), bandas: HF5, modos: ['PSK63'], tipos: ['pais', 'provincia', 'area', 'sede'], intercambio: provinciaOSerie, valorar: eaDigital },
  ...(['CW', 'SSB'] as const).map((m): DefConcurso => ({ clave: `CQ-WW-${m}`, nombre: `CQ WW DX ${m}`, grupo: 'mundo', edicion: '2026', bases: 'https://cqww.com/rules/', bandas: HF6, modos: [m], regla: UNA_POR_BANDA, porBanda: true, tipos: ['zona', 'pais'], intercambio: zonaCq, valorar: cqww(false) })),
  { clave: 'CQ-WW-RTTY', nombre: 'CQ WW DX RTTY', grupo: 'mundo', edicion: '2026', bases: 'https://cqwwrtty.com/rules/', bandas: HF5, modos: ['RTTY'], regla: UNA_POR_BANDA, porBanda: true, tipos: ['zona', 'pais', 'estado'], intercambio: zonaCq, valorar: cqww(true) },
  ...(['CW', 'SSB'] as const).map((m): DefConcurso => ({ clave: `CQ-WPX-${m}`, nombre: `CQ WPX ${m}`, grupo: 'mundo', edicion: '2026', bases: 'https://cqwpx.com/rules/', bandas: HF6, modos: [m], regla: UNA_POR_BANDA, porBanda: false, tipos: ['prefijo'], intercambio: SERIE, valorar: wpx(false) })),
  { clave: 'CQ-WPX-RTTY', nombre: 'CQ WPX RTTY', grupo: 'mundo', edicion: '2026', bases: 'https://cqwpxrtty.com/rules/', bandas: HF5, modos: ['RTTY'], regla: UNA_POR_BANDA, porBanda: false, tipos: ['prefijo'], intercambio: SERIE, valorar: wpx(true) },
  { ...arrl, clave: 'ARRL-DX-CW', nombre: 'ARRL DX CW', modos: ['CW'] },
  { ...arrl, clave: 'ARRL-DX-SSB', nombre: 'ARRL DX SSB', modos: ['SSB'] },
  { clave: 'IARU-HF', nombre: 'IARU HF World Championship', grupo: 'mundo', edicion: '1.21', bases: 'https://contests.arrl.org/ContestRules/IARU-HF-Rules.pdf', bandas: HF6, modos: ['SSB', 'CW'], regla: { banda: true, modo: 'grupo', dia: 'no' }, porBanda: true, tipos: ['zona', 'sede'], intercambio: (yo) => ({ tipo: 'rst-zona', envio: yo ? dos(yo.itu) : undefined }), valorar: iaru },
];

export const PUNTOS_PROPIOS: PuntosPropios = { mismoPais: 1, otroPais: 1, otroContinente: 1, mult: 'ninguno', porBanda: true };
/** Multiplicadores que se pueden elegir en una fórmula propia. */
export const MULTS_PROPIOS: readonly PuntosPropios['mult'][] = ['ninguno', 'pais', 'provincia', 'prefijo', 'zona', 'intercambio'];

export const defConcurso = (clave?: string): DefConcurso | undefined => CONCURSOS.find((c) => c.clave === clave);

function valorarPropio(p: PuntosPropios, { q, el, yo, rec }: Caso): Valor {
  const mults: Mult[] = [];
  let aviso: string | undefined;
  if (p.mult === 'pais' && el) mults.push({ tipo: 'pais', valor: el.pais });
  if (p.mult === 'prefijo') mults.push({ tipo: 'prefijo', valor: prefijoWpx(q.indicativo) });
  if (p.mult === 'zona') { const z = zonaValida(rec.find((x) => /^\d+$/.test(x)), 40) ?? el?.cq; if (z) mults.push({ tipo: 'zona', valor: dos(z) }); }
  if (p.mult === 'intercambio' && rec.length) mults.push({ tipo: 'intercambio', valor: rec.join(' ') });
  if (p.mult === 'provincia') {
    const x = rec.find((v) => v in PROVINCIA_DISTRITO);
    if (x) mults.push({ tipo: 'provincia', valor: x }); else if (esEspana(el)) aviso = avisoProvincia(q);
  }
  const iguales = p.mismoPais === p.otroPais && p.otroPais === p.otroContinente;
  if (!el) return { puntos: iguales ? p.mismoPais : 0, mults, aviso: iguales ? aviso : sinPais() };
  return { puntos: el.pais === yo.pais ? p.mismoPais : el.continente === yo.continente ? p.otroPais : p.otroContinente, mults, aviso };
}

// ---------- cálculo ----------
export interface Tablas { cty: TablaCty; especiales?: DatosEspeciales }

function estacion(r: Resolucion | null): Estacion | null {
  if (!r) return null;
  return { dxcc: r.entidad.dxcc, pais: r.entidad.prefijo, paisWae: (r.wae ?? r.entidad).prefijo, continente: (r.wae ?? r.entidad).continente, cq: r.cq, itu: r.itu };
}

const cache = new WeakMap<TablaCty, Map<string, Estacion | null>>();
function resolver(tablas: Tablas, indicativo: string): Estacion | null {
  let m = cache.get(tablas.cty);
  if (!m) cache.set(tablas.cty, m = new Map());
  const k = normalizar(indicativo);
  let e = m.get(k);
  if (e === undefined) m.set(k, e = estacion(resolverDxcc(tablas.cty, k, tablas.especiales)));
  return e;
}

/** Qué intercambio pide un concurso a esta estación y qué se envía, si se puede saber (la zona). */
export function intercambioDe(def: DefConcurso, indicativo: string, tablas: Tablas): { tipo: Intercambio; envio?: string } {
  return def.intercambio(resolver(tablas, indicativo));
}

export interface Puntos {
  /** Suma de puntos de los QSOs válidos. */
  puntos: number;
  /** Suma de multiplicadores (por banda si las bases lo dicen). */
  mults: number;
  /** Si la fórmula no lleva multiplicadores, el total son los puntos. */
  conMults: boolean;
  total: number;
  porTipo: { tipo: TipoMult; n: number }[];
  porBanda: { banda: string; qsos: number; puntos: number; mults: number }[];
  /** Puntos de cada QSO y los multiplicadores que estrenó. */
  porQso: Map<string, { puntos: number; nuevos: Mult[] }>;
  /** QSOs que no puntúan del todo y por qué. */
  avisos: { qso: Qso; motivo: string }[];
  /** Algo de la propia estación que falta para puntuar bien. */
  faltaPropio?: string;
}

/** Puntúa un log. Devuelve null si el log no tiene fórmula elegida. */
export function crearPuntuador(log: Log, tablas: Tablas): { calcular: (qsos: readonly Qso[]) => Puntos; siguiente: (q: Qso) => { puntos: number; nuevos: Mult[] } } | null {
  const conf = log.puntuacion;
  if (!conf || log.tipo !== 'concurso' || log.actividad === 'activacion') return null;
  const def = defConcurso(conf.concurso);
  const propios = { ...PUNTOS_PROPIOS, ...conf.propio };
  if (!def && conf.concurso !== 'PROPIO') return null;
  const yo = resolver(tablas, log.indicativoEstacion);
  const porBanda = def ? def.porBanda : propios.porBanda;
  const tipos: TipoMult[] = def ? def.tipos : propios.mult === 'ninguno' ? [] : [propios.mult];
  const bandas = def && new Set(def.bandas);
  let vistos = new Set<string>();
  let mio = '';

  const clave = (m: Mult, q: Qso) => `${porBanda ? q.banda : ''}|${m.tipo}|${m.valor}`;
  const valorar = (q: Qso): Valor => {
    if (!yo) return { puntos: 0, mults: [] };
    if (bandas && !bandas.has(q.banda)) return { puntos: 0, mults: [], aviso: t('{0} no es una banda de este concurso', q.banda) };
    if (def && !def.modos.includes(modoConcurso(q))) return { puntos: 0, mults: [], aviso: t('{0} no es un modo de este concurso', modoConcurso(q)) };
    const caso: Caso = { q, yo, mio, el: resolver(tablas, q.indicativo), rec: normalizarIntercambio(q.intercambioRec) };
    return def ? def.valorar(caso) : valorarPropio(propios, caso);
  };
  const estrenar = (v: Valor, q: Qso, set: Set<string>) => v.mults.filter((m) => { const k = clave(m, q); if (set.has(k)) return false; set.add(k); return true; });

  return {
    calcular(qsos) {
      const validos = qsos.filter((q) => !q.borrado && !q.repetido).sort((a, b) => a.inicioUtc.localeCompare(b.inicioUtc));
      mio = normalizarIntercambio(log.intercambioEnviado || validos.findLast((q) => q.intercambioEnv)?.intercambioEnv)[0] ?? '';
      vistos = new Set();
      const porQso: Puntos['porQso'] = new Map();
      const avisos: Puntos['avisos'] = [];
      const cuentaTipo = new Map<TipoMult, number>();
      const cuentaBanda = new Map<string, { banda: string; qsos: number; puntos: number; mults: number }>();
      let puntos = 0, mults = 0;
      for (const q of validos) {
        const v = valorar(q);
        const nuevos = estrenar(v, q, vistos);
        porQso.set(q.id, { puntos: v.puntos, nuevos });
        if (v.aviso) avisos.push({ qso: q, motivo: v.aviso });
        puntos += v.puntos; mults += nuevos.length;
        for (const m of nuevos) cuentaTipo.set(m.tipo, (cuentaTipo.get(m.tipo) ?? 0) + 1);
        const b = cuentaBanda.get(q.banda) ?? { banda: q.banda, qsos: 0, puntos: 0, mults: 0 };
        b.qsos++; b.puntos += v.puntos; b.mults += nuevos.length;
        cuentaBanda.set(q.banda, b);
      }
      const orden = BANDAS.map((b) => b.nombre);
      const faltaPropio = !yo ? t('No se sabe el país de {0}, así que no se puede puntuar.', log.indicativoEstacion)
        : conf.concurso === 'CNCW' && esEspana(yo) && !(mio in PROVINCIA_DISTRITO) ? t('Pon tu provincia en «Lo que envías»: la propia y su distrito no cuentan como multiplicador.')
          : undefined;
      return {
        puntos, mults, conMults: tipos.length > 0, total: tipos.length ? puntos * mults : puntos,
        porTipo: tipos.map((tipo) => ({ tipo, n: cuentaTipo.get(tipo) ?? 0 })).filter((x) => x.n > 0 || tipos.length <= 3),
        porBanda: [...cuentaBanda.values()].sort((a, b) => orden.indexOf(a.banda) - orden.indexOf(b.banda)),
        porQso, avisos, faltaPropio,
      };
    },
    /** Lo que daría un QSO aún sin guardar, con los multiplicadores del último cálculo. */
    siguiente(q) {
      const v = valorar(q);
      return { puntos: v.puntos, nuevos: v.mults.filter((m) => !vistos.has(clave(m, q))) };
    },
  };
}

export function puntuarLog(log: Log, qsos: readonly Qso[], tablas: Tablas): Puntos | null {
  return crearPuntuador(log, tablas)?.calcular(qsos) ?? null;
}

const normalizarIntercambio = (s?: string) => (s ?? '').toUpperCase().split(/[\s,;/-]+/).filter(Boolean);
/** Nombre del modo como en el selector: SSB (también USB y LSB), CW, RTTY, PSK63… */
const modoConcurso = (q: Qso) => { const m = q.modo.toUpperCase(); return m === 'PSK' && q.submodo ? q.submodo.toUpperCase().replace(/^BPSK/, 'PSK') : m; };

/** Título de las columnas del intercambio en las pantallas. */
export const etiquetaIntercambio = (i?: Intercambio): string => (i === 'rst-serie' ? 'N.º' : i === 'rst-zona' ? t('Zona') : i === 'rst-otro' ? t('Interc.') : t('Prov.'));
