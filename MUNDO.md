# MUNDO · el mundo 3D de La Cantera (agente Mundo)

## Avance

- 2026-12-09 · Leídos ENCARGO, DATOS, huella, memorias (índice + las obligatorias + OSM/Overpass), PLIEGO §5 y la web
  hermana (MUNDO, PENDIENTES, `terreno.py`, `mundo-*`, `js/mundo/`). Plan: partir de los ficheros de C'Ambrosio
  (UTM 30 aquí), con raíl propio, cinta AS-117 + SC-1, pueblo con acabado y hórreo.
- 2026-12-09 · **El valle** (`scripts/terreno.py`, hecho): MDT05 (WCS, 3101 × 4001, cotas 264–1642 m), PNOA en UTM 30,
  Catastro (1834 partes, 1665 edificios con su tejado de la ortofoto), agua de OSM (23 polígonos, 2,34 km² en la caja:
  Rioseco y Tanes), 6164 árboles donde la ortofoto tiene bosque. **Cota del solar 524,4 m** (media del MDT05 al pie de
  la fachada SE; esquina NE +0,07, SO −0,12). Ruta de «Cómo llegar» con OSRM desde Pola de Laviana: **12,72 km, 15
  min**; AS-117 9,48 km; SC-1 desde el km 11,07 (1,55 km); contra las vías de OSM, mediana 0,5 m y p95 1,1 m.
- 2026-12-09 · **El pueblo** (`js/mundo/pueblo.js` + `data/mundo-vecinos.json`, hecho): los vecinos a menos de 150 m
  (90 en el móvil) con acabado (piedra, revoco, revoco amarillo, madera), ventanas y puertas en los muros de fuera,
  balcones de madera; los dos adosados y la hilera con la cumbrera de la casa (13 partes); el hórreo del Catastro
  (000117300) con cuatro pegollos, muelas, trabes, caja de tablas y tejado a cuatro aguas. El solar de la casa, vacío.
- 2026-12-09 · **El raíl** (`data/mundo-rail.json`, hecho; elegido con la vista previa por software): s0 en la
  calleja al NE de la casa, a 1,7 m del suelo (como `apartamentos-exterior6`: las galerías a la derecha, el hórreo
  enfrente y el monte detrás); s1 alta desde el SSE (330 m sobre el suelo, 2,3 km); 1→2 baja en arco por el SE mientras
  la casa se levanta (s 1,06→1,94); s2 la cámara de `data/casa-foto.json`; s3 ante las puertas; s4 sobre la casa
  mirando a 163° (Rioseco y el embalse abajo); s5 en la calleja, entre la casa y el hórreo, mirando al NE (como `cabecera-01`), con la luz de la
  tarde (85 % del día); s6 de noche desde el jardín del SE.
- 2026-12-09 · **JS** adaptado (`arranque` VERSION 1, `escena`, `terreno` con el agua que refleja el cielo de la hora,
  `rail`, `cielo`, `entorno`, `sol` en Campiellos, `planb` con el horizonte de 60° a 240°, el embalse y los tejados).
- 2026-12-09 · **Distancias** (`scripts/mundo-distancias.py` → `data/distancias.json`, hecho; OSRM desde la casa).
  La PR.AS-123 no está en OSM (ni por ref ni por nombre): `ruta.encontrada = false`.
- 2026-12-09 · **Pruebas** (`scripts/mundo-prueba.mjs`, sin WebGL: 100 bien · 0 mal) y **vista previa por software**
  (`scripts/mundo-previa.py` → `ref/raw/mundo-previa/`): ver «Pruebas» abajo. Paso cerrado; queda verlo en WebGL.

## Pruebas

- `node scripts/mundo-prueba.mjs` (sin WebGL; mismos módulos que el navegador): **100 bien · 0 mal** (2026-12-09).
  Datos y ruta, raíl (fuera de la foto, a ≥ 1,5 m del suelo; nunca dentro de la casa, del Catastro ni del hórreo), la
  fachada SE sin tapar en 1,3→2,45 y en s 0, 3 y 6, el solar vacío, portada a la derecha del 45 % (fachada en x 53–97 %
  a 1440×900, 54–94 % a 1280×720; en vertical, x 16–98 %, y hasta 51 %), Rioseco y la ruta en la parada 1 (98 % de sus
  puntos en cuadro), horas de las cuatro estaciones, pesos (móvil 1,57 MB y escritorio 3,37 MB sin las texturas de Casa).
