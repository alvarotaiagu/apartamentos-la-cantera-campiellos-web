"""Paso 4 · Las piedras de verdad de la fachada SE y la textura.
Entrada: ref/raw/casa-lamina-se.png (casa-foto.py: exterior2 + exterior1 fundidas en el muro, 120 px/m)
y data/casa.json (casa-medidas.py).
1. Recorta la fachada y le quita la luz fuerte (exterior2 es de cielo cubierto: poca; se allana la
   luminancia de gran tamaño al 40 % para que la piedra no lleve la luz de la foto además del sol del 3D).
2. Segmenta las piedras de la mampostería (planta baja, faja entre plantas y pilastras): las llagas son más
   claras que la piedra y casi sin color → umbral local + transformada de distancia + cuencas. Cada piedra:
   su rectángulo en metros, su color medio y un relieve de 2–5 cm (más cuanto más grande).
3. Paleta (k-medias) y tamaños para las caras sin foto (trasera y medianeras).
Salida: img/casa/fachada-se-{1280,640}.{webp,jpg}, data/casa-piedras.json, js/mundo/casa/datos.js,
        ref/casa-prueba/piedras.jpg (amarillo: piedra de la foto).
Uso: python -I -X utf8 scripts/casa-piedras.py"""
import cv2, numpy as np, json, os
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(RAIZ, *a)
casa = json.load(open(P('data/casa.json'), encoding='utf-8'))
LA = casa['lamina']; S = LA['S']; LU0, LY1 = LA['u0'], LA['y1']
lam = cv2.imread(P(LA['png']))
TX = {'u0': -0.6, 'u1': 10.15, 'y0': -0.2, 'y1': 6.2}             # lo que lleva la textura
x0, x1 = int(round((TX['u0'] - LU0) * S)), int(round((TX['u1'] - LU0) * S))
y0, y1 = int(round((LY1 - TX['y1']) * S)), int(round((LY1 - TX['y0']) * S))
img = lam[y0:y1, x0:x1].copy(); h, w = img.shape[:2]
uu = TX['u0'] + (np.arange(w) + .5) / S; yy = TX['y1'] - (np.arange(h) + .5) / S
U, Y = np.meshgrid(uu, yy)
F = casa['fachadaSE']; L = casa['planta']['largo']
caja = lambda r, m=0.0: (U > r[0] - m) & (U < r[2] + m) & (Y > r[1] - m) & (Y < r[3] + m)
# lo que NO es mampostería en el plano del muro
no = np.zeros((h, w), bool)
for q in F['huecos']: no |= caja([q['u0'], q['y0'], q['u1'], q['y1']], .02)
for g in F['galerias']: no |= caja([g['abertura'][0], 3.30, g['abertura'][1], 5.62], .01)
T = F['panoTablas']; no |= caja([T['u0'], T['y0'], T['u1'], T['y1']], .02)
C = F['cabezal']; no |= caja([C['u0'], C['y0'], C['u1'], C['y1']], .02)
V = F['viga']; no |= caja([V['u0'], V['y0'], V['u1'], V['y1']], .03)
Rp = F['repisa']; no |= caja([Rp['u0'], Rp['y0'], Rp['u1'], Rp['y1']], .02)
for a in F['alfeizares']: no |= caja([a['u0'], a['y0'], a['u1'], a['y1']], .02)
for a in F['umbrales']: no |= caja([a['u0'], -0.2, a['u1'], a['y1']], .02)
for k in ('placaAT', 'contador', 'placaMadera'): q = F[k]; no |= caja([q['u0'], q['y0'], q['u1'], q['y1']], .03)
no |= caja([0.12, 3.45, 0.40, 3.95], .02)     # caja blanca de la luz (planta alta, izquierda)
for fa in F['faroles']: no |= caja([fa['u'] - .13, fa['y0'] - .05, fa['u'] + .13, fa['y1'] + .12])
techo = casa['alturas']['alero']['muroTope']
muro = (U > 0) & (U < L) & (Y > 0.02) & (Y < techo[0] + (techo[1] - techo[0]) * U / L - .04)
valido = img.sum(2) > 30
mamp = muro & ~no & valido
# bajantes (cobre) delante de la mampostería en las esquinas: fuera de las piedras
for b in F['bajantes']: mamp &= ~((U > b['u'] - .06) & (U < b['u'] + .06))

