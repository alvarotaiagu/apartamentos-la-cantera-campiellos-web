/* img/og.jpg (1200×630): la foto de la fachada de su web (640×480, de 2009) a su tamaño, SIN ampliar, sobre el
   azul de noche de la web, con las dos galerías encendidas (el signo de la marca, 6 + 6 columnas) a la izquierda. */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire('C:/Users/alvar/Desktop/WEBS NEGOCIOS/alvarotaiagu.github.io/package.json');
const sharp = require('sharp');
const foto = path.join(RAIZ, 'ref/origen/web/apartamentos-exterior2.jpg');
const m = await sharp(foto).metadata();
const W = 1200, H = 630, x = W - m.width - 75, y = Math.round((H - m.height) / 2);
// el signo: las dos galerías de su fachada, de 6 columnas de cristal en tres pares, la derecha un 4 % más ancha
// (3,20 y 3,33 m, medidas de Casa), con el paño de tablas (1,30 m) entre ellas, la fila baja y el antepecho
const ESC = 410 / 7.83, GY = 225, ALTO = Math.round(3.2 / 3 * ESC);
const galeria = (gx, metros) => {
  const ancho = Math.round(metros * ESC), pw = ancho / 6;
  let s = `<rect x="${gx}" y="${GY}" width="${ancho}" height="${ALTO}" fill="#f6cf86"/>`;
  for (let i = 1; i < 6; i++) { const g = i % 2 ? 3 : 6; s += `<rect x="${Math.round(gx + i * pw - g / 2)}" y="${GY}" width="${g}" height="${ALTO}" fill="#6f4f2f"/>`; }
  s += `<rect x="${gx}" y="${GY + Math.round(ALTO * .62)}" width="${ancho}" height="4" fill="#6f4f2f"/>`;
  s += `<rect x="${gx}" y="${GY + ALTO}" width="${ancho}" height="${Math.round(ALTO * .32)}" fill="#a07a52"/>`;
  return s;
};
const tablas = `<rect x="${55 + Math.round(3.2 * ESC)}" y="${GY}" width="${Math.round(1.3 * ESC)}" height="${Math.round(ALTO * 1.32)}" fill="#a07a52" opacity=".55"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#151b23"/>
  ${galeria(55, 3.2)}${tablas}${galeria(55 + Math.round(4.5 * ESC), 3.33)}</svg>`;
await sharp(Buffer.from(svg)).composite([{ input: foto, left: x, top: y }])
  .jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(RAIZ, 'img/og.jpg'));
console.log(`img/og.jpg: foto ${m.width}×${m.height} sin ampliar en (${x}, ${y})`);
