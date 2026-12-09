# Datos del mundo 3D de Apartamentos La Cantera: Campiellos, el embalse de Rioseco y el valle del Nalón (agente Mundo).
#
# Todo en UTM 30 (ETRS89, EPSG:25830), el marco del Catastro y de data/casa-huella.json:
#   x = este − E0, z = −(norte − N0), y = cota − COTA (metros, sin exagerar). Origen (E0, N0) = el de casa-huella.json
#   (el centroide del edificio de La Cantera 134).
#
# Fuentes (se bajan una vez; User-Agent genérico, sin datos personales):
#   - MDT05 del IGN por WCS (Elevacion4258_5; se remuestrea a la rejilla UTM 30)            → pruebas/3d-fuente/ (no se publica)
#   - Ortofoto PNOA máxima actualidad por WMS en EPSG:25830 (OI.OrthoimageCoverage)         → pruebas/3d-fuente/
#     © Instituto Geográfico Nacional, CC BY 4.0
#   - Edificios del Catastro INSPIRE (wfsBU, BuildingPart, EPSG::25830)                      → ref/raw/mundo-catastro-*.gml
#     © Dirección General del Catastro
#   - La ruta en coche de Pola de Laviana a la casa (AS-387, AS-117 y SC-1) de OSRM, con sus tramos → ref/raw/mundo-osrm-ruta-pola.json
#     y las carreteras, el agua y los pueblos de OpenStreetMap (Overpass; espejos y reintentos)    → ref/raw/mundo-osm-*.json
#     © colaboradores de OpenStreetMap (ODbL)
#
# EL VALLE SE CAMBIA AQUÍ (bloque «el valle»): la caja (X0, Y0, X1, Y1 en UTM 30), el pasillo fino (el embalse, Rioseco
# y la SC-1) y dónde empieza la ruta (SALIDA). Las paradas 0–6 están en data/mundo-rail.json (metros desde la casa) y lo
# que se sabe de los vecinos y del hórreo, en data/mundo-vecinos.json.
# Todo lo demás se calcula. Luego: subir VERSION en js/mundo/arranque.js.
#
# Uso (desde la carpeta de la web): python -I -X utf8 scripts/terreno.py [--solo-descargas]
import json, math, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request
import numpy as np
import cv2
import tifffile
from PIL import Image, ImageEnhance
from scipy import ndimage as nd
from scipy.spatial import cKDTree
Image.MAX_IMAGE_PIXELS = None
sys.stdout.reconfigure(encoding='utf-8')

R = pathlib.Path(__file__).resolve().parent.parent
FUENTE = R / 'pruebas' / '3d-fuente'
RAW = R / 'ref' / 'raw'
OUT = R / 'img' / 'terreno'
for d in (FUENTE, RAW, OUT, R / 'data'): d.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'mapa-relieve-script/1.0 (uso puntual)'}

# ---------- el valle ----------
HUELLA = json.loads((R / 'data' / 'casa-huella.json').read_text(encoding='utf-8'))
E0, N0 = HUELLA['origen']['utm30']                    # el origen del marco de la casa (x este, z sur)
LAT0, LON0 = HUELLA['origen']['lat'], HUELLA['origen']['lon']
# la caja: de Pola de Laviana (oeste) al embalse de Tanes (este), con La Xamoca al norte y las cumbres de Redes que se ven
# desde la casa al sur (≈ 20 × 15,5 km)
X0, Y0, X1, Y1 = 290000, 4780000, 310000, 4795500
# el pasillo fino (12 m; 24 en el móvil): Campiellos, la SC-1, Rioseco y el embalse. Múltiplos de 48 m (ver terreno.js)
PX0, PX1, PZ0, PZ1 = -2400, 2400, -1248, 2592
SALIDA = (43.245228, -5.564926)                      # Pola de Laviana: el punto de salida de OSRM (Calle Río Cares; ref/raw/osrm-pola-laviana.json)
VISTA_RUMBO = 149.0                                   # a donde mira la fachada de las galerías (casa-huella.json)
EX = 1.0                                              # sin exagerar: la casa y la foto van a escala real
ancho, alto = X1 - X0, Y1 - Y0
EC, NC = (X0 + X1) / 2, (Y0 + Y1) / 2


def baja(url, destino, minimo=2000, datos=None, timeout=300):
    p = destino
    if p.exists() and p.stat().st_size > minimo: return p.read_bytes()
    print('pido', p.name, flush=True)
    for intento in range(6):
        try:
            req = urllib.request.Request(url, headers=UA, data=datos)
            d = urllib.request.urlopen(req, timeout=timeout).read()
            if d.lstrip()[:1] == b'<' and (b'Exception' in d[:800] or len(d) < minimo): raise IOError(d[:200])
            break
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, IOError, ConnectionError) as e:
            print('  falla', str(e)[:120], flush=True)
            if intento == 5: raise
            time.sleep(6 + 10 * intento)
    p.write_bytes(d); print('  ', p.name, len(d) // 1024, 'KB', flush=True); time.sleep(.6)
    return d


# ---------- UTM 30 (Krüger, GRS80) ----------
_a, _f, _k0, _L0 = 6378137.0, 1 / 298.257222101, 0.9996, math.radians(-3)
_n = _f / (2 - _f); _A = _a / (1 + _n) * (1 + _n ** 2 / 4 + _n ** 4 / 64)
_al = [0, _n / 2 - 2 * _n ** 2 / 3 + 5 * _n ** 3 / 16, 13 * _n ** 2 / 48 - 3 * _n ** 3 / 5, 61 * _n ** 3 / 240]
_be = [0, _n / 2 - 2 * _n ** 2 / 3 + 37 * _n ** 3 / 96, _n ** 2 / 48 + _n ** 3 / 15, 17 * _n ** 3 / 480]
_de = [0, 2 * _n - 2 * _n ** 2 / 3 - 2 * _n ** 3, 7 * _n ** 2 / 3 - 8 * _n ** 3 / 5, 56 * _n ** 3 / 15]


def a_utm(lat, lon):
    lat = np.radians(np.asarray(lat, np.float64)); lam = np.radians(np.asarray(lon, np.float64)) - _L0
    c = 2 * np.sqrt(_n) / (1 + _n)
    t = np.sinh(np.arctanh(np.sin(lat)) - c * np.arctanh(c * np.sin(lat)))
    xi = np.arctan2(t, np.cos(lam)); eta = np.arctanh(np.sin(lam) / np.sqrt(1 + t * t))
    E = 500000 + _k0 * _A * (eta + sum(_al[j] * np.cos(2 * j * xi) * np.sinh(2 * j * eta) for j in (1, 2, 3)))
    N = _k0 * _A * (xi + sum(_al[j] * np.sin(2 * j * xi) * np.cosh(2 * j * eta) for j in (1, 2, 3)))
    return E, N


def de_utm(E, N):
    xi = np.asarray(N, np.float64) / (_k0 * _A); eta = (np.asarray(E, np.float64) - 500000) / (_k0 * _A)
    xi_ = xi - sum(_be[j] * np.sin(2 * j * xi) * np.cosh(2 * j * eta) for j in (1, 2, 3))
    eta_ = eta - sum(_be[j] * np.cos(2 * j * xi) * np.sinh(2 * j * eta) for j in (1, 2, 3))
    chi = np.arcsin(np.sin(xi_) / np.cosh(eta_))
    lat = chi + sum(_de[j] * np.sin(2 * j * chi) for j in (1, 2, 3))
    lon = _L0 + np.arctan2(np.sinh(eta_), np.cos(xi_))
    return np.degrees(lat), np.degrees(lon)


assert abs(a_utm(LAT0, LON0)[0] - E0) < .5 and abs(a_utm(LAT0, LON0)[1] - N0) < .5, 'la conversión a UTM 30 no casa con casa-huella.json'
# convergencia de meridianos en la casa (al oeste del meridiano central −3°, el norte verdadero cae al este del de la
# cuadrícula: CONV < 0). Se resta a cada acimut verdadero para pasarlo a la cuadrícula del mundo.
CONV = math.degrees(math.atan(math.tan(math.radians(LON0) - _L0) * math.sin(math.radians(LAT0))))


def loc(lat, lon):
    """lat/lon → coordenadas del mundo (x este, z sur), en metros desde el origen de la casa"""
    E, N = a_utm(lat, lon)
    return float(E - E0), float(-(N - N0))


ESPEJOS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter',
           'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']


