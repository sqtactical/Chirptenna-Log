# Núcleo de Chirptenna Log

TypeScript puro, sin interfaz y sin dependencias. Es el mismo en la versión de escritorio y en la web.

| Módulo | Qué hace |
| --- | --- |
| `tipos.ts` | Perfil, log, QSO y regla de repetidos |
| `version.ts` | Nombre y versión del programa (la web y la imagen para compartir la leen de aquí) |
| `bandas.ts` | Bandas ADIF de LF a SHF por grupos, bandas permitidas en concursos (sin WARC ni 60 m), modos del selector por familia (`TIPOS_MODO`), submodos y RST por defecto de cada modo |
| `indicativos.ts` | Lee `cty.dat` y `cty.csv`, resuelve el DXCC (con las coordenadas de cada entidad), indicativo base, QRZ, especiales y rareza |
| `horas.ts` | UTC y hora local (horario de verano europeo), pasar a limpio logs en papel (banda o frecuencia, modo ADIF y RST del modo) |
| `copia.ts` | Copia de seguridad completa en JSON: crear, leer y comprobar, y qué añadiría restaurarla |
| `referencias.ts` | Referencias POTA, SOTA y WWFF (formato y programa), activaciones, y locator Maidenhead con distancia y rumbo |
| `confirmaciones.ts` | Empareja un informe de LoTW o un ADIF de QRZ con los QSOs y marca subidos y confirmados |
| `lotw.ts` | LoTW: argumentos y resultado de TQSL, URL y lectura del informe de confirmaciones |
| `qrz.ts` | QRZ Logbook: cuerpo de las peticiones, lectura de respuestas, subida y confirmados |
| `trabajado.ts` | «Trabajado antes» de un indicativo y su país por banda y familia de modo, para la ficha del diario |
| `resumen.ts` | Resumen de un concurso: válidos, repetidos, estaciones, países, banda × familia de modo, ritmo por hora y qué revisar |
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

| Archivo | Qué prueba |
| --- | --- |
| `test/indicativos.test.ts` | DXCC con prefijos y sufijos, especiales, rareza y QRZ, con una tabla de ejemplo |
| `test/cty-real.test.ts` | El `cty.csv` real: números DXCC, entidades WAE, coordenadas y los ejemplos de la especificación |
| `test/horas-repetidos.test.ts` | Bandas y modos, hora local, pasar a limpio y reglas de repetidos |
| `test/copia.test.ts` | Copia completa: ida y vuelta, archivos no válidos y restaurar con el diario único |
| `test/resumen.test.ts` | Resumen de concurso y familia de modo de cada QSO |
| `test/formatos.test.ts` | ADIF, ADX, Cabrillo, CSV e importación ADIF |

GitHub Actions los pasa en cada `push` y en cada pull request; si fallan, la web no se publica.

## DXCC

El programa usa `cty.csv` ([`datos/cty/`](../datos/cty/)): es la misma tabla que `cty.dat`, pero trae el número de entidad DXCC de ADIF, que hace falta para rellenar el campo `DXCC` y para pasar las entidades solo WAE (Sicilia) a su entidad DXCC (Italia). `leerCtyDat` sigue disponible para la herramienta de rareza.

`cty.csv` trae la longitud con el oeste en positivo; `leerCtyCsv` la cambia de signo, así que en `Entidad` el este y el norte son positivos, como en cualquier mapa.