- `python -I -X utf8 scripts/mundo-previa.py` (marcha de rayos con numpy, sin navegador): hoja de contactos y
  `parada2-contra-la-foto.jpg` en `ref/raw/mundo-previa/`. Sirve para encuadres y oclusiones; no pinta luces, ventanas
  de los vecinos ni balcones, y el hórreo sale macizo hasta el suelo.
- **Lo que se ha visto en la vista previa**: s0 se parece a `exterior6` (la casa a la derecha, el hórreo enfrente, el
  monte detrás), s5 a `cabecera-01` (la fachada de escorzo, la torre amarilla del vecino, la calleja que sube y la peña).
  En s4 el embalse queda a la derecha de Rioseco, como en `exterior5`, pero con más campo (50° frente al tele de la foto)
  y sin los edificios de Rioseco (la vista previa solo pinta edificios a menos de 600 m).
- En la parada 2, la lámina de Casa proyectada sobre la línea del Catastro cae unos 30 px de 400 (≈ 0,6 m) a la izquierda
  de la foto: puede ser la vista previa (rejilla de 25 cm) o la pose; Casa lo mide con su prueba de fidelidad.
- **Nadie ha visto el mundo pintado en WebGL**: ni los sombreadores del agua y del pueblo (compilan solo en el
  navegador), ni la cinta, ni la casa que se levanta, ni la noche (las galerías encendidas son de Casa), ni el plan B.

## Para Web

- **Ganchos que usa el mundo** (ya están en `index.html`): `#mundo`, `#plan-b`, `#foto-casa .foto-hueco` (el encaje de
  la parada 2 con `setViewOffset`; `--foto-3d` en `#mundo` con la opacidad propuesta de la foto), `[data-fachada]` (la
  fachada 2D del plan B), `#hora`, `#explorar`. Contrato `cantera:*`, `window.CANTERA`, `CANTERA_CONFIG` (lat, lon).
  `arranque.js` va con `VERSION = '1'` (súbela en el `?v=` del HTML si lo lleva).
- **Portada**: el raíl la encuadra con la fachada a la derecha del 45 % (medido en `mundo-prueba.mjs` a 1600×900,
  1440×900 y 1280×720 con el acuerdo de PENDIENTES) y, en vertical, en la mitad de arriba (campo vertical 82°). Es la
  vista de `apartamentos-exterior6` (la calleja desde el NE): el hórreo cae a la izquierda, **detrás o encima del
  título**; si estorba, dímelo y la corro.
- **«Cómo llegar»**: la cinta del 3D es la ruta de OSRM desde Pola de Laviana: **12,7 km, 15 min** (las cifras que ya
  pone la web). **Ojo, Rioseco**: la página dice «2,0 km desde Rioseco»; OSRM desde la casa hasta el nodo de Rioseco de
  OSM da **1,6 km, 3 min**, y en la cinta la SC-1 sale de la AS-117 a 1,65 km de la casa. El 2,0 de DATOS sale de otro
  punto de Rioseco (43,2198 −5,4536, al sur del pueblo). **Recomiendo 1,6 km** (es lo que se ve en el 3D); decide Web.
- **Distancias** (`data/distancias.json`, OSRM desde la casa, 2026-12-09): Rioseco 1,6 km / 3 min · Pola de Laviana
  12,7 / 15 · Embalse de Tanes 8,0 / 9 · Soto de Agues 5,3 / 9 · Campo de Caso 15,1 / 16 · Oviedo 50,0 / 47 · Gijón
  60,1 / 52 · Aeropuerto de Asturias 84,2 / 68. Cada sitio lleva `id`, `nota` y `osm` (OSM pone el asturiano en `name`:
  «Rusecu / Rioseco», «El Campu»; los nombres de la web son `name:es`). Oviedo sale 50,0 km / 47 min (DATOS decía 51,7 /
  50 desde otro punto de Oviedo). **La PR.AS-123 no está en OSM**: `ruta` va con `encontrada: false` y sin `km`, así que
  `main.js` deja la línea tal cual.
