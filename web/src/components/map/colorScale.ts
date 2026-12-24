import type { MetricKey } from "@/types/spatial";

export type Rgb = readonly [number, number, number];

/** Viridis: perceptually uniform and colorblind-safe. Bright means more. */
export const VIRIDIS: readonly Rgb[] = [
  [68, 1, 84],
  [71, 44, 122],
  [59, 81, 139],
  [44, 113, 142],
  [33, 144, 141],
  [39, 173, 129],
  [92, 200, 99],
  [170, 220, 50],
  [253, 231, 37],
];

export interface MetricDisplay {
  label: string;
  description: string;
  domain: readonly [number, number];
  unit: string;
}

/** Display settings for the metrics that have a layer. */
export const METRIC_DISPLAY: Partial<Record<MetricKey, MetricDisplay>> = {
  street_arborization_pct: {
    label: "Street arborization",
    description: "Block faces with at least one tree",
    domain: [0, 100],
    unit: "%",
  },
};

const FILL_ALPHA = 200;

export function metricColor(value: number, [min, max]: readonly [number, number]): [number, number, number, number] {
  const last = VIRIDIS.length - 1;
  const position = Math.min(Math.max((value - min) / (max - min), 0), 1) * last;
  const index = Math.min(Math.floor(position), last - 1);
  const low = VIRIDIS[index]!;
  const high = VIRIDIS[index + 1]!;
  const mix = (channel: 0 | 1 | 2) => Math.round(low[channel] + (high[channel] - low[channel]) * (position - index));
  return [mix(0), mix(1), mix(2), FILL_ALPHA];
}

export const VIRIDIS_CSS = `linear-gradient(to right, ${VIRIDIS.map((c) => `rgb(${c.join(" ")})`).join(", ")})`;
