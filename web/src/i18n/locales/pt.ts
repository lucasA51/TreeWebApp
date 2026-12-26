import type { Messages } from "@/i18n/locales/en";

/** Brazilian Portuguese. */
export const pt: Messages = {
  language: "Idioma",
  loading: "Carregando dados…",
  noData: "Sem dados",
  close: "Fechar",
  reload: "Recarregar",
  range: (from, to) => `${from} a ${to}`,
  ofHundred: (score) => `${score} de 100`,
  cityMean: "Média da cidade",
  wholeView: "Área visível no mapa",
  sampleWarning: "Dados de exemplo, não são medições reais",
  sampleIncluded: "Inclui dados de exemplo",

  errors: {
    city: "Não foi possível carregar os dados da cidade. Verifique sua conexão e recarregue.",
    map: "Não foi possível carregar parte do mapa.",
    stats: "Não foi possível calcular as estatísticas. Recarregue a página.",
    file: "Não foi possível criar o arquivo.",
    language: "Não foi possível carregar o idioma. Verifique sua conexão e tente de novo.",
  },

  city: "Cidade",
  tagline: "Árvores urbanas e calor",
  analytics: "Análises",
  showAnalytics: "Mostrar análises",
  hideAnalytics: "Ocultar análises",
  panelsLabel: "Painéis",
  panels: { layers: "Camadas", heat: "Calor", priorities: "Prioridades", compare: "Comparar", climate: "Clima" },
  noClimate: "Esta cidade ainda não tem histórico climático.",
  nothingToShow: "Nada para mostrar até que os dados da cidade carreguem.",

  kpi: {
    canopy_cover_pct: "Cobertura",
    uhi_anomaly_delta_t: "Calor vs. média",
    priority_planting_score: "Prioridade",
    averageOf: (count, total) => `, média de ${total} ${count === 1 ? "hexágono" : "hexágonos"}`,
  },

  metrics: {
    street_arborization_pct: "Faces de quadra com árvores",
    canopy_cover_pct: "Cobertura arbórea",
    ndvi_mean: "NDVI médio",
    uhi_anomaly_delta_t: "Em relação à média",
    lst_celsius: "Temp. da superfície",
    priority_planting_score: "Prioridade de plantio",
  },

  layers: {
    arborization: { label: "Arborização das ruas", description: "Faces de quadra com pelo menos uma árvore" },
    canopy: { label: "Cobertura arbórea", description: "Área com vegetação verde e densa (NDVI)" },
    heat: { label: "Ilha de calor", description: "Temperatura da superfície comparada com a média da cidade" },
    bivariate: { label: "Cobertura e calor", description: "As duas medidas, em terços da área habitada" },
    priority: { label: "Prioridade de plantio", description: "Lugares quentes, populosos e com poucas árvores pontuam mais" },
    trees: { label: "Árvores mapeadas", description: "Árvores individuais registradas no OpenStreetMap" },
  },

  map: {
    title: "Mapa",
    zoomIn: "Aproximar",
    zoomOut: "Afastar",
    toggleAttribution: "Mostrar ou ocultar as fontes do mapa",
    layers: "Camadas do mapa",
    filters: "Filtros do mapa",
    stopFiltering: (place) => `Parar de filtrar por ${place}`,
    unavailable: "Não disponível para esta cidade",
    hide: "Ocultar",
    alsoShow: "Mostrar também",
    hideLayer: (layer) => `Ocultar ${layer}`,
    alsoShowLayer: (layer) => `Mostrar também ${layer}`,
    opacity: "Opacidade",
    layerOpacity: (layer) => `Opacidade de ${layer}`,
    treeDot: "Cada ponto é uma árvore",
    treesAtStreetLevel: "Visíveis no nível da rua",
    zoomInForTrees: "Aproxime até o nível da rua para vê-las",
  },

  legend: {
    title: "Legenda",
    heatLow: "−6 °C ou menos",
    heatHigh: "+6 °C ou mais",
    leftOut: (value) => `As barras não incluem os muitos hexágonos com valor ${value}.`,
    noData: "Só contorno: sem dados suficientes",
    up: "Para cima:",
    hotter: "mais quente",
    right: "Para a direita:",
    leafier: "mais árvores",
    shares: "Proporção dos hexágonos incluídos nas estatísticas",
    hotBare: "Quente, sem verde",
    coolLeafy: "Fresco, verde",
    hotLeafy: "Quente, verde",
  },

  heat: {
    title: "Cobertura arbórea e temperatura da superfície",
    area: "Área",
    compare: "Comparar",
    tooFew: (total) => `Há apenas ${total} hexágonos aqui, poucos para que os números abaixo indiquem um padrão.`,
    noLink: "Cobertura e temperatura da superfície não mostram relação clara aqui.",
    strength: { strong: "forte", moderate: "moderada", weak: "fraca" },
    cooler: (strength, degrees) =>
      `Relação ${strength}: 10 pontos a mais de cobertura, superfície ${degrees}\u00a0°C mais fria.`,
    hotter: (strength, degrees) =>
      `Relação ${strength}: 10 pontos a mais de cobertura, superfície ${degrees}\u00a0°C mais quente.`,
    noStats: (minimum) =>
      `Há poucos hexágonos com dados aqui. Uma correlação precisa de pelo menos ${minimum}: mude o zoom ou escolha outra área.`,
    howToSelect: "Desenhe no gráfico ou toque em hexágonos no mapa para selecioná-los.",
    selection: (count, total) => `${total} ${count === 1 ? "hexágono selecionado" : "hexágonos selecionados"}`,
    selectionPlotted: (count, total, plotted) =>
      `${total} ${count === 1 ? "hexágono selecionado" : "hexágonos selecionados"}, ${plotted} no gráfico`,
    clear: "Limpar",
    clearSelection: "Limpar seleção",
    caveat:
      "Cada ponto é um hexágono, com a mesma cor do mapa. Hexágonos vizinhos se parecem, então isto descreve um padrão. Não prova que as árvores sejam a única causa.",
    hexagons: "Hexágonos",
    all: "Todos",
    selected: "Seleção",
    coefficients: {
      pearson: "Correlação de Pearson: o quanto os pontos se aproximam de uma reta, de −1 a 1",
      spearman: "Correlação de Spearman: o mesmo para a ordem dos valores, por isso os extremos pesam menos",
      r2: "Parcela das diferenças de temperatura que a reta explica",
    },
    yAxis: "Superfície vs. média (°C)",
    selectPoints: "Selecionar pontos",
    box: "Caixa",
    lasso: "Laço",
    selectWithBox: "Selecionar pontos com uma caixa",
    selectWithLasso: "Selecionar pontos com um laço",
    chartLabel:
      "Gráfico de dispersão da cobertura arbórea e da temperatura da superfície, com um ponto por hexágono. A tabela acima traz as estatísticas.",
  },

  download: {
    all: (count, total) => (count === 1 ? `Baixar ${total} hexágono com todas as métricas` : `Baixar os ${total} hexágonos com todas as métricas`),
    selected: (count, total) =>
      count === 1 ? `Baixar ${total} hexágono selecionado com todas as métricas` : `Baixar os ${total} hexágonos selecionados com todas as métricas`,
  },

  priorities: {
    label: "Prioridades de plantio",
    title: "Onde plantar faz mais diferença",
    intro: (length) =>
      `Os ${length} primeiros por prioridade: lugares quentes, populosos e com pouca cobertura arbórea. A nota de um bairro é a média dos seus hexágonos.`,
    rankBy: "Classificar por",
    neighborhoods: "Bairros",
    hexagons: "Hexágonos",
    none: "Esta cidade ainda não tem notas de prioridade.",
    canopy: (percent) => `${percent} de cobertura`,
    hexagonCount: (count, total) => `${total} ${count === 1 ? "hexágono" : "hexágonos"}`,
    residents: (total) => `${total} hab.`,
    density: (total) => `${total} hab./km²`,
    compare: (place) => `Comparar ${place}`,
  },

  compare: {
    label: "Comparar bairros",
    title: "Compare dois bairros",
    neighborhood: (letter) => `Bairro ${letter}`,
    choose: "Escolha um bairro",
    rows: {
      canopy_cover_pct: "Cobertura arbórea",
      uhi_anomaly_delta_t: "Temperatura da superfície vs. média da cidade",
      street_arborization_pct: "Faces de quadra com árvores",
      priority_planting_score: "Prioridade de plantio",
      population: "Habitantes",
      cell_count: "Hexágonos",
    },
    gap: (target) => `Pontos que faltam para ${target}% com árvores`,
    asHot: (a, b, canopy) => `A superfície em ${a} é tão quente quanto em ${b}, com ${canopy}.`,
    hotter: (a, b, degrees, canopy) => `A superfície em ${a} é ${degrees}\u00a0°C mais quente que em ${b}, com ${canopy}.`,
    cooler: (a, b, degrees, canopy) => `A superfície em ${a} é ${degrees}\u00a0°C mais fria que em ${b}, com ${canopy}.`,
    sameCanopy: "quase a mesma cobertura arbórea",
    moreCanopy: (count, points) => `${points} ${count === 1 ? "ponto" : "pontos"} a mais de cobertura arbórea`,
    lessCanopy: (count, points) => `${points} ${count === 1 ? "ponto" : "pontos"} a menos de cobertura arbórea`,
    suggest: "Escolha dois acima ou fixe-os na lista de prioridades. Ou comece com um destes pares:",
    suggestNone: "Escolha dois acima ou fixe-os na lista de prioridades.",
    priorityAndCanopy: "Maior prioridade e maior cobertura",
    hottestAndCoolest: "Superfície mais quente e mais fria",
    pair: (a, b) => `${a} e ${b}`,
    limits:
      "Os limites dos bairros são aproximados: cada hexágono pertence ao lugar com nome mais próximo, a não ser que o censo indique o bairro.",
  },

  climate: {
    label: "Clima por estação",
    title: "O clima ao longo do ano",
    finding: (dry, rainy) => `Com a umidade, as tardes parecem ${dry} na estação seca e ${rainy} na chuvosa.`,
    warmer: (degrees) => `${degrees}\u00a0°C mais quentes`,
    cooler: (degrees) => `${degrees}\u00a0°C mais frias`,
    alsoWarmer: (degrees) => `${degrees}\u00a0°C`,
    alsoCooler: (degrees) => `${degrees}\u00a0°C`,
    highs: (dryAir, dryFeels, rainyAir, rainyFeels) =>
      `Na estação seca, a média máxima é de ${dryAir}\u00a0°C, com sensação de ${dryFeels}\u00a0°C. Na chuvosa, é de ${rainyAir}\u00a0°C, com sensação de ${rainyFeels}\u00a0°C.`,
    chartLabel: "Máxima diária, sensação térmica máxima e chuva, mês a mês. A tabela abaixo traz os valores.",
    rainyKey: "Estação chuvosa: meses com mais de um doze avos da chuva do ano",
    showTable: "Mostrar como tabela",
    month: "Mês",
    columns: {
      heat_index_max_c: "Sensação, máxima diária",
      temperature_max_c: "Ar, máxima diária",
      humidity_pct: "Umidade",
      wind_speed_ms: "Vento",
      rainfall_mm: "Chuva",
    },
    feelsLike: "Sensação",
    air: "Ar",
    temperatureAxis: "Máxima diária à sombra (°C)",
    rainfallAxis: "Chuva (mm por mês)",
    rainyMonth: (month) => `${month}, estação chuvosa`,
    dryMonth: (month) => `${month}, estação seca`,
  },

  methodology: {
    title: "Metodologia e fontes de dados",
    temperature: {
      title: "A temperatura da superfície não é a do ar",
      body: "Uma estação meteorológica mede o **ar**, à sombra, a cerca de 1,5\u00a0m do chão. O satélite mede a **superfície** que enxerga: telhados, asfalto, solo e copas de árvores. Sob o sol, superfícies expostas ficam muito mais quentes que o ar, por isso um número não substitui o outro.",
      example: (city, ground, air) =>
        `Em ${city}, a superfície dos hexágonos mais construídos tinha em média **${ground}\u00a0°C** na passagem do satélite, no meio da manhã. A máxima diária do ar, atingida à tarde, tem média de **${air}\u00a0°C** ao longo do ano.`,
      layer:
        "A camada de calor mostra quanto cada hexágono se afasta da média de todo o território do município, incluindo florestas e áreas rurais. Ela vem de manhãs sem nuvens na estação seca e não diz nada sobre as noites.",
    },
    hexagons: {
      title: "Por que hexágonos",
      body: (sizes) =>
        `Setores censitários, pixels de satélite e árvores mapeadas têm formas e tamanhos diferentes. Tudo é reunido em uma única grade, a **H3**, da Uber, para que possa ser comparado. Ao aproximar o mapa, os hexágonos ficam menores: ${sizes}.`,
      size: (area, level) => `cerca de ${area}\u00a0km² no nível ${level}`,
      satellite: "Os valores de satélite são a média dos pixels em terra firme dentro do hexágono.",
      census:
        "As contagens do censo são divididas por área: um hexágono que cobre um terço de um setor recebe um terço dos seus moradores e das suas faces de quadra.",
      trees: "Cada árvore mapeada é contada no hexágono em que está.",
      empty: "Hexágonos com pouca terra ou poucas faces de quadra ficam vazios, em vez de mostrar um número pouco confiável.",
    },
    priority: {
      title: "Prioridade de plantio",
      body: "A nota é alta onde a superfície é quente, mora muita gente e há pouca cobertura arbórea para proteger as pessoas:",
      formula: "calor acima da média da cidade × habitantes por km² × parcela da área sem cobertura arbórea",
      scale:
        "O hexágono mais alto de cada tamanho recebe 100, e os outros são calculados em proporção a ele. Hexágonos mais frios que a média recebem 0.",
      example: (place, heat, density, bare) =>
        `O hexágono com a maior nota aqui fica em **${place}**: ${heat} × ${density} habitantes por km² × ${bare}% sem cobertura arbórea.`,
      limits:
        "A nota não considera se há espaço para plantar, de quem é o terreno ou o que existe sob a calçada. Use-a para decidir onde olhar primeiro.",
    },
    care: {
      title: "Como ler os números com cuidado",
      cities:
        "**Entre cidades:** o calor é relativo à média de cada cidade, e a prioridade, ao seu hexágono mais alto. Nenhum dos dois diz qual cidade é mais quente ou precisa mais de árvores. As imagens de satélite também podem ser de meses diferentes.",
      correlation:
        "**Correlação:** uma relação forte entre cobertura arbórea e superfície mais fria não prova que as árvores sejam a única causa. Áreas construídas têm menos árvores e também mais asfalto.",
      canopy:
        "**Cobertura arbórea** é qualquer vegetação verde e densa. Pode incluir capim alto e lavouras, e não detecta árvores que perderam as folhas.",
    },
    sources: (city) => `Fontes de dados de ${city}`,
  },

  data: {
    unnamedArea: "Área sem nome",
    osmByOverture: "Colaboradores do OpenStreetMap, via Overture Maps",
    osm: "Colaboradores do OpenStreetMap",
    priorityInputs: "Calculado a partir de Landsat, IBGE e Sentinel-2",
    climateModel: "Arquivo do Open-Meteo, reanálise do ECMWF",
    sampleBoundary: "Dados de exemplo: retângulo envolvente, não o limite municipal",
    sampleTrees: "Dados de exemplo (não são medições reais)",
    individualTrees: "Árvores individuais",
    censusTract: "Setor censitário, ponderado por área para H3",
    thermalPixels: "Térmico de # m, reamostrado para # m",
    h3Cell: "Célula H3",
    climateGrid: "Um ponto, grade do modelo de cerca de # km",
    syntheticCells: "Sintético, em células H3",
    onlyMappedTrees: "Apenas árvores mapeadas por voluntários.",
    treesMissing: "A maioria das árvores da cidade não aparece.",
    blockFaces: "Proporção de faces de quadra com pelo menos uma árvore.",
    canopyThreshold: "Proporção da área com NDVI de # ou mais.",
    medianImages: "Mediana de # imagens da estação seca.",
    surfaceNotAir: "Temperatura da superfície, não do ar.",
    mornings: "# manhãs da estação seca.",
    builtUp: "Proporção da área classificada como construída.",
    priorityFormula: "Calor acima da média da cidade x densidade populacional x área sem cobertura arbórea.",
    priorityTop: "# é a célula mais alta.",
    weatherModel: "Médias de um modelo meteorológico corrigido com observações, não de um termômetro de rua.",
    ibgeUnreachable: "Não foi possível acessar o IBGE.",
    calibrated: "Os valores são gerados e calibrados apenas pela média da cidade.",
  },
};
