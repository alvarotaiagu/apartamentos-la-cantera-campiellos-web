"""«La casa por dentro»: genera data/casa-abierta.json (y la piedra de img/dentro/) para js/dentro.js.

La casa ENTERA con los dos dúplex lado a lado: María a la izquierda (SO) y Esperanza a la derecha (NE).
Lo REAL (cada cosa con "real": true y su fuente): el contorno del Catastro, las dos plantas, los huecos de la
fachada SE (los mismos de data/casa.json: ventanas, puertas partidas y galerías, con sus postes) y los colores
de cada estancia (medidos en sus fotos por scripts/casa-dentro-colores.py). Lo INVENTADO (todo lo demás, sin
plano ni croquis): el tabique entre los dos dúplex (bajo el machón entre las puertas), dónde cae cada escalera,
el aseo de abajo, el baño y los tabiques de arriba, el ventanuco de atrás y las medidas de los muebles. Lo que
sí respeta de las fotos (ref/DATOS-CANTERA.md, «interior»): techos planos; abajo un espacio abierto con cocina en
L al fondo, mesa, sofá-cama y estufa de leña de hierro con su tubo, suelo de barro; escalera recta de madera con
balaustres torneados pegada a una pared, con la cómoda y el baúl debajo; arriba tarima oscura, el dormitorio de
matrimonio tras la galería, el de dos camas y el baño con ducha. La puerta a la izquierda y la ventana a la
derecha en el salón de María (maria5) y al revés en Esperanza (esperanza5) es lo que pone a cada una en su mitad.

Coordenadas (metros): x = u de la fachada SE (0 en la esquina SO, hacia el NE); z = hacia dentro desde la cara de
fuera de la fachada SE (z = −f del marco de casa.json); y desde el suelo de cada planta.
Al llegar el croquis de la dueña se cambian los números de este script (o el JSON a mano); js/dentro.js no.

Uso: python -I -X utf8 scripts/casa-dentro-colores.py && python -I -X utf8 scripts/casa-dentro.py
"""
import json, math, os
import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CASA = json.load(open(os.path.join(RAIZ, 'data', 'casa.json'), encoding='utf-8'))
COLM = json.load(open(os.path.join(RAIZ, 'ref', 'raw', 'casa-dentro-colores.json'), encoding='utf-8'))
F = CASA['fachadaSE']
R3 = lambda v: round(float(v), 3)

# ---------- alturas (abs = sobre la calle al pie de la fachada) ----------
SUELO_BAJA = 0.15          # el umbral de las puertas (lámina: y0 0,15–0,16): el suelo de dentro, a ras
ALTO_BAJA = 2.75           # techo plano de abajo (supuesto: la viga corrida está a 2,35–2,58 por fuera)
FORJADO = 0.30
SUELO_ALTA = SUELO_BAJA + ALTO_BAJA + FORJADO     # 3,20: la galería arranca a 3,37 (su antepecho)
ALTO_ALTA = 2.60           # techo plano de arriba (la galería acaba a 5,77 = 2,57 sobre el suelo)
MURO, MEDIANERA, DUPLEX, TABIQUE = 0.60, 0.35, 0.25, 0.10
CORTE_TABIQUE = 1.25       # los tabiques de dentro, cortados a esta altura (se ve cada estancia desde arriba)
EJE_DUPLEX = 4.89          # el tabique entre los dos dúplex: bajo el machón entre las puertas (placa de madera 4,76–5,02)

# ---------- el contorno (Catastro) y su cara de dentro ----------
# planta.contorno de casa.json, en (u, f): SE-NE, SE-SO, NO-SO, NO-NE → aquí (x, z) = (u, −f), en orden: frente, NE, trasera, SO
CSE, CSO, CNO, CNE = [(p[0], -p[1]) for p in CASA['planta']['contorno']]
FUERA = [CSO, CSE, CNE, CNO]                          # SO-frente, NE-frente, NE-fondo, SO-fondo
GRUESOS = [MURO, MEDIANERA, MURO, MEDIANERA]          # frente, medianera NE, trasera, medianera SO
NOMBRES = ['frente', 'ne', 'trasera', 'so']


