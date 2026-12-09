/* ------------------------------------------------------------------
   El valle del Nalón en Sobrescobio: carga el relieve y las ortofotos del
   IGN que deja scripts/terreno.py en img/terreno/ y monta cuatro mallas,
   de gruesa a fina:
     - la caja entera (≈ 20 × 15,5 km, de Pola de Laviana a Tanes, con La
       Xamoca al norte y las cumbres de Redes al sur),
     - el pasillo (Campiellos, la SC-1, Rioseco y su embalse, a 12 m; 24 en
       el móvil), con su ortofoto en dos mitades (norte y sur),
     - el parche de Campiellos (800 m a 4 m; bajo la casa, el suelo hundido),
     - el patio (160 m a 1 m; la ortofoto más fina, sin el tejado de la casa).
   El agua (los embalses de Rioseco y Tanes, de OSM) refleja el cielo de esa
   hora: máscara agua-1024.png y uniformes uAgua* (los pone escena.js).
   Cada malla se hunde 40 m donde la cubre la siguiente (no se pelean).
   Para cambiar de valle no se toca este fichero: se regeneran los datos.

   Mundo: origen en el de data/casa-huella.json (UTM 30), x este, z sur,
   y = cota − cota del solar (sin exagerar).
   Estación: tinte de la ortofoto (que es de verano) y, en invierno, la nieve
   de un día típico (según la cota y la pendiente).
   Relieve MDT05 y ortofoto PNOA © Instituto Geográfico Nacional (CC BY 4.0).
   ------------------------------------------------------------------ */
const pedir = (url, tipo) => fetch(url, { priority: 'low' }).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return tipo === 'json' ? r.json() : r.arrayBuffer(); });

// El color del valle según la estación, sobre la ortofoto de verano; en invierno, nieve desde unos 1.050 m
// (llena por encima de 1.300: las cumbres de Redes y La Xamoca), menos en las pendientes fuertes y en el bosque
// cerrado (asoman). El agua: la ortofoto se oscurece y refleja el cielo (Fresnel) y el sol.
export const GLSL_ESTACION = `
  vec3 cE = diffuseColor.rgb;
  float lumE = dot(cE, vec3(.299, .587, .114));
  float verdeE = clamp((cE.g - max(cE.r, cE.b)) * 7.0 + .15, 0.0, 1.0);
  vec3 primE = mix(cE, cE * vec3(.92, 1.14, .82), verdeE);
  vec3 verE = mix(cE, cE * vec3(1.05, 1.0, .84), verdeE * .6);
  vec3 otoE = mix(cE, mix(vec3(lumE * 1.45, lumE * 1.0, lumE * .42), vec3(lumE * 1.5, lumE * .62, lumE * .38), .35), verdeE * .7);
  vec3 invE = mix(cE, vec3(lumE * 1.04, lumE * .97, lumE * .9), verdeE * .75);
  diffuseColor.rgb = primE * uEst.x + verE * uEst.y + otoE * uEst.z + invE * uEst.w;
  float cotaN = vMundoY + uCota;
  float pendN = smoothstep(.62, .86, vNormalMundo.y);
  float bosqueN = smoothstep(.16, .08, lumE) * .55;
  float nieve = uEst.w * uNieve * smoothstep(1050.0, 1300.0, cotaN) * pendN * (1.0 - bosqueN);
  nieve *= .82 + .18 * fract(sin(dot(floor(vMundoXZ * .35), vec2(12.99, 78.23))) * 43758.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .95, .98), clamp(nieve, 0.0, 1.0));
  vec2 uvA = vec2((vMundoXZ.x - uAguaCaja.x) / (uAguaCaja.z - uAguaCaja.x), 1.0 - (vMundoXZ.y - uAguaCaja.y) / (uAguaCaja.w - uAguaCaja.y));
  aguaM = texture2D(uAgua, uvA).r * step(.6, vNormalMundo.y);
  diffuseColor.rgb *= 1.0 - .55 * aguaM;
`;
// el reflejo del agua: después de pasar a sRGB y antes de la niebla (como la cúpula del cielo, que no pasa por el tono);
// uAguaHor/uAguaCen/uAguaBrillo van en sRGB (los valores de luz.js tal cual)
export const GLSL_AGUA = `
  if (aguaM > .01) {
    vec3 vA = normalize(vec3(vMundoXZ.x, vMundoY, vMundoXZ.y) - cameraPosition);
    float fr = .04 + .96 * pow(1.0 - clamp(-vA.y, 0.0, 1.0), 5.0);
    vec3 rA = reflect(vA, vec3(0.0, 1.0, 0.0));
    vec3 cieloA = mix(uAguaHor, uAguaCen, smoothstep(.0, .5, rA.y));
    float brillo = pow(max(dot(rA, uAguaSol), 0.0), 160.0) * uAguaSolI;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, cieloA, aguaM * clamp(fr * 1.4 + .12, 0.0, .9)) + uAguaBrillo * brillo * aguaM;
  }
`;

