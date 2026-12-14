// Chirptenna Log web — pantalla «LoTW y QRZ»: estado de subida y confirmaciones, importar las
// confirmaciones desde un archivo y, en la versión de escritorio, subir y bajar con un botón.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// En el navegador no se puede hablar con LoTW ni con QRZ (lo bloquea, y LoTW exige firmar con TQSL),
// así que se trabaja con archivos. En el escritorio, escritorio/src/main.rs lanza TQSL y hace las
// peticiones; la contraseña de LoTW y la clave de QRZ van al almacén seguro del sistema.

import type { Log, Perfil, Qso } from '../../nucleo/src/tipos.ts';
import { leerAdif, leerAdi, exportarAdi, type ArchivoAdif, type Registro } from '../../nucleo/src/adif.ts';
import { cruzarConfirmaciones, fuenteDe, paisesConfirmados, type Fuente } from '../../nucleo/src/confirmaciones.ts';
import { leerInformeLotw, leerSalidaTqsl, qsosParaLotw, urlInformeLotw } from '../../nucleo/src/lotw.ts';
import { AGENTE_QRZ, URL_API_QRZ, adifParaQrz, cuerpoQrz, leerRespuestaQrz, opcionConfirmados, qsosParaQrz, resultadoSubida } from '../../nucleo/src/qrz.ts';
import { todosLosQsos, guardarQsos, guardarConfig, leerConfig, leerPerfil, listarLogs } from './almacen.ts';
import { esEscritorio, infoEscritorio, peticion, secretos, subirConTqsl } from './escritorio.ts';
import { h, poner, avisar } from './ui.ts';
import { t, plural, localeNumeros } from '../../nucleo/src/idioma.ts';

const NOMBRE: Record<Fuente, string> = { lotw: 'LoTW', qrz: t('QRZ Logbook') };
const hoy = () => new Date().toISOString().slice(0, 10);
const AGENTE_LOTW = AGENTE_QRZ;

