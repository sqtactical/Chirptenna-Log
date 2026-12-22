// Chirptenna Log web — arranque, rutas y tema.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Rutas (en el hash, para que funcione en GitHub Pages sin servidor):
//   #/arranque · #/ · #/evento/nuevo · #/evento/<id> · #/log/<id> · #/exportar/<id> · #/resumen/<id> · #/limpio[/<id>] · #/copias · #/confirmaciones · #/wsjtx (escritorio)

import { leerPerfil, leerLog } from './almacen.ts';
import { VERSION } from '../../nucleo/src/version.ts';
import { h, poner } from './ui.ts';
import { pantallaArranque } from './arranque.ts';
import { pantallaInicio } from './inicio.ts';
import { pantallaEvento } from './evento.ts';
import { pantallaRegistro } from './registro.ts';
import { pantallaExportar } from './exportar.ts';
import { pantallaResumen } from './resumen.ts';
import { pantallaLimpio } from './limpio.ts';
import { pantallaCopias } from './copias.ts';
import { pantallaConfirmaciones } from './confirmaciones.ts';
import { iniciarCopiaAutomatica } from './copia-auto.ts';
import { vigilarPestanas } from './pestanas.ts';
import { esEscritorio } from './escritorio.ts';
import { iniciarWsjtx, pantallaWsjtx, entradaWsjtx } from './wsjtx.ts';
import { t } from '../../nucleo/src/idioma.ts';

const raiz = document.getElementById('app') as HTMLElement;
let limpiar: (() => void) | undefined;

async function mostrar(): Promise<void> {
  limpiar?.();
  limpiar = undefined;
  const perfil = await leerPerfil();
  const ruta = location.hash.replace(/^#\/?/, '').split('/');
  const estacion = document.getElementById('estacion') as HTMLElement;
  estacion.textContent = perfil?.indicativo ?? '';
  try {
    // Copias va antes del perfil: en un navegador nuevo se puede restaurar sin pasar por el arranque.
    if (ruta[0] === 'copias') { poner(raiz, await pantallaCopias()); return; }
    if (!perfil || ruta[0] === 'arranque') { poner(raiz, await pantallaArranque(perfil)); return; }
    if (ruta[0] === 'evento') { poner(raiz, await pantallaEvento(perfil, ruta[1] === 'nuevo' ? undefined : ruta[1])); return; }
    if (ruta[0] === 'confirmaciones') { poner(raiz, await pantallaConfirmaciones()); return; }
    if (ruta[0] === 'wsjtx' && esEscritorio()) { const p = await pantallaWsjtx(); poner(raiz, p.el); limpiar = p.limpiar; return; }
    if (ruta[0] === 'limpio') { poner(raiz, await pantallaLimpio(perfil, ruta[1])); return; }
    if (ruta[0] === 'log' || ruta[0] === 'exportar' || ruta[0] === 'resumen') {
      const log = await leerLog(ruta[1] ?? '');
      if (!log) { location.hash = '#/'; return; }
      estacion.textContent = log.indicativoEstacion;
      if (ruta[0] === 'log') { const p = await pantallaRegistro(perfil, log); poner(raiz, p.el); limpiar = p.limpiar; p.enfocar(); }
      else if (ruta[0] === 'resumen') poner(raiz, await pantallaResumen(perfil, log));
      else poner(raiz, await pantallaExportar(perfil, log));
      return;
    }
    poner(raiz, await pantallaInicio(perfil));
  } catch (e) {
    console.error(e);
    poner(raiz, h('div', { class: 'tarjeta error', role: 'alert' }, h('h1', {}, t('Algo ha fallado')), h('p', {}, String(e)), h('a', { href: '#/' }, t('Volver al inicio'))));
  }
}

// ---------- tema: auto → claro → oscuro → noche ----------
const TEMAS = ['auto', 'claro', 'oscuro', 'noche'] as const;
const NOMBRES: Record<string, string> = { auto: t('Automático'), claro: t('Claro'), oscuro: t('Oscuro'), noche: t('Noche') };
function ponerTema(tema: string): void {
  document.documentElement.dataset.tema = tema;
  try { localStorage.setItem('chirptenna-tema', tema); } catch { /* sin almacenamiento */ }
  const b = document.getElementById('tema') as HTMLElement;
  b.textContent = t('Tema: ') + NOMBRES[tema];
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', tema === 'noche' ? '#050000' : tema === 'oscuro' ? '#171A33' : '#1D3557');
}

// Versión de la cabecera, sacada del núcleo para no tenerla escrita en dos sitios.
const etiquetaVersion = document.querySelector('.cabecera .version');
if (etiquetaVersion) etiquetaVersion.textContent = 'v' + VERSION;

// Reloj UTC de la cabecera.
const reloj = document.getElementById('reloj') as HTMLElement;
const tic = () => { reloj.textContent = new Date().toISOString().slice(11, 16) + ' UTC'; };
tic();
setInterval(tic, 5000);
document.getElementById('tema')?.addEventListener('click', () => {
  const actual = document.documentElement.dataset.tema ?? 'auto';
  ponerTema(TEMAS[(TEMAS.indexOf(actual as typeof TEMAS[number]) + 1) % TEMAS.length]);
});
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
    e.preventDefault();
    ponerTema(document.documentElement.dataset.tema === 'noche' ? 'auto' : 'noche');
  }
});
ponerTema(document.documentElement.dataset.tema ?? 'auto');

window.addEventListener('hashchange', () => { void mostrar(); });
iniciarCopiaAutomatica();
vigilarPestanas();
void iniciarWsjtx();
// En el inicio se vuelven a contar los QSOs; la pantalla de registro se actualiza ella sola.
entradaWsjtx.addEventListener('qso', () => { if (/^#?\/?$/.test(location.hash)) void mostrar(); });
void mostrar();

// Sin conexión: el service worker guarda la app en la caché.
// Cuando se publica una versión nueva, el service worker nuevo toma el control y aquí se avisa:
// no se recarga solo para no cortar a nadie a mitad de un QSO.
// En el programa de escritorio la web va dentro: no hace falta service worker.
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !esEscritorio()) {
  const habiaVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habiaVersion) avisarVersionNueva(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // Además de al abrir la página, se mira si hay versión nueva cada 30 minutos y al volver a la pestaña.
    const mirar = () => { reg.update().catch(() => { /* sin conexión */ }); };
    setInterval(mirar, 30 * 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mirar(); });
  }).catch((e) => console.warn('Sin service worker:', e));
}

function avisarVersionNueva(): void {
  if (document.getElementById('aviso-version')) return;
  const aviso = h('div', { id: 'aviso-version', class: 'aviso-version', role: 'status' },
    h('span', {}, h('strong', {}, t('Hay una versión nueva de Chirptenna Log. ')), t('Tus QSOs no se tocan.')),
    h('button', { type: 'button', class: 'principal', onclick: () => location.reload() }, t('Actualizar')),
    h('button', { type: 'button', 'aria-label': t('Más tarde'), title: t('Más tarde'), onclick: () => aviso.remove() }, '✕'));
  document.body.append(aviso);
}
