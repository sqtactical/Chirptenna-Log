# Chirptenna Log — Especificación v0.1

## Qué es y alcance

Chirptenna Log es un logbook de radioaficionado de código abierto (AGPL v3) para un solo operador: el log del día a día y concursos o activaciones sencillas, como AM5FAB y EB5RCA en la Feria de Albacete. La v0.1 prioriza tres cosas, por este orden: que funcione sin fallos, que se vea bien y que exporte ADIF, Cabrillo y CSV correctos. Las integraciones van después.

La interfaz está prototipada en un lienzo de diseño (capturas en [pantallas/](pantallas/)), con todas las pantallas en tema claro, oscuro, modo noche y oscuro verde.

**Entra en la v0.1**

- Primer arranque: indicativo, nombre, locator e idioma.
- Un logbook diario único y un log separado por cada concurso o activación.
- Entrada rápida de QSOs con detección de repetidos según reglas configurables.
- País DXCC al escribir el indicativo, con prefijos y sufijos, y aviso de DXCC raro y muy raro.
- Buscar, editar y borrar QSOs, con deshacer.
- Pasar a limpio logs en papel, en hora local o UTC.
- Exportar ADIF, Cabrillo y CSV; importar ADIF.
- Resumen y cierre de concurso.
- Temas claro, oscuro y noche; versión móvil de la web.
- Botón para abrir el indicativo en QRZ.

**Fuera de la v0.1**

- Multioperador y fusión de logs de varios operadores.
- Subida a LoTW, eQSL, Club Log o QRZ Logbook.
- Control CAT de la radio, DX Cluster y conexión en directo con WSJT-X.
- Macros de CW o voz y gestión de QSL en papel.

## Plataformas y arquitectura

Una sola base de código web en TypeScript sirve las tres versiones: Tauri la empaqueta como programa instalado y como .exe portable, y la misma app se publica en GitHub Pages como PWA. Todo funciona sin conexión; la red solo se usa para abrir QRZ y para actualizar las tablas de prefijos.

| Versión | Empaquetado | Dónde guarda los logs | Tamaño objetivo |
| --- | --- | --- | --- |
| Instalada | Tauri, instalador .msi (Windows); .deb y .dmg después | Documentos › Chirptenna Log (de momento, IndexedDB de WebView2 en `webview`; SQLite más adelante) | < 15 MB |
| Portable | Tauri, un solo .exe | Carpeta `datos` junto al .exe, que reconoce por un archivo `portable` al lado (igual que la instalada) | < 15 MB |
| Web (github.io) | PWA instalable y sin conexión | IndexedDB del navegador | < 2 MB de descarga |

El código se divide en tres capas:

1. **Núcleo** (TypeScript puro, sin interfaz): modelo de datos, resolución DXCC, reglas de repetidos, conversión de horas, lectura y escritura de ADIF, Cabrillo y CSV. Se prueba con tests en Node y es igual en las tres versiones.
2. **Almacén**: una interfaz única con dos implementaciones, SQLite (escritorio) e IndexedDB (web).
3. **Interfaz**: las pantallas del lienzo, con los cuatro temas como variables de color.

La portable se reconoce por un archivo `portable` junto al .exe: si existe, los datos van a `datos`; si no, a Documentos.

## Flujo de pantallas

El primer arranque pide indicativo y modo una sola vez; a partir de ahí todo empieza en Inicio. El diario y el concurso son dos caminos separados que acaban en Exportar.

Recorrido: Primer arranque → Elegir modo → Configurar activación → Banda, modo y frecuencia → Inicio → Diario o Concurso → Exportar.

Desde Inicio, «Seguir» vuelve directo a la pantalla del último concurso abierto. Exportar también se abre desde el menú con Ctrl+E en cualquier pantalla.

## Modelo de datos

Hay cuatro entidades: el perfil del operador, el log (diario o concurso), el QSO y la regla de repetidos de cada concurso. Todas las horas se guardan en UTC, con formato ISO 8601.

**Perfil**: uno por operador; «Cambiar de operador» cambia de perfil.

| Campo | Tipo | Notas |
| --- | --- | --- |
| indicativo | texto | EA5XXX. Va a OPERATOR en ADIF |
| nombre | texto, opcional | Solo se exporta si el usuario lo pide |
| locator | texto, 4 o 6 caracteres | IM98 o IM98xx |
| idioma | es, en, ca |  |
| opciones.locator\_corresponsal | sí o no | Pedir el locator del otro y enseñar distancia y rumbo. Desactivado por defecto |

**Log**: el logbook diario es único; cada concurso o activación tiene el suyo.

