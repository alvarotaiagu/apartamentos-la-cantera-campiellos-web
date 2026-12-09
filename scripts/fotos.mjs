// Fotos de la web: las de su web (ref/origen/web/, todas de 2009 y de 640 × 480; las «cabecera» de 680 × 510).
// A img/fotos/ en AVIF, WebP y JPEG, a SU ancho y a la mitad. NUNCA se amplía: el ancho mayor servido es el del
// original y el CSS no las deja pasar de ese ancho en pantalla. Mide la nitidez (detalle fino a escala completa frente
// a la mitad: ≲ 0,5 = foto ampliada o blanda) y escribe data/fotos.json, de donde salen la galería y el visor (por
// NOMBRE).   node scripts/fotos.mjs
// Usa `sharp` de ../alvarotaiagu.github.io/node_modules (no hay npm en esta carpeta).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire('C:/Users/alvar/Desktop/WEBS NEGOCIOS/alvarotaiagu.github.io/');
const sharp = require('sharp');
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGEN = path.join(RAIZ, 'ref/origen/web');
const DEST = path.join(RAIZ, 'img/fotos');
fs.mkdirSync(DEST, { recursive: true });

// La galería por apartamento (maria / esperanza) y por estancias; «fuera», la casa y lo que se ve. El orden de aquí es
// el de la página y el del visor. `estancia`: baja (salón, cocina y escalera), matrimonio, dos-camas, bano, fuera.
const m = (n, estancia, alt) => ({ nombre: `maria-${n}`, apto: 'maria', estancia, origen: `apartamentos-maria${n}`, alt });
const e = (n, estancia, alt) => ({ nombre: `esperanza-${n}`, apto: 'esperanza', estancia, origen: `apartamentos-esperanza${n}`, alt });
const FOTOS = [
  m(1, 'baja', 'María, planta baja: la estufa de leña de hierro, la mesa de comedor y, al fondo, la cocina de madera clara; paredes naranjas y suelo de barro'),
  m(2, 'baja', 'María: la mesa de comedor, el sofá-cama y la escalera de madera que sube a los dormitorios'),
  m(4, 'baja', 'María: la cocina en L, con microondas, frigorífico y horno, y la mesa con un tapete'),
  m(5, 'baja', 'María: el salón con el sofá-cama, la mesa y, al fondo, la puerta de la calle y la ventana'),
  m(3, 'baja', 'María: la escalera de madera con balaustres torneados'),
  m(6, 'baja', 'María: bajo la escalera, una cómoda tallada y un baúl de mimbre'),
  m(12, 'matrimonio', 'María, dormitorio de matrimonio: la galería acristalada de madera, con visillos, junto a la cama de colcha de rayas naranjas'),
  m(10, 'matrimonio', 'María, dormitorio de matrimonio: cama con cabecero de madera y colcha de rayas, mesilla y alfombra de colores'),
  m(11, 'matrimonio', 'María, dormitorio de matrimonio: el armario empotrado de madera oscura y la puerta al rellano'),
  m(7, 'dos-camas', 'María, dormitorio de dos camas: paredes azules, dos camas con cabecero de forja y un radiador bajo la ventana'),
  m(8, 'dos-camas', 'María, dormitorio de dos camas: las dos camas juntas, con colchas azules y una lámpara en la mesilla'),
  m(9, 'dos-camas', 'María, dormitorio de dos camas: la puerta al rellano y la barandilla de la escalera'),
  m(13, 'bano', 'María, baño: alicatado ocre y azul, lavabo con mueble de madera y espejo'),
  m(14, 'bano', 'María, baño: la ducha con mampara junto al inodoro'),
  e(1, 'baja', 'Esperanza, planta baja: el salón y el comedor, con suelo de barro y paredes amarillo claro; al fondo, la cocina'),
  e(2, 'baja', 'Esperanza: el comedor, la estufa de leña de hierro y, al fondo, la escalera de madera'),
  e(3, 'baja', 'Esperanza: la cocina de madera clara con horno, microondas y frigorífico, y la mesa de comedor'),
  e(4, 'baja', 'Esperanza: la cocina en L y la mesa con un tapete'),
  e(5, 'baja', 'Esperanza: la mesa de comedor, el sofá-cama y, al fondo, la ventana y la puerta de la calle'),
  e(7, 'matrimonio', 'Esperanza, dormitorio de matrimonio: colcha de patchwork, cómoda de madera y la galería a un lado'),
  e(8, 'matrimonio', 'Esperanza, dormitorio de matrimonio: la cama junto a la galería acristalada, con visillos'),
  e(6, 'matrimonio', 'Esperanza, dormitorio de matrimonio: cama con cabecero de forja y colcha de patchwork, y dos lámparas de mesilla'),
  e(9, 'dos-camas', 'Esperanza, dormitorio de dos camas: paredes verde lima, armario de pino y la puerta al rellano'),
  e(10, 'dos-camas', 'Esperanza, dormitorio de dos camas: dos camas con cabecero de madera y colchas de rayas'),
  e(11, 'dos-camas', 'Esperanza, dormitorio de dos camas: las dos camas de frente, con sus mesillas y apliques'),
  e(12, 'bano', 'Esperanza, baño: alicatado rosa, lavabo con mueble de madera, bidé e inodoro'),
  { nombre: 'fuera-fachada', apto: 'fuera', estancia: 'fuera', origen: 'apartamentos-exterior1', alt: 'La fachada: piedra, dos puertas de madera partidas y, arriba, las dos galerías acristaladas bajo el alero' },
  { nombre: 'fuera-hórreo', apto: 'fuera', estancia: 'fuera', origen: 'cabecera-03', alt: 'La calleja delante de la casa, con el hórreo enfrente y la peña detrás' },
  { nombre: 'fuera-calleja', apto: 'fuera', estancia: 'fuera', origen: 'cabecera-01', alt: 'La casa en escorzo, con la calleja que sube y la hilera de casas de piedra y madera' },
  { nombre: 'fuera-vista', apto: 'fuera', estancia: 'fuera', origen: 'cabecera-04', alt: 'La vista desde la casa: tejados, una valla de madera y el valle con los montes al fondo' },
  { nombre: 'fuera-rioseco', apto: 'fuera', estancia: 'fuera', origen: 'apartamentos-exterior5', alt: 'Rioseco y el embalse, abajo, entre prados y castaños' },
  { nombre: 'fuera-panera', apto: 'fuera', estancia: 'fuera', origen: 'apartamentos-exterior7', alt: 'Un hórreo de piedra y madera del pueblo, con el valle y las montañas detrás' },
  { nombre: 'fuera-ladera', apto: 'fuera', estancia: 'fuera', origen: 'apartamentos-exterior9', alt: 'Casas de la ladera entre prados, bajo los montes de Redes' },
].map(f => ({ ...f, nombre: f.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '') }));
// La fachada de la parada 2: la foto de data/casa-foto.json (la elige Casa, con su cámara).
let FACHADA = { nombre: 'fachada', origen: 'apartamentos-exterior2', alt: '' };
try {
  const cf = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/casa-foto.json'), 'utf8'));
  if (cf.foto) FACHADA.origen = path.basename(cf.foto, '.jpg');
} catch (er) { /* sin casa-foto.json: exterior2 */ }

