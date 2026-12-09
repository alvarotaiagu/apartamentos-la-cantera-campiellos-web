"""Paso 3 · Las medidas de la casa → data/casa.json.
Todo lo medido está aquí en coordenadas de la LÁMINA (ref/casa-prueba/lamina-se.jpg: u, y en metros en el
plano del muro, vistos desde la cámara de exterior2) y con su fondo f (m, + hacia fuera del muro). Lo que no
está en el plano del muro se ve en la lámina escalado desde el pie de la cámara (u_c, y_c) por d / (d − f):
aquí se deshace para dar la medida real. Los fondos salen del paralaje entre exterior1 y exterior2 (barrido
de planos paralelos al muro, scripts/casa-camara.py): mampostería, tablas y viga 0; galerías −0,32;
ventanas −0,36; puertas −0,35; faroles +0,17; canto del alero +0,6 (±0,1 m en todos).
Uso: python -I -X utf8 scripts/casa-medidas.py"""
import json, os, math
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(RAIZ, *a)
foto = json.load(open(P('data/casa-foto.json'), encoding='utf-8'))
hu = json.load(open(P('data/casa-huella.json'), encoding='utf-8'))
UC, YC, D = foto['u_m'], foto['altura_sobre_el_suelo_m'], foto['distancia_al_muro_m']
R = lambda x: round(x, 3)
def ru(u, f): return R(UC + (u - UC) * (D - f) / D)      # lámina → real
def ry(y, f): return R(YC + (y - YC) * (D - f) / D)

# ---------- marco: u desde la esquina SO por el muro SE, f hacia fuera (SE), y arriba ----------
SO = hu['caras'][0]['a']; NE = hu['caras'][0]['de']
L = math.dist(SO, NE)
dvec = [(NE[0] - SO[0]) / L, (NE[1] - SO[1]) / L]
nvec = [-dvec[1], dvec[0]]
if nvec[1] < 0: nvec = [-nvec[0], -nvec[1]]               # hacia el SE (z al sur)
def local(p):
    q = [p[0] - SO[0], p[1] - SO[1]]
    return [R(q[0] * dvec[0] + q[1] * dvec[1]), R(q[0] * nvec[0] + q[1] * nvec[1])]
contorno = [local(p) for p in hu['huella'][:-1]]           # SE-NE, SE-SO, NO-SO, NO-NE (en local)

# ---------- planta baja (lámina; fondo de la carpintería) ----------
FV, FP = -0.36, -0.35
def ventana(id_, u0, u1, y0, y1, mainel, finos, filas):
    return {'id': id_, 'tipo': 'ventana', 'u0': u0, 'u1': u1, 'y0': y0, 'y1': y1, 'mocheta': -FV,
            'carpinteria': {'marco': .07, 'mainel': {'u': mainel, 'ancho': .10}, 'junquillos_u': finos, 'junquillos_y': filas, 'junquillo': .035},
            'fuente': 'lámina de exterior2 (borde de la mampostería = hueco); cuadrícula 4 × 3 contada en exterior1 y exterior2'}
huecos = [
    ventana('vb1', 1.06, 3.35, 1.15, 2.31, 2.19, [1.63, 2.72], [1.57, 1.93]),
    {'id': 'p1', 'tipo': 'puerta', 'u0': 3.39, 'u1': 4.29, 'y0': 0.16, 'y1': 2.30, 'mocheta': -FP, 'partida': 1.21,
     'fuente': 'lámina de exterior2; puerta partida (de cuadra): hoja de arriba y de abajo; en exterior1 la de arriba está abierta'},
    {'id': 'p2', 'tipo': 'puerta', 'u0': 5.50, 'u1': 6.41, 'y0': 0.15, 'y1': 2.30, 'mocheta': -FP, 'partida': 1.21, 'fuente': 'lámina de exterior2'},
    ventana('vb2', 6.50, 8.87, 1.13, 2.32, 7.72, [7.11, 8.29], [1.57, 1.93]),
]
alfeizares = [{'u0': 0.89, 'u1': 3.37, 'y0': 1.02, 'y1': 1.14, 'vuelo': .06}, {'u0': 6.47, 'u1': 9.08, 'y0': 1.00, 'y1': 1.12, 'vuelo': .06}]
umbrales = [{'u0': 3.32, 'u1': 4.36, 'y1': 0.17, 'vuelo': .12}, {'u0': 5.43, 'u1': 6.48, 'y1': 0.16, 'vuelo': .12}]