def overpass(q, nombre, obligatorio=True):
    f = RAW / nombre
    if f.exists() and f.stat().st_size > 300: return json.loads(f.read_text(encoding='utf-8'))
    ultimo = None
    for vuelta in range(3):
        for url in ESPEJOS:
            try:
                print('pido', nombre, 'a', url.split('/')[2], flush=True)
                d = urllib.request.urlopen(urllib.request.Request(url, headers=UA, data=urllib.parse.urlencode({'data': q}).encode()), timeout=180).read()
                j = json.loads(d)
                if 'elements' not in j: raise IOError('sin elements')
                f.write_bytes(d); return j
            except Exception as e:  # 502, 504, 429, HTML en vez de JSON, tiempo agotado: el siguiente espejo
                ultimo = e; print('  falla', str(e)[:100], flush=True); time.sleep(4)
        time.sleep(20 + 20 * vuelta)
    if obligatorio: raise SystemExit(f'Overpass no responde en ningún espejo: {ultimo}')
    return None


# ---------- 1. el relieve: MDT05 en teselas (lat/lon) remuestreado a la rejilla UTM de 5 m ----------
class Raster:
    def __init__(self, f):
        t = tifffile.TiffFile(f); p = t.pages[0]
        self.a = p.asarray().astype(np.float32)
        sx, sy = p.tags['ModelPixelScaleTag'].value[:2]; tp = p.tags['ModelTiepointTag'].value
        self.O, self.N = tp[3], tp[4]; self.sx, self.sy = sx, sy
        self.E = self.O + sx * self.a.shape[1]; self.S = self.N - sy * self.a.shape[0]
        t.close()


lat_c, lon_c = de_utm(np.array([X0, X0, X1, X1]), np.array([Y0, Y1, Y0, Y1]))
LS, LN, LO, LE = lat_c.min() - .004, lat_c.max() + .004, lon_c.min() - .004, lon_c.max() + .004
PASO = 5.0
DW, DH = int(ancho / PASO) + 1, int(alto / PASO) + 1


def remuestrea():
    cache = FUENTE / f'mdt-utm30-{X0}-{Y0}-{X1}-{Y1}.npy'
    if cache.exists(): return np.load(cache)
    TES = []
    for i in range(4):
        for j in range(3):
            o = LO + (LE - LO) * i / 4 - .003; e = LO + (LE - LO) * (i + 1) / 4 + .003
            s = LS + (LN - LS) * j / 3 - .003; n = LS + (LN - LS) * (j + 1) / 3 + .003
            f = FUENTE / f'mdt5-{i}{j}.tif'
            baja('https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_5'
                 f'&SUBSET=Lat({s:.5f},{n:.5f})&SUBSET=Long({o:.5f},{e:.5f})&FORMAT=image/tiff', f, 200_000)
            TES.append(Raster(f))
    out = np.full((DH, DW), np.nan, np.float32)
    for r0 in range(0, DH, 400):
        rr = np.arange(r0, min(DH, r0 + 400))
        EE, NN = np.meshgrid(X0 + np.arange(DW) * PASO, Y1 - rr * PASO)
        la, lo = de_utm(EE, NN)
        blk = np.full(la.shape, np.nan, np.float32)
        for t in TES:
            m = np.isnan(blk) & (la > t.S + 2 * t.sy) & (la < t.N - 2 * t.sy) & (lo > t.O + 2 * t.sx) & (lo < t.E - 2 * t.sx)
            if m.any():
                fil = (t.N - la[m]) / t.sy - .5; col = (lo[m] - t.O) / t.sx - .5
                blk[m] = nd.map_coordinates(t.a, [fil, col], order=1, mode='nearest', prefilter=False)
        out[r0:r0 + len(rr)] = blk
    assert not np.isnan(out).any(), 'faltan teselas del MDT'
    np.save(cache, out)
    return out


dem = remuestrea()
dem = nd.gaussian_filter(dem, 1.0)                     # el WCS viene en metros enteros: quitar escalones
print('relieve', dem.shape, 'cotas', round(float(dem.min())), '–', round(float(dem.max())), flush=True)


def cota_utm(E, N):
    """cota del MDT (bilineal) en coordenadas UTM; admite arrays"""
    c = (np.asarray(E, np.float64) - X0) / PASO; r = (Y1 - np.asarray(N, np.float64)) / PASO
    return nd.map_coordinates(dem, [np.atleast_1d(r), np.atleast_1d(c)], order=1, mode='nearest')


def cota_xz(x, z): return cota_utm(np.asarray(x) + E0, N0 - np.asarray(z))


# ---------- 2. la ruta de «Cómo llegar»: Pola de Laviana → AS-387 → AS-117 → Rioseco → SC-1 → la casa (OSRM, con sus tramos) ----------
rj = json.loads(baja(f'https://router.project-osrm.org/route/v1/driving/{SALIDA[1]},{SALIDA[0]};{LON0},{LAT0}'
                     '?overview=full&geometries=geojson&steps=true&alternatives=false', RAW / 'mundo-osrm-ruta-pola.json', 2000, timeout=60))
r0_ = rj['routes'][0]
L_OSRM = float(r0_['distance']); MIN_OSRM = float(r0_['duration']) / 60
pts_r, ref_r = [], []
for st in r0_['legs'][0]['steps']:
    co = [(c[1], c[0]) for c in st['geometry']['coordinates']]
    if len(co) < 2: continue
    ref = (st.get('ref') or '').split(';')[0].strip()
    for k, c in enumerate(co):
        if pts_r and k == 0 and abs(pts_r[-1][0] - c[0]) < 1e-7 and abs(pts_r[-1][1] - c[1]) < 1e-7: continue
        pts_r.append(c); ref_r.append(ref)
