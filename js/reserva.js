/* ------------------------------------------------------------------
   Apartamentos La Cantera · reserva.js
   Motor de reservas SIMULADO para enseñar cómo sería uno propio. Hoy se
   reserva por teléfono o por correo (decisión 4 del ENCARGO): aquí no
   hay servidor, no se pide ningún dato y no se envía ni se guarda nada.
   Dos dúplex, María y Esperanza (hasta 5 cada uno): las noches ocupadas
   de cada uno son de ejemplo y deterministas por año; para más de 5
   personas hacen falta los dos. Se acaba en `tel:` y en un `mailto:` ya
   escrito con el dúplex, las fechas y las personas.
   Precios: las tarifas publicadas en su web (config.js, «por confirmar»):
   el dúplex entero 80 € (alta 90 €); dos personas en una habitación
   60 € (alta 65 €), IVA incluido. Temporada alta según su web: 1 jul –
   15 sep, Semana Santa, Navidad y puentes nacionales (las fechas exactas
   de Navidad y de los puentes son supuestas y lo dice la página).
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  const raiz = document.getElementById('motor');
  if (!raiz) return;
  const C = window.CANTERA_CONFIG || {};
  const PRECIO = C.precio || { entero: { alta: 90, baja: 80 }, dos: { alta: 65, baja: 60 } };
  const MIN = C.minNoches || 2, PLAZAS = C.plazas || 5, MESES = 12;
  const APTOS = (C.apartamentos || [{ id: 'maria', nombre: 'María' }, { id: 'esperanza', nombre: 'Esperanza' }]).map(a => a.id);
  const NOMBRE = Object.fromEntries((C.apartamentos || [{ id: 'maria', nombre: 'María' }, { id: 'esperanza', nombre: 'Esperanza' }]).map(a => [a.id, a.nombre]));
  const EMAIL = C.email || 'info@apartamentosruraleslacantera.com';

  /* ---------- fechas como claves 'aaaa-mm-dd' ---------- */
  const dos = n => String(n).padStart(2, '0');
  const clave = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const fecha = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const suma = (k, n) => { const d = fecha(k); d.setDate(d.getDate() + n); return clave(d); };
  const noches = (a, b) => Math.round((fecha(b) - fecha(a)) / 864e5);
  const HOY = clave(new Date());
  const fLarga = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const fCorta = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  const fMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
  const eur = n => new Intl.NumberFormat('es-ES').format(n) + ' €';
  const gente = n => `${n} ${n === 1 ? 'persona' : 'personas'}`;

  /* ---------- temporada alta ---------- */
  function pascua(y) {   // domingo de Pascua (algoritmo de Meeus)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return clave(new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
  }
  // puentes de las fiestas nacionales que no caen ya en verano o en Navidad: las noches del fin de semana largo
  const FIESTAS = ['05-01', '10-12', '11-01', '12-06', '12-08'];
  const NOCHES_PUENTE = { 0: [-2, -1], 1: [-3, -1], 2: [-4, -1], 3: [-1, 0], 4: [-1, 2], 5: [-1, 1], 6: [-1, 0] };
  const puentes = new Map();
  function nochesPuente(y) {
    if (puentes.has(y)) return puentes.get(y);
    const set = new Set();
    for (const md of FIESTAS) {
      const k = `${y}-${md}`, [a, b] = NOCHES_PUENTE[fecha(k).getDay()];
      for (let i = a; i <= b; i++) set.add(suma(k, i));
    }
    puentes.set(y, set);
    return set;
  }
  const alta = new Map();
  function esAlta(k) {
    if (alta.has(k)) return alta.get(k);
    const y = +k.slice(0, 4), md = k.slice(5), p = pascua(y);
    const v = (k >= suma(p, -4) && k <= p) || (md >= '07-01' && md <= '09-15') || md >= '12-22' || md <= '01-06' || nochesPuente(y).has(k);
    alta.set(k, v);
    return v;
  }

  /* ---------- noches ocupadas DE EJEMPLO, por dúplex (deterministas por año) ---------- */
  function azar(s) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ocupadas = {};
  {
    const y0 = +HOY.slice(0, 4);
    APTOS.forEach((apto, n) => {
      const set = (ocupadas[apto] = new Set());
      for (const y of [y0, y0 + 1]) {
        const r = azar(y * 2654435761 + n * 131 + 17);
        const tomar = (k, c) => { for (let i = 0; i < c; i++) set.add(suma(k, i)); };
        for (let k = `${y}-01-01`; k <= `${y}-12-31`; k = suma(k, 1)) {
          const dia = fecha(k).getDay();
          if (dia === 5 && r() < .35) tomar(k, 2);                          // fines de semana
          if (dia === 1 && !esAlta(k) && r() < .06) tomar(k, 3);            // alguna escapada entre semana
        }
        tomar(suma(pascua(y), -3), 4);                                       // Semana Santa
        let k = `${y}-07-0${2 + n * 3}`;                                     // verano casi lleno
        while (k < `${y}-09-06`) { const c = 3 + Math.floor(r() * 5); tomar(k, c); k = suma(k, c + (r() < .45 ? 1 + Math.floor(r() * 3) : 0)); }
        nochesPuente(y).forEach(p => { if (r() < (n ? .5 : .8)) set.add(p); }); // puentes
        tomar(`${y}-12-30`, 3);                                              // fin de año
      }
    });
  }

  /* ---------- estado ---------- */
  let mes = new Date(); mes.setDate(1);
  const mes0 = new Date(mes), mesTope = new Date(mes); mesTope.setMonth(mesTope.getMonth() + MESES - 1);
  let entrada = null, salida = null, foco = null, eleccion = 'cualquiera';
  const cal = document.getElementById('motor-cal'), resumen = document.getElementById('motor-resumen');
  const correo = document.getElementById('motor-correo'), personas = document.getElementById('motor-personas');
  const tarifaCaja = document.getElementById('motor-tarifa');
  const botonesApto = [...raiz.querySelectorAll('[data-motor-apto]')];
  const TOPE = PLAZAS * APTOS.length;
  for (let i = 1; i <= TOPE; i++) personas.add(new Option(gente(i) + (i > PLAZAS ? ' (los dos dúplex)' : ''), i, false, i === 4));
  const n = () => +personas.value;
  const losDos = () => n() > PLAZAS;
  /** los dúplex entre los que se puede elegir: con más de 5 personas, los dos juntos */
  const candidatos = () => losDos() ? [APTOS] : (eleccion === 'cualquiera' ? APTOS : [eleccion]).map(a => [a]);
  const libreGrupo = (g, k) => g.every(a => !ocupadas[a].has(k));
  const cabe = k => candidatos().some(g => libreGrupo(g, k));
  const libresDe = k => APTOS.filter(a => !ocupadas[a].has(k)).length;
  /** el grupo de dúplex que queda libre todas las noches del tramo (el primero que valga), o null */
  function tramoLibre(g, a, b) { for (let k = a; k < b; k = suma(k, 1)) if (!libreGrupo(g, k)) return false; return true; }
  const grupoTramo = (a, b) => candidatos().find(g => tramoLibre(g, a, b)) || null;
  const tarifa = () => (n() <= 2 && (raiz.querySelector('input[name="tarifa"]:checked') || {}).value === 'dos') ? 'dos' : 'entero';

  const verDos = () => matchMedia('(min-width: 1180px)').matches;

  function pintar() {
    const nMeses = verDos() ? 2 : 1;
    const bloques = [];
    for (let m = 0; m < nMeses; m++) {
      const d = new Date(mes); d.setMonth(d.getMonth() + m);
      bloques.push(mesHTML(d, m === 0, m === nMeses - 1));
    }
    const uno = !losDos() && eleccion === 'cualquiera';
    cal.innerHTML = `<div class="cal-meses" style="display:grid;grid-template-columns:repeat(${nMeses},minmax(0,1fr));gap:1.2rem">${bloques.join('')}</div>
      <p class="cal-leyenda"><span>Tachado: ocupado (ejemplo)</span>${uno ? '<span>Recuadro: queda un dúplex</span>' : ''}<span>Raya: temporada alta</span></p>`;
    cal.querySelector('[data-mes="-1"]')?.addEventListener('click', () => mover(-1));
    cal.querySelector('[data-mes="1"]')?.addEventListener('click', () => mover(1));
    const enfocable = cal.querySelector(`[data-k="${foco}"]:not(:disabled)`) || cal.querySelector('.cal-dia.es-entrada') || cal.querySelector('.cal-dia:not(:disabled)');
    if (enfocable) enfocable.tabIndex = 0;
  }
  function mesHTML(d, primero, ultimo) {
    const y = d.getFullYear(), m = d.getMonth();
    const hueco = (new Date(y, m, 1).getDay() + 6) % 7, dias = new Date(y, m + 1, 0).getDate();
    let h = `<div class="cal-mes"><div class="cal-cabeza">
      ${primero ? `<button class="cal-nav" type="button" data-mes="-1" aria-label="Mes anterior" ${mes <= mes0 ? 'disabled' : ''}><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-izquierda"/></svg></button>` : '<span></span>'}
      <p>${fMes.format(d)}</p>
      ${ultimo ? `<button class="cal-nav" type="button" data-mes="1" aria-label="Mes siguiente" ${d >= mesTope ? 'disabled' : ''}><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-derecha"/></svg></button>` : '<span></span>'}
    </div><div class="cal-rejilla" role="grid" aria-label="${fMes.format(d)}">`;
    for (const s of ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']) h += `<span class="cal-sem" aria-hidden="true">${s}</span>`;
    for (let i = 0; i < hueco; i++) h += '<span class="cal-vacio"></span>';
    const uno = !losDos() && eleccion === 'cualquiera';
    for (let di = 1; di <= dias; di++) {
      const k = `${y}-${dos(m + 1)}-${dos(di)}`;
      const pasado = k < HOY, oc = !cabe(k), queda1 = uno && !oc && libresDe(k) === 1;
      // como salida vale un día ocupado (esa noche ya no es tuya)
      const vale = !pasado && (!oc || (entrada && !salida && k > entrada && grupoTramo(entrada, k)));
      const cls = ['cal-dia'];
      if (pasado) cls.push('es-pasado'); else if (oc) cls.push('es-ocupado'); else if (queda1) cls.push('es-uno');
      if (esAlta(k)) cls.push('es-alta');
      if (k === entrada) cls.push('es-entrada');
      if (k === salida) cls.push('es-salida');
      if (entrada && salida && k > entrada && k < salida) cls.push('es-tramo');
      const estado = pasado ? ', pasado' : oc ? ', ocupado' : queda1 ? ', queda un dúplex' : ', libre';
      const etiqueta = `${fLarga.format(fecha(k))}${estado}${esAlta(k) ? ', temporada alta' : ''}${k === entrada ? ', llegada' : ''}${k === salida ? ', salida' : ''}`;
      h += `<button type="button" class="${cls.join(' ')}" data-k="${k}" tabindex="-1" aria-label="${etiqueta}" aria-pressed="${k === entrada || k === salida}" ${vale ? '' : 'disabled'}>${di}</button>`;
    }
    return h + '</div></div>';
  }
  function mover(c) {
    const d = new Date(mes); d.setMonth(d.getMonth() + c);
    if (d < mes0 || d > mesTope) return;
    mes = d; pintar();
  }

  function elegir(k) {
    if (!entrada || salida || k <= entrada) { entrada = cabe(k) ? k : null; salida = null; }
    else if (noches(entrada, k) < MIN) { aviso(`Mínimo ${MIN} noches: elige la salida a partir del ${fLarga.format(fecha(suma(entrada, MIN)))}.`); return; }
    else if (!grupoTramo(entrada, k)) { entrada = cabe(k) ? k : null; salida = null; }
    else salida = k;
    foco = k;
    pintar(); contar();
    cal.querySelector(`[data-k="${k}"]`)?.focus();
  }
  function aviso(t) { resumen.innerHTML = `<p>${t}</p>`; }
  const nombreGrupo = g => g.length === 2 ? 'los dos dúplex, María y Esperanza' : NOMBRE[g[0]];
  function enlaces(g) {
    const p = gente(n());
    const quien = g ? (g.length === 2 ? 'los dos dúplex' : `el dúplex ${NOMBRE[g[0]]}`) : losDos() ? 'los dos dúplex' : eleccion === 'cualquiera' ? 'un dúplex' : `el dúplex ${NOMBRE[eleccion]}`;
    const habit = tarifa() === 'dos' ? ' (una habitación)' : '';
    const asunto = entrada && salida
      ? `Reserva en La Cantera: ${quien}, del ${fLarga.format(fecha(entrada))} al ${fLarga.format(fecha(salida))}, ${p}`
      : `Reserva en La Cantera: ${quien}, ${p}`;
    const cuerpo = entrada && salida
      ? `Hola, Luisa María:\n\n¿Está libre ${quien}${habit} del ${fLarga.format(fecha(entrada))} al ${fLarga.format(fecha(salida))} (${noches(entrada, salida)} noches) para ${p}?\n\nGracias.\n`
      : `Hola, Luisa María:\n\n¿Qué fechas tenéis libres para ${p}?\n\nGracias.\n`;
    correo.href = `mailto:${EMAIL}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  }
  function contar() {
    tarifaCaja.hidden = n() > 2;
    if (!entrada) { enlaces(null); aviso('Elige el día de llegada.'); return; }
    if (!salida) { enlaces(null); aviso(`Llegada el ${fLarga.format(fecha(entrada))}. Ahora, el día de salida.`); return; }
    const g = grupoTramo(entrada, salida);
    enlaces(g);
    const t = tarifa(), cuantos = g.length;
    let total = 0, nAlta = 0;
    for (let k = entrada; k < salida; k = suma(k, 1)) { const al = esAlta(k); total += (al ? PRECIO[t].alta : PRECIO[t].baja) * cuantos; if (al) nAlta++; }
    const noc = noches(entrada, salida), nBaja = noc - nAlta;
    const como = t === 'dos' ? 'dos personas en una habitación' : cuantos === 2 ? 'cada dúplex entero, por dos' : 'el dúplex entero';
    const lineas = [];
    if (nBaja) lineas.push(`<p>${nBaja} ${nBaja === 1 ? 'noche' : 'noches'} × ${eur(PRECIO[t].baja * cuantos)}</p>`);
    if (nAlta) lineas.push(`<p>${nAlta} ${nAlta === 1 ? 'noche' : 'noches'} de temporada alta × ${eur(PRECIO[t].alta * cuantos)}</p>`);
    // con «el que esté libre» y los dos libres, se dice; si solo queda uno, cuál
    const valen = candidatos().filter(c => tramoLibre(c, entrada, salida));
    const libre = eleccion === 'cualquiera' && !losDos()
      ? (valen.length > 1 ? 'María o Esperanza' : `${NOMBRE[g[0]]}, el que queda libre`)
      : nombreGrupo(g);
    resumen.innerHTML = `<p>${fCorta.format(fecha(entrada))} → ${fCorta.format(fecha(salida))} · ${noc} noches · ${libre}</p>
      <p>${gente(n())}: ${como}</p>${lineas.join('')}
      <p class="motor-total"><span>Total</span><span class="precio-ejemplo">${eur(total)}</span></p>`;
  }

  function ponerEleccion(a) {
    eleccion = a;
    botonesApto.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.motorApto === (losDos() ? 'cualquiera' : eleccion))));
  }
  function bloquearAptos() {
    // con más de 5 personas van los dos: no se elige
    botonesApto.forEach(b => { b.disabled = losDos() && b.dataset.motorApto !== 'cualquiera'; });
    const c = botonesApto.find(b => b.dataset.motorApto === 'cualquiera');
    if (c) c.textContent = losDos() ? 'Los dos' : 'El que esté libre';
    ponerEleccion(eleccion);
  }
  function revisarTramo() {
    // con otra elección o más personas puede no caber el tramo elegido: se vuelve a empezar
    if (entrada && (!cabe(entrada) || (salida && !grupoTramo(entrada, salida)))) { entrada = null; salida = null; }
    pintar(); contar();
  }
  botonesApto.forEach(b => b.addEventListener('click', () => { ponerEleccion(b.dataset.motorApto); revisarTramo(); }));
  personas.addEventListener('change', () => { bloquearAptos(); revisarTramo(); });
  tarifaCaja.addEventListener('change', contar);
  cal.addEventListener('click', e => { const b = e.target.closest('.cal-dia'); if (b && !b.disabled) elegir(b.dataset.k); });
  cal.addEventListener('keydown', e => {
    const b = e.target.closest('.cal-dia'); if (!b) return;
    const pasos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!pasos) return;
    e.preventDefault();
    let k = b.dataset.k;
    for (let i = 0; i < 60; i++) {
      k = suma(k, pasos);
      const otro = cal.querySelector(`[data-k="${k}"]`);
      if (!otro) {   // cambia de mes
        const d = fecha(k);
        if (d < mes0 || d > new Date(mesTope.getFullYear(), mesTope.getMonth() + 1, 0)) return;
        mes = new Date(d.getFullYear(), d.getMonth() - (pasos > 0 && verDos() ? 1 : 0), 1);
        if (mes < mes0) mes = new Date(mes0);
        foco = k; pintar();
        const nuevo = cal.querySelector(`[data-k="${k}"]`);
        if (nuevo && !nuevo.disabled) { nuevo.tabIndex = 0; nuevo.focus(); return; }
        continue;
      }
      if (!otro.disabled) { b.tabIndex = -1; otro.tabIndex = 0; otro.focus(); foco = k; return; }
    }
  });
  let dosAntes = verDos();
  addEventListener('resize', () => { if (verDos() !== dosAntes) { dosAntes = verDos(); pintar(); } });

  window.CANTERA = window.CANTERA || {};
  window.CANTERA.reserva = { ocupadas, esAlta, cabe, grupoTramo, tarifa, losDos, elegir, ponerEleccion: a => { ponerEleccion(a); revisarTramo(); } };
  bloquearAptos(); pintar(); contar();
})();
