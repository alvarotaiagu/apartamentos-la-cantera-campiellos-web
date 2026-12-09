/* ------------------------------------------------------------------
   Campiellos y los pueblos del valle, del Catastro (INSPIRE, wfsBU): cada
   parte de edificio es un volumen con su huella real, sus plantas (2,85 m
   cada una) y un tejado a dos aguas. El color del tejado está medido en la
   ortofoto (teja, pizarra o chapa).
   - La hilera de La Cantera (meta.hilera, la de la casa): los vecinos llevan
     el tejado en el eje y la línea de la cumbrera de la casa, así que el
     tejado sigue de casa en casa, sin hastiales sueltos.
   - Cerca de la casa (150 m; 90 en el móvil), acabado: piedra, revoco blanco
     o amarillo, o tablas; alero volado con la madera por debajo; teja árabe
     con su dibujo; ventanas y una puerta en los muros que dan a la calle
     (genéricas: no están medidas), y de noche algunas encendidas.
   - Los vecinos que salen en las fotos (data/mundo-vecinos.json → E.f):
     su acabado, su balcón corrido de madera y su porche.
   - El hórreo de enfrente (meta.horreos): cuatro pegollos con su muela, las
     trabes, la caja de tablas y el tejado de teja a cuatro aguas.
   Datos: img/terreno/terreno.json → edificios[] = { a: huella [[x,z]…],
   y: base, h: alero sobre la base, c: color del tejado, t: tipo, e: ángulo
   de la cumbrera (rad, en x/z), p: pendiente, n: plantas, hilera?, f? }.
   La casa de La Cantera no está aquí (la pone casa.js).
   En invierno, nieve en los faldones (uniforme uNieve).
   ------------------------------------------------------------------ */
const MUROS_LEJOS = ['#a89a86', '#8f877c', '#b7aa92', '#d9d2c2', '#9b8a74', '#e4dfd4'];
const ACABADOS = ['piedra', 'revoco', 'amarillo', 'madera'];
const PLANTA = 2.85;

function azar(s) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** recorta un polígono [[u,v]…] por el semiplano lado·(v − v0) ≥ 0 (Sutherland–Hodgman); marca los puntos del corte */
function recorta(P, v0, lado) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], da = lado * (a[1] - v0), db = lado * (b[1] - v0);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); out.push([a[0] + (b[0] - a[0]) * f, v0, true]); }
  }
  return out;
}