| Campo | Tipo | Notas |
| --- | --- | --- |
| id | UUID |  |
| tipo | diario o concurso |  |
| actividad | concurso o activación | Solo eventos. Una activación no usa intercambio ni Cabrillo y admite WARC y 60 m |
| referencias | POTA, SOTA, WWFF, IOTA, WCA, DME, DEE, DVGE, DCE y otro diploma (nombre, referencia y QSOs que pide) | Solo activaciones: EA-0123, EA4/MD-001, EAFF-0123, EU-001, EA-01234, 46250, EVA-001, VGV-243, CM-001 |
| sig\_adif | programa | Qué diploma va en MY\_SIG al exportar si hay varios (el ADIF solo admite uno) |
| nombre | texto | Feria de Albacete |
| indicativo\_estacion | texto | AM5FAB. Va a STATION\_CALLSIGN |
| inicio, fin | fecha y hora UTC | Solo concursos; avisa de QSOs fuera |
| locator, club | texto, opcional |  |
| bandas, modos | listas | Lo que permite el evento |
| regla\_repetidos | Regla | Ver «Reglas de repetidos» |
| intercambio | solo RST, RST + serie, RST + provincia, RST + zona, RST + otro dato |  |
| intercambio\_enviado | texto, opcional | Lo que se envía siempre igual (provincia, zona, potencia) |
| puntuacion | concurso de la lista o fórmula propia | Ver «Puntos y multiplicadores». Sin ella se cuentan QSOs |
| cabecera\_cabrillo | objeto | Se recuerda para el siguiente envío |
| estado | abierto o cerrado | Cerrado = solo lectura, se puede reabrir |

**QSO**

| Campo | Tipo | Notas |
| --- | --- | --- |
| id | UUID |  |
| log\_id | UUID |  |
| indicativo | texto | Completo, con prefijo y sufijo: DL/EA4XYZ, EA5XXX/P |
| inicio\_utc | fecha y hora UTC | Precisión de minuto; segundos si vienen importados |
| banda | texto | 80m, 40m… Se deduce de la frecuencia si la hay |
| frecuencia\_mhz | decimal, opcional | 7.150 |
| modo, submodo | texto | SSB/USB, CW, FT8, FM… según ADIF |
| rst\_env, rst\_rec | texto | 59, 599, -10 |
| intercambio\_env, intercambio\_rec | texto, opcional | Serie o provincia |
| dxcc, pais, zona\_cq | número, texto, número | Calculados al guardar; editables |
| notas | texto |  |
| locator | texto, opcional | Del corresponsal, 4, 6 u 8 caracteres |
| ref\_pota, ref\_sota, ref\_wwff, ref\_iota | texto, opcional | Del corresponsal si también activa; POTA admite varias separadas por comas |
| sig, sig\_info | texto, opcional | Diploma del corresponsal sin campo propio (DME 46250, DEE EVA-001…): uno por QSO |
| repetido | sí o no | Calculado; se guarda si se aceptó a sabiendas |
| origen | tecleado, importado, pasado a limpio |  |
| hora\_apuntada, referencia | texto, local o UTC | Solo al pasar a limpio, para poder revisarlo |
| campos\_extra | pares etiqueta-valor | Campos ADIF que no usa; vuelven a salir al exportar |
| creado, modificado, borrado | fechas | El borrado es lógico, para poder deshacer |

## Indicativos, DXCC y rareza

