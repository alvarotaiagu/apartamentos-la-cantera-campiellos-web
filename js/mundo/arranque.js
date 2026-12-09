/* ------------------------------------------------------------------
   Lo único del mundo que carga la página. Decide:
     - plan B 2D (sin WebGL2, con movimiento reducido, con ahorro de
       datos o con ?sin-3d): el paisaje dibujado, sin Three.js;
     - 3D: en cuanto se pinta el póster (o a los 900 ms), importa escena.js.
   El plan B se pinta siempre primero; encima, mientras carga el 3D, el póster
   (la foto de la calleja, .mundo-poster) y el aviso «Montando el valle…».
   Si el 3D falla en cualquier punto, se queda el plan B (clase sin-3d).
   ------------------------------------------------------------------ */
import { iniciarPlanB } from './planb.js';
import { rotulo, diaDe, horasDe, hhmm, ESTACION_HOY } from './sol.js';

const VERSION = '1';
const raiz = document.documentElement;
const mundo = document.getElementById('mundo');

function hayWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}
/** Chrome sin aceleración por hardware pinta WebGL con la CPU (SwiftShader): el valle no va fluido */
function sinTarjeta() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl && gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(r);
  } catch (e) { return false; }
}
const q = new URLSearchParams(location.search);
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ahorro = navigator.connection && navigator.connection.saveData;
const movil = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
// ?ligera: versión para comparar (sin giro con el ratón, árboles del valle sencillos, 2D sin tarjeta gráfica)
const ligera = q.has('ligera');
let motivo = null;
if (q.has('sin-3d')) motivo = 'pedido';
else if (reducido) motivo = 'movimiento-reducido';
else if (ahorro) motivo = 'ahorro-de-datos';
else if (!hayWebGL2()) motivo = 'sin-webgl';
else if (ligera && sinTarjeta()) motivo = 'sin-tarjeta-grafica';

const planB = iniciarPlanB({ version: VERSION });
const A = (window.CANTERA = window.CANTERA || {});
A.mundo = Object.assign(A.mundo || {}, { motivo, planB });

function sin3d(m) {
  raiz.classList.add('sin-3d');
  raiz.classList.remove('con-3d-pendiente');
  mundo.dataset.motivo = m;
  A.mundo.motivo = m;
  dispatchEvent(new CustomEvent('cantera:sin-3d', { detail: { motivo: m } }));
}

if (motivo) sin3d(motivo);
else {
  raiz.classList.add('con-3d-pendiente');
  const arrancar = () => {
    import('./escena.js?v=' + VERSION)
      .then(m => m.crearMundo({ contenedor: mundo, movil, ligera, version: VERSION, inicial: A.estado || {} }))
      .then(api => {
        A.mundo.api = api;
        raiz.classList.remove('con-3d-pendiente');
        raiz.classList.add('con-3d');
        dispatchEvent(new CustomEvent('cantera:3d', { detail: api }));
      })
      .catch(err => { console.warn('El 3D no ha podido cargar; se queda el plan B.', err); sin3d('error'); });
  };
  // Antes esperaba a `load` y al tiempo libre: varios segundos de plan B. Ahora arranca en cuanto el póster (la foto
  // de la calleja, prioridad alta) está pintado o, como mucho, a los 900 ms: el titular y el póster ya han salido y
  // la descarga del valle no les quita sitio.
  let ido = false;
  const ir = () => { if (ido) return; ido = true; requestAnimationFrame(() => setTimeout(arrancar, 0)); };
  const poster = document.getElementById('poster-img');
  if (!poster || poster.complete) ir();
  else { poster.addEventListener('load', ir, { once: true }); poster.addEventListener('error', ir, { once: true }); }
  setTimeout(ir, 900);
}

// si el navegador se queda sin contexto WebGL (móvil con poca memoria), vuelve el plan B
addEventListener('cantera:3d-perdido', () => {
  mundo.querySelector('.mundo-lienzo')?.remove();
  mundo.classList.remove('con-3d');
  raiz.classList.remove('con-3d');
  const ex = document.getElementById('explorar'); if (ex) ex.hidden = true;
  sin3d('contexto-perdido');
});

// ---------- el rótulo de la hora (y la tira de datos de la versión sobria) ----------
const hora = document.getElementById('hora');
const [hDia, hHora, hCielo] = hora ? hora.children : [];
const dTramo = document.querySelector('[data-diario="tramo"]'), dSol = document.querySelector('[data-diario="sol"]');
const NOMBRES = ['Portada', 'Cómo llegar', 'La casa', 'Los apartamentos', 'El entorno', 'Servicios', 'Reservar'];
let est = (A.estado && A.estado.estacion) || ESTACION_HOY;
let sAct = (A.estado && A.estado.s) || 0, ultimo = '';
function rotular() {
  const dia = diaDe(est), r = rotulo(sAct, dia, est), k = Math.round(sAct);
  const clave = r.dia + r.hora + r.cielo + k;
  if (clave === ultimo) return;
  ultimo = clave;
  if (hDia) { hDia.textContent = r.dia; hHora.textContent = r.hora; hCielo.textContent = r.cielo; }
  // la tira de la versión sobria (mando de maqueta)
  if (dTramo) dTramo.textContent = `Parada ${k} de 6 · ${NOMBRES[k]}`;
  if (dSol) { const h = horasDe(dia); dSol.textContent = `Ese día el sol sale a las ${hhmm(h.sale)} y se pone a las ${hhmm(h.pone)}`; }
}
addEventListener('cantera:recorrido', e => { sAct = e.detail.s; rotular(); });
addEventListener('cantera:estacion', e => { est = e.detail.estacion; ultimo = ''; rotular(); });
rotular();
