/* Comprueba los contrastes de la paleta leyendo los colores de css/estilo.css (:root), para las tres paletas del
   mando (miel h 64, prado h 140, peña h 245). WCAG 2 (mínimo) y APCA (orientativo, para elegir texto sobre acento).
   Uso: node scripts/paleta.mjs   → sale con 1 si algún par de texto no llega a su mínimo. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(RAIZ, 'css/estilo.css'), 'utf8');
const raizCss = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));

const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const gam = c => c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055, lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
function deOk(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  const fuera = rgb.some(c => c < -.002 || c > 1.002);
  return { hex: '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, gam(c))) * 255).toString(16).padStart(2, '0')).join(''), fuera };
}
const lum = h => { const c = hex2(h).map(lin); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const wcag = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
function apca(t, f) {
  const Y = h => { const [r, g, b] = hex2(h).map(x => x ** 2.4); const y = .2126729 * r + .7151522 * g + .072175 * b; return y < .022 ? y + (.022 - y) ** 1.414 : y; };
  const T = Y(t), F = Y(f); const lc = F > T ? (F ** .56 - T ** .57) * 1.14 : (F ** .65 - T ** .62) * 1.14;
  return Math.abs(lc) < .1 ? 0 : Math.abs((lc > 0 ? lc - .027 : lc + .027) * 100);
}

function tokens(h) {
  const t = {};
  for (const [, k, v] of raizCss.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)) t[k] = v.toLowerCase();
  for (const [, k, L, C] of raizCss.matchAll(/--([\w-]+):\s*oklch\(([\d.]+) ([\d.]+) var\(--h\)\)/g)) {
    const r = deOk(+L, +C, h); t[k] = r.hex; if (r.fuera) t[k + ' (recortado al gamut sRGB)'] = r.hex;
  }
  return t;
}
// [texto, fondo, mínimo WCAG, para qué]. Un '#…' es un color fijo del CSS (no un token).
const PARES = [
  ['tinta', 'papel', 4.5, 'texto de las hojas'],
  ['tinta-suave', 'papel', 4.5, 'texto secundario en hoja'],
  ['tinta-suave', 'pano', 4.5, 'secundario en la ficha'],
  ['tinta', 'pano', 4.5, 'servicios'],
  ['acento-texto', 'papel', 4.5, 'enlaces, «por confirmar» y nombre elegido en hoja'],
  ['acento-texto', 'pano', 4.5, 'cifras e iconos de la ficha'],
  ['acento-texto', 'acento-suave', 4.5, '«por confirmar» en el sello del motor'],
  ['sobre-acento', 'acento', 4.5, 'botón principal'],
  ['sobre-acento', 'acento-fuerte', 4.5, 'botón principal al pasar'],
  ['papel', 'tinta', 4.5, 'apartamento elegido en el motor'],
  ['tinta', 'acento-suave', 4.5, 'sello del motor y noches del tramo'],
  ['claro', 'noche', 4.5, 'texto sobre el mundo y el pie'],
  ['claro-suave', 'noche', 4.5, 'texto secundario sobre oscuro'],
  ['claro-suave', 'noche-2', 4.5, 'secundario sobre oscuro más claro'],
  ['acento-claro', 'noche', 4.5, 'acento sobre oscuro (1880, iconos)'],
  ['#5f6a72', 'papel', 4.5, 'días ocupados (tachados)'],
  ['#5f6a72', 'pano', 4.5, 'días ocupados y pasados en el panel blanco'],
  ['foco', 'noche', 3, 'foco sobre oscuro (no texto)'],
  ['acento-texto', 'papel', 3, 'foco sobre claro (no texto)'],
  ['acento', 'papel', 3, 'raya del apartamento elegido y del índice (no texto)'],
];
let fallos = 0;
for (const [nombre, h] of [['miel', 64], ['prado', 140], ['peña', 245]]) {
  const t = tokens(h);
  const c = k => k.startsWith('#') ? k : t[k];
  console.log(`\n· Paleta ${nombre} (h ${h}): acento ${t.acento}, fuerte ${t['acento-fuerte']}, texto ${t['acento-texto']}, claro ${t['acento-claro']}, suave ${t['acento-suave']}, madera ${t.madera}`);
  for (const k of Object.keys(t).filter(k => k.includes('recortado'))) console.log(`  aviso: --${k}`);
  for (const [a, b, min, para] of PARES) {
    const r = wcag(c(a), c(b)), ok = r >= min;
    if (!ok) fallos++;
    console.log(`  ${ok ? '✓' : '✗'} ${a} sobre ${b}: ${r.toFixed(2)}:1 (mín. ${min}) · APCA Lc ${apca(c(a), c(b)).toFixed(0)} · ${para}`);
  }
}
console.log(fallos ? `\n${fallos} par(es) por debajo del mínimo` : '\nTodos los pares llegan a su mínimo.');
process.exit(fallos ? 1 : 0);
