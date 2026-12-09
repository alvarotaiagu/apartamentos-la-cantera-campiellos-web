// Iconos: Phosphor Icons (MIT, phosphoricons.com). Una sola familia: «duotone» para los de contenido (servicios, cifras,
// normas, contacto), con su capa de relleno en la miel aclarada; «regular» para los de interfaz (flechas, cerrar).
// Se bajan de unpkg una vez a ref/phosphor/ y se montan en un sprite EN LÍNEA dentro de index.html, entre las marcas
// <!-- ICONOS --> y <!-- /ICONOS -->.   node scripts/iconos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(RAIZ, 'ref/phosphor');
fs.mkdirSync(CACHE, { recursive: true });
const DUO = {
  tele: 'television', lavadora: 'washing-machine', cocina: 'cooking-pot', calor: 'thermometer-simple', fuego: 'fire',
  cuna: 'baby', personas: 'users-three', cama: 'bed', ducha: 'shower', escalera: 'stairs', llegar: 'sign-in',
  salir: 'sign-out', mascota: 'paw-print', calendario: 'calendar-blank', llave: 'key', tel: 'phone',
  correo: 'envelope-simple', pin: 'map-pin', ruta: 'path', monte: 'mountains', sol: 'sun-horizon', coche: 'car-simple',
  wifi: 'wifi-high', toalla: 't-shirt', aseo: 'toilet', registro: 'seal-check',
};
const REG = { fuera: 'arrow-up-right', cerrar: 'x', izquierda: 'caret-left', derecha: 'caret-right', ampliar: 'arrows-out-simple' };
const UA = 'maqueta-web-local/1.0 (prueba de maqueta sin publicar)';
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function svg(n, peso) {
  const f = path.join(CACHE, `${n}-${peso}.svg`);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const nombre = peso === 'regular' ? n : `${n}-${peso}`;
  const r = await fetch(`https://unpkg.com/@phosphor-icons/core@2.1.1/assets/${peso}/${nombre}.svg`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  await dormir(120);
  if (!r.ok) return null;
  const t = await r.text();
  if (!t.includes('<svg')) return null;
  fs.writeFileSync(f, t);
  return t;
}
let sprite = '<!-- ICONOS -->\n<!-- Phosphor Icons «duotone» y «regular» (MIT). Generado por scripts/iconos.mjs: no editar a mano. -->\n<svg class="sprite" width="0" height="0" aria-hidden="true" focusable="false">\n';
let n = 0;
for (const [lista, peso] of [[DUO, 'duotone'], [REG, 'regular']]) {
  for (const [nombre, ph] of Object.entries(lista)) {
    const t = await svg(ph, peso);
    if (!t) { console.warn('  SIN ICONO:', nombre, ph, peso); continue; }
    const dentro = t.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect width="256" height="256" fill="none"\/>/g, '')
      .replace(/opacity="0\.2"/g, 'class="ico-capa"').trim();
    sprite += `<symbol id="i-${nombre}" viewBox="0 0 256 256">${dentro}</symbol>\n`;
    n++;
  }
}
sprite += '</svg>\n<!-- /ICONOS -->';
const html = path.join(RAIZ, 'index.html');
const h = fs.readFileSync(html, 'utf8');
const a = h.indexOf('<!-- ICONOS -->'), b = h.indexOf('<!-- /ICONOS -->');
if (a < 0 || b < a) { fs.writeFileSync(path.join(CACHE, 'sprite.html'), sprite); console.log('index.html sin marcas: sprite en ref/phosphor/sprite.html'); }
else { fs.writeFileSync(html, h.slice(0, a) + sprite + h.slice(b + '<!-- /ICONOS -->'.length)); console.log(n + ' iconos → index.html', (sprite.length / 1024).toFixed(0) + ' KB'); }
