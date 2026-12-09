/* Verificación de Apartamentos La Cantera (Playwright). Uso: node verificar.mjs   (puerto 9016)
   - El 3D NO se pinta: el navegador arranca con --disable-3d-apis y la página cae al plan B 2D;
     del 3D solo se comprueba que el contenedor existe y que el plan B sale.
   - Un solo navegador, cerrado en finally; escala 1, movimiento reducido. Sin capturas.
   - Lo de fuera (Google, Escapada Rural) se corta: la página no debe pedir nada a terceros al cargar.
   - Tres resultados: ✓ bien, ✗ mal, ⧗ depende de otro agente (Mundo/Casa): se lista pero no
     cuenta como fallo de la web. Nada de esto dice que la página «se vea bien»: nadie la ha mirado pintada. */
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('C:/Users/alvar/Desktop/WEBS NEGOCIOS/alvarotaiagu.github.io/');
const { chromium } = require('playwright');
const sharp = require('sharp');
const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PUERTO = 9016;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.md': 'text/markdown; charset=utf-8' };
const servidor = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(ok => servidor.listen(PUERTO, ok));
const URL_ = `http://localhost:${PUERTO}/`;

let bien = 0, mal = 0;
const esperas = [];
const ok = (cond, txt, extra = '') => { if (cond) { bien++; console.log('  ✓', txt); } else { mal++; console.log('  ✗', txt, extra); } };
const depende = (cond, quien, txt, extra = '') => { if (cond) { bien++; console.log('  ✓', txt); } else { esperas.push(`${quien}: ${txt}`); console.log(`  ⧗ (${quien})`, txt, extra); } };

const LEGALES = ['aviso-legal.html', 'privacidad.html', 'cookies.html', 'accesibilidad.html', '404.html'];
const MIOS = ['index.html', 'css/estilo.css', 'js/main.js', 'js/reserva.js', 'js/config.js', 'manifest.json', 'README.md', 'CREDITOS.md', ...LEGALES];
// ficheros que pone otro agente: si faltan, su 404 no es un fallo de la web (se lista aparte)
const DE_OTROS = { '/css/dentro.css': 'Casa', '/js/dentro.js': 'Casa', '/data/casa-abierta.json': 'Casa', '/data/distancias.json': 'Mundo' };
const deOtro = u => { const p = new URL(u).pathname; return DE_OTROS[p] ? `${DE_OTROS[p]}: ${p}` : null; };

