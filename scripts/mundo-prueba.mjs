// Pruebas del mundo SIN WebGL (agente Mundo): los datos, el raíl, las paradas, la hora y los pesos.
// Usa los mismos módulos que el navegador (three.js, terreno.js → funcionAltura, rail.js, sol.js, luz.js, pueblo.js),
// así que mide el raíl que de verdad se pinta. La casa se mide con data/casa.json de Casa (planta y alturas) y, si no
// está, con la huella del Catastro y 8 m.
// Además deja las poses de cada parada en ref/raw/mundo-previa/poses.json para scripts/mundo-previa.py.
// Uso: node scripts/mundo-prueba.mjs            (sale con código 1 si algo falla)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const f = p => path.join(R, p);
const lee = p => fs.readFileSync(f(p));
const jsonDe = p => JSON.parse(fs.readFileSync(f(p), 'utf8'));
const mod = p => import(pathToFileURL(f(p)).href);
// sol.js lee window.CANTERA_CONFIG y ?fecha/?hora
globalThis.window = { CANTERA_CONFIG: {} };
globalThis.location = { search: '' };

const THREE = await mod('js/mundo/vendor/three.module.min.js');
const { funcionAltura, ficherosTerreno } = await mod('js/mundo/terreno.js');
const { crearRail, sRail, pesoFoto, fundidoFoto, PAUSA_FOTO, HERO, pesoHero, encaje, aplicarEncaje, pesoCinta, obraDe, dibujoDe } = await mod('js/mundo/rail.js');
const S = await mod('js/mundo/sol.js');
const { luz } = await mod('js/mundo/luz.js');

