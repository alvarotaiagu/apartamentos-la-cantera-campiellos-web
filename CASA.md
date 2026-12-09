# La casa de La Cantera en 3D (agente Casa)

## Avance

- [x] 2026-12-09 · Leído ENCARGO, DATOS, huella, fotos de fachada, memorias y el método de C'Ambrosio.
- [x] 2026-12-09 · `data/casa-foto.json` (cámara de `apartamentos-exterior2.jpg`, la de la parada 2). **Mundo ya puede usarlo.**
      Afinada después con la homografía entre las dos frontales: cámara a **7,69 m** del muro, **1,54 m** sobre el suelo del
      pie de la fachada, en u = 4,52 m; rumbo 329,6°, cabeceo 13,8°, alabeo −0,54°, fov vertical 51,3° (focal 500 px a 640).
- [x] 2026-12-09 · Lámina rectificada de la fachada SE (`ref/raw/casa-lamina-se.png`, 120 px/m; fundido de exterior2 y
      exterior1 donde casan) y medidas de huecos, galerías, alero, viga, faroles y chimeneas (`data/casa.json`).
- [x] 2026-12-09 · 604 piedras segmentadas (`data/casa-piedras.json`), texturas `img/casa/fachada-se-{1280,640}.{webp,jpg}`.
- [x] 2026-12-09 · `js/mundo/casa-modelo.js`, `js/mundo/casa.js`, `js/mundo/casa/datos.js`.
- [x] 2026-12-09 · Prueba de fidelidad por software (`ref/casa-prueba/`), frontal y escorzos SO y NE.
- [x] 2026-12-09 · «La casa por dentro»: `js/dentro.js`, `data/casa-abierta.json`, `img/dentro/`, `css/dentro.css`
      (+ `scripts/casa-dentro*` y su prueba sin navegador).

## Para Mundo y Web

- **Firma** (la del ENCARGO): `crearCasa(THREE, { alturaEn, movil, ligera }) → { grupo, mallas, poner, y0 }`.
  `grupo` va en el marco de `data/casa-huella.json` (x este, y arriba, z sur), sin girar; **`y0 = 0`**: el y = 0 del
  grupo es el suelo al pie de la fachada SE (la lámina dice que ese pie es casi llano: ≤ 8 cm de punta a punta), que es la
  cota del solar de Mundo. `poner({ obra, dibujo, noche })` como en C'Ambrosio. `alturaEn` no se usa.
- **Evento** `cantera:casa-textura` cuando llega la textura de la fachada (Mundo ya repinta con él).
- **Cámara de la parada 2** (`data/casa-foto.json`): está a **1,54 m** sobre el suelo del pie de la fachada y a 7,69 m del
  muro, en la calleja. Si el terreno del MDT queda por encima ahí (la calleja sube hacia el SO), no subáis la cámara: bajad
  el terreno en ese tramo; la foto solo casa desde ese punto. El alabeo (−0,54°) va con `rotateZ` después de `lookAt`.
- **Tejado de los vecinos** (`MEDIDAS.tejadoEnMedianeras` de `casa-modelo.js`): en la medianera SO (u = 0) el canto del
  alero está a **6,14 m** y la cumbrera a **7,82 m**; en la NE (u = 9,55) a **6,34 / 8,03 m** (la hilera sube hacia el NE).
  Cumbrera a f = −5,0 m (5 m detrás de la fachada, por la ortofoto); pendiente 30 % (deducida). Por el SO nuestro alero
  vuela 0,45 m sobre el vecino, que **es más bajo** (se ve en exterior3); por el NE el faldón acaba en la medianera y el
  del vecino debe seguirlo. Trasera y medianeras de la casa están hechas (deducidas): si los vecinos las tapan, mejor.
- **Plan B**: `planb.js` llama a `fachadaSVG(modelo())`; basta con `modelo(134, { relieveDeducido: false })` (el SVG solo
  usa la fachada SE): 116 ms y menos memoria. viewBox 545 × 435.