ruta = np.array([loc(*c) for c in pts_r], np.float64)
seg = np.hypot(*np.diff(ruta, axis=0).T); km_n = np.concatenate([[0], np.cumsum(seg)])
L_RUTA = float(km_n[-1])
kk = np.arange(0, L_RUTA, 5.0)
rx = np.interp(kk, km_n, ruta[:, 0]); rz = np.interp(kk, km_n, ruta[:, 1])
ref_k = np.array(ref_r)[np.clip(np.searchsorted(km_n, kk, 'right') - 1, 0, len(ref_r) - 1)]
rcota = cota_xz(rx, rz)
en_sc1 = np.flatnonzero(ref_k == 'SC-1'); en_as117 = np.flatnonzero(ref_k == 'AS-117')
INI_SC1 = float(kk[en_sc1[0]]) if len(en_sc1) else None
LARGO_SC1 = float(kk[en_sc1[-1]] - kk[en_sc1[0]]) if len(en_sc1) else 0
LARGO_AS117 = float(kk[en_as117[-1]] - kk[en_as117[0]]) if len(en_as117) else 0
print(f'ruta OSRM: {L_RUTA / 1000:.2f} km de Pola de Laviana a la casa (OSRM dice {L_OSRM / 1000:.2f} km, {MIN_OSRM:.0f} min); '
      f'AS-117 {LARGO_AS117 / 1000:.2f} km; SC-1 desde el km {(INI_SC1 or 0) / 1000:.2f} ({LARGO_SC1 / 1000:.2f} km); cota {rcota[0]:.0f} → {rcota[-1]:.0f} m', flush=True)

# comprobación con las carreteras de OSM (Overpass): la ruta de OSRM debe ir encima de la AS-117 y de la SC-1 de OSM
osm_car = overpass(f'[out:json][timeout:120];(way["highway"]["ref"~"^(AS-117|SC-1|AS-387)$"]({LS},{LO},{LN},{LE}););out geom;',
                   'mundo-osm-carreteras.json', obligatorio=False)
DESVIO = None
if osm_car:
    P_osm = {'AS-117': [], 'SC-1': []}
    for w in osm_car['elements']:
        rf = w.get('tags', {}).get('ref', '')
        g = w.get('geometry') or []
        for a, b in zip(g[:-1], g[1:]):
            xa, za = loc(a['lat'], a['lon']); xb, zb = loc(b['lat'], b['lon'])
            n_ = max(1, int(math.hypot(xb - xa, zb - za) / 2))
            for t in np.linspace(0, 1, n_, endpoint=False):
                for k_ in P_osm:
                    if rf == k_: P_osm[k_].append((xa + (xb - xa) * t, za + (zb - za) * t))
    DESVIO = {}
    for k_, idx in (('AS-117', en_as117), ('SC-1', en_sc1)):
        if len(P_osm[k_]) and len(idx):
            d_, _ = cKDTree(np.array(P_osm[k_])).query(np.c_[rx[idx], rz[idx]])
            DESVIO[k_] = {'mediana_m': round(float(np.median(d_)), 1), 'p95_m': round(float(np.percentile(d_, 95)), 1)}
    print('la ruta de OSRM contra las vías de OSM (distancia):', DESVIO, flush=True)

# ---------- 3. el agua (OSM): los embalses de Rioseco y Tanes y el Nalón, para el brillo del agua ----------
osm_agua = overpass(f'[out:json][timeout:120];(way["natural"="water"]({LS},{LO},{LN},{LE});relation["natural"="water"]({LS},{LO},{LN},{LE});'
                    f'way["waterway"="riverbank"]({LS},{LO},{LN},{LE}););out geom;', 'mundo-osm-agua.json', obligatorio=False)
AGUA = []                                              # anillos exteriores en coordenadas del mundo
if osm_agua:
    for e in osm_agua['elements']:
        if e['type'] == 'way' and e.get('geometry'):
            AGUA.append(np.array([loc(g['lat'], g['lon']) for g in e['geometry']], np.float64))
        elif e['type'] == 'relation':
            for m in e.get('members', []):
                if m.get('role') == 'outer' and m.get('geometry'):
                    AGUA.append(np.array([loc(g['lat'], g['lon']) for g in m['geometry']], np.float64))
print('agua de OSM:', len(AGUA), 'polígonos', flush=True)
osm_p = overpass(f'[out:json][timeout:90];(node["place"~"^(town|village|hamlet)$"]({LS},{LO},{LN},{LE}););out body;', 'mundo-osm-pueblos.json', obligatorio=False)

# ---------- 4. el parche de Campiellos y el patio ----------
DET = 800                                             # lado del parche fino de Campiellos (m), centrado en el origen
DET_N = 201                                           # 4 m entre vértices
PATIO = 160                                           # lado del parche del patio (m): la ortofoto más fina
assert (PX1 - PX0) % 48 == 0 and (PZ1 - PZ0) % 48 == 0
print(f'pasillo {PX1 - PX0:.0f} × {PZ1 - PZ0:.0f} m', flush=True)


# ---------- 5. edificios del Catastro (BuildingPart) en teselas de 900 m sobre el pasillo ----------
def edificios_catastro():
    partes = {}
    for x in range(int(PX0), int(PX1), 900):
        for z in range(int(PZ0), int(PZ1), 900):
            e0, e1 = E0 + x, E0 + x + 900; n1, n0 = N0 - z, N0 - z - 900
            f = RAW / f'mundo-catastro-{int(e0)}-{int(n0)}.gml'
            xml = baja('https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=WFS&version=2.0.0&request=GetFeature'
                       f'&typenames=BU:BuildingPart&srsname=EPSG::25830&bbox={e0:.0f},{n0:.0f},{e1:.0f},{n1:.0f}', f, 250).decode('latin-1')
            if 'ExceptionReport' in xml[:600]: raise SystemExit('Catastro: ' + xml[:400])
            for m in re.finditer(r'<bu-ext2d:BuildingPart gml:id="ES\.SDGC\.BU\.([^"]+)"(.*?)</bu-ext2d:BuildingPart>', xml, re.S):
                lid, cuerpo = m.group(1), m.group(2)
                pis = re.search(r'numberOfFloorsAboveGround>(\d+)<', cuerpo)
                pl = re.search(r'<gml:posList[^>]*>([^<]+)</gml:posList>', cuerpo)
                if not pl: continue
                v = list(map(float, pl.group(1).split()))
                anillo = [(v[i] - E0, -(v[i + 1] - N0)) for i in range(0, len(v), 2)]
                partes[lid] = {'id': lid, 'pisos': int(pis.group(1)) if pis else 1, 'anillo': anillo}
    return list(partes.values())


REFCAT = HUELLA['refcat']
partes = [p for p in edificios_catastro() if not p['id'].startswith(REFCAT)]
print('edificios del Catastro (partes, sin la casa):', len(partes), flush=True)

# ---------- 6. ortofotos PNOA (WMS en UTM 30) ----------
WMS = 'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:25830&FORMAT=image/jpeg'


def orto(x0, z0, x1, z1, w, h, nombre):
    """ortofoto de un rectángulo del mundo (x este, z sur) a w × h px; fila 0 = norte"""
    f = FUENTE / nombre
    baja(f'{WMS}&BBOX={E0 + x0:.2f},{N0 - z1:.2f},{E0 + x1:.2f},{N0 - z0:.2f}&WIDTH={w}&HEIGHT={h}', f, 800)
    return np.array(Image.open(f).convert('RGB'))


def orto_teselas(x0, z0, x1, z1, mpx, nombre, lado=3000):
    W = round((x1 - x0) / mpx); H = round((z1 - z0) / mpx)
    out = np.zeros((H, W, 3), np.uint8)
    for j in range(0, H, lado):
        for i in range(0, W, lado):
            w = min(lado, W - i); h = min(lado, H - j)
            out[j:j + h, i:i + w] = orto(x0 + i * mpx, z0 + j * mpx, x0 + (i + w) * mpx, z0 + (j + h) * mpx, w, h, f'{nombre}-{x0:.0f}-{z0:.0f}-{mpx:g}-{i}-{j}.jpg')
    return out


