"""Paso 5 · La prueba de fidelidad, sin WebGL.
Pinta el modelo (casa-modelo.js, volcado por scripts/casa-geometria.mjs) por software —búfer de profundidad
y Lambert a mano, colores planos SIN la foto encima (si llevara la foto, casaría siempre)— desde la cámara
de cada foto y lo superpone a ella:
  · frontal (exterior2, la de la parada 2): superpuesta-fundido.jpg (50 %), superpuesta-diferencia.jpg,
    superpuesta-bordes.jpg (contornos de la madera, cristales, puertas y canecillos en amarillo; silueta
    contra el cielo en magenta) y modelo-desde-la-foto.jpg;
  · escorzos: escorzo-so-*.jpg contra exterior3 y escorzo-ne-*.jpg contra cabecera-03 (la de exterior6 es
    de otro día, con sol y macetas, y no da puntos suficientes: 21);
  · vistas.jpg: SO, SE, NE alto y trasera NO, para ver lo deducido.
La cámara de cada escorzo sale de casar su foto (rectificada con sus fugas) con la lámina de la fachada
(SIFT + RANSAC) y resolver la pose (solvePnP) con la focal que menos error deja.
Imprime los números: distancia mediana de los bordes del modelo a los bordes de la foto y error de la
silueta del alero contra el cielo, en px de la foto.
Uso: python -I -X utf8 scripts/casa-prueba.py"""
import cv2, numpy as np, json, os, subprocess, math
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(RAIZ, *a)
geo = json.loads(subprocess.run(['node', '--no-warnings', P('scripts/casa-geometria.mjs')], capture_output=True, cwd=RAIZ).stdout)
foto = json.load(open(P('data/casa-foto.json'), encoding='utf-8'))
casa = json.load(open(P('data/casa.json'), encoding='utf-8'))
M = casa['marco']; SO = np.array(M['esquinaSO']); DV = np.array(M['dir']); NV = np.array(M['normal'])
def a_huella(u, y, f):
    xz = SO + DV * u + NV * f; return np.array([xz[0], y, xz[1]])
LUZ = np.array([.2, .9, .4]); LUZ /= np.linalg.norm(LUZ)                    # cielo cubierto: luz alta y suave
BORDE = ('maderaFoto', 'vidrio', 'puerta', 'canecillo', 'farol', 'chapa', 'losa', 'tablaAlero')

polis = []   # (puntos 3D, color BGR, tipo, centro de la pieza o None)
for q, c, k, cen in zip(geo['quads'], geo['cols'], geo['kinds'], geo['cens']):
    polis.append((np.array(q, float), np.array([c & 255, (c >> 8) & 255, (c >> 16) & 255], float), k, np.array(cen, float)))
for t, c in zip(geo['tris'], geo['tcol']):
    polis.append((np.array(t, float), (np.array(c).mean(0) * 255)[::-1], 'teja', None))
KIND = {k: i + 1 for i, k in enumerate(sorted(set(p[2] for p in polis)))}

def camara(pos, mira, fov, W, H, alabeo=0.0):
    pos = np.array(pos, float); fw = np.array(mira, float) - pos; fw /= np.linalg.norm(fw)
    de = np.cross(fw, [0, 1, 0]); de /= np.linalg.norm(de); ar = np.cross(de, fw)
    a = math.radians(alabeo); de, ar = de * math.cos(a) + ar * math.sin(a), ar * math.cos(a) - de * math.sin(a)
    f = H / 2 / math.tan(math.radians(fov) / 2)
    return pos, fw, de, ar, f, W, H

