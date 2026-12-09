"""Paso 2 · Escala, cámara de la foto de la parada 2 en el marco de la huella y lámina en metros.
Lee ref/raw/casa-camara-<foto>.json (focal y giro, de casa-camara.py).
Escala: el muro SE mide 9,55 m de esquina a esquina (Catastro). En la lámina provisional de exterior2
(cámara a 10 «unidades» del muro, giro refinado con la homografía entre las dos frontales) las esquinas son
las dos bajantes de cobre que bajan del alero pegadas a la mampostería: X = −5,88 (SO) y X = 6,54 (NE)
→ k = 9,55 / 12,42 = 0,769 m por unidad. Control: las puertas (ver CASA.md).
Suelo: el pie de la mampostería, Y ≈ −2,0 u en las dos puntas (a lo largo de la fachada el suelo casi no
cambia: ≤ 8 cm; la calleja sube hacia el NE MÁS ALLÁ de la casa, ver exterior3).
Escribe data/casa-foto.json, ref/raw/casa-lamina-se-<foto>.png (120 px/m) y ref/casa-prueba/lamina-se.jpg.
Uso: python -I -X utf8 scripts/casa-foto.py"""
import cv2, numpy as np, json, os, math
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(RAIZ, *a)
FOTO = 'apartamentos-exterior2'
cam = json.load(open(P(f'ref/raw/casa-camara-{FOTO}.json'), encoding='utf-8'))
hu = json.load(open(P('data/casa-huella.json'), encoding='utf-8'))
f = cam['f_px']; R = np.array(cam['R_fachada_a_camara']); W, H = cam['ancho'], cam['alto']

X_SO, X_NE, Y_SUELO = -5.88, 6.54, -2.0
LARGO = hu['caras'][0]['largo_m']                    # 9,55
K_ESC = LARGO / (X_NE - X_SO)
def a_fachada(X, Y): return (X - X_SO) * K_ESC, (Y - Y_SUELO) * K_ESC

# marco de la fachada SE en la huella: u desde la esquina SO hacia el NE, f hacia fuera (SE)
SO = np.array(hu['caras'][0]['a']); NE = np.array(hu['caras'][0]['de'])
dvec = (NE - SO) / np.linalg.norm(NE - SO)
nvec = np.array([-dvec[1], dvec[0]])
if nvec @ np.array([math.sin(math.radians(149)), -math.cos(math.radians(149))]) < 0: nvec = -nvec
def a_huella(u, y, fuera):
    xz = SO + dvec * u + nvec * fuera
    return [round(float(xz[0]), 3), round(float(y), 3), round(float(xz[1]), 3)]
def dir_huella(v):
    xz = dvec * v[0] + nvec * v[2]; return np.array([xz[0], v[1], xz[1]])

