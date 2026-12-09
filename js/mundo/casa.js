/* ------------------------------------------------------------------
   La casa de La Cantera en 3D: las piezas de casa-modelo.js como mallas
   instanciadas (una por material, nunca una por piedra) y el tejado de
   teja árabe como una malla propia.
   - Las 604 piedras de la fachada SE llevan en su cara de fuera SU recorte
     de la foto (atributo aUV por instancia); los cantos, su color medio.
     Lo metido (galerías, huecos) y lo volado (viga, faroles) lleva la foto
     proyectada desde la cámara de la foto, así que casa con ella.
   - «La obra» (0–1) va en el sombreador: cada pieza tiene su momento (aT)
     y cae a su sitio creciendo; no se recalcula ninguna matriz.
   - Antes de la obra, el dibujo a línea; de noche, las dos galerías, las
     dos ventanas y los dos faroles negros de la fachada.
   Firma: crearCasa(THREE, { alturaEn, movil, ligera }) → { grupo, mallas, poner, y0 }.
   `grupo` está en el marco de data/casa-huella.json (x este, y arriba, z sur),
   con y = 0 en el suelo al pie de la fachada SE (y0 = 0: Mundo no lo sube).
   ------------------------------------------------------------------ */
import { modelo, MEDIDAS } from './casa-modelo.js';
import { CASA, PIEDRAS } from './casa/datos.js';

const MATERIALES = {
  sillar: { roughness: .93 }, llaga: { roughness: .97 }, piedra: { roughness: .93 }, mortero: { roughness: 1 }, losa: { roughness: .9 },
  vidrio: { roughness: .25, metalness: .1 }, puerta: { roughness: .72 }, maderaFoto: { roughness: .8 },
  canecillo: { roughness: .85 }, tablaAlero: { roughness: .88 }, chapa: { roughness: .4, metalness: .65 },
  farol: { roughness: .45, metalness: .5 }, vidrioFarol: { roughness: .3 },
};
const CON_FOTO = new Set(['sillar', 'llaga', 'vidrio', 'puerta', 'maderaFoto']);
const SIN_SOMBRA = new Set(['vidrio', 'vidrioFarol', 'losa']);

function soportaWebp() {
  try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'); } catch { return false; }
}

/** La obra en el sombreador (instanciadas: crece desde el centro de la pieza; sueltas: desde aC). */
function obraVertex(sh, instanciada) {
  sh.vertexShader = 'attribute float aT;\nuniform float uObra;\n' + (instanciada ? '' : 'attribute vec3 aC;\n') + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  float kO = clamp((uObra - aT) / .05, 0.0, 1.0);
  kO = kO * kO * (3.0 - 2.0 * kO);
  ${instanciada ? `float syO = max(length(instanceMatrix[1].xyz), .001);
  transformed *= max(kO, .0001);
  transformed.y += (1.0 - kO) * 1.3 / syO;` : `transformed = aC + (transformed - aC) * max(kO, .0001);
  transformed.y += (1.0 - kO) * 1.3;`}`);
}
function conObra(mat, uObra, { instanciada = true, foto = false } = {}) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uObra = uObra;
    obraVertex(sh, instanciada);
    if (foto) {
      // la foto solo en la cara de fuera (+z de la caja); los cantos, el color medio de la pieza
      sh.vertexShader = 'attribute vec4 aUV;\nvarying float vFrente;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
  vMapUv = mix(aUV.xy, aUV.zw, uv);
  vFrente = step(.5, normal.z);`);
      sh.fragmentShader = 'varying float vFrente;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  diffuseColor.rgb = mix( diffuseColor.rgb, sampledDiffuseColor.rgb, vFrente );
#endif`)
        .replace('#include <color_fragment>', `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
  diffuseColor.rgb *= mix( vColor.rgb, vec3( 1.0 ), vFrente );
#endif`);
    }
  };
  mat.customProgramCacheKey = () => `cantera-obra-${instanciada ? 'i' : 's'}-${foto ? 'f' : 'c'}-${mat.type}`;
  return mat;
}