def recta_desplazada(a, b, t):
    """la recta a→b desplazada t hacia dentro (el polígono va en sentido horario visto desde arriba con z hacia dentro)"""
    d = np.subtract(b, a); d = d / np.linalg.norm(d)
    n = np.array([-d[1], d[0]])                       # hacia dentro (comprobado: el frente sale con n = (0, +1))
    return np.array(a) + n * t, d, n


def corte(p, d, q, e):
    A = np.array([[d[0], -e[0]], [d[1], -e[1]]]); s = np.linalg.solve(A, np.subtract(q, p))
    return p + d * s[0]


def cara_dentro():
    rs = [recta_desplazada(FUERA[i], FUERA[(i + 1) % 4], GRUESOS[i]) for i in range(4)]
    return [corte(rs[i - 1][0], rs[i - 1][1], rs[i][0], rs[i][1]) for i in range(4)], rs


DENTRO, RECTAS = cara_dentro()            # esquinas de dentro: SO-frente, NE-frente, NE-fondo, SO-fondo
assert RECTAS[0][2][1] > .99, 'la normal del frente debe ir hacia dentro'


def x_so(z):
    a, b = DENTRO[3], DENTRO[0]; return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])


def x_ne(z):
    a, b = DENTRO[1], DENTRO[2]; return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])


def z_fondo(x):
    a, b = DENTRO[3], DENTRO[2]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])


Z_FRENTE = DENTRO[0][1]                   # 0,60
X_DUP = (EJE_DUPLEX - DUPLEX / 2, EJE_DUPLEX + DUPLEX / 2)


def recortar(poli, a, b):
    """Sutherland–Hodgman: lo de poli a la izquierda… a la derecha de la recta a→b según el signo de cruz ≥ 0"""
    out = []
    lado = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for i in range(len(poli)):
        P, Q = poli[i - 1], poli[i]
        sp, sq = lado(P), lado(Q)
        if sq >= 0:
            if sp < 0: out.append(inter(P, Q, sp, sq))
            out.append(Q)
        elif sp >= 0: out.append(inter(P, Q, sp, sq))
    return out


def inter(P, Q, sp, sq):
    t = sp / (sp - sq); return (P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t)


def en_casa(poli):
    """recorta un polígono (x, z) a la cara de dentro de los muros de fuera"""
    for i in range(4):
        a, b = DENTRO[i], DENTRO[(i + 1) % 4]
        poli = recortar(poli, a, b)
    return [(R3(x), R3(z)) for x, z in poli]


# ---------- cada dúplex: d = distancia desde la cara del tabique entre los dos (hacia su medianera) ----------
class Apto:
    def __init__(self, clave, signo):
        self.clave, self.s = clave, signo            # María −1 (hacia el SO), Esperanza +1 (hacia el NE)
        self.x0 = X_DUP[0] if signo < 0 else X_DUP[1]

    def x(self, d): return self.x0 + self.s * d

    def rect(self, d0, d1, z0, z1):
        """estancia de d0 a d1 (d1 = None: hasta la medianera) y de z0 a z1 (None: hasta la trasera)"""
        xa, xb = self.x(d0), self.x(d1 if d1 is not None else 30)
        zb = z1 if z1 is not None else 30
        p = [(min(xa, xb), z0), (max(xa, xb), z0), (max(xa, xb), zb), (min(xa, xb), zb)]
        return en_casa(p)

    def giro(self, g): return g if self.s < 0 else -g

    def en_medianera(self, z, e):
        """punto a e de la cara de dentro de SU medianera, a la altura z; y el giro que mira hacia dentro"""
        if self.s < 0:
            x, (a, b) = x_so(z) + e, (DENTRO[3], DENTRO[0])
        else:
            x, (a, b) = x_ne(z) - e, (DENTRO[1], DENTRO[2])
        dx, dz = b[0] - a[0], b[1] - a[1]
        nx, nz = -dz, dx                              # hacia dentro en (x, z)
        nx, nz = (nx, nz) if (nx * -self.s) > 0 else (-nx, -nz)
        # Three: X = x, Z = −z → mirar hacia (nx, −nz): giro = atan2(X, Z)
        return [R3(x + 0), R3(z)], R3(math.degrees(math.atan2(nx, -nz)))

    def en_trasera(self, d, e):
        x = self.x(d); z = z_fondo(x) - e
        a, b = DENTRO[3], DENTRO[2]
        g = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))      # la trasera va un poco torcida (+4,5°)
        return [R3(x), R3(z)], R3(g)

    def ancho(self, z):
        return (X_DUP[0] - x_so(z)) if self.s < 0 else (x_ne(z) - X_DUP[1])


