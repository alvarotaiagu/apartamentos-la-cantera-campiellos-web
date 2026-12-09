# Apartamentos La Cantera · propuesta de web

Dos dúplex, **María y Esperanza**, en una casa de piedra de 1880 con dos galerías de madera, en **Campiellos
(Sobrescobio, Asturias)**, a unos 530 m, encima de Rioseco y su embalse. Propuesta sin publicar (`noindex`). Datos
solo de sus fichas públicas (`ref/DATOS-CANTERA.md`: su web, Escapada Rural, Catastro, OSRM); lo que falta pone
«por confirmar». Lo que hay que preguntar a la dueña y los acuerdos entre agentes: `PENDIENTES.md`.

Tres agentes: **Web** (todo menos el 3D), **Mundo** (terreno, carreteras, cielo, plan B: `MUNDO.md`) y **Casa**
(la casa en 3D desde sus fotos y «La casa por dentro»: `CASA.md`).

## Concepto: «Las galerías»

Lo que distingue a esta casa de las de al lado son sus **dos galerías acristaladas** sobre las puertas de cuadra:
las dos de seis columnas de cristal en tres pares, la derecha un 4 % más ancha (3,33 m frente a 3,20), con el paño de tablas entre ellas. Todo el sistema visual sale de ahí, dibujado con fondos CSS (sin
imágenes): paños de cristal, montantes de madera, la fila baja y el antepecho de tablas.

- **La marca** son las dos galerías apagadas; **el pie**, las dos encendidas («Las dos galerías, encendidas.»): el
  objeto se completa al final, de noche.
- **El selector María / Esperanza** es la fachada en pequeño: cada botón es su galería y se enciende al elegirlo.
  Manda en la galería de fotos, en el visor y en «La casa por dentro» (`cantera:apto`).
- **Las fotos** se colocan como paños, con el montante de madera entre ellas; **la ficha de servicios** es una
  galería: arriba los paños grandes (cifras), abajo la fila de cristales (servicios) y el antepecho.
- **Las hojas** claras llevan arriba el alero, con la tabla y las cabezas de los canecillos de su fachada.
- **El foco** es un paño con su alféizar: marco de 2 px y, debajo, la tabla gruesa (`box-shadow 0 9px 0 -2px`).

Paradas (`[data-parada]`, s de 0 a 6; `main.js` emite `cantera:recorrido`):

| s | Sección | Qué |
|---|---|---|
| 0 | `#llegada` | Portada: su casa desde la calleja, con el hórreo y la peña; el título en la columna izquierda (≤ 45 %) |
| 1 | `#como-llegar` | La AS-117 y la SC-1 que sube de Rioseco; distancias OSRM |
| 1→2 | `#casa` | La casa se levanta; cifras del Catastro (1880, 2 dúplex, 10 plazas, 188 m²) |
| 2 | `#foto` | «Así es, de verdad»: el 3D se funde en su foto de 2009, en un hueco de 640 px como mucho |
| 3 | `#apartamentos` (hoja) | Selector, «La casa por dentro» (Casa), galería por estancias y visor por nombre |
| 4 | `#entorno` | Pico La Xamoca, estaciones con horas de sol reales, a pie y en coche |
| 5 | `#servicios` (hoja de lado) y `#opiniones` | Ficha en galería, condiciones; tres citas de Escapada Rural |
| 6 | `#reservar` | De noche: contacto, mapa bajo clic y el simulador |

## Sistema visual

- **Letra**: Familjen Grotesk variable (400–700), autoalojada (`fuentes/`, `scripts/fuentes.py`). Grotesca con
  algo de oficio, sin serif; no la usa ninguna otra web del portafolio.
