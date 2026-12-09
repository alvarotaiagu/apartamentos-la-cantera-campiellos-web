# Distancias reales desde la casa (agente Mundo) → data/distancias.json
#   python -I -X utf8 scripts/mundo-distancias.py        (desde la carpeta de la web; después de scripts/terreno.py)
#
# - Sitios: elementos de OpenStreetMap buscados por nombre y tipo en Asturias (Overpass); el elemento elegido queda en
#   «osm» de cada sitio, con su nombre tal cual. Los nombres que enseña la web son los de OSM en castellano (name:es:
#   OSM pone el asturiano en name, «Rusecu / Rioseco», «El Campu»; buscando por name salían otros pueblos).
# - Rutas en coche: OSRM (router.project-osrm.org, perfil coche), desde el origen de data/casa-huella.json.
#   Los minutos son los de OSRM (optimistas en carretera de montaña): la web debe decir «unos N min».
# - Pola de Laviana: el mismo punto en que empieza la ruta de «Cómo llegar» (SALIDA de scripts/terreno.py), para que
#   la página dé una sola cifra (la de la cinta del 3D).
# - La ruta a pie PR.AS-123 (Picu la Xamoca), si está en OSM: largo por su geometría y desnivel con el MDT05 del IGN
#   (las teselas de scripts/terreno.py en pruebas/3d-fuente/). Si no está, «ruta» va con encontrada: false.
# Respuestas guardadas en ref/raw/mundo-osm-*.json y ref/raw/mundo-osrm-*.json (no se vuelven a pedir si están).
# Overpass con espejos, reintentos con espera y User-Agent genérico, sin datos personales.
# © colaboradores de OpenStreetMap (ODbL); OSRM; MDT05 © IGN (CC BY 4.0).
import json, math, pathlib, sys, time, urllib.parse, urllib.request
import numpy as np
import tifffile
from scipy import ndimage as nd
sys.stdout.reconfigure(encoding='utf-8')

R = pathlib.Path(__file__).resolve().parent.parent
RAW = R / 'ref' / 'raw'; RAW.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'mapa-distancias-script/1.0 (uso puntual)'}
H = json.loads((R / 'data' / 'casa-huella.json').read_text(encoding='utf-8'))
LAT0, LON0 = H['origen']['lat'], H['origen']['lon']
ESPEJOS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter',
           'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
ASTURIAS = '42.85,-7.2,43.7,-4.5'
SALIDA_POLA = (43.245228, -5.564926)   # = SALIDA de scripts/terreno.py

# clave, nombre en la web, filtro de Overpass, nota
SITIOS = [
    ('rioseco', 'Rioseco', 'node["place"]["name:es"="Rioseco"]', 'capital de Sobrescobio; de aquí sube la SC-1'),
    ('pola', 'Pola de Laviana', None, 'la entrada de la ruta de «Cómo llegar» (AS-117)'),
    ('tanes', 'Embalse de Tanes', 'way["natural"="water"]["name"~"Tanes"]', 'el embalse (OSRM va a la carretera más cercana a su centro)'),
    ('soto', 'Soto de Agues', 'node["place"]["name"~"^Soto de Agues|^Soto d.Agues"]', 'de aquí sale la Ruta del Alba'),
    ('campo', 'Campo de Caso', 'node["place"]["name:es"="Campo de Caso"]', 'capital de Caso'),
    ('oviedo', 'Oviedo', 'node["place"="city"]["name"~"Oviedo"]', 'la ciudad'),
    ('gijon', 'Gijón', 'node["place"="city"]["name"~"Gij"]', 'la ciudad'),
    ('aeropuerto', 'Aeropuerto de Asturias', 'way["aeroway"="aerodrome"]["iata"="OVD"]', 'OVD'),
]


def overpass(q, nombre):
    f = RAW / nombre
    if f.exists() and f.stat().st_size > 60:
        j = json.loads(f.read_text(encoding='utf-8'))
        if 'elements' in j: return j
    for vuelta in range(3):
        for url in ESPEJOS:
            try:
                d = urllib.request.urlopen(urllib.request.Request(url, headers=UA, data=urllib.parse.urlencode({'data': q}).encode()), timeout=180).read()
                j = json.loads(d)
                if 'elements' not in j: raise IOError('sin elements')
                f.write_bytes(d); return j
            except Exception as e:
                print('  Overpass falla en', url.split('/')[2], str(e)[:80], flush=True); time.sleep(6 + 6 * vuelta)
    raise SystemExit('Overpass no responde (probar más tarde: los espejos están saturados)')


