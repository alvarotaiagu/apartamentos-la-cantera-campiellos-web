"""Vista previa POR SOFTWARE del mundo 3D (agente Mundo): marcha de rayos con numpy sobre el relieve que pinta el
navegador (las cuatro mallas de img/terreno/, la más fina que cubre cada punto, como alturaEn de terreno.js), con la
ortofoto de cada malla, el embalse (máscara del agua), la ruta de «Cómo llegar» (meta.carretera), los edificios del
Catastro (volúmenes con su tejado; los de la hilera con la cumbrera de la casa, como pueblo.js), el hórreo (como bloque),
los árboles cercanos y la casa como volumen (data/casa.json de Casa; la fachada SE con su lámina rectificada).
Sin WebGL ni navegador. Las cámaras salen de ref/raw/mundo-previa/poses.json, que escribe scripts/mundo-prueba.mjs con
el MISMO raíl de rail.js (three.js), así que el encuadre es el que pinta el navegador.
Sirve para ELEGIR encuadres y comprobar qué tapa a qué; NO es el aspecto final: sin sombreado de piedras, sin ventanas
ni balcones de los vecinos, sin estación (la ortofoto es de verano), el hórreo macizo hasta el suelo.
Uso: node scripts/mundo-prueba.mjs && python -I -X utf8 scripts/mundo-previa.py [ancho=480] [solo=1,2]
     [poses=otro.json salida=otra/carpeta]   (otras cámaras, p. ej. para probar encuadres; mismo formato)
Sale en ref/raw/mundo-previa/: una imagen por pose, la hoja de contactos y la comparación de la parada 2 con la foto.
"""
import json, math, sys, time
from pathlib import Path
import numpy as np
import cv2
from scipy.spatial import cKDTree

R = Path(__file__).resolve().parent.parent
T = R / 'img' / 'terreno'
args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
OUT = Path(args['salida']) if 'salida' in args else R / 'ref' / 'raw' / 'mundo-previa'
ANCHO = int(args.get('ancho', 480))

meta = json.loads((T / 'terreno.json').read_text(encoding='utf-8'))
PO = json.loads((Path(args['poses']) if 'poses' in args else R / 'ref' / 'raw' / 'mundo-previa' / 'poses.json').read_text(encoding='utf-8'))
COTA = meta['casa']['cota']
lin = lambda c: np.where(np.asarray(c) <= .04045, np.asarray(c) / 12.92, ((np.asarray(c) + .055) / 1.055) ** 2.4)


def bin_(n, w, h):
    return np.frombuffer((T / n).read_bytes(), '<u2').astype(np.float32).reshape(h, w) / 10 - COTA


def img(n):
    a = cv2.imread(str(T / n), cv2.IMREAD_COLOR)
    return lin(a[:, :, ::-1].astype(np.float32) / 255).astype(np.float32)


