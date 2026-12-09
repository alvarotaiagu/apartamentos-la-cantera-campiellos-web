/* Quita el MANDO DE MAQUETA (versión y color) para el sitio del cliente.
   Uso:  node scripts/quitar-mando.mjs                          → copia limpia en pruebas/sin-mando/ (no toca nada)
         node scripts/quitar-mando.mjs --aplicar                → reescribe los ficheros de la web
   Opciones (lo que la dueña haya elegido en el mando):
         --version=galerias|sobria   (por defecto galerias)
         --paleta=miel|prado|pena    (por defecto miel)
   Borra lo que hay entre «MANDO DE MAQUETA» y «/MANDO DE MAQUETA» (comentarios HTML, CSS o JS),
   con las líneas de marca incluidas. Con --version=sobria conserva lo que va entre «VERSION SOBRIA»
   y «/VERSION SOBRIA» (sin sus marcas) y deja la clase «sobria» puesta en <html>. Con otra paleta,
   cambia el matiz --h de :root (miel 64, prado 140, peña 245). Al final comprueba que no queda rastro. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHEROS = ['index.html', 'css/estilo.css', 'js/main.js'];
const arg = (n, def) => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').split('=')[1] || def;
const aplicar = process.argv.includes('--aplicar');
const version = arg('version', 'galerias');
const paleta = arg('paleta', 'miel');
const MATIZ = { miel: 64, prado: 140, pena: 245 };
if (!['galerias', 'sobria'].includes(version) || !(paleta in MATIZ)) {
  console.log('Uso: --version=galerias|sobria --paleta=miel|prado|pena'); process.exit(2);
}
const sobria = version === 'sobria';
const salida = aplicar ? RAIZ : path.join(RAIZ, 'pruebas', 'sin-mando');
const RASTRO = [/data-densidad/, /data-paleta/, /id="mando"/, /\.mando\b/, /cantera-densidad/, /cantera-paleta/,
  /paleta-prado/, /paleta-pena/, /MANDO DE MAQUETA/, /VERSION SOBRIA/, /\brevision\b/,
  ...(sobria ? [] : [/\.diario\b/, /id="diario"/, /html\.sobria/])];
let fallos = 0;

for (const f of FICHEROS) {
  const txt = fs.readFileSync(path.join(RAIZ, f), 'utf8');
  const lineas = txt.split(/\r?\n/), fuera = [];
  let dentro = false, enSobria = false, quitadas = 0;
  for (const l of lineas) {
    if (/\/MANDO DE MAQUETA/.test(l)) { if (!dentro) { console.log(`✗ ${f}: cierre del mando sin apertura`); fallos++; } dentro = false; quitadas++; continue; }
    if (/MANDO DE MAQUETA/.test(l)) { dentro = true; quitadas++; continue; }
    if (/\/VERSION SOBRIA/.test(l)) { enSobria = false; quitadas++; continue; }
    if (/VERSION SOBRIA/.test(l)) { enSobria = true; quitadas++; continue; }
    if (dentro && !(sobria && enSobria)) { quitadas++; continue; }
    fuera.push(l);
  }
  if (dentro || enSobria) { console.log(`✗ ${f}: un bloque del mando no se cierra`); fallos++; continue; }
  let limpio = fuera.join('\n');
  if (f === 'index.html' && sobria) limpio = limpio.replace('<html lang="es" class="sin-js">', '<html lang="es" class="sin-js sobria">');
  if (f === 'css/estilo.css' && paleta !== 'miel') {
    const antes = limpio;
    limpio = limpio.replace(/--h: 64;/, `--h: ${MATIZ[paleta]};`);
    if (antes === limpio) { console.log(`✗ ${f}: no encuentro «--h: 64;» en :root`); fallos++; }
  }
  const queda = RASTRO.filter(r => r.test(limpio));
  if (queda.length) { console.log(`✗ ${f}: queda rastro del mando: ${queda.join(' ')}`); fallos++; }
  if (fuera.length + quitadas !== lineas.length) { console.log(`✗ ${f}: las cuentas de líneas no cuadran`); fallos++; }
  const destino = path.join(salida, f);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, limpio);
  console.log(`✓ ${f}: ${quitadas} líneas quitadas → ${path.relative(RAIZ, destino) || f}`);
}
console.log(`versión ${version}, paleta ${paleta}${aplicar ? ' (aplicado)' : ' (copia en pruebas/sin-mando/)'}`);
process.exit(fallos ? 1 : 0);