xg0, zg0 = X0 - E0, N0 - Y1                           # la caja entera en coordenadas del mundo
OG = orto(xg0, zg0, xg0 + ancho, zg0 + alto, 4096, round(4096 * alto / ancho), 'pnoa-caja-4096.jpg')
MPX_P = 1.25
OP = orto_teselas(PX0, PZ0, PX1, PZ1, MPX_P, 'pnoa-pasillo')
MPX_D = .25
OD = orto_teselas(-DET / 2, -DET / 2, DET / 2, DET / 2, MPX_D, 'pnoa-detalle')
MPX_T = 1 / 16
OT = orto_teselas(-PATIO / 2, -PATIO / 2, PATIO / 2, PATIO / 2, MPX_T, 'pnoa-patio', 2560)
print('ortofotos', OG.shape, OP.shape, OD.shape, OT.shape, flush=True)
if '--solo-descargas' in sys.argv: raise SystemExit(0)

# ---------- 7. el solar de la casa ----------
HU = np.array(HUELLA['huella'][:-1], dtype=np.float64)       # [x, z], sin el punto repetido
CARA_SE = next(c for c in HUELLA['caras'] if abs(c['mira_grados'] - 149) < 5)
_fA, _fB = np.array(CARA_SE['de']), np.array(CARA_SE['a'])   # esquina E (NE) → esquina S (SO)
_fuera = np.array([math.sin(math.radians(149.0)), -math.cos(math.radians(149.0))])    # (x, z) hacia donde mira la fachada


def dist_poligono(X, Z, P):
    """distancia (m) de cada punto al polígono P (0 dentro)"""
    X = np.asarray(X, np.float64); Z = np.asarray(Z, np.float64)
    d = np.full(X.shape, np.inf); dentro = np.zeros(X.shape, bool)
    for i in range(len(P)):
        ax, az = P[i - 1]; bx, bz = P[i]
        vx, vz = bx - ax, bz - az; L2 = vx * vx + vz * vz or 1e-9
        t = np.clip(((X - ax) * vx + (Z - az) * vz) / L2, 0, 1)
        d = np.minimum(d, np.hypot(X - (ax + t * vx), Z - (az + t * vz)))
        cruza = ((az > Z) != (bz > Z)) & (X < (bx - ax) * (Z - az) / ((bz - az) or 1e-9) + ax)
        dentro ^= cruza
    return np.where(dentro, 0.0, d)


# y = 0 del mundo = la cota del suelo al pie de la fachada SE: la media del MDT a 1 m delante de ella, de esquina a
# esquina (la calleja sube hacia el NE). Casa pone el y = 0 de su grupo en el suelo al pie de la fachada SE: si elige
# otro punto, lo dice en CASA.md (MEDIDAS.y0) y escena.js lo resta.
_pie = np.array([_fA + (_fB - _fA) * t + _fuera for t in np.linspace(0, 1, 15)])
_cp = cota_xz(_pie[:, 0], _pie[:, 1])
COTA = round(float(_cp.mean()), 1)
PIE_SE = {'ne': round(float(_cp[0] - COTA), 2), 'so': round(float(_cp[-1] - COTA), 2)}   # cota del suelo en cada esquina, respecto a y = 0
gx_, gz_ = np.meshgrid(np.arange(HU[:, 0].min(), HU[:, 0].max(), .5), np.arange(HU[:, 1].min(), HU[:, 1].max(), .5))
dd_ = dist_poligono(gx_, gz_, HU)
_cpl = cota_xz(gx_[dd_ == 0], gz_[dd_ == 0])
print(f'cota del solar {COTA} m (al pie de la fachada SE: esquina NE {PIE_SE["ne"]:+.2f}, esquina SO {PIE_SE["so"]:+.2f}; '
      f'MDT bajo la planta {_cpl.min():.1f}–{_cpl.max():.1f})', flush=True)
SOLAR_HUNDE, SOLAR_BORDE = .25, 1.0


def allana(X, Z, Hh):
    """dentro de la planta, el suelo baja a 25 cm bajo y = 0 (nunca asoma por el suelo de la casa); fuera, el MDT tal cual
    (la calle de atrás puede quedar por encima: la casa medio enterrada por detrás, si así lo dice el MDT)"""
    d = dist_poligono(X, Z, HU)
    w = np.clip(1 - d / SOLAR_BORDE, 0, 1)
    return np.where(w > 0, np.minimum(Hh, COTA - SOLAR_HUNDE) * w + Hh * (1 - w), Hh)


# ---------- 8. las rejillas de alturas (los vértices caen justo en las esquinas de cada malla) ----------
def muestrea(x0, z0, x1, z1, nx, nz, suav):
    X, Z = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(z0, z1, nz))
    src = nd.gaussian_filter(dem, suav) if suav > .3 else dem
    c = (X + E0 - X0) / PASO; r = (Y1 - (N0 - Z)) / PASO
    return X, Z, nd.map_coordinates(src, [r, c], order=1, mode='nearest').astype(np.float64)


def guarda_alturas(nombre, Hh):
    (OUT / nombre).write_bytes(np.round(np.clip(Hh, 0, 6500) * 10).astype('<u2').tobytes())


MALLAS, REJ = [], {}
for nx in (320, 448):
    nz = round(nx * alto / ancho)
    _, _, Hg = muestrea(xg0, zg0, xg0 + ancho, zg0 + alto, nx, nz, ancho / nx / PASO / 2)
    guarda_alturas(f'alturas-{nx}x{nz}.bin', Hg); MALLAS.append([nx, nz]); REJ[('g', nx)] = (xg0, zg0, xg0 + ancho, zg0 + alto, nx, nz, Hg)
PAS = []
for paso in (24, 12):                                          # móvil, escritorio
    nx = int((PX1 - PX0) / paso) + 1; nz = int((PZ1 - PZ0) / paso) + 1
    _, _, Hp = muestrea(PX0, PZ0, PX1, PZ1, nx, nz, paso / PASO / 2.5)
    guarda_alturas(f'pasillo-alturas-{nx}x{nz}.bin', Hp); PAS.append([nx, nz]); REJ[('p', paso)] = (PX0, PZ0, PX1, PZ1, nx, nz, Hp)
Xd, Zd, Hd = muestrea(-DET / 2, -DET / 2, DET / 2, DET / 2, DET_N, DET_N, 0)
Hd = allana(Xd, Zd, Hd)
guarda_alturas('detalle-alturas.bin', Hd); REJ['d'] = (-DET / 2, -DET / 2, DET / 2, DET / 2, DET_N, DET_N, Hd)
PATIO_N = PATIO + 1                                            # 1 m entre vértices
Xt, Zt, Ht = muestrea(-PATIO / 2, -PATIO / 2, PATIO / 2, PATIO / 2, PATIO_N, PATIO_N, 0)
Ht = allana(Xt, Zt, Ht)
guarda_alturas('patio-alturas.bin', Ht); REJ['t'] = (-PATIO / 2, -PATIO / 2, PATIO / 2, PATIO / 2, PATIO_N, PATIO_N, Ht)


