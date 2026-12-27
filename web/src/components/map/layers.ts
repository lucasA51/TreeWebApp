import type { CityData } from "@/lib/data";
import { BIVARIATE, bivariateClass, RAMPS, rampColor, rampStep, rampSteps, type Ramp, type Rgb } from "@/components/map/colorScale";
import type { NamedMetric } from "@/i18n/createI18n";
import type { H3CellRecord, MetricKey, MetricsFile } from "@/types/spatial";

export type HexLayerId = "arborization" | "canopy" | "heat" | "bivariate" | "priority" | "income";
export type LayerId = HexLayerId | "trees";

/** Individual trees are drawn from this zoom on. Below it, only the hexagons are. */
export const TREES_MIN_ZOOM = 14;

export type TercileBreaks = MetricsFile["tercile_breaks"];

interface LayerInfo {
  /** The layer is offered only when the city has all of these. */
  metrics: readonly MetricKey[];
}

export interface HexLayer extends LayerInfo {
  id: HexLayerId;
  metrics: readonly NamedMetric[];
  legend: Ramp | "bivariate";
  /** Null where the cell has no value. */
  color: (cell: H3CellRecord, breaks: TercileBreaks) => Rgb | null;
  /** The same colors in at most nine classes, for marks that cannot each have their own. */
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
  metrics: readonly [NamedMetric, ...NamedMetric[]],
  { leftOut }: Pick<HexLayer, "leftOut"> = {},
): HexLayer {
  const ramp: Ramp = RAMPS[id];
  const [classes, bins] = ramp.stepped ? [ramp.stops.length, ramp.stops.length] : [RAMP_CLASSES, RAMP_BINS];
  const read =
    <T>(answer: (value: number) => T) =>
    (cell: H3CellRecord): T | null => {
      const value = cell[metrics[0]];
      return value === null ? null : answer(value);
    };
  return {
    id,
    metrics,
    leftOut,
    legend: ramp,
    color: read((value) => rampColor(ramp, value)),
    classColors: rampSteps(ramp, classes),
    classOf: read((value) => rampStep(ramp, value, classes)),
    binColors: rampSteps(ramp, bins),
    binOf: read((value) => (value === leftOut ? null : rampStep(ramp, value, bins))),
  };
}

const bivariateClassOf: HexLayer["classOf"] = ({ canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat }, breaks) =>
  canopy === null || heat === null || !breaks.canopy_cover_pct || !breaks.uhi_anomaly_delta_t
    ? null
    : bivariateClass(canopy, heat, breaks.canopy_cover_pct, breaks.uhi_anomaly_delta_t);

/** In drawing order: later layers cover earlier ones. */
export const HEX_LAYERS: readonly HexLayer[] = [
  rampLayer("arborization", ["street_arborization_pct"]),
  rampLayer("canopy", ["canopy_cover_pct", "ndvi_mean"]),
  rampLayer("heat", ["uhi_anomaly_delta_t", "lst_celsius"]),
  {
    id: "bivariate",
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
  rampLayer("priority", ["priority_planting_score"], { leftOut: 0 }),
  rampLayer("income", ["income_tier"]),
];

export const TREES_LAYER: LayerInfo & { id: "trees" } = {
  id: "trees",
  metrics: ["tree_count_osm"],
};

/** While a city loads, `metrics` is undefined and every layer counts as available. */
export const isAvailable = (layer: LayerInfo, metrics: CityData["metrics"] | undefined) =>
  !metrics || layer.metrics.every((metric) => metrics.available_metrics.includes(metric));

/** The layer that the legend, the plot and the tooltip explain: the highest visible one. */
export const topLayer = (layers: Record<LayerId, { visible: boolean }>, metrics: CityData["metrics"] | undefined): HexLayer | undefined =>
  HEX_LAYERS.findLast((layer) => layers[layer.id].visible && isAvailable(layer, metrics));
