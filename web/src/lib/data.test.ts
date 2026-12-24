import { describe, expect, it } from "vitest";
import { decodeMetrics, gridLevelAt } from "@/lib/data";
import { metricColor, VIRIDIS } from "@/components/map/colorScale";
import type { GridLevel, MetricsFile } from "@/types/spatial";

const file: MetricsFile = {
  schema_version: 1,
  city_id: "test",
  available_metrics: ["street_arborization_pct"],
  provenance: {},
  context_provenance: {},
  columns: {
    h3_index: ["a", "b"],
    resolution: [8, 9],
    neighborhood_id: ["x", "y"],
    neighborhood_name: ["X", "Y"],
    street_arborization_pct: [0, null],
  },
};

describe("decodeMetrics", () => {
  it("keeps zero distinct from missing, and reads absent columns as null", () => {
    const { cells } = decodeMetrics(file);
    expect(cells.get("a")).toMatchObject({ resolution: 8, street_arborization_pct: 0, lst_celsius: null });
    expect(cells.get("b")?.street_arborization_pct).toBeNull();
  });
});

describe("gridLevelAt", () => {
  const grid: GridLevel[] = [
    { resolution: 9, min_zoom: 12, max_zoom: 12 },
    { resolution: 8, min_zoom: 6, max_zoom: 11 },
  ];
  it("switches at the finer level's first zoom and clamps outside the range", () => {
    expect([3, 11.99, 12, 18].map((zoom) => gridLevelAt(grid, zoom)?.resolution)).toEqual([8, 8, 9, 9]);
  });
});

describe("metricColor", () => {
  it("spans the ramp and clamps out-of-range values", () => {
    expect(metricColor(-5, [0, 100]).slice(0, 3)).toEqual(VIRIDIS[0]);
    expect(metricColor(500, [0, 100]).slice(0, 3)).toEqual(VIRIDIS.at(-1));
  });
});
