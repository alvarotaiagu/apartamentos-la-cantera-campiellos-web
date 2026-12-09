/* ------------------------------------------------------------------
   Apartamentos La Cantera · config.js
   Los datos del negocio, todos de sus fichas públicas (ref/DATOS-CANTERA.md).
   El HTML lleva los mismos valores como respaldo; mandan estos.
   Lo que no se sabe NO está aquí: en la página sale «por confirmar».
   ------------------------------------------------------------------ */
window.CANTERA_CONFIG = {
  ficticio: false,

  nombre: 'Apartamentos La Cantera',
  lugar: 'Campiellos · Sobrescobio',
  provincia: 'Asturias',
  direccion: 'La Cantera, 134 · 33993 Campiellos, Sobrescobio (Asturias)',
  telefono: '680 755 705',             // móvil (su web, «Contactar»)
  telefonoEnlace: '+34680755705',
  telefono2: '985 60 90 44',           // fijo
  telefono2Enlace: '+34985609044',
  email: 'info@apartamentosruraleslacantera.com',
  registro: 'AR-631-AS',               // portales; la ficha oficial no cargó: por comprobar
  llaves: 2,                           // categoría (Turismo Asturias, por el buscador)

  // Los dos dúplex: nombres de las antiguas dueñas de la casa. Qué mitad es cada uno: deducido de las fotos.
  apartamentos: [
    { id: 'maria', nombre: 'María', lado: 'izquierda' },
    { id: 'esperanza', nombre: 'Esperanza', lado: 'derecha' },
  ],
  plazasTotal: 10,                     // 10 en total, incluidas 2 supletorias (Turismo Asturias)
  plazas: 5,                           // «capacidad para 5 personas cada uno» (ruraliberica): reparto por confirmar
  dormitorios: 2,
  banos: 1,
  aseos: 1,
  anio: 1880,                          // Catastro; su web: «más de 100 años»

  entrada: '16:00',
  salida: '12:00',
  minNoches: 2,

  // Tarifas publicadas en su web («Tarifas», web de 2009): POR CONFIRMAR. IVA incluido.
  // entero: un apartamento entero; dos: «casa dos personas, incluye solo una habitación».
  precio: { entero: { alta: 90, baja: 80 }, dos: { alta: 65, baja: 60 } },
  // Temporada alta: 1 jul – 15 sep, Semana Santa, Navidades y puentes nacionales (la calcula reserva.js).

  escapadaRural: 'https://www.escapadarural.com/casa-rural/asturias/apartamentos-la-cantera/opiniones',

  // El centroide del edificio (Catastro 000104600UN08G), el mismo que data/casa-huella.json
  lat: 43.2315711,
  lon: -5.4621074,
  zonaHoraria: 'Europe/Madrid',
};
