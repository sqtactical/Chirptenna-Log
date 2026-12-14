# Chirptenna Log en la web

La versión que se publica en [GitHub Pages](https://sqtactical.github.io/Chirptenna-Log/). Es una página sin servidor: los QSOs se guardan en el navegador (IndexedDB) y funciona sin conexión una vez abierta, gracias al service worker. Se puede instalar como aplicación desde el navegador.

Usa el [núcleo](../nucleo/) tal cual, sin framework y sin dependencias: `construir.mjs` quita los tipos de TypeScript con la función que trae Node (`stripTypeScriptTypes` de `node:module`) y deja todo en `web/dist`. Lo que hace la app para quien la usa está en el [README principal](../README.md).

## Probarla en local

Hace falta Node 24 o posterior.

```
node web/construir.mjs
node web/servir.mjs
```

y abrir http://localhost:5180/ (se puede pasar otro puerto: `node web/servir.mjs 8080`).

El service worker sirve la app desde su caché, así que tras compilar de nuevo el navegador puede seguir enseñando la versión anterior. En las herramientas de desarrollo, **Application → Service workers → Update on reload** lo evita. Sin eso, la app enseña el aviso «Hay una versión nueva» y basta con pulsar Actualizar.

## Publicación

Cada `push` a `main` pasa los tests del núcleo, compila la web y la publica con GitHub Actions ([`.github/workflows/web.yml`](../.github/workflows/web.yml)). En el repositorio, **Settings → Pages → Source** tiene que estar en **GitHub Actions**.

`construir.mjs` calcula la versión del service worker a partir del contenido de todos los archivos. Si cambia cualquier cosa, el navegador descarga el service worker nuevo, que guarda la app nueva en la caché y toma el control; la página avisa con un botón para actualizar y nunca se recarga sola, para no cortar a nadie a mitad de un QSO. Además de al abrirla, mira si hay versión nueva cada 30 minutos y al volver a la pestaña.

## Qué hay

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Cabecera, etiquetas para compartir el enlace (Open Graph) y arranque |
| `estilos.css` | Todos los estilos y los colores de los temas claro, oscuro, automático y noche |
| `sw.js` | Service worker: la app sin conexión. `construir.mjs` rellena la versión y la lista de archivos |
| `manifest.webmanifest` | Para instalarla como aplicación |
| `fuentes/` | Inter, Space Grotesk y JetBrains Mono (parte latina, OFL 1.1), con sus licencias |
| `construir.mjs` | Compila a `web/dist`: quita los tipos, copia datos, marca y fuentes, y prepara el service worker |
| `servir.mjs` | Servidor estático para probar en local |
| `src/app.ts` | Rutas (`#/…`), tema, reloj UTC, versión y aviso de versión nueva |
| `src/arranque.ts` | Primer arranque: indicativo, nombre, locator e idioma |
| `src/inicio.ts` | Inicio: diario, concurso nuevo, seguir con el último y lista de concursos |
| `src/evento.ts` | Configurar un concurso: bandas por grupos (sin WARC ni 60 m), modos, intercambio, repetidos, «Así puntúa» y «Así se exportará» |
| `src/registro.ts` | Registro de QSOs del diario y de los concursos: país, especiales, rareza, repetidos, número de serie, búsqueda y paneles |
| `src/selector.ts` | Banda y modo agrupados: listas desplegables y selector en dos pasos |
| `src/editar.ts` | Ventana para editar un QSO y recálculo de los repetidos |
| `src/paises.ts` | Panel «Países trabajados»: lista por continente y mapamundi |
| `src/mapa.ts` | Contorno de los continentes para el mapa (equirrectangular, 360 × 140) |
| `src/limpio.ts` | Pasar a limpio un log en papel: hoja, conversión en vivo, pegar desde hoja de cálculo y borrador |
| `src/resumen.ts` | Resumen y cierre de un concurso |
| `src/copias.ts` | Pantalla de copias de seguridad: copia completa, copia automática y restaurar |
| `src/confirmaciones.ts` | Pantalla «LoTW y QRZ»: cifras e importar confirmaciones |
| `src/pestanas.ts` | Aviso si la app está abierta en otra pestaña (Web Locks) |
| `src/copia-auto.ts` | Copia completa y copia automática en una carpeta (API de acceso a archivos) |
| `src/borrar.ts` | Botón para eliminar un concurso, con confirmación y ADIF de copia |
| `src/exportar.ts` | Exportar ADIF, ADX, Cabrillo y CSV con vista previa y comprobaciones; importar ADIF |
| `src/almacen.ts` | IndexedDB: perfil, logs y QSOs |
| `src/datos.ts` | Carga `cty.csv`, `especiales.json` y `rareza.json` |
| `src/ui.ts` | Utilidades de interfaz: crear elementos, avisos, descargas e iconos |

## Rutas

| Ruta | Pantalla |
| --- | --- |
| `#/arranque` | Primer arranque o cambiar los datos del operador |
| `#/` | Inicio |
| `#/evento/nuevo` · `#/evento/<id>` | Crear o configurar un concurso |
| `#/log/<id>` | Registro de QSOs (diario o concurso) |
| `#/exportar/<id>` | Importar y exportar |
| `#/copias` | Copias de seguridad (se abre también sin perfil, para restaurar en un navegador nuevo) |
| `#/resumen/<id>` | Resumen y cierre de un concurso |
| `#/limpio` · `#/limpio/<id>` | Pasar a limpio un log en papel (al diario o al log indicado) |

## Datos en el navegador

Base de datos IndexedDB `chirptenna-log`, versión 1, con tres almacenes:

| Almacén | Clave | Qué guarda |
| --- | --- | --- |
| `config` | `clave` | Perfil del operador, último log abierto, fechas de la última exportación y la última copia, y la carpeta de la copia automática |
| `logs` | `id` | Diario y concursos |
| `qsos` | `id`, índice `logId` | QSOs. Borrar uno solo lo marca (`borrado`), para poder deshacer |

Las preferencias de pantalla (tema y vista del panel de países) y el borrador de «Pasar a limpio» van en `localStorage`. Los datos viven solo en ese navegador: si se borran los datos del sitio, se pierden. La app avisa cuando hay 50 QSOs o más sin exportar.
