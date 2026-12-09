/* LCP en móvil: UNA carga en frío, 390×844, escala 1, sin WebGL (--disable-3d-apis, como un móvil
   que cae al plan B), CPU ×4 y red «4G lenta» de Lighthouse (150 ms, 1,6 Mbit/s bajada, 750 kbit/s
   subida). Lo de fuera se corta. Uso: node scripts/lcp.mjs   (puerto 9016) */
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire('C:/Users/alvar/Desktop/WEBS NEGOCIOS/alvarotaiagu.github.io/');
const { chromium } = require('playwright');
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(o => srv.listen(9016, o));
const b = await chromium.launch({ args: ['--disable-3d-apis'] });
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(u => !u.href.startsWith('http://localhost:9016/'), r => r.abort());
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0; const pedidos = [];
  p.on('requestfinished', async q => { pedidos.push(q.url().replace('http://localhost:9016/', '')); try { bytes += (await q.sizes()).responseBodySize; } catch (e) {} });
  await p.addInitScript(() => {
    window.__lcp = []; window.__cls = 0;
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp.push({ t: e.startTime, el: e.element ? e.element.tagName + (e.element.id ? '#' + e.element.id : '') + '.' + String(e.element.className).split(' ')[0] : '?', url: e.url || '', size: e.size }); }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const t0 = Date.now();
  await p.goto('http://localhost:9016/index.html', { waitUntil: 'load', timeout: 60000 });
  const tLoad = Date.now() - t0;
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, motivo: document.getElementById('mundo').dataset.motivo }));
  const ult = r.lcp[r.lcp.length - 1];
  console.log(`LCP ${Math.round(ult.t)} ms · ${ult.el} ${ult.url} (${ult.size} px²)`);
  console.log(`FCP ${Math.round(r.fcp)} ms · CLS ${r.cls.toFixed(3)} · load ${tLoad} ms · plan B: ${r.motivo}`);
  console.log(`${pedidos.length} peticiones hasta ahora, ${(bytes / 1024).toFixed(0)} KB`);
  console.log(pedidos.join('\n'));
} finally { await b.close(); srv.close(); }
