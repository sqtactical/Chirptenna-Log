<p align="center"><img src="marca/png/vista-previa-social.png" width="720" alt="Chirptenna Log, logbook para radioaficionados: diario, concursos y activaciones en el navegador, con un mapamundi de países trabajados"></p>

<p align="center">
  <a href="https://sqtactical.github.io/Chirptenna-Log/"><b>Abrir Chirptenna Log</b></a> ·
  <a href="CHANGELOG.md">Novedades</a> ·
  <a href="docs/especificacion.md">Especificación</a> ·
  <a href="#desarrollo">Desarrollo</a>
</p>

<p align="center">
  <a href="https://github.com/sqtactical/Chirptenna-Log/actions/workflows/web.yml"><img src="https://github.com/sqtactical/Chirptenna-Log/actions/workflows/web.yml/badge.svg" alt="Tests y publicación de la web"></a>
</p>

# Chirptenna Log

Logbook de radioaficionado de código abierto para un solo operador: el log del día a día y concursos o activaciones sencillas. Funciona en el navegador, sin cuenta y sin conexión, y exporta ADIF, Cabrillo y CSV para LoTW, QRZ, Club Log o el corrector del concurso.

> **Estado: 0.4-beta.** La [versión web](https://sqtactical.github.io/Chirptenna-Log/) ya se puede usar para el diario, concursos y activaciones, en español y en inglés. Los QSOs se guardan solo en ese navegador: activa la copia automática en una carpeta o descarga una copia completa de vez en cuando. La versión de escritorio para Windows (instalador o portable) se descarga en [Releases](https://github.com/sqtactical/Chirptenna-Log/releases) y es la que sube a LoTW y QRZ con un botón y recibe los QSOs de WSJT-X en directo; ver [`escritorio/`](escritorio/). Lo que cambia en cada versión está en el [CHANGELOG](CHANGELOG.md).

> **English:** Chirptenna Log is a free, open-source (AGPL v3) ham radio logbook for daily logging, simple contests and activations (POTA, SOTA, WWFF, IOTA and more). It runs in the browser with no account and exports ADIF, Cabrillo and CSV. The app is available in English: it follows your browser language, and you can change it under *Your profile › Language*.

## Qué hace

**Registro rápido**
- País DXCC al escribir el indicativo, también con prefijos y sufijos (`DL/EA4XYZ`, `EA5XXX/P`, `EA8/EA5XXX`), con zona CQ, continente y número DXCC de ADIF.
- Aviso de DXCC raro y muy raro, y de indicativo especial o de concurso (`AM`, `AO`, `EG`, `ED`, `TM`, `GB`, 1x1 de EE. UU.…).
- Botón para abrir el indicativo en QRZ.
- RST por defecto según el modo: 59 en fonía, 599 en CW, RTTY y PSK, 595 en SSTV y -10 en FT8, FT4 y JS8.
- La frecuencia elige la banda sola, y se sugiere la frecuencia habitual de cada banda y modo.
- Hora vacía = la de ahora en UTC; también se puede apuntar a mano.

**Concursos y activaciones**
- Un log por evento, con su indicativo, fechas, locator, club, bandas, modos e intercambio (RST, número de serie o provincia).
- Reglas de repetidos configurables: por banda, por modo (exacto o por familia) y por día, en UTC o en hora local. Un repetido se puede avisar, bloquear o guardar marcado.
- La pantalla «Así puntúa» enseña con ejemplos qué cuenta como repetido antes de empezar, y «Así se exportará» enseña un QSO de ejemplo en ADIF.
- Bandas de LF a SHF por grupos (LF/MF, HF, VHF, UHF, SHF), sin WARC ni 60 m en concursos. Banda y modo se eligen en dos pasos: primero el grupo y luego la banda o el modo.
- QSOs por banda y modo, ritmo de las últimas seis horas y número de serie automático.
- Puntos y multiplicadores al momento en 15 concursos (los de HF de URE, CQ WW, CQ WPX, ARRL DX e IARU HF) o con una fórmula propia. Es la puntuación reclamada: el corrector del concurso tiene la última palabra.
- Resumen del concurso: puntuación, QSOs válidos, repetidos, estaciones, países, tiempo en el aire, QSOs por banda y modo, ritmo de cada hora, países con más QSOs y lo que conviene revisar antes de enviarlo (sin intercambio, fuera de bandas o de fechas).
- Activaciones: POTA, SOTA, WWFF, IOTA y castillos WCA; los diplomas españoles DME (municipios), DEE (ermitas), DVGE (vértices geodésicos) y DCE (castillos); y «Otro diploma» para cualquier otro. Tu referencia y la del otro van al ADIF (los diplomas, en MY_SIG/SIG), y el resumen dice qué falta para que la activación cuente según las bases de cada programa: QSOs, tiempo en el aire o las dos cosas. En tus datos eliges qué programas te salen.
- Cerrar el log al acabar desde el resumen, y eliminar un concurso entero, con confirmación y la opción de descargar antes un ADIF.

**Logbook diario**
- Un único diario con la ficha de cada país: país nuevo, nuevo en esta banda o en este modo, cuántas veces se ha trabajado el indicativo y una tabla por banda y modo de dónde ya se trabajó la estación o su país.
- Cifras de QSOs de hoy, total, países y QSOs sin exportar.
- Opcional: locator del corresponsal, con distancia y rumbo desde el tuyo (se activa en los datos del operador).

**Pasar a limpio un log en papel**
- Una hoja como la de papel: hora, indicativo, banda o frecuencia, modo, RST, intercambio y notas. Banda, modo y RST se mantienen de una línea a la siguiente.
- La hora apuntada en hora local (península o Canarias, con el horario de verano) o en UTC. Si la hora baja, se entiende que pasó la medianoche.
- Cada línea enseña al momento la hora UTC con la que se guardará, el país o qué le falta, y si es repetida. Se puede pegar desde Excel o LibreOffice, y el borrador se guarda hasta terminar.
- Va al diario o a cualquier concurso; en concursos con número de serie, los que falten se numeran solos.

**WSJT-X y JTDX en directo (escritorio)**
- Los QSOs que registras en WSJT-X entran solos en el log abierto o en el que elijas, con país y repetidos.

**LoTW y QRZ**
- Importa las confirmaciones desde el informe de LoTW o el ADIF de QRZ Logbook y marca los QSOs confirmados; cuenta los países confirmados. En la versión de escritorio se sube y se baja con un botón (la API de QRZ Logbook pide suscripción).

**Copias de seguridad**
- Copia completa en un archivo: perfil, diario, concursos con toda su configuración y QSOs. Se restaura añadiendo lo que falta o sustituyéndolo todo, también en un navegador nuevo.
- Copia automática en una carpeta (Chrome y Edge de ordenador): se guarda sola unos segundos después de cada cambio, un archivo por día y los 30 últimos. Si la carpeta es de Google Drive, OneDrive o Dropbox, queda en la nube.

**Buscar, editar y borrar**
- Búsqueda en todo el log por indicativo, país, banda, modo, intercambio o nota.
- Editar cualquier QSO pulsando su indicativo: el país se vuelve a calcular y, en concursos, también los repetidos.
- Borrar un QSO con opción de deshacer.

**Países trabajados**
- Lista por continente o mapamundi con Europa ampliada, con más color cuantos más QSOs (1, 2–3, 4–7, 8–15, 16 o más).

**Importar y exportar**
- ADIF 3.1.8 (`.adi` y `.adx`), Cabrillo 3.0 y CSV, con vista previa del archivo real y comprobaciones antes de exportar.
- Exportar todo, solo lo que aún no se ha exportado o un rango de fechas.
- Importar ADIF de otros programas, separando lo nuevo, lo que ya estaba y lo que tiene errores.

**Para usar en cualquier sitio**
- Temas claro, oscuro, automático y noche (solo rojo, para no perder la visión nocturna).
- Se adapta al móvil y se puede instalar como aplicación desde el navegador.
- Funciona sin conexión una vez abierta, y avisa cuando hay una versión nueva sin cortarte a mitad de un QSO.

### Teclado

| Tecla | Qué hace |
| --- | --- |
| **Enter** | Guarda el QSO |
| **Ctrl+Enter** | Guarda un repetido, marcado como tal |
| **Esc** | Limpia los campos |
| **Alt+B** / **Alt+M** / **Alt+F** | Va a la banda, al modo o a la frecuencia |
| **Alt+Q** | Abre el indicativo en QRZ |
| **Ctrl+Mayús+N** | Activa o quita el modo noche |

### Tus datos

Los QSOs se guardan en el navegador (IndexedDB) y no salen de él: no hay servidor, ni cuenta, ni nada que se suba. Por eso:

- Si borras los datos del sitio en el navegador, o usas una ventana privada, se pierden. Activa la copia automática en **LoTW y QRZ**
- Importa las confirmaciones desde el informe de LoTW o el ADIF de QRZ Logbook y marca los QSOs confirmados; cuenta los países confirmados. En la versión de escritorio se sube y se baja con un botón (la API de QRZ Logbook pide suscripción).

**Copias de seguridad**, o descarga una copia completa de vez en cuando; la app avisa cuando hay 50 QSOs o más sin copia.
- Para pasar todo a otro ordenador o navegador, descarga la copia completa en uno y restáurala en el otro (en un navegador nuevo, desde el enlace de la pantalla de bienvenida).
- Para LoTW, QRZ o Club Log, exporta un ADIF y súbelo (a LoTW, con TQSL). La versión de escritorio lo sube con un botón.
- Eliminar un concurso es definitivo. Borrar un QSO suelto se puede deshacer.

## Qué falta

Para cerrar la v0.1, según la [especificación](docs/especificacion.md):

- Probar la versión de escritorio (instalada y portable) en Windows, con TQSL y QRZ de verdad.
- Probarlo en una activación real.

Fuera de la v0.1 quedan también el multioperador, eQSL, Club Log, el control CAT de la radio, el DX Cluster y la conexión con WSJT-X.

## Contenido del repositorio

| Carpeta | Qué hay |
| --- | --- |
| [`escritorio/`](escritorio/) | Versión de escritorio (Tauri): la misma web con guardar como, copias en la carpeta de datos, LoTW con TQSL, QRZ Logbook y claves en el almacén seguro |
| [`web/`](web/) | Versión web (GitHub Pages): interfaz sin framework sobre el núcleo, fuentes y service worker |
| [`nucleo/`](nucleo/) | Núcleo en TypeScript sin dependencias: modelo de datos, DXCC, repetidos, horas, ADIF, Cabrillo y CSV, con sus tests |
| [`docs/`](docs/) | [Especificación de la v0.1](docs/especificacion.md) |
| [`datos/cty/`](datos/cty/) | `cty.csv` de AD1C (prefijos, entidades DXCC y coordenadas), con su [licencia MIT](datos/cty/LICENCIA.txt). Se actualiza solo cada mes |
| [`datos/especiales.json`](datos/especiales.json) | Reglas de indicativos especiales y de concurso por país, cada una con su fuente oficial |
| [`herramientas/rareza/`](herramientas/rareza/) | Script que calcula `rareza.json` a partir de la Reverse Beacon Network, la lista generada, las correcciones a mano y el [método](herramientas/rareza/METODO.md) |
| [`herramientas/cty/`](herramientas/cty/) | Script que trae el `cty.csv` más reciente, lo comprueba y lo guarda si ha cambiado; lo lanza cada mes [una tarea de GitHub Actions](.github/workflows/cty.yml) |
| [`herramientas/vista-previa/`](herramientas/vista-previa/) | Script que genera la imagen para compartir el enlace (GitHub y redes) |
| [`marca/`](marca/) | Logo en SVG (normal, simplificado y noche), PNG de 16 a 1024 px, iconos e imagen para compartir |
| [`.github/`](.github/) | Publicación automática de la web y plantilla de pull request |

## Desarrollo

Hace falta **Node 24** o posterior (el núcleo solo necesita 23.6). No hay dependencias que instalar: Node ejecuta y compila el TypeScript directamente.

```
cd nucleo
npm test
```

```
node web/construir.mjs
node web/servir.mjs
```

y abrir http://localhost:5180/. Para que el navegador no siga sirviendo la versión anterior desde la caché sin conexión, en las herramientas de desarrollo marca **Application → Service workers → Update on reload**.

Cada `push` a `main` pasa los tests del núcleo, compila la web y la publica en GitHub Pages ([`.github/workflows/web.yml`](.github/workflows/web.yml)). Los pull requests también pasan los tests, pero no publican. Más detalles en [`web/README.md`](web/README.md) y [`nucleo/README.md`](nucleo/README.md).

### Imagen para compartir

`marca/png/vista-previa-social.png` (1280 × 640) es la imagen que sale al compartir el enlace de la web y la *social preview* del repositorio. Se vuelve a generar con Chrome o Edge:

```
node herramientas/vista-previa/generar.mjs
```

La de GitHub se sube a mano en **Settings → General → Social preview**.

### Lista de rareza

Ninguna lista de DXCC «más buscados» tiene una licencia que permita incluirla en un programa libre, así que Chirptenna Log calcula la suya: cuenta en cuántos días del último año se oyó cada entidad en la Reverse Beacon Network. Para regenerarla hace falta el `cty.dat` de [country-files.com](https://www.country-files.com/):

```
cd herramientas/rareza
node rareza.mjs --cty cty.dat --correcciones correcciones.json --salida rareza.json
```

La primera vez descarga un año de datos de la RBN (varios GB), que se guardan en `cache-rbn/` y no se suben al repositorio. Los detalles están en [METODO.md](herramientas/rareza/METODO.md).

## Contribuir

Los fallos y las ideas se pueden abrir como [issues](https://github.com/sqtactical/Chirptenna-Log/issues). Para un pull request:

- Que pasen los tests del núcleo (`npm test` en `nucleo/`) y, si toca la interfaz, probarlo en la web en local.
- Apuntar el cambio en la sección «Sin publicar» del [CHANGELOG](CHANGELOG.md).
- Las correcciones a `rareza.json` y las reglas nuevas de `especiales.json` necesitan una **fuente primaria**: un anuncio de la expedición, la autoridad de telecomunicaciones del país, la lista de entidades de la ARRL… No se aceptan datos copiados de listas de terceros (Club Log, GDXF, DX Magazine…).
- Las contribuciones se publican bajo la misma licencia que el proyecto.

## Licencia

- **Código y datos:** [GNU Affero General Public License v3.0 o posterior](LICENSE).
- **Logo y marca** (`marca/`): [CC BY-ND 4.0](marca/LICENCIA.md). Se pueden usar sin modificarlos para referirse a Chirptenna Log; un fork con cambios debe usar otro nombre y otro logo.
- **Componentes de terceros** (cty.csv, datos de la RBN, tipos de letra Inter, Space Grotesk y JetBrains Mono): ver [NOTICE.md](NOTICE.md).
