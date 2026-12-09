/* ------------------------------------------------------------------
   El mundo: una sola escena y una cámara sobre un raíl (rail.js).
   El scroll dice en qué parada estás (s = 0 … 6, lo calcula main.js y
   llega con el evento «cantera:recorrido»); la cámara sigue esa s con
   suavizado y, con ella, la hora del día (sol y luna reales) y el encaje
   de la portada (parada 0) y de la foto (parada 2). La casa está entera
   desde el primer fotograma.
   Solo se pinta cuando algo cambia; nada fuera de pantalla, con la
   pestaña oculta o con una hoja tapando el mundo (data-zona="hoja").
   ------------------------------------------------------------------ */
import * as THREE from './vendor/three.module.min.js';
import { cargarTerreno } from './terreno.js';
import { crearCielo } from './cielo.js';
import { crearCasa } from './casa.js';
const reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
import { crearEntorno } from './entorno.js';
import { crearPueblo } from './pueblo.js';
import { crearRail, sRail, pesoFoto, fundidoFoto, encaje, aplicarEncaje, rectDeImagen, suave, HERO, pesoCinta, medioAnchoCinta, obraDe, dibujoDe } from './rail.js';
import { sol, luna, instante, minutoDe, diaDe, ESTACION_HOY } from './sol.js';
import { css } from './luz.js';

const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

