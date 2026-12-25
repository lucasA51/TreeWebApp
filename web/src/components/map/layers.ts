import type { CityData } from "@/lib/data";
import { bivariateColor, RAMPS, rampColor, type Ramp, type Rgb } from "@/components/map/colorScale";
import type { H3CellRecord, MetricKey } from "@/types/spatial";

export type HexLayerId = "arborization" | "canopy" | "heat" | "bivariate" | "priority";
export type LayerId = HexLayerId | "trees";

/** Individual trees are drawn from this zoom on. Below it, only the hexagons are. */
export const TREES_MIN_ZOOM = 14;

interface LayerInfo {
  label: string;
  description: string;
  /** The layer is offered only when the city has all of these. */
  metrics: readonly MetricKey[];
}

export interface HexLayer extends LayerInfo {
  id: HexLayerId;
  legend: Ramp | "bivariate";
  /** Null where the cell has no value. */
  color: (cell: H3CellRecord, metrics: CityData["metrics"]) => Rgb | null;
}

const rampLayer = (id: keyof typeof RAMPS, metrics: readonly [MetricKey, ...MetricKey[]], info: Omit<LayerInfo, "metrics">): HexLayer => ({
  id,
  metrics,
  ...info,
  legend: RAMPS[id],
  color: (cell) => {
    const value = cell[metrics[0]];
    return value === null ? null : rampColor(RAMPS[id], value);
  },
});

/** In drawing order: later layers cover earlier ones. */
export const HEX_LAYERS: readonly HexLayer[] = [
  rampLayer("arborization", ["street_arborization_pct"], {
    label: "Street arborization",
    description: "Block faces with at least one tree",
  }),
  rampLayer("canopy", ["canopy_cover_pct", "ndvi_mean"], {
    label: "Canopy cover",
    description: "Land under dense green vegetation (NDVI)",
  }),
  rampLayer("heat", ["uhi_anomaly_delta_t", "lst_celsius"], {
    label: "Heat island",
    description: "Ground temperature compared with the city mean",
  }),
  {
    id: "bivariate",
    label: "Canopy and heat",
    description: "Both at once, each split into thirds of the populated area",
    metrics: ["canopy_cover_pct", "uhi_anomaly_delta_t"],
    legend: "bivariate",
    color: ({ canopy_cover_pct, uhi_anomaly_delta_t }, { tercile_breaks }) => {
      const { canopy_cover_pct: canopyBreaks, uhi_anomaly_delta_t: heatBreaks } = tercile_breaks;
      if (canopy_cover_pct === null || uhi_anomaly_delta_t === null || !canopyBreaks || !heatBreaks) return null;
      return bivariateColor(canopy_cover_pct, uhi_anomaly_delta_t, canopyBreaks, heatBreaks);
    },
  },
  rampLayer("priority", ["priority_planting_score"], {
    label: "Planting priority",
    description: "Hot, crowded places with little canopy score highest",
  }),
];

export const TREES_LAYER: LayerInfo & { id: "trees" } = {
  id: "trees",
  label: "Mapped trees",
  description: "Single trees recorded in OpenStreetMap",
  metrics: ["tree_count_osm"],
};

export const isAvailable = (layer: LayerInfo, metrics: CityData["metrics"]) =>
  layer.metrics.every((metric) => metrics.available_metrics.includes(metric));

const signed = (value: number, digits: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;

/** How each metric reads in the tooltip. */
export const METRIC_TEXT: Partial<Record<MetricKey, { label: string; format: (value: number) => string }>> = {
  street_arborization_pct: { label: "Block faces with trees", format: (v) => `${v.toFixed(0)}%` },
  canopy_cover_pct: { label: "Canopy cover", format: (v) => `${v.toFixed(0)}%` },
  ndvi_mean: { label: "Mean NDVI", format: (v) => v.toFixed(2).replace("-", "−") },
  uhi_anomaly_delta_t: { label: "Versus city mean", format: (v) => `${signed(v, 1)}\u00a0°C` },
  lst_celsius: { label: "Ground temperature", format: (v) => `${v.toFixed(1)}\u00a0°C` },
  priority_planting_score: { label: "Planting priority", format: (v) => `${v.toFixed(0)} of 100` },
};
