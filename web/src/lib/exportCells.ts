import { cellToBoundary, cellToLatLng } from "h3-js";
import type { CityData } from "@/lib/data";
import type { H3CellRecord, MetricKey } from "@/types/spatial";

export type ExportFormat = "csv" | "geojson";

export interface ExportFile {
  name: string;
  type: string;
  content: string;
}

const IDENTITY = ["h3_index", "resolution", "neighborhood_id", "neighborhood_name"] as const;

function csvField(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  // Place names come from open data. A spreadsheet would run one that starts like a formula.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(cells: H3CellRecord[], metrics: MetricKey[]): string {
  const rows = cells.map((cell) => {
    const [lat, lng] = cellToLatLng(cell.h3_index);
    return [...[...IDENTITY, ...metrics].map((key) => cell[key]), Number(lng.toFixed(6)), Number(lat.toFixed(6))];
  });
  // The byte order mark makes Excel read the accents as UTF-8.
  return `\uFEFF${[[...IDENTITY, ...metrics, "center_lng", "center_lat"], ...rows].map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`;
}

function toGeoJson(cells: H3CellRecord[], metrics: MetricKey[], { provenance }: CityData["metrics"]): string {
  return JSON.stringify({
    type: "FeatureCollection",
    provenance,
    features: cells.map((cell) => ({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [cellToBoundary(cell.h3_index, true).map((corner) => corner.map((degrees) => Number(degrees.toFixed(6))))],
      },
      properties: Object.fromEntries([...IDENTITY, ...metrics].map((key) => [key, cell[key]])),
    })),
  });
}

/** Turn the cells into a file. Its name says so if any of the metrics are sample data. */
export function exportCells(ids: readonly string[], { cells, metrics }: Pick<CityData, "cells" | "metrics">, format: ExportFormat): ExportFile {
  const records = ids.flatMap((id) => cells.get(id) ?? []);
  const available = metrics.available_metrics;
  const isSample = available.some((metric) => metrics.provenance[metric]?.is_fixture);
  const name = `${metrics.city_id}_hexagons${isSample ? "_sample-data" : ""}.${format}`;
  return format === "csv"
    ? { name, type: "text/csv;charset=utf-8", content: toCsv(records, available) }
    : { name, type: "application/geo+json", content: toGeoJson(records, available, metrics) };
}

export function saveFile({ name, type, content }: ExportFile): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers only start reading the file after this event is over.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