- **Presupuesto**: escritorio 6224 piezas / 106 528 triángulos en 13 mallas instanciadas + el tejado; móvil y `?ligera`
  1680 piezas / 41 564 triángulos (caras deducidas sin piedras en relieve, teja con menos muestras). Textura de la
  fachada 1280 px (81 KB WebP) en escritorio, 640 px (36 KB) en móvil/ligera. `casa/datos.js` 32 KB.
- **«La casa por dentro»**: el marcado que Web ya ha puesto en `index.html` (`figure#dentro.dentro[hidden]` con
  `.dentro-cabeza` › `h3.dentro-tit` + `p.dentro-aviso`, `div.dentro-lienzo[data-dentro]` › `div.dentro-rotulos`, y
  `figcaption.dentro-pie`) es justo el que lee `js/dentro.js`: no hay que cambiar nada. `css/dentro.css` ya existe (los
  404 de `verificar.mjs` se van). Escucha `cantera:apto`, lee `CANTERA.estado.apto` y usa `CANTERA.ponerApto` y
  `CANTERA.abrirFoto`; si no hay visor, baja a `#e-<apto>-<baja|matrimonio|dos-camas|bano>`.
- **Para `PENDIENTES.md`** (Web): «Qué pedir a la dueña», al final.

## Cómo está hecha

### La cámara (`scripts/casa-camara.py`, `scripts/casa-foto.py`)

- Las fotos de su web son de 2009, a 640 × 480. **`cabecera-01/02/04` son las mismas tomas que `exterior3/2/4`** (ECC 0,99;
  la EXIF «Sony 2005» es falsa): solo hay **dos frontales** (exterior1 y exterior2). `cabecera-03` sí es otra toma (nublado).
- La focal de la EXIF (35 mm eq. → 647 px) **no vale**: las fugas de los escorzos dan 492–529 px (conversor gran angular).
  Se usa 500 px.
- Vertical por la fuga de las verticales (LSD + RANSAC). La orientación del muro, por la **homografía de plano** entre
  exterior2 y exterior1 (SIFT, 325 puntos en la mampostería) descompuesta con K: guiñada +0,6° (las fugas horizontales,
  casi de frente, daban −4,8°: inservibles).
- Escala: 9,55 m del Catastro entre las dos **bajantes de cobre** de las esquinas.

### La lámina y las medidas (`scripts/casa-medidas.py` → `data/casa.json`)

- Lámina de la fachada SE a 120 px/m. Lo que no está en el plano del muro se corrige por su fondo, medido por **barrido de
  planos** con las dos frontales: mampostería, tablas y viga 0; galerías −0,32 m; ventanas −0,36; puertas −0,35; faroles
  +0,17; canto del alero +0,62. Corrección: real = c + (lámina − c)·(d − f)/d, con la cámara en c = (4,52, 1,54), d = 7,69.
- **Galerías**: las dos tienen **seis columnas de cristal** (tres pares) y la misma partición en filas; la derecha
  (Esperanza) es algo más ancha: 3,33 m frente a 3,20 (postes reales 0,97→4,17 y 5,64→8,97). `ref/DATOS-CANTERA.md`
  dice «izquierda ≈ 4 columnas»: **no es así**. Entre ellas, el paño de tablas en el plano del muro (4,23–5,53).
- **Planta baja** casi simétrica: ventana 1,06–3,35, puerta partida 3,39–4,29, puerta 5,50–6,41, ventana 6,50–8,87.
- **Alero**: el canto de la teja sube 0,20 m hacia el NE (6,14 → 6,34 m); canecillos cada 0,60 m.
- **Chimeneas**: dos que asoman en exterior2 (u 0,80 y 9,05; topes 8,08 y 8,25 m) con su fondo por la ortofoto; dos más
  atrás solo por la ortofoto (deducidas).
- Colores medidos en la lámina (madera de galería, antepecho, tablas, puertas, marcos, viga, canecillos, cristal, piedra);
  la teja, por la ortofoto.

### Piedras y modelo (`scripts/casa-piedras.py`, `js/mundo/casa-modelo.js`, `js/mundo/casa.js`)

- 604 piedras por top-hat de las llagas claras + distancia + cuencas (watershed), sin solapes. Cada una es una caja que
  asoma 2–6 cm con **su recorte de la foto** en la cara de fuera (aUV por instancia); el mortero, la foto sobre el muro.
