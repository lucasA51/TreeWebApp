import type { CityData } from "@/lib/data";
import { BIVARIATE, bivariateClass, RAMPS, rampColor, rampStep, rampSteps, type Ramp, type Rgb } from "@/components/map/colorScale";
import type { H3CellRecord, MetricKey, MetricsFile } from "@/types/spatial";

export type HexLayerId = "arborization" | "canopy" | "heat" | "bivariate" | "priority";
export type LayerId = HexLayerId | "trees";

/** Individual trees are drawn from this zoom on. Below it, only the hexagons are. */
export const TREES_MIN_ZOOM = 14;

export type TercileBreaks = MetricsFile["tercile_breaks"];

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
  color: (cell: H3CellRecord, breaks: TercileBreaks) => Rgb | null;
  /** The same colors in nine classes, for marks that cannot each have their own. */
  classColors: readonly Rgb[];
  classOf: (cell: H3CellRecord, breaks: TercileBreaks) => number | null;
  /** The steps of the legend that cells are counted in. */
  binColors: readonly Rgb[];
  binOf: (cell: H3CellRecord, breaks: TercileBreaks) => number | null;
  /** A value that the bins leave out, because so many cells have it that the other bars would be flat. */
  leftOut?: number;
}

const RAMP_CLASSES = 9;
/** The legend's bars are then exactly 10 pixels wide, and the city mean stands in the middle of one. */
const RAMP_BINS = 25;

function rampLayer(
  id: keyof typeof RAMPS,
  metrics: readonly [MetricKey, ...MetricKey[]],
  info: Pick<HexLayer, "label" | "description" | "leftOut">,
): HexLayer {
  const ramp: Ramp = RAMPS[id];
  const read =
    <T>(answer: (value: number) => T) =>
    (cell: H3CellRecord): T | null => {
      const value = cell[metrics[0]];
      return value === null ? null : answer(value);
    };
  return {
    id,
    metrics,
    ...info,
    legend: ramp,
    color: read((value) => rampColor(ramp, value)),
    classColors: rampSteps(ramp, RAMP_CLASSES),
    classOf: read((value) => rampStep(ramp, value, RAMP_CLASSES)),
    binColors: rampSteps(ramp, RAMP_BINS),
    binOf: read((value) => (value === info.leftOut ? null : rampStep(ramp, value, RAMP_BINS))),
  };
}

const bivariateClassOf: HexLayer["classOf"] = ({ canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat }, breaks) =>
  canopy === null || heat === null || !breaks.canopy_cover_pct || !breaks.uhi_anomaly_delta_t
    ? null
    : bivariateClass(canopy, heat, breaks.canopy_cover_pct, breaks.uhi_anomaly_delta_t);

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
    description: "Both, in thirds of the populated area",
    metrics: ["canopy_cover_pct", "uhi_anomaly_delta_t"],
    legend: "bivariate",
    color: (cell, breaks) => {
      const cls = bivariateClassOf(cell, breaks);
      return cls === null ? null : BIVARIATE[cls]!;
    },
    classColors: BIVARIATE,
    classOf: bivariateClassOf,
    binColors: BIVARIATE,
    binOf: bivariateClassOf,
  },
  rampLayer("priority", ["priority_planting_score"], {
    label: "Planting priority",
    description: "Hot, crowded places with little canopy score highest",
    leftOut: 0,
  }),
];

export const TREES_LAYER: LayerInfo & { id: "trees" } = {
  id: "trees",
  label: "Mapped trees",
  description: "Single trees recorded in OpenStreetMap",
  metrics: ["tree_count_osm"],
};

/** While a city loads, `metrics` is undefined and every layer counts as available. */
export const isAvailable = (layer: LayerInfo, metrics: CityData["metrics"] | undefined) =>
  !metrics || layer.metrics.every((metric) => metrics.available_metrics.includes(metric));

/** The layer that the legend, the plot and the tooltip explain: the highest visible one. */
export const topLayer = (layers: Record<LayerId, { visible: boolean }>, metrics: CityData["metrics"] | undefined): HexLayer | undefined =>
  HEX_LAYERS.findLast((layer) => layers[layer.id].visible && isAvailable(layer, metrics));

export const signed = (value: number, digits: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;

/** How each metric reads in the tooltip. */
export const METRIC_TEXT: Partial<Record<MetricKey, { label: string; format: (value: number) => string }>> = {
  street_arborization_pct: { label: "Block faces with trees", format: (v) => `${v.toFixed(0)}%` },
  canopy_cover_pct: { label: "Canopy cover", format: (v) => `${v.toFixed(0)}%` },
  ndvi_mean: { label: "Mean NDVI", format: (v) => v.toFixed(2).replace("-", "−") },
  uhi_anomaly_delta_t: { label: "Versus city mean", format: (v) => `${signed(v, 1)}\u00a0°C` },
  lst_celsius: { label: "Ground temperature", format: (v) => `${v.toFixed(1)}\u00a0°C` },
  priority_planting_score: { label: "Planting priority", format: (v) => `${v.toFixed(0)} of 100` },
};