def osrm(lat, lon, nombre):
    f = RAW / f'mundo-osrm-{nombre}.json'
    if f.exists(): return json.loads(f.read_text(encoding='utf-8'))
    url = f'https://router.project-osrm.org/route/v1/driving/{LON0},{LAT0};{lon},{lat}?overview=false&alternatives=false'
    for k in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
            j = json.loads(d)
            if j.get('code') != 'Ok': raise IOError(j.get('code'))
            f.write_bytes(d); time.sleep(1.2); return j
        except Exception as e:
            print('  OSRM falla', nombre, str(e)[:80], flush=True); time.sleep(4 + 6 * k)
    raise SystemExit('OSRM no responde')


def hav(a, b):
    p1, p2 = np.radians(a[:, 0]), np.radians(b[:, 0]); dl = np.radians(b[:, 1] - a[:, 1])
    h = np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * 6371008.8 * np.arcsin(np.sqrt(h))


# ---------- 1. los sitios en OSM ----------
partes = ''.join(f'{flt}({ASTURIAS});' for _, _, flt, _ in SITIOS if flt)
osm = overpass(f'[out:json][timeout:120];({partes});out center tags;', 'mundo-osm-sitios.json')
sitios = []
for clave, nombre, flt, nota in SITIOS:
    if clave == 'pola':
        c = {'lat': SALIDA_POLA[0], 'lon': SALIDA_POLA[1]}
        poli = overpass('[out:json][timeout:60];node["place"]["name"="Pola de Laviana"](43.1,-5.7,43.35,-5.45);out tags;', 'mundo-osm-pola.json')
        e = poli['elements'][0] if poli['elements'] else {'type': 'node', 'id': 31514811, 'tags': {'name': 'Pola de Laviana'}}
    else:
        clave_tag = flt.split('[')[1:]
        cand = []
        for e in osm['elements']:
            t = e.get('tags', {}); ok = True
            for k_ in clave_tag:
                k_ = k_.rstrip(']')
                if '~' in k_:
                    kk, vv = k_.split('~', 1); vv = vv.strip('"'); import re
                    ok &= bool(re.search(vv, t.get(kk.strip('"'), '')))
                elif '=' in k_:
                    kk, vv = k_.split('=', 1); ok &= t.get(kk.strip('"')) == vv.strip('"')
                else: ok &= k_.strip('"') in t
            if ok and e['type'] == flt.split('[')[0]: cand.append(e)
        if not cand: raise SystemExit(f'No está en OSM: {nombre} ({flt})')
        # el más cercano a la casa (hay pueblos con el mismo nombre en Asturias)
        e = min(cand, key=lambda e: hav(np.array([[LAT0, LON0]]), np.array([[e.get('center', e)['lat'], e.get('center', e)['lon']]]))[0])
        c = e.get('center', e)
    j = osrm(c['lat'], c['lon'], clave)
    r = j['routes'][0]
    t = e.get('tags', {})
    sitios.append({'id': clave, 'nombre': nombre, 'km': round(r['distance'] / 1000, 1), 'minutos': round(r['duration'] / 60),
                   'lat': round(c['lat'], 6), 'lon': round(c['lon'], 6), 'nota': nota,
                   'osm': {'id': f"{e['type']}/{e['id']}", 'name': t.get('name'), 'name:es': t.get('name:es'), 'name:ast': t.get('name:ast')}})
    print(f"{nombre:28s} {r['distance'] / 1000:6.1f} km {r['duration'] / 60:5.0f} min   OSM {e['type']}/{e['id']} «{t.get('name')}»", flush=True)

# ---------- 2. la PR.AS-123 (Picu la Xamoca), si está en OSM ----------
LS, LO, LN, LE = 43.17, -5.55, 43.29, -5.38
pr = overpass(f'[out:json][timeout:90];(relation["route"~"hiking|foot"]["ref"~"PR.?AS.?123"]({LS},{LO},{LN},{LE});'
              f'relation["route"~"hiking|foot"]["name"~"Xamoca"]({LS},{LO},{LN},{LE});way["highway"]["name"~"Xamoca"]({LS},{LO},{LN},{LE}););(._;>;);out body;',
              'mundo-osm-pr-as123.json')
