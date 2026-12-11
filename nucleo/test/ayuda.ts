// Datos de prueba. Las tablas son extractos pequeños escritos a mano con el formato de cty.dat y
// cty.csv; no son copias de los archivos de AD1C.
import fs from 'node:fs';
import type { Log, Perfil, Qso } from '../src/tipos.ts';
import { leerCtyDat, leerCtyCsv, type DatosEspeciales } from '../src/indicativos.ts';

export const CTY_DAT = `Spain:                    14:  37:  EU:   40.32:     3.43:    -1.0:  EA:
    AM,AN,AO,EA,EB,EC,ED,EE,EF,EG,EH;
Balearic Islands:         14:  37:  EU:   39.60:    -2.95:    -1.0:  EA6:
    AM6,AN6,AO6,EA6,EB6,EC6,ED6,EE6,EF6,EG6,EH6;
Canary Islands:           33:  36:  AF:   28.32:    15.85:     0.0:  EA8:
    AM8,AN8,AO8,EA8,EB8,EC8,ED8,EE8,EF8,EG8,EH8,=EA5ZZZ/CAN;
Fed. Rep. of Germany:     14:  28:  EU:   51.00:   -10.00:    -1.0:  DL:
    DA,DB,DC,DD,DE,DF,DG,DH,DI,DJ,DK,DL,DM,DN,DO,DP,DQ,DR;
United States:            05:  08:  NA:   37.53:    91.67:     5.0:  K:
    AA,AB,K,N,W,KH6(31)[61];
Spratly Islands:          26:  50:  AS:    9.88:  -114.23:    -8.0:  1S:
    1S,9M0,BM9S,=DU0K;
`;

export const CTY_CSV = [
  'EA,Spain,281,EU,14,37,40.32,3.43,-1.0,AM AN AO EA EB EC ED EE EF EG EH;',
  'EA6,Balearic Islands,21,EU,14,37,39.60,-2.95,-1.0,AM6 AN6 AO6 EA6 EB6 EC6 ED6 EE6 EF6 EG6 EH6;',
  'EA8,Canary Islands,29,AF,33,36,28.32,15.85,0.0,AM8 AN8 AO8 EA8 EB8 EC8 ED8 EE8 EF8 EG8 EH8 =EA5ZZZ/CAN;',
  'DL,Fed. Rep. of Germany,230,EU,14,28,51.00,-10.00,-1.0,DA DB DC DD DE DF DG DH DI DJ DK DL DM DN DO DP DQ DR;',
  'K,United States,291,NA,05,08,37.53,91.67,5.0,AA AB K N W KH6(31)[61];',
  '1S,Spratly Islands,247,AS,26,50,9.88,-114.23,-8.0,1S 9M0 BM9S =DU0K;',
].join('\r\n');

export const tablaDat = () => leerCtyDat(CTY_DAT);
export const tablaCsv = () => leerCtyCsv(CTY_CSV);

export const especiales = (): DatosEspeciales =>
  JSON.parse(fs.readFileSync(new URL('../../datos/especiales.json', import.meta.url), 'utf8'));

export const perfil: Perfil = { indicativo: 'EA5XXX', locator: 'IM98', idioma: 'es' };

export const logConcurso: Log = {
  id: 'log-feria', tipo: 'concurso', nombre: 'Feria de Albacete', indicativoEstacion: 'AM5FAB',
  club: 'EB5RCA', intercambio: 'rst', estado: 'abierto',
  cabeceraCabrillo: { contest: 'FERIA-ALBACETE', categoryPower: 'LOW', categoryStation: 'PORTABLE' },
};

export const logDiario: Log = { id: 'log-diario', tipo: 'diario', nombre: 'Diario', indicativoEstacion: 'EA5XXX', estado: 'abierto' };

let n = 0;
export function qso(p: Partial<Qso> & Pick<Qso, 'indicativo' | 'inicioUtc'>): Qso {
  return { id: `q${++n}`, logId: 'log-feria', banda: '40m', modo: 'SSB', rstEnv: '59', rstRec: '59', origen: 'tecleado', ...p };
}
