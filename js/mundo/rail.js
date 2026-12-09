/* ------------------------------------------------------------------
   El raíl de la cámara, sin DOM (lo usan escena.js, scripts/mundo-prueba.mjs
   y scripts/mundo-previa.mjs, así que las pruebas miden el mismo raíl que
   pinta el navegador).

   - Los puntos salen de img/terreno/terreno.json (scripts/terreno.py): la
     portada (parada 0, la casa desde el jardín del SE, baja), «Cómo llegar»
     (1, alta, desde el sur-sureste) y las paradas 2–6 alrededor de la casa
     (data/mundo-rail.json). La parada 2 es la cámara de la foto de la fachada
     (data/casa-foto.json, de Casa): se pone aquí, al cargar, para que un
     cambio de Casa no obligue a rehacer el terreno.
   - s (0…6) avanza a velocidad constante entre paradas (longitud de arco).
   - Encaje de la portada: en s = 0 la casa va a un lado del título sin girar
     la cámara (se corre el centro óptico con setViewOffset); se deshace
     entre s = 0 y 0,55.
   - Encaje con la foto: cerca de s = 2, el centro óptico de la cámara va al
     centro de la foto (que pone Web en el HTML) y su campo vertical es el de
     la foto en el alto con que se ve (setViewOffset). Fuera, cámara normal.

   Marco del mundo: x este, z sur (UTM 30), y = cota − cota del solar.
   ------------------------------------------------------------------ */
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** La cámara se queda quieta en el punto de vista de la foto de s = 2 a s = 2,45 (lo que dura la foto en la
    página); el resto del tramo 2→3 va de 2,45 a 3. sRail pasa la s de la página a la del raíl. */
export const PAUSA_FOTO = [2, 2.45];
export const sRail = s => s <= PAUSA_FOTO[0] || s >= 3 ? s : s < PAUSA_FOTO[1] ? PAUSA_FOTO[0] : 2 + (s - PAUSA_FOTO[1]) / (3 - PAUSA_FOTO[1]);
/** cuánto manda la foto en el encaje de la cámara (0 lejos, 1 en la parada 2); s de la página */
export const pesoFoto = s => suave(1.55, 1.95, s) * (1 - suave(2.45, 2.7, s));
/** opacidad propuesta para la foto real sobre el 3D (s de la cámara, ya suavizada): entra al llegar al
    punto de vista y se va mientras sube la hoja de los apartamentos */
export const fundidoFoto = s => suave(1.88, 1.99, s) * (1 - suave(2.15, 2.45, s));

/** La portada: dónde cae el centro óptico (fracción de la pantalla) y el campo vertical. En apaisado, la casa a la
    derecha del título (que va abajo a la izquierda); en vertical, centrada y arriba, con más campo para que quepa la
    fachada de escorzo (la portada se hace desde la calleja, a 14 m). */
export const HERO = { apaisado: { x: .68, y: .46 }, vertical: { x: .45, y: .34, fov: 82 }, hasta: .55 };
/** La obra de la casa (ENCARGO: «baja al pueblo y barre por delante mientras se levanta»): terminada en la portada;
    desde lo alto de «Cómo llegar» (s 0,6–1,06, a cientos de metros, donde no se distingue) se quita, y se levanta
    entre s = 1,06 y 1,94 (las mismas s que la fachada del plan B), con el dibujo a línea delante al principio.
    Con «sin movimiento» o la versión sobria, terminada siempre. */