MARIA, ESPERANZA = Apto('maria', -1), Apto('esperanza', +1)

# ---------- la planta (inventada, la misma en espejo) ----------
Z_ESC = (3.0, 6.3)          # la escalera: de z 3,0 (abajo, cerca del salón) a 6,3 (arriba, hacia el fondo)
ESC_D = (0.0, 0.95)          # pegada al tabique entre dúplex
HUECO_Z0 = 4.0               # el hueco del forjado empieza donde ya no cabe la cabeza
ASEO = dict(d=1.25, z=6.65)
Z_MATRI = 3.75               # el tabique detrás del dormitorio de matrimonio
D_PASILLO = 1.95             # el pasillo y el rellano, de d 0 a 1,95
Z_BANO = 5.6                 # entre el baño y el dormitorio de dos camas
T2 = TABIQUE / 2


def estancias(A, fotos):
    E = []
    def est(id_, nombre, rotulo, planta, rect, suelo, foto, en=None, pared=None, **k):
        E.append(dict(id=id_, apto=A.clave, nombre=nombre, rotulo=rotulo, planta=planta, poligono=rect, suelo=suelo,
                      foto=foto, **({'rotuloEn': en} if en else {}), **({'pared': pared} if pared else {}), **k))
    c = COLORES[A.clave]
    # abajo (la escalera va primero: se elige antes que el salón o la cocina al tocar)
    est('escalera', 'La escalera de madera', 'Escalera', 'baja', A.rect(ESC_D[0], ESC_D[1], Z_ESC[0], Z_ESC[1]), 'barro', fotos['escalera'],
        en=[R3(A.x(.5)), 4.4], pared=c['pared'])
    est('aseo', 'El aseo (con la lavadora)', 'Aseo', 'baja', A.rect(0, ASEO['d'] - T2, ASEO['z'] + T2, None), 'baldosa', None,
        pared=c['aseo'], sinFoto='No sale en ninguna foto: dónde está, por confirmar')
    est('salon', 'El salón, con el sofá-cama y la estufa de leña', 'Salón', 'baja', A.rect(0, None, Z_FRENTE, 3.0), 'barro', fotos['salon'],
        pared=c['pared'])
    est('cocina', 'La cocina en L y el comedor', 'Cocina y comedor', 'baja', A.rect(ESC_D[1], None, 3.0, None), 'barro', fotos['cocina'],
        en=[R3(A.x(2.4)), 5.6], pared=c['pared'])
    # arriba
    est('matrimonio', 'El dormitorio de matrimonio, tras la galería', 'Matrimonio', 'alta', A.rect(0, None, Z_FRENTE, Z_MATRI - T2), 'tarima',
        fotos['matrimonio'], pared=c['matrimonio'])
    est('bano', 'El baño, con la ducha', 'Baño', 'alta', A.rect(D_PASILLO + T2, None, Z_MATRI + T2, Z_BANO - T2), 'baldosa', fotos['bano'],
        pared=c['bano'])
    est('dos-camas', 'El dormitorio de dos camas', 'Dos camas', 'alta', A.rect(D_PASILLO + T2, None, Z_BANO + T2, None), 'tarima',
        fotos['dosCamas'], pared=c['dosCamas'])
    return E


def suelos_sin_nombre(A):
    c = COLORES[A.clave]
    return [
        dict(apto=A.clave, planta='alta', poligono=A.rect(ESC_D[1], D_PASILLO - T2, Z_MATRI + T2, Z_ESC[1]), suelo='tarima', pared=c['rellano'], nota='pasillo junto al hueco de la escalera'),
        dict(apto=A.clave, planta='alta', poligono=A.rect(0, D_PASILLO - T2, Z_ESC[1], None), suelo='tarima', pared=c['rellano'], nota='rellano donde llega la escalera'),
        dict(apto=A.clave, planta='alta', poligono=A.rect(0, ESC_D[1], Z_MATRI + T2, HUECO_Z0), suelo='tarima', pared=c['rellano'], nota='sobre el arranque de la escalera'),
    ]