El país se calcula con el archivo cty.csv de AD1C (Big CTY, [country-files.com](https://www.country-files.com/)), con licencia MIT, compatible con AGPL v3. Es la misma tabla que cty.dat, pero además trae el número de entidad DXCC que pide ADIF. Va incluido dentro del programa, con su aviso de licencia en la pantalla Acerca de y en el repositorio. En la web se actualiza solo: el día 3 de cada mes una tarea de GitHub Actions descarga el cty.csv de AD1C, lo comprueba (que se lee, que todas las entidades tienen número DXCC y coordenadas, y que indicativos de siempre dan su país de siempre), pasa los tests y, si ha cambiado, lo sube y vuelve a publicar la web. En el escritorio se actualizará desde Herramientas. El QSO guarda siempre el indicativo completo; el DXCC se resuelve con estas reglas, en orden:

1. Pasar a mayúsculas y quitar espacios.
2. Si el indicativo completo está en las excepciones exactas de la tabla (entradas `=INDICATIVO`), usar esa entidad.
3. Partir por `/`. Si hay `/MM` o `/AM`, no cuenta para ningún DXCC.
4. Quitar los sufijos que no cambian de entidad: `/P`, `/M`, `/QRP`, `/A`, `/LH`.
5. Si queda un sufijo de una cifra, cambia el distrito: EA5XXX/8 se busca como EA8 (Canarias).
6. Si queda otra parte además del indicativo base, esa parte manda: DL/EA4XYZ es Alemania y EA8/EA5XXX es Canarias.
7. Buscar el prefijo más largo que coincida.
8. Si el resultado es una entidad solo de la lista WAE (Sicilia, IT9), se guarda su entidad DXCC (Italia), que tiene el mismo número en cty.csv.

El indicativo base (sin prefijo ni sufijo) es el que se usa para abrir QRZ.

**Indicativos especiales y de concurso.** Al escribir un indicativo, el programa comprueba el indicativo base (sin /P, /M…) con las reglas de `datos/especiales.json` y, si coincide, muestra una etiqueta junto al país con el motivo. Solo avisa: no cambia el DXCC ni las reglas de repetidos. Primero se aplican las reglas de cada país, cada una con su fuente:

| País | Prefijos | Etiqueta | Fuente |
| --- | --- | --- | --- |
| España | AM, AN (evento nacional), AO (evento internacional) | Indicativo especial | [Secretaría de Estado de Telecomunicaciones](https://avance.digital.gob.es/espectro/radioaficionados/Paginas/solicitud-indicativos-especiales.aspx) |
| España | EG, EH | Especial o concurso | La misma |
| España | ED, EE, EF | Indicativo de concurso | La misma |
| Francia | TM, TO, TX | Indicativo especial | [ANFR](https://anfr.fr/fileadmin/Radioamateurs/DEMANDE_D_INDICATIF_SPECIAL_TEMPORAIRE.pdf) |
| Reino Unido | GB, GR | Indicativo especial | [Wikipedia](https://en.wikipedia.org/wiki/Call_signs_in_the_United_Kingdom) |
| EE. UU. | 1x1: K, N o W + cifra + letra (no X) | Indicativo especial | [ARRL](https://www.arrl.org/special-event-call-signs) |

Para buscar el país, los prefijos especiales españoles se tratan como EA con la misma cifra: AM8ABC es Canarias. Si ninguna regla de país coincide, se aplican unas reglas generales que marcan «Posible especial»: dos o más cifras tras el prefijo (DL22PEACE, 4A90IARU), tres o más cifras seguidas (W100AW) o un sufijo de cuatro letras o más. Alemania, Italia y Portugal no tienen reglas propias todavía: falta una fuente oficial clara sobre sus prefijos especiales, así que de momento solo se les aplican las reglas generales.

**Rareza.** No hay ninguna lista de DXCC más buscados que se pueda incluir en un programa AGPL. La de [Club Log](https://clublog.org/mostwanted.php) no indica licencia y su API pide una clave que no puede publicarse. La del [GDXF](https://gdxf.de/mostwanted/), que sale del marcador anual del DARC, no ofrece descarga, y su [aviso legal](https://gdxf.de/en/imprint.php) exige permiso escrito y solo permite el uso privado no comercial. La [lista de menos reclamados de la ARRL](https://www.arrl.org/least-claimed-list) es de 2018 y no se puede reproducir sin permiso. La encuesta de DX Magazine dejó de publicarse en 2014. Wikipedia no tiene una lista de entidades con datos de rareza: la [lista de expediciones](https://en.wikipedia.org/wiki/List_of_DX-peditions) solo recoge unas quince.

Por eso Chirptenna Log lleva su propia lista, `rareza.json`, calculada por el proyecto y publicada con la misma licencia que el programa, AGPL v3 o posterior. Asigna a cada entidad DXCC de cty.dat (por su prefijo principal) un nivel, «muy raro» o «raro», y el motivo.

1. **Actividad medida.** Un script del repositorio (`herramientas/rareza`) descarga los archivos diarios de un año de la [Reverse Beacon Network](https://www.reversebeacon.net/raw_data/). La RBN los ofrece libremente para estudio y análisis, y a cambio pide compartir los resultados con su comunidad. El script resuelve cada indicativo con el mismo cty.dat del programa y cuenta en cuántos días distintos se oyó cada entidad. Un indicativo solo cuenta un día si lo oyeron al menos tres skimmers distintos, para descartar los mal decodificados, y no cuentan las balizas (avisos de tipo BEACON e indicativos acabados en /B). Como punto de partida, menos de 10 días al año es «muy raro» y menos de 60 es «raro»; los umbrales se ajustan al ver los datos. Solo se publican esos recuentos por entidad, nunca los avisos originales.
2. **Correcciones a mano.** La RBN oye sobre todo CW y modos digitales, y una expedición grande infla un año concreto. Cada corrección lleva su motivo («sin radioaficionados residentes», «hace falta permiso de acceso», «expedición en 2026») y un enlace a una fuente primaria.
3. **Reglas.** `METODO.md` explica el cálculo. La plantilla de pull request pide confirmar que no se han copiado datos de listas de terceros. La lista se regenera una vez al año y los resultados se comparten con la comunidad de la RBN.

| Nivel en rareza.json | Aviso | Qué pasa al guardar |
| --- | --- | --- |
| muy raro | DXCC muy raro (rojo) | Pide un segundo Enter: «Este DXCC es muy raro. ¿Seguro que lo has escrito bien?» |
| raro | DXCC raro (ámbar) | Solo la etiqueta |
| Sin nivel | Ninguno |  |

La etiqueta «Nuevo en 20m» sale cuando ese DXCC no está todavía en el logbook diario en esa banda, y «Nuevo en 20m CW» cuando está en la banda pero no en esa familia de modo (fonía, voz digital, digitales o CW). Debajo, la ficha enseña una tabla banda × familia de modo con el indicativo (● esa estación, contando EA5XXX y EA5XXX/P como la misma) y su país (○ solo el país). Columnas: 160 m y HF siempre, y las demás bandas si tienen QSOs o están elegidas.

## Bandas y modos

Las bandas a operar se eligen con cinco botones de rango y, dentro de cada uno, sus bandas. Son las de la tabla de bandas de ADIF 3.1.8 asignadas en la Región 1 de la IARU; 1,25 m y 33 cm, que son solo de la Región 2, no se ofrecen.

| Grupo | Bandas |
| --- | --- |
| LF/MF | 2190m, 630m, 160m |
| HF | 80m, 60m, 40m, 30m, 20m, 17m, 15m, 12m, 10m |
| VHF | 6m, 4m, 2m |
| UHF | 70cm, 23cm, 13cm |
| SHF | 9cm, 6cm, 3cm, 1.25cm |

**En un concurso no se pueden elegir las bandas WARC (30, 17 y 12 m) ni la de 60 m**, porque los concursos no las permiten. Salen tachadas, con el motivo, para que se vea por qué no están. En el logbook diario sí se pueden usar. Si se escribe una frecuencia de esas bandas en un concurso, el programa avisa de que está fuera de las bandas del evento.

En «Banda, modo y frecuencia», antes de empezar, los botones de rango solo se activan si el evento tiene bandas en ese rango.

Los modos se agrupan por tipo. Cada botón se guarda con el MODE y el SUBMODE de ADIF:

| Tipo | Botón | MODE / SUBMODE en ADIF |
| --- | --- | --- |
| Digital | FT8 | FT8 |
| Digital | FT4 | MFSK / FT4 |
| Telegrafía | CW | CW |
| Fonía | SSB, AM, FM | SSB (USB o LSB como submodo), AM, FM |
| Voz digital | DMR, C4FM, D-STAR | DIGITALVOICE / DMR, C4FM, DSTAR |
| Voz digital | P25, NXDN | DIGITALVOICE, y el nombre en APP\_CHIRPTENNA\_SUBMODE |

ADIF 3.1.8 no tiene submodo para P25 ni NXDN, así que se exportan como DIGITALVOICE sin submodo, y el nombre va en un campo propio para no perderlo al volver a importar. Para los repetidos agrupados por tipo, la voz digital cuenta como fonía, y en Cabrillo sale como PH.

## Reglas de repetidos

Un QSO es repetido cuando ya hay otro en el mismo log con la misma clave. La clave es el indicativo sin sufijos, más las partes que active la regla del concurso. EA5XXX, EA5XXX/P, EA5XXX/M y EA5XXX/8 son el mismo indicativo para los repetidos, aunque el QSO guarda el indicativo tal como se escribió. Un prefijo sí lo hace distinto: EA8/EA5XXX transmite desde otra entidad.

- **Banda**: 40m y 20m cuentan aparte.
- **Modo**: modo exacto, o agrupado en fonía (SSB, AM, FM), CW y digital (FT8, FT4, RTTY, PSK…).
- **Día**: el día cambia a las 00:00 UTC o a las 00:00 hora local, según las bases.

| Plantilla | Banda | Modo | Día | Ejemplo: EA1AAA ya trabajado en 40m CW el sábado |
| --- | --- | --- | --- | --- |
| 1 por banda, modo y día | sí | sí | sí | Valen 40m SSB el sábado y 40m CW el domingo |
| 1 por banda y modo | sí | sí | no | Vale 40m SSB; 40m CW el domingo es repetido |
| 1 al día, cualquier modo | no | no | sí | Solo vale el domingo |
| Sin repetidos | no | no | no | Ninguno más vale |
| Personalizada | elegir | elegir | elegir |  |

Qué hace el programa con un repetido, a elegir en el concurso:

- **Avisar** (por defecto): aviso ámbar con la hora del QSO anterior; Ctrl+Enter lo guarda marcado como repetido.
- **No dejar guardarlo**.
- **Guardarlo sin avisar**, marcado.

Los repetidos marcados salen en Cabrillo, porque los correctores los descuentan sin penalizar, y no puntúan en el resumen. El logbook diario no aplica ninguna regla: solo muestra cuántas veces has trabajado ese indicativo.

## Puntos y multiplicadores

La puntuación es la suma de puntos por la suma de multiplicadores. Los repetidos y los borrados no cuentan; un QSO en una banda o modo que no es del concurso vale 0 y sale en «Antes de enviarlo». Se calcula en orden de hora, así que el multiplicador es del primer QSO que lo consigue. Las reglas están en `nucleo/src/puntos.ts` y salen de las bases enlazadas ahí, leídas en diciembre de 2026.

| Concurso | Puntos (desde España) | Multiplicadores |
| --- | --- | --- |
| S.M. El Rey CW y SSB | 2 con EA, 1 con el resto | Provincia, país salvo los españoles y SMR, por banda |
| CNCW | 1 | Provincia y distrito salvo los propios, HQ y SU, por banda |
| Municipios Españoles | 1 | Municipio (DME) y HQ, por banda |
| EA RTTY y EA PSK63 | 2 con EA, 1 con el resto | País, provincia, área de W, VE, JA y VK, y HQ, por banda |
| CQ WW CW y SSB | 3 otro continente, 1 otro país, 0 el mismo | Zona CQ y país (DXCC y WAE), por banda |
| CQ WW RTTY | 3, 2 y 1 | Zona CQ, país y estado o provincia de W/VE, por banda |
| CQ WPX CW y SSB | 3, 1 y 1; 6, 2 y 1 en 40, 80 y 160 m | Prefijo, una vez en todo el concurso |
| CQ WPX RTTY | 3, 2 y 1; el doble en 40 y 80 m | Prefijo, una vez en todo el concurso |
| ARRL DX CW y SSB | 3 con W/VE, 0 con el resto | Estado o provincia de W/VE, por banda |
| IARU HF | 1 misma zona ITU o HQ, 3 mismo continente, 5 otro | Zona ITU y HQ, por banda |
| Fórmula propia | A elegir: mismo país, otro país, otro continente | Ninguno, país, provincia, prefijo, zona o intercambio |

Decisiones:

- La zona recibida manda sobre la de cty.csv; si falta o no es válida, se usa la de cty.csv.
- Las estaciones sin país (/MM o prefijo desconocido) valen 0 puntos y se avisan. En el CQ WW cuentan por la zona, como dicen las bases.
- «EADX-100», la lista de países de URE, se toma igual que la del DXCC.
- Las bases de URE piden que cada QSO esté en dos logs para que valga. Eso solo lo puede ver el corrector.

## Hora y fechas

Los QSOs se guardan siempre en UTC; la hora local solo se muestra si el usuario la activa en Preferencias. Al registrar en directo, la hora la pone el reloj del equipo, sin que se pueda editar en el momento; se corrige después en Buscar y editar.

**Pasar a limpio un log en papel.** El usuario elige si la hora apuntada está en hora local o en UTC, y la zona horaria. La conversión sigue la regla europea de horario de verano: desde el último domingo de marzo hasta el último domingo de octubre.

| Zona | Invierno | Verano |
| --- | --- | --- |
| Península, Baleares, Ceuta y Melilla | CET, UTC+1 | CEST, UTC+2 |
| Canarias | WET, UTC+0 | WEST, UTC+1 |

Reglas al pasar a limpio:

- La hora se escribe con 4 cifras (1814) o con dos puntos (18:14).
- Si la hora local menos el desfase da negativo, el QSO pasa al día anterior en UTC: 01:30 CEST del 13/09 se guarda como 23:30 UTC del 12/09.
- Si una hora es menor que la de la línea anterior, se entiende que pasó la medianoche y la fecha avanza un día.
- Banda, modo y RST se mantienen de una línea a la siguiente.
- Se guardan la hora apuntada y su referencia, para poder revisar la conversión.

Por ahora solo se ofrecen las zonas de España. Añadir cualquier zona IANA (Europe/Lisbon…) es trivial con la librería de fechas del sistema.

## Exportar ADIF

Se exporta en .adi (texto con etiquetas `<CAMPO:longitud>valor`) siguiendo la última versión publicada de ADIF, la [3.1.8](https://adif.org/318/ADIF_318.htm) (actualizada el 12 de octubre de 2026), y se declara en ADIF\_VER. Al salir una versión nueva se revisa y se sube; un archivo válido para una versión lo es también para las siguientes.

Cabecera:

```
Exportado con Chirptenna Log 0.1
<ADIF_VER:5>3.1.8 <PROGRAMID:14>Chirptenna Log <PROGRAMVERSION:3>0.1
<CREATED_TIMESTAMP:15>20260914 180300
<EOH>
```

| Campo ADIF | De dónde sale | Ejemplo | Cuándo |
| --- | --- | --- | --- |
| CALL | indicativo completo | DL/EA4XYZ | Siempre |
| QSO\_DATE | inicio\_utc, AAAAMMDD | 20260912 | Siempre |
| TIME\_ON | inicio\_utc, HHMM o HHMMSS | 1714 | Siempre |
| BAND | banda, en minúsculas | 40m | Siempre |
| FREQ | frecuencia en MHz | 7.150 | Si se conoce |
| MODE, SUBMODE | modo y submodo | SSB / USB · MFSK / FT4 | Siempre; submodo si lo hay |
| RST\_SENT, RST\_RCVD | RST | 59 · 579 | Siempre |
| STATION\_CALLSIGN | indicativo del log | AM5FAB | Siempre |
| OPERATOR | indicativo del perfil | EA5XXX | Siempre |
| MY\_GRIDSQUARE | locator del log o del perfil | IM98 | Si se conoce |
| DXCC, COUNTRY, CQZ | entidad calculada | 230 · FEDERAL REPUBLIC OF GERMANY · 14 | Si hay entidad |
| STX, SRX o STX\_STRING, SRX\_STRING | intercambio | 012 · AB | Si el concurso lo usa |
| GRIDSQUARE, DISTANCE | locator del corresponsal y km desde el propio | IN80DK · 312 | Si hay locator |
| POTA\_REF, SOTA\_REF, WWFF\_REF | referencias del corresponsal | EA-0456 | Si las hay |
| MY\_POTA\_REF, MY\_SOTA\_REF, MY\_WWFF\_REF | referencias de la activación | EA-0123 | Solo activaciones |
| IOTA, MY\_IOTA | isla del corresponsal y la propia | EU-001 | Si las hay |
| SIG, SIG\_INFO | diploma del corresponsal | DVGE · VGV-243 | Si lo hay |
| MY\_SIG, MY\_SIG\_INFO | diploma de la activación (uno por archivo) | DME · 46250 | Solo activaciones con diploma |
| COMMENT | notas | Club EB5RCA | Si hay notas |
| APP\_CHIRPTENNA\_DUPE | repetido marcado | Y | Solo repetidos |
| Campos importados no usados | campos\_extra | APP\_WSJTX\_… | Tal como llegaron |

Cada QSO acaba en `<EOR>`. La longitud de cada campo se calcula al escribirlo, nunca a mano. FT8 se exporta como MODE FT8 y FT4 como MODE MFSK con SUBMODE FT4, que es como lo define ADIF.

Acentos y eñes: en .adi solo caben caracteres ASCII, porque la especificación no permite allí los campos internacionales. Las notas, nombres de país y comentarios se escriben en .adi sin acentos (á → a, ñ → n), y la longitud de cada campo cuenta caracteres ASCII. Quien necesite el texto completo exporta en .adx, que es XML en UTF-8 y admite los campos internacionales (COMMENT\_INTL, NOTES\_INTL).

## Exportar Cabrillo

Cabrillo 3.0 es el formato para enviar un concurso: solo se ofrece para logs de concurso y exporta el log entero, repetidos marcados incluidos. La cabecera se rellena con los datos del log y lo que el usuario escriba en la pantalla Exportar, y se recuerda para el siguiente envío.

| Etiqueta | Valor | De dónde sale |
| --- | --- | --- |
| START-OF-LOG | 3.0 | Fijo |
| CREATED-BY | Chirptenna Log 0.1 | Fijo |
| CONTEST | FERIA-ALBACETE | El nombre oficial si el concurso es de la lista; si no, lo escribe el usuario, en mayúsculas |
| CALLSIGN | AM5FAB | Indicativo del log |
| CATEGORY-OPERATOR | SINGLE-OP | Fijo: programa de un solo operador |
| CATEGORY-ASSISTED | NON-ASSISTED | Fijo en la v0.1 |
| CATEGORY-BAND | ALL o la banda única (40M) | Calculado con los QSOs |
| CATEGORY-MODE | SSB, CW, DIGI o MIXED | Calculado con los QSOs |
| CATEGORY-POWER | QRP, LOW o HIGH | Lo elige el usuario |
| CATEGORY-STATION | FIXED, PORTABLE o MOBILE | Lo elige el usuario |
| CLUB | EB5RCA | Del log |
| OPERATORS | EA5XXX | Del perfil |
| CLAIMED-SCORE | 138 | La puntuación calculada; sin fórmula de puntos, los QSOs válidos |
| NAME, EMAIL, SOAPBOX | texto | Opcionales; solo salen si se rellenan |
| QSO | una línea por QSO | Ver abajo |
| END-OF-LOG |  | Fijo |

Cada línea QSO lleva, separados por espacios y con ancho fijo: frecuencia en kHz alineada a la derecha en 5 caracteres, modo (PH para fonía, CW, DG para digital, FM, RY para RTTY), fecha AAAA-MM-DD, hora HHMM en UTC, mi indicativo, RST e intercambio enviados, su indicativo y RST e intercambio recibidos.

```
QSO:  7150 PH 2026-09-12 1714 AM5FAB        59  DL1ABC        59
QSO:  7025 CW 2026-09-12 1648 AM5FAB        599 EA1AAA        579
```

Para VHF y superiores, la frecuencia se escribe como banda (144 para 2 m), según la especificación. El intercambio de cada concurso (número de serie, provincia) añade sus columnas después del RST.

## Exportar CSV

El CSV es para hojas de cálculo: UTF-8 con BOM (para que Excel lea bien los acentos), una fila de cabecera y una fila por QSO. El separador se elige: punto y coma con coma decimal (por defecto, para Excel en español) o coma con punto decimal. Los valores con separador, comillas o saltos de línea van entre comillas dobles.

```csv
fecha_utc;hora_utc;indicativo;banda;frecuencia_mhz;modo;rst_env;rst_rec;pais;dxcc;mi_indicativo
2026-09-12;17:14;DL1ABC;40m;7,150;SSB;59;59;Alemania;230;AM5FAB
2026-09-12;16:48;EA1AAA;40m;7,025;CW;599;579;España;281;AM5FAB
```

Los nombres de columna van en español y sin acentos, y no cambian con el idioma de la interfaz, para que una hoja de cálculo preparada siga funcionando.

## Importar ADIF

Se importan archivos .adi y .adx de cualquier programa (WSJT-X, JTDX, Log4OM, LoTW…) al logbook diario o a un concurso. Antes de importar nada se muestra el análisis y una vista previa; después se hace una copia de seguridad y la importación se puede deshacer entera.

Cada QSO del archivo cae en uno de estos grupos:

| Grupo | Criterio | Qué se hace |
| --- | --- | --- |
| Nuevo | No está en el log de destino | Se importa |
| Corregido | Le falta algo que se puede deducir | Se importa con la corrección, que se lista: banda sacada de la frecuencia, país calculado si falta DXCC |
| Ya estaba | Mismo indicativo, banda y modo, con menos de 2 minutos de diferencia | Se salta (por defecto) o se importa, a elegir |
| Error | Falta CALL, fecha u hora, o una fecha no existe | No se importa y se lista para meterlo a mano |

Los campos que Chirptenna no usa se guardan en campos\_extra y vuelven a salir al exportar ADIF. Si el archivo trae STATION\_CALLSIGN y no coincide con el del log de destino, se avisa antes de importar.

## Temas, accesibilidad e idioma

Hay cuatro temas, todos con las mismas pantallas; cambian solo las variables de color.

| Tema | Paleta | Para qué |
| --- | --- | --- |
| Claro | Fondo #F4F6F8, azul marino #1D3557, ámbar #F2A541 | Uso de día y al sol |
| Oscuro | El del programa Chirptenna: fondo #0E1022, tarjetas #171A33, dorado #E0B84F | Uso de noche normal |
| Noche | Solo rojo sobre negro; lo más brillante es #DC2212 | Conservar la visión nocturna. Ctrl+Shift+N, con regulador de brillo |
| Automático | Claro u oscuro según el sistema | Por defecto |

El tema oscuro verde del lienzo queda como alternativa, sin incluir en la v0.1.

Accesibilidad:

- Todo se puede hacer con teclado: Enter guarda, Esc limpia, Alt+B, Alt+M y Alt+F cambian banda, modo y frecuencia, Alt+Q abre QRZ, Ctrl+F busca.
- Contraste de texto de al menos 4,5:1 en claro y oscuro.
- Ningún aviso depende solo del color: repetidos, rarezas y errores llevan icono y texto, que es lo que los distingue en el modo noche.
- Tamaño de letra normal, grande y muy grande.

Idiomas de la v0.1: español, inglés y catalán, con los textos en archivos separados para que se puedan traducir más.

## Datos, copias de seguridad y privacidad

Cada QSO se guarda en cuanto se pulsa Enter; no hay botón de guardar el log. Cada copia de seguridad es un ADIF completo, legible por cualquier otro programa, más un JSON con la configuración del log (reglas, cabecera Cabrillo).

- **Copia automática**: cada 50 QSOs (configurable: 25, 50 o solo al cerrar) y al cerrar el programa o un concurso.
- **Cuántas se guardan**: las últimas 10 (configurable: 5, 10 o 30), en una carpeta `copias` junto a los datos.
- **Antes de importar** se hace siempre una copia.
- **Versión web**: los datos viven en el navegador y se pierden si se borran sus datos. La pantalla «Copias de seguridad» descarga una copia completa (JSON con perfil, logs y su configuración, y QSOs, también los borrados) y la restaura añadiendo lo que falta o sustituyéndolo todo. En Chrome y Edge de escritorio, la copia se escribe sola en una carpeta elegida por el usuario (un archivo por día, los 30 últimos) unos segundos después de cada cambio y al salir; si esa carpeta es de Google Drive, OneDrive o Dropbox, sube a la nube. El programa avisa al llevar 50 QSOs sin exportar ni copia.

Privacidad: no hay cuentas, telemetría ni servidor propio. Los datos salen del equipo solo cuando el usuario exporta un archivo o pulsa QRZ, que abre la ficha pública en su navegador. Nombre y correo del operador solo aparecen en un Cabrillo si el usuario los escribe.

## QRZ e integraciones futuras

El botón QRZ abre `https://www.qrz.com/db/<indicativo base>` en el navegador del sistema, con Alt+Q o con el botón junto al indicativo. Está en el diario, en la pantalla de concurso, al editar un QSO y en el móvil, y se puede ocultar en Preferencias. No usa la API de QRZ ni necesita cuenta: sin sesión en qrz.com se ve la ficha básica.

Integraciones para después de la v0.1, en el orden en que más ahorran trabajo:

1. Subir QSOs a LoTW y a QRZ Logbook (solo en escritorio, ver abajo).
2. Rellenar nombre y locator desde QRZ (necesita suscripción XML del usuario).
3. Subir QSOs a Club Log y eQSL.
4. Recibir QSOs de WSJT-X y JTDX en directo por UDP (hecho en escritorio, ver abajo).
5. Control CAT de la radio para leer frecuencia y modo.
6. DX Cluster.

**LoTW y QRZ, en la versión de escritorio.** No se hacen desde la web: LoTW exige firmar con el certificado del usuario, y el navegador bloquea las llamadas a la API de QRZ desde otra web (habría que pasar la clave por un servidor intermedio).

- **LoTW**: un botón «Subir a LoTW» exporta el ADIF de lo pendiente (ni borrados ni repetidos) y llama a TQSL (`tqsl -d -u -a compliant -x -l <ubicación> archivo.adi`), que firma con el certificado del usuario y sube. Chirptenna Log no toca el certificado. El resultado se lee en la última línea de TQSL, «Final Status: … (código)»: 0 subido, 8 nada nuevo, 9 subidos los nuevos; el resto son errores ([referencia](https://lotw.arrl.org/lotw-help/cmdline/)). Los QSOs subidos se marcan para no repetirlos. Las confirmaciones se piden a `lotwreport.adi` con `qso_query=1`, `qso_qsl=yes` y `qso_qslsince` igual al `APP_LoTW_LASTQSL` de la vez anterior, para traer solo lo nuevo ([referencia](https://lotw.arrl.org/lotw-help/developer-query-qsos-qsls/)). Si la respuesta no trae `<EOH>`, LoTW ha devuelto una página de error (normalmente usuario o contraseña).
- **QRZ Logbook**: el usuario pega la clave de su logbook (Settings del logbook en qrz.com), que se guarda en el almacén seguro del sistema. Subida al guardar cada QSO o con un botón, con `ACTION=INSERT`; los rechazados por duplicado se marcan como ya subidos. **Todas las acciones de la API (INSERT, FETCH, STATUS) piden suscripción de QRZ** ([referencia](https://www.qrz.com/docs/logbook/QRZLogbookAPI.html)), y cada petición lleva un User-Agent con el programa y su versión (`ChirptennaLog/0.1-beta`). Las confirmaciones se traen con `ACTION=FETCH` y `OPTION=STATUS:CONFIRMED,MAX:250,AFTERLOGID:n`, de 250 en 250.
- En los dos casos, cada QSO guarda si se ha subido y cuándo, si está confirmado y cuándo, y en QRZ su logid. La exportación ADIF lleva `LOTW_QSL_SENT`/`LOTW_QSLSDATE`, `LOTW_QSL_RCVD`/`LOTW_QSLRDATE`, `QRZCOM_QSO_UPLOAD_STATUS`/`QRZCOM_QSO_UPLOAD_DATE` y los campos de QRZ `APP_QRZLOG_LOGID`, `APP_QRZLOG_STATUS` y `APP_QRZLOG_QSLDATE`. Un estado distinto de «Y» (por ejemplo R, pedido) se conserva tal como llegó.
- Cada confirmación se empareja con un QSO como aconseja LoTW: mismo indicativo, banda y fecha, con hasta media hora de diferencia; el modo solo desempata. Si un QSO está en LoTW o en QRZ, se marca también como subido.
- **Ya en la web**: la pantalla «LoTW y QRZ» (`#/confirmaciones`) enseña cuántos QSOs hay subidos y confirmados y cuántos países confirmados, e importa las confirmaciones desde el informe que se descarga de la web de LoTW o el ADIF exportado de QRZ, enseñando antes qué va a cambiar. La lista de QSOs marca los confirmados (✓ LoTW, ✓ QRZ). Para subir a LoTW desde la web se exporta el ADIF y se firma con TQSL a mano.

**WSJT-X y JTDX, en la versión de escritorio.** El programa escucha en `127.0.0.1:2237` (o en un grupo multicast) y pasa a la ventana solo los mensajes de latido (0), estado (1), cierre (6) y QSO registrado en ADIF (12); el 5 repite el mismo QSO en binario y se ignora. También acepta el ADIF suelto del servidor UDP secundario. No contesta nada a WSJT-X.

- El QSO va al log abierto en pantalla, si no al diario, o siempre al log elegido; si ese está cerrado, al diario.
- Mismo criterio que al importar: con el mismo indicativo, banda y modo a menos de 2 minutos no se duplica.
- El contacto ya está hecho, así que en un concurso un repetido se guarda marcado aunque la regla sea no dejar guardar.
- Si WSJT-X usa otro indicativo que el del log, se guarda y se avisa.

## Plan de versiones

El orden va de dentro afuera: primero el núcleo que escribe archivos correctos, después la interfaz y por último la web. Cada fase se cierra solo cuando pasa su comprobación.

1. **0.1-alfa, núcleo.** Modelo de datos, DXCC, repetidos, conversión de horas, exportar ADIF, Cabrillo y CSV, importar ADIF. Se cierra cuando los tests pasan y un ADIF exportado se importa sin errores en TQSL (LoTW) y en otro logger.
2. **0.1-beta, web en github.io.** Primer arranque, inicio, diario, concurso, registro, importar y exportar, con los tres temas y sin conexión. Después, buscar y editar, resumen y pasar a limpio. Se cierra tras usarla en una activación real y enviar su Cabrillo sin que el corrector lo rechace. La versión de escritorio (Tauri) envuelve la misma web.
3. **0.1, versión pública.** Escritorio instalada y portable, móvil, preferencias e idiomas. Publicación en GitHub con código AGPL v3 y binarios.
4. **0.2, integraciones.** Las de la sección anterior, empezando por subir a LoTW y a QRZ Logbook desde la versión de escritorio.