rels = [e for e in pr['elements'] if e['type'] == 'relation']
ruta = {'ref': 'PR.AS-123', 'nombre': 'Picu la Xamoca', 'encontrada': False,
        'nota': 'No está en OpenStreetMap como relación de ruta (consulta en ref/raw/mundo-osm-pr-as123.json): la web se queda con lo de su ficha.'}
if rels:
    rel = rels[0]
    nodos = {e['id']: (e['lat'], e['lon']) for e in pr['elements'] if e['type'] == 'node'}
    vias = {e['id']: e['nodes'] for e in pr['elements'] if e['type'] == 'way'}
    cad = []
    for m in rel['members']:
        if m['type'] != 'way' or m['ref'] not in vias: continue
        v = vias[m['ref']]
        if not cad: cad = list(v); continue
        if v[0] == cad[-1]: cad += v[1:]
        elif v[-1] == cad[-1]: cad += v[::-1][1:]
        elif v[-1] == cad[0]: cad = v + cad[1:]
        elif v[0] == cad[0]: cad = v[::-1] + cad[1:]
        else: cad += v
    pts = np.array([nodos[n] for n in cad if n in nodos])
    seg = hav(pts[:-1], pts[1:]); huecos = int((seg > 150).sum()); largo = float(seg.sum())
    tes = []
    for f in sorted((R / 'pruebas' / '3d-fuente').glob('mdt5-*.tif')):
        tt = tifffile.TiffFile(f); p = tt.pages[0]
        sx, sy = p.tags['ModelPixelScaleTag'].value[:2]; tp = p.tags['ModelTiepointTag'].value
        tes.append((p.asarray().astype(np.float32), tp[3], tp[4], sx, sy)); tt.close()

    def cota(lat, lon):
        for a, O, N, sx, sy in tes:
            fr, cc = (N - lat) / sy - .5, (lon - O) / sx - .5
            if 2 < fr < a.shape[0] - 3 and 2 < cc < a.shape[1] - 3:
                v = float(nd.map_coordinates(a, [[fr], [cc]], order=1)[0])
                if v > -100: return v
        return float('nan')

    acum = np.concatenate([[0], np.cumsum(seg)])
    dd = np.arange(0, largo, 10.0)
    la = np.interp(dd, acum, pts[:, 0]); lo = np.interp(dd, acum, pts[:, 1])
    z = np.array([cota(a, b) for a, b in zip(la, lo)])
    fuera = int(np.isnan(z).sum())
    z = nd.uniform_filter1d(np.nan_to_num(z, nan=float(np.nanmean(z))), 5)
    sube = float(np.clip(np.diff(z), 0, None).sum()); baja_ = float(np.clip(-np.diff(z), 0, None).sum())
    t = rel['tags']
    d0 = float(hav(np.array([[LAT0, LON0]]), pts[:1])[0]); d1 = float(hav(np.array([[LAT0, LON0]]), pts[-1:])[0])
    ruta = {'ref': t.get('ref') or 'PR.AS-123', 'nombre': t.get('name'), 'encontrada': True, 'osm': f"relation/{rel['id']}",
            'km': round(largo / 1000, 1), 'subida_m': round(sube / 10) * 10, 'bajada_m': round(baja_ / 10) * 10,
            'cota_min': round(float(z.min())), 'cota_max': round(float(z.max())),
            'desde_la_casa_m': round(min(d0, d1)),
            'nota': 'Largo por la geometría de OSM; desnivel con el MDT05 del IGN cada 10 m, suavizado ±25 m (aproximado: un GPS da otra cifra).'
                    + (f' La relación tiene {huecos} hueco(s) unidos en recto.' if huecos else '') + (f' {fuera} puntos fuera del MDT.' if fuera else ''),
            'otras_osm': {k: v for k, v in t.items() if k in ('distance', 'ascent', 'descent', 'operator', 'network', 'osmc:symbol', 'description', 'roundtrip')}}
print('PR.AS-123:', json.dumps(ruta, ensure_ascii=False), flush=True)

out = {
    'desde': {'nombre': 'Apartamentos La Cantera (Campiellos, Sobrescobio)', 'lat': LAT0, 'lon': LON0, 'fuente': 'data/casa-huella.json (Catastro)'},
    'fecha': time.strftime('%Y-%m-%d'),
    'fuente': 'Rutas en coche de OSRM (router.project-osrm.org) con datos de OpenStreetMap (ODbL). Los minutos son los de OSRM: en carretera de montaña, decir «unos».',
    'sitios': sitios,
    'ruta': ruta,
}
(R / 'data' / 'distancias.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
print('→ data/distancias.json')
