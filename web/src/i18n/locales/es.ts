import type { Messages } from "@/i18n/locales/en";

/** Spanish that reads naturally across Latin America and Spain. */
export const es: Messages = {
  language: "Idioma",
  loading: "Cargando datos…",
  noData: "Sin datos",
  close: "Cerrar",
  reload: "Recargar",
  range: (from, to) => `${from} a ${to}`,
  ofHundred: (score) => `${score} de 100`,
  cityMean: "Media de la ciudad",
  wholeView: "Área visible en el mapa",
  sampleWarning: "Datos de ejemplo, no son mediciones reales",
  sampleIncluded: "Incluye datos de ejemplo",

  errors: {
    city: "No se pudieron cargar los datos de la ciudad. Revisa tu conexión y recarga la página.",
    map: "No se pudo cargar una parte del mapa.",
    stats: "No se pudieron calcular las estadísticas. Recarga la página.",
    file: "No se pudo crear el archivo.",
    language: "No se pudo cargar el idioma. Revisa tu conexión e inténtalo de nuevo.",
  },

  city: "Ciudad",
  tagline: "Árboles urbanos y calor",
  analytics: "Análisis",
  showAnalytics: "Mostrar análisis",
  hideAnalytics: "Ocultar análisis",
  panelsLabel: "Paneles",
  panels: { layers: "Capas", heat: "Calor", priorities: "Prioridades", compare: "Comparar", climate: "Clima" },
  noClimate: "Esta ciudad aún no tiene historial climático.",
  nothingToShow: "No hay nada que mostrar hasta que carguen los datos de la ciudad.",

  kpi: {
    canopy_cover_pct: "Cobertura",
    uhi_anomaly_delta_t: "Calor vs. media",
    priority_planting_score: "Prioridad",
    averageOf: (count, total) => `, media de ${total} ${count === 1 ? "hexágono" : "hexágonos"}`,
  },

  metrics: {
    street_arborization_pct: "Frentes de manzana con árboles",
    canopy_cover_pct: "Cobertura arbórea",
    ndvi_mean: "NDVI medio",
    uhi_anomaly_delta_t: "Respecto a la media",
    lst_celsius: "Temp. de la superficie",
    priority_planting_score: "Prioridad de plantación",
  },

  layers: {
    arborization: { label: "Arbolado de las calles", description: "Frentes de manzana con al menos un árbol" },
    canopy: { label: "Cobertura arbórea", description: "Terreno con vegetación verde y densa (NDVI)" },
    heat: { label: "Isla de calor", description: "Temperatura de la superficie comparada con la media de la ciudad" },
    bivariate: { label: "Cobertura y calor", description: "Ambas medidas, en tercios del área habitada" },
    priority: { label: "Prioridad de plantación", description: "Los lugares calurosos, poblados y con pocos árboles puntúan más" },
    trees: { label: "Árboles mapeados", description: "Árboles individuales registrados en OpenStreetMap" },
  },

  map: {
    title: "Mapa",
    zoomIn: "Acercar",
    zoomOut: "Alejar",
    toggleAttribution: "Mostrar u ocultar los créditos",
    layers: "Capas del mapa",
    filters: "Filtros del mapa",
    stopFiltering: (place) => `Dejar de filtrar por ${place}`,
    unavailable: "No disponible para esta ciudad",
    hide: "Ocultar",
    alsoShow: "Mostrar también",
    hideLayer: (layer) => `Ocultar ${layer}`,
    alsoShowLayer: (layer) => `Mostrar también ${layer}`,
    opacity: "Opacidad",
    layerOpacity: (layer) => `Opacidad de ${layer}`,
    treeDot: "Cada punto es un árbol",
    treesAtStreetLevel: "Visibles a nivel de calle",
    zoomInForTrees: "Acerca el mapa a nivel de calle para verlos",
  },

  legend: {
    title: "Leyenda",
    heatLow: "−6 °C o menos",
    heatHigh: "+6 °C o más",
    leftOut: (value) => `Las barras no incluyen los muchos hexágonos con valor ${value}.`,
    noData: "Solo contorno: sin datos suficientes",
    up: "Hacia arriba:",
    hotter: "más calor",
    right: "Hacia la derecha:",
    leafier: "más árboles",
    shares: "Proporción de los hexágonos incluidos en las estadísticas",
    hotBare: "Cálido, sin verde",
    coolLeafy: "Fresco, verde",
    hotLeafy: "Cálido, verde",
  },

  heat: {
    title: "Cobertura arbórea y temperatura de la superficie",
    area: "Área",
    compare: "Comparar",
    tooFew: (total) => `Solo hay ${total} hexágonos aquí, muy pocos para que las cifras de abajo indiquen un patrón.`,
    noLink: "Cobertura y temperatura de la superficie no muestran una relación clara aquí.",
    strength: { strong: "fuerte", moderate: "moderada", weak: "débil" },
    cooler: (strength, degrees) =>
      `Relación ${strength}: 10 puntos más de cobertura, superficie ${degrees}\u00a0°C más fresca.`,
    hotter: (strength, degrees) =>
      `Relación ${strength}: 10 puntos más de cobertura, superficie ${degrees}\u00a0°C más caliente.`,
    noStats: (minimum) =>
      `Hay muy pocos hexágonos con datos aquí. Una correlación necesita al menos ${minimum}: cambia el zoom o elige otra área.`,
    howToSelect: "Dibuja en el gráfico o toca hexágonos en el mapa para seleccionarlos.",
    selection: (count, total) => `${total} ${count === 1 ? "hexágono seleccionado" : "hexágonos seleccionados"}`,
    selectionPlotted: (count, total, plotted) =>
      `${total} ${count === 1 ? "hexágono seleccionado" : "hexágonos seleccionados"}, ${plotted} en el gráfico`,
    clear: "Borrar",
    clearSelection: "Borrar la selección",
    caveat:
      "Cada punto es un hexágono, con el mismo color que en el mapa. Los hexágonos vecinos se parecen entre sí, así que esto describe un patrón. No demuestra que los árboles sean la única causa.",
    hexagons: "Hexágonos",
    all: "Todos",
    selected: "Selección",
    coefficients: {
      pearson: "Correlación de Pearson: cuánto se acercan los puntos a una recta, de −1 a 1",
      spearman: "Correlación de Spearman: lo mismo para el orden de los valores, así que los extremos pesan menos",
      r2: "Parte de las diferencias de temperatura que explica la recta",
    },
    yAxis: "Superficie vs. media (°C)",
    selectPoints: "Seleccionar puntos",
    box: "Caja",
    lasso: "Lazo",
    selectWithBox: "Seleccionar puntos con una caja",
    selectWithLasso: "Seleccionar puntos con un lazo",
    chartLabel:
      "Gráfico de dispersión de la cobertura arbórea y la temperatura de la superficie, con un punto por hexágono. La tabla de arriba muestra sus estadísticas.",
  },

  download: {
    all: (count, total) => (count === 1 ? `Descargar ${total} hexágono con todas las métricas` : `Descargar los ${total} hexágonos con todas las métricas`),
    selected: (count, total) =>
      count === 1
        ? `Descargar ${total} hexágono seleccionado con todas las métricas`
        : `Descargar los ${total} hexágonos seleccionados con todas las métricas`,
  },

  priorities: {
    label: "Prioridades de plantación",
    title: "Dónde plantar importa más",
    intro: (length) =>
      `Los ${length} primeros por prioridad: lugares calurosos, poblados y con poca cobertura arbórea. La puntuación de un barrio es la media de sus hexágonos.`,
    rankBy: "Clasificar por",
    neighborhoods: "Barrios",
    hexagons: "Hexágonos",
    none: "Esta ciudad aún no tiene puntuaciones de prioridad.",
    canopy: (percent) => `${percent} de cobertura`,
    hexagonCount: (count, total) => `${total} ${count === 1 ? "hexágono" : "hexágonos"}`,
    residents: (total) => `${total} hab.`,
    density: (total) => `${total} hab./km²`,
    compare: (place) => `Comparar ${place}`,
  },

  compare: {
    label: "Comparar barrios",
    title: "Compara dos barrios",
    neighborhood: (letter) => `Barrio ${letter}`,
    choose: "Elige un barrio",
    rows: {
      canopy_cover_pct: "Cobertura arbórea",
      uhi_anomaly_delta_t: "Temperatura de la superficie vs. media de la ciudad",
      street_arborization_pct: "Frentes de manzana con árboles",
      priority_planting_score: "Prioridad de plantación",
      population: "Habitantes",
      cell_count: "Hexágonos",
    },
    gap: (target) => `Puntos que faltan para el ${target}% con árboles`,
    asHot: (a, b, canopy) => `La superficie en ${a} está tan caliente como en ${b}, con ${canopy}.`,
    hotter: (a, b, degrees, canopy) => `La superficie en ${a} está ${degrees}\u00a0°C más caliente que en ${b}, con ${canopy}.`,
    cooler: (a, b, degrees, canopy) => `La superficie en ${a} está ${degrees}\u00a0°C más fresca que en ${b}, con ${canopy}.`,
    sameCanopy: "casi la misma cobertura arbórea",
    moreCanopy: (count, points) => `${points} ${count === 1 ? "punto" : "puntos"} más de cobertura arbórea`,
    lessCanopy: (count, points) => `${points} ${count === 1 ? "punto" : "puntos"} menos de cobertura arbórea`,
    suggest: "Elige dos arriba o fíjalos desde la lista de prioridades. O empieza con una de estas parejas:",
    suggestNone: "Elige dos arriba o fíjalos desde la lista de prioridades.",
    priorityAndCanopy: "Mayor prioridad y mayor cobertura",
    hottestAndCoolest: "Superficie más caliente y más fresca",
    pair: (a, b) => `${a} y ${b}`,
    limits:
      "Los límites de los barrios son aproximados: cada hexágono pertenece al lugar con nombre más cercano, salvo que el censo indique el barrio.",
  },

  climate: {
    label: "Clima por estación",
    title: "El clima a lo largo del año",
    finding: (dry, rainy) => `Con la humedad, las tardes se sienten ${dry} en la estación seca y ${rainy} en la lluviosa.`,
    warmer: (degrees) => `${degrees}\u00a0°C más calurosas`,
    cooler: (degrees) => `${degrees}\u00a0°C más frescas`,
    alsoWarmer: (degrees) => `${degrees}\u00a0°C más calurosas`,
    alsoCooler: (degrees) => `${degrees}\u00a0°C más frescas`,
    highs: (dryAir, dryFeels, rainyAir, rainyFeels) =>
      `En la estación seca, la máxima media es de ${dryAir}\u00a0°C, con sensación de ${dryFeels}\u00a0°C. En la lluviosa, es de ${rainyAir}\u00a0°C, con sensación de ${rainyFeels}\u00a0°C.`,
    chartLabel: "Máxima diaria, sensación térmica máxima y lluvia, mes a mes. La tabla de abajo tiene los valores.",
    rainyKey: "Estación lluviosa: meses con más de una doceava parte de la lluvia del año",
    showTable: "Mostrar como tabla",
    month: "Mes",
    columns: {
      heat_index_max_c: "Sensación, máxima diaria",
      temperature_max_c: "Aire, máxima diaria",
      humidity_pct: "Humedad",
      wind_speed_ms: "Viento",
      rainfall_mm: "Lluvia",
    },
    feelsLike: "Sensación",
    air: "Aire",
    temperatureAxis: "Máxima diaria a la sombra (°C)",
    rainfallAxis: "Lluvia (mm al mes)",
    rainyMonth: (month) => `${month}, estación lluviosa`,
    dryMonth: (month) => `${month}, estación seca`,
  },

  methodology: {
    title: "Metodología y fuentes de datos",
    temperature: {
      title: "La temperatura de la superficie no es la del aire",
      body: "Una estación meteorológica mide el **aire**, a la sombra, a cerca de 1,5\u00a0m del suelo. El satélite mide la **superficie** que ve: techos, asfalto, suelo y copas de árboles. Al sol, las superficies expuestas se calientan mucho más que el aire, así que una cifra no sustituye a la otra.",
      example: (city, ground, air) =>
        `En ${city}, la superficie de los hexágonos más construidos tenía una media de **${ground}\u00a0°C** al paso del satélite, a media mañana. La máxima diaria del aire, que se alcanza por la tarde, tiene una media de **${air}\u00a0°C** a lo largo del año.`,
      layer:
        "La capa de calor muestra cuánto se aparta cada hexágono de la media de todo el territorio del municipio, incluidos bosques y zonas rurales. Proviene de mañanas sin nubes en la estación seca y no dice nada sobre las noches.",
    },
    hexagons: {
      title: "Por qué hexágonos",
      body: (sizes) =>
        `Los sectores censales, los píxeles de satélite y los árboles mapeados tienen formas y tamaños distintos. Todo se reúne en una sola cuadrícula, la **H3** de Uber, para poder compararlo. Al acercar el mapa, los hexágonos se hacen más pequeños: ${sizes}.`,
      size: (area, level) => `cerca de ${area}\u00a0km² en el nivel ${level}`,
      satellite: "Los valores de satélite son la media de los píxeles en tierra firme dentro del hexágono.",
      census:
        "Los recuentos del censo se reparten por área: un hexágono que cubre un tercio de un sector recibe un tercio de sus habitantes y de sus frentes de manzana.",
      trees: "Cada árbol mapeado se cuenta en el hexágono en el que está.",
      empty: "Los hexágonos con muy poca tierra o muy pocos frentes de manzana quedan vacíos, en lugar de mostrar una cifra poco fiable.",
    },
    priority: {
      title: "Prioridad de plantación",
      body: "La puntuación es alta donde la superficie está caliente, vive mucha gente y hay poca cobertura arbórea que la proteja:",
      formula: "calor por encima de la media de la ciudad × habitantes por km² × parte del terreno sin cobertura arbórea",
      scale:
        "El hexágono más alto de cada tamaño recibe 100 y los demás se calculan en proporción a él. Los hexágonos más frescos que la media reciben 0.",
      example: (place, heat, density, bare) =>
        `El hexágono con la puntuación más alta aquí está en **${place}**: ${heat} × ${density} habitantes por km² × ${bare}% sin cobertura arbórea.`,
      limits:
        "La puntuación no tiene en cuenta si hay espacio para plantar, de quién es el terreno ni qué hay bajo la acera. Úsala para decidir dónde mirar primero.",
    },
    care: {
      title: "Cómo leer las cifras con cuidado",
      cities:
        "**Entre ciudades:** el calor es relativo a la media de cada ciudad, y la prioridad, a su hexágono más alto. Ninguno de los dos dice qué ciudad es más calurosa o necesita más árboles. Las imágenes de satélite también pueden ser de meses distintos.",
      correlation:
        "**Correlación:** una relación fuerte entre la cobertura arbórea y una superficie más fresca no demuestra que los árboles sean la única causa. Las zonas construidas tienen menos árboles y también más asfalto.",
      canopy:
        "**Cobertura arbórea** es cualquier vegetación verde y densa. Puede incluir pasto alto y cultivos, y no detecta los árboles que han perdido las hojas.",
    },
    sources: (city) => `Fuentes de datos de ${city}`,
  },

  data: {
    unnamedArea: "Área sin nombre",
    osmByOverture: "Colaboradores de OpenStreetMap, a través de Overture Maps",
    osm: "Colaboradores de OpenStreetMap",
    priorityInputs: "Calculado a partir de Landsat, IBGE y Sentinel-2",
    climateModel: "Archivo de Open-Meteo, reanálisis del ECMWF",
    sampleBoundary: "Datos de ejemplo: rectángulo envolvente, no el límite municipal",
    sampleTrees: "Datos de ejemplo (no son mediciones reales)",
    individualTrees: "Árboles individuales",
    censusTract: "Sector censal, ponderado por área a H3",
    thermalPixels: "Térmico de # m, remuestreado a # m",
    h3Cell: "Celda H3",
    climateGrid: "Un punto, cuadrícula del modelo de cerca de # km",
    syntheticCells: "Sintético, en celdas H3",
    onlyMappedTrees: "Solo árboles mapeados por voluntarios.",
    treesMissing: "Falta la mayoría de los árboles de la ciudad.",
    blockFaces: "Proporción de frentes de manzana con al menos un árbol.",
    canopyThreshold: "Proporción del terreno con NDVI de # o más.",
    medianImages: "Mediana de # imágenes de la estación seca.",
    surfaceNotAir: "Temperatura de la superficie, no del aire.",
    mornings: "# mañanas de la estación seca.",
    builtUp: "Proporción del terreno clasificado como construido.",
    priorityFormula: "Calor por encima de la media de la ciudad x densidad de población x terreno sin cobertura arbórea.",
    priorityTop: "# es la celda más alta.",
    weatherModel: "Medias de un modelo meteorológico corregido con observaciones, no de un termómetro de calle.",
    ibgeUnreachable: "No se pudo acceder al IBGE.",
    calibrated: "Los valores se generan y se calibran solo con la media de la ciudad.",
  },
};
