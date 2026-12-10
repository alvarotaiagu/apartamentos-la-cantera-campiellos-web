/* ------------------------------------------------------------------
   «La casa por dentro»: la casa ENTERA de La Cantera en 3D, con los dos
   dúplex lado a lado (María a la izquierda/SO, Esperanza a la derecha/NE),
   cortada como una casa de muñecas: la planta alta se levanta al bajar
   por la página y el apartamento elegido se resalta.
   ESQUEMA ORIENTATIVO, sin plano: data/casa-abierta.json («inventado»: true;
   lo real va marcado "real": true con su fuente). Lo genera
   scripts/casa-dentro.py; cuando llegue el croquis, solo cambia el JSON.

   - Sin WebGL, con ?sin-3d o con ahorro de datos: no se enseña (queda la
     galería de fotos). Sin JS, tampoco (la figura va con `hidden`).
   - Three.js (el mismo fichero del mundo) se importa solo cuando la figura
     se acerca a la pantalla. Se pinta solo cuando algo cambia.
   - Movimiento reducido: las plantas ya separadas y sin animaciones.
   - Los muros de fuera que miran a la cámara se cortan a la cintura; los
     tabiques de dentro van cortados siempre (se ve cada estancia).
   - El selector María/Esperanza es de Web (botones .apto[data-apto]); aquí se
     escucha `cantera:apto` y se lee CANTERA.estado.apto. Tocar una estancia
     del apartamento elegido abre SUS fotos (CANTERA.abrirFoto, de main.js);
     tocar una del otro, cambia de apartamento. Arrastrar a los lados gira.
   ------------------------------------------------------------------ */
const figura = document.getElementById('dentro');
if (figura) iniciar();

function hayWebGL() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    gl && gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch (e) { return false; }
}

function iniciar() {
  const q = new URLSearchParams(location.search);
  const ahorro = navigator.connection && navigator.connection.saveData;
  if (q.has('sin-3d') || ahorro || !hayWebGL()) return;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  figura.hidden = false;      // el hueco se reserva ya (aspect-ratio en css/dentro.css): la página no salta
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    io.disconnect();
    // si en 20 s no ha llegado (red lenta, fichero bloqueado), fuera: mejor la galería que «Montando la casa…» para siempre
    const plazo = setTimeout(() => { if (!figura.classList.contains('con-3d')) figura.hidden = true; }, 20000);
    montar(reducido).catch(err => {
      console.error('La casa por dentro no ha podido montarse; queda la galería.', err);
      figura.hidden = true;
      figura.querySelector('.dentro-canvas')?.remove();
    }).finally(() => clearTimeout(plazo));
  }, { rootMargin: '500px 0px' });
  io.observe(figura);
}