function materialValle(THREE, map, comun, clave) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, comun);
    sh.vertexShader = 'varying vec2 vMundoXZ;\nvarying float vMundoY;\nvarying vec3 vNormalMundo;\n' + sh.vertexShader
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vec4 wpM = modelMatrix * vec4(transformed, 1.0);\n  vMundoXZ = wpM.xz; vMundoY = wpM.y;\n  vNormalMundo = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `uniform vec4 uEst; uniform float uCota; uniform float uNieve;
uniform sampler2D uAgua; uniform vec4 uAguaCaja; uniform vec3 uAguaHor; uniform vec3 uAguaCen; uniform vec3 uAguaSol; uniform vec3 uAguaBrillo; uniform float uAguaSolI;
varying vec2 vMundoXZ; varying float vMundoY; varying vec3 vNormalMundo;
float aguaM = 0.0;
` + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + GLSL_ESTACION)
      .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n' + GLSL_AGUA);
  };
  m.customProgramCacheKey = () => 'valle-' + clave;
  return m;
}

/** una rejilla de alturas como malla: rectángulo [x0, z0]–[x1, z1] (mundo), nx × nz vértices, fila 0 = norte.
    huecos: rectángulos donde se hunde 40 m; borde: [norte, sur, oeste, este] metros que se hunde cada lado */
function rejilla(THREE, alt, nx, nz, x0, z0, x1, z1, yDe, huecos, borde = [0, 0, 0, 0]) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx - 1, nz - 1);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), z = p.getZ(k), i = k % nx, j = Math.floor(k / nx);
    let y = yDe(alt[k] / 10);
    for (const h of huecos) if (x > h[0] && x < h[2] && z > h[1] && z < h[3]) { y -= 40; break; }
    if (j === 0) y -= borde[0]; else if (j === nz - 1) y -= borde[1];
    if (i === 0) y -= borde[2]; else if (i === nx - 1) y -= borde[3];
    p.setY(k, y);
  }
  g.computeVertexNormals();
  return g;
}

const bilineal = (arr, w, h, fx, fy) => {
  fx = Math.min(w - 1.001, Math.max(0, fx)); fy = Math.min(h - 1.001, Math.max(0, fy));
  const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
  const p = (ii, jj) => arr[jj * w + ii] / 10;
  return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b;
};