# ---------- galerías (fondo −0,32): postes, montantes finos, filas; medidas en la lámina → reales ----------
FG = -0.32
def galeria(id_, postes, finos, abertura):
    filas_lam = {'base': 3.30, 'antepecho': [3.30, 3.64], 'baja': [3.71, 4.04], 'travesano': [4.04, 4.22],
                 'cristal2': [4.32, 4.67], 'cristal1': [4.71, 5.05], 'luces': [5.10, 5.42], 'cabezal': [5.42, 5.60]}
    filas = {k: (ry(v, FG) if not isinstance(v, list) else [ry(v[0], FG), ry(v[1], FG)]) for k, v in filas_lam.items()}
    return {'id': id_, 'f': FG, 'abertura': abertura, 'postes': [ru(u, FG) for u in postes], 'finos': [ru(u, FG) for u in finos],
            'filas': filas, 'poste': .11, 'fino': .06, 'peinazo': .05,
            'fuente': 'lámina de exterior2; fondo por paralaje con exterior1 (−0,32 ± 0,1 m: metida en el hueco del muro)'}
galerias = [
    galeria('g1', [1.11, 2.12, 3.16, 4.18], [1.63, 2.64, 3.71], [1.06, 4.23]),
    galeria('g2', [5.59, 6.66, 7.73, 8.79], [6.07, 7.16, 8.25], [5.53, 8.83]),
]
pano_tablas = {'u0': 4.23, 'u1': 5.53, 'y0': 3.30, 'y1': 5.62, 'f': 0, 'tabla': .095, 'fuente': 'lámina; en el plano del muro (paralaje 0)'}
cabezal = {'u0': 0.98, 'u1': 8.90, 'y0': 5.60, 'y1': 5.99, 'f': 0, 'fuente': 'viga oscura sobre galerías y tablas (lámina; paralaje ≈ 0)'}
repisa = {'u0': 1.0, 'u1': 8.88, 'y0': 3.23, 'y1': 3.31, 'fuente': 'losa gris bajo las galerías (lámina); llega por dentro hasta la galería'}

# ---------- alero, tejado ----------
VUELO = 0.62
alero = {
    'tejaCanto': [ry(6.54, VUELO), ry(6.76, VUELO)],   # en u = 0 y u = 9,55 (sube hacia el NE)
    'vuelo': VUELO, 'vueloHastialSO': 0.45,
    'muroTope': [6.02, 6.12],                             # donde apoyan los canecillos (f = 0), en u = 0 y 9,55
    'canecillo': {'paso': 0.60, 'ancho': 0.11, 'alto': 0.13, 'primero': 0.18},
    'tabla': 0.025, 'pendiente': {'valor': 0.30, 'deducido': True, 'razon': 'la cubierta no se ve desde ninguna foto (la línea de vista al canto del alero va más pendiente que el faldón); 30 % es lo habitual en teja árabe'},
    'cumbreraF': {'valor': -5.0, 'deducido': True, 'razon': 'ortofoto PNOA: cambio de luz entre faldones en f ≈ −5,2 (±0,5 m)'},
    'fuente': 'canto de la teja en la lámina (6,54 → 6,76 m de izquierda a derecha) a f = +0,62 por paralaje; el alero sube ~0,2 m hacia el NE (la hilera sigue la ladera)',
}

# ---------- chimeneas: u por la foto (asoman sobre el alero), f por la ortofoto ----------
def chim(u_lam, y_lam, ancho_lam, f, fuente, **k):
    return {'u': ru(u_lam, f), 'f': f, 'tope': ry(y_lam, f), 'lado': R(ancho_lam * (D - f) / D), **k, 'fuente': fuente}
chimeneas = [
    chim(1.60, 6.68, 0.42, -2.1, 'asoma en exterior2 (u y tope) + mancha en la ortofoto (fondo; la ortofoto va ~0,85 m corrida a lo largo de la hilera respecto al Catastro, la misma en las dos)', cuerpo='#8d8378', remate='#6e6a66'),
    chim(8.17, 6.95, 0.48, -1.85, 'asoma en exterior2 + mancha en la ortofoto junto a la medianera NE', cuerpo='#8a6a5c', remate='#6e6a66'),
    {'u': 1.4, 'f': -7.0, 'tope': 8.1, 'lado': 0.5, 'cuerpo': '#8d8378', 'remate': '#6e6a66', 'deducido': True, 'razon': 'mancha oscura con sombra en el faldón de atrás (ortofoto); sin foto: alto y forma supuestos'},
    {'u': 9.75, 'f': -6.8, 'tope': 8.25, 'lado': 0.5, 'cuerpo': '#8d8378', 'remate': '#6e6a66', 'deducido': True, 'razon': 'ídem, faldón de atrás junto a la medianera NE'},
]