export function dentro(x, z, pol) {
  let c = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, zi] = pol[i], [xj, zj] = pol[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** normal de un triángulo hacia arriba (para que el faldón dé la cara al cielo) */
const arriba = pts => { const ux = pts[1][0] - pts[0][0], uz = pts[1][2] - pts[0][2], wx = pts[2][0] - pts[0][0], wz = pts[2][2] - pts[0][2]; if (uz * wx - ux * wz < 0) pts.reverse(); return pts; };

/* ---------- texturas (canvas, en el navegador; en Node, sin ellas) ---------- */
function lienzo(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}
function texturas(THREE) {
  const T = {};
  const hecha = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // 256 px = 2 m
  let c = lienzo(256, 256);
  if (!c) return null;
  let x = c.getContext('2d'), r = azar(41);
  // mampostería gris y ocre con llagas claras (la de la hilera)
  x.fillStyle = '#cfc8b8'; x.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256;) {
    const h = 16 + r() * 16;
    for (let u = -r() * 30; u < 256;) {
      const w = 20 + r() * 34, l = 118 + r() * 46, tono = r();
      const c0 = tono < .45 ? [l, l - 2, l - 8] : tono < .8 ? [l + 24, l + 8, l - 22] : [l - 12, l - 12, l - 10];
      x.fillStyle = `rgb(${c0.map(v => Math.round(Math.max(40, Math.min(225, v)))).join(',')})`;
      x.beginPath(); x.roundRect(u + 1.8, y + 1.8, w - 3.6, h - 3.6, 5); x.fill();
      u += w;
    }
    y += h;
  }
  T.piedra = hecha(c);
  // revoco: blanco roto y amarillo, con algo de grano (la textura se repite cada 2 m)
  for (const [k, base] of [['revoco', [233, 228, 216]], ['amarillo', [222, 190, 102]]]) {
    c = lienzo(128, 128); x = c.getContext('2d'); r = azar(k.length * 7);
    x.fillStyle = `rgb(${base.join(',')})`; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { const d = (r() - .5) * 18; x.fillStyle = `rgba(${base.map(v => Math.round(v + d)).join(',')},.5)`; x.fillRect(r() * 128, r() * 128, 2 + r() * 3, 2 + r() * 3); }
    T[k] = hecha(c);
  }
  // tablas de madera en vertical (miel oscura, como las galerías de la hilera)
  c = lienzo(128, 128); x = c.getContext('2d'); r = azar(5);
  for (let u = 0; u < 128; u += 10) {
    const l = 92 + r() * 22; x.fillStyle = `rgb(${Math.round(l * 1.18)},${Math.round(l * .82)},${Math.round(l * .52)})`; x.fillRect(u, 0, 10, 128);
    x.fillStyle = 'rgba(30,18,10,.55)'; x.fillRect(u + 9, 0, 1, 128);
  }
  T.madera = hecha(c);
  // teja árabe: canales de 25 cm (8 por textura) con su sombra curva y piezas de 40 cm al tresbolillo; en gris
  // claro (la multiplica el color medido en la ortofoto)
  c = lienzo(256, 256); x = c.getContext('2d'); r = azar(9);
  for (let k = 0; k < 8; k++) {
    const u0 = k * 32, des = (k % 2) * 25, canal = k % 2 === 0;
    const g = x.createLinearGradient(u0, 0, u0 + 32, 0);
    g.addColorStop(0, canal ? '#8a8a8a' : '#c9c9c9'); g.addColorStop(.5, canal ? '#d8d8d8' : '#f2f2f2'); g.addColorStop(1, canal ? '#8a8a8a' : '#a9a9a9');
    x.fillStyle = g; x.fillRect(u0, 0, 32, 256);
    for (let y = -des; y < 256; y += 51) {
      x.fillStyle = 'rgba(40,25,20,.35)'; x.fillRect(u0 + 1, y, 30, 3);
      const t = .88 + r() * .2, b = t > 1 ? 255 : 0; x.fillStyle = `rgba(${b},${b},${b},${Math.abs(t - 1) * .9})`; x.fillRect(u0, y + 3, 32, 48);
    }
  }
  T.teja = hecha(c);
  // baranda de balaustres (madera), con transparencia: 256 px = 2 m de largo, 64 px = 1 m de alto
  c = lienzo(256, 64); x = c.getContext('2d');
  x.fillStyle = '#5a3d27';
  x.fillRect(0, 0, 256, 7); x.fillRect(0, 56, 256, 8);
  for (let u = 3; u < 256; u += 16) { x.fillRect(u, 7, 6, 49); x.fillRect(u - 1, 26, 8, 6); }
  T.baranda = hecha(c);
  T.baranda.wrapT = THREE.ClampToEdgeWrapping;
  return T;
}