def tabiques(A):
    W0 = lambda z: A.ancho(z)
    T = []
    def tab(planta, a, b, huecos=(), alto=None, corte=CORTE_TABIQUE):
        T.append(dict(apto=A.clave, planta=planta, a=[R3(a[0]), R3(a[1])], b=[R3(b[0]), R3(b[1])], grueso=TABIQUE,
                      alto=alto or (ALTO_BAJA if planta == 'baja' else ALTO_ALTA), corte=corte,
                      huecos=[dict(desde=R3(h[0]), hasta=R3(h[1]), y0=0, y1=2.05) for h in huecos]))
    zf = lambda d: z_fondo(A.x(d))
    # aseo: a lo largo de z en d = 1,25 (puerta desde la cocina) y a lo ancho en z = 6,65
    tab('baja', (A.x(ASEO['d']), ASEO['z']), (A.x(ASEO['d']), zf(ASEO['d'])), [(0.2, 0.95)])
    tab('baja', (A.x(0), ASEO['z']), (A.x(ASEO['d'] + T2), ASEO['z']))
    # arriba: detrás del matrimonio (puerta al pasillo), el pasillo (puertas del baño y de dos camas), entre baño y dos camas
    dm = W0(Z_MATRI)
    tab('alta', (A.x(0), Z_MATRI), (A.x(dm), Z_MATRI), [(1.05, 1.8)])
    tab('alta', (A.x(D_PASILLO), Z_MATRI), (A.x(D_PASILLO), zf(D_PASILLO)), [(0.6, 1.3), (2.8, 3.5)])
    tab('alta', (A.x(D_PASILLO), Z_BANO), (A.x(W0(Z_BANO)), Z_BANO))
    return T


def barandilla(A):
    """la barandilla del hueco: por el lado del pasillo y por delante"""
    return [dict(apto=A.clave, a=[R3(A.x(ESC_D[1])), HUECO_Z0], b=[R3(A.x(ESC_D[1])), Z_ESC[1]]),
            dict(apto=A.clave, a=[R3(A.x(ESC_D[0])), HUECO_Z0], b=[R3(A.x(ESC_D[1])), HUECO_Z0])]


