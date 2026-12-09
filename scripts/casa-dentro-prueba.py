"""Pinta por software (sin WebGL) las escenas que vuelca scripts/casa-dentro-prueba.mjs, con la cámara de dentro.js:
ref/casa-prueba/dentro-maria.jpg, dentro-esperanza.jpg, dentro-vertical.jpg. Z-buffer por triángulo, luz de Lambert
fija, sin texturas (cada material, su color), transparencias a medias. Los rótulos, donde los pone dentro.js.
Uso: node --no-warnings scripts/casa-dentro-prueba.mjs && python -I -X utf8 scripts/casa-dentro-prueba.py"""
import json, os
import numpy as np
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LUZ = np.array([.45, .8, .55]); LUZ /= np.linalg.norm(LUZ)


def pintar(nombre):
    E = json.load(open(os.path.join(RAIZ, 'ref', 'raw', f'casa-dentro-escena-{nombre}.json'), encoding='utf-8'))
    W, H = E['ancho'], E['alto']
    V = np.array(E['vista']).reshape(4, 4).T; P = np.array(E['proy']).reshape(4, 4).T
    T = np.array(E['tris'], float).reshape(-1, 3, 3)
    hexs = [c[0] for c in E['cols']]; alfa = np.array([c[1] for c in E['cols']])
    col = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in hexs], float) / 255
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]
    hom = np.concatenate([T, np.ones((*T.shape[:2], 1))], axis=2) @ (P @ V).T
    ndc = hom[..., :3] / hom[..., 3:4]
    sx = (ndc[..., 0] + 1) / 2 * W; sy = (1 - ndc[..., 1]) / 2 * H; zz = ndc[..., 2]
    # cara hacia la cámara: la luz por las dos caras (los cortes enseñan de todo)
    cam = np.linalg.inv(V)[:3, 3]
    hacia = np.sign(np.einsum('ij,ij->i', n, cam - T.mean(axis=1))); n *= hacia[:, None]
    luz = .42 + .58 * np.clip(n @ LUZ, 0, 1)
    img = np.ones((H, W, 3)) * np.array([233, 235, 234]) / 255
    zb = np.full((H, W), np.inf)
    orden = np.argsort(alfa < 1)          # primero lo opaco
    for i in orden:
        if np.any(hom[i, :, 3] <= 0): continue
        x, y, z = sx[i], sy[i], zz[i]
        x0, x1 = int(max(0, np.floor(x.min()))), int(min(W - 1, np.ceil(x.max())))
        y0, y1 = int(max(0, np.floor(y.min()))), int(min(H - 1, np.ceil(y.max())))
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-9: continue
        a = ((y[1] - y[2]) * (X - x[2]) + (x[2] - x[1]) * (Y - y[2])) / d
        b = ((y[2] - y[0]) * (X - x[2]) + (x[0] - x[2]) * (Y - y[2])) / d
        c = 1 - a - b
        dentro = (a >= -1e-4) & (b >= -1e-4) & (c >= -1e-4)
        if not dentro.any(): continue
        zp = a * z[0] + b * z[1] + c * z[2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        ok = dentro & (zp < sub)
        rgb = col[i] * luz[i]
        if alfa[i] < 1:
            img[y0:y1 + 1, x0:x1 + 1][ok] = img[y0:y1 + 1, x0:x1 + 1][ok] * (1 - alfa[i]) + rgb * alfa[i]
        else:
            img[y0:y1 + 1, x0:x1 + 1][ok] = rgb; sub[ok] = zp[ok]
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for r in E['rotulos']:
        if r['oculto'] or not r['t']: continue
        px, py = [float(v.replace('px', '')) for v in r['t'].split('translate(')[1].split(')')[0].split(', ')]
        w = 7 * len(r['texto']) + 12
        d.rounded_rectangle([px - w / 2, py - 11, px + w / 2, py + 11], 10, fill=(27, 34, 43) if r['boton'] else (120, 120, 120))
        d.text((px - w / 2 + 6, py - 7), r['texto'], fill='white')
    im.save(os.path.join(RAIZ, 'ref', 'casa-prueba', f'dentro-{nombre}.jpg'), quality=88)
    print(nombre, len(T), 'triángulos')


if __name__ == '__main__':
    for n in ('maria', 'esperanza', 'vertical'): pintar(n)