- Galerías como carpintería (postes, montantes finos, peinazos, antepecho, cristal con la foto de los visillos); puertas
  partidas; ventanas con mainel y junquillos; viga corrida; faroles negros; placa AT, contador y placa de madera; alero
  con cada canecillo, tabica y tablazón; bajantes; tejado de teja árabe con su caballete.
- De noche se encienden las dos galerías, las dos ventanas y los **dos faroles** (una luz puntual cada uno).

## Pruebas (`python -I -X utf8 scripts/casa-prueba.py` → `ref/casa-prueba/`)

Render por software del modelo (colores lisos, sin foto) sobre cada foto; distancia de cada borde de la foto al borde del
modelo más cercano.

| Vista | Pose | Bordes: mediana / p90 | Silueta: media abs / sesgo |
|---|---|---|---|
| Frontal (exterior2) | `data/casa-foto.json` | **1,91 px / 12,6 px** | 5,8 px / +4,0 px |
| Escorzo SO (exterior3) | PnP con 151 puntos, focal 450, error 1,50 px | **0,95 px / 12,5 px** | (no vale: el cielo) |
| Escorzo NE (cabecera-03) | PnP con 67 puntos, focal 510, error 1,46 px | **0,95 px / 7,5 px** | (no vale: el cielo) |

- `superpuesta-fundido.jpg`, `superpuesta-diferencia.jpg`, `superpuesta-bordes.jpg` (frontal), `escorzo-so-*.jpg`,
  `escorzo-ne-*.jpg`, `vistas.jpg` (SO, SE, NE desde arriba, trasera), `numeros.json`. exterior6 no sirve para el escorzo
  NE (21 puntos, otro día de sol).
- El p90 alto sale de lo que el modelo no tiene: cables, la losa de la calle, la valla, las sombras.
- **Nadie lo ha visto pintado en WebGL** (ni la casa ni «La casa por dentro»): las pruebas son por software, sin luz real,
  sombras, texturas ni tono. Queda mirarlo en un navegador. `js/mundo/casa.js` sí se ha montado en Node con Three de
  verdad (13 mallas + tejado, sin errores).

## Lo deducido (y por qué)

| Qué | Cómo | Por qué |
|---|---|---|
| Trasera (cara NO) | paño ciego de mampostería con la paleta medida | ninguna foto; mejor ciego que una ventana inventada |
| Medianeras | mampostería hasta el faldón | pegadas a los vecinos |
| Pendiente del tejado | 30 % | no se ve desde ninguna foto; lo habitual en teja árabe |
| Cumbrera | f = −5,0 m | ortofoto PNOA (cambio de luz entre faldones en −5,2 ± 0,5) |
| Dos chimeneas de atrás | alto y forma supuestos | solo manchas con sombra en la ortofoto |
| Grueso del muro | 0,60 m | mampostería; mochetas medidas 0,35–0,36 |
| Fondos de galerías, huecos, faroles y alero | barrido de planos con dos fotos | ± 0,1 m |
| Qué mitad es de cada una | María SO, Esperanza NE | la puerta y la ventana de cada salón (maria5, esperanza5) |

## «La casa por dentro» (`js/dentro.js`, `data/casa-abierta.json`, `css/dentro.css`, `img/dentro/`)

- **La casa entera con los dos dúplex** en espejo, cortada como una casa de muñecas: la planta alta se levanta al bajar; el
  apartamento elegido en el selector de Web se ve con sus colores y sus rótulos, el otro se apaga hacia el papel. Tocar
  una estancia abre su foto (`CANTERA.abrirFoto`); tocar una del otro dúplex cambia de apartamento; arrastrar gira ±62°.
  Sin WebGL, `?sin-3d` o ahorro de datos: no sale. Movimiento reducido: plantas ya separadas, sin animación.