- **Paleta medida en sus fotos** (`scripts/paleta-medida.py`, cuartiles OKLCH de zonas de la calleja y la fachada):
  la madera de miel de sus puertas (L 0,50–0,60, C 0,06–0,07, h 57–73) → acento `oklch(.5 .07 64)`; la piedra fría
  → neutros pizarra (`--papel` #e9ebea, `--tinta` #1b222b); la peña (#5d6a72, h 235) y el cristal → `--vidrio`;
  la luz de las galerías de noche → `--luz` #f6cf86. Nada de crema ni latón: neutros fríos y una sola madera.
- **Contrastes** (`node scripts/paleta.mjs`, WCAG / APCA, paleta Miel): tinta/papel 13,38 (Lc 91), tinta-suave/papel
  6,26 (74), acento-texto/papel 6,02 (73), botón #f7f5f0 sobre acento 5,64 (79) y al pasar 7,24, claro/noche 15,13
  (96), claro-suave/noche 9,39 (67), acento-claro/noche 9,16 (65), días ocupados del calendario 4,63, foco sobre
  noche 10,81. Las paletas del mando (Prado h 140, Peña h 245) también pasan todos los pares.
- **Formas**: esquinas a 0 (madera y piedra). Iconos Phosphor duotono (`scripts/iconos.mjs`, sprite en `index.html`).
- **Quitado del kit**: GSAP, Lenis, cortina, cursor propio, letra a letra, marquesina, serif. **Añadido**: el
  selector-fachada, la ficha en galería, el alero, el foco de paño, el pie que se enciende y el gesto de deslizar.
- **Menú**: barra fija con las cinco paradas y «Ver fechas»; por debajo de 1020 px, botón y menú a pantalla completa.

## Fotos: de 2009, a 640 px, nunca ampliadas

Las únicas fotos son las de su web (640×480, algunas 680). `scripts/fotos.mjs` las sirve a su ancho y a la mitad
(AVIF/WebP/JPEG) y mide la nitidez (todas ≥ 0,58). La galería limita cada foto a su ancho; el visor también
(`--nat`); el hueco de la parada 2 mide como mucho 640 px y el 3D sigue alrededor. `og.jpg` pone la foto a su tamaño
sobre el azul de noche, sin ampliarla.

## Reservas (decisión 4)

Simulador marcado «Demostración»: dos dúplex con noches ocupadas de ejemplo; elegir María, Esperanza o «el que esté
libre»; de 1 a 10 personas (más de 5, los dos); con 1 o 2, «para dos» (una habitación) o el dúplex entero. Precios
de su web (80/90 € el dúplex, 60/65 € dos en una habitación, IVA incluido), temporada alta según su web (Semana
Santa, 1 jul a 15 sep, Navidad y puentes; Navidad y puentes, aproximados) y mínimo 2 noches. Acaba en **llamar al
680 755 705** y en **un correo ya escrito** (asunto y cuerpo con dúplex, fechas y personas). El fijo 985 60 90 44 va
como segundo teléfono. No pide ningún dato; sin WhatsApp ni Booking.

## Ficheros de Web

`index.html`, `css/estilo.css`, `css/fuentes.css`, `js/main.js`, `js/reserva.js`, `js/config.js`, legales
(`aviso-legal.html`, `privacidad.html`, `cookies.html`, `accesibilidad.html`), `404.html`, `manifest.json`,
`favicon.svg`, `img/fotos/`, `img/og.jpg`, `data/fotos.json`, `fuentes/`, `verificar.mjs` y los scripts:

| Script | Qué hace |
|---|---|
| `node scripts/fotos.mjs` | Sus fotos → AVIF/WebP/JPEG a su ancho y a la mitad (nunca amplía) + `data/fotos.json` |
| `node scripts/galeria.mjs` | Escribe la galería por estancias y la foto de la fachada en `index.html` |
| `node scripts/iconos.mjs` | Sprite de iconos Phosphor |
| `python -I -X utf8 scripts/fuentes.py` | Familjen Grotesk autoalojada |
| `python -I -X utf8 scripts/paleta-medida.py` | Mide la paleta en sus fotos |
| `node scripts/paleta.mjs` | Contrastes de las tres paletas |
| `node scripts/og.mjs` | `img/og.jpg` 1200×630 |
| `node verificar.mjs` | Pruebas (Playwright, sin WebGL, puerto 9016) |
| `node scripts/lcp.mjs` | Una medida de LCP en móvil |

## Mando de maqueta (no viaja al cliente)

Con `?revision` sale un mando: **Versión** Galerías / Sobria (sin carpintería: ni alero, ni montantes, ni ficha en
galería; una tira arriba con la parada y las horas de sol) y **Color** Miel / Prado / Peña. Se guarda en
`localStorage` (`cantera-densidad`, `cantera-paleta`) y se aplica antes de pintar. Al elegir:

```
node scripts/quitar-mando.mjs --version=galerias --paleta=miel             # copia en pruebas/sin-mando/
node scripts/quitar-mando.mjs --version=galerias --paleta=miel --aplicar   # reescribe la web
```

Borra los bloques `MANDO DE MAQUETA`; con `--version=sobria` conserva los `VERSION SOBRIA` y pone la clase en
`<html>`; con otra paleta cambia `--h` (64, 140 o 245). Comprueba que no queda rastro.

## Nivel y repetición

- Gestos táctiles: deslizar sobre una estancia pasa a la misma estancia del otro dúplex, a la misma altura; deslizar
  en el visor pasa de foto (los dos probados con eventos táctiles).
- Final del objeto: el pie con las dos galerías encendidas.
- `node scripts/repeticion.mjs ../apartamentos-la-cantera-campiellos-web` (2026-12-09): **no usa ninguna pieza del
  kit**; «Repite 0 de las dominantes (tope 2)»; en las últimas 10 webs no domina ninguna.

## Pruebas y rendimiento (2026-12-09)

- `node verificar.mjs`: **99 bien · 0 mal · 6 a la espera** de Casa (`css/dentro.css`, `js/dentro.js`) y de Mundo
  (`data/distancias.json` y la ruta PR.AS-123). Sin WebGL: el 3D no se pinta con Playwright. Que pase no quiere
  decir que «se vea bien»: nadie ha mirado la página pintada.
- `node scripts/lcp.mjs`: una carga en frío, 390×844, escala 1, sin WebGL (plan B), CPU ×4, 4G lenta (150 ms,
  1,6 Mbit/s): **LCP 1,43 s** (el nombre del título, texto), FCP 1,43 s, CLS 0,000, 16 peticiones, ~262 KB hasta
  `load` + 2,5 s. La foto de la fachada se pide al acercarse (s > 0,6) o tras `load` con el navegador ocioso; las de
  la galería, `loading="lazy"`. Con 3D (no medido) se suman Three.js y lo de Mundo y Casa.
