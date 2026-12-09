/* ------------------------------------------------------------------
   La casa de La Cantera (Campiellos), pieza a pieza. Sin Three.js: genera
   la lista de piezas (las piedras de verdad de la fachada SE, las galerías
   de madera como carpintería, puertas partidas, ventanas, viga, alero con
   sus canecillos, chimeneas, trasera y medianeras deducidas) y la malla del
   tejado de teja árabe, para que el 3D la levante y el plan B dibuje la
   fachada SE con lo mismo.

   TODO lo medible sale de data/casa.json y data/casa-piedras.json (vía
   ./casa/datos.js, que genera scripts/casa-piedras.py). Con fotos nuevas se
   cambian esos datos y las texturas, no este código.

   Coordenadas LOCALES: x = u, por el muro SE desde la esquina SO (hacia el
   NE); y arriba desde el suelo al pie de la fachada SE; z = f, hacia fuera
   del muro SE (la trasera está en z ≈ −8,9…−9,7). crearCasa (casa.js) las
   pasa al marco de data/casa-huella.json con MEDIDAS.marco.
   Cada pieza: {k, p, s, r, c, t, cara, uv, f2}
     k  material · p centro · s tamaño · r [rx, ry, rz] (orden YXZ de Three) · c color 0xRRGGBB
     t  cuándo se coloca (0–1) · uv [u0, v0, u1, v1] en la textura de la fachada (cara +z)
     f2 [u0, y0, u1, y1] en el alzado SE (plan B)
   ------------------------------------------------------------------ */
import { CASA, PIEDRAS } from './casa/datos.js';

function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex = h => parseInt(String(h).slice(1), 16);
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const F = CASA.fachadaSE, AL = CASA.alturas.alero, COL = CASA.colores, CAM = CASA.camara, PL = CASA.planta;
const L = PL.largo, MURO = PL.muro, V = AL.vuelo, VH = AL.vueloHastialSO, PEN = AL.pendiente.valor, FR = AL.cumbreraF.valor;
const [CSE, CSO, CNO, CNE] = PL.contorno;            // esquinas en local (u, f): SE-NE, SE-SO, NO-SO, NO-NE
const OLA = .085;                                      // alto de la cobija sobre la canal
const lin = (a, b, t) => a + (b - a) * t;
/** canto de la teja del alero de delante (sube hacia el NE) */
const tejaE = u => lin(AL.tejaCanto[0], AL.tejaCanto[1], u / L);
/** tope del muro de delante (donde apoyan los canecillos) */
const muroE = u => lin(AL.muroTope[0], AL.muroTope[1], cl(u / L, 0, 1));
/** fondo de la canal en (u, f): faldón de delante hasta la cumbrera (f = FR) y el de atrás después */
const planoTejado = (u, f) => {
  if (f >= FR) return tejaE(u) - OLA + PEN * (V - f);
  return tejaE(u) - OLA + PEN * (V - FR) - PEN * (FR - f);
};
/** f del muro de atrás en cada u, y u de la medianera NE en cada f (la planta no es rectangular) */
const fTrasera = u => lin(CNO[1], CNE[1], (u - CNO[0]) / (CNE[0] - CNO[0]));
const uNE = f => lin(CSE[0], CNE[0], f / CNE[1]);

export const MEDIDAS = {
  marco: CASA.marco,
  largo: L, fondo: -CNE[1],
  alero: tejaE(0), aleroNE: tejaE(L),
  cumbre: planoTejado(0, FR) + OLA, cumbreNE: planoTejado(L, FR) + OLA, cumbreraF: FR, pendiente: PEN,
  chimeneas: CASA.chimeneas.map(c => [c.u, c.tope, c.f]),
  centro: [L / 2, 3.2, -4.6],
  muroE, planoTejado, fTrasera,
  /** para Mundo: el tejado de los vecinos debe seguir este mismo plano en las medianeras (u = 0 y u = L) */
  tejadoEnMedianeras: { SO: { alero: tejaE(0), cumbre: planoTejado(0, FR) + OLA }, NE: { alero: tejaE(L), cumbre: planoTejado(L, FR) + OLA } },
};