let fallos = 0, bien = 0, avisos = 0;
const ok = (c, msg) => { if (c) { bien++; console.log('  ok  ' + msg); } else { fallos++; console.log('  MAL ' + msg); } };
const aviso = (c, msg) => { if (c) { bien++; console.log('  ok  ' + msg); } else { avisos++; console.log('  AVISO ' + msg); } };
const n1 = x => (Math.round(x * 10) / 10).toFixed(1);
const aRecta = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** dentro del polígono y a más de m de sus lados (las medianeras del Catastro comparten lado con la casa) */
const dentroHondo = (x, z, pol, m) => dentro(x, z, pol) && pol.every((a, i) => aRecta(x, z, a, pol[(i + 1) % pol.length]) > m);
const dentro = (x, z, pol) => { let c = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const [xi, zi] = pol[i], [xj, zj] = pol[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

// ---------- 1. los datos ----------
console.log('\n1 · datos');
const meta = jsonDe('img/terreno/terreno.json');
const fotoReal = fs.existsSync(f('data/casa-foto.json'));
const foto = jsonDe(fotoReal ? 'data/casa-foto.json' : 'data/casa-foto-provisional.json');
ok(fotoReal, `parada 2 con data/casa-foto.json de Casa${fotoReal ? '' : ' (NO: se usa la provisional)'}`);
for (const chico of [true, false]) for (const [k, n] of Object.entries(ficherosTerreno(meta, chico))) ok(fs.existsSync(f('img/terreno/' + n)), `${chico ? 'móvil' : 'escritorio'} · ${k}: img/terreno/${n}`);
const altos = chico => {
  const F = ficherosTerreno(meta, chico), u = n => new Uint16Array(lee('img/terreno/' + n).buffer.slice(0));
  return funcionAltura(meta, { chico, altG: u(F.altG), altP: u(F.altP), altD: u(F.altD), altT: u(F.altT) });
};
const AE = altos(false), AM = altos(true);
// la cota del solar es la del pie de la fachada SE (no la del centro de la planta, que va bajo la casa y sube por la ladera)
{
  const pie = [[6.242, 1.356], [-1.938, 6.276]].map(([x, z]) => [x + .515 * .6, z + .857 * .6]);
  const h = pie.map(([x, z]) => [AE.alturaEn(x, z), AM.alturaEn(x, z)]).flat();
  ok(h.every(v => Math.abs(v) < .45), `el pie de la fachada SE a la cota del solar (${meta.casa.cota} m): ${h.map(n1).join(' / ')} m`);
}
ok(meta.casa.convergencia < -1.5 && meta.casa.convergencia > -1.9, `convergencia de meridianos ${meta.casa.convergencia}° (UTM 30, a 2,46° al oeste del meridiano central)`);
// «Cómo llegar»: la ruta de Pola (OSRM) y sus tramos, contra lo que dice el ENCARGO (12,7 km / 15 min; SC-1 desde Rioseco)
const ru = meta.ruta;
ok(ru && Math.abs(ru.km - 12.7) < .15 && ru.minutos >= 13 && ru.minutos <= 17, `ruta de Pola de Laviana: ${ru?.km} km, ${ru?.minutos} min (OSRM)`);
ok(ru && ru.kmAS117 > 8 && ru.kmSC1 > 1 && ru.kmSC1 < 2.5, `tramos: AS-117 ${ru?.kmAS117} km · SC-1 ${ru?.kmSC1} km`);
ok(ru && ru.desvioOSM && Object.values(ru.desvioOSM).every(d => d.p95_m < 5), `la ruta de OSRM pisa las vías de OSM (p95 ${ru && Object.entries(ru.desvioOSM).map(([k, d]) => `${k} ${d.p95_m} m`).join(', ')})`);
ok(Array.isArray(meta.carretera) && meta.carretera.length > 300 && meta.carretera.some(c => c[2] === 2) && meta.carretera.some(c => c[2] === 1), `meta.carretera: ${meta.carretera?.length} puntos con su tramo (AS-117 y SC-1)`);
ok(ru && ru.pueblos.some(p => p.nombre === 'Rioseco') && ru.pueblos.some(p => p.nombre === 'Campiellos'), `pueblos de la ruta (OSM): ${ru?.pueblos.map(p => p.nombre).join(', ')}`);
const dist = fs.existsSync(f('data/distancias.json')) ? jsonDe('data/distancias.json') : null;
ok(dist && (typeof dist.desde === 'string' || typeof dist.desde === 'object'), 'distancias.json: desde');
ok(dist && Array.isArray(dist.sitios) && dist.sitios.length === 8 && dist.sitios.every(s => s.nombre && [s.km, s.minutos, s.lat, s.lon].every(Number.isFinite)), `distancias.json: ${dist?.sitios?.length} sitios con nombre, km, minutos, lat, lon`);
{
  const pola = dist?.sitios.find(s => /Pola de Laviana/.test(s.nombre));
  ok(pola && Math.abs(pola.km - ru.km) < .2, `distancias.json: Pola a ${pola?.km} km, la misma cifra que la cinta (${ru?.km})`);
}
ok(meta.edificios.length > 300 && meta.arboles.n > 1000, `pueblo: ${meta.edificios.length} edificios, ${meta.arboles.n} árboles`);
ok(meta.horreos.length === 1 && meta.horreos[0].pegollos === 4, `el hórreo de enfrente: ${meta.horreos.length} (${meta.horreos[0]?.pegollos} pegollos)`);
{
  const hil = meta.edificios.filter(E => E.hilera), fin = meta.edificios.filter(E => E.f);
  ok(hil.length >= 6 && fin.length >= 6, `la hilera: ${hil.length} partes en el eje de la casa, ${fin.length} con el acabado de las fotos`);
  const ids = new Set(fin.map(E => E.id.slice(0, 9)));
  ok(['000104500', '000104700'].every(i => ids.has(i)), `los dos adosados con acabado (${[...ids].join(', ')})`);
}
ok(meta.agua && meta.agua.archivo && fs.existsSync(f('img/terreno/' + meta.agua.archivo)), `la máscara del agua: ${meta.agua?.archivo}`);
ok(meta.horizonte && meta.horizonte.acimut[0] === 60 && meta.horizonte.agua.some(a => a), 'plan B: horizonte de 60° a 240°, con el embalse');

// ---------- la casa (de Casa, o la huella) ----------
const huella = jsonDe('data/casa-huella.json');
const casaJ = fs.existsSync(f('data/casa.json')) ? jsonDe('data/casa.json') : null;
const CASA = (() => {
  if (casaJ && casaJ.marco && casaJ.planta) {
    const { esquinaSO: so, dir, normal: nr } = casaJ.marco;
    const al = casaJ.alturas?.alero || {}, alero = Math.max(...(al.tejaCanto || [6.3]));
    const pend = al.pendiente?.valor ?? .3, cf = al.cumbreraF?.valor ?? -5;
    const fs_ = casaJ.planta.contorno.map(p => p[1]), fondo = -Math.min(...fs_);
    const cumbre = alero + pend * Math.max(-cf, fondo + cf);
    const pol = casaJ.planta.contorno.map(([u, f_]) => [so[0] + dir[0] * u + nr[0] * f_, so[1] + dir[1] * u + nr[1] * f_]);
    return { fuente: 'data/casa.json', marco: { esquinaSO: so, dir, normal: nr }, contorno: casaJ.planta.contorno, pol, alero, cumbre, cumbreF: cf, vuelo: al.vuelo ?? .6, largo: casaJ.planta.largo };
  }
  const pol = huella.huella.slice(0, -1);
  return { fuente: 'huella (sin data/casa.json)', marco: { esquinaSO: [-1.938, 6.276], dir: [.857, -.515], normal: [.515, .857] }, pol, alero: 6.3, cumbre: 7.8, cumbreF: -5, vuelo: .6, largo: 9.55 };
})();
console.log(`  la casa: ${CASA.fuente} · alero ${n1(CASA.alero)} m · cumbrera ${n1(CASA.cumbre)} m`);

// ---------- 2. el raíl: nunca en el suelo, nunca dentro de una casa ----------
console.log('\n2 · raíl');
const Rl = crearRail(THREE, meta, foto);
const TOPE_CASA = CASA.cumbre + .6;
const edifCerca = meta.edificios.map(E => ({ E, c: E.a.reduce((s, p) => [s[0] + p[0] / E.a.length, s[1] + p[1] / E.a.length], [0, 0]) }));
const H0 = meta.horreos[0], cH = H0.a.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
const topeHorreo = H0.y + H0.pegollo + H0.muela + H0.trabes + H0.caja + 2.2;
const p = new THREE.Vector3();
let minSuelo = 1e9, sMinSuelo = 0, enCasa = 0, enEdif = 0, enHorreo = 0, minFoto = 1e9, minAlto = 1e9;
const N = 6000;
for (let i = 0; i <= N; i++) {
  const s = 6 * i / N, t = Rl.tDeS(sRail(s));
  Rl.riel.getPoint(t, p);
  for (const A of [AE, AM]) {
    const h = p.y - A.alturaEn(p.x, p.z);
    if (pesoFoto(s) > .5) minFoto = Math.min(minFoto, h); else if (h < minSuelo) { minSuelo = h; sMinSuelo = s; }
    if (s > .3 && s < 1.7) minAlto = Math.min(minAlto, h);
  }
  if (p.y < TOPE_CASA && dentro(p.x, p.z, CASA.pol.map(([x, z]) => [x, z]))) enCasa++;
  if (p.y < topeHorreo && Math.hypot(p.x - cH[0], p.z - cH[1]) < 4.5) enHorreo++;
  for (const { E, c } of edifCerca) if (Math.abs(p.x - c[0]) < 40 && Math.abs(p.z - c[1]) < 40 && p.y < E.y + E.h + 4.5 && dentro(p.x, p.z, E.a)) { enEdif++; if (enEdif < 4) console.log(`      dentro de ${E.id} en s = ${s.toFixed(3)} (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}), alero ${(E.y + E.h).toFixed(1)}`); }
}
ok(minSuelo > 1.2, `fuera de la foto, la cámara va como poco a ${n1(minSuelo)} m del suelo (en s = ${sMinSuelo.toFixed(2)}; móvil y escritorio)`);
ok(minFoto > .05, `en la foto (cámara a la altura de los ojos): el suelo queda ${n1(minFoto)} m por debajo`);
ok(minAlto > 8, `entre la portada y la llegada (s 0,3→1,7) vuela a ${n1(minAlto)} m del suelo como poco`);
ok(enCasa === 0, `la cámara nunca entra en la casa (${enCasa} de ${N + 1} muestras)`);
ok(enEdif === 0, `la cámara nunca entra en un edificio del Catastro (${enEdif})`);
ok(enHorreo === 0, `la cámara nunca entra en el hórreo (${enHorreo})`);

// lo que tapa la fachada SE: volúmenes del Catastro hasta la cumbrera (como pueblo.js) y el hórreo
const vol = edifCerca.filter(({ c }) => Math.hypot(...c) < 160).map(({ E, c }) => {
  const ca = Math.cos(E.e), sa = Math.sin(E.e), vs = E.a.map(([x, z]) => -(x - c[0]) * sa + (z - c[1]) * ca);
  const hw = (Math.max(...vs) - Math.min(...vs)) / 2;
  return { pol: E.a, c, bajo: E.y - .6, alto: E.y + E.h + Math.min(E.p * hw, 4.5) };
});
vol.push({ pol: H0.a, c: cH, bajo: H0.y + H0.pegollo, alto: topeHorreo - 1.2 });   // la caja y el tejado (los pegollos dejan ver)
const { esquinaSO: SO, dir: DIR, normal: NR } = CASA.marco;
const dianas = [];
for (let k = 0; k <= 8; k++) for (const y of [1, CASA.alero / 2, CASA.alero - .4]) { const u = .4 + (CASA.largo - .8) * k / 8; dianas.push([SO[0] + DIR[0] * u + NR[0] * .25, y, SO[1] + DIR[1] * u + NR[1] * .25]); }
const tapadas = pos => {
  let n = 0;
  for (const D of dianas) {
    let tapa = false;
    for (let i = 1; i < 90 && !tapa; i++) {
      const u = i / 90, x = pos.x + (D[0] - pos.x) * u, y = pos.y + (D[1] - pos.y) * u, z = pos.z + (D[2] - pos.z) * u;
      tapa = vol.some(o => Math.abs(x - o.c[0]) < 30 && Math.abs(z - o.c[1]) < 30 && y > o.bajo && y < o.alto && dentro(x, z, o.pol));
    }
    if (tapa) n++;
  }
  return n / dianas.length;
};
{
  let peor = 0, sPeor = 0;
  for (let s = 1.3; s <= 2.45; s += .01) { Rl.riel.getPoint(Rl.tDeS(sRail(s)), p); const t = tapadas(p); if (t > peor) { peor = t; sPeor = s; } }
  ok(peor <= .1, `llegada (s 1,3→2,45): nada tapa la fachada SE (${peor ? `lo peor, ${Math.round(peor * 100)} % de sus puntos en s = ${sPeor.toFixed(2)}` : 'se ve entera en todo el tramo'})`);
  for (const s of [0, 3, 6]) { Rl.riel.getPoint(Rl.tDeS(sRail(s)), p); const t = tapadas(p); ok(t <= .1, `s = ${s}: la fachada SE se ve (${Math.round(t * 100)} % tapada)`); }
}
// el pueblo como lo pinta pueblo.js
{
  const { crearPueblo } = await mod('js/mundo/pueblo.js');
  const pu = crearPueblo(THREE, { meta, movil: false, alturaEn: AE.alturaEn });
  const cu = pu.cuenta;
  ok(cu.edificios === meta.edificios.length && cu.horreos === 1 && cu.balcones >= 2 && cu.ventanas > 100, `pueblo.js: ${cu.edificios} edificios (${cu.conAcabado} con acabado), ${cu.ventanas} ventanas, ${cu.puertas} puertas, ${cu.balcones} balcones, ${cu.horreos} hórreo, ${Math.round(cu.triangulos / 1000)} k triángulos`);
  let maxMuro = 0, dentroSolar = 0;
  pu.grupo.traverse(o => {
    const a = o.geometry && o.geometry.attributes.position;
    if (!a || o.isInstancedMesh) return;
    for (let i = 0; i < a.count; i++) if (a.getY(i) < CASA.alero - .5 && dentroHondo(a.getX(i), a.getZ(i), CASA.pol, .35)) dentroSolar++;
    if (!o.material || !(o.material.roughness > .9)) return;   // solo los muros (rugosidad .95; los tejados, .8)
    for (let i = 0; i + 5 < a.count; i += 6) {
      let lo = 1e9, hi = -1e9; for (let j = 0; j < 6; j++) { const y = a.getY(i + j); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      maxMuro = Math.max(maxMuro, hi - lo);
    }
  });
  ok(maxMuro > 2 && maxMuro < 18, `pueblo: el muro más alto mide ${n1(maxMuro)} m`);
  ok(dentroSolar === 0, `el solar de la casa queda vacío para Casa (${dentroSolar} vértices del pueblo a más de 35 cm dentro de su planta)`);
  const m = pu.cuenta.triangulos;
  const puM = crearPueblo(THREE, { meta, movil: true, alturaEn: AM.alturaEn });
  ok(puM.cuenta.triangulos < m, `móvil: ${Math.round(puM.cuenta.triangulos / 1000)} k triángulos (escritorio ${Math.round(m / 1000)} k)`);
}

// ---------- 3. las paradas ----------
console.log('\n3 · paradas');
const pose = s => { const t = Rl.tDeS(sRail(s)); const a = new THREE.Vector3(), b = new THREE.Vector3(); Rl.riel.getPoint(t, a); Rl.mirada.getPoint(t, b); return { p: a, m: b }; };
const CEN = new THREE.Vector3(2.1, 3.5, 3.6);   // el centro de la fachada SE
const az = (a, b) => (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180 / Math.PI + 360) % 360;   // rumbo de cuadrícula
const visible = (s, aspecto, q = CEN) => {
  const { p: a, m: b } = pose(s);
  const cam = new THREE.PerspectiveCamera(aspecto < .8 ? 62 : 50, aspecto, .3, 30000);
  cam.position.copy(a); cam.lookAt(b); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const v = q.clone().project(cam);
  return { v, dentro: Math.abs(v.x) < .95 && Math.abs(v.y) < .95 && v.z < 1 };
};
const P0 = pose(0), P1 = pose(1), P2 = pose(2), P3 = pose(3), P4 = pose(4), P5 = pose(5), P6 = pose(6);
{
  const sobre = P0.p.y - AE.alturaEn(P0.p.x, P0.p.z), d = Math.hypot(P0.p.x - CEN.x, P0.p.z - CEN.z);
  ok(sobre < 4 && d < 40 && az(CEN, P0.p) > 60 && az(CEN, P0.p) < 200, `0 · portada baja, en la calleja delante de la casa: a ${n1(d)} m de la fachada, rumbo ${Math.round(az(CEN, P0.p))}°, ${n1(sobre)} m sobre el suelo`);
  const vh = visible(0, 16 / 9, new THREE.Vector3(cH[0], H0.y + 2.5, cH[1]));
  ok(vh.dentro, `0 · el hórreo en el cuadro (${vh.v.x.toFixed(2)}, ${vh.v.y.toFixed(2)})`);
}
// 1 · cómo llegar: alta, desde el S/SE; la casa y Rioseco en el cuadro
{
  const rio = ru.pueblos.find(q => q.nombre === 'Rioseco');
  const vC = visible(1, 16 / 9), vR = visible(1, 16 / 9, new THREE.Vector3(rio.xz[0], AE.alturaEn(...rio.xz), rio.xz[1]));
  ok(P1.p.y - AE.alturaEn(P1.p.x, P1.p.z) > 150 && az(CEN, P1.p) > 120 && az(CEN, P1.p) < 210, `1 · alta (${Math.round(P1.p.y - AE.alturaEn(P1.p.x, P1.p.z))} m sobre el suelo) desde el rumbo ${Math.round(az(CEN, P1.p))}°`);
  ok(vC.dentro && vR.dentro, `1 · Campiellos (${vC.v.x.toFixed(2)}, ${vC.v.y.toFixed(2)}) y Rioseco (${vR.v.x.toFixed(2)}, ${vR.v.y.toFixed(2)}) en el cuadro`);
  // cuánta cinta se ve en 16:9
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, .3, 30000); cam.position.copy(P1.p); cam.lookAt(P1.m); cam.updateMatrixWorld();
  const vistos = meta.carretera.filter(([x, z]) => { const v = new THREE.Vector3(x, AE.alturaEn(x, z), z).project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }).length;
  ok(vistos / meta.carretera.length > .35, `1 · se ve el ${Math.round(vistos / meta.carretera.length * 100)} % de los puntos de la ruta`);
}
// el encaje de la portada: la casa entera en pantalla, a la derecha del título (acuerdo con Web en PENDIENTES.md:
// el título no pasa del 45 % del ancho a 1440×900 y 1280×720; en vertical va abajo y la casa, en la mitad de arriba).
// Se proyecta la caja de la casa (planta × del suelo a la cumbrera, con el alero) con la cámara de s = 0 y su setViewOffset.
const PANTALLAS = { '16:9 (1600×900)': { W: 1600, H: 900 }, '16:10 (1440×900)': { W: 1440, H: 900 }, '16:9 (1280×720)': { W: 1280, H: 720 }, '9:19,5 (390×845)': { W: 390, H: 845 } };
// lo que tiene que verse entero: la fachada SE (del suelo al alero, con su vuelo) y el faldón delantero hasta la
// cumbrera. La trasera no: la casa es adosada y, de escorzo, la tapan los vecinos (que son más altos).
const esquinas = [];
for (const u of [-.4, CASA.largo + .4]) {
  const q = (f, y) => new THREE.Vector3(SO[0] + DIR[0] * u + NR[0] * f, y, SO[1] + DIR[1] * u + NR[1] * f);
  esquinas.push(q(.2, -.3), q(CASA.vuelo, CASA.alero + .25), q(CASA.cumbreF, CASA.cumbre + .2));
}
const enPantalla = (s, W, H) => {
  const { p: a, m: b } = pose(s);
  const fovBase = W / H < .8 ? 62 : 50;
  const cam = new THREE.PerspectiveCamera(fovBase, W / H, .3, 30000);
  cam.position.copy(a); cam.lookAt(b); cam.updateMatrixWorld();
  aplicarEncaje(cam, encaje(s, W, H, fovBase, foto, null), W, H);
  cam.updateMatrixWorld();
  const px = esquinas.map(q => { const v = q.clone().project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, z: v.z }; });
  return { x0: Math.min(...px.map(q => q.x)), x1: Math.max(...px.map(q => q.x)), y0: Math.min(...px.map(q => q.y)), y1: Math.max(...px.map(q => q.y)), delante: px.every(q => q.z < 1), cam };
};
const r_ = q => (q * 100).toFixed(0) + ' %';
for (const [nombre, T] of Object.entries(PANTALLAS)) {
  const c = enPantalla(0, T.W, T.H), vertical = T.W / T.H < .8;
  ok(c.delante && c.x0 > .01 && c.x1 < .99 && c.y0 > .01 && c.y1 < .99, `0 · ${nombre}: la fachada SE y su faldón enteros en pantalla (x ${r_(c.x0)}–${r_(c.x1)}, y ${r_(c.y0)}–${r_(c.y1)})`);
  if (vertical) ok(c.y1 < .55, `0 · ${nombre}: la casa en la mitad de arriba (acaba en y ${r_(c.y1)}; el título va abajo)`);
  else ok(c.x0 > .47, `0 · ${nombre}: la casa a la derecha del título (empieza en x ${r_(c.x0)}; el título acaba antes del 45 %)`);
  const v = vertical ? HERO.vertical : HERO.apaisado;
  ok(Math.abs(c.cam.view.offsetX - (c.cam.view.fullWidth / 2 - v.x * T.W)) < .5 && Math.abs(c.cam.view.offsetY - (c.cam.view.fullHeight / 2 - v.y * T.H)) < .5, `0 · ${nombre}: centro óptico en (${r_(v.x)}, ${r_(v.y)})${v.fov ? `, campo vertical ${v.fov}°` : ''}`);
}
ok(pesoCinta(0) === 0 && pesoCinta(.4) === 0 && pesoCinta(1) === 1 && pesoCinta(1.5) === 0 && /meta\.carretera/.test(fs.readFileSync(f('js/mundo/escena.js'), 'utf8')), 'la ruta (meta.carretera) se dibuja alrededor de s = 1 (entera en 0,85–1,15; nada en la portada ni desde 1,45)');
ok(pesoHero(0) === 1 && pesoHero(HERO.hasta) === 0 && pesoHero(.3) > 0 && pesoHero(.3) < 1 && encaje(.6, 1600, 900, 50, foto, null).w === 0, `encaje de la portada: entero en s = 0, deshecho en s = ${HERO.hasta}`);
ok(P2.p.distanceTo(new THREE.Vector3(...foto.pos)) < .01 && P2.m.distanceTo(new THREE.Vector3(...foto.mira)) < .01, '2 · exactamente la cámara de la foto');
ok(pose(2.3).p.distanceTo(P2.p) < .01, `2 · quieta en la foto de s = ${PAUSA_FOTO[0]} a ${PAUSA_FOTO[1]}`);
ok(pesoFoto(2) === 1 && pesoFoto(2.4) === 1 && pesoFoto(1.4) === 0 && pesoFoto(3) === 0, 'encaje con la foto: entero en 1,95–2,45, nada fuera de 1,55–2,7');
{
  const f3 = (P3.p.x - SO[0]) * NR[0] + (P3.p.z - SO[1]) * NR[1];
  ok(f3 > 2 && f3 < 8 && P3.p.y < 3 && visible(3, 16 / 9).dentro, `3 · ante las puertas: a ${n1(f3)} m de la fachada, ${n1(P3.p.y)} m sobre el solar`);
}
{
  const rumbo = (az(P4.p, P4.m) + meta.casa.convergencia + 360) % 360, rio = ru.pueblos.find(q => q.nombre === 'Rioseco');
  const vR = visible(4, 16 / 9, new THREE.Vector3(rio.xz[0], AE.alturaEn(...rio.xz), rio.xz[1]));
  ok(P4.p.y > CASA.cumbre + 3 && Math.abs(rumbo - 160) < 25, `4 · sobre la casa (${n1(P4.p.y)} m) mirando a ${Math.round(rumbo)}° (la fachada mira a 149°)`);
  ok(vR.dentro, `4 · Rioseco abajo en el cuadro (${vR.v.x.toFixed(2)}, ${vR.v.y.toFixed(2)})`);
}
ok(P5.p.y - AE.alturaEn(P5.p.x, P5.p.z) < 2.5 && visible(5, 16 / 9).dentro, `5 · en la calleja (${n1(P5.p.y - AE.alturaEn(P5.p.x, P5.p.z))} m sobre el suelo), la casa en el cuadro`);
ok(visible(6, 16 / 9).dentro, `6 · de noche, la fachada en el cuadro (${visible(6, 16 / 9).v.x.toFixed(2)}, ${visible(6, 16 / 9).v.y.toFixed(2)})`);
for (const s of [1.5, 2, 4, 5, 6]) { const v = visible(s, 9 / 19.5); ok(s === 4 || v.dentro, `móvil vertical · s = ${s}: fachada en (${v.v.x.toFixed(2)}, ${v.v.y.toFixed(2)})${s === 4 ? ' (en la 4 se mira al valle: no hace falta)' : ''}`); }

// ---------- 4. la hora ----------
console.log('\n4 · hora (sol real en Campiellos)');
for (const est of Object.keys(S.ESTACIONES)) {
  const dia = est === S.ESTACION_HOY ? S.HOY : { y: S.HOY.y, m: S.ESTACIONES[est].m, d: S.ESTACIONES[est].d };
  const alt = s => S.sol(S.instante(dia, S.minutoDe(s, dia))).alt;
  const { sale, pone } = S.horasDe(dia);
  ok(Math.abs(S.minutoDe(0, dia) - (sale + S.HORAS[0] * (pone - sale))) < 1e-6 && S.minutoDe(1, dia) > S.minutoDe(0, dia), `${est}: la portada a media mañana, ${S.hhmm(S.minutoDe(0, dia))} (sale ${S.hhmm(sale)}, se pone ${S.hhmm(pone)})`);
  ok(alt(0) > 3 && alt(2) > 8 && alt(5) > 1 && alt(5) < 30 && alt(6) < -8, `${est}: s0 ${n1(alt(0))}°, s2 ${n1(alt(2))}°, s5 (tarde) ${n1(alt(5))}°, s6 ${n1(alt(6))}° · ${S.rotulo(5, dia, est).dia}`);
}

// ---------- 5. pesos ----------
console.log('\n5 · pesos');
const tam = p => fs.statSync(f(p)).size, gz = p => zlib.gzipSync(lee(p), { level: 9 }).length;
const JS = ['js/mundo/arranque.js', 'js/mundo/planb.js', 'js/mundo/sol.js', 'js/mundo/luz.js', 'js/mundo/escena.js', 'js/mundo/terreno.js', 'js/mundo/rail.js', 'js/mundo/cielo.js', 'js/mundo/entorno.js', 'js/mundo/pueblo.js', 'js/mundo/casa.js', 'js/mundo/casa-modelo.js', 'js/mundo/casa/datos.js', 'js/mundo/vendor/three.module.min.js'].filter(p => fs.existsSync(f(p)));
const jsGz = JS.reduce((a, p) => a + gz(p), 0);
const datos = ['data/casa-foto.json', 'img/terreno/terreno.json'].reduce((a, p) => a + gz(p), 0);
const peso = {};
for (const [nombre, chico] of [['móvil', true], ['escritorio', false]]) {
  const F = ficherosTerreno(meta, chico);
  const terr = Object.entries(F).reduce((a, [, n]) => a + (n.endsWith('.bin') ? zlib.gzipSync(lee('img/terreno/' + n)).length : tam('img/terreno/' + n)), 0);
  peso[nombre] = { js: jsGz, terreno: terr, datos, total: jsGz + terr + datos };
  console.log(`  ${nombre}: JS ${(jsGz / 1024).toFixed(0)} KB gz · terreno ${(terr / 1024).toFixed(0)} KB · datos ${(datos / 1024).toFixed(0)} KB gz · total ${(peso[nombre].total / 1048576).toFixed(2)} MB (sin las texturas de Casa)`);
}
ok(peso['móvil'].total < 2.8 * 1048576, 'móvil por debajo de 2,8 MB sin la casa (todo el 3D, tras el load)');
ok(peso['escritorio'].total < 5.2 * 1048576, 'escritorio por debajo de 5,2 MB sin la casa');

// ---------- 6. contrato ----------
console.log('\n6 · contrato');
const mios = ['arranque', 'planb', 'sol', 'luz', 'escena', 'terreno', 'rail', 'cielo', 'entorno', 'pueblo'].map(n => `js/mundo/${n}.js`);
const txt = Object.fromEntries(mios.map(p => [p, fs.readFileSync(f(p), 'utf8')]));
const viejos = mios.filter(p => /ambrosio|AMBROSIO|La Peral|AS-227|Somiedo|corga/i.test(txt[p]));
ok(!viejos.length, `sin restos de C'Ambrosio ni de la plantilla en los ficheros de Mundo${viejos.length ? ': ' + viejos.join(', ') : ''}`);
ok(/cantera:casa-textura/.test(txt['js/mundo/escena.js']) && /cantera:recorrido/.test(txt['js/mundo/escena.js']), 'escena escucha cantera:casa-textura y cantera:recorrido');
ok(/window\.CANTERA\b/.test(txt['js/mundo/arranque.js']) && /CANTERA_CONFIG/.test(txt['js/mundo/sol.js']), 'globales window.CANTERA y CANTERA_CONFIG');
ok(/obra: obraDe\(s, quieta\)/.test(txt['js/mundo/escena.js']) && obraDe(0) === 1 && obraDe(.5) === 1 && obraDe(1.06) === 0 && obraDe(1.5) > .2 && obraDe(1.5) < .8 && obraDe(1.94) === 1 && obraDe(6) === 1 && obraDe(1.2, true) === 1 && dibujoDe(1.1) > .5 && dibujoDe(2) === 0,
  'la casa: terminada en la portada, se levanta de s = 1,06 a 1,94 (dibujo a línea delante), terminada desde la foto; quieta con «sin movimiento»');
ok(/uAgua/.test(txt['js/mundo/escena.js']) && /GLSL_AGUA/.test(txt['js/mundo/terreno.js']), 'el embalse refleja el cielo de la hora (uAgua*)');

// ---------- poses para la vista previa ----------
const salida = f('ref/raw/mundo-previa');
fs.mkdirSync(salida, { recursive: true });
const LISTA = [[0, 16 / 9], [0, 1440 / 900], [0, 9 / 19.5], [.3, 16 / 9], [.6, 16 / 9], [1, 16 / 9], [1.3, 16 / 9], [1.5, 16 / 9], [1.7, 16 / 9], [1.85, 16 / 9], [2, 4 / 3], [3, 16 / 9], [3.5, 16 / 9], [4, 16 / 9], [4.5, 16 / 9], [5, 16 / 9], [5.5, 16 / 9], [6, 16 / 9], [1, 9 / 19.5], [4, 9 / 19.5], [6, 9 / 19.5]];
const dia = S.HOY;
const poses = LISTA.map(([s, aspecto]) => {
  const { p: a, m: b } = pose(s);
  const min = S.minutoDe(s, dia), fe = S.instante(dia, min), so = S.sol(fe), lu = S.luna(fe);
  const foto2 = s === 2;
  const H_ = 900, W_ = H_ * aspecto, e = encaje(s, W_, H_, aspecto < .8 ? 62 : 50, foto, null);
  return {
    s, aspecto, pos: a.toArray(), mira: b.toArray(), fov: foto2 ? foto.fov : e.fovV, centro: [e.px / W_, e.py / H_], alabeo: foto2 ? foto.alabeo_grados || 0 : 0,
    hora: S.hhmm(min), dia: S.textoDia(dia), sol: so, luna: lu, luz: luz(so.alt), foto: fundidoFoto(s),
    nombre: `s${s.toFixed(2)}-${aspecto < 1 ? 'vertical' : Math.abs(aspecto - 1.6) < .01 ? '1440' : 'apaisada'}.png`,
  };
});
fs.writeFileSync(path.join(salida, 'poses.json'), JSON.stringify({ casa: { cota: meta.casa.cota, convergencia: meta.casa.convergencia, ...CASA }, foto: { fuente: fotoReal ? 'data/casa-foto.json' : 'data/casa-foto-provisional.json', ...foto }, poses }, null, 1));
console.log(`\nposes de la vista previa: ref/raw/mundo-previa/poses.json (${poses.length})`);
console.log(`\n${bien} bien · ${fallos} mal${avisos ? ` · ${avisos} avisos` : ''}`);
process.exit(fallos ? 1 : 0);
