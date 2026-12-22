# Chirptenna Log — versión de escritorio

Programa para Windows hecho con [Tauri 2](https://tauri.app/). Envuelve la misma web de [`web/`](../web/) y le añade lo que un navegador no puede hacer:

- **Guardar como…**: ADIF, Cabrillo, CSV y copias se guardan donde elijas, con su extensión.
- **Copias automáticas** cada día en la carpeta `copias` de los datos (las 30 últimas), sin pedir permiso.
- **LoTW**: firma y sube con TQSL (`tqsl -d -u -a compliant -x -l <ubicación>`) y trae las confirmaciones nuevas de `lotwreport.adi`.
- **QRZ Logbook**: sube QSO a QSO con la API (`ACTION=INSERT`) y trae los confirmados (`ACTION=FETCH`). La API de QRZ Logbook pide suscripción.
- **WSJT-X y JTDX en directo**: escucha su puerto UDP (2237) y guarda cada QSO registrado. Solo recibe, y solo de este ordenador salvo que se ponga una dirección multicast.
- **Claves** (contraseña de LoTW y clave de API de QRZ) en el almacén seguro del sistema: el Administrador de credenciales de Windows.

## Dónde se guardan los datos

| Versión | Carpeta |
| --- | --- |
| Instalada (.msi o instalador .exe) | `Documentos\Chirptenna Log` |
| Portable (.zip) | `datos`, junto al `.exe`. La reconoce por el archivo `portable` que va al lado |

Dentro: `webview` (el log, en la base de datos de WebView2), `copias` y `lotw` (el último archivo enviado a TQSL).

## Compilar

Lo hace GitHub Actions ([`escritorio.yml`](../.github/workflows/escritorio.yml)) en cada cambio: tests del núcleo, web, iconos desde [`marca/`](../marca/), Tauri y la versión portable. Los instaladores quedan como artefactos de la ejecución; con una etiqueta `v*` se publican en Releases.

En local hace falta [Rust](https://rustup.rs/), las herramientas de compilación de C++ de Visual Studio y Node 24:

```
node web/construir.mjs
cd escritorio
npx @tauri-apps/cli@2 icon ../marca/png/icon-1024.png -o icons
npx @tauri-apps/cli@2 build
```

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `src/main.rs` | Ventana, carpeta de datos y las órdenes que usa la web: `info`, `guardar_como`, `guardar_copia`, `subir_lotw`, `peticion` (solo HTTPS a `lotw.arrl.org` y `logbook.qrz.com`) , `secreto_*`, `wsjtx_escuchar` y `wsjtx_parar` |
| `udp/` | La escucha UDP, aparte de Tauri para probarla con `cargo test` |
| `tauri.conf.json` | Nombre, versión, instaladores (.msi y NSIS en español) |
| `capabilities/principal.json` | Permisos de la ventana: solo los básicos |
| [`web/src/escritorio.ts`](../web/src/escritorio.ts) | El lado de la web: detecta el escritorio y llama a esas órdenes |

Los instaladores aún no están firmados: Windows enseña «Windows protegió su PC» la primera vez; se abre con «Más información › Ejecutar de todas formas».