// ---------- textura de la fachada: (u, y) de la LÁMINA → uv; lo metido o volado se proyecta desde la cámara ----------
const TEX = PIEDRAS.textura;
const lam = (u, y, f) => { const k = CAM.d / (CAM.d - f); return [CAM.u + (u - CAM.u) * k, CAM.y + (y - CAM.y) * k]; };
const uvT = ([u, y]) => [(u - TEX.u0) / (TEX.u1 - TEX.u0), (y - TEX.y0) / (TEX.y1 - TEX.y0)];
/** uv de la cara de fuera de una pieza (rectángulo real u0..u1 × y0..y1 a f) */
const uvF = (u0, y0, u1, y1, f = 0) => [...uvT(lam(u0, y0, f)), ...uvT(lam(u1, y1, f))];

// rectángulo menos huecos → rectángulos
function menos(r, huecos) {
  let out = [r];
  for (const h of huecos) {
    const sig = [];
    for (const [a, b, c, d] of out) {
      if (h[0] >= c || h[2] <= a || h[1] >= d || h[3] <= b) { sig.push([a, b, c, d]); continue; }
      if (h[1] > b) sig.push([a, b, c, h[1]]);
      if (h[3] < d) sig.push([a, h[3], c, d]);
      const y0 = Math.max(b, h[1]), y1 = Math.min(d, h[3]);
      if (h[0] > a) sig.push([a, y0, h[0], y1]);
      if (h[2] < c) sig.push([h[2], y0, c, y1]);
    }
    out = sig.filter(([a, b, c, d]) => c - a > .005 && d - b > .005);
  }
  return out;
}
const tObra = y => .08 + .5 * cl(y / 6.2, 0, 1);

