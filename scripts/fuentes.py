# Letras AUTOALOJADAS (SIL OFL). Baja de Google Fonts los woff2 latin y latin-ext y escribe css/fuentes.css.
#   python -I -X utf8 scripts/fuentes.py
# - Familjen Grotesk (SIL OFL 1.1, Familjen STHLM): grotesca de trazo recto, con las uniones talladas (ink traps)
#   como los ensambles de la carpintería de las galerías. Peso variable 400-700, redonda y cursiva. Ninguna web de
#   WEBS NEGOCIOS la usaba el 2026-12-09 (recuento de font-family en todos los .css/.html de la carpeta).
# Comprueba € ñ tildes ¡ ¿ « » · ² ×.
import re, time, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DEST = RAIZ / 'fuentes'
DEST.mkdir(exist_ok=True)
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
FAMILIAS = [('Familjen Grotesk', 'family=Familjen+Grotesk:ital,wght@0,400..700;1,400..700', 'familjen')]


def pedir(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


css = ['/* Letras autoalojadas (scripts/fuentes.py). SIL Open Font License 1.1: Familjen Grotesk (Familjen STHLM AB).\n   Subconjuntos latin y latin-ext de Google Fonts; peso variable 400-700, redonda y cursiva. */']
for nombre, consulta, corto in FAMILIAS:
    hoja = pedir('https://fonts.googleapis.com/css2?' + consulta + '&display=swap').decode('utf-8')
    n = 0
    for sub, bloque in re.findall(r'/\* ([a-z-]+) \*/\s*(@font-face \{.*?\})', hoja, re.S):
        if sub not in ('latin', 'latin-ext'):
            continue
        url = re.search(r'url\((https://[^)]+\.woff2)\)', bloque).group(1)
        peso = re.search(r'font-weight: ([\d ]+)', bloque).group(1).strip()
        estilo = re.search(r'font-style: (\w+)', bloque).group(1)
        rango = re.search(r'unicode-range: ([^;]+);', bloque).group(1)
        f = f'{corto}-{"cursiva-" if estilo == "italic" else ""}{sub}.woff2'
        if not (DEST / f).exists():
            (DEST / f).write_bytes(pedir(url)); time.sleep(0.4)
        css.append(f'@font-face {{ font-family: "{nombre}"; font-style: {estilo}; font-weight: {peso}; font-display: swap; src: url(../fuentes/{f}) format("woff2"); unicode-range: {rango}; }}')
        n += 1
    print(nombre, n, 'ficheros')
# reserva con proporciones parecidas (evita el salto al cargar)
css.append('@font-face { font-family: "Familjen reserva"; src: local("Arial"), local("Helvetica"); size-adjust: 97%; ascent-override: 94%; descent-override: 26%; line-gap-override: 0%; }')
(RAIZ / 'css').mkdir(exist_ok=True)
(RAIZ / 'css/fuentes.css').write_text('\n'.join(css) + '\n', encoding='utf-8')

try:
    from fontTools.ttLib import TTFont
except ImportError:
    TTFont = None
NECESARIOS = '€ñÑáéíóúüÁÉÍÓÚ¡¿«»º·×²'
for f in sorted(DEST.glob('*-latin.woff2')):
    if TTFont is None:
        print('  (sin fontTools: no se comprueban los glifos)'); break
    try:
        t = TTFont(f); cmap = t.getBestCmap()
    except Exception as e:
        print(' ', f.name, 'no se puede abrir (¿falta brotli?):', e); continue
    faltan = [c for c in NECESARIOS if ord(c) not in cmap]
    tnum = 'tnum' in {fr.FeatureTag for fr in t['GSUB'].table.FeatureList.FeatureRecord} if 'GSUB' in t else False
    print(' ', f.name, f.stat().st_size // 1024, 'KB', ('faltan: ' + ' '.join(faltan)) if faltan else 'glifos bien', '· tnum' if tnum else '· sin tnum')
print('→ css/fuentes.css, fuentes/*.woff2')