function semilla(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

async function montar(reducido) {
  const [THREE, D] = await Promise.all([
    import('./mundo/vendor/three.module.min.js'),
    fetch('data/casa-abierta.json?v=1').then(r => { if (!r.ok) throw new Error('casa-abierta.json ' + r.status); return r.json(); }),
  ]);
  const A = (window.CANTERA = window.CANTERA || {});
  const caja3 = figura.querySelector('[data-dentro]');
  const capaRotulos = figura.querySelector('.dentro-rotulos');
  const M = D.medidas, Y1 = M.altoBaja + M.forjado;
  // la casa (x a lo largo de la fachada, z hacia dentro) → Three: centrada, Z hacia la fachada SE (hacia la cámara)
  const xs = D.contorno.map(p => p[0]), zs = D.contorno.map(p => p[1]);
  const CX = (Math.min(...xs) + Math.max(...xs)) / 2, CZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  const X = x => x - CX, Z = z => CZ - z;
  let apto = (A.estado && A.estado.apto) || 'maria';

  // ---------- render ----------
  const movil = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  const lienzo = document.createElement('canvas');
  lienzo.className = 'dentro-canvas';
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.addEventListener('webglcontextlost', ev => { ev.preventDefault(); figura.hidden = true; });
  caja3.prepend(lienzo);
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: !movil, alpha: true });
  renderer.setPixelRatio(Math.min(movil ? 1.25 : 1.5, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1.6, .5, 200);

  escena.add(new THREE.HemisphereLight('#fff6ea', '#6a5a4e', 2.4));
  // el sol de la mañana desde el SE (la fachada de las galerías); sigue al centro del modelo
  const sol = new THREE.DirectionalLight('#ffe8c8', 2.0), LUZ = new THREE.Vector3(6, 14, 10);
  sol.castShadow = true;
  Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.mapSize.setScalar(movil ? 1024 : 2048);
  sol.shadow.bias = -.0006; sol.shadow.normalBias = .02;
  escena.add(sol, sol.target);
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .15 }));
    s.rotation.x = -Math.PI / 2; s.position.y = -M.forjado - .001; s.receiveShadow = true; escena.add(s); }

  // ---------- texturas: la piedra de SU fachada y las telas, pintadas aquí ----------
  let pedir = () => {};
  const conPiedra = (() => {
    const webp = document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
    const t = new THREE.TextureLoader().load(`${D.piedra.textura}.${webp ? 'webp' : 'jpg'}`, () => pedir());
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4;
    return t;
  })();
  function tela(w, h, pintar) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    pintar(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  const tono = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString(THREE.SRGBColorSpace);
  /** rayas a lo ancho (colchas de María y de las dos camas de Esperanza) */
  const rayas = (base, colores, n) => tela(256, 256, (x, w, h) => {
    const r = semilla(n); let y = 0;
    while (y < h) { const a = 4 + r() * 22; x.fillStyle = r() < .3 ? base : colores[Math.floor(r() * colores.length)]; x.fillRect(0, y, w, a); y += a; }
    x.globalAlpha = .12; x.fillStyle = '#000'; for (let i = 0; i < 300; i++) x.fillRect(r() * w, r() * h, 2, 1); x.globalAlpha = 1;
  });
  const patchwork = (colores, n) => tela(256, 256, (x, w, h) => {
    const r = semilla(n), p = 32;
    for (let i = 0; i < w / p; i++) for (let j = 0; j < h / p; j++) {
      x.fillStyle = colores[Math.floor(r() * colores.length)]; x.fillRect(i * p, j * p, p, p);
      x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 5; k++) x.fillRect(i * p + r() * p, j * p + r() * p, 3, 3);
      x.strokeStyle = 'rgba(80,50,30,.35)'; x.strokeRect(i * p + .5, j * p + .5, p - 1, p - 1);
    }
  });
  const liso = (base, n) => tela(128, 128, (x, w, h) => {
    const r = semilla(n); x.fillStyle = base; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 18; i++) { const cx = r() * w, cy = r() * h; for (let k = 0; k < 5; k++) x.fillRect(cx + Math.cos(k * 1.26) * 4, cy + Math.sin(k * 1.26) * 4, 2, 2); }
  });
  const CM = D.aptos.maria.colores, CE = D.aptos.esperanza.colores;
  const colchas = {
    'maria-matrimonio': rayas(CM.colchaMatrimonio, ['#d0662a', '#a8321e', '#4a2a4a', '#e09a3a', '#6b2a1a'], 3),
    'maria-dosCamas': liso(CM.colchaDos, 5),
    'esperanza-matrimonio': patchwork([CE.colchaMatrimonio, tono(CE.colchaMatrimonio, .75), '#e6d6c8', '#c9a0a0', '#8a6a52', '#efe6da'], 7),
    'esperanza-dosCamas': rayas(CE.colchaDos, ['#6b7a2a', '#8a3a1e', '#c0a050', '#4a3a1a', '#a87a2a'], 9),
  };
  const baldosas = (base, junta, n, lado = 32) => tela(128, 128, (x, w, h) => {
    const r = semilla(n);
    for (let i = 0; i < w / lado; i++) for (let j = 0; j < h / lado; j++) { x.fillStyle = tono(base, .9 + r() * .2); x.fillRect(i * lado, j * lado, lado, lado); }
    x.fillStyle = junta; for (let i = 0; i <= w / lado; i++) { x.fillRect(i * lado, 0, 2, h); x.fillRect(0, i * lado, w, 2); }
  });
  const tablas = (base, junta, n, alto = 24) => tela(256, 256, (x, w, h) => {
    const r = semilla(n);
    for (let y = 0; y < h; y += alto) {
      let px = -r() * 120;
      while (px < w) {
        const largo = 110 + r() * 120;
        x.fillStyle = tono(base, .88 + r() * .24); x.fillRect(px, y, largo, alto);
        x.fillStyle = junta; x.fillRect(px, y, 2, alto); px += largo;
      }
      x.fillStyle = junta; x.fillRect(0, y, w, 1);
    }
  });
  const suelos = {
    maria: { barro: baldosas(CM.suelo, tono(CM.suelo, .7), 1, 42), tarima: tablas(CM.tarima, tono(CM.tarima, .6), 2), baldosa: baldosas('#a9a9a2', '#6f706c', 3, 26) },
    esperanza: { barro: baldosas(CE.suelo, tono(CE.suelo, .7), 4, 42), tarima: tablas(CE.tarima, tono(CE.tarima, .6), 5), baldosa: baldosas('#c9a58c', '#8f6e5c', 6, 26) },
  };

  // ---------- materiales: cada apartamento con los suyos (el que no está elegido se apaga) ----------
  const deApto = { maria: new Set(), esperanza: new Set() };
  const cache = new Map();
  const mat = (color, o = {}, ap = null) => {
    const k = (ap || '-') + color + JSON.stringify(o, (key, v) => (v && v.isTexture ? v.uuid : v));
    if (!cache.has(k)) {
      const m = new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
      m.userData.base = m.color.clone();
      if (ap) deApto[ap].add(m);
      cache.set(k, m);
    }
    return cache.get(k);
  };
  const F = D.fachada;
  const MAT = {
    piedra: () => new THREE.MeshStandardMaterial({ color: '#ffffff', map: conPiedra, roughness: .95 }),
    yeso: mat('#ece6dc', { roughness: .95 }),
    forjado: mat('#4b3d33', { roughness: 1 }),
    corte: new THREE.MeshBasicMaterial({ color: '#3a2d25' }),
  };

  // ---------- geometría ----------
  /** UV en metros sobre la geometría en su marco local (la piedra sigue de un trozo al otro) */
  function uvMetros(g, su, sv) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const [u, v] = nx > .5 ? [p.getZ(i), p.getY(i)] : ny > .5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv.setXY(i, u / su, v / sv);
    }
    uv.needsUpdate = true;
    return g;
  }
  const UV_PIEDRA = D.piedra.metros;
  const sombra = m => { m.castShadow = m.receiveShadow = true; return m; };
  /** losa con la forma de un polígono (x, z) de y0 a y1, con agujeros */
  function losa(padre, m, poli, y0, y1, agujeros = [], uv) {
    const s = new THREE.Shape(poli.map(([x, z]) => new THREE.Vector2(X(x), -Z(z))));
    for (const h of agujeros) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(X(x), -Z(z)))));
    const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    if (uv) uvMetros(g, uv[0], uv[1]);
    const malla = sombra(new THREE.Mesh(g, m)); padre.add(malla); return malla;
  }
  /** un muro recto de a a b (x, z), con su grueso centrado en la línea; devuelve un grupo en su marco (x a lo largo) */
  function marcoMuro(padre, a, b) {
    const g = new THREE.Group(), dX = X(b[0]) - X(a[0]), dZ = Z(b[1]) - Z(a[1]);
    g.position.set(X(a[0]), 0, Z(a[1]));
    g.rotation.y = Math.atan2(-dZ, dX);
    g.userData.largo = Math.hypot(dX, dZ);
    padre.add(g);
    return g;
  }
  /** caja en el marco del muro: s0..s1 a lo largo, y0..y1, w0..w1 de grueso (w > 0 hacia la izquierda de a→b) */
  function cajaMuro(g, m, s0, s1, y0, y1, w0, w1, uv) {
    const w = s1 - s0, h = y1 - y0, d = w1 - w0;
    if (w < 1e-3 || h < 1e-3 || d < 1e-3) return null;
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate((s0 + s1) / 2, (y0 + y1) / 2, -(w0 + w1) / 2);
    if (uv) uvMetros(geo, uv[0], uv[1]);
    const malla = sombra(new THREE.Mesh(geo, m)); g.add(malla); return malla;
  }
  function pieza(padre, m, cx, cy, cz, w, h, d, uv) {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(cx, cy, cz);
    if (uv) uvMetros(g, uv[0], uv[1]);
    const malla = sombra(new THREE.Mesh(g, m)); padre.add(malla); return malla;
  }
  function cilindro(padre, m, cx, cy, cz, r0, r1, h, giroX = 0, lados = 16) {
    const malla = sombra(new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, lados), m));
    malla.position.set(cx, cy, cz); malla.rotation.x = giroX; padre.add(malla); return malla;
  }
  const EJE_Z = new THREE.Vector3(0, 0, 1);
  function liston(padre, m, a, b, w, h) {
    const P = new THREE.Vector3(...a), Q = new THREE.Vector3(...b), dir = Q.clone().sub(P), largo = dir.length();
    const malla = sombra(new THREE.Mesh(new THREE.BoxGeometry(w, h, largo), m));
    malla.position.copy(P).add(Q).multiplyScalar(.5);
    malla.quaternion.setFromUnitVectors(EJE_Z, dir.normalize());
    padre.add(malla); return malla;
  }
  // el balaustre torneado (maria3): un perfil de torno, una sola geometría para todos
  const balaustre = (() => {
    const p = [[0, 0], [.028, 0], [.028, .06], [.02, .08], [.03, .16], [.034, .24], [.022, .33], [.016, .42], [.024, .5], [.018, .62], [.026, .7], [.026, .76], [.018, .8], [0, .8]];
    return new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 10);
  })();
  function balaustres(padre, m, a, b, alto, y0a = 0, y0b = 0, paso = .13) {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / paso));
    for (let i = 0; i <= n; i++) {
      const t = i / n, y0 = y0a + (y0b - y0a) * t;
      const ba = sombra(new THREE.Mesh(balaustre, m));
      ba.position.set(a[0] + (b[0] - a[0]) * t, y0, a[2] + (b[2] - a[2]) * t);
      ba.scale.y = alto / .8; padre.add(ba);
    }
  }

  // ---------- las dos plantas ----------
  const plantas = { baja: new THREE.Group(), alta: new THREE.Group() };
  plantas.baja.userData.planta = 'baja'; plantas.alta.userData.planta = 'alta';
  escena.add(plantas.baja, plantas.alta);
  const alturaDe = planta => planta === 'baja' ? M.altoBaja : M.altoAlta;
  losa(plantas.baja, MAT.forjado, D.contorno, -M.forjado, 0);
  losa(plantas.alta, MAT.forjado, D.contorno, -M.forjado, 0, D.huecosEscalera.map(h => h.poligono));

  // suelos: uno por estancia (su material, para resaltarlo) y los que no tienen nombre
  const estancias = D.estancias.map(e => ({ ...e }));
  const matSuelo = (ap, clave) => new THREE.MeshStandardMaterial({ color: '#ffffff', map: suelos[ap][clave], roughness: .8 });
  for (const e of estancias) {
    e.mat = matSuelo(e.apto, e.suelo); e.mat.userData.base = e.mat.color.clone(); deApto[e.apto].add(e.mat);
    losa(plantas[e.planta], e.mat, e.poligono, 0, e.suelo === 'baldosa' ? .02 : .015, [], [1.2, 1.2]);
  }
  for (const s of D.suelosSinNombre) {
    const m = matSuelo(s.apto, s.suelo); m.userData.base = m.color.clone(); deApto[s.apto].add(m);
    losa(plantas[s.planta], m, s.poligono, 0, .015, [], [1.2, 1.2]);
  }

  /** tramos macizos de un muro de a a b, con sus huecos [{desde, hasta, y0, y1}] */
  function tramos(a, b, alto, huecos) {
    const out = []; let u = a;
    for (const h of [...huecos].sort((p, q) => p.desde - q.desde)) {
      if (h.desde > u) out.push([u, Math.min(h.desde, b), 0, alto]);
      const d0 = Math.max(h.desde, a), d1 = Math.min(h.hasta, b);
      if (d1 > d0) { if (h.y0 > 0) out.push([d0, d1, 0, h.y0]); if (h.y1 < alto) out.push([d0, d1, h.y1, alto]); }
      u = Math.max(u, h.hasta);
    }
    if (b > u) out.push([u, b, 0, alto]);
    return out.filter(([u0, u1, y0, y1]) => u1 - u0 > 1e-3 && y1 - y0 > 1e-3);
  }

  // ---------- muros de fuera (los de la fachada con sus huecos REALES) y el tabique entre los dos dúplex ----------
  const muros = [];          // {g, plano, tapas, n, alto, actual, objetivo}
  const carasPared = [];     // caras de dentro donde va la pintura de cada estancia
  const CORTE = .95;
  for (const mu of D.muros) {
    const g = marcoMuro(plantas[mu.planta], mu.a, mu.b), L = g.userData.largo, t = mu.grueso;
    const plano = mu.fuera ? new THREE.Plane(new THREE.Vector3(0, -1, 0), 99) : null;
    const conPlano = m => { if (plano) { m.clippingPlanes = [plano]; m.clipShadows = true; } return m; };
    const mP = conPlano(MAT.piedra());
    const madera = c => conPlano(new THREE.MeshStandardMaterial({ color: c, roughness: .7 }));
    const mVid = conPlano(new THREE.MeshStandardMaterial({ color: F.cristal, roughness: .1, metalness: .1, transparent: true, opacity: .3, depthWrite: false }));
    const huecos = mu.huecos.filter(h => h.tipo !== 'tablas');
    for (const [u0, u1, y0, y1] of tramos(0, L, mu.alto, mu.huecos)) cajaMuro(g, mP, u0, u1, y0, y1, -t / 2, t / 2, UV_PIEDRA);
    // los huecos (en el marco del muro, w = 0 en su línea media; la cara de fuera en w = −t/2 si «fuera» apunta allí)
    const wF = h => -t / 2 + (h.fondo || t / 2);      // dónde va la carpintería: a su fondo desde la cara de fuera
    for (const h of mu.huecos) {
      const w = wF(h);
      if (h.tipo === 'tablas') {                       // el paño de tablas entre las galerías (real), de muro a muro
        const n = Math.round((h.y1 - h.y0) / .095), mT = madera(F.tablas);
        for (let i = 0; i < n; i++) cajaMuro(g, i % 2 ? mT : madera(tono(F.tablas, .9)), h.desde, h.hasta, h.y0 + (h.y1 - h.y0) * i / n, h.y0 + (h.y1 - h.y0) * (i + 1) / n - .004, -t / 2 + .02, t / 2 - .02);
        continue;
      }
      if (h.tipo === 'puerta') {                       // puerta partida (de cuadra), real
        const mD = madera(F.puerta), pa = h.partida ?? 1.1;
        cajaMuro(g, mD, h.desde, h.hasta, h.y0, pa - .005, w - .03, w + .03);
        cajaMuro(g, mD, h.desde, h.hasta, pa + .005, h.y1, w - .03, w + .03);
        continue;
      }
      if (h.tipo === 'ventana') {
        const mM = madera(F.marcoVentana), fr = .06;
        cajaMuro(g, mM, h.desde, h.hasta, h.y0, h.y0 + fr, w - .04, w + .04); cajaMuro(g, mM, h.desde, h.hasta, h.y1 - fr, h.y1, w - .04, w + .04);
        cajaMuro(g, mM, h.desde, h.desde + fr, h.y0, h.y1, w - .04, w + .04); cajaMuro(g, mM, h.hasta - fr, h.hasta, h.y0, h.y1, w - .04, w + .04);
        if (h.hasta - h.desde > 1.2) cajaMuro(g, mM, (h.desde + h.hasta) / 2 - .04, (h.desde + h.hasta) / 2 + .04, h.y0, h.y1, w - .04, w + .04);
        cajaMuro(g, mVid, h.desde + fr, h.hasta - fr, h.y0 + fr, h.y1 - fr, w - .01, w + .01);
        continue;
      }
      if (h.tipo === 'galeria') {                      // la galería (real): antepecho, peinazos, postes y montantes finos, cristal
        const Fi = h.filas, mG = madera(F.galeria), mA = madera(F.antepecho);
        cajaMuro(g, mA, h.desde, h.hasta, 0, Fi.antepecho[1], w - .05, w + .05);
        for (const [a, b] of [[Fi.antepecho[1], Fi.baja[0]], Fi.travesano, Fi.cabezal, [Fi.cristal2[1], Fi.cristal1[0]], [Fi.cristal1[1], Fi.luces[0]]]) cajaMuro(g, mG, h.desde, h.hasta, a, b, w - .05, w + .05);
        cajaMuro(g, mG, h.desde, h.hasta, Fi.cabezal[1], h.y1, -t / 2, t / 2);
        for (const u of h.postes) cajaMuro(g, mG, Math.max(h.desde, u - h.poste / 2), Math.min(h.hasta, u + h.poste / 2), Fi.antepecho[1], Fi.cabezal[0], w - .06, w + .06);
        for (const u of h.finos) cajaMuro(g, mG, u - h.fino / 2, u + h.fino / 2, Fi.baja[0], Fi.cabezal[0], w - .04, w + .04);
        cajaMuro(g, mVid, h.desde, h.hasta, Fi.antepecho[1], Fi.cabezal[0], w - .012, w - .002);
        // visillos blancos en la fila baja y en las luces de arriba (maria12, esperanza8)
        const vis = conPlano(new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 1, transparent: true, opacity: .75 }));
        cajaMuro(g, vis, h.desde + .05, h.hasta - .05, Fi.baja[0] + .02, Fi.baja[1] - .02, w + .03, w + .035);
        continue;
      }
    }
    // la cara de dentro, para la pintura (el muro de fuera: la contraria a «fuera»; el de en medio, las dos)
    const ux = (mu.b[0] - mu.a[0]) / L, uz = (mu.b[1] - mu.a[1]) / L;
    const caras = [];
    if (mu.fuera) caras.push(-1); else caras.push(-1, 1);
    for (const lado of caras) {
      // normal (x, z) a la izquierda de a→b, que en Three es w > 0
      let nx = -uz, nz = ux;
      if (mu.fuera) { if (nx * mu.fuera[0] + nz * mu.fuera[1] > 0) { nx = -nx; nz = -nz; } }   // hacia dentro
      else if (lado > 0) { nx = -nx; nz = -nz; }
      carasPared.push({ planta: mu.planta, a: [mu.a[0] + nx * t / 2, mu.a[1] + nz * t / 2], u: [ux, uz], n: [nx, nz], L, alto: mu.alto, huecos, plano, apto: null });
    }
    // la tapa del corte (por tramos, sin cruzar los huecos que bajan del corte)
    if (plano) {
      const tapas = new THREE.Group(); tapas.userData.mueve = true; g.add(tapas);
      for (const [u0, u1] of tramos(0, L, 1, mu.huecos.filter(h => h.y0 < CORTE && h.tipo !== 'tablas').map(h => ({ ...h, y0: 0, y1: 1 })))) {
        const m = cajaMuro(tapas, MAT.corte, u0, u1, -.03, 0, -t / 2, t / 2); if (m) m.castShadow = false;
      }
      const n = new THREE.Vector3(mu.fuera[0], 0, -mu.fuera[1]).normalize();
      muros.push({ g: plantas[mu.planta], plano, tapas, n, alto: mu.alto, actual: mu.alto, objetivo: mu.alto });
    }
  }

  // ---------- tabiques de dentro (cortados a la altura de la cintura alta, con su tapa) ----------
  for (const tb of D.tabiques) {
    const g = marcoMuro(plantas[tb.planta], tb.a, tb.b), L = g.userData.largo, t = tb.grueso, alto = tb.corte;
    const huecos = tb.huecos.map(h => ({ ...h, y1: Math.min(h.y1, 99) }));
    for (const [u0, u1, y0, y1] of tramos(0, L, alto, huecos)) cajaMuro(g, MAT.yeso, u0, u1, y0, y1, -t / 2, t / 2);
    for (const [u0, u1] of tramos(0, L, 1, huecos.map(h => ({ ...h, y0: 0, y1: 1 })))) { const m = cajaMuro(g, MAT.corte, u0, u1, alto, alto + .03, -t / 2, t / 2); if (m) m.castShadow = false; }
    const ux = (tb.b[0] - tb.a[0]) / L, uz = (tb.b[1] - tb.a[1]) / L;
    for (const s of [1, -1]) carasPared.push({ planta: tb.planta, a: [tb.a[0] - uz * s * t / 2, tb.a[1] + ux * s * t / 2], u: [ux, uz], n: [-uz * s, ux * s], L, alto, huecos, plano: null, apto: tb.apto });
  }

  // ---------- la pintura de cada estancia (sus colores, medidos en sus fotos) en las caras que la cierran ----------
  const matsMuro = new Set([MAT.yeso]);
  const pintadas = [...estancias, ...D.suelosSinNombre];
  for (const e of pintadas) {
    if (!e.pared) continue;
    const P = e.poligono;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], Le = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (Le < .05) continue;
      for (const c of carasPared) {
        if (c.planta !== e.planta) continue;
        const dist = r => (r[0] - c.a[0]) * c.n[0] + (r[1] - c.a[1]) * c.n[1];
        const along = r => (r[0] - c.a[0]) * c.u[0] + (r[1] - c.a[1]) * c.u[1];
        if (Math.abs(dist(p)) > .03 || Math.abs(dist(q)) > .03) continue;
        let s0 = Math.max(0, Math.min(along(p), along(q))), s1 = Math.min(c.L, Math.max(along(p), along(q)));
        if (s1 - s0 < .05) continue;
        // la pintura: una lámina de 12 mm delante de la cara, con los huecos de esa cara
        let mUsa = mat(e.pared, { roughness: .92 }, e.apto);
        if (c.plano) {       // en un muro de fuera, la pintura se corta con él
          const base = mUsa.userData.base;
          mUsa = mUsa.clone(); mUsa.clippingPlanes = [c.plano]; mUsa.clipShadows = true; mUsa.userData.base = base; deApto[e.apto].add(mUsa);
        }
        matsMuro.add(mUsa);
        const g = marcoMuro(plantas[e.planta], c.a, [c.a[0] + c.u[0] * c.L, c.a[1] + c.u[1] * c.L]);
        // w > 0 es la izquierda de a→b; la estancia está del lado de n
        const izq = [-c.u[1], c.u[0]], lado = izq[0] * c.n[0] + izq[1] * c.n[1] > 0 ? 1 : -1;
        for (const [u0, u1, y0, y1] of tramos(s0, s1, c.alto - .005, c.huecos)) cajaMuro(g, mUsa, u0, u1, y0 + .002, y1, lado > 0 ? .001 : -.013, lado > 0 ? .013 : -.001);
      }
    }
  }

  // ---------- las escaleras de madera (rectas, pegadas al tabique entre los dúplex) y las barandillas del hueco ----------
  for (const e of D.escaleras) {
    const g = plantas.baja, n = e.peldanos, paso = (e.zArriba - e.zAbajo) / n, sube = Y1 / n;
    const huella = mat(e.color, { roughness: .7 }, e.apto), zanca = mat(tono(e.color, .8), { roughness: .7 }, e.apto);
    for (let i = 0; i < n; i++) {
      const z0 = e.zAbajo + paso * i, z1 = z0 + paso, y = sube * (i + 1);
      pieza(g, huella, X((e.x0 + e.x1) / 2), y - .025, Z((z0 + z1) / 2 + .01 * Math.sign(paso)), e.x1 - e.x0, .05, Math.abs(paso) + .02);
      pieza(g, zanca, X((e.x0 + e.x1) / 2), y - sube / 2 - .02, Z(z0 + .012 * Math.sign(paso)), e.x1 - e.x0 - .04, sube - .05, .025);
    }
    for (const x of [e.x0 + .025, e.x1 - .025]) liston(g, zanca, [X(x), .1, Z(e.zAbajo)], [X(x), Y1 - .1, Z(e.zArriba)], .05, .22);
    const xp = e.pasamanosEn;
    liston(g, huella, [X(xp), .92, Z(e.zAbajo)], [X(xp), Y1 + .92, Z(e.zArriba)], .055, .06);
    balaustres(g, huella, [X(xp), 0, Z(e.zAbajo + paso * .5)], [X(xp), 0, Z(e.zArriba - paso * .5)], .82, sube, Y1 - sube * .5);
    cilindro(g, huella, X(xp), .55, Z(e.zAbajo), .05, .05, 1.1);      // el pilar de arranque
  }
  for (const b of D.barandillas) {
    const g = plantas.alta, m = mat(D.escaleras[0].color, { roughness: .7 }, b.apto);
    const a = [X(b.a[0]), 0, Z(b.a[1])], c = [X(b.b[0]), 0, Z(b.b[1])];
    balaustres(g, m, a, c, .86);
    liston(g, m, [a[0], .92, a[2]], [c[0], .92, c[2]], .055, .06);
  }

  // ---------- los muebles (lo que sale en sus fotos; su sitio, inventado) ----------
  const C = {
    negro: mat('#1e1c1b', { roughness: .45 }), metal: mat('#b9bcbf', { roughness: .35, metalness: .6 }), blanco: mat('#f3f1ec', { roughness: .5 }),
    almohada: mat('#f6f3ee', { roughness: .95 }), hierro: mat('#232120', { roughness: .55, metalness: .4 }), mimbre: mat('#8a5a32', { roughness: 1 }),
  };
  const MUEBLE = {
    cama(g, o, ap) {
      const A_ = o.ancho, Lg = o.largo, telaM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: colchas[o.colcha], roughness: .95 });
      telaM.userData.base = telaM.color.clone(); deApto[ap].add(telaM);
      const cab = mat(o.cabecero, { roughness: .7 }, ap);
      pieza(g, cab, 0, .17, 0, A_, .22, Lg);
      pieza(g, telaM, 0, .4, .02, A_ + .06, .26, Lg - .02, [.6, .6]);
      const nA = A_ > 1 ? 2 : 1;
      for (let i = 0; i < nA; i++) pieza(g, C.almohada, nA === 1 ? 0 : (i ? .36 : -.36), .6, -Lg / 2 + .3, nA === 1 ? .62 : .6, .13, .32);
      if (o.forja) {        // cabecero de forja (María, dos camas; Esperanza, matrimonio)
        for (const x of [-A_ / 2, A_ / 2 - .04]) pieza(g, cab, x + .02, .55, -Lg / 2 - .02, .04, 1.1, .04);
        pieza(g, cab, 0, 1.06, -Lg / 2 - .02, A_, .04, .04); pieza(g, cab, 0, .5, -Lg / 2 - .02, A_, .03, .03);
        for (let x = -A_ / 2 + .12; x < A_ / 2 - .08; x += .12) pieza(g, cab, x, .78, -Lg / 2 - .02, .015, .52, .015);
      } else pieza(g, cab, 0, .58, -Lg / 2 - .03, A_ + .06, 1.16, .06);
    },
    mesilla(g, o, ap) {
      pieza(g, mat(o.color, { roughness: .6 }, ap), 0, .27, 0, .45, .54, .38);
      cilindro(g, C.blanco, 0, .62, -.05, .04, .06, .16);
      const pantalla = mat('#f3e3c0', { roughness: .9, emissive: '#ffd590', emissiveIntensity: .25 });
      cilindro(g, pantalla, 0, .76, -.05, .07, .11, .14);
    },
    sofa(g, o, ap) {       // sofá-cama
      const A_ = o.ancho, t = mat(o.color, { roughness: .95 }, ap), oscuro = mat(tono(o.color, .7), { roughness: .95 }, ap);
      pieza(g, oscuro, 0, .2, 0, A_, .2, .85);
      for (const i of [-1, 0, 1]) pieza(g, t, i * A_ / 3, .37, .05, A_ / 3 - .02, .14, .72);
      for (const i of [-1, 0, 1]) pieza(g, t, i * A_ / 3, .6, -.33, A_ / 3 - .02, .44, .18);
      for (const x of [-A_ / 2 + .07, A_ / 2 - .07]) pieza(g, oscuro, x, .42, 0, .14, .44, .85);
    },
    estufa(g, o) {         // estufa de leña de hierro con su tubo hasta el techo
      pieza(g, C.hierro, 0, .42, 0, .6, .62, .45);
      pieza(g, C.hierro, 0, .76, 0, .66, .05, .5);
      for (const x of [-.24, .24]) for (const z of [-.17, .17]) pieza(g, C.hierro, x, .06, z, .05, .12, .05);
      pieza(g, mat('#3a1a0c', { roughness: .6, emissive: '#ff7a2a', emissiveIntensity: .35 }), 0, .44, .226, .34, .26, .01);
      cilindro(g, C.hierro, 0, .78 + (o.tubo - .78) / 2, -.08, .065, .065, o.tubo - .78);
    },
    teleMesa(g, o, ap) {   // la tele de tubo sobre su mueble (maria1, maria4)
      const m = mat(o.color, { roughness: .6 }, ap);
      pieza(g, m, 0, .76, 0, .6, .04, .45); pieza(g, m, 0, .38, 0, .56, .03, .42); pieza(g, m, 0, .06, 0, .56, .03, .42);
      for (const x of [-.27, .27]) for (const z of [-.2, .2]) pieza(g, m, x, .39, z, .04, .78, .04);
      pieza(g, mat('#c9c6bf', { roughness: .5 }), 0, .96, -.02, .46, .38, .4);
      pieza(g, mat('#2b2e33', { roughness: .2 }), 0, .97, .18, .36, .28, .01);
    },
    comoda(g, o, ap) {     // la cómoda tallada bajo la escalera (maria6)
      const m = mat(o.color, { roughness: .55 }, ap);
      pieza(g, m, 0, .45, 0, 1.25, .8, .45); pieza(g, m, 0, .87, -.02, 1.3, .04, .5); pieza(g, m, 0, 1.0, -.2, 1.0, .22, .04);
      for (let i = 0; i < 4; i++) pieza(g, mat(tono(o.color, 1.35), { roughness: .5 }, ap), 0, .2 + i * .17, .228, .42, .12, .01);
    },
    baul(g) { pieza(g, C.mimbre, 0, .22, 0, .75, .44, .42); pieza(g, mat('#6e4526', { roughness: 1 }), 0, .45, 0, .78, .04, .45); },
    mesa(g, o, ap) {
      const m = mat(o.color, { roughness: .6 }, ap);
      pieza(g, m, 0, .75, 0, o.ancho, .05, o.fondo);
      for (const x of [-o.ancho / 2 + .06, o.ancho / 2 - .06]) for (const z of [-o.fondo / 2 + .06, o.fondo / 2 - .06]) pieza(g, m, x, .37, z, .07, .73, .07);
      if (o.tapete) pieza(g, mat('#f3efe4', { roughness: 1 }), 0, .778, 0, o.ancho * .55, .005, o.fondo * .8);
    },
    silla(g, o, ap) {
      const m = mat(o.color, { roughness: .6 }, ap);
      pieza(g, m, 0, .45, 0, .42, .04, .42);
      for (const x of [-.18, .18]) { pieza(g, m, x, .22, .18, .035, .44, .035); pieza(g, m, x, .52, -.19, .04, 1.05, .04); }
      pieza(g, m, 0, .98, -.19, .42, .07, .03); pieza(g, m, 0, .75, -.19, .36, .05, .02);
    },
    cocina(g, o, ap) {     // la cocina de madera clara: bajos, encimera, alicatado y altos
      const m = mat(o.color, { roughness: .6 }, ap), enc = mat('#d9d2c4', { roughness: .4 });
      pieza(g, m, 0, .43, 0, o.largo, .82, .6);
      pieza(g, enc, 0, .865, .01, o.largo, .04, .62);
      pieza(g, mat('#f0ece4', { roughness: .4 }), 0, 1.2, -.29, o.largo, .62, .02);
      pieza(g, m, 0, 1.88, -.13, o.largo, .7, .34);
      for (let x = -o.largo / 2 + .3; x < o.largo / 2; x += .6) { pieza(g, mat(tono(o.color, .8)), x, .72, .305, .02, .1, .01); }
      if (o.placa != null) pieza(g, C.negro, o.placa, .89, 0, .58, .01, .5);
      if (o.fregadero != null) { pieza(g, C.metal, o.fregadero, .89, .02, .5, .012, .4); cilindro(g, C.metal, o.fregadero, 1.0, -.2, .015, .015, .24); }
    },
    nevera(g) {
      pieza(g, C.blanco, 0, .9, 0, .6, 1.8, .62);
      pieza(g, mat('#c9c9c6'), 0, 1.25, .315, .58, .01, .01);
      pieza(g, mat('#c9c9c6'), .24, 1.0, .32, .02, .5, .02);
    },
    armario(g, o, ap) {
      const m = mat(o.color, { roughness: .6 }, ap);
      pieza(g, m, 0, 1.05, 0, o.largo, 2.1, .58);
      for (const x of [-o.largo / 4, o.largo / 4]) pieza(g, mat(tono(o.color, .8), { roughness: .6 }, ap), x, 1.05, .295, o.largo / 2 - .06, 1.9, .01);
    },
    alfombra(g, o) { pieza(g, mat(o.color, { roughness: 1 }), 0, .02, 0, o.ancho, .01, o.largo); },
    ducha(g) {
      pieza(g, C.blanco, 0, .03, 0, .8, .06, .8);
      const vid = new THREE.MeshStandardMaterial({ color: '#d7e8ee', roughness: .1, transparent: true, opacity: .3, depthWrite: false });
      pieza(g, vid, 0, 1.0, .39, .8, 1.9, .01); pieza(g, vid, .39, 1.0, 0, .01, 1.9, .8);
      pieza(g, C.metal, 0, 1.95, .39, .8, .03, .03); pieza(g, C.metal, .39, 1.95, 0, .03, .03, .8);
    },
    inodoro(g) { cilindro(g, C.blanco, 0, .2, .05, .17, .15, .4); pieza(g, C.blanco, 0, .42, .06, .38, .05, .46); pieza(g, C.blanco, 0, .62, -.2, .4, .38, .18); },
    bide(g) { cilindro(g, C.blanco, 0, .2, .04, .17, .15, .4); pieza(g, C.metal, 0, .44, -.12, .04, .06, .04); },
    lavabo(g, o, ap) {
      pieza(g, mat(o.color, { roughness: .55 }, ap), 0, .39, 0, .7, .78, .45);
      pieza(g, C.blanco, 0, .81, .01, .75, .06, .48);
      cilindro(g, C.metal, 0, .92, -.16, .015, .015, .18);
      pieza(g, mat('#cfd8dc', { roughness: .05, metalness: .5 }), 0, 1.45, -.215, .6, .7, .01);
    },
    lavadora(g) {
      pieza(g, C.blanco, 0, .425, 0, .6, .85, .6);
      cilindro(g, mat('#3a3d42', { roughness: .2 }), 0, .45, .3, .14, .14, .02, Math.PI / 2);
    },
    plafon(g, o) {         // techos planos con plafón (maria1, maria2, esperanza1)
      cilindro(g, mat('#f6eedc', { roughness: .6, emissive: '#ffe2a8', emissiveIntensity: .5 }), 0, o.techo - .05, 0, .17, .12, .07, 0, 20);
    },
  };
  for (const o of D.muebles) {
    const f = MUEBLE[o.tipo]; if (!f) continue;
    const g = new THREE.Group();
    g.position.set(X(o.en[0]), 0, Z(o.en[1]));
    g.rotation.y = (o.giro || 0) * Math.PI / 180;
    f(g, o, o.apto);
    plantas[o.planta].add(g);
  }

  // ---------- los rótulos: botones de verdad encima del lienzo (solo los del apartamento elegido) ----------
  const destinoGaleria = e => document.getElementById(`e-${e.apto}-${e.planta === 'baja' ? 'baja' : e.id}`);
  const abrirFotos = (e, boton) => {
    if (e.apto !== apto) { (A.ponerApto || (() => {}))(e.apto); return; }
    if (!e.foto) return;
    if (typeof A.abrirFoto === 'function' && A.abrirFoto(e.foto, boton)) return;
    destinoGaleria(e)?.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth' });
  };
  let resaltada = null;
  const resaltar = e => { if (resaltada === e) return; resaltada = e; pedir(); };
  for (const e of estancias) {
    let b;
    if (e.foto) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'dentro-rotulo';
      b.textContent = e.rotulo;
      b.setAttribute('aria-label', `Ver fotos: ${e.nombre} (${D.aptos[e.apto].nombre})`);
      b.addEventListener('click', () => abrirFotos(e, b));
      b.addEventListener('pointerenter', () => resaltar(e)); b.addEventListener('pointerleave', () => resaltar(null));
      b.addEventListener('focus', () => resaltar(e)); b.addEventListener('blur', () => resaltar(null));
    } else {          // el aseo: no sale en ninguna foto
      b = document.createElement('span');
      b.className = 'dentro-rotulo dentro-rotulo--sin';
      b.textContent = e.rotulo;
      b.title = e.sinFoto || 'Sin foto';
    }
    capaRotulos.append(b);
    e.boton = b;
    const P = e.poligono, c = e.rotuloEn || [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
    e.ancla = new THREE.Vector3(X(c[0]), e.planta === 'baja' ? 1.15 : .95, Z(c[1]));
  }
  // el apartamento elegido: sus rótulos a la vista y sus colores; el otro, apagado hacia el papel
  const PAPEL = new THREE.Color('#d9d6cf');
  let apagado = { maria: 0, esperanza: 0 }, apagadoObj = { maria: 0, esperanza: 0 };
  function ponerApto(nuevo) {
    if (!D.aptos[nuevo]) return;
    apto = nuevo;
    for (const k of Object.keys(apagadoObj)) apagadoObj[k] = k === apto ? 0 : .62;
    for (const e of estancias) e.boton.hidden = e.apto !== apto;
    figura.dataset.apto = apto;
    pedir();
  }
  addEventListener('cantera:apto', ev => ponerApto(ev.detail && ev.detail.apto));

  // ---------- estado: abrir (0 juntas … 1 separadas), giro y tamaño ----------
  const ELEV = 38 * Math.PI / 180, GIRO_MAX = 62 * Math.PI / 180;
  let abrir = reducido ? 1 : 0, abrirObj = abrir, giro = -18 * Math.PI / 180, giroObj = giro;
  let ancho = 0, alto = 0, enPantalla = true;
  function medir() {
    const w = caja3.clientWidth, h = caja3.clientHeight;
    if (!w || !h || (w === ancho && h === alto)) return;
    ancho = w; alto = h;
    renderer.setSize(w, h, false);
    camara.aspect = w / h; camara.updateProjectionMatrix();
    pedir();
  }
  function leerScroll() {
    if (reducido || !enPantalla) return;
    const r = figura.getBoundingClientRect(), vh = innerHeight;
    abrirObj = suave(0, 1, (vh * .92 - r.top) / (vh * .62));
    pedir();
  }
  const Lx = Math.max(...xs) - Math.min(...xs), Lz = Math.max(...zs) - Math.min(...zs);
  /** la planta de arriba con la casa abierta t: en pantalla apaisada sube y se posa al lado; en vertical, sube y se retira */
  const alta = new THREE.Vector3();
  function ponerAlta(t) {
    if (ancho / Math.max(1, alto) > 1.15) {
      const s = suave(0, 1, t);
      alta.set(s * (Lx + M.separar), Y1 * (1 - s) + 2.4 * Math.sin(Math.PI * s), 0);
    } else alta.set(0, Y1 + t * M.subir, -t * M.retirar);
    plantas.alta.position.copy(alta);
  }
  const esquinas = [];
  function encuadrar() {
    const x0 = -Lx / 2 - .1, x1 = Lx / 2 + .1, z0 = -Lz / 2 - .1, z1 = Lz / 2 + .1;
    esquinas.length = 0;
    for (const [dx, y, dz] of [[0, -M.forjado, 0], [0, M.altoBaja, 0], [alta.x, alta.y - M.forjado, alta.z], [alta.x, alta.y + M.altoAlta, alta.z]])
      for (const x of [x0, x1]) for (const z of [z0, z1]) esquinas.push(new THREE.Vector3(x + dx, y, z + dz));
    const c = new THREE.Vector3(); esquinas.forEach(p => c.add(p)); c.multiplyScalar(1 / esquinas.length);
    sol.target.position.copy(c); sol.position.copy(c).add(LUZ);
    const atras = new THREE.Vector3(Math.cos(ELEV) * Math.sin(giro), Math.sin(ELEV), Math.cos(ELEV) * Math.cos(giro));
    const frente = atras.clone().negate(), derecha = new THREE.Vector3().crossVectors(frente, new THREE.Vector3(0, 1, 0)).normalize(), arriba = new THREE.Vector3().crossVectors(derecha, frente);
    const tv = Math.tan(camara.fov * Math.PI / 360) * .92, th = tv * camara.aspect;
    let dist = 0;
    for (const p of esquinas) {
      const rel = p.clone().sub(c), x = Math.abs(rel.dot(derecha)), y = Math.abs(rel.dot(arriba)), f = rel.dot(frente);
      dist = Math.max(dist, x / th - f, y / tv - f);
    }
    camara.position.copy(c).addScaledVector(atras, dist);
    camara.lookAt(c);
    camara.near = Math.max(.3, dist - 18); camara.far = dist + 24;
    camara.updateProjectionMatrix();
  }

  // ---------- pintar (solo cuando algo cambia) ----------
  let pendiente = false, ultimo = 0;
  pedir = () => { if (!pendiente && enPantalla) { pendiente = true; ultimo = performance.now(); requestAnimationFrame(cuadro); } };
  const proy = new THREE.Vector3(), dirCam = new THREE.Vector3();
  function cuadro(ahora) {
    pendiente = false;
    const dt = Math.min(.1, (ahora - ultimo) / 1000); ultimo = ahora;
    const k = reducido ? 1 : 1 - Math.exp(-dt * 5);
    let sigue = false;
    const acerca = (v, o) => { const n = v + (o - v) * k; if (Math.abs(o - n) < 1e-4) return o; sigue = true; return n; };
    abrir = acerca(abrir, abrirObj);
    giro = acerca(giro, giroObj);
    ponerAlta(abrir);
    encuadrar();
    escena.updateMatrixWorld(); camara.updateMatrixWorld();
    dirCam.set(Math.sin(giro), 0, Math.cos(giro));
    for (const m of muros) {
      m.objetivo = m.n.dot(dirCam) > .3 ? CORTE : m.alto;
      m.actual = acerca(m.actual, m.objetivo);
      m.plano.constant = m.g.position.y + m.actual + .001;
      m.tapas.position.y = m.actual;
      m.tapas.visible = m.actual < m.alto - .02;
    }
    for (const ap of Object.keys(apagado)) {
      const antes = apagado[ap];
      apagado[ap] = acerca(apagado[ap], apagadoObj[ap]);
      if (apagado[ap] !== antes || !cuadro.hecho) for (const m of deApto[ap]) m.color.copy(m.userData.base).lerp(PAPEL, apagado[ap]);
    }
    cuadro.hecho = true;
    const puestos = [];
    for (const e of estancias) {
      const objetivo = e === resaltada ? .35 : 0;
      if (e.brillo === undefined) { e.brillo = 0; e.mat.emissive = new THREE.Color('#b4683a'); }
      e.brillo = acerca(e.brillo, objetivo);
      e.mat.emissiveIntensity = e.brillo;
      e.boton.classList.toggle('es-resaltada', e === resaltada);
      if (e.boton.hidden) continue;
      proy.copy(e.ancla); plantas[e.planta].localToWorld(proy); proy.project(camara);
      const fuera = proy.z > 1 || Math.abs(proy.x) > 1.05 || Math.abs(proy.y) > 1.05;
      if (!e.rw) { e.rw = e.boton.offsetWidth; e.rh = e.boton.offsetHeight; }   // el tamaño no cambia con el transform: se mide una vez
      puestos.push({ e, x: (proy.x + 1) / 2 * ancho, y: (1 - proy.y) / 2 * alto, fuera });
    }
    // en el móvil la casa es pequeña y dos rótulos pueden caer uno encima de otro («Cocina y comedor» tapaba «Escalera»):
    // de arriba abajo, el que choca con uno ya puesto baja lo justo para quedar debajo
    puestos.sort((a, b) => a.y - b.y);
    puestos.forEach((p, i) => {
      for (let j = 0; j < i; j++) {
        const q = puestos[j];
        if (q.fuera || p.fuera) continue;
        if (Math.abs(p.x - q.x) < (p.e.rw + q.e.rw) / 2 + 4 && Math.abs(p.y - q.y) < (p.e.rh + q.e.rh) / 2 + 3) p.y = q.y + (p.e.rh + q.e.rh) / 2 + 3;
      }
      p.e.boton.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
      p.e.boton.style.visibility = p.fuera ? 'hidden' : '';
    });
    renderer.render(escena, camara);
    if (sigue) pedir();
  }

  // ---------- tocar, señalar y girar ----------
  const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2(), local = new THREE.Vector3();
  const dentroDe = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  function estanciaEn(cx, cy) {
    const r = lienzo.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    for (const hit of rayo.intersectObjects([plantas.baja, plantas.alta], true)) {
      const m = hit.object.material;
      // solo cuentan suelos y muebles: los muros (que el rayo ve enteros aunque estén cortados), los tabiques y su
      // pintura son de dos estancias a la vez; el vidrio y las tapas del corte, de ninguna
      if (!m || m.transparent || m === MAT.corte || m.clippingPlanes || matsMuro.has(m)) continue;
      let o = hit.object; while (o && !o.userData.planta) o = o.parent;
      if (!o) continue;
      local.copy(hit.point); o.worldToLocal(local);
      const x = local.x + CX, z = CZ - local.z;
      const e = estancias.find(e => e.planta === o.userData.planta && dentroDe(e.poligono, x, z));
      if (e) return e;
    }
    return null;
  }
  let arrastre = null;
  lienzo.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    arrastre = { x: ev.clientX, y: ev.clientY, giro: giroObj, movido: false, id: ev.pointerId };
  });
  lienzo.addEventListener('pointermove', ev => {
    if (arrastre && arrastre.id === ev.pointerId) {
      const dx = ev.clientX - arrastre.x;
      if (!arrastre.movido && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(ev.clientY - arrastre.y)) { arrastre.movido = true; lienzo.setPointerCapture(ev.pointerId); lienzo.classList.add('girando'); }
      if (arrastre.movido) { giroObj = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, arrastre.giro - dx * .006)); pedir(); }
      return;
    }
    if (ev.pointerType === 'mouse') { const e = estanciaEn(ev.clientX, ev.clientY); resaltar(e); lienzo.style.cursor = e && (e.foto || e.apto !== apto) ? 'pointer' : 'grab'; }
  });
  const soltar = ev => {
    if (!arrastre || arrastre.id !== ev.pointerId) return;
    const fue = arrastre; arrastre = null; lienzo.classList.remove('girando');
    if (ev.type === 'pointerup' && !fue.movido) { const e = estanciaEn(ev.clientX, ev.clientY); if (e) abrirFotos(e, e.boton.tagName === 'BUTTON' ? e.boton : lienzo); }
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  lienzo.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && !arrastre) resaltar(null); });

  new ResizeObserver(medir).observe(caja3);
  new IntersectionObserver(es => { enPantalla = es[es.length - 1].isIntersecting; if (enPantalla) { leerScroll(); pedir(); } }).observe(caja3);
  addEventListener('scroll', leerScroll, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });

  // ---------- todo lo quieto, fundido por material (de ~750 mallas a ~150 llamadas de dibujo) ----------
  function fundir(planta) {
    planta.updateMatrixWorld(true);
    const inv = planta.matrixWorld.clone().invert(), grupos = new Map(), m4 = new THREE.Matrix4();
    planta.traverse(o => {
      if (!o.isMesh) return;
      for (let p = o.parent; p && p !== planta; p = p.parent) if (p.userData.mueve) return;
      if (!grupos.has(o.material)) grupos.set(o.material, []);
      grupos.get(o.material).push(o);
    });
    for (const [m, lista] of grupos) {
      if (lista.length < 2) continue;
      const pos = [], nor = [], uv = [];
      for (const o of lista) {
        const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
        pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
        uv.push(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2));
        g.dispose();
      }
      const junta = arrs => { const out = new Float32Array(arrs.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of arrs) { out.set(a, k); k += a.length; } return out; };
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(junta(pos), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(junta(nor), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(junta(uv), 2));
      const malla = new THREE.Mesh(geo, m);
      malla.castShadow = lista.some(o => o.castShadow); malla.receiveShadow = true;
      planta.add(malla);
      for (const o of lista) o.removeFromParent();
    }
  }
  fundir(plantas.baja); fundir(plantas.alta);

  ponerApto(apto);
  apagado = { ...apagadoObj };
  medir(); leerScroll();
  abrir = abrirObj;
  ponerAlta(abrir); encuadrar();
  renderer.compile(escena, camara);
  figura.classList.add('con-3d');
  pedir();
}