def muebles(A):
    c = COLORES[A.clave]
    M = []
    def mu(tipo, planta, en, giro=0, **k): M.append(dict(apto=A.clave, tipo=tipo, planta=planta, en=en, giro=R3(giro), **k))
    xd = lambda d: R3(A.x(d))
    # ----- abajo -----
    mu('sofa', 'baja', [xd(.45), 2.0], A.giro(-90), ancho=1.9, color=c['sofa'])                      # contra el tabique, mira al salón
    mu('comoda', 'baja', [xd(.24), 4.85], A.giro(-90), color=c['comoda'])                            # bajo la escalera (maria6)
    mu('baul', 'baja', [xd(.3), 5.75], A.giro(-90))
    p, g = A.en_medianera(2.3, .42); mu('estufa', 'baja', p, g, tubo=ALTO_BAJA)                       # estufa de leña de hierro
    p, g = A.en_medianera(3.25, .26); mu('teleMesa', 'baja', p, g, color=c['mesa'])
    dm_ = (ESC_D[1] + A.ancho(4.3)) / 2
    mu('mesa', 'baja', [xd(dm_), 4.3], 0, ancho=.85, fondo=1.4, color=c['mesa'], tapete=True)
    for dz in (-.4, .4):
        for lado in (-1, 1):
            xx = A.x(dm_) + lado * .55
            mu('silla', 'baja', [R3(xx), R3(4.3 + dz)], (90 if lado > 0 else -90) * -1, color=c['mesa'])
    # cocina en L: a lo largo de la trasera (hasta el aseo) y de la medianera
    d_aseo = ASEO['d'] + T2 + .05
    largo_t = A.ancho(8) - d_aseo - .7
    dc = d_aseo + .7 + largo_t / 2
    p, g = A.en_trasera(dc, .31); mu('cocina', 'baja', p, g, largo=R3(largo_t), color=c['cocina'], placa=R3(-largo_t / 2 + .9 if A.s < 0 else largo_t / 2 - .9) * 1)
    p, g = A.en_trasera(d_aseo + .35, .34); mu('nevera', 'baja', p, g)
    z_fin = z_fondo(A.x(A.ancho(8))) - .6
    p, g = A.en_medianera((6.0 + z_fin) / 2, .31); mu('cocina', 'baja', p, g, largo=R3(z_fin - 6.0), color=c['cocina'], fregadero=0)
    # aseo
    p, g = A.en_trasera(ASEO['d'] / 2, .3); mu('lavadora', 'baja', p, g)
    mu('inodoro', 'baja', [xd(.3), 7.2], A.giro(-90))
    # ----- arriba -----
    p, g = A.en_medianera(2.1, 1.0); mu('cama', 'alta', p, g, ancho=1.5, largo=2.0, colcha=f'{A.clave}-matrimonio', cabecero=c['cabeceroMatrimonio'], forja=A.s > 0)
    for zz in (1.05, 3.15):
        p, g = A.en_medianera(zz, .25); mu('mesilla', 'alta', p, g, color=c['mesilla'])
    mu('armario', 'alta', [xd(A.ancho(3.4) - 1.35), R3(Z_MATRI - T2 - .32)], 0, largo=1.5, color=c['armario'])
    mu('alfombra', 'alta', [xd(A.ancho(2.1) - 2.35), 2.1], 0, ancho=.7, largo=1.4, color=c['alfombra'])
    # dos camas, con el cabecero contra la trasera
    d_dc = D_PASILLO + T2 + (A.ancho(7.5) - D_PASILLO - T2) / 2
    for lado in (-1, 1):   # las dos camas juntas (maria8, esperanza11)
        p, g = A.en_trasera(d_dc + lado * .46, 1.0); mu('cama', 'alta', p, g, ancho=.9, largo=1.95, colcha=f'{A.clave}-dosCamas', cabecero=c['cabeceroDos'], forja=A.s < 0)
    p, g = A.en_trasera(d_dc + 1.15, .22); mu('mesilla', 'alta', p, g, color=c['mesilla'])
    # baño: ducha en el rincón de la medianera, inodoro, lavabo (y bidé en Esperanza)
    p, g = A.en_medianera(Z_MATRI + T2 + .45, .45); mu('ducha', 'alta', p, g)
    p, g = A.en_medianera(Z_BANO - T2 - .3, .3 + .0); mu('lavabo', 'alta', p, g, color=c['muebleBano'])
    mu('inodoro', 'alta', [xd(D_PASILLO + T2 + .55), R3(Z_BANO - T2 - .3)], 0)
    if A.clave == 'esperanza': mu('bide', 'alta', [xd(D_PASILLO + T2 + 1.05), R3(Z_BANO - T2 - .3)], 0)
    # lámparas de techo (las fotos: techos planos con plafón)
    for planta, (dd, zz) in (('baja', (1.6, 1.8)), ('baja', (2.4, 4.3)), ('baja', (2.6, 7.3)), ('alta', (2.2, 2.1)), ('alta', (3.0, 6.9))):
        mu('plafon', planta, [xd(min(dd, A.ancho(zz) - .4)), zz], 0, techo=ALTO_BAJA if planta == 'baja' else ALTO_ALTA)
    return M


# ---------- los colores: los medidos (subidos 1,2: sus fotos de interior van ~1/3 de paso oscuras) y los de las telas ----------
def sube(h, k=1.2):
    v = [min(255, round(int(h[i:i + 2], 16) * k)) for i in (1, 3, 5)]
    return '#%02x%02x%02x' % tuple(v)


