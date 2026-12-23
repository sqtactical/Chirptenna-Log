<p align="center"><a href="https://sqtactical.github.io/Chirptenna-Log/"><img src="marca/png/vista-previa-social.png" width="820" alt="Chirptenna Log, logbook para radioaficionados: diario, concursos y activaciones en el navegador"></a></p>

<h1 align="center">Chirptenna Log</h1>

<p align="center">
  <b>El logbook de radioaficionado para el día a día, los concursos y las activaciones.</b><br>
  Gratis, de código abierto, sin cuenta y sin conexión.
</p>

<p align="center">
  <a href="https://github.com/sqtactical/Chirptenna-Log/releases"><img src="https://img.shields.io/github/v/release/sqtactical/Chirptenna-Log?include_prereleases&label=versi%C3%B3n&color=E0B84F" alt="Última versión"></a>
  <a href="https://github.com/sqtactical/Chirptenna-Log/actions/workflows/web.yml"><img src="https://github.com/sqtactical/Chirptenna-Log/actions/workflows/web.yml/badge.svg" alt="Tests y publicación de la web"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-AGPL%20v3-4F46C8" alt="Licencia AGPL v3"></a>
  <img src="https://img.shields.io/badge/idiomas-espa%C3%B1ol%20%C2%B7%20English-343B8A" alt="En español y en inglés">
</p>

<h3 align="center">
  <a href="https://sqtactical.github.io/Chirptenna-Log/">▶ Abrir en el navegador</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/sqtactical/Chirptenna-Log/releases">⬇ Descargar para Windows</a>
</h3>

<p align="center">
  <a href="#qué-hace">Qué hace</a> ·
  <a href="#empezar">Empezar</a> ·
  <a href="#tus-datos">Tus datos</a> ·
  <a href="CHANGELOG.md">Novedades</a> ·
  <a href="#desarrollo">Desarrollo</a> ·
  <a href="#english">English</a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/capturas/concurso-claro.webp">
  <img src="docs/capturas/concurso-oscuro.webp" alt="Pantalla de un concurso CQ WW SSB: al escribir ZD7QRP salen el país, los 3 puntos y el aviso de multiplicador nuevo; al lado, la puntuación y los QSOs por banda">
</picture>

<p align="center"><sub>Un concurso en marcha: escribes el indicativo y ves el país, los puntos y si es multiplicador nuevo. Todos los QSOs de las capturas son inventados.</sub></p>

## Qué hace

| | |
| --- | --- |
| ⚡ **Apunta rápido** | Indicativo y Enter. El país, la zona, el RST, la banda y la hora UTC salen solos. |
| 🏆 **Puntúa los concursos** | Puntos y multiplicadores al momento en 15 concursos (URE, CQ WW, CQ WPX, ARRL DX e IARU HF) o con tu propia fórmula. |
| ⛰️ **Lleva tus activaciones** | POTA, SOTA, WWFF, IOTA, castillos, municipios, ermitas, vértices… y te dice si ya cuenta. |
| 🗺️ **Enseña lo que has trabajado** | Mapa de países, país nuevo, banda nueva, modo nuevo y aviso de DXCC raro. |
| 🎧 **Escucha a WSJT-X y JTDX** | Los QSOs que registras allí entran solos en el log *(escritorio)*. |
| ✅ **Sube a LoTW y QRZ** | Con un botón en el escritorio, y trae las confirmaciones. |
| 📝 **Pasa a limpio el papel** | Una hoja como la de papel, que convierte la hora local a UTC. |
| 📤 **Habla con todos** | Importa y exporta ADIF, y exporta Cabrillo y CSV. |

### Tu diario y tu mapa

<img src="docs/capturas/diario.webp" alt="Logbook diario: ficha del indicativo que se está escribiendo, cifras del log y lista de los últimos QSOs">

<img src="docs/capturas/mapa.webp" alt="Mapamundi de países trabajados, con Europa ampliada y más color cuantos más QSOs">

### Tus activaciones

<img src="docs/capturas/activacion.webp" alt="Resumen de una activación POTA y WWFF: QSOs válidos, tiempo en el aire, ritmo por hora y aviso de que la activación ya cuenta en los dos programas">

### En el móvil y de noche

El modo noche es solo rojo, para no perder la visión nocturna en el monte.

<p align="center">
  <img src="docs/capturas/movil.webp" width="300" alt="Registro de un QSO en el móvil, con el tema oscuro">
  &nbsp;&nbsp;
  <img src="docs/capturas/noche.webp" width="300" alt="La misma pantalla en modo noche, solo con tonos rojos">