export function crearPueblo(THREE, { meta, movil, alturaEn = null }) {
  const lista = meta.edificios || [];
  const HIL = meta.hilera;
  const r = azar(1880);
  const CERCA_FINO = movil ? 90 : 150;
  const lejosMax = movil ? 4500 : 1e9;
  const T = texturas(THREE);
  const suelo = alturaEn || (() => 0);
  // geometrías sencillas: [0] cerca de la casa (da sombra), [1] el resto
  const pos = [[], []], col = [[], []], tPos = [[], []], tCol = [[], []];
  // las de acabado (cerca): por material
  const fino = {}; for (const k of ACABADOS) fino[k] = { pos: [], uv: [], col: [] };
  const finoT = { pos: [], uv: [], col: [] };
  const ventanas = { marco: [], vidrio: [], luz: [] }, puertas = [], balcones = { losa: [], baranda: [], poste: [] };
  const c = new THREE.Color(), cm = new THREE.Color();
  let n = 0, tri = 0, nFino = 0;

  // los polígonos de alrededor (para saber qué muro es medianera: el que toca a otro edificio o a la casa)
  const conCentro = lista.map(E => ({ E, c: E.a.reduce((s, p) => [s[0] + p[0] / E.a.length, s[1] + p[1] / E.a.length], [0, 0]) }));
  const vecinos = conCentro.filter(o => Math.hypot(...o.c) < CERCA_FINO + 60);
  const huella = meta.casa && meta.casa.huella;
  const medianera = (x, z, propio) => (huella && dentro(x, z, huella)) || vecinos.some(o => o.E !== propio && Math.abs(o.c[0] - x) < 25 && Math.abs(o.c[1] - z) < 25 && dentro(x, z, o.E.a));

  const quad = (dst, a, b, y0a, y0b, y1a, y1b, u1, t) => {
    // un muro de a a b, de y0 a y1 (cada extremo con su altura), uv en metros / 2
    const [ax, az] = a, [bx, bz] = b;
    dst.pos.push(ax, y0a, az, bx, y0b, bz, bx, y1b, bz, ax, y0a, az, bx, y1b, bz, ax, y1a, az);
    dst.uv.push(0, y0a / 2, u1, y0b / 2, u1, y1b / 2, 0, y0a / 2, u1, y1b / 2, 0, y1a / 2);
    for (let j = 0; j < 6; j++) dst.col.push(t, t, t);
    tri += 2;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eY = new THREE.Vector3(0, 1, 0);
  const pon = (dst, x, y, z, ang, sx, sy, sz) => { q.setFromAxisAngle(eY, ang); m4.compose(v3.set(x, y, z), q, s3.set(sx, sy, sz)); dst.push(m4.clone()); };

  for (const { E, c: [cx, cz] } of conCentro) {
    const d = Math.hypot(cx, cz);
    if (d > lejosMax) continue;
    const k = d < 260 ? 0 : 1;
    const conAcabado = d < CERCA_FINO;
    n++;
    // marco de la cumbrera: u a lo largo, v de través. En la hilera, el de la casa (absoluto); si no, el suyo
    const enHilera = !!(E.hilera && HIL);
    const ang = enHilera ? HIL.e : E.e, ca = Math.cos(ang), sa = Math.sin(ang);
    const ox = enHilera ? 0 : cx, oz = enHilera ? 0 : cz;
    let P = E.a.map(([x, z]) => [(x - ox) * ca + (z - oz) * sa, -(x - ox) * sa + (z - oz) * ca]);
    let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) P = P.reverse();
    const vs = P.map(p => p[1]), us = P.map(p => p[0]);
    const v0 = enHilera ? HIL.v0 : (Math.min(...vs) + Math.max(...vs)) / 2;
    const hw = enHilera ? HIL.hw : (Math.max(...vs) - Math.min(...vs)) / 2;
    const uMin = Math.min(...us), uMax = Math.max(...us), u0c = (uMin + uMax) / 2;
    // E.y es la base (relativa a la cota de la casa) y E.h el alero sobre esa base: sin sumar E.y, los edificios del
    // fondo del valle salían como torres. La cumbrera sube como mucho 4,5 m sobre el alero (naves anchas, más tendidas)
    const pend = Math.min(E.p, 4.5 / Math.max(hw, .1));
    const alero = E.y + E.h;
    const alto = v => alero + pend * Math.max(0, hw - Math.abs(v - v0));
    const altoT = v => alero + pend * (hw - Math.abs(v - v0));          // el faldón, también en el vuelo (baja del alero)
    const aMundo = (u, v) => [ox + u * ca - v * sa, oz + u * sa + v * ca];
    const base = E.y - .6;
    const f = E.f || {};
    let acab = null;
    if (conAcabado) {
      const h = r();
      acab = { bajo: f.bajo || (h < .55 ? 'piedra' : h < .85 ? 'revoco' : h < .93 ? 'amarillo' : 'piedra') };
      acab.alto = f.alto || (acab.bajo === 'piedra' && r() < .35 ? 'revoco' : acab.bajo);
      for (const k of ['bajo', 'alto']) if (!ACABADOS.includes(acab[k])) acab[k] = /amarill/.test(acab[k]) ? 'amarillo' : 'revoco';
      nFino++;
    }
    const muro = c.set(MUROS_LEJOS[Math.floor(r() * MUROS_LEJOS.length)]).offsetHSL(0, 0, (r() - .5) * .06);
    const tinte = .94 + r() * .08;
    const teja = cm.set(E.c);
    const corte = E.y + .4 + .3 + PLANTA;             // de la planta baja a la primera (cambio de acabado)
    for (const lado of [1, -1]) {
      const H = recorta(P, v0, lado);
      if (H.length < 3) continue;
      // ---- muros: cada arista que no sea la propia cumbrera ----
      for (let i = 0; i < H.length; i++) {
        const a = H[i], b = H[(i + 1) % H.length];
        if (a[2] && b[2]) continue;
        const A = aMundo(a[0], a[1]), B = aMundo(b[0], b[1]);
        const ya = alto(a[1]), yb = alto(b[1]);
        if (acab) {
          const u1 = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2;
          if (acab.alto !== acab.bajo && Math.min(ya, yb) > corte + .3) {
            quad(fino[acab.bajo], A, B, base, base, corte, corte, u1, tinte);
            quad(fino[acab.alto], A, B, corte, corte, ya, yb, u1, tinte);
          } else quad(fino[acab.bajo], A, B, base, base, ya, yb, u1, tinte);
        } else {
          pos[k].push(A[0], base, A[1], B[0], base, B[1], B[0], yb, B[1], A[0], base, A[1], B[0], yb, B[1], A[0], ya, A[1]);
          for (let j = 0; j < 6; j++) col[k].push(muro.r, muro.g, muro.b);
          tri += 2;
        }
      }
      // ---- faldón: con su vuelo si el edificio cabe en el ancho del tejado (en la hilera, solo delante y detrás) ----
      const ext = Math.max(...H.map(p => Math.abs(p[1] - v0)));
      const vuelo = acab ? (f.alero ?? .55) : 0;
      const conVuelo = vuelo > 0 && ext <= hw + .3;
      const kv = conVuelo ? (ext + vuelo) / Math.max(ext, .1) : 1;
      const ku = conVuelo && !enHilera ? (uMax - uMin + 2 * vuelo) / Math.max(.1, uMax - uMin) : 1;
      const Hv = H.map(p => [u0c + (p[0] - u0c) * ku, p[2] ? v0 : v0 + (p[1] - v0) * kv]);
      const altura = conVuelo ? altoT : alto;
      const idx = THREE.ShapeUtils.triangulateShape(Hv.map(p => new THREE.Vector2(p[0], p[1])), []);
      const kp = Math.sqrt(1 + pend * pend);
      for (const t of idx) {
        const pts = arriba(t.map(i => { const [x, z] = aMundo(Hv[i][0], Hv[i][1]); return [x, altura(Hv[i][1]) + .02, z, Hv[i][0], Math.abs(Hv[i][1] - v0)]; }));
        for (const p of pts) {
          const o = (r() - .5) * .03;
          if (acab) { finoT.pos.push(p[0], p[1], p[2]); finoT.uv.push(p[3] / 2, p[4] * kp / 2); finoT.col.push(teja.r * 1.12 + o, teja.g * 1.12 + o, teja.b * 1.12 + o); }
          else { tPos[k].push(p[0], p[1], p[2]); tCol[k].push(teja.r + o, teja.g + o, teja.b + o); }
        }
        tri++;
      }
    }
    if (!acab) continue;

    // ---- ventanas, puerta y balcón en los muros de fuera (los que no tocan a otro edificio) ----
    const pol = E.a;
    let mejorBalcon = null;
    for (let i = 0; i < pol.length; i++) {
      const A = pol[i], B = pol[(i + 1) % pol.length];
      const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
      if (L < 1.8) continue;               // (los balcones caben desde 1,8 m: el frente del vecino del NE va en trozos)
      let nx = dz / L, nz = -dx / L;
      const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
      if (dentro(mx + nx * .05, mz + nz * .05, pol)) { nx = -nx; nz = -nz; }
      if (medianera(mx + nx * .45, mz + nz * .45, E)) continue;
      const rumboN = (Math.atan2(nx, -nz) * 180 / Math.PI + 360) % 360;
      if (f.balcon) { const dif = Math.abs(((rumboN - f.balcon.cara) + 540) % 360 - 180); if (dif < 50 && (!mejorBalcon || L > mejorBalcon.L)) mejorBalcon = { A, B, L, nx, nz }; }
      if (L < 2.2) continue;
      // en la hilera, los huecos solo delante (SE) y detrás (NO), no en los hastiales
      if (enHilera && Math.abs(nx * Math.sin(HIL.e) - nz * Math.cos(HIL.e)) < .7) continue;
      const giro = Math.atan2(nx, nz);
      const y0 = Math.max(suelo(mx, mz), E.y + .4);
      const m = Math.max(1, Math.floor((L - 1.0) / 2.5));
      for (let p = 0; p < E.n; p++) {
        const sill = y0 + .3 + PLANTA * p + (p === 0 ? .95 : .85);
        if (sill + 1.15 > alero - .25) break;
        for (let j = 0; j < m; j++) {
          const t = (j + .5) / m, x = A[0] + dx * t + nx * .03, z = A[1] + dz * t + nz * .03;
          // la planta baja: la puerta en el hueco del medio (muros de más de 4 m con huecos impares)
          if (p === 0 && j === Math.floor(m / 2) && L > 4 && m % 2 === 1) { puertas.push([x, y0 + 1.05, z, giro]); continue; }
          const w = .9, h = 1.15, yc = sill + h / 2;
          pon(ventanas.marco, x, yc, z, giro, w + .16, h + .16, 1);
          pon(r() < .28 ? ventanas.luz : ventanas.vidrio, x + nx * .012, yc, z + nz * .012, giro, w, h, 1);
        }
      }
    }
    if (mejorBalcon) {
      const { A, B, L, nx, nz } = mejorBalcon, fo = f.balcon.fondo || .9, al = f.balcon.alto || 1;
      const giro = Math.atan2(nx, nz), y1 = E.y + .4 + .3 + PLANTA * (f.balcon.planta || 1);
      const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, Lb = L - .2, ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
      pon(balcones.losa, mx + nx * fo / 2, y1 - .07, mz + nz * fo / 2, giro, Lb, .14, fo);
      pon(balcones.baranda, mx + nx * fo, y1 + al / 2, mz + nz * fo, giro, Lb, al, 1);
      for (const s of [-1, 1]) {
        const ex = mx + ux * s * Lb / 2, ez = mz + uz * s * Lb / 2;
        pon(balcones.baranda, ex + nx * fo / 2, y1 + al / 2, ez + nz * fo / 2, giro + Math.PI / 2, fo, al, 1);
        if (f.porche) { const ys = Math.min(suelo(ex + nx * fo, ez + nz * fo), y1 - 2); pon(balcones.poste, ex + nx * (fo - .1), (ys + y1) / 2, ez + nz * (fo - .1), giro, .14, y1 - ys, .14); }
      }
      pon(balcones.poste, mx + nx * fo, y1 + al + .03, mz + nz * fo, giro, Lb + .1, .07, .1);   // el pasamanos
    }
  }

  // ---------- el hórreo ----------
  const horreo = { piedra: [], madera: [], trabe: [], tejado: { pos: [], uv: [], col: [] } };
  for (const Hr of meta.horreos || []) {
    const [cx, cz] = Hr.a.reduce((s, p) => [s[0] + p[0] / Hr.a.length, s[1] + p[1] / Hr.a.length], [0, 0]);
    const ca = Math.cos(Hr.e), sa = Math.sin(Hr.e);
    const P = Hr.a.map(([x, z]) => [(x - cx) * ca + (z - cz) * sa, -(x - cx) * sa + (z - cz) * ca]);
    const hu = (Math.max(...P.map(p => p[0])) - Math.min(...P.map(p => p[0]))) / 2, hv = (Math.max(...P.map(p => p[1])) - Math.min(...P.map(p => p[1]))) / 2;
    const vu = Hr.vuelo ?? .7, bu = hu - vu, bv = hv - vu;              // la caja: la planta del Catastro menos el vuelo
    const aM = (u, v) => [cx + u * ca - v * sa, cz + u * sa + v * ca];
    const giro = -Hr.e;
    // la cabeza de los pegollos va a nivel: el más alto sobre el suelo más alto (en cuesta, el de abajo es más largo)
    const pg = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => aM(su * (bu - .35), sv * (bv - .35)));
    const ys = pg.map(([x, z]) => suelo(x, z));
    const yTop = Math.max(...ys) + Hr.pegollo;
    pg.forEach(([x, z], i) => {
      const h = yTop - ys[i] + .15;
      pon(horreo.piedra, x, ys[i] - .15 + h / 2, z, giro, .42, h, .42);             // pegollo
      pon(horreo.piedra, x, yTop + Hr.muela / 2, z, giro, .8, Hr.muela, .8);        // muela
    });
    const y1 = yTop + Hr.muela;
    for (const [su, sv, lu, lv] of [[0, -1, 2 * bu + .3, .3], [0, 1, 2 * bu + .3, .3], [-1, 0, .3, 2 * bv + .3], [1, 0, .3, 2 * bv + .3]]) {
      const [x, z] = aM(su * bu, sv * bv);
      pon(horreo.trabe, x, y1 + Hr.trabes / 2, z, giro, lu, Hr.trabes, lv);         // trabes
    }
    const yc = y1 + Hr.trabes;
    pon(horreo.madera, cx, yc + Hr.caja / 2, cz, giro, 2 * bu, Hr.caja, 2 * bv);    // la caja de tablas
    // tejado a cuatro aguas: del alero (con el vuelo, más bajo que la cabeza de la caja) a la punta
    const ye = yc + Hr.caja + .05, yp = ye + Hr.pendiente * Math.min(hu, hv), yA = ye - Hr.pendiente * vu * .9;
    const esq = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]];
    const ar = new THREE.Color(Hr.c).multiplyScalar(1.1);
    const [px, pz] = aM(0, 0);
    for (let i = 0; i < 4; i++) {
      const a = esq[i], b = esq[(i + 1) % 4];
      const [ax, az] = aM(a[0], a[1]), [bx, bz] = aM(b[0], b[1]), L = Math.hypot(bx - ax, bz - az), sl = Math.hypot(Math.min(hu, hv), yp - yA);
      const pts = arriba([[ax, yA, az, 0, 0], [px, yp, pz, L / 4, sl / 2], [bx, yA, bz, L / 2, 0]]);
      for (const p of pts) { horreo.tejado.pos.push(p[0], p[1], p[2]); horreo.tejado.uv.push(p[3], p[4]); horreo.tejado.col.push(ar.r, ar.g, ar.b); }
      tri++;
    }
  }

  // ---------- materiales y mallas ----------
  const uNieve = { value: 0 };
  let matLuz = null;
  const conNieve = (mat, clave, madera = false) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uNieve = uNieve;
      sh.vertexShader = 'varying float vArriba;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vArriba = (modelMatrix * vec4(normal, 0.0)).y;');
      sh.fragmentShader = 'uniform float uNieve;\nvarying float vArriba;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
  ${madera ? 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(.25, .17, .11);' : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .95, .98), uNieve * smoothstep(.55, .8, abs(vArriba)) * (gl_FrontFacing ? 1.0 : 0.0));`);
    };
    mat.customProgramCacheKey = () => 'pueblo-' + clave;
    return mat;
  };
  const matMuro = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide });
  const matTejado = conNieve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), 'tejado');
  const grupo = new THREE.Group();
  grupo.name = 'pueblos-catastro';
  const malla = (p, cc, mat, sombra, uv) => {
    if (!p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    // Color.set('#hex') ya los dejó en lineal
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = sombra; m.receiveShadow = sombra;
    grupo.add(m);
    return m;
  };
  for (const k of [0, 1]) { malla(pos[k], col[k], matMuro, k === 0); malla(tPos[k], tCol[k], matTejado, k === 0); }
  const caja = new THREE.BoxGeometry(1, 1, 1);
  const tx = k => (T ? T[k] : null);   // sin canvas (pruebas en Node) las mismas mallas, sin textura
  {
    for (const k of ACABADOS) malla(fino[k].pos, fino[k].col, new THREE.MeshStandardMaterial({ map: tx(k), vertexColors: true, roughness: k === 'madera' ? .8 : .95, side: THREE.DoubleSide }), true, fino[k].uv);
    const mT = conNieve(new THREE.MeshStandardMaterial({ map: tx('teja'), vertexColors: true, roughness: .78, side: THREE.DoubleSide }), 'teja', true);
    malla(finoT.pos, finoT.col, mT, true, finoT.uv);
    malla(horreo.tejado.pos, horreo.tejado.col, mT, true, horreo.tejado.uv);
    // huecos y madera: instancias
    const plano = new THREE.PlaneGeometry(1, 1);
    const inst = (geo, mat, L, sombra = false) => {
      if (!L.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach((M, i) => im.setMatrixAt(i, M));
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
      im.castShadow = sombra; im.receiveShadow = true;
      grupo.add(im);
      return im;
    };
    // las láminas y las cajas con textura la repiten por metros: la escala de la instancia va a las uv
    const porMetros = (mat, clave, k = 2) => {
      mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv *= vec2(length(instanceMatrix[0].xyz), ${clave === 'baranda' ? '1.0' : 'length(instanceMatrix[1].xyz)'}) / ${k.toFixed(1)};`); };
      mat.customProgramCacheKey = () => 'pueblo-' + clave;
      return mat;
    };
    const madera = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: .75 });
    const maderaOsc = new THREE.MeshStandardMaterial({ color: '#4a3323', roughness: .8 });
    const vidrio = new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: .25, metalness: .2 });
    matLuz = new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: .3, emissive: '#ffb25e', emissiveIntensity: 0 });
    inst(plano, madera, ventanas.marco);
    inst(plano, vidrio, ventanas.vidrio);
    inst(plano, matLuz, ventanas.luz);
    inst(plano, maderaOsc, puertas.map(([x, y, z, g]) => { q.setFromAxisAngle(eY, g); return m4.compose(v3.set(x, y, z), q, s3.set(1.0, 2.1, 1)).clone(); }));
    inst(caja, madera, balcones.losa, true);
    inst(caja, madera, balcones.poste, true);
    inst(plano, porMetros(new THREE.MeshStandardMaterial({ map: tx('baranda'), alphaTest: .5, roughness: .8, side: THREE.DoubleSide }), 'baranda'), balcones.baranda, true);
    // el hórreo
    const H0 = (meta.horreos || [])[0] || {};
    inst(caja, new THREE.MeshStandardMaterial({ color: H0.piedra || '#9d978b', roughness: .95 }), horreo.piedra, true);
    inst(caja, new THREE.MeshStandardMaterial({ color: '#3f2f22', roughness: .85 }), horreo.trabe, true);
    inst(caja, porMetros(new THREE.MeshStandardMaterial({ map: tx('madera'), color: '#9a8f88', roughness: .85 }), 'horreo', 1.3), horreo.madera, true);
  }
  return {
    grupo,
    estacion(est) { uNieve.value = est === 'invierno' ? 1 : 0; },
    /** noche 0–1: enciende algunas ventanas de los vecinos (siempre las mismas) */
    poner({ noche = 0 } = {}) { if (matLuz) matLuz.emissiveIntensity = Math.max(0, noche - .25) * 1.6; },
    cuenta: { edificios: n, conAcabado: nFino, triangulos: tri, ventanas: ventanas.marco.length, puertas: puertas.length, balcones: balcones.losa.length, horreos: (meta.horreos || []).length },
    horreo,
  };
}