def colores():
    m = {k: sube(v) for k, v in COLM.items()}
    return {
        'maria': dict(pared=m['maria.pared'], aseo='#e6d3b8', rellano=m['maria.pared'], matrimonio=m['maria.matrimonio.pared'],
                      dosCamas=m['maria.dosCamas.pared'], bano=m['maria.bano.ocre'], banoZocalo=m['maria.bano.azul'],
                      suelo=m['maria.suelo'], tarima=m['maria.tarima'], cocina=m['maria.cocina'], mesa=m['maria.mesa'],
                      escalera=m['maria.escalera'], sofa=m['maria.sofa'], comoda=m['maria.comoda'], galeria=m['maria.galeria'],
                      colchaMatrimonio=m['maria.matrimonio.colcha'], colchaDos=m['maria.dosCamas.colcha'],
                      cabeceroMatrimonio=sube('#5a2c1a'), cabeceroDos='#26201d', mesilla=sube('#5a2c1a'), armario=sube('#3e2418'),
                      alfombra='#c2402a', muebleBano='#3b2a20'),
        'esperanza': dict(pared=m['esperanza.pared'], aseo='#efe3c8', rellano=m['esperanza.pared'], matrimonio=m['esperanza.matrimonio.pared'],
                          dosCamas=m['esperanza.dosCamas.pared'], bano=m['esperanza.bano.rosa'], banoZocalo=m['esperanza.bano.rosa'],
                          suelo=m['esperanza.suelo'], tarima=m['esperanza.tarima'], cocina=m['esperanza.cocina'], mesa=m['esperanza.mesa'],
                          escalera=m['maria.escalera'], sofa=m['esperanza.sofa'], comoda=m['maria.comoda'], galeria=m['maria.galeria'],
                          colchaMatrimonio=m['esperanza.matrimonio.colcha'], colchaDos=m['esperanza.dosCamas.colcha'],
                          cabeceroMatrimonio='#26201d', cabeceroDos=sube('#9a5a2a'), mesilla=sube('#9a6a3a'), armario=sube('#a8763e'),
                          alfombra='#9a6a50', muebleBano='#3b2a20'),
    }


COLORES = colores()
FOTOS = {
    'maria': dict(salon='maria-5', cocina='maria-4', escalera='maria-3', matrimonio='maria-12', bano='maria-13', dosCamas='maria-7'),
    'esperanza': dict(salon='esperanza-5', cocina='esperanza-3', escalera='esperanza-2', matrimonio='esperanza-8', bano='esperanza-12', dosCamas='esperanza-10'),
}


