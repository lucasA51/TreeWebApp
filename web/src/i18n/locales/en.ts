/**
 * The app's text. English defines the keys: `Messages` is its type, and the type checker rejects a language that
 * leaves one out or adds one.
 *
 * Text with values in it is a function. A `count` picks between singular and plural, and every other value arrives
 * already formatted. In a `body`, **two asterisks** mark bold text.
 */
export const en = {
  language: "Language",
  loading: "Loading data…",
  noData: "No data",
  close: "Close",
  reload: "Reload",
  range: (from: string, to: string) => `${from} to ${to}`,
  /** One value and the one that follows it. */
  fromTo: (from: string, to: string) => `${from}, then ${to}`,
  ofHundred: (score: string) => `${score} of 100`,
  ofFive: (group: string) => `${group} of 5`,
  cityMean: "City mean",
  wholeView: "What the map shows",
  sampleWarning: "Sample data, not real measurements",
  sampleIncluded: "Includes sample data",

  errors: {
    city: "The city data could not be loaded. Check your connection and reload.",
    map: "Part of the map could not be loaded.",
    stats: "The statistics could not be calculated. Reload the page.",
    file: "The file could not be created.",
    language: "The language could not be loaded. Check your connection and try again.",
  },

  city: "City",
  tagline: "Urban trees and heat",
  analytics: "Analytics",
  showAnalytics: "Show analytics",
  hideAnalytics: "Hide analytics",
  panelsLabel: "Panels",
  panels: { layers: "Layers", heat: "Heat", priorities: "Priorities", compare: "Compare", climate: "Climate" },
  noClimate: "This city has no climate history yet.",
  nothingToShow: "Nothing to show until the city data loads.",

  kpi: {
    canopy_cover_pct: "Canopy cover",
    uhi_anomaly_delta_t: "Ground vs. mean",
    priority_planting_score: "Planting priority",
    averageOf: (count: number, total: string) => `, average of ${total} ${count === 1 ? "hexagon" : "hexagons"}`,
  },

  metrics: {
    street_arborization_pct: "Block faces with trees",
    canopy_cover_pct: "Canopy cover",
    ndvi_mean: "Mean NDVI",
    uhi_anomaly_delta_t: "Versus city mean",
    lst_celsius: "Ground temperature",
    priority_planting_score: "Planting priority",
    income_tier: "Income group, 1 to 5",
    green_change_pct: "Green since 2000",
    heat_change_delta_t: "Ground since 2000",
  },

  layers: {
    arborization: { label: "Street arborization", description: "Block faces with at least one tree" },
    canopy: { label: "Canopy cover", description: "Land under dense green vegetation (NDVI)" },
    heat: { label: "Heat island", description: "Ground temperature compared with the city mean" },
    bivariate: { label: "Canopy and heat", description: "Both, in thirds of the populated area" },
    incomeHeat: { label: "Income and heat", description: "Income groups and ground temperature, each in three levels" },
    priority: { label: "Planting priority", description: "Hot, crowded places with little canopy score highest" },
    change: { label: "Change since 2000", description: "Where green was lost or gained, and the ground got hotter or cooler" },
    trees: { label: "Mapped trees", description: "Single trees recorded in OpenStreetMap" },
  },

  map: {
    title: "Map",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    toggleAttribution: "Toggle attribution",
    layers: "Map layers",
    filters: "Map filters",
    stopFiltering: (place: string) => `Stop filtering by ${place}`,
    unavailable: "Not available for this city",
    hide: "Hide",
    alsoShow: "Also show",
    hideLayer: (layer: string) => `Hide ${layer}`,
    alsoShowLayer: (layer: string) => `Also show ${layer}`,
    opacity: "Opacity",
    layerOpacity: (layer: string) => `${layer} opacity`,
    treeDot: "Each dot is one tree",
    treesAtStreetLevel: "Shown at street level",
    zoomInForTrees: "Zoom in to street level to see them",
  },

  street: {
    find: "Find my street",
    hint: "Type its name, and the neighborhood too if many streets share it.",
    loading: "Loading streets…",
    failed: "The streets could not be loaded. Check your connection and type again.",
    none: "No street found. Try only part of the name. Streets without a name in the census are not listed.",
    results: "Streets found",
    found: (count: number, total: string) => `${total} ${count === 1 ? "street" : "streets"} found`,
    near: (place: string) => `near ${place}`,
    clearSearch: "Clear the search",
    clear: "Remove the street from the map",
    averageOf: (count: number, total: string) => (count === 1 ? "Values of the hexagon it is in" : `Averages of the ${total} hexagons it crosses`),
    noData: "The map has no data for this street.",
    share: "Share this map",
    copied: "Link copied",
    copyFailed: "Copy the link from the address bar",
  },

  legend: {
    title: "Legend",
    heatLow: "−6 °C or less",
    heatHigh: "+6 °C or more",
    leftOut: (value: string) => `The bars leave out the many hexagons at ${value}.`,
    noData: "Outline only: no data, or too little",
    up: "Up:",
    hotter: "hotter ground",
    right: "Right:",
    leafier: "more canopy",
    richer: "higher income",
    gotHotter: "got hotter",
    gotGreener: "got greener",
    shares: "Share of the hexagons that the statistics cover",
    hotBare: "Hot, bare",
    coolLeafy: "Cool, leafy",
    hotLeafy: "Hot, leafy",
    lostHotter: "Less green, hotter",
    littleChange: "Little change",
    greenerCooler: "More green, cooler",
    hotShare: "Hot ground, by income:",
    hotShares: "Share of the hexagons of each income level, among those that the statistics cover, that are in the top row",
    lowIncome: "Low",
    middleIncome: "Middle",
    highIncome: "High",
  },

  heat: {
    title: "Canopy and ground temperature",
    area: "Area",
    compare: "Compare",
    tooFew: (total: string) => `Only ${total} hexagons here, too few to call the numbers below a pattern.`,
    noLink: "Canopy and ground temperature show no clear link here.",
    strength: { strong: "strong", moderate: "moderate", weak: "weak" },
    cooler: (strength: string, degrees: string) => `A ${strength} link: each 10 points more canopy goes with ground ${degrees}\u00a0°C cooler.`,
    hotter: (strength: string, degrees: string) => `A ${strength} link: each 10 points more canopy goes with ground ${degrees}\u00a0°C hotter.`,
    noStats: (minimum: string) =>
      `Too few hexagons with data here. A correlation needs at least ${minimum}, so try zooming or another area.`,
    howToSelect: "Draw on the plot or pick hexagons on the map to select them.",
    selection: (count: number, total: string) => `${total} ${count === 1 ? "hexagon" : "hexagons"} selected`,
    selectionPlotted: (count: number, total: string, plotted: string) =>
      `${total} ${count === 1 ? "hexagon" : "hexagons"} selected, ${plotted} of them plotted here`,
    clear: "Clear",
    clearSelection: "Clear selection",
    caveat:
      "Each point is one hexagon, colored as on the map. Neighboring hexagons resemble each other, so this describes a pattern. It does not prove that trees alone cause it.",
    hexagons: "Hexagons",
    all: "All",
    selected: "Selected",
    coefficients: {
      pearson: "Pearson correlation: how close the points are to a straight line, from −1 to 1",
      spearman: "Spearman correlation: the same for the order of the values, so outliers weigh less",
      r2: "Share of the temperature differences that the line accounts for",
    },
    yAxis: "Ground vs. city mean (°C)",
    selectPoints: "Select points",
    box: "Box",
    lasso: "Lasso",
    selectWithBox: "Select points with a box",
    selectWithLasso: "Select points with a lasso",
    chartLabel: "Scatter plot of canopy cover against ground temperature, one point per hexagon. The table above gives its statistics.",
  },

  download: {
    all: (count: number, total: string) => `Download the ${total} ${count === 1 ? "hexagon" : "hexagons"} with every metric`,
    selected: (count: number, total: string) => `Download the ${total} selected ${count === 1 ? "hexagon" : "hexagons"} with every metric`,
  },

  goal: {
    title: "National tree goal",
    finding: (share: string, trees: string, target: string, year: string) =>
      `${share} of residents have ${trees} or more trees around their home. The national goal is ${target} by ${year}.`,
    country: "Brazil",
    mark: (target: string) => `Goal ${target}`,
    missing: (residents: string) => `To get there, about ${residents} more residents would need them.`,
    reached: "The city is already there.",
    source: "Read the national plan",
  },

  income: {
    title: "Trees and heat by income",
    finding: (lowest: string, highest: string, trees: string) =>
      `Where incomes are lowest, ${lowest} of residents have ${trees} or more trees around their home. Where they are highest, ${highest} do.`,
    group: (group: string) => `Income group ${group}`,
    averageIncome: "Average monthly income of household heads",
    reais: (amount: string) => `R$\u00a0${amount}`,
    nearTrees: (trees: string) => `Residents with ${trees} or more trees around their home`,
    canopy: "Canopy cover where they live",
    heat: "Ground where they live vs. city mean (°C)",
    hottest: {
      lowest: "The ground is hottest where incomes are lowest.",
      middle: "The ground is hottest where incomes are in between, not where they are lowest.",
      highest: "The ground is hottest where incomes are highest.",
    },
    note: "Each group is the places where a fifth of the residents live. It ranks places, so a poor household in a rich area counts with the area.",
  },

  planting: {
    title: "What if we planted here?",
    choose: "Choose a neighborhood",
    chooseHint: "Or pick hexagons on the map.",
    added: "Canopy to add",
    points: (count: number, total: string) => `${total} ${count === 1 ? "point" : "points"}`,
    perTen: (degrees: string) => `Here, each 10 points more canopy could cool the ground by about ${degrees}\u00a0°C.`,
    finding: (now: string, planted: string, degrees: string) => `With ${planted} canopy instead of ${now}, the ground here would be about ${degrees}\u00a0°C cooler.`,
    degrees: (low: string, high: string) => `${low} to ${high}`,
    canopy: "Canopy cover",
    heat: "Ground vs. city mean",
    trees: (trees: string, meters: string) => `That takes about ${trees} trees, each with a crown ${meters}\u00a0m wide.`,
    caveat: "An estimate for the ground on a dry-season morning, once the trees are grown. The air cools less.",
    noData: "There is no canopy and temperature data here.",
    showMap: "See it on the map",
    notice: (count: number, points: string) => `Estimate: ${points} ${count === 1 ? "point" : "points"} more canopy`,
    stop: "Remove the added canopy",
    estimated: "Estimated, with the added canopy",
  },

  priorities: {
    label: "Planting priorities",
    title: "Where planting matters most",
    intro: (length: string) =>
      `The top ${length} by priority: hot, crowded places with little canopy. A neighborhood’s score is the average of its hexagons.`,
    rankBy: "Rank by",
    neighborhoods: "Neighborhoods",
    hexagons: "Hexagons",
    none: "This city has no priority scores yet.",
    canopy: (percent: string) => `${percent} canopy`,
    hexagonCount: (count: number, total: string) => `${total} ${count === 1 ? "hexagon" : "hexagons"}`,
    residents: (total: string) => `${total} residents`,
    density: (total: string) => `${total} people/km²`,
    compare: (place: string) => `Compare ${place}`,
  },

  compare: {
    label: "Compare neighborhoods",
    title: "Compare two neighborhoods",
    neighborhood: (letter: string) => `Neighborhood ${letter}`,
    choose: "Choose a neighborhood",
    rows: {
      canopy_cover_pct: "Canopy cover",
      uhi_anomaly_delta_t: "Ground temperature vs. city mean",
      street_arborization_pct: "Block faces with trees",
      priority_planting_score: "Planting priority",
      green_change_pct: "Green since 2000 (points)",
      heat_change_delta_t: "Ground temperature since 2000",
      population: "Residents",
      cell_count: "Hexagons",
    },
    nearTrees: (trees: string) => `Residents with ${trees} or more trees around their home`,
    gap: (target: string) => `Points short of the national goal of ${target}%`,
    asHot: (a: string, b: string, canopy: string) => `The ground in ${a} is as hot as in ${b}, with ${canopy}.`,
    hotter: (a: string, b: string, degrees: string, canopy: string) =>
      `The ground in ${a} is ${degrees}\u00a0°C hotter than in ${b}, with ${canopy}.`,
    cooler: (a: string, b: string, degrees: string, canopy: string) =>
      `The ground in ${a} is ${degrees}\u00a0°C cooler than in ${b}, with ${canopy}.`,
    sameCanopy: "about the same canopy cover",
    moreCanopy: (count: number, points: string) => `${points} ${count === 1 ? "point" : "points"} more canopy cover`,
    lessCanopy: (count: number, points: string) => `${points} ${count === 1 ? "point" : "points"} less canopy cover`,
    suggest: "Choose two above or pin them from the priority list, or start with one of these:",
    suggestNone: "Choose two above or pin them from the priority list.",
    priorityAndCanopy: "Highest priority and most canopy",
    hottestAndCoolest: "Hottest and coolest ground",
    pair: (a: string, b: string) => `${a} and ${b}`,
    limits: "Neighborhood limits are approximate: each hexagon belongs to the nearest named place, unless the census names one.",
  },

  change: {
    title: "What changed since 2000",
    finding: (then: string, now: string) => `Around 2000, ${then} of the land where people live was green. Now ${now} is.`,
    steady: (now: string) => `Where people live, about ${now} of the land is green, as it was around 2000, but not in the same places.`,
    warmed: (degrees: string) => `Where green was lost, the ground warmed ${degrees}\u00a0°C more than where it stayed.`,
    warming: "Change in ground temperature (°C)",
    lands: { lost: "Lost its green", bare: "Without green", kept: "Stayed green", gained: "Turned green" },
    share: (share: string) => `${share} of the land`,
    places: "Where the most green was lost",
    ground: (degrees: string) => `ground ${degrees}`,
    note: (then: string, now: string) =>
      `Satellite images of ${then} against ${now}, from the same days of the year. Temperatures are measured against land that stayed wooded, to leave out the warming of the climate itself.`,
  },

  week: {
    title: "Heat this week, with and without trees",
    finding: (day: string, degrees: string) => `On ${day}, the shade of street trees would make it feel up to ${degrees}\u00a0°C cooler than the open sun.`,
    cloudy: (degrees: string) => `It will feel like up to ${degrees}\u00a0°C this week, but the sun is too weak for shade to change much.`,
    today: (hour: string) => `Today at ${hour}, the hottest hour, it feels like`,
    todayShort: "Today",
    day: "Day",
    sun: "In the sun",
    sunNote: "A street without trees",
    shade: "In the shade",
    shadeNote: (trees: string) => `A street with ${trees} grown trees, as the national goal asks`,
    inSun: "Sun",
    inShade: "Shade",
    share: (share: string, trees: string, target: string) => `Here, ${share} of residents have ${trees} or more trees around their home. The goal is ${target}.`,
    caveat: "An estimate for someone standing under the trees. It leaves out that trees also cool the air a little.",
    source: "Forecast by Open-Meteo",
    failed: "The forecast could not be loaded. It needs a connection.",
  },

  climate: {
    label: "Seasonal climate",
    title: "Climate through the year",
    /** Each effect is `warmer` or `cooler`. If both go the same way, the second is `alsoWarmer` or `alsoCooler`. */
    finding: (dry: string, rainy: string) => `Humidity makes afternoons feel ${dry} in the dry season and ${rainy} in the rainy one.`,
    warmer: (degrees: string) => `${degrees}\u00a0°C hotter`,
    cooler: (degrees: string) => `${degrees}\u00a0°C cooler`,
    alsoWarmer: (degrees: string) => `${degrees}\u00a0°C hotter`,
    alsoCooler: (degrees: string) => `${degrees}\u00a0°C cooler`,
    chartLabel: "Monthly effect of humidity, daily high, feels-like high and rainfall. The table below has the values.",
    rainyKey: "Rainy season: months with more than a twelfth of the year’s rain",
    showTable: "Show as a table",
    month: "Month",
    columns: {
      heat_index_max_c: "Feels like, daily high",
      temperature_max_c: "Air, daily high",
      humidity_pct: "Humidity",
      wind_speed_ms: "Wind",
      rainfall_mm: "Rainfall",
    },
    feelsLike: "Feels like",
    air: "Air",
    rainy: "Rainy",
    dry: "Dry",
    humidityEffect: "Humidity’s effect",
    humidityAxis: "Humidity’s effect on how hot it feels (°C)",
    temperatureAxis: "Daily high in the shade (°C)",
    rainfallAxis: "Rainfall (mm a month)",
    rainyMonth: (month: string) => `${month}, rainy season`,
    dryMonth: (month: string) => `${month}, dry season`,
  },

  methodology: {
    title: "Methodology and data sources",
    temperature: {
      title: "Ground temperature is not air temperature",
      body: "A weather station measures the **air**, in the shade, about 1.5\u00a0m above the ground. The satellite measures the **surface** it sees: roofs, asphalt, soil and treetops. In the sun, bare surfaces get far hotter than the air, so the two numbers can’t be swapped.",
      example: (city: string, ground: string, air: string) =>
        `In ${city}, the ground in mostly built-up hexagons averaged **${ground}\u00a0°C** when the satellite passed, in the middle of the morning. The air’s daily high, reached in the afternoon, averages **${air}\u00a0°C** over the year.`,
      layer:
        "The heat layer shows how each hexagon differs from the mean of all land in the municipality, including forest and farmland. It comes from cloud-free mornings in the dry season and says nothing about nights.",
    },
    hexagons: {
      title: "Why hexagons",
      /** `sizes` is a list of `size`. */
      body: (sizes: string) =>
        `Census tracts, satellite pixels and mapped trees have different shapes and sizes. Everything is joined onto one grid, Uber’s **H3**, so that it can be compared. Zooming in switches to smaller hexagons: ${sizes}.`,
      size: (area: string, level: string) => `about ${area}\u00a0km² at level ${level}`,
      satellite: "Satellite values are the average of the pixels on dry land inside the hexagon.",
      census: "Census counts are shared out by area: a hexagon that covers a third of a tract gets a third of its people and block faces.",
      trees: "Each mapped tree is counted in the hexagon it stands in.",
      empty: "Hexagons with too little land, or too few block faces, are left empty instead of showing an unreliable number.",
    },
    priority: {
      title: "Planting priority",
      body: "The score is high where the ground is hot, many people live, and there is little canopy to protect them:",
      formula: "heat above the city mean × residents per km² × share of land without canopy",
      scale: "The highest hexagon of each size is set to 100 and the others are scaled to it. Hexagons cooler than the mean score 0.",
      example: (place: string, heat: string, density: string, bare: string) =>
        `The top hexagon here is in **${place}**: ${heat} × ${density} residents per km² × ${bare}% without canopy.`,
      limits:
        "It does not know whether there is room to plant, who owns the land, or what is under the pavement. Use it to decide where to look first.",
    },
    care: {
      title: "Reading the numbers with care",
      goal: (trees: string, target: string) =>
        `**National goal:** it counts residents with at least ${trees} trees on their side of the block, in the 2022 census. The street arborization layer counts block faces with at least one tree, so its numbers are higher. The ${target}% is a goal for the whole country, not for each city.`,
      income:
        "**Income groups:** each hexagon has the average income of its household heads in the 2022 census, and the city’s hexagons are ranked into five groups. The groups compare places within one city, not people, and the same group can mean a different income in another city. Low-income areas at the edge of a city can have much canopy nearby and still few trees on the street.",
      cities:
        "**Between cities:** heat is relative to each city’s own mean and priority to its own top hexagon, so neither says which city is hotter or needs trees more. The satellite images can also be from different months.",
      correlation:
        "**Correlation:** a strong link between canopy and cooler ground doesn’t prove that trees are the only cause. Built-up areas have both fewer trees and more asphalt.",
      planting:
        "**What if we planted here:** the estimate compares places with more and less canopy inside the same neighborhoods, where at least 1,000 people live per km². The lower figure is for trees added among the buildings and streets that are there now, the higher one for trees in place of built-up ground. It is a pattern in today’s city, not a test of planting, and does not know whether there is room.",
      change: (then: string, now: string, points: string, degrees: string) =>
        `**Change since 2000:** satellite images of ${then} are compared with those of ${now}, each morning with one from nearly the same day of the year. Older satellites see plants a little differently, and that is corrected. Temperatures are measured against land that stayed wooded, so the general warming of the climate is not in them. The map shows less than ${points} points or ${degrees}\u00a0°C as little change, because images of the same years can differ by that much. In some cities the countryside is greener now too, so a gain does not always mean planting. The pixels are larger than those of canopy cover, so the two percentages are not the same.`,
      week: (trees: string) =>
        `**Heat this week:** both numbers are for the same place and hour. The sun adds to how hot it feels, and the shade figure takes that part out, because tree crowns hold back about 80% of the sun. It pictures ${trees} grown trees on the street, which is what the goal counts. It does not use canopy cover, because places that meet the goal do not always have more of it. Studies that also count heat from walls and pavement find larger differences, so this one is cautious.`,
      canopy:
        "**Canopy cover** is any dense green vegetation, so it can include tall grass and crops, and misses trees that have dropped their leaves.",
    },
    sources: (city: string) => `Data sources for ${city}`,
    code: {
      title: "Open source",
      body: "Anyone can use, change and share Arbor’s code under the **GNU AGPL 3.0** license. Changed versions that are distributed or put online must be open source too. The app comes without any warranty.",
      data: "The license covers the code. The data keeps the terms of its sources.",
      source: "Source code",
      license: "License",
    },
  },

  /**
   * What the pipeline writes into the data files, as it writes it, with # for a number that varies. Text that is
   * missing here appears in English in every language.
   */
  data: {
    unnamedArea: "Unnamed area",
    osmByOverture: "OpenStreetMap contributors, by Overture Maps",
    osm: "OpenStreetMap contributors",
    priorityInputs: "Calculated from Landsat, IBGE and Sentinel-2",
    climateModel: "Open-Meteo archive, ECMWF reanalysis",
    sampleBoundary: "Sample data: bounding box, not the municipal boundary",
    sampleTrees: "Sample data (not real measurements)",
    singleAddresses: "Single addresses",
    streetsWithAddresses: "Streets with addresses in the 2022 census.",
    unnamedStreets: "Streets without a name are left out.",
    individualTrees: "Individual trees",
    censusTract: "Census tract, area-weighted to H3",
    thermalPixels: "# m thermal, resampled to # m",
    oldThermalPixels: "# m, thermal # to # m",
    h3Cell: "H3 cell",
    climateGrid: "One point, model grid of about # km",
    syntheticCells: "Synthetic, on H3 cells",
    onlyMappedTrees: "Only trees that volunteers have mapped.",
    treesMissing: "Most of the city's trees are missing.",
    blockFaces: "Share of block faces with at least one tree.",
    residentsNearTrees: "Share of residents with # or more trees on their side of the block.",
    incomeGroups: "Average monthly income of household heads, in five groups with a fifth of the residents each.",
    canopyThreshold: "Share of land with NDVI of # or more.",
    medianImages: "Dry-season median of # images.",
    surfaceNotAir: "Ground surface temperature, not air temperature.",
    mornings: "# dry-season mornings.",
    morningsOfBoth: "# dry-season mornings of each period, from the same days of the year.",
    builtUp: "Share of land classified as built-up.",
    priorityFormula: "Heat above the city mean x population density x land without canopy.",
    priorityTop: "# is the highest cell.",
    weatherModel: "Averages of a weather model corrected with observations, not a street thermometer.",
    ibgeUnreachable: "IBGE could not be reached.",
    calibrated: "Values are generated and calibrated only to the city-wide mean.",
  },
};

export type Messages = typeof en;