# ---- quitar la luz fuerte (allanar la luminancia de gran tamaño al 40 %) ----
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
Lc = lab[..., 0]; mm = mamp.astype(np.float32)
sig = 0.6 * S
somb = cv2.GaussianBlur(Lc * mm, (0, 0), sig) / (cv2.GaussianBlur(mm, (0, 0), sig) + 1e-3)
media = (Lc * mm).sum() / mm.sum()
lab[..., 0] = np.where(muro, np.clip(Lc - 0.4 * (somb - media), 0, 255), Lc)
# la foto es de cielo cubierto y sale fría: medio paso hacia neutro en b (amarillo-azul)
lab[..., 2] = np.where(muro, lab[..., 2] + 0.5 * (128 + 6 - np.median(lab[..., 2][mamp])), lab[..., 2])
tex = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
os.makedirs(P('img/casa'), exist_ok=True)
for ancho in (1280, 640):
    t = cv2.resize(tex, (ancho, int(round(h * ancho / w))), interpolation=cv2.INTER_AREA if ancho < w else cv2.INTER_CUBIC)
    cv2.imwrite(P(f'img/casa/fachada-se-{ancho}.jpg'), t, [cv2.IMWRITE_JPEG_QUALITY, 84, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    cv2.imwrite(P(f'img/casa/fachada-se-{ancho}.webp'), t, [cv2.IMWRITE_WEBP_QUALITY, 82])

# ---- piedras: llagas claras y sin color → cuencas ----
labS = cv2.cvtColor(tex, cv2.COLOR_BGR2LAB).astype(np.float32)
g = cv2.GaussianBlur(labS[..., 0], (0, 0), 0.8); croma = np.hypot(labS[..., 1] - 128, labS[..., 2] - 128)
# llaga = línea fina y clara (sombrero de copa blanco de 7 px ≈ 6 cm): así los sillarejos claros y
# grandes de esquinas y jambas no se toman por mortero
th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
llaga = (th > 7) & (croma < 16)
llaga = cv2.morphologyEx(llaga.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8)) > 0
piedra = (mamp & ~llaga).astype(np.uint8)
piedra = cv2.morphologyEx(piedra, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
dist = cv2.distanceTransform(piedra, cv2.DIST_L2, 5)
cima = (dist >= cv2.dilate(dist, np.ones((11, 11), np.uint8)) - 1e-3) & (dist > 2.2)
n_m, marc = cv2.connectedComponents(cima.astype(np.uint8))
marc = marc.astype(np.int32); fondo = n_m + 1
marc[piedra == 0] = fondo
d8 = cv2.normalize(-dist, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
lab_ = cv2.watershed(cv2.merge([d8, d8, d8]), marc)
lab_[(lab_ == fondo) | (piedra == 0)] = 0; lab_[lab_ < 0] = 0
rng = np.random.default_rng(134)
pied = []; colores = []; areas = []
idx = np.argsort(lab_.ravel(), kind='stable'); lv = lab_.ravel()[idx]
cortes = np.r_[np.searchsorted(lv, np.arange(1, n_m + 1)), len(lv)]
for reg in range(1, n_m):
    sel = idx[cortes[reg - 1]:cortes[reg]]
    if len(sel) < 45: continue
    ys, xs = np.divmod(sel, w)
    a_, b_ = np.percentile(xs, [6, 94]); c_, d_ = np.percentile(ys, [6, 94])
    if b_ - a_ < 4 or d_ - c_ < 3 or (b_ - a_) > 8 * (d_ - c_): continue
    u0, u1 = TX['u0'] + a_ / S, TX['u0'] + (b_ + 1) / S
    yb, yt = TX['y1'] - (d_ + 1) / S, TX['y1'] - c_ / S
    col = tex[ys, xs].mean(0)[::-1]
    lado = np.sqrt(len(xs)) / S
    relieve = 0.02 + 0.03 * min(1, lado / 0.3) + rng.uniform(-.004, .004)
    pied.append([round(u0, 3), round(yb, 3), round(u1, 3), round(yt, 3), round(relieve, 3), '#%02x%02x%02x' % tuple(int(v) for v in col)])
    colores.append(col); areas.append(len(xs))
# sin solapes grandes (cuencas irregulares → rectángulos): gana la más grande
orden_ = np.argsort([-(p[2] - p[0]) * (p[3] - p[1]) for p in pied]); quedan = []
for i in orden_:
    p = pied[i]; ar = (p[2] - p[0]) * (p[3] - p[1])
    if any(max(0, min(p[2], q[2]) - max(p[0], q[0])) * max(0, min(p[3], q[3]) - max(p[1], q[1])) > .3 * min(ar, (q[2] - q[0]) * (q[3] - q[1])) for q in (pied[j] for j in quedan)): continue
    quedan.append(i)
quedan.sort(); pied = [pied[i] for i in quedan]; colores = [colores[i] for i in quedan]; areas = [areas[i] for i in quedan]
pied.sort(key=lambda p: (round(p[1] * 4), p[0]))
colores = np.array(colores, np.float32); areas = np.array(areas, np.float32)
rep = np.repeat(colores, np.clip((areas / areas.mean()).astype(int), 1, 6), axis=0)
_, lb, cen = cv2.kmeans(rep, 8, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 50, .5), 4, cv2.KMEANS_PP_CENTERS)
cuenta = np.bincount(lb.ravel(), minlength=8); orden = np.argsort(-cuenta)
paleta = ['#%02x%02x%02x' % tuple(int(v) for v in cen[i]) for i in orden]
anchos = np.array([p[2] - p[0] for p in pied]); altos = np.array([p[3] - p[1] for p in pied])
mort = tex[mamp & llaga].mean(0)[::-1]
medidas = {'ancho_p10_50_90': [round(float(v), 3) for v in np.percentile(anchos, [10, 50, 90])],
           'alto_p10_50_90': [round(float(v), 3) for v in np.percentile(altos, [10, 50, 90])],
           'mortero': '#%02x%02x%02x' % tuple(int(v) for v in mort)}
out = {'fuente': 'segmentación de la fachada SE rectificada (scripts/casa-piedras.py)', 'campos': ['u0', 'y0', 'u1', 'y1', 'relieve', 'color'],
       'n': len(pied), 'paleta': paleta, 'paletaPeso': [int(cuenta[i]) for i in orden], 'medidas': medidas,
       'textura': {**TX, 'px': [w, h], 'base': 'img/casa/fachada-se'}, 'piedras': pied}
json.dump(out, open(P('data/casa-piedras.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
os.makedirs(P('js/mundo/casa'), exist_ok=True)
with open(P('js/mundo/casa/datos.js'), 'w', encoding='utf-8') as fjs:
    fjs.write('/* Generado por scripts/casa-piedras.py desde data/casa.json y data/casa-piedras.json. No editar a mano. */\n')
    fjs.write('export const CASA = ' + json.dumps(casa, ensure_ascii=False, separators=(',', ':')) + ';\n')
    fjs.write('export const PIEDRAS = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
vis = cv2.resize(tex, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
for p in pied:
    a = (int((p[0] - TX['u0']) * S * 2), int((TX['y1'] - p[3]) * S * 2)); b = (int((p[2] - TX['u0']) * S * 2), int((TX['y1'] - p[1]) * S * 2))
    cv2.rectangle(vis, a, b, (0, 255, 255), 1)
cv2.imwrite(P('ref/casa-prueba/piedras.jpg'), vis, [cv2.IMWRITE_JPEG_QUALITY, 80])
print(len(pied), 'piedras · paleta', paleta, '·', medidas)
