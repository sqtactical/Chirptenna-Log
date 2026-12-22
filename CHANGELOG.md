# Novedades

Todos los cambios que se notan en Chirptenna Log, de lo más nuevo a lo más antiguo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones, [versionado semántico](https://semver.org/lang/es/) (`0.1.0-beta` se escribe aquí como 0.1-beta).

Cada versión agrupa los cambios en **Añadido**, **Cambiado**, **Corregido** y **Quitado**. Lo que ya está en `main`, y por tanto en la web, pero aún no tiene número de versión va en **Sin publicar**. Cada versión tiene su etiqueta de git (`v0.1-beta`, `v0.1-alfa`, `v0.0`).

Para publicar una versión:

1. Pasar lo de «Sin publicar» a una sección nueva con su número y fecha, y actualizar los enlaces del final.
2. Cambiar `VERSION` en [`nucleo/src/version.ts`](nucleo/src/version.ts) (la web y la imagen para compartir la leen de ahí) y `version` en [`nucleo/package.json`](nucleo/package.json).
3. Volver a generar la imagen para compartir con `node herramientas/vista-previa/generar.mjs` y subirla también en la *social preview* de GitHub.
4. Crear la etiqueta (`git tag v0.2 && git push origin v0.2`).

## [Sin publicar]

## [0.4-beta] — 2026-12-22

Puntos y multiplicadores en los concursos. Las reglas están probadas con casos sacados de las bases, pero aún no con un log real ya corregido: si tu puntuación no cuadra con la oficial, cuéntalo en [Issues](https://github.com/sqtactical/Chirptenna-Log/issues).

### Añadido

- **Puntos y multiplicadores en los concursos.** Al configurar un concurso se elige uno de la lista y se ponen solos sus bandas, modos, repetidos e intercambio: S.M. El Rey (CW y SSB), CNCW, Municipios Españoles, EA RTTY, EA PSK63, CQ WW (CW, SSB y RTTY), CQ WPX (CW, SSB y RTTY), ARRL DX (CW y SSB) e IARU HF. Las reglas salen de las bases de cada organizador, enlazadas en la pantalla.
- **Fórmula propia** para los demás: puntos por mismo país, otro país y otro continente, y multiplicador por país, provincia, prefijo, zona o intercambio, por banda o una sola vez.
- Al escribir un indicativo se ven los puntos que da y si es multiplicador nuevo. La pantalla del concurso lleva el marcador al día, y el resumen, los puntos por banda y los QSOs con algo que revisar.
- El Cabrillo sale con el nombre oficial del concurso y la puntuación reclamada (CLAIMED-SCORE).
- Intercambio «RST + zona» y «RST + otro dato», y «Lo que envías»: tu provincia o tu zona salen ya puestas en cada QSO.
- Modo PSK63 en el selector.
- Núcleo: `puntos.ts` (`puntuarLog`, `crearPuntuador`, `CONCURSOS`, `prefijoWpx`).

### Corregido

- En un indicativo con un prefijo portable acabado en letra (VP2E/K1XX) se tomaba el prefijo por la estación, y el país salía mal.

## [0.3-beta] — 2026-12-22

Los QSOs de WSJT-X y JTDX entran solos en la versión de escritorio. Probado con mensajes simulados; si algo no va con tu WSJT-X, cuéntalo en [Issues](https://github.com/sqtactical/Chirptenna-Log/issues).

### Añadido

- **WSJT-X y JTDX en directo** (versión de escritorio): cada QSO que se registra en WSJT-X entra solo en Chirptenna Log por UDP, con país y marca de repetido. Va al log abierto en pantalla (si no hay, al diario) o al que se elija. La cabecera enseña si WSJT-X está conectado. Viene apagado: se activa en el inicio, «WSJT-X en directo». Con una dirección multicast se comparte con JTAlert o GridTracker, y también vale el «Secondary UDP Server» de WSJT-X.
- Núcleo: `wsjtx.ts` (`leerPaqueteWsjtx`, `recibirWsjtx`).

## [0.2-beta] — 2026-12-14

La app en inglés, más programas de activación y la primera versión de escritorio para Windows, con los instaladores en [Releases](https://github.com/sqtactical/Chirptenna-Log/releases).

### En inglés

- **La app entera en inglés**: se elige en **tus datos › Idioma** y, la primera vez, se pone sola según el idioma del navegador (español si es es, ca, gl o eu; si no, inglés). Fechas y números siguen el idioma.
- Los textos se escriben en español en el código y pasan por `t()`; el catálogo inglés está en [`web/src/idiomas/en.ts`](web/src/idiomas/en.ts). `node herramientas/idioma/textos.mjs web/src/idiomas/en.ts` dice si falta alguno, y la compilación de la web falla si falta.
- El nombre del logbook diario se enseña en el idioma elegido.

### Más programas de activación

- **IOTA, WCA y diplomas españoles** en las activaciones, con el formato de referencia y lo que pide cada uno, comprobado en sus bases: IOTA (sin mínimo), WCA castillos (50 QSOs), DME municipios (1 hora), DEE ermitas (125 QSOs), DVGE vértices geodésicos (1 hora o 100 QSOs) y DCE castillos (1,5 horas y 125 QSOs).
- **Otro diploma**: nombre, referencia y, si quieres, cuántos QSOs pide.
- El resumen tiene en cuenta el tiempo en el aire (del primer al último QSO) además de los QSOs.
- En **tus datos**, «Programas que activo»: los que salen al crear una activación (los demás, con «Ver todos los programas»).
- ADIF: IOTA y MY_IOTA, y los diplomas en SIG/SIG_INFO y MY_SIG/MY_SIG_INFO. Como el ADIF solo admite un diploma por QSO, al exportar se elige cuál y se saca un archivo para cada uno.
- En la referencia del otro, si un formato vale para dos programas (EA-0289 es POTA o Ermitas), gana el de tu activación; también se puede escribir el programa delante: «DEE EA-0289», «DME 46250».
- Arreglado: al quitar «Pedir el locator del corresponsal» se perdían las demás opciones del perfil.

### Escritorio para Windows

- Versión de escritorio para Windows con Tauri, compilada en GitHub Actions: instalador `.msi`, instalador `.exe` y portable en `.zip`. La instalada guarda los datos en Documentos › Chirptenna Log; la portable, en la carpeta `datos` de al lado. Los instaladores aún no están firmados: Windows puede avisar la primera vez («Más información › Ejecutar de todas formas»).
- Exportar abre «Guardar como…» y la copia automática va sola a la carpeta `copias` de los datos (las 30 últimas).
- Pantalla «LoTW y QRZ» con botones: subir a LoTW con TQSL (una ubicación de estación por indicativo), traer las confirmaciones nuevas de LoTW, subir a QRZ Logbook y traer los confirmados. La contraseña de LoTW y la clave de QRZ se guardan en el Administrador de credenciales de Windows.

### Añadido

- **Pasar a limpio un log en papel** (`#/limpio`): hoja con hora, indicativo, banda o frecuencia, modo, RST, intercambio y notas; hora local o UTC; cada línea enseña la hora UTC, el país o el error; se puede pegar desde una hoja de cálculo y guarda el borrador. Se abre desde el inicio y desde el pie de cada log.
- **Resumen y cierre del concurso** (`#/resumen/<id>`): QSOs válidos, repetidos, estaciones, países, tiempo en el aire y mejor hora; QSOs válidos por banda y familia de modo; ritmo por hora; países con más QSOs; avisos de QSOs sin intercambio o fuera de bandas o fechas; exportar y cerrar o volver a abrir el log.
- **Copias de seguridad** (`#/copias`): copia completa en JSON (perfil, logs con su configuración y QSOs, también los borrados), restaurar añadiendo lo que falta o sustituyéndolo todo, y copia automática en una carpeta en Chrome y Edge de escritorio (un archivo por día, los 30 últimos, unos segundos después de cada cambio). Se puede restaurar desde la bienvenida de un navegador nuevo. El inicio avisa si la carpeta necesita permiso otra vez.
- **Activaciones POTA, SOTA y WWFF**: al crear un evento se elige «Concurso» o «Activación» y, en una activación, uno o varios programas con tu referencia. En cada QSO se puede apuntar la referencia del otro si también está activando (parque a parque). Van al ADIF (`MY_POTA_REF`, `POTA_REF`, `MY_SOTA_REF`, `SOTA_REF`, `MY_WWFF_REF`, `WWFF_REF`) y el resumen dice cuántos QSOs faltan para que la activación cuente (POTA 10, SOTA 4, WWFF 44). Una activación admite las bandas WARC y 60 m y se exporta en ADIF, sin Cabrillo.
- **Locator del corresponsal**, como opción en los datos del operador (desactivada por defecto): añade un campo Locator al apuntar y al editar un QSO, enseña la distancia y el rumbo desde tu locator y los exporta en `GRIDSQUARE` y `DISTANCE`. El resumen enseña el ODX.
- **Aviso de otra pestaña abierta**: si Chirptenna Log está abierto en otra pestaña o ventana, avisa de que se use solo una (cada pestaña no ve lo que guarda la otra y los números de serie se podrían repetir). Al cerrar la otra, el aviso se quita y ofrece recargar.
- **Trabajado antes por banda y modo** en la ficha del diario: al escribir un indicativo, una tabla de 160 a 10 m (y las demás bandas que tengan QSOs) por fonía, digitales y CW marca con ● dónde ya trabajaste esa estación y con ○ dónde solo su país, con la banda y el modo elegidos recuadrados. La etiqueta «Nuevo en…» avisa también de un modo nuevo en esa banda («Nuevo en 20m CW»).
- **cty.csv al día cada mes**: una tarea de GitHub Actions trae el día 3 de cada mes la versión más reciente de AD1C, la comprueba y pasa los tests con ella; si ha cambiado, la sube y vuelve a publicar la web. El script (`herramientas/cty/actualizar.mjs`) también se puede lanzar a mano.
- **LoTW y QRZ: confirmaciones** (`#/confirmaciones`, en «Más opciones» del inicio): cuántos QSOs hay subidos y confirmados en LoTW y QRZ Logbook y cuántos países confirmados, e importar las confirmaciones desde el informe de LoTW (`lotwreport.adi`) o el ADIF de QRZ, enseñando antes qué cambia. La lista de QSOs marca los confirmados y la ventana de editar dice cuándo.
- Cada QSO guarda si está subido y confirmado en LoTW y QRZ; el ADIF lo exporta e importa (`LOTW_QSL_SENT`, `LOTW_QSL_RCVD`, `QRZCOM_QSO_UPLOAD_STATUS`, `APP_QRZLOG_*`).
- Núcleo: `confirmaciones.ts` (emparejar confirmaciones con QSOs), `lotw.ts` (TQSL por línea de órdenes e informe de LoTW) y `qrz.ts` (API de QRZ Logbook), listos para la versión de escritorio.
- Núcleo: `trabajado.ts` (`trabajadoAntes`).
- Núcleo: `referencias.ts` (formato de cada programa, `leerReferencias`, `esActivacion`, locator con `distanciaRumbo`).
- Núcleo: `copia.ts` (`crearCopia`, `leerCopia`, `planRestaurar`), con el diario único respetado al restaurar.
- Núcleo: `resumirLog` y `tipoDeModo` en `resumen.ts`, y `leerBandaPapel` para escribir la banda como «40m», «40» o una frecuencia.

### Cambiado

- Pasar a limpio en el núcleo guarda el modo como en ADIF (FT4 → MFSK/FT4), la frecuencia si se apuntó, y el RST habitual de cada modo; avisa de indicativos y bandas mal escritos, y una banda mal escrita no se hereda.
- «Cerrar log» del pie del concurso pasa a ser «Resumen y cierre…».
- El aviso de «QSOs sin exportar» cuenta también las copias de seguridad y lleva a la pantalla de copias; no sale si la copia automática está activa.
- La especificación sitúa la subida a LoTW (con TQSL) y a QRZ Logbook en la versión de escritorio.
- En el registro, la fecha sale ya rellena con la de hoy (UTC) y avanza sola a medianoche; si se pone otra a mano se mantiene hasta vaciarla. La hora vacía enseña en gris la hora UTC con la que se guardará.

### Corregido

- Los ADIF (`.adi`) y Cabrillo (`.log`) se descargaban como `.adi.txt` o `.log.txt` en algunos navegadores (Safari, móviles): ahora se descargan con su extensión.

## [0.1-beta] — 2026-12-11

Primera versión que se puede usar: la web en [sqtactical.github.io/Chirptenna-Log](https://sqtactical.github.io/Chirptenna-Log/), publicada en GitHub Pages en cada cambio de `main`.

### Añadido

**Web**
- Página sin servidor: los QSOs se guardan en el navegador (IndexedDB), funciona sin conexión gracias al service worker y se puede instalar como aplicación.
- Primer arranque con indicativo, nombre, locator e idioma.
- Inicio con saludo, tarjetas para el diario, un concurso nuevo y «Seguir con» el último log, y la lista de concursos con Abrir, Exportar, Configurar y Eliminar.
- Configurar concurso o activación: indicativo, nombre, fechas, locator, club, bandas por grupos, modos por familia, intercambio (RST, número de serie o provincia) y regla de repetidos, con los paneles «Así puntúa» y «Así se exportará».
- Registro de concurso: barra de estación con la regla de repetidos, banda y modo en dos pasos (grupo y luego banda o modo), entrada rápida grande, aviso de repetido, últimas estaciones, QSOs por banda y modo, ritmo de las últimas seis horas y número de serie automático.
- Logbook diario: ficha del país con «País nuevo», «Nuevo en banda», DXCC raro, indicativo especial y veces trabajado; cifras de hoy, total, países y sin exportar.
- Buscar en todo el log por indicativo, país, banda, modo, intercambio o nota.
- Editar un QSO pulsando su indicativo: país recalculado, banda según la frecuencia y, en concursos, repetidos recalculados.
- Borrar un QSO con opción de deshacer.
- Eliminar un concurso entero con todos sus QSOs, con confirmación y la opción de descargar antes un ADIF.
- Panel «Países trabajados»: lista por continente o mapamundi con Europa ampliada, con más color cuantos más QSOs.
- Exportar ADIF (`.adi` y `.adx`), Cabrillo y CSV, eligiendo todo, lo no exportado o un rango de fechas, con vista previa del archivo real y comprobaciones (campos que faltan, frecuencias fuera de banda, repetidos, cabecera de Cabrillo).
- Importar ADIF de otros programas, separando lo nuevo, lo que ya estaba y lo que tiene errores.
- Aviso cuando hay 50 QSOs o más sin exportar.
- Aviso de versión nueva con un botón para actualizar; la página nunca se recarga sola.
- Temas automático, claro, oscuro y noche (solo rojo), con los colores del prototipo de escritorio.
- Atajos: Enter, Ctrl+Enter, Esc, Alt+B, Alt+M, Alt+F, Alt+Q y Ctrl+Mayús+N.
- Tipos de letra Inter, Space Grotesk y JetBrains Mono incluidos en la web (OFL 1.1): no se pide nada a Google.
- Imagen para compartir el enlace (Open Graph) y *social preview* del repositorio.

**Núcleo**
- Modos FreeDV, M17, RTTY, PSK31, JS8 y SSTV, y el RST habitual de cada modo (`rstPorDefecto`).
- Familias de modos (`TIPOS_MODO`): Fonía, Voz digital, Digitales y CW.
- Latitud y longitud de cada entidad, leídas de `cty.csv` con el oeste y el sur en negativo.

**Proyecto**
- GitHub Actions: tests del núcleo, compilación de la web y publicación en Pages.
- `herramientas/vista-previa/generar.mjs` para volver a generar la imagen para compartir.
- Este CHANGELOG y el README con la versión web.

### Cambiado

- Los modos van ordenados por familia: fonía, voz digital, digitales y CW.
- En el diario, el modo se elige en una lista desplegable agrupada por familia.
- En concursos, la frecuencia pasa a la fila de la hora y la fecha.

## [0.1-alfa] — 2026-12-11

Primera versión del [núcleo](nucleo/), sin interfaz.

### Añadido

- Núcleo en TypeScript sin dependencias, con tests en Node.
- DXCC con `cty.dat` o `cty.csv` (CTY-3639 de AD1C, licencia MIT) y las reglas de prefijos y sufijos de la especificación. `cty.csv` aporta el número DXCC de ADIF.
- Las entidades solo WAE (Sicilia) pasan a su entidad DXCC (Italia).
- Indicativos especiales y de concurso, rareza DXCC, clave de repetidos y plantillas de reglas.
- Hora local con el horario de verano europeo y pasar a limpio logs en papel.
- Bandas de LF a SHF agrupadas en LF/MF, HF, VHF, UHF y SHF; en concursos no salen las WARC ni 60 m.
- Modos FT8, FT4, CW, SSB, AM, FM, DMR, C4FM, D-STAR, P25 y NXDN. P25 y NXDN no son submodos de ADIF 3.1.8: van como `DIGITALVOICE` más `APP_CHIRPTENNA_SUBMODE`.
- Exportar ADIF 3.1.8 (`.adi` y `.adx`), Cabrillo 3.0 y CSV; leer y analizar importaciones ADIF.

### Cambiado

- El ejemplo `DE/EA4XYZ` de la especificación pasa a `DL/EA4XYZ`: `DE` no es un prefijo de transmisión en cty.

## [0.0] — 2026-12-10

Punto de partida del proyecto, antes de tener código.

### Añadido

- [Especificación de la v0.1](docs/especificacion.md).
- `datos/especiales.json`: indicativos especiales y de concurso por país, cada uno con su fuente oficial.
- `herramientas/rareza/`: cálculo de la rareza DXCC con datos de la Reverse Beacon Network.
- Logo e iconos (CC BY-ND 4.0).
- Licencia AGPL v3 o posterior y avisos de terceros.

[Sin publicar]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.4-beta...main
[0.4-beta]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.3-beta...v0.4-beta
[0.3-beta]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.2-beta...v0.3-beta
[0.2-beta]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.1-beta...v0.2-beta
[0.1-beta]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.1-alfa...v0.1-beta
[0.1-alfa]: https://github.com/sqtactical/Chirptenna-Log/compare/v0.0...v0.1-alfa
[0.0]: https://github.com/sqtactical/Chirptenna-Log/tree/v0.0
