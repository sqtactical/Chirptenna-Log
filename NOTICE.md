# Avisos de terceros

Chirptenna Log se publica bajo la GNU Affero General Public License v3.0 o posterior. Usa o se basa en estos datos de terceros:

## cty.csv y cty.dat (Big CTY)

Tabla de prefijos y entidades DXCC de Jim Reisert, AD1C, publicada en [country-files.com](https://www.country-files.com/) con licencia MIT. `cty.csv` va incluido sin modificar en [`datos/cty/`](datos/cty/) (cada mes se trae la versión más reciente con `herramientas/cty/actualizar.mjs`), con su aviso de licencia en [`datos/cty/LICENCIA.txt`](datos/cty/LICENCIA.txt), y el programa lo mostrará en la pantalla Acerca de. `herramientas/rareza/rareza.mjs` usa `cty.dat`, que no se guarda en este repositorio: se descarga aparte.

## Reverse Beacon Network

`herramientas/rareza/rareza.json` se calcula a partir de los [datos en bruto de la Reverse Beacon Network](https://www.reversebeacon.net/raw_data/), que la RBN ofrece libremente para estudio y análisis. Solo se publican recuentos de días por entidad, nunca los avisos originales. Gracias a la RBN y a quienes mantienen sus skimmers.

## Fuentes de los indicativos especiales

Las reglas de `datos/especiales.json` siguen estas fuentes, citadas en el propio archivo:

- España: [Secretaría de Estado de Telecomunicaciones e Infraestructuras Digitales](https://avance.digital.gob.es/espectro/radioaficionados/Paginas/solicitud-indicativos-especiales.aspx).
- Francia: [ANFR](https://anfr.fr/fileadmin/Radioamateurs/DEMANDE_D_INDICATIF_SPECIAL_TEMPORAIRE.pdf).
- Reino Unido: [Wikipedia, Call signs in the United Kingdom](https://en.wikipedia.org/wiki/Call_signs_in_the_United_Kingdom).
- Estados Unidos: [ARRL, Special Event Call Signs](https://www.arrl.org/special-event-call-signs).

## Tipos de letra

La versión web incluye en [`web/fuentes/`](web/fuentes/) la parte latina de tres tipos de letra con licencia [SIL Open Font License 1.1](https://openfontlicense.org/), descargados de Google Fonts sin modificar. Cada uno lleva su licencia al lado:

- [Inter](https://github.com/rsms/inter), © The Inter Project Authors ([`OFL-Inter.txt`](web/fuentes/OFL-Inter.txt)).
- [Space Grotesk](https://github.com/floriankarsten/space-grotesk), © The Space Grotesk Project Authors ([`OFL-SpaceGrotesk.txt`](web/fuentes/OFL-SpaceGrotesk.txt)).
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), © The JetBrains Mono Project Authors ([`OFL-JetBrainsMono.txt`](web/fuentes/OFL-JetBrainsMono.txt)).

## Formatos

- [ADIF 3.1.8](https://adif.org/318/ADIF_318.htm), especificación pública del ADIF Development Group.
- [Cabrillo 3.0](https://wwrof.org/cabrillo/), especificación pública del World Wide Radio Operators Foundation.