def bilineal(rej, x, z):
    x0, z0, x1, z1, nx, nz, Hh = rej
    fx = np.clip((np.asarray(x, np.float64) - x0) / (x1 - x0) * (nx - 1), 0, nx - 1.001)
    fz = np.clip((np.asarray(z, np.float64) - z0) / (z1 - z0) * (nz - 1), 0, nz - 1.001)
    i = fx.astype(int); j = fz.astype(int); a = fx - i; b = fz - j
    return (Hh[j, i] * (1 - a) + Hh[j, i + 1] * a) * (1 - b) + (Hh[j + 1, i] * (1 - a) + Hh[j + 1, i + 1] * a) * b


def suelo(x, z, movil=False):
    """la cota del suelo que pinta el navegador (la malla más fina que cubre el punto), como alturaEn de terreno.js"""
    x = np.atleast_1d(np.asarray(x, np.float64)); z = np.atleast_1d(np.asarray(z, np.float64))
    h = bilineal(REJ[('g', 320 if movil else 448)], x, z)
    m = (x > PX0) & (x < PX1) & (z > PZ0) & (z < PZ1)
    h[m] = bilineal(REJ[('p', 24 if movil else 12)], x[m], z[m])
    m = (np.abs(x) < DET / 2) & (np.abs(z) < DET / 2); h[m] = bilineal(REJ['d'], x[m], z[m])
    m = (np.abs(x) < PATIO / 2) & (np.abs(z) < PATIO / 2); h[m] = bilineal(REJ['t'], x[m], z[m])
    return h


# ---------- 9. los edificios: alturas, eje del tejado, color del tejado medido en la ortofoto y acabado ----------
def rect_min(P):
    P = np.asarray(P); best = None
    for g in np.radians(np.arange(0, 180, 1.0)):
        c, s_ = math.cos(g), math.sin(g)
        u = P[:, 0] * c + P[:, 1] * s_; v = -P[:, 0] * s_ + P[:, 1] * c
        a = np.ptp(u) * np.ptp(v)
        if best is None or a < best[0]: best = (a, g, np.ptp(u), np.ptp(v))
    a, g, lu, lv = best
    if lv > lu: g += math.pi / 2; lu, lv = lv, lu
    return g, lu, lv


def px_de(x0, z0, mpx):
    return lambda P: np.round((np.asarray(P) - [x0, z0]) / mpx).astype(np.int32)


def mascara(shape, P, a_px, dil_px=0):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [a_px(P)], 1)
    if dil_px > 0: m = cv2.dilate(m, np.ones((2 * dil_px + 1, 2 * dil_px + 1), np.uint8))
    if dil_px < 0: m = cv2.erode(m, np.ones((-2 * dil_px + 1, -2 * dil_px + 1), np.uint8))
    return m.astype(bool)


VEC = json.loads((R / 'data' / 'mundo-vecinos.json').read_text(encoding='utf-8'))
HORREO_ID = VEC['horreo']['catastro']
FINOS = {v['catastro']: v for v in VEC['vecinos']}
# la hilera de La Cantera: el eje de la cumbrera (rumbo 59°, casa-huella.json) y su línea (el medio entre la fachada SE y
# la trasera); los edificios de la hilera llevan el tejado en ese eje y esa línea: un tejado continuo de casa en casa
_rc = math.radians(HUELLA['rumboCumbrera_grados'])
EJE_HILERA = math.atan2(-math.cos(_rc), math.sin(_rc))         # ángulo en (x, z) del eje de la cumbrera (como E['e'])
_ca, _sa = math.cos(EJE_HILERA), math.sin(EJE_HILERA)
_vH = -HU[:, 0] * _sa + HU[:, 1] * _ca
V0_HILERA, HW_HILERA = float((_vH.min() + _vH.max()) / 2), float((_vH.max() - _vH.min()) / 2)

a_det = px_de(-DET / 2, -DET / 2, MPX_D); a_pas = px_de(PX0, PZ0, MPX_P)
EDIF, HORREOS = [], []
cuenta = {'teja': 0, 'pizarra': 0, 'chapa': 0}
for p in partes:
    P = np.array(p['anillo'][:-1] if p['anillo'][0] == p['anillo'][-1] else p['anillo'])
    if len(P) < 3: continue
    area = .5 * abs(np.dot(P[:, 0], np.roll(P[:, 1], 1)) - np.dot(P[:, 1], np.roll(P[:, 0], 1)))
    if area < 4: continue
    cx_, cz_ = P.mean(axis=0)
    if abs(cx_) < DET / 2 - 20 and abs(cz_) < DET / 2 - 20: img, apx, er = OD, a_det, 4
    else: img, apx, er = OP, a_pas, 1
    m = mascara(img.shape, P, apx, -er)
    if m.sum() < 4: m = mascara(img.shape, P, apx, 0)
    col = np.median(img[m], axis=0) if m.any() else np.array([150, 90, 70])
    r_, g_, b_ = (float(v) for v in col); lum = (r_ + g_ + b_) / 3
    if r_ > g_ + 14 and r_ > b_ + 22: tipo = 'teja'
    elif lum < 105 and max(r_, g_, b_) - min(r_, g_, b_) < 34: tipo = 'pizarra'
    else: tipo = 'chapa'
    base = float(suelo(P[:, 0], P[:, 1]).min())
    if p['id'].startswith(HORREO_ID):
        HORREOS.append({'a': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'y': round(base - COTA, 2), 'c': '#%02x%02x%02x' % tuple(int(v) for v in col),
                        'e': round(rect_min(P)[0], 4), 'id': p['id'], **{k: v for k, v in VEC['horreo'].items() if k != 'catastro'}})
        continue
    if p['pisos'] < 1: continue
    cuenta[tipo] += 1
    eje, lu, lv = rect_min(P)
    v = -(cx_ * _sa) + cz_ * _ca; u = cx_ * _ca + cz_ * _sa
    e_ = {'a': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'y': round(base - COTA - .4, 2),
          'h': round(p['pisos'] * 2.85 + .55, 2), 'c': '#%02x%02x%02x' % tuple(int(v) for v in col), 't': tipo,
          'e': round(eje, 4), 'p': {'teja': .47, 'pizarra': .58, 'chapa': .24}[tipo], 'n': p['pisos'], 'id': p['id']}
    if abs(v - V0_HILERA) < HW_HILERA + 1.5 and abs(u) < 45 and p['pisos'] >= 2:
        e_['hilera'] = 1          # en la hilera: el tejado en su eje y su línea (meta.hilera)
    fino = next((FINOS[k] for k in FINOS if p['id'].startswith(k)), None)
    if fino: e_['f'] = {k: v for k, v in fino.items() if k not in ('catastro', 'por_que')}
    EDIF.append(e_)
print('edificios', len(EDIF), cuenta, '· hórreos', len(HORREOS), '· con acabado de las fotos', sum('f' in e for e in EDIF), '· en la hilera', sum('hilera' in e for e in EDIF), flush=True)
assert HORREOS, 'no está el hórreo del Catastro (data/mundo-vecinos.json → horreo.catastro)'


