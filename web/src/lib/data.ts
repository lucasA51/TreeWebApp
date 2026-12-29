import { BASE_PATH } from "@/lib/basePath";
import { decodeStreets, type StreetIndex } from "@/lib/streets";
import { noteFetch } from "@/service-worker/register";
import type {
  CityIndex,
  ClimateSeries,
  GridLevel,
  H3CellRecord,
  MetricKey,
  MetricsFile,
  NeighborhoodsFile,
  NeighborhoodSummary,
  StreetsFile,
} from "@/types/spatial";

/** Set NEXT_PUBLIC_DATA_BASE_URL to serve the data from another origin, such as an R2 bucket. */
const DATA_BASE_URL = (process.env.NEXT_PUBLIC_DATA_BASE_URL ?? `${BASE_PATH}/data`).replace(/\/$/, "");

export const METRIC_KEYS: readonly MetricKey[] = [
  "tree_count_osm",
  "street_arborization_pct",
  "ndvi_mean",
  "canopy_cover_pct",
  "green_area_per_capita_m2",
  "lst_celsius",
  "uhi_anomaly_delta_t",
  "heat_index_celsius",
  "impervious_pct",
  "population_density",
  "income_tier",
  "priority_planting_score",
  "green_change_pct",
  "heat_change_delta_t",
];

export interface CityData {
  cells: Map<string, H3CellRecord>;
  neighborhoods: NeighborhoodSummary[]; // by name
  finestResolution: H3CellRecord["resolution"];
  metrics: Omit<MetricsFile, "columns">;
}

export function cityFileUrl(cityId: string, file: string): string {
  // PMTiles needs an absolute URL.
  return new URL(`${DATA_BASE_URL}/${cityId}/${cityId}_${file}`, window.location.href).href;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  noteFetch(url);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return (await response.json()) as T;
}

export function loadCityIndex(signal: AbortSignal): Promise<CityIndex> {
  return fetchJson<CityIndex>(new URL(`${DATA_BASE_URL}/cities.json`, window.location.href).href, signal);
}

export async function loadCityData(cityId: string, signal: AbortSignal): Promise<CityData> {
  const [metrics, neighborhoods] = await Promise.all([
    fetchJson<MetricsFile>(cityFileUrl(cityId, "metrics.json"), signal),
    fetchJson<NeighborhoodsFile>(cityFileUrl(cityId, "neighborhoods.json"), signal),
  ]);
  return {
    ...decodeMetrics(metrics),
    neighborhoods: neighborhoods.neighborhoods.toSorted((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    finestResolution: neighborhoods.resolution,
  };
}

let streets: { cityId: string; index: Promise<StreetIndex> } | null = null;

/** The streets of a city, for the search. Kept for as long as the city is the last one asked for. */
export function loadStreets(cityId: string): Promise<StreetIndex> {
  if (streets?.cityId === cityId) return streets.index;
  const index = fetchJson<StreetsFile>(cityFileUrl(cityId, "streets.json")).then(decodeStreets);
  const request = { cityId, index };
  streets = request;
  index.catch(() => {
    if (streets === request) streets = null; // so that the next attempt asks again
  });
  return index;
}

export function loadClimate(cityId: string, signal: AbortSignal): Promise<ClimateSeries> {
  return fetchJson<ClimateSeries>(cityFileUrl(cityId, "climate_series.json"), signal);
}

/** Turn the columnar file into records keyed by H3 index. An absent column reads as null. */
export function decodeMetrics({ columns, ...metrics }: MetricsFile): Pick<CityData, "cells" | "metrics"> {
  if (metrics.schema_version !== 2) {
    throw new Error(`Unsupported metrics schema version ${String(metrics.schema_version)}`);
  }
  const cells = new Map<string, H3CellRecord>();
  columns.h3_index.forEach((h3_index, row) => {
    const values = Object.fromEntries(METRIC_KEYS.map((key) => [key, columns[key]?.[row] ?? null]));
    cells.set(h3_index, {
      h3_index,
      resolution: columns.resolution[row],
      neighborhood_id: columns.neighborhood_id[row],
      neighborhood_name: columns.neighborhood_name[row],
      ...values,
    } as H3CellRecord);
  });
  return { cells, metrics };
}

/** The grid level to show at a zoom: the finest one that has started. */
export function gridLevelAt(grid: GridLevel[], zoom: number): GridLevel | undefined {
  const byZoom = [...grid].sort((a, b) => a.min_zoom - b.min_zoom);
  return byZoom.findLast((level) => zoom >= level.min_zoom) ?? byZoom[0];
}