# ---------- relieve: las cuatro mallas de escritorio ----------
nx, nz = meta['mallas'][1]
P = meta['pasillo']; pnx, pnz = P['mallas'][1]
D, TT = meta['detalle'], meta['patio']
cx, cz = meta['casa']['xz']
gx0, gz0 = -cx - meta['ancho'] / 2, -cz - meta['alto'] / 2
G = [  # (alturas, x0, z0, x1, z1, ortofotos [(img, z0, z1)])
    (bin_(f'alturas-{nx}x{nz}.bin', nx, nz), gx0, gz0, gx0 + meta['ancho'], gz0 + meta['alto'], [(img('orto-3072.webp'), gz0, gz0 + meta['alto'])]),
    (bin_(f'pasillo-alturas-{pnx}x{pnz}.bin', pnx, pnz), P['x0'], P['z0'], P['x1'], P['z1'],
     [(img('pasillo-orto-e-0.webp'), P['z0'], (P['z0'] + P['z1']) / 2), (img('pasillo-orto-e-1.webp'), (P['z0'] + P['z1']) / 2, P['z1'])]),
    (bin_('detalle-alturas.bin', D['n'], D['n']), -D['lado'] / 2, -D['lado'] / 2, D['lado'] / 2, D['lado'] / 2, [(img('detalle-orto-2048.webp'), -D['lado'] / 2, D['lado'] / 2)]),
    (bin_('patio-alturas.bin', TT['n'], TT['n']), -TT['lado'] / 2, -TT['lado'] / 2, TT['lado'] / 2, TT['lado'] / 2, [(img('patio-orto-1024.webp'), -TT['lado'] / 2, TT['lado'] / 2)]),
]
AGUA = cv2.imread(str(T / meta['agua']['archivo']), cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255
AC = meta['agua']['caja']


def bil(a, fx, fy):
    h, w = a.shape[:2]
    fx = np.clip(fx, 0, w - 1.001); fy = np.clip(fy, 0, h - 1.001)
    i = fx.astype(np.int32); j = fy.astype(np.int32); u = fx - i; v = fy - j
    if a.ndim == 3: u = u[:, None]; v = v[:, None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


def cual(x, z):
    k = np.zeros(x.shape, np.int8)
    for n, (a, x0, z0, x1, z1, _) in enumerate(G[1:], 1):
        k[(x > x0) & (x < x1) & (z > z0) & (z < z1)] = n
    return k


def suelo(x, z):
    k = cual(x, z); h = np.empty(x.shape, np.float32)
    for n, (a, x0, z0, x1, z1, _) in enumerate(G):
        m = k == n
        if m.any():
            hh, ww = a.shape
            h[m] = bil(a, (x[m] - x0) / (x1 - x0) * (ww - 1), (z[m] - z0) / (z1 - z0) * (hh - 1))
    return h


def orto(x, z):
    k = cual(x, z); c = np.zeros(x.shape + (3,), np.float32)
    for n, (a, x0, z0, x1, z1, ims) in enumerate(G):
        m0 = k == n
        for im, za, zb in ims:
            m = m0 & (z >= za) & (z <= zb)
            if m.any():
                hh, ww = im.shape[:2]
                c[m] = bil(im, (x[m] - x0) / (x1 - x0) * (ww - 1), (z[m] - za) / (zb - za) * (hh - 1))
    return c


def agua(x, z):
    return bil(AGUA, (x - AC[0]) / (AC[2] - AC[0]) * (AGUA.shape[1] - 1), (z - AC[1]) / (AC[3] - AC[1]) * (AGUA.shape[0] - 1))


# ---------- lo que se levanta: rejillas de altura encima del relieve ----------
class Capa:
    """rejilla [x0, x0 + n·paso) con la altura de lo que hay encima (−1e9 = nada), el alero y un color"""
    def __init__(s, x0, z0, n, paso):
        s.x0, s.z0, s.n, s.p = x0, z0, n, paso
        s.top = np.full((n, n), -1e9, np.float32); s.alero = np.full((n, n), 1e9, np.float32)
        s.cm = np.zeros((n, n, 3), np.float32); s.cr = np.zeros((n, n, 3), np.float32); s.fach = np.zeros((n, n), bool)

    def celdas(s, P_):
        P_ = np.asarray(P_, np.float64)
        i0 = max(0, int((P_[:, 0].min() - s.x0) / s.p) - 1); i1 = min(s.n, int((P_[:, 0].max() - s.x0) / s.p) + 2)
        j0 = max(0, int((P_[:, 1].min() - s.z0) / s.p) - 1); j1 = min(s.n, int((P_[:, 1].max() - s.z0) / s.p) + 2)
        if i1 <= i0 or j1 <= j0: return None
        m = np.zeros((j1 - j0, i1 - i0), np.uint8)
        cv2.fillPoly(m, [np.round(((P_ - [s.x0 + i0 * s.p, s.z0 + j0 * s.p]) / s.p - .5) * 8).astype(np.int32)], 1, shift=3)
        jj, ii = np.nonzero(m)
        return jj + j0, ii + i0, s.x0 + (ii + i0 + .5) * s.p, s.z0 + (jj + j0 + .5) * s.p

    def poner(s, c, top, alero, cm, cr, fach=None):
        j, i = c[0], c[1]
        m = top > s.top[j, i]
        j, i = j[m], i[m]
        s.top[j, i] = top[m]; s.alero[j, i] = (alero[m] if np.ndim(alero) else alero)
        s.cm[j, i] = cm if np.ndim(cm) == 1 else cm[m]; s.cr[j, i] = cr
        if fach is not None: s.fach[j, i] = fach[m]

    def mira(s, x, z):
        i = np.floor((x - s.x0) / s.p).astype(np.int64); j = np.floor((z - s.z0) / s.p).astype(np.int64)
        ok = (i >= 0) & (j >= 0) & (i < s.n) & (j < s.n)
        t = np.full(x.shape, -1e9, np.float32)
        t[ok] = s.top[j[ok], i[ok]]
        return t, ok, i, j


CERCA = Capa(-60, -60, 480, .25)      # ±60 m a 25 cm
LEJOS = Capa(-600, -600, 1200, 1.0)   # ±600 m a 1 m
hexc = lambda h: lin(np.array([int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)], np.float32) / 255)
MUROS = ['#c9c2b4', '#d8d2c4', '#a8a091', '#e2ddd2', '#b8ae9c', '#cfc6b0']
ACAB = {'piedra': '#9a8f80', 'revoco': '#e3ded2', 'revoco-amarillo': '#d9c27e', 'amarillo': '#d9c27e', 'madera': '#6b4a2e'}
HIL = meta['hilera']
rng = np.random.default_rng(1880)
for E in meta['edificios']:
    A = np.array(E['a'], np.float64); c0 = A.mean(0)
    if np.abs(c0).max() > 590: continue
    hil = bool(E.get('hilera'))
    e_ = HIL['e'] if hil else E['e']; ca, sa = math.cos(e_), math.sin(e_)
    o_ = np.zeros(2) if hil else c0
    v = -(A[:, 0] - o_[0]) * sa + (A[:, 1] - o_[1]) * ca
    v0, hw = (HIL['v0'], HIL['hw']) if hil else ((v.min() + v.max()) / 2, (v.max() - v.min()) / 2)
    f = E.get('f') or {}
    cm = hexc(ACAB.get(f.get('alto') or f.get('bajo') or '', MUROS[rng.integers(len(MUROS))])); cr = hexc(E['c'])
    pend = min(E['p'], 4.5 / max(hw, .1))
    for capa in (CERCA, LEJOS):
        c = capa.celdas(A)
        if c is None: continue
        vv = -(c[2] - o_[0]) * sa + (c[3] - o_[1]) * ca
        top = (E['y'] + E['h'] + pend * np.maximum(0, hw - np.abs(vv - v0))).astype(np.float32)   # como pueblo.js
        capa.poner(c, top, np.float32(E['y'] + E['h']), cm, cr)

# el hórreo: macizo de la caja al tejado (una rejilla de alturas no sabe dejar ver entre los pegollos)
for Hr in meta['horreos']:
    A = np.array(Hr['a'], np.float64); c0 = A.mean(0)
    for capa in (CERCA, LEJOS):
        c = capa.celdas(A)
        if c is None: continue
        ca, sa = math.cos(Hr['e']), math.sin(Hr['e'])
        uu = (c[2] - c0[0]) * ca + (c[3] - c0[1]) * sa; vv = -(c[2] - c0[0]) * sa + (c[3] - c0[1]) * ca
        hu = np.abs((A - c0) @ [ca, sa]).max(); hv = np.abs((A - c0) @ [-sa, ca]).max()
        yc = Hr['y'] + Hr['pegollo'] + Hr['muela'] + Hr['trabes']; ye = yc + Hr['caja']
        dd = np.minimum(hu - np.abs(uu), hv - np.abs(vv))
        top = (ye + Hr['pendiente'] * np.maximum(0, dd) - Hr['pendiente'] * Hr['vuelo'] * .9).astype(np.float32)
        capa.poner(c, top, np.float32(ye - .2), hexc(Hr['madera']), hexc(Hr['c']))

# la casa (volumen; la de verdad la pone casa.js): planta de Casa, alero y cumbrera; la fachada SE con la lámina de Casa
C = PO['casa']; MK = C['marco']; dir_ = np.array(MK['dir']); nor = np.array(MK['normal']); so = np.array(MK['esquinaSO'])
POL = np.array(C['pol']); VU = C.get('vuelo', .6)
ALERO, CUMBRE, CF = C['alero'], C['cumbre'], C.get('cumbreF', -5)
casa_j = json.loads((R / 'data' / 'casa.json').read_text(encoding='utf-8')) if (R / 'data' / 'casa.json').exists() else None
LAM = casa_j and casa_j.get('lamina')
TEXF = cv2.imread(str(R / LAM['png']), cv2.IMREAD_COLOR) if LAM else None
TEXF = lin(TEXF[:, :, ::-1].astype(np.float32) / 255).astype(np.float32) if TEXF is not None else None
RANGO = [LAM['u0'], LAM['u1'], LAM['y0'], LAM['y1']] if LAM else [0, 9.55, -.5, 7]
fs_ = [((p - so) @ nor) for p in POL]; FONDO = -min(fs_)
cen = POL.mean(0); grande = cen + (POL - cen) * 1.0
for capa in (CERCA, LEJOS):
    ext = np.r_[[so + dir_ * u + nor * f for u, f in ((-VU, VU), (C['largo'] + 1.6, VU), (C['largo'] + 1.6, -FONDO - VU), (-VU, -FONDO - VU))]]
    c = capa.celdas(ext)
    u = (c[2] - so[0]) * dir_[0] + (c[3] - so[1]) * dir_[1]; f = (c[2] - so[0]) * nor[0] + (c[3] - so[1]) * nor[1]
    pol_ok = np.array([cv2.pointPolygonTest(POL.astype(np.float32), (float(x), float(z)), True) for x, z in zip(c[2], c[3])])
    dentro_ = pol_ok >= 0
    top = ALERO + (CUMBRE - ALERO) * (1 - np.abs(f - CF) / max(-CF, FONDO + CF))
    top = np.where(dentro_, top, -1e9).astype(np.float32)   # sin vuelos: una rejilla de alturas los pinta como muros
    al = np.where(dentro_, ALERO, ALERO - .4).astype(np.float32)
    capa.poner(c, top, al, hexc('#a08770'), hexc('#9a6a58'), fach=(f > -.4) & dentro_)

# los árboles cercanos (copas como casquetes, como entorno.js: 12·k de alto, 3,4·k de radio)
arb = np.frombuffer((T / 'arboles.bin').read_bytes(), '<i2').reshape(-1, 3).astype(np.float32)
ax, az_, ak = arb[:, 0] / 2, arb[:, 1] / 2, arb[:, 2] / 100
cerca_ = np.hypot(ax, az_) < 580
ay = suelo(ax[cerca_], az_[cerca_])
VERDE = hexc('#3d5a2c')
for x, z, k, y in zip(ax[cerca_], az_[cerca_], ak[cerca_], ay):
    rh = 3.4 * k * 1.25; cy = y + 12 * k * .6
    for capa in ((CERCA, LEJOS) if abs(x) < 60 and abs(z) < 60 else (LEJOS,)):
        c = capa.celdas(np.array([[x - rh, z - rh], [x + rh, z - rh], [x + rh, z + rh], [x - rh, z + rh]]))
        if c is None: continue
        d = np.hypot(c[2] - x, c[3] - z) / rh
        top = np.where(d < 1, cy + 3.4 * k * np.sqrt(np.maximum(0, 1 - d * d)), -1e9).astype(np.float32)
        tono = VERDE * (.8 + .4 * rng.random())
        capa.poner(c, top, np.float32(-1e9), tono, tono)

# la ruta de «Cómo llegar» (cinta de rail.js: medio ancho 2 + d/250 desde la cámara de la parada 1; la SC-1, ×1,35)
CAR = np.array(meta['carretera'], np.float64)
pts, cls = [], []
for a, b in zip(CAR[:-1], CAR[1:]):
    n_ = max(1, int(math.ceil(math.hypot(*(b[:2] - a[:2])) / 4)))
    for k in range(n_): pts.append(a[:2] + (b[:2] - a[:2]) * k / n_); cls.append(a[2])
KD = cKDTree(np.array(pts)); CLS = np.array(cls)
COL_CINTA = [lin([.953, .863, .706]), lin([.965, .761, .494]), lin([1, .608, .247])]


def alto(x, z):
    h = suelo(x, z)
    t1, ok1, _, _ = LEJOS.mira(x, z); t2, ok2, _, _ = CERCA.mira(x, z)
    return np.maximum(h, np.maximum(t1, t2))


# ---------- la cámara y la luz de cada pose ----------
def render(pz, W, H):
    t0 = time.time()
    pos = np.array(pz['pos'], np.float64); mira = np.array(pz['mira'], np.float64)
    fw = mira - pos; fw /= np.linalg.norm(fw)
    rt = np.cross(fw, [0, 1, 0]); rt /= np.linalg.norm(rt); up = np.cross(rt, fw)
    a = math.radians(pz.get('alabeo', 0))
    rt, up = rt * math.cos(a) + up * math.sin(a), up * math.cos(a) - rt * math.sin(a)
    th = math.tan(math.radians(pz['fov']) / 2)
    cx, cy = (c * n for c, n in zip(pz.get('centro', (.5, .5)), (W, H)))
    jj, ii = np.mgrid[0:H, 0:W]
    px = (ii + .5 - cx) / (H / 2) * th; py = (cy - (jj + .5)) / (H / 2) * th
    d = (fw[None, None] + px[..., None] * rt + py[..., None] * up).reshape(-1, 3)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    N = len(d)
    t = np.full(N, .3); hit = np.zeros(N, bool)
    ymax = meta['max'] - COTA + 50
    act = np.arange(N)
    tprev = t.copy()
    for paso in range(5000):
        if not len(act): break
        p = pos + d[act] * t[act, None]
        h = alto(p[:, 0], p[:, 2])
        dentro = p[:, 1] < h
        fuera = (t[act] > 26000) | ((p[:, 1] > ymax) & (d[act, 1] > 0))
        hit[act[dentro]] = True
        quedan = ~(dentro | fuera)
        tprev[act[quedan]] = t[act[quedan]]
        act = act[quedan]
        t[act] += np.clip(t[act] * .006, .03, 50)
    idx = np.nonzero(hit)[0]
    lo, hi = tprev[idx].copy(), t[idx].copy()
    for _ in range(12):
        mid = (lo + hi) / 2; p = pos + d[idx] * mid[:, None]
        den = p[:, 1] < alto(p[:, 0], p[:, 2])
        hi = np.where(den, mid, hi); lo = np.where(den, lo, mid)
    th_ = hi
    P_ = pos + d[idx] * th_[:, None]
    x, y, z = P_[:, 0], P_[:, 1], P_[:, 2]
    hs = suelo(x, z)
    col = orto(x, z)
    L = pz['luz']
    # el agua: el cielo del horizonte reflejado (como GLSL_AGUA, sin el brillo del sol)
    w = np.clip((agua(x, z) - .4) / .3, 0, 1) * (y < hs + .3)
    col = col * (1 - w[:, None] * .85) + (lin(L['hor']) * .55 + lin(L['cen']) * .2)[None] * (w[:, None] * .85)
    # la cinta de la ruta (alrededor de s = 1, como pesoCinta)
    sC = pz['s']; pc = min(1, max(0, (sC - .45) / .4)) * (1 - min(1, max(0, (sC - 1.15) / .3)))
    if pc > 0:
        c1 = np.array(pz.get('cam1', pz['pos']))
        dd, ii_ = KD.query(np.c_[x, z])
        hw = (2 + np.hypot(x - c1[0], z - c1[2]) / 250) * np.where(CLS[ii_] == 2, 1.35, 1)
        m = dd < hw
        cc = np.array(COL_CINTA)[CLS[ii_[m]].astype(int)]
        col[m] = col[m] * (1 - .9 * pc) + cc * .9 * pc
    e = .6
    nrm = np.stack([alto(x - e, z) - alto(x + e, z), np.full(len(x), 2 * e), alto(x, z - e) - alto(x, z + e)], 1)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    for capa in (LEJOS, CERCA):
        tp, ok, i, j = capa.mira(x, z)
        m = ok & (tp > hs + .05) & (y > hs + .02)
        if not m.any(): continue
        ii_, jj_ = i[m], j[m]
        pared = y[m] < capa.alero[jj_, ii_] - .05
        c = np.where(pared[:, None], capa.cm[jj_, ii_], capa.cr[jj_, ii_])
        if TEXF is not None:
            fa = pared & capa.fach[jj_, ii_]
            if fa.any():
                u = (x[m][fa] - so[0]) * dir_[0] + (z[m][fa] - so[1]) * dir_[1]; yy = y[m][fa]
                uu = (u - RANGO[0]) / (RANGO[1] - RANGO[0]); vv = 1 - (yy - RANGO[2]) / (RANGO[3] - RANGO[2])
                ok2 = (uu >= 0) & (uu <= 1) & (vv >= 0) & (vv <= 1)
                cc = c[fa]
                cc[ok2] = bil(TEXF, uu[ok2] * (TEXF.shape[1] - 1), vv[ok2] * (TEXF.shape[0] - 1))
                c[fa] = cc
        col[m] = c
        nn = nrm[m]; wn = -d[idx][m] * [1, 0, 1]; wn /= np.maximum(1e-6, np.linalg.norm(wn, axis=1, keepdims=True))
        nn[pared] = wn[pared]; nrm[m] = nn
    sol = pz['sol']; conv = C['convergencia']
    deLuna = sol['alt'] < -4 and pz['luna']['alt'] > 2
    az_l, alt_l = (pz['luna']['az'], pz['luna']['alt']) if deLuna else (sol['az'], sol['alt'])
    ar, er = math.radians(az_l - conv), math.radians(alt_l)
    dl = np.array([math.sin(ar) * math.cos(er), math.sin(er), -math.cos(ar) * math.cos(er)])
    I = (.12 + .38 * pz['luna']['fraccion']) if deLuna else L['i']
    csol = lin([.66, .74, .92]) if deLuna else lin(L['sol'])
    lam = np.clip(nrm @ dl, 0, None)
    if alt_l > 0 and I > .05:   # sombra: un rayo hacia la luz
        sombra = np.zeros(len(x), bool); ts = np.full(len(x), .4); a2 = np.arange(len(x))
        o = P_ + nrm * .15
        for _ in range(700):
            if not len(a2): break
            q = o[a2] + dl * ts[a2, None]
            den = q[:, 1] < alto(q[:, 0], q[:, 2])
            sombra[a2[den]] = True
            seg = ~den & (ts[a2] < 3000) & (q[:, 1] < ymax)
            a2 = a2[seg]; ts[a2] += np.clip(ts[a2] * .02, .1, 40)
        lam = lam * ~sombra
    else: lam = lam * 0
    hemi = (lin(L['hc']) * (nrm[:, 1:2] + 1) / 2 + lin(L['hs']) * (1 - nrm[:, 1:2]) / 2) * L['hi'] * (1.8 + .8 * L['noche'])
    rgb = col * (I * csol * lam[:, None] + hemi) / math.pi * 1.0
    fog = lin(L['hor']) * .92
    f = 1 - np.exp(-(1.05e-4 * (1 + .5 * L['noche']) * th_) ** 2)
    rgb = rgb * (1 - f[:, None]) + fog * f[:, None]
    out = np.zeros((N, 3), np.float32)
    sk = ~hit
    h_ = d[sk, 1]
    cs = lin(L['cen']); chh = lin(L['hor'])
    k = np.clip((h_ + .02) / .57, 0, 1); k = (k * k * (3 - 2 * k)) ** .62
    sky = chh * (1 - k[:, None]) + cs * k[:, None]
    ars, ers = math.radians(sol['az'] - conv), math.radians(sol['alt'])
    ds = np.array([math.sin(ars) * math.cos(ers), math.sin(ers), -math.cos(ars) * math.cos(ers)])
    sd = np.clip(d[sk] @ ds, 0, None)
    sky += lin(L['brillo']) * (sd ** 5 * .32 + sd ** 48 * .5)[:, None] * min(1, max(0, (sol['alt'] + 8) / 8))
    out[sk] = sky
    out[idx] = rgb
    v = out * L['exp'] * .6
    v = np.clip((v * (2.51 * v + .03)) / (v * (2.43 * v + .59) + .14), 0, 1)
    v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
    im = (v.reshape(H, W, 3)[:, :, ::-1] * 255).clip(0, 255).astype(np.uint8)
    print(f"  s = {pz['s']}: {W}×{H}, {time.time() - t0:.1f} s", flush=True)
    return im


OUT.mkdir(parents=True, exist_ok=True)
hojas = []
SOLO = [float(v) for v in args['solo'].split(',')] if 'solo' in args else None
cam1 = next((pz['pos'] for pz in PO['poses'] if pz['s'] == 1), None)
for pz in PO['poses']:
    if SOLO is not None and pz['s'] not in SOLO: continue
    if cam1 and 'cam1' not in pz: pz['cam1'] = cam1
    a = pz['aspecto']
    W = ANCHO if a >= 1 else int(ANCHO * .75 * a)
    H = int(round(W / a))
    im = render(pz, W, H)
    nombre = pz.get('nombre') or f"s{pz['s']:.2f}-{'vertical' if a < 1 else 'apaisada'}.png"
    if pz.get('marco'):   # el bloque del título (fracciones de la pantalla), para ver si pisa la casa
        x0, y0, x1, y1 = pz['marco']
        cv2.rectangle(im, (int(x0 * W), int(y0 * H)), (int(x1 * W), int(y1 * H)), (255, 255, 255), 1)
    cv2.imwrite(str(OUT / nombre), im)
    et = pz.get('etiqueta') or f"s {pz['s']} · {pz['hora']} · sol {pz['sol']['alt']:.0f}"
    cv2.putText(im, et, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, .42, (0, 0, 0), 3, cv2.LINE_AA)
    cv2.putText(im, et, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, .42, (255, 255, 255), 1, cv2.LINE_AA)
    hojas.append(im)
    if pz['s'] == 2 and abs(a - 4 / 3) < .01:   # la parada 2 contra la foto: mitad y mitad, y fundido al 50 %
        fp = R / PO['foto'].get('foto', '')
        F = cv2.imread(str(fp)) if fp.is_file() else None
        if F is not None:
            F = cv2.resize(F, (W, H), interpolation=cv2.INTER_AREA)
            mix = cv2.addWeighted(im, .5, F, .5, 0)
            cv2.imwrite(str(OUT / 'parada2-contra-la-foto.jpg'), np.concatenate([im, F, mix], 1), [cv2.IMWRITE_JPEG_QUALITY, 88])
if SOLO is not None or args.get('hoja') == '0': sys.exit(0)
Hh = int(ANCHO * 9 / 16)
fil, fila, ancho_f = [], [], 0
for im in hojas:
    im = cv2.resize(im, (int(im.shape[1] * Hh / im.shape[0]), Hh))
    if ancho_f + im.shape[1] > ANCHO * 4 and fila:
        fil.append(fila); fila, ancho_f = [], 0
    fila.append(im); ancho_f += im.shape[1]
if fila: fil.append(fila)
Wt = max(sum(i.shape[1] for i in f) for f in fil)
hoja = np.concatenate([np.concatenate(f + [np.zeros((Hh, Wt - sum(i.shape[1] for i in f), 3), np.uint8)], 1) for f in fil], 0)
cv2.imwrite(str(OUT / args.get('nombre_hoja', 'hoja-de-contactos.jpg')), hoja, [cv2.IMWRITE_JPEG_QUALITY, 85])
print('hoja de contactos:', OUT / args.get('nombre_hoja', 'hoja-de-contactos.jpg'))
