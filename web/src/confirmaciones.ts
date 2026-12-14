// Chirptenna Log web — pantalla «LoTW y QRZ»: estado de subida y confirmaciones, e importar las
// confirmaciones desde el informe de LoTW o un ADIF de QRZ Logbook.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// En la web no se puede hablar directamente con LoTW ni con QRZ (el navegador lo bloquea y LoTW
// exige firmar con TQSL), así que aquí se trabaja con archivos. La versión de escritorio lo hará sola.

import type { Qso } from '../../nucleo/src/tipos.ts';
import { leerAdif } from '../../nucleo/src/adif.ts';
import { cruzarConfirmaciones, fuenteDe, paisesConfirmados, type Fuente } from '../../nucleo/src/confirmaciones.ts';
import { leerInformeLotw } from '../../nucleo/src/lotw.ts';
import { todosLosQsos, guardarQsos, guardarConfig } from './almacen.ts';
import { h, poner, avisar } from './ui.ts';

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es')} ${n === 1 ? uno : varios}`;
const NOMBRE: Record<Fuente, string> = { lotw: 'LoTW', qrz: 'QRZ Logbook' };

export async function pantallaConfirmaciones(): Promise<HTMLElement> {
  const cifras = h('div', { class: 'cifras' });
  async function pintarCifras(): Promise<void> {
    const qsos = (await todosLosQsos()).filter((q) => !q.borrado);
    const n = (f: (q: Qso) => unknown) => qsos.filter(f).length;
    const p = paisesConfirmados(qsos);
    const cifra = (texto: string, valor: number, debajo?: string) => h('div', { class: 'cifra' }, h('span', {}, texto), h('strong', {}, valor.toLocaleString('es')), debajo && h('small', {}, debajo));
    poner(cifras,
      cifra('QSOs', qsos.length, 'en todos los logs'),
      cifra('Confirmados en LoTW', n((q) => q.lotw?.confirmado), `${plural(n((q) => q.lotw?.subido), 'subido', 'subidos')}`),
      cifra('Confirmados en QRZ', n((q) => q.qrz?.confirmado), `${plural(n((q) => q.qrz?.subido), 'subido', 'subidos')}`),
      cifra('Países confirmados', p.confirmados, `de ${p.trabajados} trabajados`));
  }

  const archivo = h('input', { type: 'file', accept: '.adi,.adif,.adx,.txt' });
  const resultado = h('div', { class: 'pila-peque', 'aria-live': 'polite' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0];
    if (!f) return;
    const texto = await f.text();
    const fallo = (t: string) => poner(resultado, h('p', { class: 'mensaje error' }, `✖ ${f.name}: ${t}`));
    let datos;
    if (/lotw/i.test(texto.slice(0, 2000))) {
      const l = leerInformeLotw(texto);
      if (!l.ok) return fallo(l.error);
      datos = l.archivo;
    } else {
      try { datos = leerAdif(texto); } catch (e) { return fallo((e as Error).message); }
    }
    const fuente = fuenteDe(datos);
    if (!fuente) return fallo('no parece un informe de LoTW ni un ADIF exportado de QRZ Logbook. Si es un ADIF de otro programa, impórtalo desde Exportar e importar.');
    const qsos = await todosLosQsos();
    const c = cruzarConfirmaciones(datos, qsos, fuente);
    const confirma = c.cambios.filter((x) => x.confirma).length;
    const soloSubidos = c.cambios.length - confirma;
    const aplicar = async () => {
      const ahora = new Date().toISOString();
      await guardarQsos(c.cambios.map((x) => ({ ...x.despues, modificado: ahora })));
      if (c.ultimaQsl) await guardarConfig('lotwUltimaQsl', c.ultimaQsl);
      avisar(`✓ ${plural(confirma, 'QSO confirmado', 'QSOs confirmados')}${soloSubidos ? ` y ${plural(soloSubidos, 'marcado como subido', 'marcados como subidos')}` : ''} en ${NOMBRE[fuente]}`);
      archivo.value = '';
      poner(resultado);
      void pintarCifras();
    };
    const ejemplos = (lista: Record<string, string>[]) => lista.slice(0, 8).map((r) => `${r.CALL ?? '?'} ${r.QSO_DATE ? `${r.QSO_DATE.slice(6, 8)}/${r.QSO_DATE.slice(4, 6)}/${r.QSO_DATE.slice(0, 4)}` : ''} ${(r.BAND ?? '').toLowerCase()}`).join(', ') + (lista.length > 8 ? '…' : '');
    poner(resultado,
      h('p', {}, h('strong', {}, `${NOMBRE[fuente]}: ${plural(c.total, 'registro', 'registros')}`), ` en ${f.name}`),
      h('div', { class: 'cifras' },
        h('div', { class: 'cifra' }, h('span', {}, 'Confirmaciones nuevas'), h('strong', {}, confirma)),
        h('div', { class: 'cifra', title: 'Están en ' + NOMBRE[fuente] + ' pero aún sin confirmar; se marcan como subidos' }, h('span', {}, 'Solo subidos'), h('strong', {}, soloSubidos)),
        h('div', { class: 'cifra' }, h('span', {}, 'Ya confirmados'), h('strong', {}, c.yaConfirmados)),
        h('div', { class: 'cifra', title: 'No hay un QSO aquí con el mismo indicativo, banda y hora (media hora arriba o abajo)' }, h('span', {}, 'Sin QSO aquí'), h('strong', {}, c.sinPareja.length))),
      c.sinPareja.length > 0 && h('p', { class: 'suave nota' }, `Sin QSO en Chirptenna Log: ${ejemplos(c.sinPareja)}. Suelen ser QSOs de otro indicativo tuyo, borrados o apuntados con otra hora o banda.`),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', class: 'principal', disabled: !c.cambios.length, onclick: aplicar },
          c.cambios.length ? `Marcar ${plural(c.cambios.length, 'QSO', 'QSOs')}` : 'No hay nada nuevo que marcar')));
  });

  await pintarCifras();
  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, 'LoTW y QRZ'),
        h('p', {}, 'Qué QSOs están subidos y confirmados en LoTW y en QRZ Logbook, en todos tus logs.')),
      h('a', { href: '#/' }, '← Volver al inicio')),
    cifras,
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-importar-conf' },
          h('h2', { id: 'h-importar-conf', class: 'titulo-seccion' }, 'Importar confirmaciones'),
          h('span', {}, 'Abre el informe de QSLs que descargas de la web de LoTW (lotwreport.adi) o el ADIF que exportas de tu logbook de QRZ. Cada registro se busca entre tus QSOs por indicativo, banda y hora; antes de cambiar nada se enseña el resultado.'),
          h('label', { class: 'etiqueta-campo' }, 'Archivo de LoTW o de QRZ', archivo), resultado)),
      h('div', { class: 'col-estrecha' },
        h('section', { class: 'tarjeta panel-lateral' },
          h('h2', { class: 'titulo-seccion' }, 'Subir a LoTW'),
          h('span', {}, 'Exporta el ADIF desde Exportar e importar y fírmalo con TQSL, el programa de la ARRL, con tu certificado. Cuando importes aquí el informe de LoTW, esos QSOs quedarán marcados como subidos.')),
        h('section', { class: 'tarjeta panel-lateral' },
          h('h2', { class: 'titulo-seccion' }, 'En la versión de escritorio'),
          h('span', { class: 'suave' }, 'Subirá a LoTW (con TQSL) y a QRZ Logbook, y traerá las confirmaciones con un botón. La web no puede: el navegador no deja hablar con LoTW ni con QRZ desde otra página.'),
          h('span', { class: 'suave' }, 'Para QRZ hará falta la clave de API de tu logbook, y QRZ pide suscripción para usar su API.')))));
}