export async function crearMundo({ contenedor, movil, ligera = false, version, base = 'img/terreno/', inicial = {} }) {
  const v = version ? '?v=' + version : '';
  const q = new URLSearchParams(location.search);
  const lienzo = document.createElement('canvas');
  lienzo.className = 'mundo-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); dispatchEvent(new CustomEvent('cantera:3d-perdido')); });
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: !movil, powerPreference: 'high-performance', alpha: false });
  const DPR_MAX = movil ? 1.25 : 1.5;
  let dpr = Math.min(DPR_MAX, devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(50, 1, .5, 30000);

  // ---------- el mundo ----------
  const [T, foto] = await Promise.all([
    cargarTerreno(THREE, { base, movil, ligera, version, renderer }),
    json('data/casa-foto.json' + v).catch(() => json('data/casa-foto-provisional.json' + v)).catch(() => null),
  ]);
  const { meta, alturaEn } = T;
  escena.add(T.grupo);
  // la casa (de Casa): su grupo va en el marco de la huella, con y = 0 en el suelo al pie de la fachada SE, que es la
  // cota del solar (meta.casa.cota, la media del MDT a lo largo de ese pie) = y = 0 del mundo; así que va en el origen,
  // sin girar. Si Casa pone su y = 0 en otro punto, lo dice en casa.y0 (metros sobre la cota del solar)
  const casa = crearCasa(THREE, { alturaEn, movil, ligera });
  casa.grupo.position.set(0, casa.y0 || 0, 0);
  escena.add(casa.grupo);
  casa.grupo.updateMatrixWorld(true);
  const cajaCasa = new THREE.Box3().setFromObject(casa.grupo);
  const centro = cajaCasa.isEmpty() ? [0, 0, -5] : cajaCasa.getCenter(new THREE.Vector3()).setY(0).toArray();
  const cielo = crearCielo(THREE, { escena, renderer, movil, conv: meta.casa.convergencia || 0, centro });
  const entorno = crearEntorno(THREE, { meta, alturaEn, arboles: T.arboles, movil, ligera });
  escena.add(entorno.grupo);
  const pueblo = crearPueblo(THREE, { meta, movil, alturaEn });
  escena.add(pueblo.grupo);

  // ---------- el raíl ----------
  const R = crearRail(THREE, meta, foto);
  const centroCasa = new THREE.Vector3(centro[0], 3, centro[2]);

  // ---------- «Cómo llegar»: la ruta de Pola de Laviana (AS-387 y AS-117 por el valle del Nalón) y la SC-1 que sube de
  // Rioseco a Campiellos, como una cinta de color pegada al relieve (meta.carretera = [x, z, tramo]; tramo 2 = la SC-1,
  // más ancha y más viva) ----------
  const cinta = (() => {
    const c = meta.carretera || [];
    if (c.length < 2) return null;
    const cam1 = R.riel.getPoint(R.tDeS(1), new THREE.Vector3());
    const pts = [];   // cada 8 m como mucho, para que siga el relieve
    for (let i = 0; i < c.length - 1; i++) {
      const [ax, az, ka] = c[i], [bx, bz] = c[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
      for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, ka]);
    }
    pts.push(c[c.length - 1]);
    const COL = [new THREE.Color('#f3dcb4'), new THREE.Color('#f6c27e'), new THREE.Color('#ff9b3f')];
    const pos = new Float32Array(pts.length * 6), col = new Float32Array(pts.length * 6), idx = [];
    pts.forEach(([x, z, k], i) => {
      const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      const tx = nx - px, tz = nz - pz, l = Math.hypot(tx, tz) || 1;
      const h = medioAnchoCinta(Math.hypot(x - cam1.x, z - cam1.z)) * (k === 2 ? 1.35 : 1), ox = -tz / l * h, oz = tx / l * h;
      for (const [j, sg] of [[0, 1], [1, -1]]) {
        const X = x + ox * sg, Z = z + oz * sg;
        pos.set([X, alturaEn(X, Z) + 2.5, Z], i * 6 + j * 3);
        col.set([COL[k].r, COL[k].g, COL[k].b], i * 6 + j * 3);
      }
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const malla = new THREE.Mesh(g, mat);
    malla.renderOrder = 3; malla.frustumCulled = false; malla.visible = false;
    escena.add(malla);
    return { malla, mat };
  })();

  // ---------- estado ----------
  let sObj = inicial.s ?? 0, sCam = sObj;
  let estacion = inicial.estacion || ESTACION_HOY, dia = diaDe(estacion);
  const W = { primavera: [1, 0, 0, 0], verano: [0, 1, 0, 0], otono: [0, 0, 1, 0], invierno: [0, 0, 0, 1] };
  const est = new THREE.Vector4(...W[estacion]), estObj = new THREE.Vector4(...W[estacion]);
  T.comun.uEst.value.copy(est);
  entorno.estacion(estacion); pueblo.estacion(estacion);
  const puntero = { x: 0, y: 0 }, punteroS = { x: 0, y: 0 };
  let explorando = false, controles = null, vuelta = 0;
  const poseVuelta = { p: new THREE.Vector3(), m: new THREE.Vector3() };
  const pos = new THREE.Vector3(), mira = new THREE.Vector3();
  let ultimaLuz = '', ultimoMin = -1;
  const casaLuz = { noche: 0 };
  let sombraPendiente = true, desdeSombra = 0;

  function ponerHora(s) {
    const m = minutoDe(s, dia);
    const clave = estacion + Math.round(m);
    if (clave === ultimaLuz) return;
    ultimaLuz = clave;
    const f = instante(dia, m), so = sol(f), lu = luna(f);
    const L = cielo.poner(so, lu);
    casaLuz.noche = L.noche;
    // el agua refleja este cielo (en sRGB, como la cúpula) y el sol, si está por encima de los montes
    const A = T.comun;
    A.uAguaHor.value.setRGB(...L.hor); A.uAguaCen.value.setRGB(...L.cen); A.uAguaBrillo.value.setRGB(...L.brillo);
    A.uAguaSol.value.copy(cielo.uniforms.uSol.value); A.uAguaSolI.value = Math.min(1, Math.max(0, so.alt / 6)) * 1.4;
    pueblo.poner({ noche: L.noche });
    if (Math.round(m) !== ultimoMin) { ultimoMin = Math.round(m); sombraPendiente = true; }
    document.documentElement.style.setProperty('--cielo-hor', css(L.hor));
  }

  // ---------- la foto de la parada 2: la pone Web en #foto-casa .foto-hueco (con el aspecto de la foto; la imagen
  // la llena con object-fit: cover) y la funde con --foto; la cámara encaja su centro óptico y su campo en ese hueco ----------
  // (se mide la imagen, no su caja: en horizontal la foto llena la pantalla con object-fit: cover)
  const fotoEl = () => contenedor.querySelector('#foto-casa .foto-hueco img, [data-mundo-foto]');
  let fotoUltimo = -1, fotoVis = 0, dFoto = 99;
  // la foto solo entra con la cámara parada en su sitio (a menos de un metro): si entra mientras la cámara aún
  // barre la fachada, se ve una foto pegada encima de otra vista. Y entra con el tiempo, no de golpe.
  const posFoto = foto ? R.riel.getPoint(R.tDeS(2), new THREE.Vector3()) : null;

  // ---------- tamaño (la barra del móvil no rehace el búfer) ----------
  let anchoV = 0, altoV = 0, fovBase = 50;
  function medir(forzar) {
    const w = contenedor.clientWidth, h = contenedor.clientHeight;
    if (!w || !h) return;
    if (!forzar && w === anchoV && Math.abs(h - altoV) < 160) return;
    anchoV = w; altoV = h;
    renderer.setSize(w, h, false);
    // en vertical, se abre el campo para que la casa quepa a lo ancho
    fovBase = w / h < .8 ? 62 : 50;
    camara.aspect = w / h; camara.fov = fovBase; camara.updateProjectionMatrix();
    pedir();
  }
  new ResizeObserver(() => medir(false)).observe(contenedor);

  // ---------- cuándo se pinta ----------
  let enPantalla = true, tapado = document.documentElement.dataset.zona === 'hoja', estuvoTapado = tapado;
  new IntersectionObserver(es => { enPantalla = es[es.length - 1].isIntersecting; pedir(); }).observe(contenedor);
  new MutationObserver(() => {
    const t = document.documentElement.dataset.zona === 'hoja';
    if (t !== tapado) { tapado = t; if (t) estuvoTapado = true; pedir(); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-zona'] });

  // ---------- ?fps: contador en pantalla ----------
  let fpsEl = null, fpsT = [];
  if (q.has('fps')) {
    fpsEl = document.createElement('div');
    fpsEl.setAttribute('aria-hidden', 'true');
    fpsEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;font:12px/1.3 ui-monospace,monospace;background:rgba(0,0,0,.65);color:#fff;padding:4px 7px;border-radius:4px;pointer-events:none;white-space:pre';
    document.body.append(fpsEl);
  }

  // ---------- bucle (solo cuando hace falta) ----------
  let vivo = false, ultimo = 0, primer = true, sombras = true, roto = false;
  const tiempos = []; let escalon = 0;
  function pedir() { if (!roto && !vivo && !document.hidden && enPantalla && (!tapado || primer)) { vivo = true; ultimo = performance.now(); requestAnimationFrame(cuadro); } }
  function bajarCalidad() {
    escalon++;
    if (escalon === 1 && dpr > 1) { dpr = Math.max(1, dpr - .25); renderer.setPixelRatio(dpr); medir(true); }
    else if (escalon <= 2 && sombras) { sombras = false; renderer.shadowMap.enabled = false; escena.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    else if (escalon <= 3) { entorno.grupo.children.forEach(m => { if (m.isInstancedMesh && m.count > 2000) m.count = Math.floor(m.count * .5); }); }
    else if (dpr > .75) { dpr = .75; renderer.setPixelRatio(dpr); medir(true); }
    contenedor.dataset.calidad = escalon;
  }

  function cuadro(ahora) {
    try { fotograma(ahora); }
    catch (err) {
      vivo = false; roto = true;
      console.error('El 3D ha fallado al pintar; vuelve el plan B.', err);
      dispatchEvent(new CustomEvent('cantera:3d-perdido'));
    }
  }
  function fotograma(ahora) {
    const dt = Math.min(.1, (ahora - ultimo) / 1000); ultimo = ahora;
    let moviendo = false;
    // tras una hoja (parada 3), la cámara aparece donde toca: no vuela por debajo de la hoja
    if (estuvoTapado && !tapado) { sCam = sObj; estuvoTapado = false; }

    if (explorando) {
      controles.update();
      moviendo = true;
      dFoto = 99;
    } else {
      const k = 1 - Math.exp(-dt * 3.4);
      sCam += (sObj - sCam) * k;
      if (Math.abs(sObj - sCam) < 2e-5) sCam = sObj; else moviendo = true;
      const t = R.tDeS(sRail(sCam));
      R.riel.getPoint(t, pos); R.mirada.getPoint(t, mira);
      if (vuelta > 0) {   // de la exploración, de vuelta al raíl
        vuelta = Math.max(0, vuelta - dt / 1.1);
        const f = suave(0, 1, vuelta);
        pos.lerp(poseVuelta.p, f); mira.lerp(poseVuelta.m, f);
        moviendo = true;
      }
      dFoto = posFoto ? pos.distanceTo(posFoto) : 99;
      // nunca bajo el suelo; en la foto, la cámara va a la altura del patinillo (CASA.md): ahí casi no se toca
      const wF = pesoFoto(sCam);
      const suelo = alturaEn(pos.x, pos.z) + 1.4 - 1.25 * wF;
      if (pos.y < suelo) pos.y = suelo;
      camara.position.copy(pos); camara.lookAt(mira);
      // plano cercano según lo lejos que está la casa: corto ante las puertas (a 2 m), largo en la toma alta de
      // «Cómo llegar» (a ~500 m; si no, el valle parpadea)
      camara.near = Math.min(4, Math.max(.3, pos.distanceTo(centroCasa) / 120));
      const el = wF > 0 ? fotoEl() : null;
      const rect = el ? rectDeImagen(el, contenedor.getBoundingClientRect()) : null;
      aplicarEncaje(camara, encaje(sCam, anchoV, altoV, fovBase, foto, rect), anchoV, altoV, foto && sCam >= HERO.hasta ? foto.alabeo_grados || 0 : 0);
      if (!(camara.view && camara.view.enabled)) camara.updateProjectionMatrix();
      if (conVida) aplicarVida();
    }
    cielo.cupula.position.copy(camara.position);

    // estación (fundido)
    const dEst = Math.abs(est.x - estObj.x) + Math.abs(est.y - estObj.y) + Math.abs(est.z - estObj.z) + Math.abs(est.w - estObj.w);
    if (dEst > 1e-3) { est.lerp(estObj, 1 - Math.exp(-dt * 4)); T.comun.uEst.value.copy(est); moviendo = true; }
    else if (!est.equals(estObj)) { est.copy(estObj); T.comun.uEst.value.copy(est); }

    const s = explorando ? sObj : sCam;
    ponerHora(s);
    if (cinta) { const o = Math.round(pesoCinta(s) * .9 * 1000) / 1000; cinta.mat.opacity = o; cinta.malla.visible = o > 0; }
    // la casa: terminada en la portada; se levanta en el tramo 1→2 (rail.js, obraDe); quieta con «sin movimiento» o sobria
    const quieta = reducido || document.documentElement.classList.contains('sobria');
    casa.poner({ obra: obraDe(s, quieta), dibujo: dibujoDe(s, quieta), noche: casaLuz.noche });
    desdeSombra++;
    if (sombraPendiente && (desdeSombra >= 4 || !moviendo)) { renderer.shadowMap.needsUpdate = true; sombraPendiente = false; desdeSombra = 0; }

    // lo que sabe la cámara, para la página: la foto (opacidad propuesta)
    const foObj = fundidoFoto(s) * (1 - suave(.12, 1, dFoto));
    fotoVis += (foObj - fotoVis) * (1 - Math.exp(-dt * (foObj > fotoVis ? 4.5 : 9)));
    if (Math.abs(foObj - fotoVis) < 2e-3) fotoVis = foObj; else moviendo = true;
    const fo = Math.round(fotoVis * 1000) / 1000;
    if (fo !== fotoUltimo) { fotoUltimo = fo; contenedor.style.setProperty('--foto-3d', fo); }
    if (!explorando && moviendo) {
      dispatchEvent(new CustomEvent('cantera:camara', { detail: { s, foto: fo } }));
    }

    renderer.render(escena, camara);
    if (primer) { primer = false; contenedor.classList.add('con-3d'); contenedor.dispatchEvent(new CustomEvent('cantera:3d-listo', { bubbles: true })); }
    // calidad automática: media de 30 fotogramas seguidos en movimiento; por debajo de ~45 fps, baja un escalón
    if (moviendo) {
      tiempos.push(dt * 1000);
      if (tiempos.length >= 30) { const media = tiempos.reduce((a, b) => a + b) / tiempos.length; tiempos.length = 0; if (media > 22 && escalon < 4) bajarCalidad(); }
    }
    if (fpsEl) {
      fpsT.push(ahora); while (fpsT.length && ahora - fpsT[0] > 1000) fpsT.shift();
      const i = renderer.info.render;
      fpsEl.textContent = `${moviendo ? fpsT.length : '—'} fps · calidad ${escalon} · dpr ${dpr}\n${i.calls} llamadas · ${(i.triangles / 1000).toFixed(0)} k triángulos · s ${s.toFixed(3)}`;
    }
    if (moviendo && !document.hidden && enPantalla && !tapado) requestAnimationFrame(cuadro);
    else { vivo = false; tiempos.length = 0; fpsT.length = 0; }
  }

  // ---------- lo que llega de la página ----------
  addEventListener('cantera:recorrido', e => { sObj = e.detail.s; pedir(); });
  addEventListener('cantera:estacion', e => {
    estacion = e.detail.estacion; dia = diaDe(estacion); estObj.set(...W[estacion]);
    entorno.estacion(estacion); pueblo.estacion(estacion);
    ultimaLuz = ''; sombraPendiente = true; pedir();
  });
  addEventListener('cantera:casa-textura', () => pedir());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });

  // un poco de vida con el ratón (no en táctil; en ?ligera, nada): se mueve con CSS la imagen ya pintada, un
  // 6 % más grande para que no asomen los bordes. Cerca de la foto se apaga (la imagen tiene que casar).
  let vidaViva = false, vidaUltimo = 0;
  const conVida = !ligera && matchMedia('(pointer: fine)').matches;
  function aplicarVida() {
    const k = explorando ? 0 : 1 - pesoFoto(sCam);
    lienzo.style.transform = k <= 0 ? 'none' : `translate3d(${(-punteroS.x * 2.4 * k).toFixed(3)}%, ${(punteroS.y * 1.5 * k).toFixed(3)}%, 0) scale(${(1 + .06 * k).toFixed(4)})`;
  }
  function vida(ahora) {
    const k = 1 - Math.exp(-Math.min(.1, (ahora - vidaUltimo) / 1000) * 3.4); vidaUltimo = ahora;
    punteroS.x += (puntero.x - punteroS.x) * k; punteroS.y += (puntero.y - punteroS.y) * k;
    aplicarVida();
    if (!explorando && Math.abs(puntero.x - punteroS.x) + Math.abs(puntero.y - punteroS.y) > 1e-3) requestAnimationFrame(vida);
    else vidaViva = false;
  }
  function moverVida() { if (!vidaViva) { vidaViva = true; vidaUltimo = performance.now(); requestAnimationFrame(vida); } }
  if (conVida) {
    addEventListener('pointermove', e => { if (explorando) return; puntero.x = e.clientX / innerWidth * 2 - 1; puntero.y = -(e.clientY / innerHeight * 2 - 1); moverVida(); }, { passive: true });
  }

  /** Exploración libre (tras el botón): girar y acercar alrededor de lo que se mira. */
  let deseado = false;
  async function explorar(activo) {
    deseado = activo;
    if (activo === explorando) return;
    if (activo) {
      const { OrbitControls } = await import('./vendor/OrbitControls.js');
      if (!deseado || explorando) return;   // se pidió salir (o ya se entró) mientras cargaba
      if (!controles) {
        controles = new OrbitControls(camara, lienzo);
        Object.assign(controles, { enableDamping: true, dampingFactor: .08, minDistance: 8, maxDistance: 2500, maxPolarAngle: Math.PI * .47, zoomSpeed: .8, rotateSpeed: .55 });
      }
      aplicarEncaje(camara, { w: 0, fovV: fovBase }, anchoV, altoV);
      controles.target.copy(mira);
      controles.enabled = true;
      explorando = true;
      lienzo.classList.add('explorando');
      if (conVida) lienzo.style.transform = 'none';
    } else {
      poseVuelta.p.copy(camara.position); poseVuelta.m.copy(controles.target);
      controles.enabled = false;
      explorando = false; vuelta = 1;
      lienzo.classList.remove('explorando');
      if (conVida) moverVida();
    }
    pedir();
  }

  contenedor.prepend(lienzo);
  medir(true);
  // primer fotograma: con la cámara ya en su sitio
  { const t = R.tDeS(sRail(sCam)); R.riel.getPoint(t, pos); R.mirada.getPoint(t, mira); camara.position.copy(pos); camara.lookAt(mira);
    if (anchoV && altoV) aplicarEncaje(camara, encaje(sCam, anchoV, altoV, fovBase, foto, null), anchoV, altoV); }
  renderer.compile(escena, camara);
  pedir();

  return {
    explorar, renderer,
    get calidad() { return escalon; },
    cuenta: { ...entorno.cuenta, ...pueblo.cuenta },
    foto: foto ? (foto.provisional ? 'data/casa-foto-provisional.json' : 'data/casa-foto.json') : null,
  };
}
