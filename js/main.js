/* ------------------------------------------------------------------
   Apartamentos La Cantera · main.js
   La página: datos de config.js, la parada en la que estás (s = 0 … 6,
   la escucha el mundo como `cantera:recorrido`), la foto de la parada 2,
   menú, el selector María / Esperanza (`cantera:apto`, también para
   js/dentro.js), fotos y visor por NOMBRE (CANTERA.abrirFoto), estaciones,
   distancias, mapa bajo clic, cookies, exploración y el mando.
   Scroll nativo (sin GSAP ni Lenis): el suavizado es de la cámara.
   Con movimiento reducido se apaga el movimiento, no el contenido.
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  const raiz = document.documentElement;
  const C = window.CANTERA_CONFIG || {};
  const A = (window.CANTERA = window.CANTERA || {});
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducido) raiz.classList.add('con-movimiento');
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const leer = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const json = url => fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  const num = (n, d = 0) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const eur = n => new Intl.NumberFormat('es-ES').format(n) + ' €';
  const ruta = (o, k) => k.split('.').reduce((v, p) => (v == null ? v : v[p]), o);

  /* ---------- 1. los datos (config.js manda) ---------- */
  $$('[data-dato]').forEach(el => { const v = C[el.dataset.dato]; if (v != null) el.textContent = v; });
  $$('[data-dato-href]').forEach(el => { const v = C[el.dataset.datoHref]; if (v != null) el.href = (el.dataset.prefijo || '') + v; });
  if (C.precio) $$('[data-precio]').forEach(el => { const v = ruta(C.precio, el.dataset.precio); if (v != null) el.textContent = eur(v); });

  /* ---------- 2. medidas de la vista (la barra del móvil no rehace nada) ---------- */
  let anchoVista = innerWidth, altoVista = innerHeight;

  /* ---------- 3. el recorrido: en qué parada estás ---------- */
  let puntos = [], sActual = -1;
  A.estado = A.estado || { s: 0, estacion: null, sobria: raiz.classList.contains('sobria') };
  A.estado.apto = A.estado.apto || 'maria';
  function medirPuntos() {
    const vh = altoVista;
    // un bloque fijado más alto que la pantalla (el entorno en el móvil) no se fija arriba, que lo cortaría:
    // baja entero y se queda con su pie en el borde de abajo (top negativo). Si cabe, top 0, como siempre.
    $$('.pegado').forEach(p => { p.style.top = Math.min(0, vh - p.offsetHeight) + 'px'; });
    puntos = $$('[data-parada]').map(el => {
      let y;
      if (el.dataset.en != null) {
        const sec = el.closest('.parada');
        y = sec.getBoundingClientRect().top + scrollY + (+el.dataset.en) * (sec.offsetHeight - vh);
      } else y = el.getBoundingClientRect().top + scrollY - vh / 2;
      return { k: +el.dataset.parada, y: Math.max(0, y), el };
    }).sort((a, b) => a.y - b.y);
    recorrido(true);
  }
  function sDe(y) {
    if (!puntos.length) return 0;
    if (y <= puntos[0].y) return puntos[0].k;
    for (let i = 0; i < puntos.length - 1; i++) {
      const a = puntos[i], b = puntos[i + 1];
      if (y <= b.y) return a.k + (b.k - a.k) * ((y - a.y) / Math.max(1, b.y - a.y));
    }
    return puntos[puntos.length - 1].k;
  }
  const mundo = $('#mundo'), cabecera = $('#cabecera');
  const hojas = $$('.hoja .hoja-dentro');
  const tramo = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  function recorrido(forzar) {
    const s = sDe(scrollY);
    if (forzar || Math.abs(s - sActual) > 1e-4) {
      sActual = s; A.estado.s = s;
      dispatchEvent(new CustomEvent('cantera:recorrido', { detail: { s } }));
      // la foto de la fachada sin 3D (plan B). Con 3D manda --foto-3d, que pone escena.js cuando la cámara ya está quieta en el punto de la foto
      const f = tramo(1.85, 2, s) * (1 - tramo(2.15, 2.45, s));
      mundo.style.setProperty('--foto', f.toFixed(3));
      if (s > .6) cargarFachada();
    }
    // ¿una hoja tapa la vista? 'hoja': de lado a lado (el 3D se para); 'lado': solo una parte (servicios), el mundo sigue al otro lado
    const enMedio = hojas.filter(h => { const r = h.getBoundingClientRect(); return r.top < altoVista * .35 && r.bottom > altoVista * .65; });
    const tapa = enMedio.some(h => { const r = h.getBoundingClientRect(); return r.left < anchoVista * .25 && r.right > anchoVista * .75; });
    raiz.dataset.zona = tapa ? 'hoja' : enMedio.length ? 'lado' : 'mundo';
    cabecera.classList.toggle('fija', scrollY > 40);
    for (const f of fijos) f.classList.toggle('apartado', tapaContenido(f));
  }
  /* lo fijo que flota sobre el recorrido (la hora y «Explorar el valle») se aparta cuando pasa contenido por debajo:
     en el móvil tapaban textos, el pie de la foto, las pestañas de estancias y el calendario */
  const fijos = ['#hora', '#explorar'].map(s => $(s)).filter(Boolean);
  // «Explorar el valle» sale cuando arranca el 3D, sin scroll de por medio: mirar también al aparecer o cambiar de tamaño
  const miraFijos = new ResizeObserver(() => { for (const f of fijos) f.classList.toggle('apartado', tapaContenido(f)); });
  fijos.forEach(f => miraFijos.observe(f));
  const PROPIOS = '.hora, .explorar';   // lo demás que flota (cabecera, aviso de cookies…) no está en main ni en el pie: no cuenta
  const SIN_FONDO = 'rgba(0, 0, 0, 0)';
  function esContenido(e) {
    if (!e || e === raiz || e === document.body || !e.closest('main, .pie')) return false;
    if (e.matches('img, picture, svg, video, iframe, button, input, select, textarea, a, h1, h2, h3, h4, p, li, dt, dd, blockquote, figcaption, label, address')) return true;
    const s = getComputedStyle(e);
    if (s.backgroundColor !== SIN_FONDO || s.backgroundImage !== 'none') return true;   // las hojas, la ficha, el motor
    return [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  }
  function tapaContenido(f) {
    const r = f.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    for (const x of [r.left + 6, (r.left + r.right) / 2, r.right - 6]) {
      for (const y of [r.top + 3, (r.top + r.bottom) / 2, r.bottom - 3]) {
        if (esContenido(document.elementsFromPoint(x, y).find(e => !e.closest(PROPIOS)))) return true;
      }
    }
    return false;
  }
  let pendiente = false;
  addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(() => { pendiente = false; recorrido(false); }); } }, { passive: true });
  /** ir a una parada: al scroll en que su punto está en el centro */
  function irA(id) {
    const sec = document.getElementById(id);
    if (!sec) return;
    const p = puntos.find(q => sec.contains(q.el));
    const y = p ? p.y : sec.getBoundingClientRect().top + scrollY;
    scrollTo({ top: y, behavior: reducido ? 'auto' : 'smooth' });
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href').slice(1);
    if (!id || !document.getElementById(id) || a.closest('.estancias-indice') || id === 'contenido') return;
    e.preventDefault();
    cerrarMenu();
    irA(id);
    history.replaceState(null, '', '#' + id);
  }));

  /* ---------- 4. la foto de la parada 2: el aspecto de data/casa-foto.json; se pide al acercarse ---------- */
  json('data/casa-foto.json').then(d => { if (d.ancho && d.alto) raiz.style.setProperty('--fa', (d.ancho / d.alto).toFixed(5)); }).catch(() => { /* 4:3 por defecto */ });
  let fachadaPedida = false;
  function cargarFachada() {
    if (fachadaPedida) return; fachadaPedida = true;
    $$('#foto-casa [data-srcset], #foto-casa [data-src]').forEach(el => {
      if (el.dataset.srcset) el.srcset = el.dataset.srcset;
      if (el.dataset.src) el.src = el.dataset.src;
    });
  }
  // si nadie baja, se pide igual cuando la página está quieta (después del LCP)
  addEventListener('load', () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(cargarFachada, { timeout: 4000 }) : cargarFachada()), 2500), { once: true });

  /* ---------- 5. menú móvil ---------- */
  const menu = $('#menu'), botonMenu = $('#menu-boton');
  function cerrarMenu() { menu.classList.remove('abierto'); botonMenu.setAttribute('aria-expanded', 'false'); }
  botonMenu.addEventListener('click', () => {
    const abrir = !menu.classList.contains('abierto');
    menu.classList.toggle('abierto', abrir);
    botonMenu.setAttribute('aria-expanded', String(abrir));
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('abierto')) { cerrarMenu(); botonMenu.focus(); } });

  /* ---------- 6. fotos que se colocan ---------- */
  const verFotos = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$('.foto', e.target).forEach(f => f.classList.add('puesta')); verFotos.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.fotos').forEach(f => verFotos.observe(f));

  /* ---------- 7. María o Esperanza: el selector manda en la galería y en «La casa por dentro» ---------- */
  const NOMBRES = { maria: 'María', esperanza: 'Esperanza' };
  const enlacesE = $$('.estancias-indice [data-estancia]');
  const destinoE = est => document.getElementById(est === 'fuera' ? 'e-fuera' : `e-${A.estado.apto}-${est}`);
  /** cambia de apartamento; `ancla` (opcional) es la estancia que debe quedarse a la misma altura en pantalla */
  function ponerApto(apto, avisar, ancla) {
    if (!NOMBRES[apto]) return;
    const antes = ancla ? ancla.getBoundingClientRect().top : null;
    A.estado.apto = apto;
    $$('.apto[data-apto]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.apto === apto)));
    $$('[data-apto-panel]').forEach(p => { p.hidden = p.dataset.aptoPanel !== apto; });
    enlacesE.forEach(a => { a.href = '#' + destinoE(a.dataset.estancia).id; });
    $$('[data-apto-panel]:not([hidden]) .fotos').forEach(f => verFotos.observe(f));
    if (ancla) {
      const otro = destinoE(ancla.dataset.estanciaDe);
      if (otro) scrollBy(0, otro.getBoundingClientRect().top - antes);
    }
    if (avisar) dispatchEvent(new CustomEvent('cantera:apto', { detail: { apto } }));
  }
  A.ponerApto = apto => ponerApto(apto, true);
  $$('.apto[data-apto]').forEach(b => b.addEventListener('click', () => ponerApto(b.dataset.apto, true)));
  // en el móvil, deslizar a los lados sobre una estancia pasa a la misma estancia del otro dúplex
  const lista = $('.estancias-lista');
  let toque = null;
  lista.addEventListener('touchstart', e => { const t = e.touches[0]; toque = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  lista.addEventListener('touchend', e => {
    if (!toque) return;
    const t = e.changedTouches[0], dx = t.clientX - toque.x, dy = t.clientY - toque.y;
    toque = null;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2) return;
    const est = e.target.closest('.estancia');
    if (!est || est.id === 'e-fuera') return;
    ponerApto(A.estado.apto === 'maria' ? 'esperanza' : 'maria', true, est);
  }, { passive: true });

  /* ---------- 8. índice de estancias ---------- */
  const verEst = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const est = e.target.dataset.estanciaDe;
    enlacesE.forEach(a => { const si = a.dataset.estancia === est; a.classList.toggle('es-actual', si); if (si) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const activo = enlacesE.find(a => a.dataset.estancia === est);
    const ind = $('.estancias-indice');
    if (activo && ind.scrollWidth > ind.clientWidth) ind.scrollTo({ left: activo.offsetLeft - 16, behavior: reducido ? 'auto' : 'smooth' });
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('.estancia').forEach(a => verEst.observe(a));
  enlacesE.forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const t = destinoE(a.dataset.estancia);
    const y = t.getBoundingClientRect().top + scrollY - (innerWidth < 760 ? 125 : 95);
    scrollTo({ top: y, behavior: reducido ? 'auto' : 'smooth' });
  }));

  /* ---------- 9. visor: abre por NOMBRE; la serie es la de ese apartamento más «Fuera» (data/fotos.json) ---------- */
  const visor = $('#visor'), vImg = $('#visor-img'), vPie = $('#visor-pie'), vCuenta = $('#visor-cuenta');
  let todas = $$('[data-foto]').map(b => {
    const p = b.closest('[data-apto-panel]');
    return { nombre: b.dataset.foto, apto: p ? p.dataset.aptoPanel : 'fuera', alt: b.querySelector('img').alt, anchos: [] };
  });
  json('data/fotos.json').then(d => { if (Array.isArray(d.galeria) && d.galeria.length) todas = d.galeria; }).catch(() => { /* la del DOM */ });
  let serie = [], vi = 0, origen = null;
  // el formato que entiende este navegador (el mismo que eligió para la galería)
  const ext = () => {
    const u = ($$('.foto img').find(i => i.currentSrc) || {}).currentSrc || '';
    return /\.avif/.test(u) ? 'avif' : /\.webp/.test(u) ? 'webp' : 'jpg';
  };
  const fichero = (f, w, x) => `img/fotos/${f.nombre}-${w}.${x}`;
  function mostrar(i) {
    vi = (i + serie.length) % serie.length;
    const f = serie[vi], x = ext();
    const anchos = (f.anchos || []).map(a => a.w);
    const peque = anchos[0] || 320, grande = anchos[anchos.length - 1] || 640;
    const g = (f.anchos || [])[anchos.length - 1];
    if (g) { vImg.width = g.w; vImg.height = g.h; }
    // nunca más ancha que el original (640 px)
    vImg.style.setProperty('--nat', (f.ancho || grande) + 'px');
    vImg.alt = f.alt; vImg.dataset.nombre = f.nombre;
    // primero la pequeña (ya en caché) y la grande al cargar: en el móvil no se queda la anterior
    vImg.src = fichero(f, peque, x);
    if (grande !== peque) { const pre = new Image(); pre.onload = () => { if (vImg.dataset.nombre === f.nombre) vImg.src = pre.src; }; pre.src = fichero(f, grande, x); }
    vPie.textContent = f.alt;
    vCuenta.textContent = `${vi + 1} de ${serie.length}`;
  }
  /** abre el visor en la foto `nombre`; al cerrar, el foco vuelve a `desde`. También lo usa «La casa por dentro» (js/dentro.js) */
  function abrirFoto(nombre, desde) {
    const f = todas.find(q => q.nombre === nombre);
    if (!f) return false;
    const apto = f.apto === 'fuera' ? A.estado.apto : f.apto;
    serie = todas.filter(q => q.apto === apto || q.apto === 'fuera');
    origen = desde || null;
    mostrar(serie.indexOf(f));
    if (!visor.open) visor.showModal();
    $('#visor-cerrar').focus();
    return true;
  }
  A.abrirFoto = abrirFoto;
  $$('[data-foto]').forEach(b => b.addEventListener('click', () => abrirFoto(b.dataset.foto, b)));
  $('#visor-ant').addEventListener('click', () => mostrar(vi - 1));
  $('#visor-sig').addEventListener('click', () => mostrar(vi + 1));
  $('#visor-cerrar').addEventListener('click', () => visor.close());
  visor.addEventListener('close', () => { if (origen && origen.isConnected) origen.focus(); });
  visor.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') mostrar(vi - 1); if (e.key === 'ArrowRight') mostrar(vi + 1); });
  visor.addEventListener('click', e => { if (e.target === visor) visor.close(); });
  let x0 = null;
  visor.addEventListener('pointerdown', e => { x0 = e.clientX; });
  visor.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 60 && e.pointerType !== 'mouse') mostrar(vi + (e.clientX < x0 ? 1 : -1)); x0 = null; });

  /* ---------- 10. estaciones (el valle y el sol de un día típico; las horas, reales, de sol.js) ---------- */
  const hoy = new Date(), md = (hoy.getMonth() + 1) * 100 + hoy.getDate();
  const estHoy = md >= 321 && md < 621 ? 'primavera' : md >= 621 && md < 923 ? 'verano' : md >= 923 && md < 1221 ? 'otono' : 'invierno';
  const solTxt = $('#estacion-sol');
  let solMod = null;
  function textoSol(est) {
    if (!solMod) return;
    try {
      const dia = solMod.diaDe(est), h = solMod.horasDe(dia);
      const cuando = est === solMod.ESTACION_HOY ? 'Hoy' : `Un día típico de ${({ primavera: 'primavera', verano: 'verano', otono: 'otoño', invierno: 'invierno' })[est]}`;
      solTxt.textContent = `${cuando}, en Campiellos el sol sale a las ${solMod.hhmm(h.sale)} y se pone a las ${solMod.hhmm(h.pone)}.`;
    } catch (e) { solTxt.textContent = ''; }
  }
  function ponerEstacion(est, avisar) {
    $$('[data-estacion]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.estacion === est)));
    A.estado.estacion = est;
    textoSol(est);
    if (avisar) dispatchEvent(new CustomEvent('cantera:estacion', { detail: { estacion: est } }));
  }
  ponerEstacion(estHoy, false);
  $$('[data-estacion]').forEach(b => b.addEventListener('click', () => ponerEstacion(b.dataset.estacion, true)));
  // solo si sol.js calcula para Campiellos (si leyera otra configuración, saldrían las horas de otro sitio)
  import('./mundo/sol.js').then(m => {
    if (Math.abs(m.LAT - C.lat) > .01 || Math.abs(m.LON - C.lon) > .01) return;
    solMod = m; textoSol(A.estado.estacion);
  }).catch(() => { /* sin horas */ });

  /* ---------- 11. qué hay cerca: data/distancias.json (OSRM, del agente Mundo) ---------- */
  const cerca = $('#cerca');
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const minutos = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
  // si Mundo aún no lo ha escrito: las rutas OSRM ya medidas en ref/DATOS-CANTERA.md
  const CERCA_DATOS = { sitios: [
    { nombre: 'Rioseco', km: 1.6, minutos: 3 }, { nombre: 'Soto de Agues', km: 5.3, minutos: 9 },
    { nombre: 'Pola de Laviana', km: 12.7, minutos: 15 }, { nombre: 'Oviedo', km: 50.0, minutos: 47 },
  ] };
  json('data/distancias.json').catch(() => CERCA_DATOS).then(d => {
    const filas = (d.sitios || []).slice().sort((a, b) => (a.minutos ?? 1e9) - (b.minutos ?? 1e9)).map(x => {
      const cuanto = Number.isFinite(x.minutos) && Number.isFinite(x.km) ? `${minutos(x.minutos)}<small>${num(x.km, 1)} km</small>` : 'por calcular';
      return `<li><span>${esc(x.nombre)}</span><span class="cerca-cuanto">${cuanto}</span></li>`;
    });
    cerca.innerHTML = filas.join('') || '<li><span>Distancias por calcular.</span></li>';
    const r = d.ruta, rx = $('#ruta-xamoca');
    if (r && Number.isFinite(r.km) && rx) rx.textContent = `La ruta ${r.ref || 'PR.AS-123'}${r.nombre ? ` «${r.nombre}»` : ''} sale de Campiellos: ${num(r.km, 1)} km` + (Number.isFinite(r.subida_m) ? `, unos ${num(r.subida_m)} m de subida` : '') + ' (según OpenStreetMap y el relieve del IGN).';
  });

  /* ---------- 12. mapa solo bajo clic ---------- */
  $('#mapa-boton')?.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = `https://www.google.com/maps?q=${C.lat},${C.lon}&z=15&output=embed`;
    f.title = 'Mapa: la casa en Campiellos (Sobrescobio)'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
    $('#mapa').replaceChildren(f);
  });

  /* ---------- 13. cookies ---------- */
  const avisoC = $('#cookies');
  if (!leer('cantera-cookies-vistas')) { avisoC.hidden = false; raiz.classList.add('cookies-abiertas'); }
  $('#cookies-ok').addEventListener('click', () => { avisoC.hidden = true; raiz.classList.remove('cookies-abiertas'); guardar('cantera-cookies-vistas', '1'); });

  /* ---------- 14. el pie: las dos galerías se encienden al llegar ---------- */
  const galPie = $('.galerias--pie');
  if (galPie) {
    const verPie = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { galPie.classList.add('encendidas'); verPie.disconnect(); } }), { threshold: .8 });
    verPie.observe(galPie);
  }

  /* ---------- 15. MANDO DE MAQUETA (no viaja al cliente) ---------- */
  if (raiz.classList.contains('revision')) {
    const mando = $('#mando'); mando.hidden = false;
    const marcar = () => {
      $$('[data-densidad]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.densidad === 'sobria') === raiz.classList.contains('sobria'))));
      const pal = ['prado', 'pena'].find(p => raiz.classList.contains('paleta-' + p)) || 'miel';
      $$('[data-paleta]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.paleta === pal)));
    };
    $$('[data-densidad]').forEach(b => b.addEventListener('click', () => {
      const sobria = b.dataset.densidad === 'sobria';
      raiz.classList.toggle('sobria', sobria); guardar('cantera-densidad', b.dataset.densidad);
      A.estado.sobria = sobria;
      dispatchEvent(new CustomEvent('cantera:densidad', { detail: { sobria } }));
      marcar();
    }));
    $$('[data-paleta]').forEach(b => b.addEventListener('click', () => {
      raiz.classList.remove('paleta-prado', 'paleta-pena');
      if (b.dataset.paleta !== 'miel') raiz.classList.add('paleta-' + b.dataset.paleta);
      guardar('cantera-paleta', b.dataset.paleta); marcar();
    }));
    marcar();
  }
  /* /MANDO DE MAQUETA */

  /* ---------- 16. exploración libre (solo con 3D, tras el botón) ---------- */
  const explorar = $('#explorar'), abrirE = $('#explorar-abrir'), barraE = $('#explorar-barra'), cerrarE = $('#explorar-cerrar');
  addEventListener('cantera:3d', () => { explorar.hidden = false; });
  function exploracion(activo) {
    const api = A.mundo && A.mundo.api;
    if (!api) return;
    api.explorar(activo);
    raiz.classList.toggle('explorando', activo);
    barraE.hidden = !activo;
    if (activo) cerrarE.focus(); else abrirE.focus();
  }
  addEventListener('cantera:sin-3d', () => {
    if (!raiz.classList.contains('explorando')) return;
    raiz.classList.remove('explorando'); barraE.hidden = true;
  });
  abrirE.addEventListener('click', () => exploracion(true));
  cerrarE.addEventListener('click', () => exploracion(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && raiz.classList.contains('explorando')) exploracion(false); });

  /* ---------- 17. medir y re-medir ---------- */
  ponerApto(A.estado.apto, false);
  medirPuntos();
  document.fonts?.ready.then(medirPuntos);
  addEventListener('load', medirPuntos);
  new ResizeObserver(() => medirPuntos()).observe($('main'));
  addEventListener('resize', () => {
    // la barra del móvil (solo cambia el alto, poco): no se rehace nada
    if (innerWidth === anchoVista && Math.abs(innerHeight - altoVista) < 160) return;
    anchoVista = innerWidth; altoVista = innerHeight;
    raiz.style.setProperty('--h1', (altoVista / 100).toFixed(2) + 'px');   // ver index.html: el alto, quieto con las barras
    medirPuntos();
  });
})();
