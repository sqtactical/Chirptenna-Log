// Chirptenna Log — idioma de la interfaz.
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Los textos se escriben en español dentro del código y se pasan por t(): el español es la clave y
// cada idioma tiene un catálogo «español → traducción» (web/src/idiomas/en.ts). Lo que falte en un
// catálogo sale en español, así que nada se rompe si queda un texto sin traducir.
//
//   t('Guardar')                         → «Save»
//   t('Faltan {0} QSOs', 3)              → «3 QSOs to go»
//   plural(3, 'QSO válido', 'QSOs válidos') → «3 valid QSOs»

export type Idioma = 'es' | 'en' | 'ca';
export const IDIOMAS: readonly { codigo: Idioma; nombre: string; listo: boolean }[] = [
  { codigo: 'es', nombre: 'Español', listo: true },
  { codigo: 'en', nombre: 'English', listo: true },
  { codigo: 'ca', nombre: 'Català (aviat)', listo: false },
];

let actual: Idioma = 'es';
let catalogo: Record<string, string> = {};

/** Cambia el idioma. Con 'es' no hace falta catálogo. */
export function ponerIdioma(idioma: Idioma, textos: Record<string, string> = {}): void {
  actual = idioma;
  catalogo = idioma === 'es' ? {} : textos;
}

export const idioma = (): Idioma => actual;

/** Código para toLocaleString e Intl: inglés británico (24 h y día/mes), como se usa en radio en Europa. */
export const localeNumeros = (): string => (actual === 'en' ? 'en-GB' : actual);

/** Traduce un texto escrito en español; {0}, {1}… se cambian por los argumentos. */
export function t(texto: string, ...args: unknown[]): string {
  const base = catalogo[texto] ?? texto;
  return args.length ? base.replace(/\{(\d+)\}/g, (m, i: string) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : base;
}

/** «1 QSO» / «3 QSOs», con el número en el formato del idioma. Las dos formas se traducen. */
export function plural(n: number, uno: string, varios: string): string {
  return `${n.toLocaleString(localeNumeros())} ${t(n === 1 ? uno : varios)}`;
}

/** Textos que t() ha pedido y no estaban en el catálogo (para buscar los que faltan). */
export function faltan(claves: Iterable<string>): string[] {
  return [...claves].filter((k) => actual !== 'es' && !(k in catalogo));
}