// ================= sin navegador =================
console.log('Ficheros (sin navegador)');
{
  const cfg = fs.readFileSync(path.join(RAIZ, 'js/config.js'), 'utf8');
  ok(/ficticio:\s*false/.test(cfg) && /lat:\s*43\.23/.test(cfg) && /lon:\s*-5\.46/.test(cfg) && /entero:\s*\{\s*alta:\s*90,\s*baja:\s*80/.test(cfg) && /dos:\s*\{\s*alta:\s*65,\s*baja:\s*60/.test(cfg), 'config.js: datos reales, ficticio: false, lat/lon de Campiellos y sus tarifas (90/80, 65/60)');
  const ajenos = MIOS.filter(f => !f.endsWith('.md') && /corga|ambrosio|la peral|somiedo/i.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')));
  ok(!ajenos.length, 'ningún fichero de la web nombra la plantilla ni la web hermana', ajenos.join(' '));
  const rastro = MIOS.filter(f => /\bTODO\b|[Ll]orem ipsum|\[PENDIENTE\]/.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')));
  ok(!rastro.length, 'sin TODO, lorem ipsum ni [PENDIENTE]', rastro.join(' '));
  ok(!/<base\b/i.test(fs.readFileSync(path.join(RAIZ, '404.html'), 'utf8')), '404.html sin <base>');
  ok(!fs.existsSync(path.join(RAIZ, 'img/estancias')) && !fs.existsSync(path.join(RAIZ, 'scripts/fotos-buscar.mjs')), 'sin restos de la plantilla (img/estancias, fotos-buscar)');
  // fotos: ningún ancho servido supera al original (se mira el fichero de verdad)
  const fotos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/fotos.json'), 'utf8'));
  const malas = [];
  for (const f of [...fotos.galeria, fotos.fachada].filter(Boolean)) {
    for (const a of f.anchos) for (const ext of ['avif', 'webp', 'jpg']) {
      const fich = path.join(RAIZ, `img/fotos/${f.nombre}-${a.w}.${ext}`);
      if (!fs.existsSync(fich)) { malas.push(`${f.nombre}-${a.w}.${ext} no existe`); continue; }
      const m = await sharp(fich).metadata();
      if (m.width > f.ancho || m.width !== a.w) malas.push(`${f.nombre}-${a.w}.${ext}: ${m.width} px (original ${f.ancho})`);
    }
  }
  ok(!malas.length, `fotos: ${fotos.galeria.length} + fachada, en 3 formatos, ningún ancho por encima del original`, malas.slice(0, 4).join(' | '));
  const blandas = fotos.galeria.filter(f => f.nitidez < .5).map(f => `${f.nombre} ${f.nitidez}`);
  console.log(`    nitidez medida (laplaciano; < 0,5 = blanda): ${blandas.length ? 'blandas ' + blandas.join(', ') : 'ninguna blanda'}`);
  const og = await sharp(path.join(RAIZ, 'img/og.jpg')).metadata();
  ok(og.width === 1200 && og.height === 630, 'img/og.jpg de 1200×630 (la foto dentro, sin ampliar)');
  const pal = spawnSync(process.execPath, [path.join(RAIZ, 'scripts/paleta.mjs')], { encoding: 'utf8' });
  ok(pal.status === 0, 'paleta: todos los pares llegan a su mínimo en miel, prado y peña (scripts/paleta.mjs)', pal.stdout.split('\n').filter(l => l.includes('✗')).join(' | '));
  for (const v of [['galerias', 'miel'], ['sobria', 'pena']]) {
    const q = spawnSync(process.execPath, [path.join(RAIZ, 'scripts/quitar-mando.mjs'), `--version=${v[0]}`, `--paleta=${v[1]}`], { encoding: 'utf8' });
    ok(q.status === 0, `quitar-mando (${v[0]}, ${v[1]}): sin rastro del mando`, q.stdout.split('\n').filter(l => l.includes('✗')).join(' | '));
    const chk = spawnSync(process.execPath, ['--check', path.join(RAIZ, 'pruebas/sin-mando/js/main.js')], { encoding: 'utf8' });
    ok(chk.status === 0, `quitar-mando (${v[0]}): main.js sin mando sigue siendo JS válido`, chk.stderr.slice(0, 200));
  }
  fs.rmSync(path.join(RAIZ, 'pruebas/sin-mando'), { recursive: true, force: true });
  depende(fs.existsSync(path.join(RAIZ, 'css/dentro.css')) && fs.existsSync(path.join(RAIZ, 'js/dentro.js')), 'Casa', '«La casa por dentro»: existen css/dentro.css y js/dentro.js (la página ya los enlaza)');
}

async function abrir(navegador, opciones, ruta = 'index.html', antes) {
  const ctx = await navegador.newContext({ deviceScaleFactor: 1, reducedMotion: 'reduce', ...opciones });
  const fuera = [];
  await ctx.route(u => !u.href.startsWith(URL_), r => { fuera.push(r.request().url()); r.abort(); });
  if (antes) await ctx.addInitScript(antes);
  const p = await ctx.newPage();
  const errores = [], fallos = [], otros = new Set();
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::|Failed to load resource|404/.test(m.text())) errores.push(m.text()); });
  p.on('pageerror', e => errores.push(String(e)));
  const anota = (u, txt) => { const o = deOtro(u); if (o) otros.add(o); else fallos.push(txt); };
  p.on('requestfailed', r => { if (r.url().startsWith(URL_) && r.failure()?.errorText !== 'net::ERR_ABORTED') anota(r.url(), r.url() + ' ' + (r.failure()?.errorText || '')); });
  p.on('response', r => { if (r.status() >= 400) anota(r.url(), r.url() + ' ' + r.status()); });
  await p.goto(URL_ + ruta, { waitUntil: 'load' });
  return { ctx, p, errores, fallos, fuera, otros };
}
const fotograma = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// lleva el scroll al primer punto de la parada n que hay dentro de la sección id y devuelve la s
const irParada = (p, id, n) => p.evaluate(async ([id, n]) => {
  const pt = [...document.getElementById(id).querySelectorAll(`[data-parada="${n}"]`)][0];
  const sec = pt.closest('.parada');
  const y = pt.dataset.en != null ? sec.getBoundingClientRect().top + scrollY + (+pt.dataset.en) * (sec.offsetHeight - innerHeight) : pt.getBoundingClientRect().top + scrollY - innerHeight / 2;
  scrollTo(0, Math.max(0, y));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return window.CANTERA.estado.s;
}, [id, n]);
const ANCHO = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/fotos.json'), 'utf8')).galeria.map(f => [f.nombre, f.ancho]));
const suma = (k, n) => { const [y, m, d] = k.split('-').map(Number); const f = new Date(y, m - 1, d + n); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };

const navegador = await chromium.launch({ args: ['--disable-3d-apis'] });
try {
  // ================= escritorio =================
  console.log('Escritorio 1440×900 (movimiento reducido, sin WebGL)');
  {
    const { ctx, p, errores, fallos, fuera, otros } = await abrir(navegador, { viewport: { width: 1440, height: 900 } });
    ok(fuera.length === 0, 'al cargar no se pide nada a terceros (sin Google Fonts, sin mapas, sin analítica)', fuera.slice(0, 3).join(' '));
    ok(await p.$eval('meta[name="robots"]', m => m.content.includes('noindex')), 'noindex (propuesta sin publicar)');
    ok(await p.evaluate(() => document.fonts.check('650 1em "Familjen Grotesk"')), 'la letra Familjen Grotesk (autoalojada) está cargada');
    ok(await p.locator('#mundo').count() === 1, 'existe el contenedor del mundo (#mundo)');
    await p.waitForFunction(() => document.documentElement.classList.contains('sin-3d'), null, { timeout: 5000 }).catch(() => {});
    depende(await p.evaluate(() => document.documentElement.classList.contains('sin-3d') && !!document.getElementById('mundo').dataset.motivo), 'Mundo', 'sin WebGL cae al plan B', await p.evaluate(() => document.getElementById('mundo').dataset.motivo || '(sin motivo)'));
    ok(await p.evaluate(() => !document.querySelector('#mundo canvas')), 'no se crea el lienzo 3D');
    await p.waitForSelector('#plan-b svg path', { timeout: 5000 }).catch(() => {});
    depende(await p.$$eval('#plan-b svg path', ps => ps.length >= 3), 'Mundo', 'plan B: se dibuja el horizonte');
    ok(await p.evaluate(() => window.CANTERA && window.CANTERA.estado && typeof window.CANTERA.estado.s === 'number'), 'window.CANTERA.estado.s existe (contrato con Mundo)');
    // la portada: el título en la columna izquierda (deja la casa a la derecha, acuerdo con Mundo)
    const col = async () => p.$eval('.llegada-entrada', e => { const r = e.getBoundingClientRect(); return { der: r.right / innerWidth, abajo: r.bottom <= innerHeight + 1 }; });
    const c1 = await col();
    await p.setViewportSize({ width: 1280, height: 720 }); await fotograma(p);
    const c2 = await col();
    await p.setViewportSize({ width: 1440, height: 900 }); await fotograma(p);
    ok(c1.der <= .45 && c2.der <= .45 && c1.abajo && c2.abajo, 'portada: el título no pasa del 45 % del ancho y cabe en la pantalla (1440×900 y 1280×720)', JSON.stringify([c1, c2]));
    const pbAntes = await p.evaluate(() => getComputedStyle(document.getElementById('plan-b')).getPropertyValue('--pb-cen'));
    // paradas
    const s2 = await irParada(p, 'foto', 2), s4 = await irParada(p, 'entorno', 4), s6 = await irParada(p, 'reservar', 6);
    ok(Math.abs(s2 - 2) < .05 && Math.abs(s4 - 4) < .05 && Math.abs(s6 - 6) < .05, 'el scroll lleva a las paradas 2, 4 y 6', `${s2.toFixed(2)} ${s4.toFixed(2)} ${s6.toFixed(2)}`);
    const s0 = await p.evaluate(async () => { scrollTo(0, 0); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return window.CANTERA.estado.s; });
    ok(s0 < .05, 'arriba del todo, parada 0', s0.toFixed(2));
    const pbDespues = await p.evaluate(async () => { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return getComputedStyle(document.getElementById('plan-b')).getPropertyValue('--pb-cen'); });
    depende(pbAntes && pbDespues && pbAntes !== pbDespues, 'Mundo', 'plan B: el cielo cambia con el recorrido (escucha «cantera:recorrido»)', `${pbAntes || '∅'} → ${pbDespues || '∅'}`);
    ok(await p.$eval('.galerias--pie', g => g.classList.contains('encendidas')), 'pie: las dos galerías se encienden al llegar');
    // el alzado en el plan B: entero, apaisado y dentro de su bloque
    await irParada(p, 'foto', 2);
    const alz = await p.evaluate(() => { const h = document.querySelector('[data-fachada]'), s = h && h.querySelector('svg'); if (!s) return null; const r = s.getBoundingClientRect(), b = s.closest('.bloque-texto').getBoundingClientRect(); const vb = s.viewBox.baseVal; const t = h.querySelectorAll('.fachada-tanda'); return { asp: r.width / r.height, vb: vb.width / vb.height, dentro: r.right <= b.right + 1, n: t.length }; });
    depende(alz && alz.n > 0 && Math.abs(alz.asp - alz.vb) < .05 && alz.dentro, 'Casa/Mundo', 'plan B: el alzado de la fachada sale entero y dentro de su bloque', JSON.stringify(alz));
    // la foto de la fachada en la parada 2
    await p.waitForFunction(() => { const i = document.querySelector('#foto-casa img'); return i && i.currentSrc && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
    const foto = await p.evaluate(() => {
      const h = document.querySelector('#foto-casa .foto-hueco'), r = h.getBoundingClientRect(), i = h.querySelector('img');
      return { op: +getComputedStyle(document.getElementById('mundo')).getPropertyValue('--foto'), asp: r.width / r.height, fa: +getComputedStyle(document.documentElement).getPropertyValue('--fa'), src: i.currentSrc, nw: i.naturalWidth, cw: r.width, cx: (r.left + r.right) / 2 / innerWidth };
    });
    ok(foto.op > .99, 'parada 2: la foto de la fachada entra entera (--foto = 1)', String(foto.op));
    ok(foto.nw > 0 && /fachada-(320|640)\.(avif|webp|jpg)/.test(foto.src), 'parada 2: la foto se ha cargado (diferida, al acercarse)', foto.src);
    ok(Math.abs(foto.asp - foto.fa) < .02 && Math.abs(foto.fa - 4 / 3) < .01, 'parada 2: el hueco tiene el aspecto de data/casa-foto.json (4:3)', `${foto.asp.toFixed(3)} / ${foto.fa}`);
    ok(foto.cw <= 640.5 && foto.nw >= foto.cw * .99 && Math.abs(foto.cx - .5) < .01, 'parada 2: hueco de 640 px como mucho, centrado, y la foto no se amplía', `${foto.nw} px en ${Math.round(foto.cw)} px`);
    ok(await p.evaluate(async () => { scrollTo(0, 0); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return +getComputedStyle(document.getElementById('mundo')).getPropertyValue('--foto') === 0; }), 'fuera de la parada 2 la foto no tapa el mundo (--foto = 0)');
    // textos: solo de datos, sin cifras de opiniones, sin raya
    const txt = await p.evaluate(() => document.body.innerText);
    ok(/Qué mitad de la casa es cada una[^.]*por confirmar/.test(txt), 'no se afirma qué mitad es cada dúplex («por confirmar»)');
    ok(/Wifi, aparcamiento, ropa de cama y toallas:\s*por confirmar/.test(txt) && /WhatsApp:\s*por confirmar/.test(txt), 'lo que no está en sus fichas sale «por confirmar» (wifi, aparcamiento, ropa, WhatsApp)');
    const op = await p.$eval('#opiniones', s => s.innerText);
    ok(!/(\d[,.]\d|\d)\s*(\/\s*\d|de 5|de 10)|estrella|★|\d+\s*(opiniones|reseñas|comentarios|valoraciones)|puntuaci|nota media/i.test(op), 'opiniones: sin nota ni número de opiniones');
    ok(await p.$$eval('#opiniones figure.cita', fs => fs.length >= 2 && fs.length <= 4 && fs.every(f => f.querySelector('blockquote') && /Escapada Rural/.test(f.querySelector('figcaption').textContent))), 'opiniones: pocas citas literales, con nombre, fecha y fuente');
    ok(await p.$eval('#opiniones a.enlace-fuera', a => /escapadarural\.com/.test(a.href) && a.target === '_blank' && /noopener/.test(a.rel)), 'opiniones: enlace a Escapada Rural (pestaña nueva, noopener)');
    ok(!/[—–]/.test(txt), 'sin rayas (— ni –) en el texto visible');
    ok(await p.$$eval('a[href^="tel:"]', as => as.some(a => a.href.includes('+34680755705')) && as.some(a => a.href.includes('+34985609044'))) && await p.$$eval('a[href^="mailto:info@apartamentosruraleslacantera.com"]', as => as.length >= 1), 'contacto: el móvil, el fijo y el correo, enlazados');
    ok(!(await p.$$eval('a[href*="wa.me"], a[href*="whatsapp"], a[href*="booking.com"]', as => as.length)), 'sin WhatsApp ni Booking (no los tienen verificados)');
    // María y Esperanza: el selector
    const aptoEv = await p.evaluate(() => { window.__apto = null; addEventListener('cantera:apto', e => { window.__apto = e.detail.apto; }); return true; });
    await irParada(p, 'apartamentos', 3);
    await p.click('.apto[data-apto="esperanza"]');
    const sel = await p.evaluate(() => ({
      ev: window.__apto, estado: window.CANTERA.estado.apto,
      pres: document.querySelector('.apto[data-apto="esperanza"]').getAttribute('aria-pressed') + '/' + document.querySelector('.apto[data-apto="maria"]').getAttribute('aria-pressed'),
      paneles: document.getElementById('panel-esperanza').hidden + '/' + document.getElementById('panel-maria').hidden,
      indice: [...document.querySelectorAll('.estancias-indice a')].map(a => a.getAttribute('href')).join(' '),
    }));
    ok(aptoEv && sel.ev === 'esperanza' && sel.estado === 'esperanza' && sel.pres === 'true/false' && sel.paneles === 'false/true' && /#e-esperanza-baja/.test(sel.indice) && /#e-fuera/.test(sel.indice), 'selector: Esperanza enciende su galería, cambia el panel y el índice, y avisa con «cantera:apto»', JSON.stringify(sel));
    // fotos por estancias, sin ampliar, y visor por nombre (de cada dúplex)
    const estancias = await p.$$eval('[data-estancia-de]', as => as.map(a => [a.id, a.querySelectorAll('[data-foto]').length]));
    ok(estancias.length === 9 && estancias.every(([, n]) => n >= 1), 'galería por estancias (4 de María, 4 de Esperanza y Fuera), todas con foto', JSON.stringify(estancias));
    const visorMal = [], cuentas = {};
    let total = 0;
    for (const apto of ['maria', 'esperanza']) {
      await p.click(`.apto[data-apto="${apto}"]`);
      const nombres = await p.$$eval('[data-foto]', bs => bs.filter(b => b.offsetParent).map(b => b.dataset.foto));
      total += nombres.length;
      const anchas = await p.$$eval('.foto img', is => is.filter(i => i.offsetParent).map(i => [i.alt.slice(0, 20), Math.round(i.getBoundingClientRect().width)]).filter(([, w]) => w > 640.5));
      if (anchas.length) visorMal.push(`${apto}: miniaturas más anchas que 640 px ${JSON.stringify(anchas.slice(0, 2))}`);
      for (const n of nombres) {
        await p.click(`[data-foto="${n}"]`);
        await p.waitForFunction(() => document.getElementById('visor').open, null, { timeout: 2000 }).catch(() => {});
        await p.waitForFunction(() => { const i = document.getElementById('visor-img'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 4000 }).catch(() => {});
        const v = await p.evaluate(() => { const i = document.getElementById('visor-img'); return { nombre: i.dataset.nombre, nw: i.naturalWidth, w: Math.round(i.getBoundingClientRect().width), open: document.getElementById('visor').open, foco: document.activeElement.id, cuenta: document.getElementById('visor-cuenta').textContent }; });
        if (!v.open || v.nombre !== n || !v.nw || v.foco !== 'visor-cerrar' || v.w > (ANCHO[n] || 640) + .5) visorMal.push(`${n}→${JSON.stringify(v)}`);
        cuentas[apto] = v.cuenta.replace(/^\d+ de /, '');
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => !document.getElementById('visor').open, null, { timeout: 2000 }).catch(() => {});
        if (await p.evaluate(n => document.activeElement?.dataset?.foto !== n, n)) visorMal.push(`${n}: el foco no vuelve a la miniatura`);
      }
    }
    ok(total >= 30 && !visorMal.length, `visor: las ${total} fotos abren la suya por nombre, a su tamaño (nunca más ancha) y devuelven el foco`, visorMal.slice(0, 3).join(' | '));
    ok(cuentas.maria === '21' && cuentas.esperanza === '19', 'visor: la serie es la del dúplex elegido más «Fuera» (María 14 + 7, Esperanza 12 + 7)', JSON.stringify(cuentas));
    await p.click('.apto[data-apto="maria"]');
    const prim = await p.$eval('[data-apto-panel="maria"] [data-foto]', b => b.dataset.foto);
    await p.click(`[data-foto="${prim}"]`);
    await p.keyboard.press('ArrowRight');
    const segunda = await p.$eval('#visor-img', i => i.dataset.nombre);
    ok(segunda !== prim && /^2 de \d+$/.test((await p.textContent('#visor-cuenta')).trim()), 'visor: las flechas pasan de foto', segunda);
    await p.keyboard.press('Escape');
    ok(await p.evaluate(() => typeof window.CANTERA.abrirFoto === 'function' && window.CANTERA.abrirFoto('esperanza-7') === true && document.getElementById('visor-img').dataset.nombre === 'esperanza-7'), 'CANTERA.abrirFoto(nombre) abre la foto (para «La casa por dentro»)');
    await p.keyboard.press('Escape');
    ok(await p.evaluate(() => { const d = document.getElementById('dentro'); return !!d && !!d.querySelector('[data-dentro] .dentro-rotulos') && d.hidden; }), '«La casa por dentro»: el hueco #dentro existe y sin WebGL queda oculto (queda la galería)');
    // estaciones
    await irParada(p, 'entorno', 4);
    await p.click('[data-estacion="invierno"]');
    ok(await p.$eval('[data-estacion="invierno"]', b => b.getAttribute('aria-pressed') === 'true') && await p.evaluate(() => window.CANTERA.estado.estacion === 'invierno'), 'estaciones: el botón cambia la estación');
    depende(/en Campiellos el sol sale a las \d\d:\d\d y se pone a las \d\d:\d\d/.test(await p.textContent('#estacion-sol')), 'Mundo', 'estaciones: horas de sol de Campiellos (sol.js)');
    // qué hay cerca
    const cerca = await p.$$eval('#cerca li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ')));
    ok(cerca.length >= 4 && /Rioseco/.test(cerca[0]) && cerca.every(c => /\d+(,\d)? km/.test(c) && /\d+ (min|h)/.test(c)), `el entorno: ${cerca.length} sitios con km y minutos, el más cerca primero`, cerca[0]);
    depende(fs.existsSync(path.join(RAIZ, 'data/distancias.json')), 'Mundo', 'el entorno sale de data/distancias.json (si falta, la web usa las rutas OSRM de DATOS)');
    depende(/\d+(,\d)? km/.test(await p.textContent('#ruta-xamoca')), 'Mundo', 'a pie: la PR.AS-123 con sus km (data/distancias.json → ruta)');
    // simulador de reservas
    await irParada(p, 'reservar', 6);
    ok(/Demostración/.test(await p.textContent('.sello-demo')) && /por confirmar/.test(await p.textContent('.sello-demo')), 'el motor se marca como demostración, con las tarifas «por confirmar»');
    ok(await p.$$eval('#motor input:not([type=radio]), #motor textarea, #motor form, #motor input[type=email], #motor input[type=tel]', e => e.length === 0), 'el motor no pide ningún dato personal (sin formulario ni campos de texto)');
    ok(await p.$$eval('.cal-mes', m => m.length === 2), 'calendario de dos meses en escritorio');
    ok(await p.$eval('#motor-tarifa', f => f.hidden), 'con 4 personas no sale «para dos»');
    const k = await p.evaluate(() => {
      const { ocupadas } = window.CANTERA.reserva;
      const suma = (k, n) => { const [y, m, d] = k.split('-').map(Number); const f = new Date(y, m - 1, d + n); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
      const dias = [...document.querySelectorAll('.cal-dia:not(:disabled)')].map(b => b.dataset.k);
      return dias.find(a => [0, 1, 2].every(i => !ocupadas.maria.has(suma(a, i)) && !ocupadas.esperanza.has(suma(a, i))) && dias.includes(suma(a, 3)));
    });
    ok(!!k, 'hay tres noches seguidas con los dos dúplex libres para probar');
    ok(await p.$$eval('.cal-dia.es-ocupado', b => b.length > 0 && b.every(x => x.disabled || x.classList.contains('es-salida'))), 'las noches ocupadas no se pueden elegir de llegada');
    await p.click(`.cal-dia[data-k="${k}"]`);
    await p.click(`.cal-dia[data-k="${suma(k, 1)}"]`);
    ok(/Mínimo 2 noches/.test(await p.textContent('#motor-resumen')), 'mínimo de 2 noches: avisa con una noche');
    await p.click(`.cal-dia[data-k="${suma(k, 3)}"]`);
    const esperado = (t, n) => p.evaluate(([k, t, n]) => { const r = window.CANTERA.reserva, P = window.CANTERA_CONFIG.precio; const suma = (k, d) => { const [y, m, dd] = k.split('-').map(Number); const f = new Date(y, m - 1, dd + d); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; }; let s = 0; for (let i = 0; i < 3; i++) s += (r.esAlta(suma(k, i)) ? P[t].alta : P[t].baja) * n; return new Intl.NumberFormat('es-ES').format(s) + ' €'; }, [k, t, n]);
    const res = (await p.textContent('#motor-resumen')).replace(/\s+/g, ' ');
    const e4 = await esperado('entero', 1);
    ok(/3 noches/.test(res) && /María o Esperanza/.test(res) && res.includes(e4) && await p.$$eval('#motor-resumen .precio-ejemplo', e => e.length === 1), `4 personas: el dúplex entero, ${e4} (tarifa de su web)`, res.slice(0, 160));
    ok(await p.$$eval('.cal-dia.es-tramo', b => b.length === 2), 'se marcan las noches del tramo');
    ok(await p.$eval('#motor-llamar', a => a.getAttribute('href') === 'tel:+34680755705'), 'el botón principal llama al 680 755 705');
    let mail = await p.$eval('#motor-correo', a => decodeURIComponent(a.href));
    ok(mail.startsWith('mailto:info@apartamentosruraleslacantera.com?subject=Reserva en La Cantera') && /4 personas/.test(mail) && /body=Hola, Luisa María/.test(mail) && /\(3 noches\)/.test(mail), 'correo ya escrito: asunto y cuerpo con dúplex, fechas y personas', mail.slice(0, 160));
    await p.click('[data-motor-apto="esperanza"]');
    mail = await p.$eval('#motor-correo', a => decodeURIComponent(a.href));
    ok(/el dúplex Esperanza/.test(mail) && /Esperanza/.test(await p.textContent('#motor-resumen')), 'elegir Esperanza: el resumen y el correo la nombran');
    await p.click('[data-motor-apto="cualquiera"]');
    await p.selectOption('#motor-personas', '2');
    await p.click(`.cal-dia[data-k="${k}"]`); await p.click(`.cal-dia[data-k="${suma(k, 3)}"]`);
    const e2 = await esperado('dos', 1);
    ok(!(await p.$eval('#motor-tarifa', f => f.hidden)) && (await p.textContent('#motor-resumen')).includes(e2), `2 personas: sale «para dos» y una habitación cuesta ${e2}`);
    await p.check('input[name="tarifa"][value="entero"]');
    ok((await p.textContent('#motor-resumen')).includes(e4), '2 personas con el dúplex entero: vuelve a la tarifa entera');
    await p.selectOption('#motor-personas', '8');
    await p.click(`.cal-dia[data-k="${k}"]`); await p.click(`.cal-dia[data-k="${suma(k, 3)}"]`);
    const e8 = await esperado('entero', 2);
    const r8 = await p.evaluate(() => ({ dis: [...document.querySelectorAll('[data-motor-apto]')].map(b => b.disabled).join('/'), res: document.getElementById('motor-resumen').textContent.replace(/\s+/g, ' '), mail: decodeURIComponent(document.getElementById('motor-correo').href) }));
    ok(r8.dis === 'true/true/false' && /los dos dúplex/.test(r8.res) && r8.res.includes(e8) && /los dos dúplex/.test(r8.mail) && /8 personas/.test(r8.mail), `más de 5 personas: los dos dúplex (${e8}), sin elegir uno`, JSON.stringify(r8).slice(0, 200));
    // mapa: nada hasta el clic
    ok(await p.$$eval('#mapa iframe', f => f.length === 0), 'mapa: no se carga sin el clic');
    await p.click('#mapa-boton');
    ok(await p.$eval('#mapa iframe', f => f.src.includes('google.com/maps') && f.src.includes('43.23')), 'mapa: el clic pone el mapa de Campiellos');
    // cookies y mando
    ok(await p.isVisible('#cookies'), 'aviso de cookies a la primera');
    await p.click('#cookies-ok');
    ok(await p.evaluate(() => getComputedStyle(document.getElementById('cookies')).display === 'none' && localStorage.getItem('cantera-cookies-vistas') === '1'), 'cookies: «Entendido» lo cierra de verdad y se recuerda');
    ok(await p.evaluate(() => document.getElementById('mando').hidden && getComputedStyle(document.getElementById('mando')).display === 'none'), 'el mando de maqueta no sale sin ?revision');
    // foco: la forma del paño (marco de 2 px + alféizar de 9 px) en enlace, campo y botón
    await p.evaluate(() => scrollTo(0, 0));
    const formas = [];
    for (const sel of ['.cabecera a[href="#casa"]', '#motor-personas', '.foto-abrir', '.apto[data-apto="maria"]']) {
      await p.evaluate(s => document.querySelector(s).focus({ preventScroll: false }), sel);
      await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
      await fotograma(p); await p.waitForTimeout(80);   // con movimiento reducido todo «transiciona» 0,01 ms
      formas.push(await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return { el: document.activeElement.tagName, ow: s.outlineWidth, os: s.outlineStyle, sh: s.boxShadow }; }));
    }
    ok(formas.every(f => f.ow === '2px' && f.os === 'solid' && /0px 9px 0px -2px/.test(f.sh)), 'foco visible con forma propia (marco de 2 px + alféizar) en enlace, campo y botones', JSON.stringify(formas));
    ok(errores.length === 0, 'sin errores de consola', errores.join(' | '));
    ok(fallos.length === 0, 'sin peticiones fallidas ni 404 (salvo los ficheros de otros agentes)', fallos.join(' | '));
    for (const o of otros) depende(false, o.split(':')[0], `falta ${o.split(': ')[1]} (la página lo pide)`);
    await ctx.close();
  }

  // ================= con ?revision: el mando =================
  console.log('Escritorio con ?revision (mando de maqueta)');
  {
    const { ctx, p, errores } = await abrir(navegador, { viewport: { width: 1440, height: 900 } }, 'index.html?revision');
    ok(await p.isVisible('#cookies') && !(await p.isVisible('#mando')), 'el mando se aparta mientras está el aviso de cookies');
    await p.click('#cookies-ok');
    ok(await p.isVisible('#mando'), 'y aparece al cerrarlo');
    const color = () => p.$eval('.boton--acento', b => getComputedStyle(b).backgroundColor);
    const miel = await color();
    await p.click('[data-paleta="prado"]'); const prado = await color();
    await p.click('[data-paleta="pena"]'); const pena = await color();
    ok(new Set([miel, prado, pena]).size === 3, 'las tres paletas cambian el color computado del botón', `${miel} · ${prado} · ${pena}`);
    ok(await p.$eval('[data-paleta="pena"]', b => b.getAttribute('aria-pressed') === 'true') && await p.evaluate(() => localStorage.getItem('cantera-paleta') === 'pena'), 'paleta: aria-pressed y localStorage');
    await p.evaluate(() => { window.__dens = null; addEventListener('cantera:densidad', e => { window.__dens = e.detail.sobria; }); });
    await p.click('[data-densidad="sobria"]');
    await fotograma(p); await p.waitForTimeout(80);
    const sob = await p.evaluate(() => ({ cl: document.documentElement.classList.contains('sobria'), diario: getComputedStyle(document.getElementById('diario')).display, fotos: getComputedStyle(document.querySelector('.fotos')).backgroundColor, estado: window.CANTERA.estado.sobria, ev: window.__dens }));
    ok(sob.cl && sob.diario !== 'none' && sob.estado === true && sob.ev === true && sob.fotos === 'rgba(0, 0, 0, 0)', 'sobria: sin carpintería en la galería, entra la tira de datos y avisa con «cantera:densidad»', JSON.stringify(sob));
    await p.reload({ waitUntil: 'load' });
    ok(await p.evaluate(() => document.documentElement.classList.contains('sobria') && document.documentElement.classList.contains('paleta-pena')), 'al recargar, versión y paleta guardadas se aplican antes de pintar');
    await p.click('[data-densidad="galerias"]'); await p.click('[data-paleta="miel"]');
    await p.waitForFunction(c => getComputedStyle(document.querySelector('.boton--acento')).backgroundColor === c, miel, { timeout: 2000 }).catch(() => {});
    ok(await p.evaluate(() => !document.documentElement.classList.contains('sobria') && !document.documentElement.classList.contains('paleta-pena')) && await color() === miel, 'se puede volver a Galerías y Miel');
    ok(errores.length === 0, 'sin errores de consola', errores.join(' | '));
    await ctx.close();
  }

  // ================= móvil =================
  async function desbordes(p) {
    const alto = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < alto; y += 700) {
      await p.evaluate(y => scrollTo(0, y), y); await fotograma(p);
      const r = await p.evaluate(() => {
        const W = innerWidth, malos = [];
        const enScroll = el => { for (let e = el.parentElement; e; e = e.parentElement) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(e).overflowX)) return true; } return false; };
        for (const el of document.querySelectorAll('main *, .pie *, .cabecera *, .hora, .cookies, .diario')) {
          const r = el.getBoundingClientRect();
          if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
          if ((r.right > W + 1 || r.left < -1) && !enScroll(el) && !el.closest('.menu')) malos.push(el.tagName + '.' + el.className + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
        }
        return { iw: innerWidth, sw: document.documentElement.scrollWidth, malos: malos.slice(0, 4) };
      });
      if (r.malos.length || r.sw > r.iw) return { y, ...r };
    }
    return null;
  }
  console.log('Móvil 390×844 (táctil, movimiento reducido, sin WebGL)');
  {
    const { ctx, p, errores, fallos } = await abrir(navegador, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await p.waitForSelector('#plan-b svg path', { timeout: 5000 }).catch(() => {});
    const peor = await desbordes(p);
    ok(!peor, 'sin desborde horizontal a 390 px en toda la página', peor ? JSON.stringify(peor) : '');
    // menú móvil
    await p.evaluate(() => scrollTo(0, 1200)); await fotograma(p);
    await p.tap('#menu-boton');
    await p.waitForFunction(() => document.getElementById('menu').classList.contains('abierto'), null, { timeout: 2000 }).catch(() => {});
    await fotograma(p);
    const rect = await p.$eval('#menu', m => { const r = m.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), vis: getComputedStyle(m).visibility }; });
    ok(rect.top >= -1 && rect.h >= 800 && rect.vis === 'visible', 'menú móvil: abierto cubre la pantalla', JSON.stringify(rect));
    await p.tap('#menu-boton');
    ok(await p.evaluate(() => document.getElementById('menu-boton').getAttribute('aria-expanded') === 'false'), 'el menú se cierra');
    ok(await p.$$eval('.cal-mes', m => m.length === 1), 'calendario de un mes en el móvil');
    // gesto táctil en la galería: deslizar sobre una estancia pasa a la misma del otro dúplex, a la misma altura
    const gesto = await p.evaluate(async () => {
      const est = document.getElementById('e-maria-matrimonio');
      est.scrollIntoView(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const antes = est.getBoundingClientRect().top, objetivo = est.querySelector('p');
      const t = (x, y) => new Touch({ identifier: 3, target: objetivo, clientX: x, clientY: y });
      objetivo.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(320, 300)], changedTouches: [t(320, 300)] }));
      objetivo.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(110, 310)] }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { apto: window.CANTERA.estado.apto, salto: Math.round(document.getElementById('e-esperanza-matrimonio').getBoundingClientRect().top - antes) };
    });
    ok(gesto.apto === 'esperanza' && Math.abs(gesto.salto) <= 2, 'gesto táctil: deslizar sobre «Dormitorio de matrimonio» pasa al de Esperanza sin saltar', JSON.stringify(gesto));
    // gesto táctil: deslizar en el visor pasa de foto
    const primera = await p.$eval('[data-apto-panel="esperanza"] [data-foto]', b => b.dataset.foto);
    await p.tap(`[data-foto="${primera}"]`);
    await p.waitForFunction(() => document.getElementById('visor').open, null, { timeout: 2000 }).catch(() => {});
    await p.evaluate(() => {
      const v = document.getElementById('visor'), o = { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 7 };
      v.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: 300, clientY: 400 }));
      v.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: 120, clientY: 410 }));
    });
    ok(await p.$eval('#visor-img', (i, n) => i.dataset.nombre !== n, primera), 'gesto táctil: deslizar en el visor pasa a la siguiente foto');
    await p.keyboard.press('Escape');
    ok(errores.length === 0, 'sin errores de consola', errores.join(' | '));
    ok(fallos.length === 0, 'sin peticiones fallidas (salvo los ficheros de otros agentes)', fallos.join(' | '));
    await ctx.close();
  }
  console.log('Móvil 390×844 con ?revision, versión sobria');
  {
    const { ctx, p, errores } = await abrir(navegador, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'index.html?revision',
      () => { try { localStorage.setItem('cantera-cookies-vistas', '1'); localStorage.setItem('cantera-densidad', 'sobria'); } catch (e) {} });
    ok(await p.evaluate(() => document.documentElement.classList.contains('sobria')), 'sobria guardada se aplica en el móvil');
    const peor = await desbordes(p);
    ok(!peor, 'sobria: sin desborde horizontal a 390 px', peor ? JSON.stringify(peor) : '');
    ok(errores.length === 0, 'sin errores de consola', errores.join(' | '));
    await ctx.close();
  }

  // ================= otras páginas =================
  console.log('Páginas legales y 404');
  {
    const ctx = await navegador.newContext({ deviceScaleFactor: 1, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    await ctx.route(u => !u.href.startsWith(URL_), r => r.abort());
    for (const f of LEGALES) {
      const p = await ctx.newPage(); const err = [], fallos = [];
      p.on('pageerror', e => err.push(String(e)));
      p.on('response', r => { if (r.status() >= 400) fallos.push(r.url()); });
      const r = await p.goto(URL_ + f, { waitUntil: 'load' });
      const d = await p.evaluate(() => ({
        noindex: document.querySelector('meta[name="robots"]').content.includes('noindex'),
        h1: !!document.querySelector('h1'), texto: document.body.innerText,
        sw: document.documentElement.scrollWidth, iw: innerWidth,
        enlaces: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !/^(https?:|mailto:|tel:|#)/.test(h)),
      }));
      const rotos = d.enlaces.filter(h => { const q = h.split(/[?#]/)[0]; return q && q !== './' && !fs.existsSync(path.join(RAIZ, q)); });
      ok(r.status() === 200 && d.noindex && d.h1 && !err.length && !fallos.length && d.sw <= d.iw && !rotos.length && !/[—–]/.test(d.texto), `${f}: carga, noindex, título, sin errores, sin desborde, sin rayas, enlaces internos bien`, [...err, ...fallos, ...rotos].join(' '));
      if (f === 'aviso-legal.html') ok(/Titular de la actividad\s*por confirmar/.test(d.texto) && /AR-631-AS\s*por comprobar/.test(d.texto) && !/NIF\s*[:]?\s*[0-9A-Z]{8,9}/.test(d.texto), 'aviso legal: titular por confirmar (sin apellidos ni NIF) y registro AR-631-AS por comprobar');
      if (f === 'cookies.html') ok(/cantera-cookies-vistas/.test(d.texto) && /cantera-densidad/.test(d.texto), 'cookies: nombra las claves de verdad (cantera-*)');
      if (f === 'privacidad.html') ok(/Responsable del tratamiento: por confirmar/.test(d.texto), 'privacidad: responsable por confirmar');
      await p.close();
    }
    await ctx.close();
  }
} finally {
  await navegador.close();
  servidor.close();
}
console.log(`\n${bien} bien · ${mal} mal${esperas.length ? ` · ${esperas.length} a la espera de otro agente` : ''}`);
for (const e of esperas) console.log('  ⧗', e);
process.exit(mal ? 1 : 0);
