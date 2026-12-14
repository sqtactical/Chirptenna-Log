// Lista los textos que pasan por t() o plural() y avisa de los que faltan en un catálogo.
// node herramientas/idioma/textos.mjs [web/src/idiomas/en.ts]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fuentes = [];
const recorrer = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'idiomas') recorrer(p); } else if (f.endsWith('.ts')) fuentes.push(p); } };
recorrer(path.join(RAIZ, 'web', 'src'));
recorrer(path.join(RAIZ, 'nucleo', 'src'));
const des = (s) => s.replace(/\\(['\\])/g, '$1').replace(/\\n/g, '\n');
const claves = new Map();
const anotar = (k, f) => { if (!claves.has(k)) claves.set(k, path.relative(RAIZ, f).replaceAll('\\', '/')); };
for (const f of fuentes) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?<![\w.])t\(\s*'((?:[^'\\]|\\.)*)'/g)) anotar(des(m[1]), f);
  for (const m of src.matchAll(/(?<![\w.])plural\([^,()]*(?:\([^()]*\))?[^,()]*,\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'/g)) { anotar(des(m[1]), f); anotar(des(m[2]), f); }
}
const html = fs.readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8');
for (const m of html.matchAll(/data-t(?:-title|-aria)?="([^"]*)"/g)) anotar(m[1], path.join(RAIZ, 'web', 'index.html'));

const catalogo = process.argv[2];
if (!catalogo) { console.log(JSON.stringify(Object.fromEntries(claves), null, 1)); process.exit(0); }
const { default: textos } = await import(new URL('file:///' + path.resolve(catalogo).replaceAll('\\', '/')));
const faltan = [...claves.keys()].filter((k) => !(k in textos));
const sobran = Object.keys(textos).filter((k) => !claves.has(k));
// Una traducción no puede usar huecos que el original no rellena.
const malos = Object.entries(textos).filter(([k, v]) => (v.match(/\{\d\}/g) ?? []).some((h) => !k.includes(h)));
for (const k of faltan) console.log(`falta  ${claves.get(k)}: ${JSON.stringify(k)}`);
for (const k of sobran) console.log(`sobra  ${JSON.stringify(k)}`);
for (const [k] of malos) console.log(`huecos ${JSON.stringify(k)}`);
console.log(`${claves.size} textos; faltan ${faltan.length}; sobran ${sobran.length}; huecos mal ${malos.length}`);
process.exitCode = faltan.length || malos.length ? 1 : 0;