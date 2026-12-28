/**
 * The data contract between the ETL and the client. CityConfig and H3CellMetrics are locked:
 * etl/tests/test_pipeline.py fails if H3CellMetrics and the ETL's field list drift apart.
 */

export type Bounds = [number, number, number, number]; // [minLng, minLat, maxLng, maxLat]

export interface CityConfig {
  id: string;
  name: string;
  ibge_code: string;
  center: [number, number]; // [lng, lat]
  zoom: number;
  bbox: Bounds;
}

export interface H3CellMetrics {
  h3_index: string;
  resolution: 8 | 9;
  neighborhood_id: string;
  neighborhood_name: string;
  // Greenery & canopy
  tree_count_osm: number; // Count of OSM natural=tree nodes
  street_arborization_pct: number; // % of IBGE Censo 2022 block-faces with >= 1 tree
  ndvi_mean: number; // Sentinel-2 mean NDVI [-1, 1]
  canopy_cover_pct: number; // MapBiomas / NDVI thresholded canopy % [0, 100]
  green_area_per_capita_m2: number; // m² per inhabitant
  // Thermal & climate
  lst_celsius: number; // Landsat 8/9 Land Surface Temperature (°C)
  uhi_anomaly_delta_t: number; // Cell LST minus municipal mean LST (°C)
  heat_index_celsius: number; // Perceived temperature combining LST + humidity
  // Urban context & actionability
  impervious_pct: number; // Built-up / asphalt surface % [0, 100]
  population_density: number; // Inhabitants per km² (IBGE)
  income_tier: 1 | 2 | 3 | 4 | 5; // IBGE census tract socioeconomic quintile
  priority_planting_score: number; // Normalized [0, 100]: Heat Anomaly * Pop Density * (1 - Canopy)
}

/** What the pipeline adds to a cell about its past. Apart from `H3CellMetrics`, so that the locked contract stays as it is. */
export interface H3CellChange {
  green_change_pct: number; // Points of land under dense green vegetation, 2024-2026 minus 1999-2003 (Landsat)
  heat_change_delta_t: number; // How much more the ground warmed than land that stayed wooded (°C)
}

type CellMetrics = H3CellMetrics & H3CellChange;
export type CellIdentityKey = "h3_index" | "resolution" | "neighborhood_id" | "neighborhood_name";
export type MetricKey = Exclude<keyof CellMetrics, CellIdentityKey>;

/** A loaded cell. A metric is null where its source has no value, or is not ingested yet. */
export type H3CellRecord = Pick<H3CellMetrics, CellIdentityKey> & {
  [K in MetricKey]: CellMetrics[K] | null;
};

export interface Provenance {
  source: string;
  url: string | null;
  license: string | null;
  capture_date: string | null;
  retrieved_at: string;
  is_fixture: boolean; // true: generated sample data, not measurements
  spatial_resolution?: string;
  note?: string;
}

/** The places where a fifth of the residents live, by income. Canopy and heat are averages over residents. */
export interface IncomeGroup {
  tier: H3CellMetrics["income_tier"];
  income_brl: number; // mean monthly income of household heads
  residents: number;
  canopy_cover_pct: number | null;
  uhi_anomaly_delta_t: number | null;
  residents_near_trees_pct: number | null; // as in NeighborhoodSummary
}

/** How much cooler the ground is per 10 points more canopy, in °C: with the built-up share held constant, or not. */
export interface CanopyCooling {
  low: number;
  high: number;
}

/** What became of the land where people live, since the first period. The shares of all kinds add up to 100. */
export interface LandSince {
  kind: "lost" | "gained" | "kept" | "bare"; // its green. "bare" had none in either period
  share_pct: number;
  heat_change_delta_t: number | null; // as in H3CellChange
}