u_c, y_c = a_fachada(0.0, 0.0); fuera_c = 10 * K_ESC
adelante = R.T @ np.array([0, 0, 1.]); derecha = R.T @ np.array([1., 0, 0])
pos = a_huella(u_c, y_c, fuera_c)
fw = dir_huella(adelante)
mira = [round(pos[i] + fw[i] * 10, 3) for i in range(3)]
fov = math.degrees(2 * math.atan(H / 2 / f))
alabeo = math.degrees(math.asin(derecha[1]))
rumbo = (math.degrees(math.atan2(fw[0], -fw[2])) + 360) % 360
out = {
  'foto': f'ref/origen/web/{FOTO}.jpg',
  'pos': pos, 'mira': mira, 'fov': round(fov, 3), 'aspecto': round(W / H, 5), 'ancho': W, 'alto': H,
  'alabeo_grados': round(alabeo, 2),
  'marco': 'el de data/casa-huella.json: metros desde su origen, x este, y arriba, z sur; y = 0 = suelo al pie de la fachada SE (= y = 0 del grupo de crearCasa)',
  'fov_es': 'vertical, en grados (THREE.PerspectiveCamera.fov); punto principal en el centro de la foto',
  'rumbo_grados': round(rumbo, 2), 'cabeceo_grados': round(cam['cabeceo_grados'], 2),
  'distancia_al_muro_m': round(fuera_c, 2), 'altura_sobre_el_suelo_m': round(y_c, 2), 'u_m': round(u_c, 2),
  'focal_px': round(f, 1),
  'como': 'vertical por la fuga de las verticales (LSD + RANSAC); orientación del muro por la homografía entre exterior2 y exterior1 (SIFT, 325 puntos en la mampostería); focal 500 px a 640 (la de las fugas de los escorzos de la misma cámara: la EXIF dice 35 mm eq. pero llevaba un conversor gran angular); escala por el largo del muro SE del Catastro (9,55 m entre las dos bajantes de las esquinas). Ver CASA.md («La cámara»). Incertidumbre: focal ±3 % y escala ±2 % → la cámara se mueve ±0,3 m hacia o desde el muro; el encaje de la fachada no cambia.',
  'medido': '2026-12-09',
}
json.dump(out, open(P('data/casa-foto.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps({k: out[k] for k in ('pos', 'mira', 'fov', 'alabeo_grados', 'rumbo_grados', 'cabeceo_grados', 'distancia_al_muro_m', 'altura_sobre_el_suelo_m', 'u_m')}, ensure_ascii=False))

# ---- lámina en metros (120 px/m) en el plano del muro: u de −1 a 10,6 m, y de −0,6 a 8 m
S = 120; U0, U1, Y0, Y1 = -1.0, 10.6, -0.6, 8.0
def lamina(nombre, Hm_extra=None):
    c = json.load(open(P(f'ref/raw/casa-camara-{nombre}.json'), encoding='utf-8'))
    im = cv2.imread(P(c['foto'])); fc = c['f_px']; Rc = np.array(c['R_fachada_a_camara']); w_, h_ = c['ancho'], c['alto']
    Kc = np.array([[fc, 0, w_ / 2], [0, fc, h_ / 2], [0, 0, 1]])
    t = -Rc @ np.array([0, 0, 10.]); Hm = Kc @ np.c_[Rc[:, 0], Rc[:, 1], t]
    # (px lámina) → (u, y) m → (X, Y) unidades de ESTA foto (para exterior2, las de arriba)
    A = np.array([[1 / S / K_ESC, 0, X_SO + U0 / K_ESC], [0, -1 / S / K_ESC, Y1 / K_ESC + Y_SUELO], [0, 0, 1]])
    M = Hm @ A if Hm_extra is None else Hm @ Hm_extra
    lam = cv2.warpPerspective(im, M, (int((U1 - U0) * S), int((Y1 - Y0) * S)), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_CUBIC)
    ok = cv2.warpPerspective(np.full(im.shape[:2], 255, np.uint8), M, (lam.shape[1], lam.shape[0]), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_NEAREST)
    return lam, ok > 0, Hm, A
lam, ok, _, _ = lamina(FOTO)
cv2.imwrite(P(f'ref/raw/casa-lamina-se-{FOTO}.png'), lam)
cv2.imwrite(P(f'ref/raw/casa-lamina-se-{FOTO}-ok.png'), ok.astype(np.uint8) * 255)

def rejilla(img):
    rej = img.copy()
    for i in range(int(U0 * 2), int(U1 * 2) + 1):
        x = int((i / 2 - U0) * S); cv2.line(rej, (x, 0), (x, rej.shape[0]), (0, 255, 255) if i % 2 == 0 else (0, 160, 160), 1)
        if i % 2 == 0: cv2.putText(rej, str(i // 2), (x + 3, 14), cv2.FONT_HERSHEY_SIMPLEX, .45, (0, 255, 255), 1)
    for i in range(int(Y0 * 2), int(Y1 * 2) + 1):
        y = int((Y1 - i / 2) * S); cv2.line(rej, (0, y), (rej.shape[1], y), (0, 255, 255) if i % 2 == 0 else (0, 160, 160), 1)
        if i % 2 == 0: cv2.putText(rej, str(i // 2), (3, y - 3), cv2.FONT_HERSHEY_SIMPLEX, .45, (0, 255, 255), 1)
    return rej
cv2.imwrite(P('ref/casa-prueba/lamina-se.jpg'), rejilla(lam), [cv2.IMWRITE_JPEG_QUALITY, 85])

# ---- lámina fundida: exterior1 llevada al plano del muro por la homografía de la mampostería (la de
#      casa-camara.py, 325 puntos) y mezclada con exterior2 solo donde casan (correlación local alta):
#      en el muro, las dos tomas son la misma piedra y el fundido quita ruido y JPEG; en lo que no está en
#      el plano del muro (galerías metidas 0,3 m, alero, faroles) se queda exterior2 sola.
c2 = json.load(open(P(f'ref/raw/casa-camara-{FOTO}.json'), encoding='utf-8'))
H21 = np.array(c2['H_a_la_otra'])
_, _, Hm2, A2 = lamina(FOTO)
im1 = cv2.imread(P('ref/origen/web/apartamentos-exterior1.jpg'))
M1 = H21 @ Hm2 @ A2
lam1 = cv2.warpPerspective(im1, M1, (lam.shape[1], lam.shape[0]), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_CUBIC)
ok1 = cv2.warpPerspective(np.full(im1.shape[:2], 255, np.uint8), M1, (lam.shape[1], lam.shape[0]), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_NEAREST) > 0
g2 = cv2.cvtColor(lam, cv2.COLOR_BGR2GRAY).astype(np.float32); g1 = cv2.cvtColor(lam1, cv2.COLOR_BGR2GRAY).astype(np.float32)
def local_ncc(a, b, s=6):
    ma, mb = cv2.GaussianBlur(a, (0, 0), s), cv2.GaussianBlur(b, (0, 0), s)
    va = cv2.GaussianBlur(a * a, (0, 0), s) - ma * ma; vb = cv2.GaussianBlur(b * b, (0, 0), s) - mb * mb
    cab = cv2.GaussianBlur(a * b, (0, 0), s) - ma * mb
    return cab / np.sqrt(np.maximum(va * vb, 1e-3))
ncc = local_ncc(g1, g2)
# igualar el color de exterior1 al de exterior2 (medias y desviaciones por canal en la zona común)
comun = ok & ok1 & (ncc > .6)
lam1f = lam1.astype(np.float32)
for ch in range(3):
    a, b = lam1f[..., ch][comun], lam[..., ch][comun].astype(np.float32)
    lam1f[..., ch] = (lam1f[..., ch] - a.mean()) * (b.std() / max(a.std(), 1)) + b.mean()
w1 = np.clip((ncc - .55) / .25, 0, 1) * ok1 * ok * .5
w1 = cv2.GaussianBlur(w1.astype(np.float32), (0, 0), 2)
fund = lam.astype(np.float32) * (1 - w1[..., None]) + lam1f * w1[..., None]
fund = np.clip(fund, 0, 255).astype(np.uint8)
cv2.imwrite(P('ref/raw/casa-lamina-se.png'), fund)
print(f'fundido: {float((w1 > .2).mean() * 100):.0f} % de la lámina con las dos tomas (correlación local > 0,6)')
cv2.imwrite(P('ref/casa-prueba/lamina-se.jpg'), rejilla(fund), [cv2.IMWRITE_JPEG_QUALITY, 85])
cv2.imwrite(P('ref/casa-prueba/lamina-se-peso-exterior1.jpg'), (w1 * 2 * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 80])