</p>

## Empezar

| | Navegador | Windows |
| --- | --- | --- |
| **Cómo** | [Ábrelo](https://sqtactical.github.io/Chirptenna-Log/) y pon tu indicativo | [Descarga](https://github.com/sqtactical/Chirptenna-Log/releases) el instalador o la versión portable |
| **Sin conexión** | Sí, una vez abierto | Sí |
| **Móvil** | Sí, y se puede instalar como aplicación | No |
| **WSJT-X y JTDX en directo** | No | Sí |
| **LoTW y QRZ** | Con archivos ADIF | Con un botón |

Los instaladores aún no están firmados: si Windows dice «Windows protegió su PC», pulsa **Más información › Ejecutar de todas formas**. Para LoTW hace falta tener TQSL, y la API de QRZ Logbook pide suscripción. Más detalles en [`escritorio/`](escritorio/).

> [!NOTE]
> **Estado: 0.4-beta.** Ya se puede usar, pero está en pruebas. La puntuación de los concursos sale de sus bases y aún no se ha comparado con un log ya corregido. Si algo no cuadra, cuéntalo en [Issues](https://github.com/sqtactical/Chirptenna-Log/issues).

## Todas las funciones

<details>
<summary><b>Registro rápido</b></summary>

- País DXCC al escribir el indicativo, también con prefijos y sufijos (`DL/EA4XYZ`, `EA5XXX/P`, `EA8/EA5XXX`), con zona CQ, continente y número DXCC de ADIF.
- Aviso de DXCC raro y muy raro, y de indicativo especial o de concurso (`AM`, `AO`, `EG`, `ED`, `TM`, `GB`, 1x1 de EE. UU.…).
- Botón para abrir el indicativo en QRZ.
- RST por defecto según el modo: 59 en fonía, 599 en CW, RTTY y PSK, 595 en SSTV y -10 en FT8, FT4 y JS8.
- La frecuencia elige la banda sola, y se sugiere la frecuencia habitual de cada banda y modo.
- Hora vacía = la de ahora en UTC; también se puede apuntar a mano.
- Búsqueda en todo el log por indicativo, país, banda, modo, intercambio o nota.
- Editar cualquier QSO pulsando su indicativo, y borrarlo con opción de deshacer.

</details>

<details>
<summary><b>Logbook diario</b></summary>

- Un único diario con la ficha de cada país: país nuevo, nuevo en esta banda o en este modo, cuántas veces se ha trabajado el indicativo y una tabla por banda y modo.
- Cifras de QSOs de hoy, total, países y QSOs sin exportar.
- Países trabajados en lista por continente o en mapamundi con Europa ampliada, con más color cuantos más QSOs.
- Opcional: locator del corresponsal, con distancia y rumbo desde el tuyo (se activa en los datos del operador).

</details>

<details>
<summary><b>Concursos</b></summary>

- Puntos y multiplicadores al momento en 15 concursos: S.M. El Rey (CW y SSB), CNCW, Municipios Españoles, EA RTTY, EA PSK63, CQ WW (CW, SSB y RTTY), CQ WPX (CW, SSB y RTTY), ARRL DX (CW y SSB) e IARU HF. Al elegir uno se ponen sus bandas, modos, repetidos e intercambio. Los demás, con una fórmula propia.
- Es la puntuación reclamada: el corrector del concurso tiene la última palabra.
- Un log por evento, con su indicativo, fechas, locator, club, bandas, modos e intercambio (RST, número de serie, provincia, zona u otro dato).
- Reglas de repetidos configurables: por banda, por modo (exacto o por familia) y por día, en UTC o en hora local. Un repetido se puede avisar, bloquear o guardar marcado.
- «Así puntúa» enseña con ejemplos qué cuenta como repetido antes de empezar, y «Así se exportará», un QSO de ejemplo en ADIF.
- Bandas de LF a SHF por grupos, sin WARC ni 60 m en concursos.
- QSOs por banda y modo, ritmo de las últimas seis horas y número de serie automático.
- Resumen con la puntuación, los puntos por banda, repetidos, estaciones, países, tiempo en el aire, ritmo de cada hora y lo que conviene revisar antes de enviarlo.
- Cerrar el log al acabar, o eliminar el concurso entero con confirmación y la opción de descargar antes un ADIF.

</details>

<details>
<summary><b>Activaciones y diplomas</b></summary>

- Programas mundiales: POTA, SOTA, WWFF, IOTA y castillos WCA.
- Diplomas españoles: DME (municipios), DEE (ermitas), DVGE (vértices geodésicos) y DCE (castillos).
- «Otro diploma» para cualquier otro.
- Tu referencia y la del otro van al ADIF; las de los diplomas, en MY_SIG/SIG.
- El resumen dice qué falta para que la activación cuente según las bases de cada programa: QSOs, tiempo en el aire o las dos cosas.
- En tus datos eliges qué programas te salen.

</details>

<details>
<summary><b>WSJT-X, LoTW y QRZ</b></summary>

- Los QSOs que registras en WSJT-X o JTDX entran solos en el log abierto o en el que elijas, con país y repetidos (escritorio).
- Subir a LoTW (con TQSL) y a QRZ Logbook con un botón (escritorio).
- Importar las confirmaciones desde el informe de LoTW o el ADIF de QRZ Logbook, marcar los QSOs confirmados y contar los países confirmados.

</details>

<details>
<summary><b>Pasar a limpio un log en papel</b></summary>

- Una hoja como la de papel: hora, indicativo, banda o frecuencia, modo, RST, intercambio y notas. Banda, modo y RST se mantienen de una línea a la siguiente.
- La hora, en hora local (península o Canarias, con el horario de verano) o en UTC. Si la hora baja, se entiende que pasó la medianoche.
- Cada línea enseña al momento la hora UTC con la que se guardará, el país o qué le falta, y si es repetida.
- Se puede pegar desde Excel o LibreOffice, y el borrador se guarda hasta terminar.
- Va al diario o a cualquier concurso; en concursos con número de serie, los que falten se numeran solos.

</details>

<details>
<summary><b>Importar, exportar y copias de seguridad</b></summary>

- ADIF 3.1.8 (`.adi` y `.adx`), Cabrillo 3.0 y CSV, con vista previa del archivo real y comprobaciones antes de exportar.
- Exportar todo, solo lo que aún no se ha exportado o un rango de fechas.
- Importar ADIF de otros programas, separando lo nuevo, lo que ya estaba y lo que tiene errores.
- Copia completa en un archivo: perfil, diario, concursos con toda su configuración y QSOs. Se restaura añadiendo lo que falta o sustituyéndolo todo.
- Copia automática en una carpeta (Chrome y Edge de ordenador, y escritorio): un archivo por día y los 30 últimos. Si la carpeta es de Google Drive, OneDrive o Dropbox, queda en la nube.

</details>

<details>
<summary><b>Atajos de teclado</b></summary>

| Tecla | Qué hace |
| --- | --- |
| **Enter** | Guarda el QSO |
| **Ctrl+Enter** | Guarda un repetido, marcado como tal |
| **Esc** | Limpia los campos |
| **Alt+B** / **Alt+M** / **Alt+F** | Va a la banda, al modo o a la frecuencia |
| **Alt+Q** | Abre el indicativo en QRZ |
| **Ctrl+Mayús+N** | Activa o quita el modo noche |

</details>

## Tus datos

**Tus QSOs son tuyos y se quedan en tu equipo.** No hay servidor ni cuenta: solo salen si tú los exportas o los subes a LoTW o QRZ.

En la versión web viven en el navegador, así que:

- **Haz copias.** Si borras los datos del sitio, o usas una ventana privada, los QSOs se pierden. Activa la copia automática en **Copias de seguridad** o descarga una copia completa de vez en cuando. La app avisa cuando hay 50 QSOs o más sin copia.
- **Para cambiar de ordenador o de navegador,** descarga la copia completa en uno y restáurala en el otro.
- **Eliminar un concurso es definitivo.** Borrar un QSO suelto se puede deshacer.

## Qué falta

- Comparar la puntuación con un log de concurso ya corregido.
- Probar WSJT-X, TQSL y QRZ con los programas y las cuentas de verdad.
- Probarlo en una activación real.

Por ahora no tiene multioperador, eQSL, Club Log, control CAT de la radio ni DX Cluster. Si echas algo en falta, [cuéntalo](https://github.com/sqtactical/Chirptenna-Log/issues).

## English

**Chirptenna Log** is a free, open-source (AGPL v3) ham radio logbook for daily logging, contests and activations.

- Runs [in your browser](https://sqtactical.github.io/Chirptenna-Log/), offline and with no account, or as a [Windows app](https://github.com/sqtactical/Chirptenna-Log/releases).
- Live points and multipliers for 15 contests (CQ WW, CQ WPX, ARRL DX, IARU HF and the Spanish URE contests), or your own scoring formula.
- POTA, SOTA, WWFF, IOTA, WCA castles and Spanish awards.
- ADIF import and export, plus Cabrillo and CSV export. The Windows app also logs live from WSJT-X and JTDX and uploads to LoTW and QRZ.

The app follows your browser language; you can change it under *Your profile › Language*.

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

Cada `push` a `main` pasa los tests del núcleo, compila la web y la publica en GitHub Pages ([`.github/workflows/web.yml`](.github/workflows/web.yml)). Los pull requests también pasan los tests, pero no publican. Más detalles en la [especificación](docs/especificacion.md), [`web/README.md`](web/README.md) y [`nucleo/README.md`](nucleo/README.md).

<details>
<summary><b>Contenido del repositorio</b></summary>

| Carpeta | Qué hay |
| --- | --- |
| [`escritorio/`](escritorio/) | Versión de escritorio (Tauri): la misma web con guardar como, copias en la carpeta de datos, WSJT-X, LoTW con TQSL, QRZ Logbook y claves en el almacén seguro |
| [`web/`](web/) | Versión web (GitHub Pages): interfaz sin framework sobre el núcleo, fuentes y service worker |
| [`nucleo/`](nucleo/) | Núcleo en TypeScript sin dependencias: modelo de datos, DXCC, repetidos, puntos, horas, ADIF, Cabrillo y CSV, con sus tests |
| [`docs/`](docs/) | [Especificación](docs/especificacion.md) y capturas de este README |
| [`datos/cty/`](datos/cty/) | `cty.csv` de AD1C (prefijos, entidades DXCC y coordenadas), con su [licencia MIT](datos/cty/LICENCIA.txt). Se actualiza solo cada mes |
| [`datos/especiales.json`](datos/especiales.json) | Reglas de indicativos especiales y de concurso por país, cada una con su fuente oficial |
| [`herramientas/rareza/`](herramientas/rareza/) | Script que calcula `rareza.json` a partir de la Reverse Beacon Network, la lista generada, las correcciones a mano y el [método](herramientas/rareza/METODO.md) |
| [`herramientas/cty/`](herramientas/cty/) | Script que trae el `cty.csv` más reciente, lo comprueba y lo guarda si ha cambiado; lo lanza cada mes [una tarea de GitHub Actions](.github/workflows/cty.yml) |
| [`herramientas/idioma/`](herramientas/idioma/) | Script que comprueba que no falta ningún texto en la traducción al inglés |
| [`herramientas/vista-previa/`](herramientas/vista-previa/) | Script que genera la imagen para compartir el enlace (GitHub y redes) |
| [`herramientas/capturas/`](herramientas/capturas/) | Script que genera las capturas de este README con QSOs inventados |
| [`marca/`](marca/) | Logo en SVG (normal, simplificado y noche), PNG de 16 a 1024 px, iconos e imagen para compartir |
| [`.github/`](.github/) | Publicación automática de la web y del escritorio, y plantilla de pull request |

</details>

<details>
<summary><b>Capturas e imagen para compartir</b></summary>

Las dos se generan con Chrome o Edge, sin instalar nada:

```
node web/construir.mjs
node herramientas/capturas/generar.mjs
node herramientas/vista-previa/generar.mjs
```

`marca/png/vista-previa-social.png` (1280 × 640) es la imagen que sale al compartir el enlace de la web y la *social preview* del repositorio. La de GitHub se sube a mano en **Settings → General → Social preview**.

</details>

<details>
<summary><b>Lista de rareza</b></summary>

Ninguna lista de DXCC «más buscados» tiene una licencia que permita incluirla en un programa libre, así que Chirptenna Log calcula la suya: cuenta en cuántos días del último año se oyó cada entidad en la Reverse Beacon Network. Para regenerarla hace falta el `cty.dat` de [country-files.com](https://www.country-files.com/):

```
cd herramientas/rareza
node rareza.mjs --cty cty.dat --correcciones correcciones.json --salida rareza.json
```

La primera vez descarga un año de datos de la RBN (varios GB), que se guardan en `cache-rbn/` y no se suben al repositorio. Los detalles están en [METODO.md](herramientas/rareza/METODO.md).

</details>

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
