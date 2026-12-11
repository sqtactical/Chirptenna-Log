<p align="center"><img src="marca/png/icon-256.png" width="160" alt="Logo de Chirptenna Log: un grillo con un libro de guardia, un lápiz y una QSL"></p>

# Chirptenna Log

Logbook de radioaficionado de código abierto para un solo operador: el log del día a día y concursos o activaciones sencillas. Funcionará como programa instalado, como `.exe` portable y como web en github.io, sin conexión y sin cuentas.

> **Estado: 0.1-alfa en desarrollo.** Aún no hay programa que instalar. Ya está el [núcleo](nucleo/) que lee y escribe ADIF, Cabrillo y CSV, resuelve el DXCC y aplica las reglas de repetidos, con sus tests. Además están la especificación de la versión 0.1, los datos que usará el programa (rareza de entidades DXCC e indicativos especiales) y la marca.

## Qué hará la v0.1

- Entrada rápida de QSOs con detección de repetidos según las reglas de cada concurso.
- País DXCC al escribir el indicativo, con prefijos y sufijos (`DL/EA4XYZ`, `EA5XXX/P`, `EA8/EA5XXX`).
- Aviso de DXCC raro y muy raro, y de indicativo especial o de concurso (`AM`, `AO`, `EG`, `ED`, `TM`, `GB`, 1x1 de EE. UU.…).
- Bandas de LF a SHF por grupos (LF/MF, HF, VHF, UHF, SHF), sin WARC ni 60 m en concursos, y modos FT8, FT4, CW, SSB, AM, FM, DMR, C4FM, D-STAR, P25 y NXDN.
- Exportar ADIF 3.1.8 (`.adi` y `.adx`), Cabrillo 3.0 y CSV; importar ADIF.
- Pasar a limpio logs en papel, en hora local o UTC.
- Temas claro, oscuro y noche (solo rojo, para no perder la visión nocturna).
- Botón para abrir el indicativo en QRZ.

Todo el detalle está en [docs/especificacion.md](docs/especificacion.md).

## Contenido

| Carpeta | Qué hay |
| --- | --- |
| [`docs/`](docs/) | Especificación de la v0.1 |
| [`nucleo/`](nucleo/) | Núcleo en TypeScript: modelo de datos, DXCC, repetidos, horas, ADIF, Cabrillo y CSV |
| [`datos/cty/`](datos/cty/) | `cty.csv` de AD1C (prefijos y entidades DXCC), con su [licencia MIT](datos/cty/LICENCIA.txt) |
| [`datos/especiales.json`](datos/especiales.json) | Reglas de indicativos especiales y de concurso por país, cada una con su fuente oficial |
| [`herramientas/rareza/`](herramientas/rareza/) | Script que calcula `rareza.json` a partir de los datos de la Reverse Beacon Network, la lista generada, las correcciones a mano y el [método](herramientas/rareza/METODO.md) |
| [`marca/`](marca/) | Logo en SVG (normal, simplificado y modo noche), PNG de 16 a 1024 px, `favicon.ico` e `icon.ico` |

Falta `app/`, con la interfaz y el empaquetado con Tauri, que llega en la 0.1-beta.

## Lista de rareza

Ninguna lista de DXCC «más buscados» tiene una licencia que permita incluirla en un programa libre, así que Chirptenna Log calcula la suya: cuenta en cuántos días del último año se oyó cada entidad en la Reverse Beacon Network. Para regenerarla hace falta Node 18 o posterior y el `cty.dat` de [country-files.com](https://www.country-files.com/):

```
cd herramientas/rareza
node rareza.mjs --cty cty.dat --correcciones correcciones.json --salida rareza.json
```

La primera vez descarga un año de datos de la RBN (varios GB), que se guardan en `cache-rbn/` y no se suben al repositorio. Los detalles están en [METODO.md](herramientas/rareza/METODO.md).

## Contribuir

Las correcciones a `rareza.json` y las reglas nuevas de `especiales.json` necesitan una **fuente primaria**: un anuncio de la expedición, la autoridad de telecomunicaciones del país, la lista de entidades de la ARRL… No se aceptan datos copiados de listas de terceros (Club Log, GDXF, DX Magazine…).

## Licencia

- **Código y datos:** [GNU Affero General Public License v3.0 o posterior](LICENSE).
- **Logo y marca** (`marca/`): [CC BY-ND 4.0](marca/LICENCIA.md). Se pueden usar sin modificarlos para referirse a Chirptenna Log; un fork con cambios debe usar otro nombre y otro logo.
- **Componentes de terceros:** ver [NOTICE.md](NOTICE.md).