def pintar(cam, fondo=None, sin=()):
    pos, fw, de, ar, f, W, H = cam
    img = np.full((H, W, 3), (235, 215, 190), np.uint8) if fondo is None else fondo.copy()
    if fondo is None: img[int(H * .62):] = (120, 135, 125)
    zb = np.zeros((H, W), np.float32); idb = np.zeros((H, W), np.int32); kb = np.zeros((H, W), np.uint8)
    for n_, (pts, col, k, cen) in enumerate(polis):
        if k in sin: continue
        d = pts - pos; z = d @ fw
        if (z < .3).any(): continue
        n = np.cross(pts[1] - pts[0], pts[2] - pts[0]); nn = np.linalg.norm(n)
        if nn < 1e-9: continue
        n /= nn; pc = pts.mean(0)
        if cen is not None:
            if n @ (pc - cen) < 0: n = -n
            if n @ (pos - pc) <= 0: continue                     # cara de espaldas
        elif n @ (pos - pc) < 0: n = -n
        x = f * (d @ de) / z + W / 2; y = H / 2 - f * (d @ ar) / z
        if x.max() < 0 or x.min() > W or y.max() < 0 or y.min() > H: continue
        c = (col * (.5 + .5 * max(0, n @ LUZ))).astype(np.float32)
        iz = 1 / z; pid = n_ // 6 + 1 if cen is not None else 0
        for t in ([0, 1, 2], [0, 2, 3]) if len(pts) == 4 else ([0, 1, 2],):
            X, Y, IZ = x[t], y[t], iz[t]
            x0, x1 = max(0, int(X.min())), min(W - 1, int(np.ceil(X.max()))); y0, y1 = max(0, int(Y.min())), min(H - 1, int(np.ceil(Y.max())))
            if x1 < x0 or y1 < y0: continue
            den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2])
            if abs(den) < 1e-9: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            l0 = ((Y[1] - Y[2]) * (gx - X[2]) + (X[2] - X[1]) * (gy - Y[2])) / den
            l1 = ((Y[2] - Y[0]) * (gx - X[2]) + (X[0] - X[2]) * (gy - Y[2])) / den
            l2 = 1 - l0 - l1
            dentro = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not dentro.any(): continue
            zz = l0 * IZ[0] + l1 * IZ[1] + l2 * IZ[2]
            sub = zb[y0:y1 + 1, x0:x1 + 1]; ok = dentro & (zz > sub)
            sub[ok] = zz[ok]; img[y0:y1 + 1, x0:x1 + 1][ok] = c
            idb[y0:y1 + 1, x0:x1 + 1][ok] = pid; kb[y0:y1 + 1, x0:x1 + 1][ok] = KIND[k]
    # bordes: cambio de pieza donde una de las dos es madera, cristal, puerta, canecillo…
    sel = np.isin(kb, [KIND[k] for k in BORDE if k in KIND])
    cambio = (np.abs(np.diff(idb, axis=0, prepend=idb[:1])) > 0) | (np.abs(np.diff(idb, axis=1, prepend=idb[:, :1])) > 0)
    bordes = (cambio & (sel | np.roll(sel, 1, 0) | np.roll(sel, 1, 1))).astype(np.uint8)
    return img, bordes, zb > 0

def medir(ph, bordes, casa_m, zona):
    """distancia mediana (px) de los bordes del modelo a los bordes de la foto, en la zona de la casa;
    y error medio de la silueta contra el cielo (px) columna a columna."""
    g = cv2.cvtColor(ph, cv2.COLOR_BGR2GRAY)
    can = cv2.Canny(cv2.GaussianBlur(g, (3, 3), 0), 40, 110)
    dt = cv2.distanceTransform((can == 0).astype(np.uint8), cv2.DIST_L2, 3)
    x0, y0, x1, y1 = zona
    b = bordes[y0:y1, x0:x1] > 0
    dmed = float(np.median(dt[y0:y1, x0:x1][b])) if b.any() else None
    p90 = float(np.percentile(dt[y0:y1, x0:x1][b], 90)) if b.any() else None
    # silueta: primera fila de casa (modelo) vs primera fila no-cielo (foto: claro y poco saturado)
    hsv = cv2.cvtColor(ph, cv2.COLOR_BGR2HSV)
    cielo = (hsv[..., 2] > 175) & (hsv[..., 1] < 40)
    difs = []
    for x in range(x0, x1, 2):
        cm = np.where(casa_m[:, x])[0]; cf = np.where(~cielo[:, x])[0]
        if len(cm) and len(cf) and cm[0] > 2: difs.append(cm[0] - cf[0])
    return dmed, p90, (float(np.mean(np.abs(difs))) if difs else None), (float(np.mean(difs)) if difs else None)