/** relieveDeducido: false en móvil y ?ligera (los paños deducidos sin piedras en relieve) */
export function modelo(semilla = 134, { relieveDeducido = true, muestrasTeja = 6 } = {}) {
  const r = azar(semilla);
  const piezas = [], luces = [];
  const pon = (k, p, s, t, x = {}) => piezas.push({ k, p, s, r: x.r || [0, 0], c: x.c ?? null, t: cl(t, 0, 1), cara: x.cara || null, uv: x.uv || null, f2: x.f2 || null });
  const MORT = hex(PIEDRAS.medidas.mortero), PAL = PIEDRAS.paleta.map(hex);
  /** caja con la cara de fuera en f y `fondo` hacia dentro; la foto (proyectada) en esa cara */
  const caraF = (k, u0, y0, u1, y1, f, fondo, t, c, x = {}) =>
    pon(k, [(u0 + u1) / 2, (y0 + y1) / 2, f - fondo / 2], [u1 - u0, y1 - y0, fondo], t, { c, cara: 'S', uv: uvF(u0, y0, u1, y1, f), f2: [u0, y0, u1, y1], ...x });

  // ---------- fachada SE: las piedras de verdad ----------
  for (const [u0, y0, u1, y1, rel, col] of PIEDRAS.piedras) {
    const yc = (y0 + y1) / 2;
    pon('sillar', [(u0 + u1) / 2, yc, (rel - .03) / 2], [u1 - u0 - .004, y1 - y0 - .004, rel + .03], tObra(yc) + r() * .025,
      { c: hex(col), cara: 'S', uv: uvF(u0, y0, u1, y1), f2: [u0, y0, u1, y1] });
  }
  // el muro (el mortero de la foto), con los huecos abiertos; abajo, el cimiento
  const G = F.galerias, T = F.panoTablas, CB = F.cabezal;
  const hs = [...F.huecos.map(h => [h.u0, h.y0, h.u1, h.y1]), ...G.map(g => [g.abertura[0], F.repisa.y1, g.abertura[1], CB.y0]), [T.u0, T.y0, T.u1, T.y1], [CB.u0, CB.y0, CB.u1, CB.y1]];
  for (let i = 0; i < 8; i++) {
    const a = L * i / 8, b = L * (i + 1) / 8;
    for (const [u0, y0, u1, y1] of menos([a, 0, b, muroE((a + b) / 2)], hs))
      pon('llaga', [(u0 + u1) / 2, (y0 + y1) / 2, -MURO / 2], [u1 - u0, y1 - y0, MURO], tObra(y0) - .02, { c: MORT, cara: 'S', uv: uvF(u0, y0, u1, y1), f2: [u0, y0, u1, y1] });
  }
  pon('piedra', [L / 2, -.25, -MURO / 2 + .02], [L, .5, MURO + .04], .02, { c: PAL[6] ?? 0x5c5b59 });

  // ---------- planta baja: puertas partidas y ventanas, metidas su mocheta ----------
  for (const h of F.huecos) {
    const f = -h.mocheta;
    if (h.tipo === 'puerta') {
      const pa = h.partida;
      caraF('puerta', h.u0, h.y0, h.u1, pa - .005, f, .05, .9 + r() * .03, hex(COL.puerta));       // hoja de abajo
      caraF('puerta', h.u0, pa + .005, h.u1, h.y1, f, .05, .91 + r() * .03, hex(COL.puerta));      // hoja de arriba
      caraF('maderaFoto', h.u0, h.y1 - .06, h.u1, h.y1, f + .03, .1, .89, hex(COL.marcoVentana));
      for (const u of [h.u0, h.u1 - .06]) caraF('maderaFoto', u, h.y0, u + .06, h.y1, f + .03, .1, .89, hex(COL.marcoVentana));
    } else {
      const C = h.carpinteria, m = C.marco, j = C.junquillo, cm = hex(COL.marcoVentana);
      caraF('vidrio', h.u0, h.y0, h.u1, h.y1, f - .02, .03, .9, hex(COL.cristal));
      luces.push({ p: [(h.u0 + h.u1) / 2, (h.y0 + h.y1) / 2, f], w: h.u1 - h.u0, h: h.y1 - h.y0, id: h.id });
      caraF('maderaFoto', h.u0, h.y0, h.u1, h.y0 + m, f + .02, .08, .88, cm);
      caraF('maderaFoto', h.u0, h.y1 - m, h.u1, h.y1, f + .02, .08, .88, cm);
      for (const u of [h.u0, h.u1 - m]) caraF('maderaFoto', u, h.y0, u + m, h.y1, f + .02, .08, .88, cm);
      caraF('maderaFoto', C.mainel.u - C.mainel.ancho / 2, h.y0, C.mainel.u + C.mainel.ancho / 2, h.y1, f + .02, .08, .885, cm);
      for (const u of C.junquillos_u) caraF('maderaFoto', u - j / 2, h.y0 + m, u + j / 2, h.y1 - m, f + .01, .05, .89, cm);
      for (const y of C.junquillos_y) caraF('maderaFoto', h.u0 + m, y - j / 2, h.u1 - m, y + j / 2, f + .01, .05, .89, cm);
    }
  }
  for (const a of F.alfeizares) caraF('sillar', a.u0, a.y0, a.u1, a.y1, a.vuelo, .3, .3, hex(COL.alfeizar));
  for (const a of F.umbrales) caraF('sillar', a.u0, 0, a.u1, a.y1, a.vuelo, .55, .05, hex(COL.alfeizar));

  // ---------- la viga corrida sobre la planta baja (dintel y tejaroz) ----------
  { const W = F.viga; caraF('maderaFoto', W.u0, W.y0, W.u1, W.y1, W.vuelo, W.fondo, .5, hex(COL.viga)); }
  // faroles negros de pared (cuerpo, tejadillo, remate y brazo)
  for (const fa of F.faroles) {
    const yc = (fa.y0 + fa.y1) / 2, fc = fa.vuelo - .08;
    pon('farol', [fa.u, yc - .02, fc], [.15, fa.y1 - fa.y0 - .12, .15], .93, { c: hex(COL.farol) });
    pon('farol', [fa.u, fa.y1 - .05, fc], [.22, .05, .22], .935, { c: hex(COL.farol) });
    pon('farol', [fa.u, fa.y1, fc], [.08, .07, .08], .935, { c: hex(COL.farol) });
    pon('farol', [fa.u, fa.y1 - .02, fc / 2], [.03, .03, fc + .02], .93, { c: hex(COL.farol) });
    pon('vidrioFarol', [fa.u, yc - .02, fc], [.11, fa.y1 - fa.y0 - .16, .16], .94, { c: 0xe8d9b0 });
    luces.push({ p: [fa.u, yc - .03, fc], w: .3, h: .3, farol: true });
  }
  // placa AT, caja del contador y placa de madera del machón: la foto sobre una caja fina
  caraF('maderaFoto', F.placaAT.u0, F.placaAT.y0, F.placaAT.u1, F.placaAT.y1, .02, .02, .95, hex(COL.AT));
  caraF('maderaFoto', F.contador.u0, F.contador.y0, F.contador.u1, F.contador.y1, .04, .05, .3, hex(COL.contador));
  caraF('maderaFoto', F.placaMadera.u0, F.placaMadera.y0, F.placaMadera.u1, F.placaMadera.y1, .04, .03, .95, hex(COL.viga));

  // ---------- planta alta: las dos galerías como carpintería ----------
  { const Rp = F.repisa; caraF('sillar', Rp.u0, Rp.y0, Rp.u1, Rp.y1, .02, .36, .52, hex(COL.repisa)); }
  for (const g of G) {
    const f = g.f, Fi = g.filas, u0 = g.postes[0] - g.poste / 2, u1 = g.postes.at(-1) + g.poste / 2;
    const yB = Fi.base, yT = Fi.cabezal[1], tG = .6, cg = hex(COL.galeria);
    // el fondo: los cristales con los visillos de la foto (de noche se encienden)
    caraF('vidrio', u0, yB, u1, yT, f - .03, .03, tG + .1, hex(COL.cristal));
    luces.push({ p: [(u0 + u1) / 2, (Fi.baja[0] + Fi.luces[1]) / 2, f], w: u1 - u0, h: Fi.luces[1] - Fi.baja[0], id: g.id, galeria: true });
    const fm = f + .05, ff = f + .02;
    // antepecho de tablas, peinazo bajo la fila baja, travesaño, cabezal y peinazos entre cristales
    caraF('maderaFoto', u0, Fi.antepecho[0], u1, Fi.antepecho[1], fm, .1, tG, hex(COL.antepecho));
    caraF('maderaFoto', u0, Fi.antepecho[1], u1, Fi.baja[0], fm, .09, tG + .01, cg);
    caraF('maderaFoto', u0, Fi.travesano[0], u1, Fi.travesano[1], fm, .1, tG + .02, cg);
    caraF('maderaFoto', u0, Fi.cabezal[0], u1, Fi.cabezal[1], fm, .1, tG + .05, cg);
    for (const [a, b] of [[Fi.travesano[1], Fi.cristal2[0]], [Fi.cristal2[1], Fi.cristal1[0]], [Fi.cristal1[1], Fi.luces[0]]])
      caraF('maderaFoto', u0, a, u1, b, ff, .06, tG + .03, cg);
    // postes (de arriba abajo) y montantes finos
    for (const u of g.postes) caraF('maderaFoto', u - g.poste / 2, yB, u + g.poste / 2, yT, fm + .01, .12, tG - .01, cg);
    for (const u of g.finos) caraF('maderaFoto', u - g.fino / 2, Fi.baja[0], u + g.fino / 2, Fi.cabezal[0], ff, .07, tG + .02, cg);
    // cada columna de cristales lleva arriba dos luces: un junquillo en medio
    const cols = [...g.postes, ...g.finos].sort((a, b) => a - b);
    for (let i = 0; i < cols.length - 1; i++) {
      const mid = (cols[i] + cols[i + 1]) / 2;
      caraF('maderaFoto', mid - .02, Fi.luces[0], mid + .02, Fi.luces[1], ff - .01, .04, tG + .04, cg);
    }
  }
  // paño de tablas entre las galerías (en el plano del muro; de lado se ve su canto, 0,4 m)
  { const n = Math.round((T.y1 - T.y0) / T.tabla);
    for (let i = 0; i < n; i++) {
      const y0 = T.y0 + (T.y1 - T.y0) * i / n, y1 = T.y0 + (T.y1 - T.y0) * (i + 1) / n;
      pon('maderaFoto', [(T.u0 + T.u1) / 2, (y0 + y1) / 2, -.2 + .008 * (i % 2)], [T.u1 - T.u0, y1 - y0 - .006, .4], .62 + i * .002,
        { c: hex(COL.tablas), cara: 'S', uv: uvF(T.u0, y0, T.u1, y1), f2: [T.u0, y0, T.u1, y1] });
    }
  }
  caraF('maderaFoto', CB.u0, CB.y0, CB.u1, CB.y1, .01, .45, .66, hex(COL.cabezal));

  // ---------- alero: canecillos (cada uno), tabica, tablazón y bajantes ----------
  const CN = AL.canecillo, ang = Math.atan(PEN);
  const yCan = (u, f) => planoTejado(u, f) - AL.tabla - .01;      // cara de arriba del canecillo
  for (let u = CN.primero - VH; u <= L - .05; u += CN.paso) {
    const fa = -.45, fb = V - .04, fm = (fa + fb) / 2, largo = (fb - fa) / Math.cos(ang);
    const yc = yCan(u, fm) - CN.alto / 2 / Math.cos(ang);
    pon('canecillo', [u, yc, fm], [CN.ancho, CN.alto, largo], .7 + .1 * (u / L), { r: [ang, 0], c: hex(COL.canecillo), cara: 'S', f2: [u - CN.ancho / 2, yCan(u, fb) - CN.alto, u + CN.ancho / 2, yCan(u, fb)] });
  }
  for (let i = 0; i < 8; i++) {          // tabica: cierra el alero sobre el muro entre canecillos
    const a = L * i / 8, b = L * (i + 1) / 8, u = (a + b) / 2, y0 = muroE(u) - .02, y1 = yCan(u, -.05);
    pon('canecillo', [u, (y0 + y1) / 2, -.1], [b - a, y1 - y0, .06], .69, { c: hex(COL.cabezal) });
  }
  { const f0 = -.5, f1 = V + .02, fm = (f0 + f1) / 2;       // tablazón bajo la teja (se ve desde la calleja)
    for (let i = 0; i < 10; i++) {
      const a = -VH + (L + VH) * i / 10, b = -VH + (L + VH) * (i + 1) / 10, u = (a + b) / 2;
      pon('tablaAlero', [u, planoTejado(u, fm) - AL.tabla / 2 - .005, fm], [b - a + .005, AL.tabla, (f1 - f0) / Math.cos(ang)], .74, { r: [ang, 0], c: hex(COL.tablaAlero) });
    } }
  for (const b of F.bajantes) {          // bajantes de cobre: del canto del alero al muro y abajo
    const [ua, fa] = b.arriba, ya = tejaE(ua) - .25, yb = ya - .5;
    pon('chapa', [b.u, yb / 2, .06], [.075, yb, .075], .8, { c: hex(COL.bajante) });
    const dx = ua - b.u, dz = fa - .06, dy = ya - yb, lg = Math.hypot(dx, dy, dz);
    pon('chapa', [(ua + b.u) / 2, (ya + yb) / 2, (fa + .06) / 2], [.075, lg, .075], .8, { c: hex(COL.bajante), r: [Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz))] });
  }

  // ---------- trasera y medianeras: paños deducidos (mampostería de la propia fachada, repetida) ----------
  // franja limpia de mampostería: planta baja, bajo la ventana vb2
  const FRJ = { u0: 6.6, u1: 9.4, y0: 0.2, y1: 0.98 };
  const bandaH = FRJ.y1 - FRJ.y0, bandaW = FRJ.u1 - FRJ.u0;
  const enFranja = PIEDRAS.piedras.filter(p => p[0] >= FRJ.u0 && p[2] <= FRJ.u1 && p[1] >= FRJ.y0 && p[3] <= FRJ.y1);
  function pano(cara, o, d, largo, techo, y0 = -.5) {
    const ry = Math.atan2(-d[1], d[0]), n = [-d[1], d[0]];
    const enLocal = (s, fuera) => [o[0] + d[0] * s + n[0] * fuera, o[1] + d[1] * s + n[1] * fuera];
    let alto = 0; for (let i = 0; i <= 40; i++) alto = Math.max(alto, techo(largo * i / 40));
    let fila = 0;
    for (let yb = y0; yb < alto - .01; yb += bandaH, fila++) {
      for (let s0 = 0; s0 < largo - .001;) {
        const seg = Math.min(bandaW, largo - s0), off = (fila * 1.13) % Math.max(.01, bandaW - seg + .001);
        const varia = Math.abs(techo(s0) - techo(s0 + seg)) > .02;
        const paso = varia ? .3 : seg;
        for (let a = s0; a < s0 + seg - .001; a += paso) {
          const b = Math.min(s0 + seg, a + paso);
          const top = Math.min(yb + bandaH, Math.max(techo(a), techo(b)));
          if (top - yb < .02) continue;
          const tu0 = FRJ.u0 + off + (a - s0), tu1 = tu0 + (b - a);
          const [x, z] = enLocal((a + b) / 2, -MURO / 2);
          pon('llaga', [x, (yb + top) / 2, z], [b - a, top - yb, MURO], tObra(yb) - .02, { r: [0, ry], c: MORT, cara, uv: uvF(tu0, FRJ.y0, tu1, FRJ.y0 + (top - yb)) });
          if (!relieveDeducido) continue;
          for (const p of enFranja) {
            if (p[0] < tu0 || p[2] > tu1 || p[3] - FRJ.y0 + yb > top) continue;
            const sc = a + (p[0] + p[2]) / 2 - tu0, yc = yb + (p[1] + p[3]) / 2 - FRJ.y0;
            const [x2, z2] = enLocal(sc, (p[4] - .03) / 2);
            pon('sillar', [x2, yc, z2], [p[2] - p[0] - .004, p[3] - p[1] - .004, p[4] + .03], tObra(yc) + r() * .025, { r: [0, ry], c: hex(p[5]), cara, uv: uvF(p[0], p[1], p[2], p[3]) });
          }
        }
        s0 += seg;
      }
    }
  }
  const segm = (A, B) => { const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); return [[dx / l, dz / l], l]; };
  // la trasera acaba bajo su alero; las medianeras llegan hasta el faldón (sin rendija a la vista)
  for (const [cara, A, B, baja] of [['N', CNE, CNO, .3], ['O', CNO, CSO, .06], ['E', CSE, CNE, .06]]) {
    const [d, l] = segm(A, B);
    pano(cara, A, d, l, s => planoTejado(A[0] + d[0] * s, A[1] + d[1] * s) - baja);
  }

  // ---------- chimeneas (piedra o ladrillo, losa encima) ----------
  for (const CH of CASA.chimeneas) {
    const base = planoTejado(CH.u, CH.f) - .2, l = CH.lado, col = hex(CH.cuerpo), t0 = CH.deducido ? .9 : .86;
    pon('mortero', [CH.u, (base + CH.tope) / 2, CH.f], [l - .04, CH.tope - base, l - .04], t0, { c: MORT });
    let y = base, n = 0;
    while (y < CH.tope - .12) {
      const hh = Math.min(.12 + r() * .07, CH.tope - .1 - y), t = t0 + .06 * ((y - base) / (CH.tope - base));
      const k = .9 + r() * .2, c = (Math.min(255, ((col >> 16) & 255) * k) << 16) | (Math.min(255, ((col >> 8) & 255) * k) << 8) | Math.min(255, (col & 255) * k);
      for (const sg of [-1, 1]) {
        if (n % 2) { pon('piedra', [CH.u + sg * (l / 2 - .06), y + hh / 2, CH.f], [.12, hh - .02, l], t, { c }); pon('piedra', [CH.u, y + hh / 2, CH.f + sg * (l / 2 - .06)], [l - .24, hh - .02, .12], t, { c }); }
        else { pon('piedra', [CH.u, y + hh / 2, CH.f + sg * (l / 2 - .06)], [l, hh - .02, .12], t, { c }); pon('piedra', [CH.u + sg * (l / 2 - .06), y + hh / 2, CH.f], [.12, hh - .02, l - .24], t, { c }); }
      }
      y += hh; n++;
    }
    pon('losa', [CH.u, CH.tope - .05, CH.f], [l + .14, .07, l + .14], t0 + .08, { c: hex(CH.remate) });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pon('losa', [CH.u + dx * (l / 2 - .06), CH.tope - .13, CH.f + dz * (l / 2 - .06)], [.08, .09, .08], t0 + .07, { c: hex(CH.remate) });
    pon('losa', [CH.u, CH.tope + .02, CH.f], [l * .55, .07, l * .55], t0 + .09, { c: hex(CH.remate) });
  }

  return { piezas, luces, tejado: tejado({ muestras: muestrasTeja }) };
}