export const obraDe = (s, quieta = false) => quieta ? 1 : s <= .6 ? 1 : s < 1.06 ? 1 - suave(.6, .95, s) : suave(1.06, 1.94, s);
export const dibujoDe = (s, quieta = false) => quieta ? 0 : suave(.95, 1.12, s) * (1 - suave(1.45, 1.9, s));
/** cuánto manda el encaje de la portada (1 en s = 0, 0 desde s = 0,55) */
export const pesoHero = s => 1 - suave(0, HERO.hasta, s);
/** La ruta de Pola (AS-117 y SC-1) dibujada en «Cómo llegar» (meta.carretera): entra al subir hacia la toma alta y se va al bajar al pueblo */
export const pesoCinta = s => suave(.45, .85, s) * (1 - suave(1.15, 1.45, s));
/** medio ancho de la cinta (m) a d metros de la cámara de la parada 1: se lee igual de cerca (Rioseco) que de lejos (Pola) */
export const medioAnchoCinta = d => 2 + d / 250;
/** la proporción por debajo de la cual la pantalla se trata como vertical (la misma que el campo base de escena.js) */
export const VERTICAL = .8;

/** El punto de vista de la foto, pasado al marco del mundo (y desde la cota del solar = y del grupo de la casa). */
export function poseFoto(foto) {
  return { pos: foto.pos.slice(), mira: foto.mira.slice(), fov: foto.fov, aspecto: foto.aspecto || (foto.ancho / foto.alto), alabeo: foto.alabeo_grados || 0 };
}

/**
 * Monta el raíl. meta = terreno.json; foto = data/casa-foto.json (o la provisional).
 * Devuelve las curvas y las funciones puras que usa la escena: tDeS (s del raíl → t), sDeT y las paradas.
 */
export function crearRail(THREE, meta, foto) {
  const cota = meta.casa.cota;
  const rail = meta.rail.map(r => ({ ...r, p: r.p.slice(), m: r.m.slice() }));
  const i2 = rail.findIndex(r => r.parada === 2);
  if (foto && i2 >= 0) {
    const f = poseFoto(foto);
    rail[i2].p = [f.pos[0], f.pos[1] + cota, f.pos[2]];
    rail[i2].m = [f.mira[0], f.mira[1] + cota, f.mira[2]];
  }
  const aMundo = p => new THREE.Vector3(p[0], p[1] - cota, p[2]);
  const pts = rail.map(r => aMundo(r.p)), mir = rail.map(r => aMundo(r.m));
  const riel = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const mirada = new THREE.CatmullRomCurve3(mir, false, 'centripetal');
  const N = pts.length;
  const iParada = [];
  rail.forEach((r, i) => { if (r.parada != null) iParada[r.parada] = i; });
  const MUESTRAS = 6000, largo = new Float32Array(MUESTRAS + 1);
  { const a = new THREE.Vector3(), b = new THREE.Vector3(); riel.getPoint(0, a);
    for (let i = 1; i <= MUESTRAS; i++) { riel.getPoint(i / MUESTRAS, b); largo[i] = largo[i - 1] + a.distanceTo(b); a.copy(b); } }
  const largoEn = t => { const f = t * MUESTRAS, i = Math.floor(f); return i >= MUESTRAS ? largo[MUESTRAS] : largo[i] + (largo[i + 1] - largo[i]) * (f - i); };
  const tDeLargo = L => { let lo = 0, hi = MUESTRAS; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (largo[m] < L) lo = m; else hi = m; } const f = (L - largo[lo]) / Math.max(1e-6, largo[hi] - largo[lo]); return (lo + f) / MUESTRAS; };
  const Lp = iParada.map(i => largoEn(i / (N - 1)));
  /** s del raíl (0…6, sin la pausa de la foto) → parámetro de la curva */
  const tDeS = s => { s = Math.min(6, Math.max(0, s)); const k = Math.min(5, Math.floor(s)); return tDeLargo(Lp[k] + (Lp[k + 1] - Lp[k]) * (s - k)); };
  const sDeT = t => { const L = largoEn(t); let k = 0; while (k < 5 && L > Lp[k + 1]) k++; return Math.min(6, k + (L - Lp[k]) / Math.max(1e-6, Lp[k + 1] - Lp[k])); };
  return { riel, mirada, tDeS, sDeT, rail, iParada, largoTotal: largo[MUESTRAS], Lp };
}

/**
 * El encaje de la portada (función pura): con s ≤ 0,55, el centro óptico va de HERO (s = 0) al centro de la pantalla
 * (s = 0,55) y el campo, del de HERO al normal. Devuelve lo mismo que encaje(); w = 0 fuera.
 */