def superponer(ph, ren, bordes, casa_m, nombre):
    H, W = ph.shape[:2]
    cv2.imwrite(P(f'ref/casa-prueba/{nombre}-modelo.jpg'), ren, [cv2.IMWRITE_JPEG_QUALITY, 88])
    cv2.imwrite(P(f'ref/casa-prueba/{nombre}-fundido.jpg'), cv2.addWeighted(ph, .5, ren, .5, 0), [cv2.IMWRITE_JPEG_QUALITY, 88])
    dif = cv2.absdiff(cv2.GaussianBlur(ph, (0, 0), 1.5), cv2.GaussianBlur(ren, (0, 0), 1.5))
    cv2.imwrite(P(f'ref/casa-prueba/{nombre}-diferencia.jpg'), cv2.convertScaleAbs(dif, alpha=1.6), [cv2.IMWRITE_JPEG_QUALITY, 88])
    sil = cv2.morphologyEx(casa_m.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
    sup = ph.copy(); sup[bordes > 0] = (0, 255, 255); sup[sil > 0] = (255, 0, 255)
    big = cv2.resize(sup, (W * 2, H * 2), interpolation=cv2.INTER_NEAREST)
    cv2.imwrite(P(f'ref/casa-prueba/{nombre}-bordes.jpg'), big, [cv2.IMWRITE_JPEG_QUALITY, 90])

# ---------------- frontal: la cámara de la parada 2 ----------------
os.makedirs(P('ref/casa-prueba'), exist_ok=True)
ph = cv2.imread(P(foto['foto'])); H, W = ph.shape[:2]
cam = camara(foto['pos'], foto['mira'], foto['fov'], W, H, foto.get('alabeo_grados', 0))
fondo = np.full_like(ph, (235, 215, 190)); fondo[int(H * .93):] = (150, 160, 160)
ren, bordes, casa_m = pintar(cam, fondo)
superponer(ph, ren, bordes, casa_m, 'superpuesta')
numeros = {'frontal (exterior2)': medir(ph, bordes, casa_m, (25, 40, 625, 470))}

# ---------------- escorzos: pose por la lámina ----------------
lamg = cv2.imread(P(casa['lamina']['png'])); LA = casa['lamina']; S = LA['S']
sift = cv2.SIFT_create(8000)
kL, dL = sift.detectAndCompute(cv2.cvtColor(lamg, cv2.COLOR_BGR2GRAY), None)
def pose_escorzo(nombre, f_rango):
    c = json.load(open(P(f'ref/raw/casa-camara-{nombre}.json'), encoding='utf-8'))
    im = cv2.imread(P(c['foto'])); h_, w_ = im.shape[:2]
    f0 = c['f_px']; R = np.array(c['R_fachada_a_camara']); K = np.array([[f0, 0, w_ / 2], [0, f0, h_ / 2], [0, 0, 1.]])
    Hm0 = K @ np.c_[R[:, 0], R[:, 1], -R @ np.array([0, 0, 10.])]
    s = 40; X0, X1, Ya, Yb = -14, 14, -5, 10
    A = np.array([[1 / s, 0, X0], [0, -1 / s, Yb], [0, 0, 1]]); MA = Hm0 @ A
    rect = cv2.warpPerspective(im, MA, (int((X1 - X0) * s), int((Yb - Ya) * s)), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR)
    kR, dR = sift.detectAndCompute(cv2.cvtColor(rect, cv2.COLOR_BGR2GRAY), None)
    m = cv2.BFMatcher().knnMatch(dL, dR, k=2); good = [x for x, y in m if x.distance < .8 * y.distance]
    pa = np.float32([kL[g.queryIdx].pt for g in good]); pb = np.float32([kR[g.trainIdx].pt for g in good])
    Hlr, inl = cv2.findHomography(pa, pb, cv2.RANSAC, 4.0); inl = inl.ravel() > 0
    pa, pb = pa[inl], pb[inl]
    obj = np.c_[LA['u0'] + pa[:, 0] / S, LA['y1'] - pa[:, 1] / S, np.zeros(len(pa))].astype(np.float64)   # (u, y, f=0)
    q = (MA @ np.c_[pb, np.ones(len(pb))].T).T; img_pts = (q[:, :2] / q[:, 2:]).astype(np.float64)
    mejor = None
    for f in np.arange(*f_rango):
        K = np.array([[f, 0, w_ / 2], [0, f, h_ / 2], [0, 0, 1.]])
        ok, rv, tv = cv2.solvePnP(obj, img_pts, K, None, flags=cv2.SOLVEPNP_ITERATIVE)
        pr, _ = cv2.projectPoints(obj, rv, tv, K, None); e = np.sqrt(((pr.reshape(-1, 2) - img_pts) ** 2).sum(1).mean())
        if mejor is None or e < mejor[0]: mejor = (e, f, rv, tv)
    e, f, rv, tv = mejor
    Rm, _ = cv2.Rodrigues(rv); C = (-Rm.T @ tv).ravel()       # cámara en (u, y, f) local
    fwd = Rm.T @ np.array([0, 0, 1.]); up = -(Rm.T @ np.array([0, 1., 0]))
    pos = a_huella(*C); mira = a_huella(*(C + fwd * 10))
    der = Rm.T @ np.array([1., 0, 0]); alabeo = math.degrees(math.asin(der[1]))
    fov = math.degrees(2 * math.atan(h_ / 2 / f))
    print(f'{nombre}: {int(inl.sum())} puntos de la lámina · focal {f:.0f} px · error {e:.2f} px · cámara en u {C[0]:.2f}, y {C[1]:.2f}, f {C[2]:.2f} m')
    return im, camara(pos, mira, fov, w_, h_, alabeo), {'puntos': int(inl.sum()), 'focal': float(f), 'error_px': float(e), 'camara_local': C.round(2).tolist()}
poses = {}
for nombre, etiqueta, rango, zona in [('apartamentos-exterior3', 'escorzo-so', (420, 640, 10), (0, 0, 360, 360)),
                                      ('cabecera-03', 'escorzo-ne', (460, 900, 10), (290, 0, 680, 470))]:
    im, cam_e, info = pose_escorzo(nombre, rango)
    h_, w_ = im.shape[:2]
    fondo = np.full_like(im, (235, 215, 190)); fondo[int(h_ * .8):] = (150, 160, 160)
    ren, bordes, casa_m = pintar(cam_e, fondo)
    superponer(im, ren, bordes, casa_m, etiqueta)
    numeros[f'{etiqueta} ({nombre})'] = medir(im, bordes, casa_m, zona)
    poses[etiqueta] = info

# ---------------- vistas de lo deducido ----------------
centro = a_huella(4.8, 3.5, -4.6)
vistas = []
for nombre, az, dist, alt in [('suroeste', 215, 24, 5), ('sureste', 150, 24, 4), ('nordeste, alta', 40, 26, 12), ('trasera (noroeste)', 330, 24, 6)]:
    a = math.radians(az); pos = centro + np.array([math.sin(a) * dist, alt, -math.cos(a) * dist])
    img, _, _ = pintar(camara(pos, centro, 40, 800, 520))
    cv2.putText(img, nombre, (14, 34), cv2.FONT_HERSHEY_SIMPLEX, .9, (30, 30, 30), 2, cv2.LINE_AA)
    vistas.append(img)
cv2.imwrite(P('ref/casa-prueba/vistas.jpg'), np.vstack([np.hstack(vistas[:2]), np.hstack(vistas[2:])]), [cv2.IMWRITE_JPEG_QUALITY, 85])

res = {k: {'bordes_mediana_px': None if v[0] is None else round(v[0], 2), 'bordes_p90_px': None if v[1] is None else round(v[1], 2),
           'silueta_media_abs_px': None if v[2] is None else round(v[2], 2), 'silueta_sesgo_px': None if v[3] is None else round(v[3], 2)} for k, v in numeros.items()}
json.dump({'numeros': res, 'poses': poses, 'piezas': geo['piezas'], 'triangulos': geo['triangulos']}, open(P('ref/casa-prueba/numeros.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