# ---------- 10. las ortofotos publicadas: sin los tejados (van en 3D) ni sus sombras; y la máscara del agua ----------
def sin_tejados(img, x0, z0, mpx, extra=()):
    apx = px_de(x0, z0, mpx)
    H_, W_ = img.shape[:2]
    lum = img.mean(axis=2)
    mk = np.zeros((H_, W_), np.uint8)
    lista = [(np.array(e['a']), e['h']) for e in EDIF] + [(np.array(h['a']), 5.0) for h in HORREOS] + list(extra)
    for P, h in lista:
        if P[:, 0].max() < x0 - 20 or P[:, 0].min() > x0 + W_ * mpx + 20 or P[:, 1].max() < z0 - 20 or P[:, 1].min() > z0 + H_ * mpx + 20: continue
        q = apx(P)
        cv2.fillPoly(mk, [q], 1)
        # la sombra del vuelo (sol al sur, ~60°): hacia el norte, hasta 0,6 × la altura, solo donde está oscuro
        sm = np.zeros_like(mk)
        for d in np.arange(.5, .6 * h + .01, .5):
            cv2.fillPoly(sm, [q - [0, int(round(d / mpx))]], 1)
        mk |= (sm.astype(bool) & (lum < 80)).astype(np.uint8)
    k = max(1, int(round(1.0 / mpx)))
    mk = cv2.dilate(mk, np.ones((2 * k + 1, 2 * k + 1), np.uint8))
    return cv2.inpaint(img, mk * 255, max(3, int(round(2.0 / mpx))), cv2.INPAINT_TELEA)


CASA_PLANTA = [(HU, 9.0)]
t0 = time.time()
OPl = sin_tejados(OP, PX0, PZ0, MPX_P, CASA_PLANTA)
ODl = sin_tejados(cv2.resize(OD, (2048, 2048), interpolation=cv2.INTER_AREA), -DET / 2, -DET / 2, DET / 2048, CASA_PLANTA)
OTl = sin_tejados(cv2.resize(OT, (1024, 1024), interpolation=cv2.INTER_AREA), -PATIO / 2, -PATIO / 2, PATIO / 1024, CASA_PLANTA)
print(f'tejados borrados de las ortofotos ({time.time() - t0:.0f} s)', flush=True)


def guarda_img(a, nombre, q=52, ajusta=True):
    im = Image.fromarray(a)
    if ajusta: im = ImageEnhance.Contrast(im).enhance(1.06); im = ImageEnhance.Color(im).enhance(.96)
    im.save(OUT / (nombre + '.webp'), quality=q, method=6)
    return im.size


for lado, q in ((2048, 50), (3072, 50)):
    guarda_img(cv2.resize(OG, (lado, round(lado * alto / ancho)), interpolation=cv2.INTER_AREA), f'orto-{lado}', q)
PAS_ORTO = {}
for clave, mpx, q in (('m', 3.0, 50), ('e', 1.5, 52)):
    W_ = round((PX1 - PX0) / mpx); H_ = round((PZ1 - PZ0) / mpx)
    a = cv2.resize(OPl, (W_, H_), interpolation=cv2.INTER_AREA)
    mitad = H_ // 2
    for k, trozo in enumerate((a[:mitad], a[mitad:])):
        guarda_img(np.ascontiguousarray(trozo), f'pasillo-orto-{clave}-{k}', q)
    PAS_ORTO[clave] = [W_, H_, mitad]
guarda_img(ODl, 'detalle-orto-2048', 54); guarda_img(cv2.resize(ODl, (1024, 1024), interpolation=cv2.INTER_AREA), 'detalle-orto-1024', 54)
guarda_img(OTl, 'patio-orto-1024', 60); guarda_img(cv2.resize(OTl, (512, 512), interpolation=cv2.INTER_AREA), 'patio-orto-512', 60)

# la máscara del agua en toda la caja (1024 de ancho; blanco = agua, borde suave): el reflejo del cielo en los embalses
AG_W = 1024; AG_H = round(AG_W * alto / ancho)
agua = np.zeros((AG_H, AG_W), np.uint8)
a_ag = px_de(xg0, zg0, ancho / AG_W)
for P in AGUA:
    if len(P) >= 3: cv2.fillPoly(agua, [a_ag(P)], 255)
agua = cv2.GaussianBlur(agua, (5, 5), 1.2)
Image.fromarray(agua).save(OUT / 'agua-1024.png', optimize=True)
print('agua:', round(float((agua > 127).mean() * ancho * alto / 1e6), 2), 'km² en la caja', flush=True)

