# Chirptenna Log en la web

La versión que se publica en GitHub Pages. Es una página sin servidor: los QSOs se guardan en el navegador (IndexedDB) y funciona sin conexión una vez abierta, gracias al service worker. Se puede instalar como aplicación desde el navegador.

Usa el [núcleo](../nucleo/) tal cual, sin framework y sin dependencias: `construir.mjs` quita los tipos de TypeScript con la función que trae Node (`node:module`) y deja todo en `web/dist`.

## Probarla en local

Hace falta Node 24 o posterior.

```
node web/construir.mjs
node web/servir.mjs
```

y abrir http://localhost:5180/.

## Publicación

Cada `push` a `main` pasa los tests del núcleo, compila la web y la publica con GitHub Actions ([`.github/workflows/web.yml`](../.github/workflows/web.yml)). En el repositorio, Settings → Pages → Source tiene que estar en **GitHub Actions**.

## Qué hay

| Archivo | Qué hace |
| --- | --- |
| `src/app.ts` | Rutas (`#/…`), tema y service worker |
| `src/arranque.ts` | Primer arranque: indicativo, nombre, locator e idioma |
| `src/inicio.ts` | Logbook diario, concursos y seguir con el último |
| `src/evento.ts` | Configurar un concurso: bandas por grupos (sin WARC ni 60 m), modos, intercambio y repetidos |
| `src/registro.ts` | Registro de QSOs: país, especiales, rareza, repetidos, número de serie |
| `src/exportar.ts` | Exportar ADIF, Cabrillo y CSV; importar ADIF |
| `src/almacen.ts` | IndexedDB |
| `src/datos.ts` | Carga `cty.csv`, `especiales.json` y `rareza.json` |
| `src/ui.ts` | Utilidades de interfaz |

Teclado en el registro: **Enter** guarda, **Ctrl+Enter** guarda un repetido marcado, **Esc** limpia y **Ctrl+Mayús+N** cambia al modo noche.

Los datos viven solo en ese navegador: si se borran los datos del sitio, se pierden. La app avisa cuando hay 50 QSOs o más sin exportar.
