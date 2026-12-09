// Monta en index.html las fotos de la galería (entre <!-- fotos:APTO-ESTANCIA --> y <!-- /fotos:APTO-ESTANCIA -->, y
// <!-- fotos:fuera -->) y la de la fachada de la parada 2 (entre <!-- FACHADA --> y <!-- /FACHADA -->), desde
// data/fotos.json. Ninguna ruta ni tamaño de foto se escribe a mano.   node scripts/galeria.mjs
// Las fotos son de 640 px (680 las «cabecera»): la rejilla nunca las pone más anchas que eso (--max en el CSS) y el
// `sizes` pide la de la mitad cuando basta.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const F = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/fotos.json'), 'utf8'));
const html = path.join(RAIZ, 'index.html');
let h = fs.readFileSync(html, 'utf8');
const lineas0 = h.split('\n').length;
const esc = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const srcset = (f, ext) => f.anchos.map(a => `img/fotos/${f.nombre}-${a.w}.${ext} ${a.w}w`).join(', ');
function picture(f, sizes, { alt = f.alt, lazy = true } = {}) {
  const g = f.anchos[f.anchos.length - 1];
  return `<picture><source type="image/avif" srcset="${srcset(f, 'avif')}" sizes="${sizes}"><source type="image/webp" srcset="${srcset(f, 'webp')}" sizes="${sizes}">` +
    `<img src="img/fotos/${f.nombre}-${g.w}.jpg" srcset="${srcset(f, 'jpg')}" sizes="${sizes}" width="${g.w}" height="${g.h}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async"></picture>`;
}
function poner(a, b, dentro) {
  const i = h.indexOf(a), j = h.indexOf(b);
  if (i < 0 || j < i) throw new Error('faltan las marcas ' + a);
  h = h.slice(0, i + a.length) + dentro + h.slice(j);
}
const grupos = new Map();
for (const f of F.galeria) {
  const k = f.apto === 'fuera' ? 'fuera' : `${f.apto}-${f.estancia}`;
  if (!grupos.has(k)) grupos.set(k, []);
  grupos.get(k).push(f);
}
for (const [k, fotos] of grupos) {
  const cols = Math.min(3, fotos.length);
  // ancho de cada foto: la hoja da ~58rem a la lista en escritorio; en el móvil, dos por fila (una si va sola)
  const sizes = `(min-width: 1100px) ${Math.min(640, Math.round(900 / cols))}px, (min-width: 700px) ${Math.round(88 / cols)}vw, ${cols > 1 ? 46 : 92}vw`;
  const figs = fotos.map(f => `<figure class="foto"><button class="foto-abrir" type="button" data-foto="${f.nombre}" aria-label="Ampliar: ${esc(f.alt)}">${picture(f, sizes)}<svg class="ico foto-lupa" aria-hidden="true" focusable="false"><use href="#i-ampliar"/></svg></button></figure>`).join('');
  poner(`<!-- fotos:${k} -->`, `<!-- /fotos:${k} -->`, `\n            <div class="fotos" data-n="${fotos.length}" style="--cols:${cols}">${figs}</div>\n            `);
}
// la fachada (parada 2): el hueco de la cámara del 3D, como mucho a su ancho (640 px). Sin src hasta que main.js la
// pide (cerca de la parada 2): una foto fija a opacidad 0 se descargaría al cargar y quitaría ancho de banda al LCP.
const fa = F.fachada;
const diferida = picture(fa, '(min-width: 640px) 640px, 100vw', { alt: '', lazy: false })
  .replace(/ (srcset|src)="/g, ' data-$1="')
  .replace('<img ', `<img data-ancho="${fa.ancho}" data-alto="${fa.alto}" `);
poner('<!-- FACHADA -->', '<!-- /FACHADA -->', '\n' + diferida + '\n');
fs.writeFileSync(html, h);
console.log('galería:', F.galeria.length, 'fotos en', grupos.size, 'grupos · fachada', fa.ancho + '×' + fa.alto, '· líneas', lineas0, '→', h.split('\n').length);