export function crearCasa(THREE, { alturaEn, movil = false, ligera = false } = {}) {
  void alturaEn;   // la cota la pone Mundo (ver CASA.md)
  const reducida = movil || ligera;
  const { piezas, luces, tejado } = modelo(134, { relieveDeducido: !reducida, muestrasTeja: reducida ? 4 : 6 });
  const grupo = new THREE.Group();
  grupo.name = 'casa-cantera';
  // marco local de la fachada SE → huella: origen en la esquina SO, x a lo largo del muro SE hacia el NE
  const local = new THREE.Group();
  const M = MEDIDAS.marco;
  local.position.set(M.esquinaSO[0], 0, M.esquinaSO[1]);
  local.rotation.y = Math.atan2(-M.dir[1], M.dir[0]);
  grupo.add(local);

  const uObra = { value: 0 };
  // la textura de la fachada (WebP si el navegador lo lee; JPEG si no). Al cargar, se avisa para repintar.
  const ext = soportaWebp() ? 'webp' : 'jpg';
  const avisar = () => dispatchEvent(new CustomEvent('cantera:casa-textura'));
  const fachada = new THREE.TextureLoader().load(`${PIEDRAS.textura.base}-${reducida ? 640 : 1280}.${ext}`, avisar);
  fachada.colorSpace = THREE.SRGBColorSpace; fachada.anisotropy = 4;

  const caja = new THREE.BoxGeometry(1, 1, 1);
  // una malla por material; una pieza de material con foto pero sin uv (no debería haber) va aparte, sin foto
  const porTipo = {};
  for (const p of piezas) {
    const clave = CON_FOTO.has(p.k) && !p.uv ? p.k + '-liso' : p.k;
    (porTipo[clave] ||= []).push(p);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), col = new THREE.Color(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const mallas = {};
  for (const [clave, lista] of Object.entries(porTipo)) {
    const k = lista[0].k, foto = CON_FOTO.has(clave);
    const mat = conObra(new THREE.MeshStandardMaterial({ color: 0xffffff, ...(MATERIALES[k] || { roughness: .9 }), ...(foto ? { map: fachada } : {}) }), uObra, { foto });
    const geo = caja.clone();
    const malla = new THREE.InstancedMesh(geo, mat, lista.length);
    const aT = new Float32Array(lista.length), aUV = new Float32Array(lista.length * 4);
    lista.forEach((p, i) => {
      e.set(p.r[0] || 0, p.r[1] || 0, p.r[2] || 0); q.setFromEuler(e);
      m4.compose(v3.set(...p.p), q, s3.set(...p.s));
      malla.setMatrixAt(i, m4);
      malla.setColorAt(i, col.setHex(p.c ?? 0x888888, THREE.SRGBColorSpace));
      aT[i] = p.t;
      if (p.uv) aUV.set(p.uv, i * 4);
    });
    geo.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 1));
    if (foto) geo.setAttribute('aUV', new THREE.InstancedBufferAttribute(aUV, 4));
    malla.castShadow = !SIN_SOMBRA.has(k);
    malla.receiveShadow = true;
    malla.customDepthMaterial = conObra(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uObra);
    malla.frustumCulled = false;
    malla.name = 'casa-' + clave;
    local.add(malla);
    mallas[clave] = malla;
  }

  // ---------- el tejado de teja árabe ----------
  {
    const g = new THREE.BufferGeometry();
    const lin = new Float32Array(tejado.col.length);
    for (let i = 0; i < lin.length; i += 3) { col.setRGB(tejado.col[i], tejado.col[i + 1], tejado.col[i + 2], THREE.SRGBColorSpace); lin[i] = col.r; lin[i + 1] = col.g; lin[i + 2] = col.b; }
    g.setAttribute('position', new THREE.BufferAttribute(tejado.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(lin, 3));
    g.setAttribute('aT', new THREE.BufferAttribute(tejado.t, 1));
    g.setAttribute('aC', new THREE.BufferAttribute(tejado.c, 3));
    g.computeVertexNormals();
    const mat = conObra(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), uObra, { instanciada: false });
    const t = new THREE.Mesh(g, mat);
    t.castShadow = t.receiveShadow = true;
    t.customDepthMaterial = conObra(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uObra, { instanciada: false });
    t.frustumCulled = false; t.name = 'casa-tejado';
    local.add(t);
    mallas.tejado = t;
  }

  // ---------- el dibujo a línea (antes de la obra) ----------
  const Lp = [];
  const seg = (a, b) => Lp.push(...a, ...b);
  const poli = pts => { for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]); };
  const { largo: LG, planoTejado: pt, muroE, fTrasera, cumbreraF: FR } = MEDIDAS;
  const PL = CASA.planta, [CSE, CSO, CNO, CNE] = PL.contorno, AL = CASA.alturas.alero, V = AL.vuelo, VH = AL.vueloHastialSO;
  const tejaE = u => MEDIDAS.alero + (MEDIDAS.aleroNE - MEDIDAS.alero) * u / LG;
  const caja2 = (x0, x1, y0, y1, z0, z1) => {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => seg(c[a], c[b]));
  };
  // planta al suelo y aristas verticales
  const P3 = ([u, f], y) => [u, y, f];
  poli([P3(CSO, 0), P3(CSE, 0), P3(CNE, 0), P3(CNO, 0), P3(CSO, 0)]);
  seg(P3(CSO, 0), P3(CSO, muroE(0))); seg(P3(CSE, 0), P3(CSE, muroE(LG)));
  seg(P3(CNO, 0), P3(CNO, pt(CNO[0], CNO[1]) - .3)); seg(P3(CNE, 0), P3(CNE, pt(CNE[0], CNE[1]) - .3));
  // coronación: muro de delante, medianeras por el faldón (con la cumbrera) y la trasera
  seg(P3(CSO, muroE(0)), P3(CSE, muroE(LG)));
  seg(P3(CNO, pt(CNO[0], CNO[1]) - .3), P3(CNE, pt(CNE[0], CNE[1]) - .3));
  for (const [A, B] of [[CSO, CNO], [CSE, CNE]]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const s = i / 12, u = A[0] + (B[0] - A[0]) * s, f = A[1] + (B[1] - A[1]) * s; pts.push([u, pt(u, f), f]); }
    const sF = (FR - A[1]) / (B[1] - A[1]); pts.push([A[0] + (B[0] - A[0]) * sF, pt(A[0] + (B[0] - A[0]) * sF, FR), FR]);
    pts.sort((a, b) => b[2] - a[2]);
    poli(pts);
  }
  // tejado: alero de delante, cumbrera, alero de atrás y el canto del vuelo SO
  const OLA = .085;
  seg([-VH, tejaE(-VH), V], [LG, tejaE(LG), V]);
  seg([-VH, pt(-VH, FR) + OLA, FR], [LG, pt(LG, FR) + OLA, FR]);
  { const pts = []; for (let i = 0; i <= 8; i++) { const u = -VH + (CNE[0] - -VH) * i / 8, f = fTrasera(u) - V; pts.push([u, pt(u, f) + OLA, f]); } poli(pts); }
  poli([[-VH, tejaE(-VH), V], [-VH, pt(-VH, FR) + OLA, FR], [-VH, pt(-VH, fTrasera(-VH) - V) + OLA, fTrasera(-VH) - V]]);
  // huecos, galerías y paño de tablas en la fachada SE
  const F = CASA.fachadaSE, z = .02;
  const rect = (u0, y0, u1, y1) => poli([[u0, y0, z], [u1, y0, z], [u1, y1, z], [u0, y1, z], [u0, y0, z]]);
  for (const h of F.huecos) rect(h.u0, h.y0, h.u1, h.y1);
  for (const g of F.galerias) { rect(g.abertura[0], F.repisa.y1, g.abertura[1], F.cabezal.y0); for (const u of g.postes) seg([u, F.repisa.y1, z], [u, F.cabezal.y0, z]); }
  seg([F.viga.u0, F.viga.y0, z], [F.viga.u1, F.viga.y0, z]);
  for (const C of CASA.chimeneas) { const l = C.lado / 2; caja2(C.u - l, C.u + l, pt(C.u, C.f), C.tope, C.f - l, C.f + l); }
  const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(Lp, 3));
  const tinta = new THREE.LineBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
  const dibujo = new THREE.LineSegments(gl, tinta);
  dibujo.renderOrder = 2; dibujo.frustumCulled = false; dibujo.visible = false; dibujo.name = 'casa-dibujo';
  local.add(dibujo);

  // ---------- de noche: las galerías, las dos ventanas y los dos faroles ----------
  const brillo = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,200,130,1)'); g.addColorStop(.35, 'rgba(255,170,90,.45)'); g.addColorStop(1, 'rgba(255,150,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const halos = [], faroles = [];
  for (const l of luces) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false, toneMapped: false }));
    s.position.set(l.p[0], l.p[1], l.p[2] + (l.farol ? .1 : .45));
    if (l.farol) s.scale.setScalar(1.1); else s.scale.set(l.w * 1.5, l.h * 2.4, 1);
    s.visible = false; s.userData.peso = l.farol ? 1 : l.galeria ? .55 : .75;
    local.add(s); halos.push(s);
    if (l.farol) {
      const pl = new THREE.PointLight(0xffb36b, 0, 9, 2);
      pl.position.set(l.p[0], l.p[1], l.p[2] + .1);
      local.add(pl); faroles.push(pl);
    }
  }
  const vidrio = mallas.vidrio.material;
  vidrio.emissive = new THREE.Color(0xffa95e);
  vidrio.emissiveIntensity = 0;
  const vf = mallas.vidrioFarol && mallas.vidrioFarol.material;
  if (vf) { vf.emissive = new THREE.Color(0xffc480); vf.emissiveIntensity = 0; }

  return {
    grupo, mallas, y0: 0,
    /** obra 0–1, dibujo 0–1 (opacidad del trazo), noche 0–1 */
    poner({ obra = 1, dibujo: d = 0, noche = 0 } = {}) {
      uObra.value = obra;
      tinta.opacity = d;
      dibujo.visible = d > .01;
      const encendido = noche * Math.min(1, Math.max(0, (obra - .9) / .08));
      vidrio.emissiveIntensity = encendido * 1.5;
      if (vf) vf.emissiveIntensity = encendido * 3;
      for (const h of halos) { h.material.opacity = encendido * .8 * h.userData.peso; h.visible = encendido > .01; }
      for (const a of faroles) a.intensity = encendido * 6;
    },
  };
}
