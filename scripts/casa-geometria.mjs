// Vuelca la casa (casa-modelo.js) en polígonos del marco de la huella, para la vista previa por software
// (scripts/casa-prueba.py). Sin Three.js ni navegador. Uso: node scripts/casa-geometria.mjs [--ligera] > salida.json
import { modelo, MEDIDAS } from '../js/mundo/casa-modelo.js';
const ligera = process.argv.includes('--ligera');
const { piezas, tejado, luces } = modelo(134, { relieveDeducido: !ligera, muestrasTeja: ligera ? 4 : 6 });
const M = MEDIDAS.marco, th = Math.atan2(-M.dir[1], M.dir[0]);
const aHuella = ([x, y, z]) => { const c = Math.cos(th), s = Math.sin(th); return [M.esquinaSO[0] + c * x + s * z, y, M.esquinaSO[1] - s * x + c * z]; };
const caras = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
const quads = [], cols = [], kinds = [], uvs = [], cens = [];
for (const p of piezas) {
  const [rx, ry, rz = 0] = p.r, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const v = [];
  for (let i = 0; i < 8; i++) {
    let x = ((i & 1) ? .5 : -.5) * p.s[0], y = ((i & 2) ? .5 : -.5) * p.s[1], z = ((i & 4) ? .5 : -.5) * p.s[2];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    v.push(aHuella([p.p[0] + x, p.p[1] + y, p.p[2] + z]));
  }
  const cen = aHuella(p.p);
  caras.forEach((f, i) => { quads.push(f.map(j => v[j])); cols.push(p.c ?? 0x888888); kinds.push(p.k); uvs.push(i === 1 && p.uv ? p.uv : null); cens.push(cen); });
}
const tris = [], tcol = [];
for (let i = 0; i < tejado.pos.length; i += 9) {
  tris.push([0, 1, 2].map(j => aHuella([tejado.pos[i + 3 * j], tejado.pos[i + 3 * j + 1], tejado.pos[i + 3 * j + 2]])));
  tcol.push([0, 1, 2].map(j => [tejado.col[i + 3 * j], tejado.col[i + 3 * j + 1], tejado.col[i + 3 * j + 2]]));
}
const cuenta = {}; for (const p of piezas) cuenta[p.k] = (cuenta[p.k] || 0) + 1;
process.stdout.write(JSON.stringify({ quads, cols, kinds, uvs, cens, tris, tcol, cuenta, piezas: piezas.length, triangulos: piezas.length * 12 + tejado.pos.length / 9, luces: luces.length }));