async function nitidez(buf) {
  const lap = (d, w, h) => { let s = 0, n = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = y * w + x; s += Math.abs(d[i - 1] + d[i + 1] + d[i - w] + d[i + w] - 4 * d[i]); n++; } return s / n; };
  const a = await sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(buf).greyscale().resize(Math.round(a.info.width / 2)).raw().toBuffer({ resolveWithObject: true });
  return +(lap(a.data, a.info.width, a.info.height) / Math.max(1e-6, lap(b.data, b.info.width, b.info.height))).toFixed(2);
}

async function una(f) {
  const fichero = path.join(ORIGEN, f.origen + '.jpg');
  const buf = await sharp(fichero).rotate().toBuffer();
  const meta = await sharp(buf).metadata();
  const anchos = [Math.round(meta.width / 2), meta.width];   // la mitad y el suyo: nunca más
  const salida = [];
  for (const w of anchos) {
    const base = sharp(buf).resize({ width: w, withoutEnlargement: true });
    const h = Math.round(meta.height * w / meta.width);
    await base.clone().avif({ quality: 58, effort: 6 }).toFile(path.join(DEST, `${f.nombre}-${w}.avif`));
    await base.clone().webp({ quality: 82, effort: 5 }).toFile(path.join(DEST, `${f.nombre}-${w}.webp`));
    await base.clone().jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(DEST, `${f.nombre}-${w}.jpg`));
    salida.push({ w, h });
  }
  return { ...f, ancho: meta.width, alto: meta.height, anchos: salida, nitidez: await nitidez(buf), fuente: `ref/origen/web/${f.origen}.jpg` };
}

// limpiar lo de antes (otras fotos o nombres)
for (const x of fs.readdirSync(DEST)) fs.unlinkSync(path.join(DEST, x));
const datos = { generado: new Date().toISOString().slice(0, 10), nota: 'Fotos de su web (2009, 640 × 480; las «cabecera», 680 × 510). Nunca se amplía: cada ancho servido ≤ el del original, y en pantalla tampoco pasan de su ancho. Hay que pedir los originales o fotos nuevas.', galeria: [], fachada: null };
for (const f of FOTOS) { const d = await una(f); datos.galeria.push(d); console.log(d.nombre.padEnd(16), `${d.ancho}×${d.alto}`, 'nitidez', d.nitidez); }
datos.fachada = await una(FACHADA);
console.log('fachada', FACHADA.origen, `${datos.fachada.ancho}×${datos.fachada.alto}`, 'nitidez', datos.fachada.nitidez);
fs.writeFileSync(path.join(RAIZ, 'data/fotos.json'), JSON.stringify(datos, null, 1) + '\n');
console.log('→ img/fotos/, data/fotos.json');
