// Chirptenna Log web — punto de entrada: pone el idioma y después carga la app.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Hay textos que se traducen al cargar los módulos (listas de nombres, por ejemplo), así que el idioma
// tiene que estar puesto antes de importar nada más. Se lee del perfil; si aún no hay perfil, del
// navegador (español o catalán → español; cualquier otro → inglés).

import { ponerIdioma, t, type Idioma } from '../../nucleo/src/idioma.ts';
import { leerPerfil } from './almacen.ts';

async function idiomaInicial(): Promise<Idioma> {
  const perfil = await leerPerfil().catch(() => undefined);
  if (perfil?.idioma === 'en' || perfil?.idioma === 'es') return perfil.idioma;
  if (perfil) return 'es';
  return /^(es|ca|gl|eu)\b/i.test(navigator.language || 'es') ? 'es' : 'en';
}

const idioma = await idiomaInicial();
if (idioma === 'en') ponerIdioma('en', (await import('./idiomas/en.ts')).default);
document.documentElement.lang = idioma;

// Textos fijos de index.html (cabecera y «Cargando…»).
for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t!);
for (const el of document.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t(el.dataset.tTitle!);
for (const el of document.querySelectorAll<HTMLElement>('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria!));

await import('./app.ts');