- **Real** (marcado `"real": true` con su fuente): el contorno del Catastro, las dos plantas, los huecos de la fachada SE
  (los de `data/casa.json`, con los postes de las galerías y las puertas partidas) y los **colores de cada estancia,
  medidos en sus fotos** (`scripts/casa-dentro-colores.py`, hoja de control `ref/casa-prueba/dentro-colores.jpg`; se
  suben ×1,2 porque las fotos de interior van oscuras). La piedra de los cantos es la de su fachada (`img/dentro/`).
- **Inventado** (todo lo demás, sin plano): el tabique entre los dúplex (bajo el machón de las puertas, u 4,89), cada
  escalera pegada a ese tabique y subiendo hacia el fondo (lo que enseñan maria2, maria6 y esperanza1), el aseo al fondo
  junto a ella (maria1 y esperanza1 enseñan un pasillo ahí), la cocina en L al fondo, el reparto de arriba (matrimonio
  tras la galería, baño y dos camas detrás, pasillo junto al hueco), el **ventanuco alto de atrás** del dormitorio de dos
  camas (maria7: «ventana pequeña alta»; por fuera la trasera va ciega, ver arriba) y los muebles a su tamaño.
- Respeta las fotos: techos planos con plafón, suelo de barro abajo y tarima oscura arriba, estufa de leña de hierro con su
  tubo, sofá-cama, mesa con tapete, cómoda tallada y baúl de mimbre bajo la escalera, balaustres torneados, colcha de
  rayas naranjas (María) y de patchwork con cabecero de forja (Esperanza), dos camas juntas (forja en María, madera en
  Esperanza), visillos en la fila baja de la galería. El aseo no sale en ninguna foto: su rótulo no es botón y lo dice.
- **Pruebas sin navegador**: `node --no-warnings scripts/casa-dentro-prueba.mjs && python -I -X utf8
  scripts/casa-dentro-prueba.py` monta `js/dentro.js` tal cual en Node (DOM y renderer de mentira, movimiento reducido) y
  pinta por software lo que mandaría a la GPU: `ref/casa-prueba/dentro-maria.jpg`, `dentro-esperanza.jpg`,
  `dentro-vertical.jpg`. Plano de control: `scripts/casa-dentro-planta.py` → `ref/casa-prueba/dentro-planta.jpg`.
  Escena: 170 mallas (fundidas por material), 36 960 triángulos; 7 rótulos del apartamento elegido, ninguno fuera de cuadro.
- Al llegar el croquis: cambiar las constantes de `scripts/casa-dentro.py` (o el JSON a mano) y volver a generar.
  `js/dentro.js` no cambia.

## Cuando lleguen fotos nuevas

1. `python -I -X utf8 scripts/casa-camara.py` (cámara de cada frontal; con una foto nueva:
   `scripts/casa-camara.py <foto>`) y `scripts/casa-foto.py` (cámara de la parada 2 y lámina fundida).
2. `scripts/casa-medidas.py` (medir en la lámina; los números están en el script, con su fuente) → `data/casa.json`.
3. `scripts/casa-piedras.py` → piedras, texturas y `js/mundo/casa/datos.js`.
4. `scripts/casa-prueba.py` → comparar los números con la tabla de arriba.
5. Si llega el croquis: `scripts/casa-dentro-colores.py`, `scripts/casa-dentro.py`, `scripts/casa-dentro-planta.py` y la
   prueba de «por dentro».

## Qué pedir a la dueña (para `PENDIENTES.md`, vía Web)

- **Fotos de la trasera** y del **tejado** (o dos medidas con cinta: largo de la fachada y alto del alero): dicen si la
  trasera tiene ventanas (el ventanuco del dormitorio de dos camas) y fijan pendiente y chimeneas.
- **Un croquis a mano de las dos plantas**: dónde está la escalera, el aseo de abajo y el baño. Pasa «La casa por dentro»
  de orientativa a real.
- **Confirmar qué mitad es María y cuál Esperanza** (aquí: María SO/izquierda, Esperanza NE/derecha).
- **Las fotos originales** a más de 640 px (las de su web son de 2009 a 640 × 480).
- A Web: las `cabecera-*` de su web repiten tomas de `exterior*` (no son fotos nuevas), y en `DATOS` la galería izquierda
  no tiene «≈ 4 columnas»: las dos tienen seis.
