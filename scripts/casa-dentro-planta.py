"""Plano de control de data/casa-abierta.json (las dos plantas vistas desde arriba, fachada SE abajo):
ref/casa-prueba/dentro-planta.jpg. Muros, tabiques con sus puertas, estancias con su color, muebles (punto + flecha
hacia donde miran). Es para revisar el esquema sin navegador. Uso: python -I -X utf8 scripts/casa-dentro-planta.py"""
import json, math, os
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(RAIZ, 'data', 'casa-abierta.json'), encoding='utf-8'))
S, M0 = 60, 40
W, H = int(12 * S), int(10.5 * S)


def main():
    hoja = Image.new('RGB', (W * 2 + 20, H), 'white')
    for k, planta in enumerate(('baja', 'alta')):
        im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
        P = lambda x, z: (M0 + x * S, H - M0 - z * S)      # la fachada abajo
        for e in D['estancias'] + D['suelosSinNombre']:
            if e['planta'] != planta: continue
            d.polygon([P(*p) for p in e['poligono']], fill=e.get('pared', '#dddddd'), outline='#777777')
            if 'rotulo' in e:
                xs = [p[0] for p in e['poligono']]; zs = [p[1] for p in e['poligono']]
                c = e.get('rotuloEn') or [sum(xs) / len(xs), sum(zs) / len(zs)]
                d.text(P(*c), e['rotulo'] + ('' if e['foto'] else ' (sin foto)'), fill='black')
        if planta == 'alta':
            for h in D['huecosEscalera']: d.polygon([P(*p) for p in h['poligono']], fill='#333333')
        for m in D['muros'] + D['tabiques']:
            if m['planta'] != planta: continue
            a, b = m['a'], m['b']
            L = math.dist(a, b); ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            hs = sorted([(h['desde'], h['hasta'], h['tipo'] if 'tipo' in h else 'puerta') for h in m['huecos']])
            s = 0
            for h0, h1, t in hs + [(L, L, None)]:
                if h0 > s: d.line([P(a[0] + ux * s, a[1] + uz * s), P(a[0] + ux * h0, a[1] + uz * h0)], fill='#222222', width=max(2, int(m['grueso'] * S)))
                if t: d.line([P(a[0] + ux * h0, a[1] + uz * h0), P(a[0] + ux * h1, a[1] + uz * h1)], fill={'ventana': '#6aa0d0', 'galeria': '#4070c0', 'puerta': '#c08040', 'tablas': '#8b6a4a'}.get(t, '#999'), width=4)
                s = max(s, h1)
        for e in D['escaleras']:
            for i in range(e['peldanos'] + 1):
                z = e['zAbajo'] + (e['zArriba'] - e['zAbajo']) * i / e['peldanos']
                d.line([P(e['x0'], z), P(e['x1'], z)], fill='#a86233' if planta == 'baja' else '#555', width=1)
        for m in D['muebles']:
            if m['planta'] != planta: continue
            x, z = m['en']; g = math.radians(m['giro'])
            fx, fz = math.sin(g), -math.cos(g)               # Three (sin, cos) → (x, z) con z = −Z
            d.ellipse([P(x, z)[0] - 4, P(x, z)[1] - 4, P(x, z)[0] + 4, P(x, z)[1] + 4], fill='#000')
            d.line([P(x, z), P(x + fx * .35, z + fz * .35)], fill='#d00', width=2)
            d.text((P(x, z)[0] + 5, P(x, z)[1] - 12), m['tipo'], fill='#004')
        d.text((10, 10), f'planta {planta} (fachada SE abajo; María a la izquierda)', fill='black')
        hoja.paste(im, (k * (W + 20), 0))
    hoja.save(os.path.join(RAIZ, 'ref', 'casa-prueba', 'dentro-planta.jpg'), quality=88)


if __name__ == '__main__':
    main()