/** <city>_metrics.json: one array per field, all in the same cell order. */
export interface MetricsFile {
  schema_version: 2;
  city_id: string;
  available_metrics: MetricKey[];
  /** The two split points of a scale's three levels: between thirds, or for a change, where it counts as one. */
  tercile_breaks: Partial<Record<MetricKey, [number, number]>>;
  /** From the lowest income to the highest. Empty without income data, and absent from a copy stored before it was added. */
  income_groups?: IncomeGroup[];
  /** Null where the data shows no cooling, and absent from a copy stored before it was added. */
  canopy_cooling?: CanopyCooling | null;
  /** Empty without images of both periods, and absent from a copy stored before it was added. */
  land_since?: LandSince[];
  provenance: Partial<Record<MetricKey, Provenance>>;
  context_provenance: Record<string, Provenance>;
  columns: { [K in CellIdentityKey]: H3CellMetrics[K][] } & {
    [K in MetricKey]?: (CellMetrics[K] | null)[];
  };
}

/** Averages over the finest cells of one neighborhood. Null where none of them has a value. */
export interface NeighborhoodSummary {
  id: string;
  name: string;
  cell_count: number;
  population: number | null;
  canopy_cover_pct: number | null;
  uhi_anomaly_delta_t: number | null;
  street_arborization_pct: number | null; // over all block faces of the neighborhood
  residents_near_trees_pct: number | null; // residents with enough trees around their home for the national goal
  tree_goal_gap_pct: number | null; // points below the goal's target_pct, or 0
  priority_planting_score: number | null;
  green_then_pct: number | null; // land under dense green vegetation in the first period (Landsat)
  green_change_pct: number | null; // points more or less than that now
  heat_change_delta_t: number | null;
  top_priority_cells: string[]; // highest first
}

/** <city>_neighborhoods.json. */
export interface NeighborhoodsFile {
  schema_version: 2;
  city_id: string;
  resolution: H3CellMetrics["resolution"];
  /** Null with sample data. The client reads the same figures for every city from cities.json. */
  tree_goal: { city_pct: number; city_residents: number; country_pct: number } | null;
  neighborhoods: NeighborhoodSummary[];
}

/** <city>_streets.json: one array per field, all in the same street order. */
export interface StreetsFile {
  schema_version: 2;
  city_id: string;
  provenance: Provenance;
  precision: number; // decimals of a degree in one step of `points`
  places: string[]; // neighborhoods, as the census addresses give them
  columns: {
    name: string[];
    place: number[]; // position in `places`
    /** Steps east and north in turn: from 0, 0 to an address in one hexagon of the street, then on to the next one. */
    points: number[][];
  };
}

/** Each value describes one month. "max" is the mean of that month's daily maxima. */
export interface ClimateValues {
  temperature_c: number;
  temperature_max_c: number;
  heat_index_max_c: number; // US National Weather Service heat index, from air temperature and humidity
  humidity_pct: number;
  wind_speed_ms: number;
  rainfall_mm: number; // monthly total
}

/** <city>_climate_series.json. */
export interface ClimateSeries {
  schema_version: 2;
  city_id: string;
  provenance: Provenance;
  monthly: (ClimateValues & { month: string })[]; // "2016-01" onward
  /** January to December, averaged across the years of `monthly`. */
  climatology: (ClimateValues & { month: number; is_rainy: boolean })[];
}

/** Which H3 resolution the tiles hold at which zooms. */
export interface GridLevel {
  resolution: H3CellMetrics["resolution"];
  min_zoom: number;
  max_zoom: number;
}

/** Brazil's goal for trees near homes, and how far the country and each city are. */
export interface TreeGoalProgress {
  target_pct: number; // of residents with at least min_trees around their home
  min_trees: number;
  year: number;
  url: string;
  country_pct: number | null;
  cities: Record<string, { pct: number; residents: number }>;
}

/** cities.json, generated from etl/config/cities.yaml. */
export interface CityIndex {
  default_city: string;
  grid: GridLevel[];
  tree_goal?: TreeGoalProgress; // absent from a copy stored for offline use before the goal was added
  cities: CityConfig[];
}
