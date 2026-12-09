"""Paso 1 · La cámara de cada foto de la fachada SE.
Puntos de fuga (LSD + RANSAC) de las verticales y de las horizontales de la fachada → giro de la cámara
respecto a la fachada. La focal NO es la de la EXIF: la EXIF dice 35 mm equivalentes (647 px a 640), pero las fugas de las
fotos en escorzo de la misma cámara y el mismo zum (7,4–7,5 mm) dan 492 (exterior1), 516 (exterior3) y
520 px (exterior6): llevaba un conversor gran angular (≈ 0,8×) que la EXIF no ve. En una foto casi
frontal la fuga horizontal está muy lejos y no acota la focal: ahí se usa F640 = 510 px (±3 %).
Las «cabecera-01/02/04» son las mismas tomas que exterior3/2/4, reprocesadas (ECC 0,99; su EXIF de
Sony de 2005 es falsa): no son vistas nuevas.
Escribe ref/raw/casa-camara-<foto>.json y ref/casa-prueba/fugas-<foto>.jpg.
Uso: python -I -X utf8 scripts/casa-camara.py apartamentos-exterior2 [cabecera-02 …]"""
import cv2, numpy as np, json, os, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(RAIZ, *a)
# focal en px por la EXIF: f35 / 34,6 mm (ancho 4:3 del formato de 35 mm con la misma diagonal) × ancho
F640 = 510.0   # px de focal a 640 de ancho (ver arriba)

def recta(l):
    return np.cross([l[0], l[1], 1.], [l[2], l[3], 1.])

def fuga(L, d, sel, umbral=1.0, it=4000, semilla=7):
    S = L[sel]; w = d[sel]
    ls = np.array([recta(l) for l in S]); ls /= np.linalg.norm(ls[:, :2], axis=1)[:, None]
    mids = np.c_[(S[:, 0] + S[:, 2]) / 2, (S[:, 1] + S[:, 3]) / 2]
    dirs = np.c_[S[:, 2] - S[:, 0], S[:, 3] - S[:, 1]]; dirs /= np.linalg.norm(dirs, axis=1)[:, None]
    def coseno(v):
        if abs(v[2]) < 1e-12:
            t = np.tile(v[:2] / np.linalg.norm(v[:2]), (len(S), 1))
        else:
            t = v[:2] / v[2] - mids; t /= np.linalg.norm(t, axis=1)[:, None]
        return np.abs((t * dirs).sum(1))
    rng = np.random.default_rng(semilla); mejor = None
    for _ in range(it):
        i, j = rng.choice(len(S), 2, replace=False); v = np.cross(ls[i], ls[j])
        if np.linalg.norm(v) < 1e-12: continue
        inl = coseno(v) > np.cos(np.radians(umbral)); s = w[inl].sum()
        if mejor is None or s > mejor[0]: mejor = (s, v, inl)
    _, v, inl = mejor
    for _ in range(3):
        A = ls[inl] * np.sqrt(w[inl])[:, None]; v = np.linalg.svd(A)[2][-1]
        inl = coseno(v) > np.cos(np.radians(umbral))
    return v, int(inl.sum()), S[inl]