/** La función de alturas (sin Three.js; la usan también las pruebas): la malla más fina que cubre el punto. */
export function funcionAltura(meta, { chico, altG, altP, altD, altT }) {
  const [cx, cz] = meta.casa.xz, cota = meta.casa.cota, EX = meta.exageracion;
  const [nx, nz] = chico ? meta.mallas[0] : meta.mallas[1];
  const P = meta.pasillo, [pnx, pnz] = chico ? P.mallas[0] : P.mallas[1];
  const D = meta.detalle, T = meta.patio;
  const yDe = h => (h - cota) * EX;
  const gx0 = -cx - meta.ancho / 2, gz0 = -cz - meta.alto / 2;
  return {
    yDe, gx0, gz0,
    alturaEn(x, z) {
      let h;
      if (Math.abs(x) < T.lado / 2 && Math.abs(z) < T.lado / 2) h = bilineal(altT, T.n, T.n, (x / T.lado + .5) * (T.n - 1), (z / T.lado + .5) * (T.n - 1));
      else if (Math.abs(x) < D.lado / 2 && Math.abs(z) < D.lado / 2) h = bilineal(altD, D.n, D.n, (x / D.lado + .5) * (D.n - 1), (z / D.lado + .5) * (D.n - 1));
      else if (x > P.x0 && x < P.x1 && z > P.z0 && z < P.z1) h = bilineal(altP, pnx, pnz, (x - P.x0) / (P.x1 - P.x0) * (pnx - 1), (z - P.z0) / (P.z1 - P.z0) * (pnz - 1));
      else h = bilineal(altG, nx, nz, (x - gx0) / meta.ancho * (nx - 1), (z - gz0) / meta.alto * (nz - 1));
      return yDe(h);
    },
  };
}

/** Los ficheros que pide cargarTerreno (también para las pruebas y el cálculo de pesos). */
export function ficherosTerreno(meta, chico) {
  const [nx, nz] = chico ? meta.mallas[0] : meta.mallas[1];
  const P = meta.pasillo, [pnx, pnz] = chico ? P.mallas[0] : P.mallas[1], kp = chico ? 'm' : 'e';
  return {
    agua: meta.agua ? meta.agua.archivo : null,
    altG: `alturas-${nx}x${nz}.bin`, altP: `pasillo-alturas-${pnx}x${pnz}.bin`, altD: 'detalle-alturas.bin', altT: 'patio-alturas.bin',
    orto: `orto-${chico ? 2048 : 3072}.webp`, orP0: `pasillo-orto-${kp}-0.webp`, orP1: `pasillo-orto-${kp}-1.webp`,
    ortoD: `detalle-orto-${chico ? 1024 : 2048}.webp`, ortoT: `patio-orto-${chico ? 512 : 1024}.webp`, arboles: 'arboles.bin',
  };
}

/**
 * @returns {Promise<{meta, grupo, alturaEn:(x,z)=>number, comun, EX, materiales, mallas, arboles: Int16Array}>}
 */