# ---------- los muros de fuera, con los huecos REALES de la fachada ----------
def muros_fuera():
    M = []
    for planta, alto, y_abs in (('baja', ALTO_BAJA, SUELO_BAJA), ('alta', ALTO_ALTA, SUELO_ALTA)):
        for i in range(4):
            a, b = np.array(FUERA[i]), np.array(FUERA[(i + 1) % 4])
            p, d, n = recta_desplazada(a, b, GRUESOS[i] / 2)       # la línea media del muro
            largo = float(np.linalg.norm(b - a))
            # los de los lados van entre las caras de dentro del frente y de la trasera (las esquinas, del frente y la trasera)
            s0, s1 = 0.0, largo
            if NOMBRES[i] in ('ne', 'so'):
                s0, s1 = GRUESOS[i - 1] * .999, largo - GRUESOS[(i + 1) % 4] * .999
            A_, B_ = p + d * s0, p + d * s1
            huecos = []
            if NOMBRES[i] == 'frente' and planta == 'baja':
                for h in F['huecos']:
                    e = dict(tipo=h['tipo'], id=h['id'], desde=R3(h['u0']), hasta=R3(h['u1']), y0=0 if h['tipo'] == 'puerta' else R3(h['y0'] - y_abs),
                             y1=R3(h['y1'] - y_abs), fondo=h['mocheta'], real=True, fuente='data/casa.json (' + h['id'] + ')')
                    if 'partida' in h: e['partida'] = R3(h['partida'] - y_abs)
                    huecos.append(e)
            if NOMBRES[i] == 'frente':
                if planta == 'alta':
                    for g in F['galerias']:
                        Fi = {k: [R3(v[0] - SUELO_ALTA), R3(v[1] - SUELO_ALTA)] for k, v in g['filas'].items() if isinstance(v, list)}
                        huecos.append(dict(tipo='galeria', id=g['id'], desde=R3(g['abertura'][0]), hasta=R3(g['abertura'][1]), y0=R3(g['filas']['base'] - SUELO_ALTA),
                                           y1=R3(alto), postes=[R3(v) for v in g['postes']], finos=[R3(v) for v in g['finos']], poste=g['poste'], fino=g['fino'],
                                           filas=Fi, fondo=R3(-g['f']), real=True, fuente='data/casa.json (' + g['id'] + ')'))
                    T_ = F['panoTablas']
                    huecos.append(dict(tipo='tablas', desde=R3(T_['u0']), hasta=R3(T_['u1']), y0=R3(T_['y0'] - SUELO_ALTA), y1=R3(alto), real=True, fuente='data/casa.json (panoTablas)'))
            if NOMBRES[i] == 'trasera' and planta == 'alta':
                # el ventanuco alto del dormitorio de dos camas (maria7: «ventana pequeña alta»); su sitio, inventado
                for A in (MARIA, ESPERANZA):
                    d_dc = D_PASILLO + T2 + (A.ancho(7.5) - D_PASILLO - T2) / 2
                    xc = A.x(d_dc)
                    s = float(np.dot(np.array([xc, z_fondo(xc) + MURO / 2]) - A_, d))      # a lo largo del muro, desde su punta
                    huecos.append(dict(tipo='ventana', id='ventanuco-' + A.clave, desde=R3(s - .35), hasta=R3(s + .35), y0=1.55, y1=2.15, inventado=True))
            M.append(dict(lado=NOMBRES[i], planta=planta, a=[R3(A_[0]), R3(A_[1])], b=[R3(B_[0]), R3(B_[1])], grueso=GRUESOS[i], alto=alto,
                          fuera=[R3(-n[0]), R3(-n[1])], huecos=sorted(huecos, key=lambda h: h['desde'])))
    # el tabique entre los dos dúplex (inventado: bajo el machón entre las puertas), de muro a muro, las dos plantas
    for planta, alto in (('baja', ALTO_BAJA), ('alta', ALTO_ALTA)):
        M.append(dict(lado='duplex', planta=planta, a=[EJE_DUPLEX, R3(Z_FRENTE)], b=[EJE_DUPLEX, R3(z_fondo(EJE_DUPLEX))], grueso=DUPLEX, alto=alto,
                      fuera=None, huecos=[], inventado=True))
    return M


def piedra():
    """la piedra de SU fachada para los cantos de los muros: un trozo limpio de la lámina, bajo la ventana de María"""
    L = CASA['lamina']; S = L['S']
    im = Image.open(os.path.join(RAIZ, L['png'])).convert('RGB')
    u0, u1, y0, y1 = 0.65, 3.25, 0.2, 1.05
    box = (int((u0 - L['u0']) * S), int((L['y1'] - y1) * S), int((u1 - L['u0']) * S), int((L['y1'] - y0) * S))
    rec = im.crop(box).resize((512, round(512 * (y1 - y0) / (u1 - u0))), Image.LANCZOS)
    os.makedirs(os.path.join(RAIZ, 'img', 'dentro'), exist_ok=True)
    rec.save(os.path.join(RAIZ, 'img', 'dentro', 'piedra-512.webp'), quality=78)
    rec.save(os.path.join(RAIZ, 'img', 'dentro', 'piedra-512.jpg'), quality=80, optimize=True, progressive=True)
    return dict(textura='img/dentro/piedra-512', metros=[R3(u1 - u0), R3(y1 - y0)], fuente=f'lámina de la fachada SE, u {u0}–{u1}, y {y0}–{y1} (bajo la ventana de María)')


