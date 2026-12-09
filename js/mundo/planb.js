/* ------------------------------------------------------------------
   Plan B 2D: el mismo hueco que el 3D, dibujado. Es el horizonte REAL
   que se ve desde la casa de Campiellos, de ENE a OSO por el sur (acimut
   60°–240°: lo que mira la fachada, 149°), calculado del MDT05 en
   scripts/terreno.py en tres distancias (la ladera, el valle del Nalón y
   las cumbres de Redes), con el embalse de Rioseco donde de verdad asoma
   y los tejados del pueblo que quedan por debajo; el cielo, el sol y la
   luna de la misma hora y los mismos colores que el 3D (luz.js).
   Sirve de póster mientras carga el 3D y se queda si no hay 3D.
   Con el plan B, «La casa» enseña la fachada que se construye en 2D.
   ------------------------------------------------------------------ */
import { luz, css } from './luz.js';
import { sol, luna, instante, minutoDe, diaDe, ESTACION_HOY } from './sol.js';
import { modelo, fachadaSVG } from './casa-modelo.js';

const AZ0 = 60, AZ1 = 240, ANCHO = 1600, HOR = 500, PXG = 16;
const xAz = az => (az - AZ0) / (AZ1 - AZ0) * ANCHO;
const yAng = a => HOR - a * PXG;
// los prados del valle: verde fresco en primavera, más seco en verano, pardo en otoño; en invierno, nieve (día típico)
const TIERRA = { primavera: [.33, .5, .24], verano: [.36, .45, .23], otono: [.47, .4, .22], invierno: [.86, .88, .9] };
const mezcla = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function iniciarPlanB({ version }) {
  const caja = document.getElementById('plan-b');
  const raiz = document.documentElement;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ini = (window.CANTERA && window.CANTERA.estado) || {};
  let s = ini.s || 0, estacion = ini.estacion || ESTACION_HOY, listo = false, solEl, lunaEl, brilloEl;

  fetch('img/terreno/horizonte.json?v=' + version).then(r => r.json()).then(({ horizonte: H }) => {
    const fuera = y => Math.min(940, Math.max(-20, y));
    const cresta = fila => {
      const p = H.acimut.map((az, i) => `${xAz(az).toFixed(1)},${yAng(fila[i]).toFixed(1)}`);
      return `M-20,${yAng(fila[0]).toFixed(1)} L${p.join(' L')} L${ANCHO + 20},${yAng(fila[fila.length - 1]).toFixed(1)} L${ANCHO + 20},950 L-20,950 Z`;
    };
    let estrellas = '', semilla = 7;
    const r = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) estrellas += `<circle cx="${(r() * ANCHO).toFixed(0)}" cy="${(r() * 380).toFixed(0)}" r="${(.8 + r() * 1.6).toFixed(1)}"/>`;
    // el embalse: por cada acimut, el tramo de agua que se ve (ángulo de arriba y de abajo); un polígono por tramo seguido
    let agua = '';
    const AG = H.agua || [];
    for (let i = 0; i < AG.length;) {
      if (!AG[i]) { i++; continue; }
      let j = i; while (j + 1 < AG.length && AG[j + 1]) j++;
      if (j > i) {
        const arriba = [], abajo = [];
        for (let k = i; k <= j; k++) { arriba.push(`${xAz(H.acimut[k]).toFixed(1)},${fuera(yAng(AG[k][0])).toFixed(1)}`); abajo.unshift(`${xAz(H.acimut[k]).toFixed(1)},${fuera(yAng(AG[k][1]) + 2).toFixed(1)}`); }
        agua += `<path d="M${arriba.join(' L')} L${abajo.join(' L')} Z"/>`;
      }
      i = j + 1;
    }
    // los tejados de abajo (de lejos a cerca): un bloque de pared y su tejado, del color de la ortofoto
    let tejados = '';
    for (const [a0, a1, arriba, base, color] of H.tejados || []) {
      const x0 = xAz(a0), x1 = xAz(a1), yt = fuera(yAng(arriba)), yb = fuera(yAng(base)), yc = yt + (yb - yt) * .38;
      if (x1 - x0 < 1.5 || yb - yt < 1.5) continue;
      tejados += `<path d="M${x0.toFixed(1)},${yb.toFixed(1)} V${yc.toFixed(1)} L${((x0 + x1) / 2).toFixed(1)},${yt.toFixed(1)} L${x1.toFixed(1)},${yc.toFixed(1)} V${yb.toFixed(1)} Z" style="fill:var(--pb-pared)"/>` +
        `<path d="M${(x0 - 1).toFixed(1)},${(yc + 1).toFixed(1)} L${((x0 + x1) / 2).toFixed(1)},${yt.toFixed(1)} L${(x1 + 1).toFixed(1)},${(yc + 1).toFixed(1)} Z" fill="${color}" opacity=".85"/>`;
    }
    // delante, el borde del jardín de la casa (una loma baja)
    const filas = `<path d="M-20 905 Q ${ANCHO * .4} 878 ${ANCHO + 20} 896 V 950 H -20 Z" style="fill:var(--pb-filas)"/>`;
    caja.innerHTML = `<svg viewBox="0 0 ${ANCHO} 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pb-cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--pb-cen)"/><stop offset=".62" style="stop-color:var(--pb-hor)"/></linearGradient>
        <radialGradient id="pb-brillo"><stop offset="0" style="stop-color:var(--pb-brillo);stop-opacity:.75"/><stop offset="1" style="stop-color:var(--pb-brillo);stop-opacity:0"/></radialGradient>
      </defs>
      <rect width="${ANCHO}" height="900" fill="url(#pb-cielo)"/>
      <g class="pb-estrellas" fill="#e8eeff">${estrellas}</g>
      <circle class="pb-brillo" r="260" fill="url(#pb-brillo)"/>
      <circle class="pb-sol" r="22" fill="#fff4dc"/>
      <circle class="pb-luna" r="15" fill="#eef0ea"/>
      <path d="${cresta(H.bandas[2])}" style="fill:var(--pb-lejos)"/>
      <path d="${cresta(H.bandas[1])}" style="fill:var(--pb-medio)"/>
      <path d="${cresta(H.bandas[0])}" style="fill:var(--pb-cerca)"/>
      <g class="pb-agua" style="fill:var(--pb-agua)">${agua}</g>
      <g class="pb-tejados">${tejados}</g>
      <g class="pb-filas">${filas}</g>
    </svg>`;
    solEl = caja.querySelector('.pb-sol'); lunaEl = caja.querySelector('.pb-luna'); brilloEl = caja.querySelector('.pb-brillo');
    listo = true;
    pintar();
  }).catch(() => { /* sin horizonte: queda el degradado del CSS */ });

  function pintar() {
    // se pinta hasta que el 3D enseña su primer fotograma (no basta con que haya cargado)
    if (!listo || caja.parentElement.classList.contains('con-3d')) return;
    const dia = diaDe(estacion), m = minutoDe(s, dia), f = instante(dia, m), so = sol(f), lu = luna(f), L = luz(so.alt);
    const base = TIERRA[estacion], k = Math.min(1, .16 + L.i / 3.2 * .84);
    const tierra = mezcla(base.map(v => v * k), L.hs, .25);
    const st = caja.style;
    st.setProperty('--pb-cen', css(L.cen)); st.setProperty('--pb-hor', css(L.hor)); st.setProperty('--pb-brillo', css(L.brillo));
    st.setProperty('--pb-lejos', css(mezcla(tierra, L.hor, .6)));
    st.setProperty('--pb-medio', css(mezcla(tierra, L.hor, .3)));
    st.setProperty('--pb-cerca', css(tierra.map(v => v * .78)));
    st.setProperty('--pb-filas', css(tierra.map(v => v * .58)));
    st.setProperty('--pb-agua', css(mezcla(L.hor, [.1, .2, .22], .45).map(v => v * Math.min(1, .3 + L.i / 3.2 * .7))));
    st.setProperty('--pb-pared', css(mezcla([.86, .84, .78], L.hs, .3).map(v => v * k)));
    caja.querySelector('.pb-estrellas').style.opacity = L.noche;
    const xs = xAz(so.az), ys = yAng(so.alt);
    solEl.setAttribute('cx', xs.toFixed(1)); solEl.setAttribute('cy', ys.toFixed(1));
    brilloEl.setAttribute('cx', xs.toFixed(1)); brilloEl.setAttribute('cy', ys.toFixed(1));
    solEl.style.opacity = so.alt > -1 ? 1 : 0;
    brilloEl.style.opacity = Math.min(1, Math.max(0, (so.alt + 8) / 10));
    lunaEl.setAttribute('cx', xAz(lu.az).toFixed(1)); lunaEl.setAttribute('cy', yAng(lu.alt).toFixed(1));
    lunaEl.style.opacity = lu.alt > 0 ? Math.min(1, L.noche * 1.3) * (.35 + .65 * lu.fraccion) : 0;
    pintarFachada();
  }

  // ---------- la fachada que se construye (solo con el plan B) ----------
  let tandas = null;
  function pintarFachada() {
    if (!raiz.classList.contains('sin-3d')) return;
    if (!tandas) {
      const hueco = document.querySelector('[data-fachada]');
      if (!hueco) return;
      hueco.innerHTML = fachadaSVG(modelo());
      hueco.hidden = false;
      tandas = [...hueco.querySelectorAll('.fachada-tanda')].map(g => [g, +g.dataset.t]);
    }
    const obra = reducido || raiz.classList.contains('sobria') ? 1 : suave(1.06, 1.94, s);
    for (const [g, t] of tandas) g.classList.toggle('puesta', t <= obra + .001);
    document.querySelector('[data-fachada]').style.setProperty('--trazo', obra < .05 ? 1 : 0);
  }

  addEventListener('cantera:recorrido', e => { s = e.detail.s; pintar(); });
  addEventListener('cantera:estacion', e => { estacion = e.detail.estacion; pintar(); });
  addEventListener('cantera:sin-3d', () => pintar());
  addEventListener('cantera:densidad', () => pintar());
  return { pintar };
}
