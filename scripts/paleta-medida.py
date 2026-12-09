# Paleta MEDIDA en sus fotos (no a ojo): mediana y cuartiles de zonas elegidas a mano en las fotos de la fachada.
#   python -I -X utf8 scripts/paleta-medida.py      → imprime los colores (hex y OKLCH) que usa css/estilo.css
# Zonas en píxeles de la foto original (x0, y0, x1, y1). Si llegan fotos nuevas, se cambian aquí y se vuelve a pasar.
from pathlib import Path
from PIL import Image
import math

RAIZ = Path(__file__).resolve().parent.parent
W = RAIZ / 'ref/origen/web'
ZONAS = [
    ('madera miel · puerta izquierda', 'cabecera-02.jpg', (262, 345, 308, 480)),
    ('madera miel · puerta derecha', 'cabecera-02.jpg', (412, 345, 462, 480)),
    ('madera · paño de tablas (sombra del alero)', 'cabecera-02.jpg', (322, 120, 392, 250)),
    ('madera · tablas al sol (escorzo NE)', 'cabecera-03.jpg', (368, 60, 398, 190)),
    ('piedra · mampostería entre plantas', 'cabecera-02.jpg', (330, 268, 395, 300)),
    ('piedra · zócalo izquierdo', 'cabecera-02.jpg', (30, 425, 90, 480)),
    ('piedra · machón entre puertas', 'cabecera-02.jpg', (322, 365, 400, 480)),
    ('teja · hórreo de enfrente', 'cabecera-03.jpg', (20, 212, 175, 238)),
    ('peña caliza · sobre el pueblo', 'cabecera-03.jpg', (70, 152, 200, 195)),
    ('cristal · galería (cielo reflejado)', 'cabecera-02.jpg', (420, 130, 600, 190)),
]


def lin(c):
    c /= 255
    return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4


def oklch(r, g, b):
    r, g, b = lin(r), lin(g), lin(b)
    l = (.4122214708 * r + .5363325363 * g + .0514459929 * b) ** (1 / 3)
    m = (.2119034982 * r + .6806995451 * g + .1073969566 * b) ** (1 / 3)
    s = (.0883024619 * r + .2817188376 * g + .6299787005 * b) ** (1 / 3)
    L = .2104542553 * l + .7936177850 * m - .0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s
    bb = .0259040371 * l + .7827717662 * m - .8086757660 * s
    return L, math.hypot(a, bb), (math.degrees(math.atan2(bb, a)) + 360) % 360


def cuantil(v, q):
    v = sorted(v)
    return v[min(len(v) - 1, int(q * len(v)))]


for nombre, foto, caja in ZONAS:
    im = Image.open(W / foto).convert('RGB').crop(caja)
    px = list(im.getdata())
    # ordenar por luz y tomar la mediana y los cuartiles de cada canal en ese orden (color real, no mezcla de canales)
    px.sort(key=lambda p: .2126 * p[0] + .7152 * p[1] + .0722 * p[2])
    out = []
    for q in (.25, .5, .75):
        p = px[min(len(px) - 1, int(q * len(px)))]
        L, C, H = oklch(*p)
        out.append(f'p{int(q*100)} #{p[0]:02x}{p[1]:02x}{p[2]:02x} (L {L:.2f} C {C:.3f} h {H:.0f})')
    print(f'{nombre:44s}', ' · '.join(out))