export function encajeHero(s, W, H, fovBase) {
  const w = pesoHero(s);
  if (w <= 0 || !W || !H) return { w: 0, px: W / 2, py: H / 2, fovV: fovBase };
  const v = W / H < VERTICAL, h = v ? HERO.vertical : HERO.apaisado, fov = v ? HERO.vertical.fov : fovBase;
  return { w, px: W / 2 + (h.x - .5) * W * w, py: H / 2 + (h.y - .5) * H * w, fovV: Math.exp(Math.log(fovBase) + (Math.log(fov) - Math.log(fovBase)) * w) };
}

/**
 * El encaje de la pantalla: dónde cae el centro óptico (px, py) y el campo vertical de la pantalla entera (fovV).
 * Cerca de s = 0, el de la portada (encajeHero); cerca de s = 2, el de la foto.
 * rectFoto = {x, y, w, h} de la foto tal como se ve (en px del lienzo), o null. fovBase: el campo normal.
 */
export function encaje(s, W, H, fovBase, foto, rectFoto) {
  if (s < HERO.hasta) return encajeHero(s, W, H, fovBase);
  const w = rectFoto && rectFoto.h > 20 && foto ? pesoFoto(s) : 0;
  if (w <= 0) return { w: 0, px: W / 2, py: H / 2, fovV: fovBase };
  const fv = 2 * Math.atan(Math.tan(foto.fov * Math.PI / 360) * H / rectFoto.h) * 180 / Math.PI;
  const px = W / 2 + (rectFoto.x + rectFoto.w / 2 - W / 2) * w, py = H / 2 + (rectFoto.y + rectFoto.h / 2 - H / 2) * w;
  return { w, px, py, fovV: Math.exp(Math.log(fovBase) + (Math.log(fv) - Math.log(fovBase)) * w) };
}

/** Aplica el encaje a una PerspectiveCamera (después de lookAt). alabeo en grados (giro de la foto). */
export function aplicarEncaje(camara, e, W, H, alabeo = 0) {
  if (e.w <= 0) {
    if (camara.view && camara.view.enabled) camara.clearViewOffset();
    if (camara.fov !== e.fovV || camara.aspect !== W / H) { camara.fov = e.fovV; camara.aspect = W / H; camara.updateProjectionMatrix(); }
    return;
  }
  const fw = 2 * Math.max(e.px, W - e.px), fh = 2 * Math.max(e.py, H - e.py);
  camara.fov = 2 * Math.atan(Math.tan(e.fovV * Math.PI / 360) * fh / H) * 180 / Math.PI;
  camara.aspect = fw / fh;
  camara.setViewOffset(fw, fh, fw / 2 - e.px, fh / 2 - e.py, W, H);   // llama a updateProjectionMatrix
  if (alabeo) camara.rotateZ(alabeo * Math.PI / 180 * e.w);
}

/** El rectángulo de la imagen tal como se ve dentro de su caja (object-fit cover/contain), relativo al lienzo. */
export function rectDeImagen(img, lienzoRect) {
  const r = img.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const nw = img.naturalWidth || +img.dataset.ancho || 0, nh = img.naturalHeight || +img.dataset.alto || 0;
  let w = r.width, h = r.height, x = r.left, y = r.top;
  if (nw && nh) {
    const fit = getComputedStyle(img).objectFit;
    if (fit === 'cover' || fit === 'contain') {
      const k = (fit === 'cover' ? Math.max : Math.min)(r.width / nw, r.height / nh);
      w = nw * k; h = nh * k;
      const [ox, oy] = (getComputedStyle(img).objectPosition || '50% 50%').split(' ').map(v => v.endsWith('%') ? parseFloat(v) / 100 : .5);
      x = r.left + (r.width - w) * ox; y = r.top + (r.height - h) * (oy ?? .5);
    }
  }
  return { x: x - lienzoRect.left, y: y - lienzoRect.top, w, h };
}