- **Horas**: la tarde de la parada 5 es el 85 % del día (antes 80 %): hoy, 9 de diciembre, sol a 10,6° sobre el
  horizonte matemático (no se ha comprobado si los montes del SO lo tapan a esa hora).

## Para Casa

- **Dónde va la casa**: el grupo de `crearCasa` va en el origen del mundo, sin girar, con **y = 0 = el suelo al pie de
  la fachada SE** = la cota del solar (524,4 m, `meta.casa.cota`; la media del MDT05 a lo largo de ese pie, esquina NE
  +0,07 y SO −0,12). Es la misma y = 0 de `data/casa-foto.json` y de `data/casa.json`. Si Casa la pone en otro sitio,
  que exporte `y0` (metros sobre la cota del solar) en lo que devuelve `crearCasa` y escena lo sube.
- **El solar**: el terreno baja 0,25 m bajo la planta (con 1 m de fundido) para que el suelo no asome dentro; la ladera
  sube por detrás (MDT 524,6–527,4 m bajo la planta): el muro NO tiene que bajar hasta ahí, pero el zócalo de la
  trasera puede quedar enterrado hasta ~3 m (está bien: la casa está excavada en la ladera).
- **Lo que llama escena.js**: `crearCasa(THREE, { alturaEn, movil, ligera })` → `{ grupo, poner({ obra, dibujo, noche }),
  y0? }` y escucha `cantera:casa-textura`. **La obra ya no es siempre 1**: `obraDe(s)` de `rail.js` la deja terminada en
  la portada (s ≤ 0,6), la quita en lo alto (0,6–1,06) y la levanta de s = 1,06 a 1,94, con `dibujoDe(s)` (el dibujo a
  línea) entre 0,95 y 1,9. Con «sin movimiento» o la versión sobria, obra 1 y dibujo 0.
- **Las dos galerías encendidas en s6**: `poner({ noche })` llega con la noche de la luz de la hora (en s6 es ~1).
- **Los vecinos**: los adosados del NE (000104500, el de la torre, más alto que la casa) y del SO (000104700) los pinta
  `pueblo.js` con medianera contra la huella; no hace falta que Casa los pinte. El vuelo del alero de la casa (0,62 m) y
  el de los vecinos no se tocan en el plano del muro de medianera: si en la fachada se ve una ranura entre tejados, que
  Casa lo diga aquí.
- La vista previa por software (`scripts/mundo-previa.py`) usa `data/casa.json` (marco, planta, alero, pendiente,
  cumbrera) y la lámina `ref/raw/casa-lamina-se.png` como textura de la fachada: si cambian de nombre, avisad.

## Para PENDIENTES.md (que lo pase Web)

- **Mirar el 3D en un navegador con WebGL** (nadie lo ha visto): portada a 1440×900, 1280×720 y móvil; el agua del
  embalse (reflejo y brillo del sol), la cinta de la ruta en «Cómo llegar», la casa que se levanta entre s 1 y 2, el
  fundido con la foto, la noche con las galerías y el plan B (`?sin-3d`).
- **Rioseco 1,6 km o 2,0 km**: decidir la cifra de «Cómo llegar» (ver «Para Web»).
- **PR.AS-123**: no está en OpenStreetMap; si se quiere el largo y el desnivel, hace falta su track (Principado o la
  dueña) o subirla a OSM.
- **La sombra de la tarde**: comprobar en invierno si el sol de s5 (10–12° sobre el horizonte matemático a las 16:30)
  queda tapado por los montes del SO; si es así, adelantar la hora de s5.
- **Vecinos «deducidos»**: acabados de `data/mundo-vecinos.json` y alturas del hórreo a ojo por las fotos; con fotos
  nuevas del pueblo se afinan.
