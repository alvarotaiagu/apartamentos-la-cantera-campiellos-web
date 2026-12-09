/* ------------------------------------------------------------------
   Lo que crece y lo que está hecho a mano alrededor: los árboles donde la
   ortofoto tiene bosque (castaños, robles y hayas del Alto Nalón: a lo
   largo de la ruta y alrededor de Campiellos). Los muros de meta.muros
   (ninguno en Campiellos por ahora) se quedan por si se miden.
   Cambia con la estación: hoja nueva, verde oscuro, cobre y, en
   invierno, ramas peladas.
   Los árboles cercanos (a menos de 220 m de la casa) son de cuatro lóbulos
   y con tronco; los del valle, de uno (20 triángulos): son miles.
   ------------------------------------------------------------------ */
function azar(s) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// color de copa por estación: [matiz, saturación, luz] y su variación (sRGB)
const COPA = {
  primavera: [[.26, .45, .4], [.03, .1, .07]], verano: [[.28, .36, .24], [.03, .08, .05]],
  otono: [[.07, .55, .34], [.04, .15, .09]], invierno: [[.07, .12, .3], [.02, .04, .05]],
};

function texturaMuro(THREE) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d'), r = azar(41);
  x.fillStyle = '#d8d2c4'; x.fillRect(0, 0, 512, 128);               // llagas claras, como la casa
  for (let y = 0; y < 128;) {
    const h = 14 + r() * 12;
    for (let u = -r() * 30; u < 512;) {
      const w = 18 + r() * 34, l = 120 + r() * 50, tono = r();
      // arenisca ocre, cuarcita gris y piedra rojiza (la paleta de la braña)
      const c0 = tono < .4 ? [l + 30, l + 8, l - 25] : tono < .75 ? [l, l - 2, l - 8] : [l + 25, l - 15, l - 30];
      x.fillStyle = `rgb(${c0.map(v => Math.round(Math.max(30, Math.min(230, v)))).join(',')})`;
      x.beginPath(); x.roundRect(u + 1.5, y + 1.5, w - 3, h - 3, 4); x.fill();
      u += w;
    }
    y += h;
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function copaGeo(THREE, semilla, detalle, lobulos) {
  const r = azar(semilla), partes = [];
  const L = lobulos ? [[0, 0, 0, 1], [.7, -.25, .2, .72], [-.6, -.15, -.3, .78], [.1, .45, -.5, .66]] : [[0, 0, 0, 1]];
  for (const [x, y, z, s] of L) {
    const g = new THREE.IcosahedronGeometry(s, detalle);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + (r() - .5) * .3; p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * (lobulos ? .86 : 1.15) + y, p.getZ(i) * k + z); }
    partes.push(g.index ? g.toNonIndexed() : g);
  }
  const n = partes.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g of partes) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function crearEntorno(THREE, { meta, alturaEn, arboles, movil, ligera }) {
  const grupo = new THREE.Group();
  const r = azar(77);
  const uCopa = { value: 1 };
  const encoger = (mat, u) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uEnc = u;
      sh.vertexShader = 'uniform float uEnc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= uEnc;');
    };
    mat.customProgramCacheKey = () => 'enc' + mat.type;
    return mat;
  };

  // ---------- árboles (img/terreno/arboles.bin: x·2, z·2, escala·100) ----------
  const CERCA = 220;
  const cerca = [], lejos = [];
  const paso = movil ? 3 : ligera ? 2 : 1;
  for (let i = 0, k = 0; i < arboles.length; i += 3, k++) {
    const x = arboles[i] / 2, z = arboles[i + 1] / 2, e = arboles[i + 2] / 100;
    if (Math.hypot(x, z) < CERCA) cerca.push([x, z, e]);
    else if (k % paso === 0) lejos.push([x, z, e]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const matCopa = encoger(new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), uCopa);
  const matTronco = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 1 });
  // hayas y robles: unos 9–16 m de alto y 5–9 de copa
  const colocar = (lista, copa, tronco) => lista.forEach(([x, z, k], i) => {
    const y = alturaEn(x, z), alto = 12 * k, ancho = 3.4 * k;
    q.setFromAxisAngle(v.set(0, 1, 0), (i * 2.399) % 6.28);
    if (tronco) { m4.compose(v.set(x, y - .3, z), q, s.set(1.3 * k, alto * .55, 1.3 * k)); tronco.setMatrixAt(i, m4); }
    m4.compose(v.set(x, y + alto * .6, z), q, s.set(ancho, ancho * (.95 + ((i * .618) % 1) * .3), ancho)); copa.setMatrixAt(i, m4);
  });
  const copaC = new THREE.InstancedMesh(copaGeo(THREE, 5, ligera ? 0 : 1, true), matCopa, cerca.length);
  const troncoC = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .2, 1, 6).translate(0, .5, 0), matTronco, cerca.length);
  colocar(cerca, copaC, troncoC);
  copaC.receiveShadow = true;
  const copaL = new THREE.InstancedMesh(copaGeo(THREE, 9, 0, false), matCopa, lejos.length);
  colocar(lejos, copaL, null);
  for (const mm of [copaC, troncoC, copaL]) { mm.instanceMatrix.needsUpdate = true; mm.computeBoundingSphere(); }
  grupo.add(troncoC, copaC, copaL);
  // la sombra solo se ve cerca de la casa: los que pueden darla van en una copia que solo pinta la cámara de la
  // sombra (capa 1, ver cielo.js)
  const sombraI = cerca.map((a, i) => i).filter(i => Math.hypot(cerca[i][0], cerca[i][1]) < 120);
  for (const malla of [copaC, troncoC]) {
    const sm = new THREE.InstancedMesh(malla.geometry, malla.material, sombraI.length);
    sombraI.forEach((i, j) => { malla.getMatrixAt(i, m4); sm.setMatrixAt(j, m4); });
    sm.castShadow = true;
    sm.layers.set(1);
    grupo.add(sm);
  }

  // ---------- el muro curvo del prado: mampostería, albardilla de hormigón y pilares ----------
  const texMuro = texturaMuro(THREE);
  const matMuro = new THREE.MeshStandardMaterial({ map: texMuro, roughness: 1 });
  const matAlb = new THREE.MeshStandardMaterial({ color: '#b9b4aa', roughness: .9 });
  const caja = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  for (const M of meta.muros || []) {
    const L = M.linea, n = L.length - 1;
    const muro = new THREE.InstancedMesh(caja, matMuro, n), alb = new THREE.InstancedMesh(caja, matAlb, n);
    const pil = [];
    let acum = 0, sig = M.pilares || 0;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = L[i], [x1, z1] = L[i + 1], dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, y = Math.min(alturaEn(x0, z0), alturaEn(x1, z1), alturaEn(xm, zm)) - .25;
      q.setFromAxisAngle(v.set(0, 1, 0), -Math.atan2(dz, dx));
      m4.compose(v.set(xm, y, zm), q, s.set(l + .06, M.alto + .25 - .12, M.grueso)); muro.setMatrixAt(i, m4);
      m4.compose(v.set(xm, y + M.alto + .25 - .12, zm), q, s.set(l + .08, .12, M.grueso + .1)); alb.setMatrixAt(i, m4);
      if (M.pilares) while (sig <= acum + l) { const f = (sig - acum) / l; pil.push([x0 + dx * f, z0 + dz * f, y, -Math.atan2(dz, dx)]); sig += M.pilares; }
      acum += l;
    }
    muro.castShadow = alb.castShadow = true; muro.receiveShadow = alb.receiveShadow = true;
    grupo.add(muro, alb);
    if (pil.length) {
      const pm = new THREE.InstancedMesh(caja, matAlb, pil.length);
      pil.forEach(([x, z, y, a], i) => { q.setFromAxisAngle(v.set(0, 1, 0), a); m4.compose(v.set(x, y, z), q, s.set(.32, M.alto + .25 + .55, .32)); pm.setMatrixAt(i, m4); });
      pm.castShadow = pm.receiveShadow = true;
      grupo.add(pm);
    }
  }

  // ---------- estación ----------
  const azarC = cerca.map(() => [r(), r(), r()]), azarL = lejos.map(() => [r(), r(), r()]);
  function pintar(malla, az, est) {
    const [[h, sa, l], [dh, ds, dl]] = COPA[est];
    for (let i = 0; i < az.length; i++) {
      const a = az[i];
      let hh = h + (a[0] - .5) * dh * 2, ss = sa + (a[1] - .5) * ds * 2, ll = l + (a[2] - .5) * dl * 2;
      if (est === 'otono' && a[2] > .62) { hh = .1 + (a[0] - .5) * .04; ss = .45; ll -= .04; }      // los robles, más pardos
      malla.setColorAt(i, col.setHSL((hh + 1) % 1, ss, ll, THREE.SRGBColorSpace));
    }
    if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
  }
  function estacion(est) {
    pintar(copaC, azarC, est);
    pintar(copaL, azarL, est);
    uCopa.value = est === 'invierno' ? .62 : 1;
  }

  return { grupo, estacion, cuenta: { arboles: cerca.length + lejos.length, cerca: cerca.length } };
}