# ---------- 11. árboles: donde la ortofoto tiene bosque, a menos de 1,5 km de la casa o 400 m de la ruta ----------
celda = 5.0
nxA = int((PX1 - PX0) / celda); nzA = int((PZ1 - PZ0) / celda)
Ac = cv2.resize(OP, (nxA, nzA), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
lumA = Ac.mean(axis=2)
verdeA = (Ac[..., 1] > Ac[..., 0] * 1.03) & (Ac[..., 1] > Ac[..., 2] * .98)   # el castañar en sombra tira a azul
textura = nd.generic_filter(lumA, np.std, size=3)
bosque = verdeA & (lumA < .33) & (textura > .012)
bosque = nd.binary_opening(bosque, iterations=1)
XA, ZA = np.meshgrid(PX0 + (np.arange(nxA) + .5) * celda, PZ0 + (np.arange(nzA) + .5) * celda)
libre = np.ones_like(bosque)
apA = px_de(PX0, PZ0, celda)
mE = np.zeros(bosque.shape, np.uint8)
for e in EDIF: cv2.fillPoly(mE, [apA(np.array(e['a']))], 1)
for h in HORREOS: cv2.fillPoly(mE, [apA(np.array(h['a']))], 1)
cv2.fillPoly(mE, [apA(HU)], 1)
libre &= ~cv2.dilate(mE, np.ones((3, 3), np.uint8)).astype(bool)
# fuera del agua (la máscara está en la caja entera)
_ia = np.clip(((XA - xg0) / ancho * AG_W).astype(int), 0, AG_W - 1); _ja = np.clip(((ZA - zg0) / alto * AG_H).astype(int), 0, AG_H - 1)
libre &= agua[_ja, _ia] < 60
arbolCarretera = cKDTree(np.c_[rx, rz])
dC, _ = arbolCarretera.query(np.c_[XA.ravel(), ZA.ravel()]); dC = dC.reshape(XA.shape)
libre &= dC > 7
zona = (dC < 400) | (np.hypot(XA, ZA) < 1500)
rng = np.random.default_rng(11)
cand = np.argwhere(bosque & libre & zona)
print(f'celdas de bosque {int(bosque.sum())} · libres {int((bosque & libre).sum())} · en la zona {len(cand)}', flush=True)
arboles = []
for i, j in cand:
    if rng.random() < .5:
        x = XA[i, j] + rng.uniform(-2.2, 2.2); z = ZA[i, j] + rng.uniform(-2.2, 2.2)
        arboles.append((x, z, rng.uniform(.75, 1.3)))
arboles = np.array(arboles) if arboles else np.zeros((0, 3))
# los más cercanos a la casa primero (el móvil se queda con los primeros)
orden = np.argsort(np.hypot(arboles[:, 0], arboles[:, 1]) + rng.uniform(0, 400, len(arboles)) * (np.hypot(arboles[:, 0], arboles[:, 1]) > 300))
arboles = arboles[orden][:16000]
(OUT / 'arboles.bin').write_bytes(np.c_[np.round(arboles[:, 0] * 2), np.round(arboles[:, 1] * 2), np.round(arboles[:, 2] * 100)].astype('<i2').tobytes())
print('árboles', len(arboles), '· a menos de 300 m de la casa', int((np.hypot(arboles[:, 0], arboles[:, 1]) < 300).sum()), flush=True)

# ---------- 12. el raíl (las paradas, en data/mundo-rail.json) ----------
FOTO = R / 'data' / 'casa-foto.json'
FOTO_PROV = R / 'data' / 'casa-foto-provisional.json'
foto = json.loads((FOTO if FOTO.exists() else FOTO_PROV).read_text(encoding='utf-8'))
FOTO_FUENTE = 'data/casa-foto.json' if FOTO.exists() else 'data/casa-foto-provisional.json'
RAIL = json.loads((R / 'data' / 'mundo-rail.json').read_text(encoding='utf-8'))
CENTRO = (float(HU[:, 0].mean()), float(HU[:, 1].mean()))


def punto(q):
    if 'rumbo' in q:            # desde un centro (x, z), a d metros en horizontal hacia el rumbo dado (0 = N, 90 = E)
        r_ = math.radians(q['rumbo']); cx_, cz_ = q.get('desde', CENTRO)
        x, z = cx_ + math.sin(r_) * q['d'], cz_ - math.cos(r_) * q['d']
    else: x, z = q['xz']
    y = float(suelo(x, z)[0]) + q['sobre'] if 'sobre' in q else COTA + q['y']
    return [x, y, z]


rail = []
for q in RAIL['puntos']:
    if q.get('foto'):
        fx, fy, fz = foto['pos']; mx_, my_, mz_ = foto['mira']
        rail.append({'p': [fx, COTA + fy, fz], 'm': [mx_, COTA + my_, mz_], 'parada': 2}); continue
    p_ = punto(q)
    if 'mira_rumbo' in q:       # mira hacia un rumbo, inclinada «mira_grados» (negativo = abajo)
        r_ = math.radians(q['mira_rumbo']); e_ = math.radians(q.get('mira_grados', 0))
        m_ = [p_[0] + math.sin(r_) * 1000, p_[1] + math.tan(e_) * 1000, p_[2] - math.cos(r_) * 1000]
    else:
        mx_, my_, mz_ = q['mira']; m_ = [mx_, COTA + my_, mz_]
    rail.append({'p': p_, 'm': m_, 'parada': q.get('parada')})
for r_ in rail:
    r_['p'] = [round(float(v), 2) for v in r_['p']]; r_['m'] = [round(float(v), 2) for v in r_['m']]


# Catmull-Rom centrípeta como THREE.CatmullRomCurve3 (para comprobar el raíl que pinta el navegador)
def catmull(P, n_por=40):
    P = np.asarray(P, np.float64); L = len(P); out = []
    for k in range(L - 1):
        p0 = P[k - 1] if k > 0 else 2 * P[0] - P[1]
        p1, p2 = P[k], P[k + 1]
        p3 = P[k + 2] if k + 2 < L else 2 * P[L - 1] - P[L - 2]
        d0 = np.sum((p1 - p0) ** 2) ** .25; d1 = np.sum((p2 - p1) ** 2) ** .25; d2 = np.sum((p3 - p2) ** 2) ** .25
        if d1 < 1e-4: d1 = 1.0
        if d0 < 1e-4: d0 = d1
        if d2 < 1e-4: d2 = d1
        t1 = ((p1 - p0) / d0 - (p2 - p0) / (d0 + d1) + (p2 - p1) / d1) * d1
        t2 = ((p2 - p1) / d1 - (p3 - p1) / (d1 + d2) + (p3 - p2) / d2) * d1
        c0, c1, c2, c3 = p1, t1, -3 * p1 + 3 * p2 - 2 * t1 - t2, 2 * p1 - 2 * p2 + t1 + t2
        for t in np.linspace(0, 1, n_por, endpoint=False):
            out.append((c0 + c1 * t + c2 * t * t + c3 * t ** 3, k + t))
    out.append((P[-1], L - 1.0))
    return np.array([o[0] for o in out]), np.array([o[1] for o in out])


curva, tseg = catmull([r_['p'] for r_ in rail])
alto_sobre = curva[:, 1] - suelo(curva[:, 0], curva[:, 2])
print(f"raíl: {len(rail)} puntos; en todo el raíl, el punto más bajo va a {alto_sobre.min():.2f} m del suelo", flush=True)
if alto_sobre.min() < .9: print('  AVISO: el raíl roza el suelo (lo mide scripts/mundo-prueba.mjs)', flush=True)

# los pueblos de la ruta (nodos place de OSM a menos de 250 m)
PUEBLOS = []
if osm_p:
    for e in osm_p['elements']:
        t = e.get('tags', {})
        if 'name' not in t: continue
        x, z = loc(e['lat'], e['lon']); d, i = arbolCarretera.query([x, z])
        if d < 250: PUEBLOS.append({'nombre': t.get('name:es') or t['name'], 'osm': t['name'], 'km': round(float(kk[i]) / 1000, 2), 'cota': int(round(float(rcota[i]))), 'xz': [round(x), round(z)]})
    PUEBLOS.sort(key=lambda p: p['km'])
print('pueblos de la ruta:', ', '.join(f"{p['nombre']} (km {p['km']})" for p in PUEBLOS), flush=True)

# ---------- 13. horizonte real desde la casa (plan B): ángulo de lo más alto, por acimut y por distancia ----------
ojo = COTA + 5
ACIM = list(range(60, 242, 2))                                  # de ENE a OSO por el sur: lo que mira la fachada (149°)
BANDAS = ((25, 900), (900, 3200), (3200, 9500))
horizonte = []
for lim in BANDAS:
    fila = []
    for az in ACIM:
        a = math.radians(az - CONV)                             # acimut verdadero → cuadrícula UTM
        ds = np.arange(lim[0], lim[1], 10 if lim[0] < 900 else 25)
        x = math.sin(a) * ds; z = -math.cos(a) * ds
        ok = (x + E0 > X0) & (x + E0 < X1) & (N0 - z > Y0) & (N0 - z < Y1)
        ang = np.degrees(np.arctan2(cota_xz(x[ok], z[ok]) - ojo, ds[ok])) if ok.any() else np.array([-30.0])
        fila.append(round(float(ang.max()), 2))
    horizonte.append(fila)


def visto(x, z):
    """acimut verdadero (°), ángulo bajo/sobre el horizonte y distancia desde la casa de un punto del mundo"""
    d_ = math.hypot(x, z); az_ = (math.degrees(math.atan2(x, -z)) + CONV + 360) % 360
    return {'acimut': round(az_, 1), 'angulo': round(math.degrees(math.atan2(float(cota_xz(x, z)[0]) - ojo, d_)), 2), 'd': round(d_)}


# el agua y los tejados de abajo, vistos desde la casa (el plan B los dibuja): por acimut, el ángulo de arriba y de abajo
# del agua visible (primer tramo de agua que encuentra el rayo, sin que lo tape el relieve)
AGUA_V = []
for az in ACIM:
    a = math.radians(az - CONV); ds = np.arange(60, 3500, 8.0)
    x = math.sin(a) * ds; z = -math.cos(a) * ds
    ang = np.degrees(np.arctan2(cota_xz(x, z) - ojo, ds))
    visible = ang >= np.maximum.accumulate(np.r_[-90, ang[:-1]]) - .05
    ia = np.clip(((x - xg0) / ancho * AG_W).astype(int), 0, AG_W - 1); ja = np.clip(((z - zg0) / alto * AG_H).astype(int), 0, AG_H - 1)
    w = (agua[ja, ia] > 127) & visible
    AGUA_V.append([round(float(ang[w].max()), 2), round(float(ang[w].min()), 2)] if w.sum() >= 2 else None)
TEJADOS_V = []
for e in EDIF:
    P = np.array(e['a']); c0 = P.mean(0); d0 = float(np.hypot(*c0))
    if d0 < 22 or d0 > 450: continue
    azs = (np.degrees(np.arctan2(P[:, 0], -P[:, 1])) + CONV + 360) % 360
    if azs.min() < ACIM[0] or azs.max() > ACIM[-1] or azs.max() - azs.min() > 40: continue
    top = e['y'] + COTA + e['h'] + 1.5; bas = e['y'] + COTA + .4
    TEJADOS_V.append([round(float(azs.min()), 2), round(float(azs.max()), 2), round(math.degrees(math.atan2(top - ojo, d0)), 2), round(math.degrees(math.atan2(bas - ojo, d0)), 2), e['c'], round(d0)])
TEJADOS_V.sort(key=lambda t: -t[5])
MARCAS = {}
for e in (osm_p or {'elements': []})['elements']:
    if 'Rioseco' in e.get('tags', {}).get('name', ''): MARCAS['rioseco'] = {'nombre': 'Rioseco', **visto(*loc(e['lat'], e['lon']))}
_cerca_agua = [P for P in AGUA if len(P) > 3 and np.hypot(*P.mean(0)) < 2500]
if _cerca_agua:
    big = max(_cerca_agua, key=lambda P: abs(np.dot(P[:-1, 0], P[1:, 1]) - np.dot(P[1:, 0], P[:-1, 1])))
    MARCAS['embalse'] = {'nombre': 'Embalse de Rioseco', **visto(*big.mean(0))}
print('vistos desde la casa:', MARCAS, flush=True)

# ---------- 14. salida ----------
uv = lambda x, z: [round(float((x + E0 - X0) / ancho), 4), round(float((Y1 - (N0 - z)) / alto), 4)]
# la cinta de «Cómo llegar»: cada 10 m (cada 5 m en la SC-1), con el tramo de cada punto (0 = Pola y la AS-387,
# 1 = AS-117, 2 = la SC-1 y la calleja hasta la casa)
cls = np.where(ref_k == 'AS-117', 1, np.where(kk >= (INI_SC1 if INI_SC1 is not None else 1e18), 2, 0))
paso_c = np.where(cls == 2, 1, 2)
sel = [0]
for i in range(1, len(kk)):
    if i - sel[-1] >= paso_c[i] or cls[i] != cls[sel[-1]]: sel.append(i)
if sel[-1] != len(kk) - 1: sel.append(len(kk) - 1)
meta = {
    'caja': {'utm30': [X0, Y0, X1, Y1], 's': round(float(lat_c.min()), 5), 'n': round(float(lat_c.max()), 5), 'o': round(float(lon_c.min()), 5), 'e': round(float(lon_c.max()), 5)},
    'ancho': ancho, 'alto': alto, 'mallas': MALLAS, 'exageracion': EX, 'min': round(float(dem.min()), 1), 'max': round(float(dem.max()), 1),
    'casa': {'xz': [round(E0 - EC, 2), round(NC - N0, 2)], 'cota': COTA, 'latlon': [LAT0, LON0], 'utm30': [E0, N0], 'centro': [round(CENTRO[0], 2), round(CENTRO[1], 2)],
             'huella': [[round(float(x), 3), round(float(z), 3)] for x, z in HU], 'pieSE': PIE_SE, 'solar': {'hunde': SOLAR_HUNDE, 'borde': SOLAR_BORDE}, 'convergencia': round(CONV, 3), 'mira': 149.0},
    'pasillo': {'x0': PX0, 'z0': PZ0, 'x1': PX1, 'z1': PZ1, 'mallas': PAS, 'orto': PAS_ORTO},
    'detalle': {'lado': DET, 'n': DET_N}, 'patio': {'lado': PATIO, 'n': PATIO_N},
    'agua': {'archivo': 'agua-1024.png', 'caja': [round(xg0, 1), round(zg0, 1), round(xg0 + ancho, 1), round(zg0 + alto, 1)]},
    'rail': rail, 'foto': {'fuente': FOTO_FUENTE, **foto},
    'ruta': {'km': round(L_RUTA / 1000, 2), 'kmOSRM': round(L_OSRM / 1000, 2), 'minutos': round(MIN_OSRM), 'desde': 'Pola de Laviana',
             'kmAS117': round(LARGO_AS117 / 1000, 2), 'kmSC1': round(LARGO_SC1 / 1000, 2), 'cotas': [int(round(rcota[0])), int(round(COTA))],
             'pueblos': PUEBLOS, 'desvioOSM': DESVIO, 'fuente': 'OSRM (router.project-osrm.org) sobre OpenStreetMap; comprobada contra las vías AS-117 y SC-1 de OSM'},
    'edificios': EDIF, 'horreos': HORREOS, 'hilera': {'e': round(EJE_HILERA, 5), 'v0': round(V0_HILERA, 3), 'hw': round(HW_HILERA, 3)},
    'arboles': {'n': int(len(arboles)), 'archivo': 'arboles.bin', 'formato': 'Int16 LE: x·2, z·2, escala·100'},
    'carretera': [[round(float(rx[i]), 1), round(float(rz[i]), 1), int(cls[i])] for i in sel],
    'vista': {'rumbo': VISTA_RUMBO},
    'horizonte': {'acimut': ACIM, 'bandas': horizonte, 'desde': 'la casa, a 5 m sobre el solar', 'marcas': MARCAS, 'agua': AGUA_V,
                  'tejados': TEJADOS_V, 'tejados_formato': '[acimut desde, acimut hasta, ángulo del caballete, ángulo de la base, color, distancia m], de lejos a cerca'},
    'ruta_uv': [uv(x, z) for x, z in zip(rx[::20], rz[::20])],
    'fuente': 'MDT05 y ortofoto PNOA © Instituto Geográfico Nacional (CC BY 4.0) · edificios © Dirección General del Catastro · carreteras y agua © colaboradores de OpenStreetMap (ODbL), ruta de OSRM',
}
(OUT / 'terreno.json').write_text(json.dumps(meta, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
(OUT / 'horizonte.json').write_text(json.dumps({'horizonte': meta['horizonte'], 'ruta_uv': meta['ruta_uv'], 'casa_uv': uv(0, 0), 'fuente': meta['fuente']}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
validos = {f'alturas-{a}x{b}.bin' for a, b in MALLAS} | {f'pasillo-alturas-{a}x{b}.bin' for a, b in PAS}
viejos = [f for f in OUT.iterdir() if f.name.startswith(('alturas-', 'pasillo-alturas-')) and f.name not in validos]
viejos += [OUT / n for n in ('orto-2048.jpg', 'orto-4096.jpg', 'orto-4096.webp', 'detalle-orto-2048.jpg') if (OUT / n).exists()]
for f in viejos: f.unlink()
print('cota casa', COTA, '· raíl', len(rail), 'puntos · edificios', len(EDIF), '· árboles', len(arboles))
tot = 0
for p in sorted(OUT.iterdir()):
    tot += p.stat().st_size; print(f'{p.name:30} {p.stat().st_size // 1024:6} KB')
print(f'total img/terreno: {tot / 1048576:.1f} MB')
