/* Prueba de «La casa por dentro» SIN navegador ni WebGL: monta js/dentro.js en Node con un DOM de mentira y un
   renderer falso, y vuelca la escena (triángulos en el mundo, con su color) tal como se pintaría en varios estados,
   para que scripts/casa-dentro-prueba.py la pinte por software (ref/casa-prueba/dentro-*.jpg).
   Uso: node --no-warnings scripts/casa-dentro-prueba.mjs  (escribe ref/raw/casa-dentro-escena-*.json) */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import(pathToFileURL(path.join(RAIZ, 'js/mundo/vendor/three.module.min.js')).href);

// ---------- un DOM de mentira, lo justo ----------
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const elemento = (tag = 'div') => {
  const hijos = [], clases = new Set();
  const el = {
    tagName: tag.toUpperCase(), hidden: false, style: {}, dataset: {}, width: 300, height: 150, textContent: '', title: '',
    clientWidth: 0, clientHeight: 0,
    classList: { add: c => clases.add(c), remove: c => clases.delete(c), contains: c => clases.has(c), toggle: (c, f) => (f ?? !clases.has(c)) ? clases.add(c) : clases.delete(c) },
    getContext: () => (tag === 'canvas' ? ctx2d : null), toDataURL: () => 'data:image/png;x',
    setAttribute() {}, addEventListener() {}, removeEventListener() {}, setPointerCapture() {},
    append: (...h) => hijos.push(...h), prepend: (...h) => hijos.unshift(...h), remove() {}, hijos,
    querySelector: s => (s === '[data-dentro]' ? lienzoCaja : s === '.dentro-rotulos' ? capa : null),
    getBoundingClientRect: () => ({ top: 0, left: 0, width: el.clientWidth, height: el.clientHeight }),
    scrollIntoView() {},
  };
  return el;
};
const figura = elemento('figure'), lienzoCaja = elemento('div'), capa = elemento('div');
lienzoCaja.clientWidth = 960; lienzoCaja.clientHeight = 600;
const oyentes = {}, ros = [];
Object.assign(globalThis, {
  window: globalThis, self: globalThis,
  document: { getElementById: id => (id === 'dentro' ? figura : null), createElement: elemento, createElementNS: (ns, t) => elemento(t), addEventListener() {}, hidden: false },
  location: { search: '' }, innerHeight: 800, innerWidth: 1280, devicePixelRatio: 1,
  matchMedia: q => ({ matches: q.includes('reduced-motion') }),     // movimiento reducido: las plantas ya separadas
  IntersectionObserver: class { constructor(f) { this.f = f; } observe() { this.f([{ isIntersecting: true }]); } disconnect() {} },
  ResizeObserver: class { constructor(f) { ros.push(f); } observe() {} },
  requestAnimationFrame: f => { pendientes.push(f); return 1; },
  addEventListener: (t, f) => { (oyentes[t] ||= []).push(f); },
  dispatchEvent: ev => (oyentes[ev.type] || []).forEach(f => f(ev)),
  CustomEvent: class { constructor(type, o = {}) { this.type = type; this.detail = o.detail; } },
  performance: { now: () => 0 },
  fetch: async u => ({ ok: true, json: async () => JSON.parse(readFileSync(path.join(RAIZ, u.split('?')[0]), 'utf8')) }),
});
try { Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true }); } catch {}
const pendientes = [];

// ---------- el renderer falso: guarda la escena y la cámara de cada pintada ----------
let ultima = null;
class Renderer {
  constructor() { this.shadowMap = {}; this.domElement = elemento('canvas'); }
  setPixelRatio() {} setSize() {} compile() {}
  render(escena, camara) { ultima = { escena, camara }; }
}
globalThis.__THREE = { ...THREE, WebGLRenderer: Renderer, TextureLoader: class { load() { const t = new THREE.Texture(); return t; } } };
// dentro.js tal cual, con su import de Three cambiado por el de mentira (y webgl «disponible»)
let fuente = readFileSync(path.join(RAIZ, 'js/dentro.js'), 'utf8')
  .replace("import('./mundo/vendor/three.module.min.js')", 'Promise.resolve(globalThis.__THREE)')
  .replace('function hayWebGL() {', 'function hayWebGL() { return true;');
await import('data:text/javascript;base64,' + Buffer.from(fuente).toString('base64'));
const esperar = async () => { for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 5)); while (pendientes.length) pendientes.shift()(16 * (i + 1)); } };
await esperar();
if (!ultima) { console.error('no se ha pintado nada'); process.exit(1); }

function volcar(nombre, { giro = null } = {}) {
  const { escena, camara } = ultima;
  escena.updateMatrixWorld(true); camara.updateMatrixWorld(true);
  const tris = [], cols = [];
  const v = new THREE.Vector3(), c = new THREE.Color();
  let mallas = 0, nTri = 0;
  escena.traverse(o => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    let vis = true; for (let p = o.parent; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) return;
    const m = o.material; if (!m || m.isShadowMaterial) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : pos.count;
    mallas++; nTri += n / 3;
    // color en sRGB; lo que lleva textura de canvas, un color medio a mano
    c.copy(m.color || new THREE.Color(1, 1, 1));
    if (m.map && m.color && m.color.r > .99 && m.color.g > .99) c.set(m.map === undefined ? '#999' : '#b08a6a');
    const hex = c.getHexString(THREE.SRGBColorSpace), alfa = m.transparent ? m.opacity : 1;
    const corte = m.clippingPlanes && m.clippingPlanes[0] ? m.clippingPlanes[0].constant : null;
    for (let i = 0; i < n; i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); t.push(+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)); }
      if (corte == null) { tris.push(t); cols.push([hex, alfa]); continue; }
      // el corte de los muros (y ≤ corte), recortando el triángulo como lo hace el sombreador
      const P = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]], out = [];
      for (let k = 0; k < 3; k++) {
        const A = P[(k + 2) % 3], B = P[k], ia = A[1] <= corte, ib = B[1] <= corte;
        if (ia !== ib) { const f = (corte - A[1]) / (B[1] - A[1]); out.push(A.map((q, j) => q + (B[j] - q) * f)); }
        if (ib) out.push(B);
      }
      for (let k = 1; k + 1 < out.length; k++) { tris.push([...out[0], ...out[k], ...out[k + 1]].map(q => +q.toFixed(3))); cols.push([hex, alfa]); }
    }
  });
  const rot = capa.hijos.filter(b => !b.hidden).map(b => ({ texto: b.textContent, t: b.style.transform || '', oculto: b.style.visibility === 'hidden', boton: b.tagName === 'BUTTON' }));
  writeFileSync(path.join(RAIZ, 'ref/raw', `casa-dentro-escena-${nombre}.json`), JSON.stringify({
    tris, cols, rotulos: rot, ancho: lienzoCaja.clientWidth, alto: lienzoCaja.clientHeight,
    vista: camara.matrixWorldInverse.elements, proy: camara.projectionMatrix.elements,
  }));
  console.log(nombre, 'mallas', mallas, 'triángulos', Math.round(nTri), 'rótulos', rot.length, rot.filter(r => r.oculto).length, 'fuera de cuadro');
}
volcar('maria');
// cambia a Esperanza, como lo haría el selector de Web
globalThis.CANTERA.estado = { apto: 'esperanza' };
dispatchEvent(new CustomEvent('cantera:apto', { detail: { apto: 'esperanza' } }));
await esperar();
volcar('esperanza');
// en vertical (móvil)
lienzoCaja.clientWidth = 400; lienzoCaja.clientHeight = 560;
ros.forEach(f => f());
await esperar();
volcar('vertical');