/* ---------- el tejado de teja árabe (canal y cobija), malla propia ----------
   Triángulos sueltos: pos (xyz), col (rgb 0–1, sRGB), t (cuándo) y c (centro de su hilada).
   Faldón de delante: del canto del alero (f = V) a la cumbrera; de atrás: del alero de atrás
   (sigue el muro NO, que no es paralelo) a la cumbrera. Por el SO vuela VH sobre el vecino; por el
   NE acaba en la medianera (ahí sigue el tejado del vecino: Mundo). */
export function tejado({ muestras = 6 } = {}) {
  const P = .24, TEJA = COL.teja.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const pos = [], col = [], tt = [], cc = [];
  const ola = u => OLA * (.5 - .5 * Math.cos(2 * Math.PI * u / P));
  const colorEn = (u, fila) => {
    const i = Math.floor(u / P), h = Math.abs(Math.sin(i * 12.9898 + fila * 78.233) * 43758.5453) % 1;
    const c = TEJA[Math.floor(h * TEJA.length)], k = .88 + .22 * (ola(u) / OLA);
    return c.map(v => Math.min(1, v * k));
  };
  const tri = (a, b, c, ca, cb, cc_, t, cen) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc_); for (let i = 0; i < 3; i++) { tt.push(t); cc.push(...cen); } };
  const quad = (a, b, c, d, ca, cb, cc_, cd, t, cen) => { tri(a, b, c, ca, cb, cc_, t, cen); tri(a, c, d, ca, cc_, cd, t, cen); };
  const osc = x => x.map(v => v * .6);
  /** faldón: fBorde(u) canto del alero; de u = −VH a u1(f) */
  function faldon(fBorde, u1f, delante) {
    const fBm = fBorde(L / 2), filas = Math.ceil(Math.abs(FR - fBm) / .36), ua0 = -VH;
    for (let k = 0; k < filas; k++) {
      const ta = k / filas, tb = (k + 1) / filas, t = .64 + .26 * ta, labio = .03;
      const fA = u => fBorde(u) + (FR - fBorde(u)) * ta, fB = u => fBorde(u) + (FR - fBorde(u)) * tb;
      const ua1 = Math.max(u1f(fA(L)), u1f(fB(L)));
      const nu = Math.ceil((ua1 - ua0) / (P / muestras));
      const cen = [(ua0 + ua1) / 2, planoTejado(L / 2, fA(L / 2)), fA(L / 2)];
      const p = (u, f, lev) => [u, planoTejado(u, f) + ola(u - ua0) + lev, f];
      for (let i = 0; i < nu; i++) {
        const ua = ua0 + (ua1 - ua0) * i / nu, ub = ua0 + (ua1 - ua0) * (i + 1) / nu;
        const a = p(ua, fA(ua), labio), b = p(ub, fA(ub), labio), c = p(ub, fB(ub), 0), d = p(ua, fB(ua), 0);
        const ca = colorEn(ua - ua0, k), cb = colorEn(ub - ua0, k);
        const a2 = p(ua, fA(ua), k === 0 ? -.05 : 0), b2 = p(ub, fA(ub), k === 0 ? -.05 : 0);
        if (delante) { quad(a, b, c, d, ca, cb, cb, ca, t, cen); quad(a2, b2, b, a, osc(ca), osc(cb), cb, ca, t, cen); }
        else { quad(b, a, d, c, cb, ca, ca, cb, t, cen); quad(b2, a2, a, b, osc(cb), osc(ca), ca, cb, t, cen); }
      }
    }
    // remate del vuelo SO (canto del faldón sobre el vecino, que es más bajo)
    const n = 8, cl_ = osc(TEJA[0]), u = -VH;
    for (let i = 0; i < n; i++) {
      const fa = fBorde(u) + (FR - fBorde(u)) * i / n, fb = fBorde(u) + (FR - fBorde(u)) * (i + 1) / n;
      const A = [u, planoTejado(u, fa) + OLA, fa], B = [u, planoTejado(u, fb) + OLA, fb], C = [u, planoTejado(u, fb) - .1, fb], D = [u, planoTejado(u, fa) - .1, fa];
      if (delante) quad(B, A, D, C, cl_, cl_, cl_, cl_, .9, [u, A[1], fa]); else quad(A, B, C, D, cl_, cl_, cl_, cl_, .9, [u, A[1], fa]);
    }
  }
  faldon(() => V, () => L, true);
  faldon(u => fTrasera(u) - V, f => uNE(f), false);
  // caballete
  { const n = 6, R = .11, du = .3, c0 = colorEn(0, 99).map(v => v * .95);
    for (let u = -VH; u < L - .01; u += du) {
      const ub = Math.min(L, u + du), y = planoTejado(u, FR) + OLA * .6, yb = planoTejado(ub, FR) + OLA * .6;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, pa = [Math.cos(a) * R, Math.sin(a) * R], pb = [Math.cos(b) * R, Math.sin(b) * R];
        quad([u, y + pa[1], FR + pa[0]], [u, y + pb[1], FR + pb[0]], [ub, yb + pb[1], FR + pb[0]], [ub, yb + pa[1], FR + pa[0]], c0, c0, c0, c0, .92, [u, y, FR]);
      }
    } }
  return { pos: new Float32Array(pos), col: new Float32Array(col), t: new Float32Array(tt), c: new Float32Array(cc) };
}