def camara(nombre, zona=None):
    foto = f'ref/origen/web/{nombre}.jpg'
    im = cv2.imread(P(foto)); H, W = im.shape[:2]
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    g2 = cv2.resize(g, (W * 2, H * 2), interpolation=cv2.INTER_CUBIC)       # LSD ve mejor a doble tamaño
    L = cv2.createLineSegmentDetector(0).detect(g2)[0].reshape(-1, 4) / 2
    d = np.hypot(L[:, 2] - L[:, 0], L[:, 3] - L[:, 1]); k = d > 14; L, d = L[k], d[k]
    if zona:   # solo la casa (x0, y0, x1, y1)
        cx = (L[:, 0] + L[:, 2]) / 2; cy = (L[:, 1] + L[:, 3]) / 2
        k = (cx > zona[0]) & (cx < zona[2]) & (cy > zona[1]) & (cy < zona[3]); L, d = L[k], d[k]
    ang = np.degrees(np.arctan2(L[:, 3] - L[:, 1], L[:, 2] - L[:, 0])) % 180
    vv, nv, Sv = fuga(L, d, (ang > 70) & (ang < 110))
    vh, nh, Sh = fuga(L, d, (ang < 25) | (ang > 155))
    p = np.array([W / 2, H / 2])
    f_exif = 647.0 * W / 640          # lo que diría la EXIF (35 mm eq.); solo informativo
    # focal por fugas (si las dos son finitas y opuestas)
    f_fugas = None
    if abs(vv[2]) > 1e-9 and abs(vh[2]) > 1e-9:
        f2 = -np.dot(vv[:2] / vv[2] - p, vh[:2] / vh[2] - p)
        if f2 > 0: f_fugas = float(np.sqrt(f2))
    f = F640 * W / 640
    if f_fugas and 380 < f_fugas * 640 / W < 700 and abs(vh[0] / vh[2] - p[0]) < 3 * W:
        f = f_fugas                    # escorzo: la fuga horizontal está cerca y sí acota la focal
    K = np.array([[f, 0, p[0]], [0, f, p[1]], [0, 0, 1]]); Ki = np.linalg.inv(K)
    rY = Ki @ vv; rY /= np.linalg.norm(rY)
    if rY[1] > 0: rY = -rY                      # arriba (la y de la imagen va hacia abajo)
    rX = Ki @ vh; rX /= np.linalg.norm(rX)
    if rX[0] < 0: rX = -rX                      # u (de SO a NE) hacia la derecha de la foto
    rX -= rY * np.dot(rX, rY); rX /= np.linalg.norm(rX)
    rZ = np.cross(rX, rY)                       # hacia la cámara (fuera de la fachada)
    R = np.c_[rX, rY, rZ]                       # fachada (u, arriba, fuera) → cámara (x der., y abajo, z delante)
    fwd = R.T @ np.array([0, 0, 1.])            # eje óptico en el marco de la fachada
    cab = np.degrees(np.arcsin(fwd[1]))
    gui = np.degrees(np.arctan2(fwd[0], -fwd[2]))
    der = R.T @ np.array([1., 0, 0])
    alabeo = np.degrees(np.arcsin(der[1]))
    out = {'foto': foto, 'f_es': 'fugas' if f != F640 * W / 640 else 'F640 (fugas de los escorzos)', 'ancho': W, 'alto': H, 'f_px': f, 'f_exif': f_exif, 'f_fugas': f_fugas,
           'fuga_vertical': (vv[:2] / vv[2]).tolist() if abs(vv[2]) > 1e-12 else None,
           'fuga_horizontal': (vh[:2] / vh[2]).tolist() if abs(vh[2]) > 1e-12 else None,
           'segmentos': [nv, nh], 'R_fachada_a_camara': R.tolist(),
           'cabeceo_grados': float(cab), 'guinada_grados': float(gui), 'alabeo_grados': float(alabeo)}
    os.makedirs(P('ref/raw'), exist_ok=True)
    json.dump(out, open(P(f'ref/raw/casa-camara-{nombre}.json'), 'w', encoding='utf-8'), indent=1)
    vis = im.copy()
    for S_, c in ((Sv, (0, 0, 255)), (Sh, (0, 200, 0))):
        for l in S_: cv2.line(vis, (int(l[0]), int(l[1])), (int(l[2]), int(l[3])), c, 1)
    cv2.imwrite(P(f'ref/casa-prueba/fugas-{nombre}.jpg'), vis, [cv2.IMWRITE_JPEG_QUALITY, 85])
    ff = f'{f_fugas:.0f}' if f_fugas else '—'
    print(f'{nombre}: f EXIF {f_exif:.0f} px · por fugas {ff} · segmentos {nv}/{nh} · cabeceo {cab:.2f}° · guiñada {gui:.2f}° (+ = mira al NE) · alabeo {alabeo:.2f}°')
    return out