def main():
    E = estancias(MARIA, FOTOS['maria']) + estancias(ESPERANZA, FOTOS['esperanza'])
    hueco = lambda A: A.rect(ESC_D[0], ESC_D[1], HUECO_Z0, Z_ESC[1])
    sal = {
        'inventado': True,
        'nota': ('Esquema ORIENTATIVO de la casa entera con los dos dúplex, hecho sin plano ni croquis (2026-12-09), con '
                 'scripts/casa-dentro.py. Lo que es real va marcado "real": true con su fuente; todo lo demás es inventado '
                 '(el reparto, dónde cae cada escalera, el aseo, el baño, los tabiques, el ventanuco de atrás y los muebles '
                 'a su tamaño). Coordenadas en metros: x a lo largo de la fachada SE desde la esquina SO; z hacia dentro desde '
                 'su cara de fuera; y desde el suelo de cada planta. Al llegar el croquis, solo cambia este fichero.'),
        'real': {
            'contorno': dict(real=True, puntos=[[R3(x), R3(z)] for x, z in FUERA], fuente='Catastro (data/casa-huella.json → data/casa.json planta.contorno)'),
            'plantas': dict(real=True, n=2, fuente='Catastro: 2 plantas sobre rasante; techos planos en sus fotos (maria1, maria2, esperanza1)'),
            'huecosFachada': dict(real=True, fuente='data/casa.json (fachadaSE: huecos y galerías, medidos en la lámina)'),
            'colores': dict(real=True, fuente='medidos en sus fotos (scripts/casa-dentro-colores.py → ref/casa-prueba/dentro-colores.jpg), ×1,2'),
            'muros': dict(real=False, nota=f'grueso aproximado: fachada y trasera {MURO} m (mampostería), medianeras {MEDIANERA} m (la mitad de la medianera compartida)'),
        },
        'medidas': dict(muro=MURO, medianera=MEDIANERA, duplex=DUPLEX, tabique=TABIQUE, forjado=FORJADO, altoBaja=ALTO_BAJA, altoAlta=ALTO_ALTA,
                        corteTabique=CORTE_TABIQUE, sueloBaja=SUELO_BAJA, sueloAlta=SUELO_ALTA,
                        subir=3.4, retirar=2.2, separar=1.6),
        'fachada': {k: CASA['colores'][k] for k in ('puerta', 'marcoVentana', 'galeria', 'antepecho', 'tablas', 'cristal', 'cabezal')},
        'contorno': [[R3(x), R3(z)] for x, z in FUERA],
        'dentro': [[R3(x), R3(z)] for x, z in DENTRO],
        'piedra': piedra(),
        'aptos': {
            'maria': dict(nombre='María', lado='SO', colores=COLORES['maria'], deducido='la mitad SO: en maria5 la puerta queda a la izquierda y la ventana a la derecha'),
            'esperanza': dict(nombre='Esperanza', lado='NE', colores=COLORES['esperanza'], deducido='la mitad NE: en esperanza5, al revés'),
        },
        'muros': muros_fuera(),
        'tabiques': tabiques(MARIA) + tabiques(ESPERANZA),
        'estancias': E,
        'suelosSinNombre': suelos_sin_nombre(MARIA) + suelos_sin_nombre(ESPERANZA),
        'huecosEscalera': [dict(apto=A.clave, poligono=hueco(A)) for A in (MARIA, ESPERANZA)],
        'escaleras': [dict(apto=A.clave, x0=R3(min(A.x(ESC_D[0] + .02), A.x(ESC_D[1]))), x1=R3(max(A.x(ESC_D[0] + .02), A.x(ESC_D[1]))),
                           zAbajo=Z_ESC[0], zArriba=Z_ESC[1], peldanos=14, pasamanosEn=R3(A.x(ESC_D[1] - .03)), color=COLORES[A.clave]['escalera'])
                      for A in (MARIA, ESPERANZA)],
        'barandillas': barandilla(MARIA) + barandilla(ESPERANZA),
        'muebles': muebles(MARIA) + muebles(ESPERANZA),
    }
    with open(os.path.join(RAIZ, 'data', 'casa-abierta.json'), 'w', encoding='utf-8') as f:
        json.dump(sal, f, ensure_ascii=False, separators=(',', ':'))
    print('estancias', len(E), 'muebles', len(sal['muebles']), 'muros', len(sal['muros']), 'tabiques', len(sal['tabiques']))
    print('dentro', sal['dentro'])
    for A in (MARIA, ESPERANZA): print(A.clave, 'ancho delante', round(A.ancho(Z_FRENTE), 2), 'detrás', round(A.ancho(8.3), 2))


if __name__ == '__main__':
    main()
