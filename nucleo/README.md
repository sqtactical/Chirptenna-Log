# Núcleo de Chirptenna Log

TypeScript puro, sin interfaz y sin dependencias. Es el mismo en la versión de escritorio y en la web.

| Módulo | Qué hace |
| --- | --- |
| `tipos.ts` | Perfil, log, QSO y regla de repetidos |
| `bandas.ts` | Bandas ADIF, banda a partir de la frecuencia, modos y submodos |
| `indicativos.ts` | Lee `cty.dat` y `cty.csv`, resuelve el DXCC, indicativo base, QRZ, especiales y rareza |
| `horas.ts` | UTC y hora local (horario de verano europeo), pasar a limpio logs en papel |
| `repetidos.ts` | Plantillas y reglas de repetidos |
| `adif.ts` | Exportar `.adi` y `.adx`, leer ADIF y analizar una importación |
| `cabrillo.ts` | Exportar Cabrillo 3.0 |
| `csv.ts` | Exportar CSV para hojas de cálculo |

## Tests

Hace falta Node 23.6 o posterior, que ejecuta TypeScript directamente:

```
cd nucleo
npm test
```

## DXCC

`cty.dat` no trae el número de entidad DXCC de ADIF; `cty.csv`, de la misma página y con la misma licencia, sí. El programa usará `cty.csv` para poder rellenar el campo `DXCC` al exportar.