out = {
    'nota': 'Generado por scripts/casa-medidas.py (medidas en la lámina de exterior2 → reales). Ver CASA.md.',
    'marco': {'esquinaSO': SO, 'dir': [R(dvec[0]), R(dvec[1])], 'normal': [R(nvec[0]), R(nvec[1])],
              'ejes': 'local: x = u (por el muro SE desde la esquina SO hacia el NE), y arriba desde el suelo al pie de la fachada SE, z = f hacia fuera (SE)'},
    'planta': {'largo': R(L), 'contorno': contorno, 'muro': 0.6, 'fuente': 'Catastro (huella); grueso del muro supuesto (mampostería)'},
    'camara': {'u': UC, 'y': YC, 'd': D},
    'lamina': {'S': 120, 'u0': -1.0, 'u1': 10.6, 'y0': -0.6, 'y1': 8.0, 'png': 'ref/raw/casa-lamina-se.png'},
    'alturas': {'plantaAlta': 3.30, 'alero': alero, 'suelo': {'u0': 0.0, 'u1': 0.0, 'fuente': 'pie de la mampostería en la lámina: casi llano a lo largo de la fachada (≤ 8 cm)'}},
    'fachadaSE': {
        'huecos': huecos, 'alfeizares': alfeizares, 'umbrales': umbrales, 'galerias': galerias,
        'panoTablas': pano_tablas, 'cabezal': cabezal, 'repisa': repisa,
        'viga': {'u0': 0.92, 'u1': 9.47, 'y0': 2.35, 'y1': 2.58, 'vuelo': 0.05, 'fondo': 0.30, 'fuente': 'lámina; la cara de delante casi en el plano del muro (paralaje −0,02)'},
        'faroles': [{'u': ru(3.75, .17), 'y0': ry(2.61, .17), 'y1': ry(2.97, .17), 'vuelo': .17}, {'u': ru(5.98, .17), 'y0': ry(2.61, .17), 'y1': ry(2.97, .17), 'vuelo': .17}],
        'placaAT': {'u0': 0.52, 'u1': 0.90, 'y0': 2.32, 'y1': 2.73},
        'contador': {'u0': 0.17, 'u1': 0.66, 'y0': 1.54, 'y1': 2.08},
        'placaMadera': {'u0': 4.76, 'u1': 5.02, 'y0': 1.91, 'y1': 2.30},
        'esquinales': [{'u0': 0.0, 'u1': 1.06, 'nota': 'pilastra de sillarejo gris claro en la planta alta (u 0,45–1,06); abajo, mampostería'}, {'u0': 8.83, 'u1': 9.55}],
        'jambas': [{'u0': 4.29, 'u1': 4.50}, {'u0': 5.30, 'u1': 5.50}],
        'bajantes': [{'u': -0.06, 'arriba': [-0.45, 0.55]}, {'u': 9.58, 'arriba': [9.75, 0.55]}],
    },
    'chimeneas': chimeneas,
    'colores': {
        'galeria': '#4d4241', 'antepecho': '#704d3b', 'tablas': '#877264', 'puerta': '#7e6045', 'marcoVentana': '#6a5038',
        'viga': '#7c6150', 'cabezal': '#3a2c27', 'canecillo': '#4a3a30', 'tablaAlero': '#6b5444', 'cristal': '#9fb6cd',
        'visillo': '#dfe3e6', 'esquinal': '#7c8182', 'repisa': '#6a6f70', 'alfeizar': '#7a7c81', 'farol': '#1d1d1f',
        'contador': '#a3b2b4', 'AT': '#22876e', 'bajante': '#8a5a3c', 'interior': '#1c1612',
        'teja': ['#9a6a58', '#8b5e4f', '#a5735f', '#7e5546', '#b07f68', '#93644f'],
        'fuente': 'mediana de cada pieza en la lámina (exterior2, cielo cubierto); teja: tono de la ortofoto PNOA con la luz de las fotos (la de exterior2 está a contraluz)',
    },
    'deducidas': {
        'trasera': {'deducido': True, 'como': 'paño ciego de mampostería generada con la paleta medida', 'razon': 'ninguna foto de la cara NO; mejor ciego que una ventana inventada (el dormitorio de dos camas tiene una «ventana pequeña alta» en maria7–9: probablemente da a esta cara, sin saber dónde)'},
        'hastiales': {'deducido': True, 'como': 'medianeras de mampostería hasta el faldón; los vecinos (Mundo) las tapan', 'razon': 'caras pegadas a las casas de al lado'},
        'tejado': {'deducido': True, 'como': 'dos aguas al 30 %, cumbrera en f = −5,0, alero de atrás con el mismo vuelo', 'razon': 'ortofoto (cumbrera) y fotos (alero de delante)'},
    },
}
json.dump(out, open(P('data/casa.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
g1, g2 = galerias
print('galerías reales:', g1['postes'][0], '→', g1['postes'][-1], '·', g2['postes'][0], '→', g2['postes'][-1])
print('alero canto:', alero['tejaCanto'], 'chimeneas:', [(c['u'], c['f'], c['tope']) for c in chimeneas])
print('contorno local:', contorno)