export async function pantallaConfirmaciones(): Promise<HTMLElement> {
  // ---------- cifras ----------
  const cifras = h('div', { class: 'cifras' });
  async function pintarCifras(): Promise<void> {
    const qsos = (await todosLosQsos()).filter((q) => !q.borrado);
    const n = (f: (q: Qso) => unknown) => qsos.filter(f).length;
    const p = paisesConfirmados(qsos);
    const cifra = (texto: string, valor: number, debajo?: string) => h('div', { class: 'cifra' }, h('span', {}, texto), h('strong', {}, valor.toLocaleString(localeNumeros())), debajo && h('small', {}, debajo));
    poner(cifras,
      cifra('QSOs', qsos.length, t('en todos los logs')),
      cifra(t('Confirmados en LoTW'), n((q) => q.lotw?.confirmado), `${plural(n((q) => q.lotw?.subido), 'subido', 'subidos')}`),
      cifra(t('Confirmados en QRZ'), n((q) => q.qrz?.confirmado), `${plural(n((q) => q.qrz?.subido), 'subido', 'subidos')}`),
      cifra(t('Países confirmados'), p.confirmados, t('de {0} trabajados', p.trabajados)));
  }

  // ---------- enseñar qué cambia y aplicarlo (archivo o descarga) ----------
  const resultado = h('div', { class: 'pila-peque', 'aria-live': 'polite' });
  async function mostrarCruce(datos: ArchivoAdif, fuente: Fuente, origen: string): Promise<void> {
    const c = cruzarConfirmaciones(datos, await todosLosQsos(), fuente);
    const confirma = c.cambios.filter((x) => x.confirma).length;
    const soloSubidos = c.cambios.length - confirma;
    const aplicar = async () => {
      const ahora = new Date().toISOString();
      await guardarQsos(c.cambios.map((x) => ({ ...x.despues, modificado: ahora })));
      if (c.ultimaQsl) await guardarConfig('lotwUltimaQsl', c.ultimaQsl);
      avisar(t('✓ {0}{1} en {2}', plural(confirma, 'QSO confirmado', 'QSOs confirmados'), soloSubidos ? t(' y {0}', plural(soloSubidos, 'marcado como subido', 'marcados como subidos')) : '', NOMBRE[fuente]));
      archivo.value = '';
      poner(resultado);
      void pintarTodo();
    };
    const ejemplos = (lista: Registro[]) => lista.slice(0, 8).map((r) => `${r.CALL ?? '?'} ${r.QSO_DATE ? `${r.QSO_DATE.slice(6, 8)}/${r.QSO_DATE.slice(4, 6)}/${r.QSO_DATE.slice(0, 4)}` : ''} ${(r.BAND ?? '').toLowerCase()}`).join(', ') + (lista.length > 8 ? '…' : '');
    poner(resultado,
      h('p', {}, h('strong', {}, `${NOMBRE[fuente]}: ${plural(c.total, 'registro', 'registros')}`), ` · ${origen}`),
      h('div', { class: 'cifras' },
        h('div', { class: 'cifra' }, h('span', {}, t('Confirmaciones nuevas')), h('strong', {}, confirma)),
        h('div', { class: 'cifra', title: t('Están en {0} pero aún sin confirmar; se marcan como subidos', NOMBRE[fuente]) }, h('span', {}, t('Solo subidos')), h('strong', {}, soloSubidos)),
        h('div', { class: 'cifra' }, h('span', {}, t('Ya confirmados')), h('strong', {}, c.yaConfirmados)),
        h('div', { class: 'cifra', title: t('No hay un QSO aquí con el mismo indicativo, banda y hora (media hora arriba o abajo)') }, h('span', {}, t('Sin QSO aquí')), h('strong', {}, c.sinPareja.length))),
      c.sinPareja.length > 0 && h('p', { class: 'suave nota' }, t('Sin QSO en Chirptenna Log: {0}. Suelen ser QSOs de otro indicativo tuyo, borrados o apuntados con otra hora o banda.', ejemplos(c.sinPareja))),
      h('div', { class: 'acciones izquierda' },
        h('button', { type: 'button', class: 'principal', disabled: !c.cambios.length, onclick: aplicar },
          c.cambios.length ? t('Marcar {0}', plural(c.cambios.length, 'QSO', 'QSOs')) : t('No hay nada nuevo que marcar'))));
    resultado.scrollIntoView({ block: 'nearest' });
  }

  // ---------- importar desde un archivo ----------
  const archivo = h('input', { type: 'file', accept: '.adi,.adif,.adx,.txt' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0];
    if (!f) return;
    const texto = await f.text();
    const fallo = (t: string) => poner(resultado, h('p', { class: 'mensaje error' }, `✖ ${f.name}: ${t}`));
    let datos: ArchivoAdif;
    if (/lotw/i.test(texto.slice(0, 2000))) {
      const l = leerInformeLotw(texto);
      if (!l.ok) return fallo(l.error);
      datos = l.archivo;
    } else {
      try { datos = leerAdif(texto); } catch (e) { return fallo((e as Error).message); }
    }
    const fuente = fuenteDe(datos);
    if (!fuente) return fallo(t('no parece un informe de LoTW ni un ADIF exportado de QRZ Logbook. Si es un ADIF de otro programa, impórtalo desde Exportar e importar.'));
    await mostrarCruce(datos, fuente, f.name);
  });

  // ---------- escritorio: LoTW y QRZ con un botón ----------
  const cajaLotw = h('div', { class: 'pila-peque' });
  const cajaQrz = h('div', { class: 'pila-peque' });
  const ocupado = new Set<string>();
  /** Lanza una tarea larga con su botón desactivado y el texto de progreso. */
  const tarea = (id: string, boton: HTMLButtonElement, estado: HTMLElement, f: (progreso: (t: string) => void) => Promise<void>) => async () => {
    if (ocupado.has(id)) return;
    ocupado.add(id);
    boton.disabled = true;
    const progreso = (t: string) => { estado.className = 'suave'; estado.textContent = t; };
    try { await f(progreso); } catch (e) { estado.className = 'mensaje error'; estado.textContent = '✖ ' + ((e as Error).message ?? String(e)); }
    finally { ocupado.delete(id); boton.disabled = false; }
  };

  async function datosParaSubir(): Promise<{ perfil: Perfil; logs: Map<string, Log>; qsos: Qso[] }> {
    const [perfil, logs, qsos] = await Promise.all([leerPerfil(), listarLogs(), todosLosQsos()]);
    if (!perfil) throw new Error(t('Falta tu perfil de operador.'));
    return { perfil, logs: new Map(logs.map((l) => [l.id, l])), qsos };
  }
  /** Un .adi con los QSOs de varios logs (todos del mismo indicativo de estación). */
  function adifDeVarios(perfil: Perfil, logs: Map<string, Log>, qsos: Qso[]): string {
    const porLog = new Map<string, Qso[]>();
    for (const q of qsos) porLog.set(q.logId, [...(porLog.get(q.logId) ?? []), q]);
    let cabecera = '';
    const registros: string[] = [];
    for (const [id, lista] of porLog) {
      const texto = exportarAdi(logs.get(id)!, perfil, lista);
      const i = texto.search(/<EOH>/i) + 5;
      cabecera ||= texto.slice(0, i);
      registros.push(texto.slice(i).trim());
    }
    return cabecera + '\r\n\r\n' + registros.join('\r\n') + '\r\n';
  }
  async function marcar(qsos: Qso[], fuente: Fuente, extra: (q: Qso) => Partial<NonNullable<Qso['qrz']>> = () => ({})): Promise<void> {
    const ahora = new Date().toISOString();
    await guardarQsos(qsos.map((q) => ({ ...q, [fuente]: { ...(q[fuente] ?? {}), subido: q[fuente]?.subido ?? hoy(), ...extra(q) }, modificado: ahora })));
  }

  async function pintarLotw(): Promise<void> {
    const info = await infoEscritorio();
    const usuario = h('input', { value: (await leerConfig<string>('lotwUsuario')) ?? '', autocomplete: 'off', spellcheck: 'false', class: 'mono', placeholder: 'ea5xxx' });
    const contrasena = h('input', { type: 'password', autocomplete: 'off', placeholder: (await secretos.leer('lotw').catch(() => null)) ? '•••••• (guardada)' : t('Contraseña de la web de LoTW') });
    const rutaTqsl = h('input', { value: (await leerConfig<string>('tqslRuta')) ?? '', class: 'mono', placeholder: info.tqsl ?? 'C:\\Program Files (x86)\\TrustedQSL\\tqsl.exe' });
    const ubicaciones = (await leerConfig<Record<string, string>>('lotwUbicaciones')) ?? {};
    const { perfil, logs, qsos } = await datosParaSubir();
    const pendientes = qsosParaLotw(qsos);
    // TQSL firma con la ubicación de estación de cada indicativo: se agrupa por el del log.
    const porIndicativo = new Map<string, Qso[]>();
    for (const q of pendientes) {
      const ind = logs.get(q.logId)?.indicativoEstacion.toUpperCase() ?? perfil.indicativo;
      porIndicativo.set(ind, [...(porIndicativo.get(ind) ?? []), q]);
    }
    const estadoSubida = h('p', { class: 'suave', 'aria-live': 'polite' });
    const filas = [...porIndicativo].map(([ind, lista]) => {
      const ubic = h('input', { value: ubicaciones[ind] ?? '', placeholder: t('Nombre en TQSL'), 'aria-label': t('Ubicación de estación de TQSL para {0}', ind) });
      const boton = h('button', { type: 'button', class: 'principal' }, t('Subir {0}', plural(lista.length, 'QSO', 'QSOs'))) as HTMLButtonElement;
      boton.onclick = tarea('tqsl-' + ind, boton, estadoSubida, async (progreso) => {
        if (!ubic.value.trim()) throw new Error(t('Escribe la ubicación de estación de TQSL para {0} (Station Location, tal como se llama en TQSL).', ind));
        await guardarConfig('lotwUbicaciones', { ...ubicaciones, [ind]: ubic.value.trim() });
        await guardarConfig('tqslRuta', rutaTqsl.value.trim() || undefined);
        progreso(t('Firmando y subiendo {0} de {1} con TQSL…', plural(lista.length, 'QSO', 'QSOs'), ind));
        const r = await subirConTqsl(adifDeVarios(perfil, logs, lista), ubic.value.trim(), rutaTqsl.value.trim() || undefined);
        const s = leerSalidaTqsl(r.salida);
        if (!s.ok) throw new Error(`${s.texto}${s.codigo === null ? '' : t(' (código {0})', s.codigo)}`);
        await marcar(lista, 'lotw');
        avisar(`✓ LoTW: ${s.texto}`);
        void pintarTodo();
      });
      return h('div', { class: 'fila-subida' }, h('strong', { class: 'mono' }, ind), h('label', { class: 'etiqueta-campo crece' }, t('Ubicación de estación en TQSL'), ubic), boton);
    });

    const estadoBajada = h('p', { class: 'suave', 'aria-live': 'polite' });
    const bajar = h('button', { type: 'button' }, t('Traer confirmaciones de LoTW')) as HTMLButtonElement;
    bajar.onclick = tarea('lotw-bajar', bajar, estadoBajada, async (progreso) => {
      const u = usuario.value.trim();
      if (!u) throw new Error(t('Escribe tu usuario de LoTW (normalmente, tu indicativo).'));
      if (contrasena.value) await secretos.guardar('lotw', contrasena.value);
      const clave = contrasena.value || await secretos.leer('lotw');
      if (!clave) throw new Error(t('Escribe la contraseña de la web de LoTW (no la del certificado de TQSL).'));
      await guardarConfig('lotwUsuario', u);
      contrasena.value = '';
      contrasena.placeholder = '•••••• (guardada)';
      progreso(t('Pidiendo a LoTW las confirmaciones nuevas…'));
      const desde = await leerConfig<string>('lotwUltimaQsl');
      const r = await peticion(urlInformeLotw({ usuario: u, contrasena: clave, desde }), AGENTE_LOTW);
      const l = leerInformeLotw(r.texto);
      if (!l.ok) throw new Error(l.error);
      progreso(desde ? t('Confirmaciones desde el {0}.', desde.slice(0, 10)) : t('Todas las confirmaciones.'));
      await mostrarCruce(l.archivo, 'lotw', t('descargado de LoTW'));
    });

    poner(cajaLotw,
      h('span', {}, pendientes.length ? t('{0} de subir.', plural(pendientes.length, t('QSO pendiente'), t('QSOs pendientes'))) : t('No hay QSOs pendientes de subir.'), t(' TQSL firma con tu certificado; Chirptenna Log no lo ve.')),
      filas,
      h('details', {}, h('summary', {}, t('Dónde está TQSL')),
        h('label', { class: 'etiqueta-campo' }, info.tqsl ? t('Encontrado en {0}. Cámbialo solo si usas otro.', info.tqsl) : t('No se ha encontrado TQSL. Instálalo desde lotw.arrl.org o escribe dónde está.'), rutaTqsl)),
      estadoSubida,
      h('strong', { class: 'separa-panel' }, t('Confirmaciones')),
      h('div', { class: 'rejilla-edicion' },
        h('label', { class: 'etiqueta-campo' }, t('Usuario de LoTW'), usuario),
        h('label', { class: 'etiqueta-campo' }, t('Contraseña de LoTW'), contrasena)),
      h('div', { class: 'acciones izquierda' }, bajar),
      h('span', { class: 'suave nota' }, t('La contraseña se guarda en el almacén seguro de Windows. La primera vez se traen todas las confirmaciones; después, solo las nuevas.')),
      estadoBajada);
  }

  async function pintarQrz(): Promise<void> {
    const guardada = !!(await secretos.leer('qrz').catch(() => null));
    const clave = h('input', { type: 'password', autocomplete: 'off', class: 'mono', placeholder: guardada ? '•••••• (guardada)' : 'XXXX-XXXX-XXXX-XXXX' });
    const { perfil, logs, qsos } = await datosParaSubir();
    const pendientes = qsosParaQrz(qsos);
    const estado = h('p', { class: 'suave', 'aria-live': 'polite' });
    const leerClave = async () => {
      if (clave.value.trim()) { await secretos.guardar('qrz', clave.value.trim()); clave.value = ''; clave.placeholder = '•••••• (guardada)'; }
      const k = await secretos.leer('qrz');
      if (!k) throw new Error(t('Pega la clave de API de tu logbook de QRZ (en qrz.com, Logbook › Settings › API).'));
      return k;
    };
    const subir = h('button', { type: 'button', class: 'principal', disabled: !pendientes.length }, pendientes.length ? t('Subir {0} a QRZ', plural(pendientes.length, 'QSO', 'QSOs')) : t('Nada pendiente de subir')) as HTMLButtonElement;
    subir.onclick = tarea('qrz-subir', subir, estado, async (progreso) => {
      const k = await leerClave();
      let subidos = 0, yaEstaban = 0;
      const errores: string[] = [];
      for (const [i, q] of pendientes.entries()) {
        progreso(t('Subiendo a QRZ: {0} de {1} ({2})…', i + 1, pendientes.length, q.indicativo));
        const log = logs.get(q.logId);
        if (!log) continue;
        const r = await peticion(URL_API_QRZ, AGENTE_QRZ, cuerpoQrz(k, 'INSERT', { adif: adifParaQrz(q, log, perfil) }));
        const s = resultadoSubida(leerRespuestaQrz(r.texto));
        if (s.estado === 'sin-permiso') throw new Error(t('QRZ: {0} La API de QRZ Logbook pide suscripción.', s.motivo));
        if (s.estado === 'error') { errores.push(`${q.indicativo}: ${s.motivo}`); continue; }
        await marcar([q], 'qrz', () => (s.estado === 'subido' && s.logid ? { logid: s.logid } : {}));
        if (s.estado === 'subido') subidos++; else yaEstaban++;
      }
      avisar(`✓ QRZ: ${plural(subidos, t('QSO subido'), t('QSOs subidos'))}${yaEstaban ? t(', {0} ya estaban', yaEstaban) : ''}`);
      if (errores.length) { estado.className = 'mensaje aviso'; estado.textContent = `⚠ ${plural(errores.length, t('QSO no se ha subido'), t('QSOs no se han subido'))}: ${errores.slice(0, 5).join(' · ')}${errores.length > 5 ? '…' : ''}`; }
      void pintarTodo();
    });
    const bajar = h('button', { type: 'button' }, t('Traer confirmados de QRZ')) as HTMLButtonElement;
    bajar.onclick = tarea('qrz-bajar', bajar, estado, async (progreso) => {
      const k = await leerClave();
      const registros: Registro[] = [];
      let despues = 0;
      for (let pagina = 1; pagina < 200; pagina++) {
        progreso(t('Pidiendo a QRZ los confirmados (página {0})…', pagina));
        const r = leerRespuestaQrz((await peticion(URL_API_QRZ, AGENTE_QRZ, cuerpoQrz(k, 'FETCH', { opcion: opcionConfirmados(despues) }))).texto);
        if ((r.RESULT ?? '').toUpperCase() === 'AUTH') throw new Error(t('QRZ: la clave no tiene permiso. La API de QRZ Logbook pide suscripción.'));
        if ((r.RESULT ?? '').toUpperCase() !== 'OK' || !r.ADIF) {
          if (registros.length || /no (results|records|qsos)/i.test(r.REASON ?? '') || r.COUNT === '0') break;
          throw new Error(`QRZ: ${r.REASON || 'respuesta inesperada'}`);
        }
        const nuevos = leerAdi(r.ADIF).registros;
        registros.push(...nuevos);
        const ids = nuevos.map((x) => Number(x.APP_QRZLOG_LOGID)).filter(Number.isFinite);
        if (nuevos.length < 250 || !ids.length) break;
        despues = Math.max(...ids) + 1;
      }
      progreso(t('{0} en QRZ.', plural(registros.length, t('QSO confirmado'), t('QSOs confirmados'))));
      await mostrarCruce({ cabecera: {}, registros }, 'qrz', t('descargado de QRZ Logbook'));
    });
    poner(cajaQrz,
      h('label', { class: 'etiqueta-campo' }, t('Clave de API de tu logbook de QRZ'), clave),
      h('span', { class: 'suave nota' }, t('Está en qrz.com, en tu Logbook › Settings. Se guarda en el almacén seguro de Windows. La API de QRZ Logbook pide suscripción a QRZ.')),
      h('div', { class: 'acciones izquierda' }, subir, bajar),
      estado);
  }

  async function pintarTodo(): Promise<void> {
    await pintarCifras();
    if (esEscritorio()) await Promise.all([pintarLotw(), pintarQrz()]);
  }
  await pintarTodo();

  const columnaDerecha = esEscritorio()
    ? h('div', { class: 'col-estrecha' },
      h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-qrz' }, h('h2', { id: 'h-qrz', class: 'titulo-seccion' }, t('QRZ Logbook')), cajaQrz))
    : h('div', { class: 'col-estrecha' },
      h('section', { class: 'tarjeta panel-lateral' },
        h('h2', { class: 'titulo-seccion' }, t('Subir a LoTW')),
        h('span', {}, t('Exporta el ADIF desde Exportar e importar y fírmalo con TQSL, el programa de la ARRL, con tu certificado. Cuando importes aquí el informe de LoTW, esos QSOs quedarán marcados como subidos.'))),
      h('section', { class: 'tarjeta panel-lateral' },
        h('h2', { class: 'titulo-seccion' }, t('En la versión de escritorio')),
        h('span', { class: 'suave' }, t('Sube a LoTW (con TQSL) y a QRZ Logbook, y trae las confirmaciones con un botón. La web no puede: el navegador no deja hablar con LoTW ni con QRZ desde otra página.')),
        h('span', { class: 'suave' }, t('Para QRZ hace falta la clave de API de tu logbook, y QRZ pide suscripción para usar su API.'))));

  return h('div', { class: 'pagina' },
    h('div', { class: 'titulo-grande' },
      h('div', {}, h('h1', {}, t('LoTW y QRZ')),
        h('p', {}, t('Qué QSOs están subidos y confirmados en LoTW y en QRZ Logbook, en todos tus logs.'))),
      h('a', { href: '#/' }, t('← Volver al inicio'))),
    cifras,
    h('div', { class: 'columnas' },
      h('div', { class: 'col-ancha' },
        esEscritorio() && h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-lotw' }, h('h2', { id: 'h-lotw', class: 'titulo-seccion' }, 'LoTW'), cajaLotw),
        h('section', { class: 'tarjeta panel-lateral', 'aria-labelledby': 'h-importar-conf' },
          h('h2', { id: 'h-importar-conf', class: 'titulo-seccion' }, esEscritorio() ? t('Importar confirmaciones desde un archivo') : t('Importar confirmaciones')),
          h('span', {}, t('Abre el informe de QSLs que descargas de la web de LoTW (lotwreport.adi) o el ADIF que exportas de tu logbook de QRZ. Cada registro se busca entre tus QSOs por indicativo, banda y hora; antes de cambiar nada se enseña el resultado.')),
          h('label', { class: 'etiqueta-campo' }, t('Archivo de LoTW o de QRZ'), archivo), resultado)),
      columnaDerecha));
}