def refinar(nombre='apartamentos-exterior2', otra='apartamentos-exterior1', f640=500.0):
    """La orientación del muro sale mejor de la homografía entre las dos frontales (SIFT sobre la
    mampostería, RANSAC a 2 px: 325 puntos en el muro; las galerías quedan fuera, no están en su plano)
    que de la fuga horizontal de una foto casi frontal (que caía a −5.600 px y daba una guiñada de −4,8°;
    llevada desde exterior1 por la homografía cae al otro lado, a +10.800 px). La normal del muro, de la
    descomposición de la homografía con la focal f640; la vertical, de la fuga vertical de la propia foto.
    Con f 480–520 la guiñada sale de +0,1 a +1,6° (la de f = 500 es +0,5°). Reescribe el json de la foto."""
    a = cv2.imread(P(f'ref/origen/web/{nombre}.jpg')); b = cv2.imread(P(f'ref/origen/web/{otra}.jpg'))
    H, W = a.shape[:2]
    sift = cv2.SIFT_create(6000)
    ka, da = sift.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), None)
    kb, db = sift.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), None)
    m = cv2.BFMatcher().knnMatch(da, db, k=2); good = [x for x, y in m if x.distance < .75 * y.distance]
    pa = np.float32([ka[g.queryIdx].pt for g in good]); pb = np.float32([kb[g.trainIdx].pt for g in good])
    Hab, inl = cv2.findHomography(pa, pb, cv2.RANSAC, 2.0)
    f = f640 * W / 640
    K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]]); Ki = np.linalg.inv(K)
    _, Rs, ts, ns = cv2.decomposeHomographyMat(Hab, K)
    n = None
    for Rr, t, nn in zip(Rs, ts, ns):
        nn = nn.ravel()
        if nn[2] < 0 and abs(np.degrees(np.arctan2(nn[0], -nn[2]))) < 30: n = nn; Rrel = Rr
    c = json.load(open(P(f'ref/raw/casa-camara-{nombre}.json'), encoding='utf-8'))
    vv = np.array(c['fuga_vertical'] + [1.])
    rZ = n / np.linalg.norm(n)               # hacia la cámara (la normal de la descomposición ya apunta a ella)
    rY = Ki @ vv; rY /= np.linalg.norm(rY)
    if rY[1] > 0: rY = -rY
    rY -= rZ * (rY @ rZ); rY /= np.linalg.norm(rY)
    rX = np.cross(rY, rZ)
    R = np.c_[rX, rY, rZ]
    fwd = R.T @ np.array([0, 0, 1.]); der = R.T @ np.array([1., 0, 0])
    c.update({'f_px': f, 'f_es': f'{f640:.0f} px a 640 (fugas de los escorzos 492–529 y ortogonalidad vertical–normal 480)',
              'R_fachada_a_camara': R.tolist(), 'cabeceo_grados': float(np.degrees(np.arcsin(fwd[1]))),
              'guinada_grados': float(np.degrees(np.arctan2(fwd[0], -fwd[2]))), 'alabeo_grados': float(np.degrees(np.arcsin(der[1]))),
              'normal_por_homografia_con': otra, 'puntos_en_el_muro': int(inl.sum()), 'H_a_la_otra': Hab.tolist()})
    json.dump(c, open(P(f'ref/raw/casa-camara-{nombre}.json'), 'w', encoding='utf-8'), indent=1)
    print(f'{nombre} refinada con {otra}: {int(inl.sum())} puntos · cabeceo {c["cabeceo_grados"]:.2f}° · guiñada {c["guinada_grados"]:.2f}° · alabeo {c["alabeo_grados"]:.2f}° · ángulo vertical–normal {np.degrees(np.arccos(abs((Ki @ vv / np.linalg.norm(Ki @ vv)) @ rZ))):.2f}°')
    return c


if __name__ == '__main__':
    for n in sys.argv[1:] or ['apartamentos-exterior2', 'apartamentos-exterior1']:
        camara(n)
    if not sys.argv[1:]:
        refinar('apartamentos-exterior2', 'apartamentos-exterior1')
