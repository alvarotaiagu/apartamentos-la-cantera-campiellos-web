"""Colores de «La casa por dentro», medidos en las fotos de su web (640 × 480).
Cada muestra: foto, rectángulo (en la miniatura de 360 × 270 de ref/hoja-web-*.jpg, que es la foto a 0,5625) y qué es.
Mediana de los píxeles del rectángulo, quitando el 15 % más oscuro y el 15 % más claro (brillos y sombras).
Salida: ref/raw/casa-dentro-colores.json (lo lee scripts/casa-dentro.py) y ref/casa-prueba/dentro-colores.jpg
(cada muestra recuadrada en su foto, para ver que es lo que dice ser).
Uso: python -I -X utf8 scripts/casa-dentro-colores.py
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = 640 / 360
MUESTRAS = {
    # María
    'maria.pared': [('maria1', (45, 40, 80, 100)), ('maria6', (250, 5, 330, 80))],
    'maria.suelo': [('maria6', (20, 230, 150, 265)), ('maria1', (60, 245, 110, 266))],
    'maria.cocina': [('maria4', (150, 5, 300, 55))],
    'maria.mesa': [('maria4', (150, 148, 190, 172))],
    'maria.escalera': [('maria2', (215, 20, 245, 60))],
    'maria.sofa': [('maria5', (15, 95, 95, 170))],
    'maria.comoda': [('maria6', (140, 110, 310, 200))],
    'maria.dosCamas.pared': [('maria9', (200, 30, 340, 150))],
    'maria.dosCamas.colcha': [('maria8', (150, 150, 330, 250))],
    'maria.matrimonio.pared': [('maria10', (50, 5, 130, 80))],
    'maria.matrimonio.colcha': [('maria10', (30, 100, 200, 180))],
    'maria.tarima': [('maria10', (260, 220, 350, 265)), ('maria7', (250, 200, 350, 265))],
    'maria.galeria': [('maria12', (30, 200, 180, 230))],
    'maria.bano.ocre': [('maria13', (150, 10, 250, 100))],
    'maria.bano.azul': [('maria13', (35, 120, 260, 180), 'azul')],   # el damero: solo los píxeles azulados
    # Esperanza
    'esperanza.pared': [('esperanza1', (260, 20, 330, 80))],
    'esperanza.suelo': [('esperanza1', (100, 200, 300, 265))],
    'esperanza.cocina': [('esperanza4', (130, 10, 320, 70))],
    'esperanza.mesa': [('esperanza5', (170, 140, 205, 170))],
    'esperanza.sofa': [('esperanza5', (265, 70, 355, 110))],
    'esperanza.dosCamas.pared': [('esperanza9', (20, 10, 180, 100))],
    'esperanza.dosCamas.colcha': [('esperanza11', (20, 130, 330, 260))],
    'esperanza.matrimonio.pared': [('esperanza6', (260, 5, 340, 50))],
    'esperanza.matrimonio.colcha': [('esperanza7', (30, 150, 250, 265))],
    'esperanza.tarima': [('esperanza8', (240, 200, 350, 265))],
    'esperanza.bano.rosa': [('esperanza12', (200, 10, 340, 120))],
}


def main():
    fotos, sal = {}, {}
    for clave, lista in MUESTRAS.items():
        px = []
        for foto, (x0, y0, x1, y1), *filtro in lista:
            im = fotos.setdefault(foto, Image.open(os.path.join(RAIZ, 'ref', 'origen', 'web', f'apartamentos-{foto}.jpg')).convert('RGB'))
            a = np.asarray(im)[int(y0 * K):int(y1 * K), int(x0 * K):int(x1 * K)].reshape(-1, 3).astype(float)
            if filtro: a = a[a[:, 2] > a[:, 0] + 8]
            px.append(a)
        a = np.concatenate(px)
        lum = a @ [.2126, .7152, .0722]
        lo, hi = np.percentile(lum, [15, 85])
        m = np.median(a[(lum >= lo) & (lum <= hi)], axis=0)
        sal[clave] = '#%02x%02x%02x' % tuple(int(round(v)) for v in m)
    os.makedirs(os.path.join(RAIZ, 'ref', 'raw'), exist_ok=True)
    with open(os.path.join(RAIZ, 'ref', 'raw', 'casa-dentro-colores.json'), 'w', encoding='utf-8') as f:
        json.dump(sal, f, ensure_ascii=False, indent=1)
    # hoja de control: cada foto con sus recuadros y el color medido al lado
    nombres = sorted(fotos)
    W, H = 320, 240
    hoja = Image.new('RGB', (W * 6, H * ((len(nombres) + 5) // 6)), 'white')
    for i, n in enumerate(nombres):
        im = fotos[n].copy(); d = ImageDraw.Draw(im)
        for clave, lista in MUESTRAS.items():
            for foto, (x0, y0, x1, y1), *_ in lista:
                if foto != n: continue
                r = [int(v * K) for v in (x0, y0, x1, y1)]
                d.rectangle(r, outline='white', width=3); d.rectangle(r, outline='black', width=1)
                d.rectangle([r[0], r[1], r[0] + 30, r[1] + 30], fill=sal[clave])
                d.text((r[0] + 34, r[1] + 2), clave.split('.', 1)[1], fill='white')
        hoja.paste(im.resize((W, H)), ((i % 6) * W, (i // 6) * H))
    hoja.save(os.path.join(RAIZ, 'ref', 'casa-prueba', 'dentro-colores.jpg'), quality=85)
    for k, v in sal.items(): print(f'{k:28s} {v}')


if __name__ == '__main__':
    main()