/* ---------- la fachada SE en 2D (plan B): mismas piezas, alzado ----------
   Devuelve el marcado SVG; cada pieza lleva su `t` en un grupo, para que se construya
   con el scroll (o salga entera con movimiento reducido). viewBox ≈ 545 × 430. */
export function fachadaSVG(m) {
  const S = 50, X0 = -VH - .4, X1 = L + .5, Y0 = -.15, Y1 = Math.max(...CASA.chimeneas.filter(c => !c.deducido).map(c => c.tope)) + .3;
  const px = x => ((x - X0) * S).toFixed(1), py = y => ((Y1 - y) * S).toFixed(1);
  const hexc = c => '#' + (c ?? 0x888888).toString(16).padStart(6, '0');
  const COLS = { vidrio: '#c9d3da', llaga: '#9a9a92' };
  const cubos = Array.from({ length: 24 }, () => []);
  const pinta = (f, fill, t) => { const i = Math.min(23, Math.floor(t * 24)); cubos[i].push(`<rect x="${px(f[0])}" y="${py(f[3])}" width="${((f[2] - f[0]) * S).toFixed(1)}" height="${((f[3] - f[1]) * S).toFixed(1)}" fill="${fill}"/>`); };
  for (const CH of CASA.chimeneas.filter(c => !c.deducido))
    cubos[20].push(`<rect x="${px(CH.u - CH.lado / 2)}" y="${py(CH.tope)}" width="${(CH.lado * S).toFixed(1)}" height="${((CH.tope - tejaE(CH.u) + .1) * S).toFixed(1)}" fill="${CH.cuerpo}"/>`);
  cubos[16].push(`<path d="M${px(-VH)} ${py(muroE(0))} L${px(L)} ${py(muroE(L))} L${px(L)} ${py(tejaE(L) - .12)} L${px(-VH)} ${py(tejaE(0) - .12)} Z" fill="#3a2c27"/>`);
  cubos[17].push(`<path d="M${px(-VH)} ${py(tejaE(0) - .12)} L${px(L)} ${py(tejaE(L) - .12)} L${px(L)} ${py(tejaE(L) + .3)} L${px(-VH)} ${py(tejaE(0) + .3)} Z" fill="#8b5e4f"/>`);
  const orden = m.piezas.filter(p => p.f2 && p.cara === 'S').sort((a, b) => (b.k === 'llaga') - (a.k === 'llaga'));
  for (const p of orden) pinta(p.f2, COLS[p.k] || hexc(p.c), p.t);
  const fondo = `<rect x="${px(0)}" y="${py(muroE(0))}" width="${(L * S).toFixed(1)}" height="${(muroE(0) * S).toFixed(1)}" fill="#2a241f" class="fachada-fondo"/>`;
  const grupos = cubos.map((g, i) => `<g class="fachada-tanda" data-t="${(i / 24).toFixed(3)}">${g.join('')}</g>`).join('');
  const linea = `<g class="fachada-trazo" fill="none" stroke="currentColor" stroke-width="2">
    <path pathLength="1" d="M${px(0)} ${py(0)} V${py(muroE(0))} L${px(L)} ${py(muroE(L))} V${py(0)} Z M${px(-VH)} ${py(tejaE(0))} L${px(L)} ${py(tejaE(L))}${F.galerias.map(g => ` M${px(g.abertura[0])} ${py(F.repisa.y1)} H${px(g.abertura[1])} V${py(F.cabezal.y0)} H${px(g.abertura[0])} Z`).join('')}${F.huecos.map(h => ` M${px(h.u0)} ${py(h.y0)} H${px(h.u1)} V${py(h.y1)} H${px(h.u0)} Z`).join('')}"/>
  </g>`;
  return `<svg class="fachada-svg" viewBox="0 0 ${((X1 - X0) * S).toFixed(0)} ${((Y1 - Y0) * S).toFixed(0)}" role="img" aria-label="Alzado de la fachada sureste de la casa de La Cantera, piedra a piedra, con sus dos galerías de madera y sus huecos reales">${linea}${fondo}${grupos}</svg>`;
}