export async function cargarTerreno(THREE, { base, movil, ligera, version, renderer }) {
  const v = version ? '?v=' + version : '';
  const meta = await pedir(base + 'terreno.json' + v, 'json');
  const EX = meta.exageracion;
  const chico = movil || ligera;
  const F = ficherosTerreno(meta, chico);
  const [nx, nz] = chico ? meta.mallas[0] : meta.mallas[1];
  const P = meta.pasillo, [pnx, pnz] = chico ? P.mallas[0] : P.mallas[1];
  const D = meta.detalle, T = meta.patio;

  const cargador = new THREE.TextureLoader();
  const tex = url => new Promise((ok, mal) => cargador.load(url, ok, undefined, mal));
  const [bufG, bufP, bufD, bufT, bufA, orto, orP0, orP1, ortoD, ortoT, agua] = await Promise.all([
    pedir(base + F.altG + v), pedir(base + F.altP + v), pedir(base + F.altD + v), pedir(base + F.altT + v), pedir(base + F.arboles + v),
    tex(base + F.orto + v), tex(base + F.orP0 + v), tex(base + F.orP1 + v), tex(base + F.ortoD + v), tex(base + F.ortoT + v),
    F.agua ? tex(base + F.agua + v).catch(() => null) : null,
  ]);
  const altG = new Uint16Array(bufG), altP = new Uint16Array(bufP), altD = new Uint16Array(bufD), altT = new Uint16Array(bufT);
  for (const t of [orto, orP0, orP1, ortoD, ortoT]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(chico ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  }

  // sin máscara del agua: una textura negra de 1 px (nada es agua)
  const sinAgua = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); sinAgua.needsUpdate = true;
  if (agua) { agua.colorSpace = THREE.NoColorSpace; agua.wrapS = agua.wrapT = THREE.ClampToEdgeWrapping; }
  const cA = meta.agua ? meta.agua.caja : [0, 0, 1, 1];
  const comun = {
    uEst: { value: new THREE.Vector4(0, 0, 1, 0) },
    uCota: { value: meta.casa.cota },
    uNieve: { value: 1 },
    uAgua: { value: agua || sinAgua }, uAguaCaja: { value: new THREE.Vector4(cA[0], cA[1], cA[2], cA[3]) },
    uAguaHor: { value: new THREE.Color(.7, .75, .8) }, uAguaCen: { value: new THREE.Color(.3, .45, .7) },
    uAguaSol: { value: new THREE.Vector3(0, 1, 0) }, uAguaBrillo: { value: new THREE.Color(1, .95, .85) }, uAguaSolI: { value: 0 },
  };
  const { alturaEn, yDe, gx0, gz0 } = funcionAltura(meta, { chico, altG, altP, altD, altT });

  // los huecos: cada malla se hunde donde la cubre la siguiente, con margen para que la fina tape la costura
  const hP = [P.x0 + 60, P.z0 + 60, P.x1 - 60, P.z1 - 60];
  const hD = [-D.lado / 2 + 30, -D.lado / 2 + 30, D.lado / 2 - 30, D.lado / 2 - 30];
  const hT = [-T.lado / 2 + 8, -T.lado / 2 + 8, T.lado / 2 - 8, T.lado / 2 - 8];
  const mallas = [], materiales = [];
  const pon = (geo, map, clave, prioridad, sombra) => {
    const m = materialValle(THREE, map, comun, clave);
    if (prioridad) { m.polygonOffset = true; m.polygonOffsetFactor = -prioridad; m.polygonOffsetUnits = -prioridad; }
    const malla = new THREE.Mesh(geo, m);
    malla.matrixAutoUpdate = false;
    malla.receiveShadow = !!sombra;
    mallas.push(malla); materiales.push(m);
    return malla;
  };
  pon(rejilla(THREE, altG, nx, nz, gx0, gz0, gx0 + meta.ancho, gz0 + meta.alto, yDe, [hP, hD]), orto, 'g', 0);
  // el pasillo, en dos mitades con su ortofoto cada una; el corte cae en una fila de vértices y en la mitad exacta
  // de la imagen (terreno.py hace que el pasillo mida un múltiplo de 48 m), así que las uv por defecto valen
  const corte = (pnz - 1) / 2;
  for (const [desde, hasta, mapa, borde] of [[0, corte, orP0, [3, 0, 3, 3]], [corte, pnz - 1, orP1, [0, 3, 3, 3]]]) {
    const za = P.z0 + (P.z1 - P.z0) * desde / (pnz - 1), zb = P.z0 + (P.z1 - P.z0) * hasta / (pnz - 1);
    pon(rejilla(THREE, altP.subarray(desde * pnx, (hasta + 1) * pnx), pnx, hasta - desde + 1, P.x0, za, P.x1, zb, yDe, [hD], borde), mapa, 'p', 1);
  }
  pon(rejilla(THREE, altD, D.n, D.n, -D.lado / 2, -D.lado / 2, D.lado / 2, D.lado / 2, yDe, [hT], [4, 4, 4, 4]), ortoD, 'd', 2, true);
  pon(rejilla(THREE, altT, T.n, T.n, -T.lado / 2, -T.lado / 2, T.lado / 2, T.lado / 2, yDe, [], [1.5, 1.5, 1.5, 1.5]), ortoT, 't', 3, true);

  const grupo = new THREE.Group();
  mallas.forEach(m => grupo.add(m));
  return { meta, grupo, alturaEn, comun, EX, materiales, mallas, arboles: new Int16Array(bufA), chico };
}
