# Cómo se calcula rareza.json

`rareza.json` dice qué entidades DXCC son «muy raro» o «raro» para el aviso que muestra Chirptenna Log al guardar un QSO. La lista la calcula este proyecto a partir de datos abiertos; no copia ninguna lista de terceros. Se publica bajo la misma licencia que el programa, **AGPL-3.0-or-later**.

## Fuentes

- **Reverse Beacon Network (RBN)**, [datos en bruto](https://www.reversebeacon.net/raw_data/): un zip con un CSV por cada día UTC. La RBN los ofrece libremente para estudio y análisis y pide a cambio compartir los resultados con su comunidad. Solo se publican recuentos por entidad, nunca los avisos originales.
- **cty.dat de AD1C** ([country-files.com](https://www.country-files.com/), licencia MIT): el mismo archivo que usa el programa para saber la entidad de cada indicativo.

## Cálculo

1. Se leen los 365 días que acaban ayer (UTC).
2. Se descartan las balizas: solo cuentan los avisos de tipo `CQ` o `DX` (columna `mode`), nunca `BEACON` ni `NCDXF B`, ni los indicativos acabados en `/B`. Las balizas transmiten todo el día y harían parecer activas entidades como Hong Kong (VR2B) o Sri Lanka (4S7B). En un día normal son unos 38.000 de 490.000 avisos.
3. Para cada día, se agrupan los avisos por estación oída (columna `dx`) y se cuentan los skimmers distintos que la oyeron (columna `callsign`).
4. Un indicativo cuenta ese día solo si lo oyeron **al menos 3 skimmers distintos**. Así se descartan los indicativos mal decodificados. Con 2 skimmers todavía colaban errores frecuentes (Palmyra y Jarvis salía 65 días por indicativos como AH55M); con 3 baja a 27, y con 5 se empiezan a perder activaciones reales (Tristán de Acuña bajaba de 50 a 40 días).
5. Cada indicativo se resuelve a su entidad con cty.dat, con las mismas reglas que el programa: excepciones exactas, sufijos que no cambian de entidad (/P, /M, /QRP…), sufijo de una cifra que cambia de distrito, prefijo delante que manda. /MM y /AM no cuentan.
6. Para cada entidad se cuentan los **días distintos** en que se oyó al menos un indicativo suyo.
7. Nivel calculado:
   - menos de **10** días: «muy raro»;
   - menos de **60** días: «raro»;
   - el resto: sin aviso.
8. Se aplican las correcciones de `correcciones.json`. Cada fila corregida guarda también el nivel calculado, para que se vea la diferencia.

Las entidades solo WAE de cty.dat (prefijo con `*`, como Sicilia) no son DXCC y no salen en la lista.

## Limitaciones conocidas

- Los archivos de la RBN traen **CW y RTTY** (el 7 de diciembre de 2026: 487.266 avisos de CW y 2.249 de RTTY; ninguno de FT8 ni de fonía). Una entidad activa sobre todo en fonía o FT8 puede salir más rara de lo que es.
- Una **expedición grande** llena muchos días de un año concreto, aunque la entidad siga siendo rara el resto del tiempo.
- Mide **actividad**, no demanda: una entidad con un solo residente muy activo saldrá como común, y es correcto, porque se puede trabajar.

Estos casos se arreglan con correcciones a mano.

## Correcciones a mano

Cada corrección en `correcciones.json` lleva:

```json
{ "prefijo": "3Y/b", "nivel": "muy raro", "motivo": "expedición en 2026; sin actividad el resto del año", "fuente": "https://…" }
```

- `prefijo`: el prefijo principal de la entidad en cty.dat.
- `nivel`: `"muy raro"`, `"raro"` o `null`.
- `motivo` y `fuente`: obligatorios. La fuente debe ser primaria (anuncio de la expedición, autoridad de telecomunicaciones, lista de entidades de la ARRL…).

**No se aceptan datos copiados de listas de terceros** (Club Log, GDXF, ARRL, DX Magazine…). Están protegidas por derechos de autor o por el derecho sobre bases de datos, y no tienen licencia compatible.

## Cómo regenerarla

Hace falta Node 18 o posterior y cty.dat descargado.

```
node rareza.mjs --cty cty.dat --correcciones correcciones.json --salida rareza.json
```

La primera vez descarga unos 365 zips (unos 5 MB un día normal y hasta 90 MB en días de concurso) a `./cache-rbn`, con una pausa de 2 segundos entre descargas. Las siguientes veces solo descarga los que falten. Leer cada día lleva alrededor de un segundo. Opciones: `--desde`, `--hasta`, `--muy-raro`, `--raro`, `--skimmers`, `--pausa`, `--sin-descarga`.

Se regenera una vez al año. Después, los resultados se comparten con la comunidad de la RBN, como piden.
