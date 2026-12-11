# Núcleo de Chirptenna Log

TypeScript puro, sin interfaz y sin dependencias. Es el mismo en la versión de escritorio y en la web.

| Módulo | Qué hace |
| --- | --- |
| `tipos.ts` | Perfil, log, QSO y regla de repetidos |
| `bandas.ts` | Bandas ADIF de LF a SHF por grupos, bandas permitidas en concursos (sin WARC ni 60 m), modos del selector y submodos |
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

El programa usa `cty.csv` ([`datos/cty/`](../datos/cty/)): es la misma tabla que `cty.dat`, pero trae el número de entidad DXCC de ADIF, que hace falta para rellenar el campo `DXCC` y para pasar las entidades solo WAE (Sicilia) a su entidad DXCC (Italia). `leerCtyDat` sigue disponible para la herramienta de rareza.
