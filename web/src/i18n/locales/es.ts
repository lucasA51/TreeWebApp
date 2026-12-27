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
  ofFive: (group) => `${group} de 5`,
  cityMean: "Media de la ciudad",
  wholeView: "Área visible en el mapa",
  sampleWarning: "Datos de ejemplo, no son mediciones reales",
  sampleIncluded: "Incluye datos de ejemplo",

  errors: {
    city: "No se pudieron cargar los datos de la ciudad. Revisa tu conexión y recarga la página.",
    map: "No se pudo cargar una parte del mapa.",
    stats: "No se pudieron calcular las estadísticas. Recarga la página.",
    file: "No se pudo generar el archivo.",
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
  nothingToShow: "No hay nada que mostrar mientras se cargan los datos de la ciudad.",

  kpi: {
    canopy_cover_pct: "Cobertura arbórea",
    uhi_anomaly_delta_t: "Calor vs. media",
    priority_planting_score: "Prioridad",
    averageOf: (count, total) => `, media en ${total} ${count === 1 ? "hexágono" : "hexágonos"}`,
  },

  metrics: {
    street_arborization_pct: "Frentes de manzana con árboles",
    canopy_cover_pct: "Cobertura arbórea",
    ndvi_mean: "NDVI medio",
    uhi_anomaly_delta_t: "Temp. de la superficie vs. media",
    lst_celsius: "Temp. de la superficie",
    priority_planting_score: "Prioridad de plantación",
    income_tier: "Nivel de ingresos (1 a 5)",
  },

  layers: {
    arborization: { label: "Arbolado de las calles", description: "Frentes de manzana con al menos un árbol" },
    canopy: { label: "Cobertura arbórea", description: "Área con vegetación verde y densa (NDVI)" },
    heat: { label: "Isla de calor", description: "Temperatura de la superficie comparada con la media de la ciudad" },
    bivariate: { label: "Cobertura y calor", description: "Ambas medidas divididas en tres niveles (bajo, medio y alto) en el área habitada" },
    incomeHeat: { label: "Ingresos y calor", description: "Niveles de ingresos y temperatura de la superficie, cada uno en tres rangos" },
    priority: { label: "Prioridad de plantación", description: "Los lugares calurosos, poblados y con pocos árboles puntúan más" },
    trees: { label: "Árboles mapeados", description: "Árboles individuales registrados en OpenStreetMap" },
  },

  map: {
    title: "Mapa",
    zoomIn: "Acercar",
    zoomOut: "Alejar",
    toggleAttribution: "Mostrar u ocultar las fuentes del mapa",
    layers: "Capas del mapa",
    filters: "Filtros del mapa",
    stopFiltering: (place) => `Quitar filtro de ${place}`,
    unavailable: "No disponible para esta ciudad",
    hide: "Ocultar",
    alsoShow: "Mostrar también",
    hideLayer: (layer) => `Ocultar ${layer}`,
    alsoShowLayer: (layer) => `Mostrar también ${layer}`,
    opacity: "Opacidad",
    layerOpacity: (layer) => `Opacidad de ${layer}`,
    treeDot: "Cada punto es un árbol",
    treesAtStreetLevel: "Visibles al acercar el mapa",
    zoomInForTrees: "Acerca más el mapa para verlos",
  },

  street: {
    find: "Encuentra tu calle",
    hint: "Escribe el nombre de la calle y, si hay varias iguales, también el barrio.",
    loading: "Cargando las calles…",
    failed: "No se pudieron cargar las calles. Revisa tu conexión y escribe de nuevo.",
    none: "No se encontró ninguna calle. Prueba con una parte del nombre. Las calles sin nombre en el censo no aparecen aquí.",
    results: "Calles encontradas",
    found: (count, total) => `${total} ${count === 1 ? "calle encontrada" : "calles encontradas"}`,
    near: (place) => `cerca de ${place}`,
    clearSearch: "Limpiar la búsqueda",
    clear: "Quitar la calle del mapa",
    averageOf: (count, total) => (count === 1 ? "Valores del hexágono donde está" : `Media de los ${total} hexágonos por los que pasa`),
    noData: "El mapa no tiene datos de esta calle.",
    share: "Compartir este mapa",
    copied: "Enlace copiado",
    copyFailed: "Copia el enlace de la barra de direcciones",
  },

  legend: {
    title: "Leyenda",
    heatLow: "−6 °C o menos",
    heatHigh: "+6 °C o más",
    leftOut: (value) => `Las barras omiten los hexágonos con valor ${value}.`,
    noData: "Solo contorno: sin datos suficientes",
    up: "Hacia arriba:",
    hotter: "más calor",
    right: "Hacia la derecha:",
    leafier: "más árboles",
    richer: "más ingresos",
    shares: "Proporción de los hexágonos incluidos en las estadísticas",
    hotBare: "Caluroso, poca vegetación",
    coolLeafy: "Fresco, arbolado",
    hotLeafy: "Caluroso, arbolado",
    hotShare: "Calurosos, por ingresos:",
    hotShares: "Proporción de los hexágonos de cada nivel de ingresos, entre los incluidos en las estadísticas, que están en la fila de arriba",
    lowIncome: "Bajos",
    middleIncome: "Medios",
    highIncome: "Altos",
  },

  heat: {
    title: "Cobertura arbórea y temperatura de la superficie",
    area: "Área",
    compare: "Comparar",
    tooFew: (total) =>
      `${total === "1" ? "Solo hay 1 hexágono aquí, muy poco" : `Solo hay ${total} hexágonos aquí, muy pocos`} para que las cifras de abajo indiquen un patrón.`,
    noLink: "La cobertura arbórea y la temperatura de la superficie no muestran una relación clara aquí.",
    strength: { strong: "fuerte", moderate: "moderada", weak: "débil" },
    cooler: (strength, degrees) =>
      `Relación ${strength}: por cada 10 puntos porcentuales más de cobertura arbórea, la superficie es ${degrees}\u00a0°C más fresca.`,
    hotter: (strength, degrees) =>
      `Relación ${strength}: por cada 10 puntos porcentuales más de cobertura arbórea, la superficie es ${degrees}\u00a0°C más caliente.`,
    noStats: (minimum) =>
      `Hay muy pocos hexágonos con datos aquí. El cálculo de correlación requiere al menos ${minimum}: aleja el zoom o elige otra área.`,
    howToSelect: "Dibuja en el gráfico o toca hexágonos en el mapa para seleccionarlos.",
    selection: (count, total) => `${total} ${count === 1 ? "hexágono seleccionado" : "hexágonos seleccionados"}`,
    selectionPlotted: (count, total, plotted) =>
      `${total} ${count === 1 ? "hexágono seleccionado" : "hexágonos seleccionados"}, ${plotted} en el gráfico`,
    clear: "Limpiar",
    clearSelection: "Limpiar selección",
    caveat:
      "Cada punto es un hexágono, con el mismo color que en el mapa. Los hexágonos vecinos tienden a tener valores similares, por lo que el gráfico describe una asociación, pero no demuestra que los árboles sean la única causa.",
    hexagons: "Hexágonos",
    all: "Todos",
    selected: "Seleccionados",
    coefficients: {
      pearson: "Correlación de Pearson: cuánto se acercan los puntos a una recta, de −1 a 1",
      spearman: "Correlación de Spearman: mide la relación según el orden (rango) de los valores, por lo que los extremos pesan menos",
      r2: "Proporción de la variación de temperatura explicada por la recta",
    },
    yAxis: "Temp. de la superficie vs. media (°C)",
    selectPoints: "Seleccionar puntos",
    box: "Rectángulo",
    lasso: "Lazo",
    selectWithBox: "Seleccionar puntos con un rectángulo",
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

  goal: {
    title: "Meta nacional de arbolado",
    finding: (share, trees, target, year) =>
      `El ${share} de los habitantes tiene ${trees} o más árboles en el entorno de su vivienda. La meta nacional es llegar al ${target} en ${year}.`,
    country: "Brasil",
    mark: (target) => `Meta ${target}`,
    missing: (residents) => `Para alcanzarla, unos ${residents} habitantes más tendrían que tener esos árboles cerca.`,
    reached: "La ciudad ya la alcanzó.",
    source: "Leer el plan nacional",
  },

  income: {
    title: "Árboles y calor según los ingresos",
    finding: (lowest, highest, trees) =>
      `Donde los ingresos son menores, el ${lowest} de los habitantes tiene ${trees} o más árboles en el entorno de su vivienda. Donde son mayores, el ${highest}.`,
    group: (group) => `Nivel de ingresos ${group}`,
    averageIncome: "Ingreso mensual medio de los responsables del hogar",
    reais: (amount) => `R$\u00a0${amount}`,
    nearTrees: (trees) => `Habitantes con ${trees} o más árboles en el entorno de su vivienda`,
    canopy: "Cobertura arbórea donde viven",
    heat: "Temp. de la superficie donde viven vs. media (°C)",
    hottest: {
      lowest: "La superficie está más caliente donde los ingresos son menores.",
      middle: "La superficie está más caliente donde los ingresos son intermedios, no donde son menores.",
      highest: "La superficie está más caliente donde los ingresos son mayores.",
    },
    note: "Cada nivel reúne los lugares donde vive una quinta parte de la población. Se comparan lugares: un hogar pobre en una zona rica cuenta en el nivel de la zona.",
  },

  priorities: {
    label: "Prioridades de plantación",
    title: "Dónde plantar marca la mayor diferencia",
    intro: (length) =>
      `Los ${length} primeros por prioridad: lugares calurosos, poblados y con poca cobertura arbórea. La puntuación de un barrio es la media de sus hexágonos.`,
    rankBy: "Ordenar por",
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
    nearTrees: (trees) => `Habitantes con ${trees} o más árboles en el entorno de su vivienda`,
    gap: (target) => `Puntos porcentuales que faltan para alcanzar la meta nacional del ${target}%`,
    asHot: (a, b, canopy) => `Con ${canopy}, la superficie en ${a} está tan caliente como en ${b}.`,
    hotter: (a, b, degrees, canopy) => `Con ${canopy}, la superficie en ${a} está ${degrees}\u00a0°C más caliente que en ${b}.`,
    cooler: (a, b, degrees, canopy) => `Con ${canopy}, la superficie en ${a} está ${degrees}\u00a0°C más fría que en ${b}.`,
    sameCanopy: "casi la misma cobertura arbórea",
    moreCanopy: (count, points) => `${points} ${count === 1 ? "punto porcentual" : "puntos porcentuales"} más de cobertura arbórea`,
    lessCanopy: (count, points) => `${points} ${count === 1 ? "punto porcentual" : "puntos porcentuales"} menos de cobertura arbórea`,
    suggest: "Elige dos barrios arriba o fíjalos desde la lista de prioridades. También puedes empezar con una de estas parejas:",
    suggestNone: "Elige dos barrios arriba o fíjalos desde la lista de prioridades.",
    priorityAndCanopy: "Mayor prioridad y mayor cobertura",
    hottestAndCoolest: "Superficie más caliente y más fresca",
    pair: (a, b) => `${a} y ${b}`,
    limits:
      "Los límites de los barrios son aproximados: cada hexágono se asigna a la localidad con nombre más cercana, salvo cuando el censo define el barrio.",
  },

  climate: {
    label: "Clima por estación",
    title: "El clima a lo largo del año",
    finding: (dry, rainy) => `Con la humedad, las tardes se sienten ${dry} en la estación seca y ${rainy} en la lluviosa.`,
    warmer: (degrees) => `${degrees}\u00a0°C más calurosas`,
    cooler: (degrees) => `${degrees}\u00a0°C más frescas`,
    alsoWarmer: (degrees) => `${degrees}\u00a0°C más calurosas`,
    alsoCooler: (degrees) => `${degrees}\u00a0°C más frescas`,
    chartLabel: "Efecto de la humedad, temperatura máxima diaria, sensación térmica máxima y lluvia, mes a mes. La tabla de abajo muestra los valores.",
    rainyKey: "Estación lluviosa: meses que concentran más de 1/12 (8,3\u00a0%) de la lluvia anual",
    showTable: "Mostrar como tabla",
    month: "Mes",
    columns: {
      heat_index_max_c: "Sensación térmica (máx. diaria)",
      temperature_max_c: "Temp. del aire (máx. diaria)",
      humidity_pct: "Humedad",
      wind_speed_ms: "Viento",
      rainfall_mm: "Lluvia",
    },
    feelsLike: "Sensación",
    air: "Temp. del aire",
    rainy: "Lluviosa",
    dry: "Seca",
    humidityEffect: "Efecto de la humedad",
    humidityAxis: "Efecto de la humedad en la sensación térmica (°C)",
    temperatureAxis: "Máx. a la sombra (°C)",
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
        `En ${city}, la superficie de los hexágonos más urbanizados tenía una media de **${ground}\u00a0°C** al paso del satélite, a media mañana. La máxima diaria del aire, que se alcanza por la tarde, tiene una media de **${air}\u00a0°C** a lo largo del año.`,
      layer:
        "La capa de calor muestra cuánto se aparta cada hexágono de la media de todo el territorio del municipio, incluidos bosques y zonas rurales. Proviene de mañanas sin nubes en la estación seca y no refleja las temperaturas nocturnas.",
    },
    hexagons: {
      title: "Por qué hexágonos",
      body: (sizes) =>
        `Los sectores censales, los píxeles de satélite y los árboles mapeados tienen formas y tamaños distintos. Todo se reúne en una sola cuadrícula, la **H3** de Uber, para permitir la comparación entre ellos. Al acercar el mapa, los hexágonos se hacen más pequeños: ${sizes}.`,
      size: (area, level) => `cerca de ${area}\u00a0km² en el nivel ${level}`,
      satellite: "Los valores de satélite son la media de los píxeles en tierra firme dentro del hexágono.",
      census:
        "Los recuentos del censo se reparten por área: un hexágono que cubre un tercio de un sector recibe un tercio de sus habitantes y de sus frentes de manzana.",
      trees: "Cada árbol mapeado se cuenta en el hexágono en el que está.",
      empty: "Los hexágonos con muy poca superficie en tierra firme o muy pocos frentes de manzana quedan vacíos, en lugar de mostrar una cifra poco fiable.",
    },
    priority: {
      title: "Prioridad de plantación",
      body: "La puntuación es alta donde la superficie está caliente, vive mucha gente y hay poca cobertura arbórea que la proteja:",
      formula: "calor por encima de la media de la ciudad × habitantes por km² × proporción del área sin cobertura arbórea",
      scale:
        "En cada nivel de resolución, el hexágono con mayor puntuación recibe 100 y los demás se calculan en proporción a él. Los hexágonos más frescos que la media reciben 0.",
      example: (place, heat, density, bare) =>
        `El hexágono con la puntuación más alta aquí está en **${place}**: ${heat} × ${density} habitantes por km² × ${bare}% sin cobertura arbórea.`,
      limits:
        "La puntuación no tiene en cuenta si hay espacio para plantar, de quién es el terreno ni qué hay bajo la acera. Úsala para decidir dónde mirar primero.",
    },
    care: {
      title: "Cómo leer las cifras con cuidado",
      goal: (trees, target) =>
        `**Meta nacional:** cuenta a los habitantes con al menos ${trees} árboles en el frente de manzana donde viven, según el censo de 2022. La capa de arbolado de las calles cuenta los frentes de manzana con al menos un árbol, por eso muestra números mayores. La meta del ${target}% es para el país en su conjunto, no para cada ciudad.`,
      income:
        "**Niveles de ingresos:** cada hexágono tiene el ingreso medio de los responsables del hogar en el censo de 2022, y los hexágonos de la ciudad se ordenan en cinco niveles. Comparan lugares de una misma ciudad, no personas, y el mismo nivel puede representar otros ingresos en otra ciudad. Las zonas de bajos ingresos en la periferia pueden tener mucha cobertura arbórea cerca y, aun así, pocos árboles en las calles.",
      cities:
        "**Entre ciudades:** el calor es relativo a la media de cada ciudad, y la prioridad, al hexágono de mayor puntuación de esa ciudad. Ninguno de los dos dice qué ciudad es más calurosa o necesita más árboles. Las imágenes de satélite también pueden ser de meses distintos.",
      correlation:
        "**Correlación:** una relación fuerte entre la cobertura arbórea y una superficie más fresca no demuestra que los árboles sean la única causa. Las zonas urbanizadas tienen menos árboles y también más asfalto.",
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
    sampleBoundary: "Datos de ejemplo: área rectangular aproximada, no el límite oficial del municipio",
    sampleTrees: "Datos de ejemplo (no son mediciones reales)",
    singleAddresses: "Direcciones individuales",
    streetsWithAddresses: "Calles con direcciones en el censo de 2022.",
    unnamedStreets: "Las calles sin nombre no se incluyeron.",
    individualTrees: "Árboles individuales",
    censusTract: "Sector censal (ponderado por área en celdas H3)",
    thermalPixels: "Píxeles térmicos de # m, remuestreados a # m",
    h3Cell: "Celda H3",
    climateGrid: "Punto único de la cuadrícula del modelo (resolución de ~# km)",
    syntheticCells: "Datos sintéticos en celdas H3",
    onlyMappedTrees: "Solo árboles mapeados por voluntarios.",
    treesMissing: "Falta la mayoría de los árboles de la ciudad.",
    blockFaces: "Proporción de frentes de manzana con al menos un árbol.",
    residentsNearTrees: "Proporción de habitantes con # o más árboles en el frente de manzana donde viven.",
    incomeGroups: "Ingreso mensual medio de los responsables del hogar, en cinco niveles con una quinta parte de los habitantes cada uno.",
    canopyThreshold: "Proporción del área con NDVI igual o superior a #.",
    medianImages: "Mediana de # imágenes de la estación seca.",
    surfaceNotAir: "Temperatura de la superficie, no del aire.",
    mornings: "Basado en # mañanas de la estación seca.",
    builtUp: "Proporción del área clasificada como urbanizada.",
    priorityFormula: "Calor por encima de la media de la ciudad × densidad de población × proporción del área sin cobertura arbórea.",
    priorityTop: "# es la puntuación máxima (celda de mayor prioridad).",
    weatherModel: "Medias de un modelo meteorológico corregido con observaciones, no de un termómetro de calle.",
    ibgeUnreachable: "No se pudo acceder a los datos del IBGE.",
    calibrated: "Los valores se generan y se calibran solo con la media de la ciudad.",
  },
};
