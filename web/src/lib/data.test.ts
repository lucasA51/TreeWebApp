import type { FeatureCollection, Polygon } from "geojson";
import { latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { decodeMetrics, gridLevelAt } from "@/lib/data";
import { BIVARIATE, bivariateClass, CHANGE, INCOME_HEAT, RAMPS, rampColor, rampStep } from "@/components/map/colorScale";
import { HEX_LAYERS } from "@/components/map/layers";
import { exportCells } from "@/lib/exportCells";
import { pointsInArea } from "@/lib/geometry";
import type { GridLevel, H3CellRecord, MetricsFile, Provenance } from "@/types/spatial";

const file: MetricsFile = {
  schema_version: 2,
  city_id: "test",
  available_metrics: ["street_arborization_pct"],
  tercile_breaks: { canopy_cover_pct: [40, 80], uhi_anomaly_delta_t: [-1, 1] },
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

describe("colors", () => {
  it("spans each ramp and clamps out-of-range values", () => {
    for (const ramp of Object.values(RAMPS)) {
      expect(rampColor(ramp, -999)).toEqual(ramp.stops[0]);
      expect(rampColor(ramp, 999)).toEqual(ramp.stops.at(-1));
    }
  });

  it("puts the city mean on the neutral middle of the heat ramp", () => {
    expect(rampColor(RAMPS.heat, 0)).toEqual(RAMPS.heat.stops[3]);
  });

  it("splits a ramp into equal steps, ends included", () => {
    expect([0, 11, 12, 100].map((value) => rampStep(RAMPS.canopy, value, 9))).toEqual([0, 0, 1, 8]);
  });

  it("gives hot, low-income cells the yellow corner, and cool, high-income ones the violet corner", () => {
    const layer = HEX_LAYERS.find(({ id }) => id === "incomeHeat")!;
    const classOf = (income_tier: number | null, uhi_anomaly_delta_t: number | null) =>
      layer.classOf({ income_tier, uhi_anomaly_delta_t } as H3CellRecord, { uhi_anomaly_delta_t: [-1, 1] });
    expect([1, 2, 3, 4, 5].map((tier) => classOf(tier, 5))).toEqual([6, 6, 7, 8, 8]);
    expect(classOf(5, -5)).toBe(2);
    expect([classOf(null, 5), classOf(1, null)]).toEqual([null, null]);
    expect([INCOME_HEAT[6], INCOME_HEAT[2]]).toEqual([[200, 160, 14], [101, 80, 229]]);
  });

  it("gives hot and bare cells the magenta corner, and cool and leafy ones the green corner", () => {
    const colorOf = (canopy: number, heat: number) => BIVARIATE[bivariateClass(canopy, heat, [40, 80], [-1, 1])];
    expect(colorOf(10, 5)).toEqual([222, 116, 229]);
    expect(colorOf(95, -5)).toEqual([55, 127, 69]);
  });

  it("gives cells that lost green and got hotter the red corner, and the opposite the turquoise one", () => {
    const layer = HEX_LAYERS.find(({ id }) => id === "change")!;
    const classOf = (green_change_pct: number | null, heat_change_delta_t: number | null) =>
      layer.classOf({ green_change_pct, heat_change_delta_t } as H3CellRecord, { green_change_pct: [-10, 10], heat_change_delta_t: [-1.5, 1.5] });
    expect([classOf(-30, 4), classOf(0, 0), classOf(30, -4), classOf(null, 4), classOf(-30, null)]).toEqual([6, 4, 2, null, null]);
    expect([CHANGE[6], CHANGE[2]]).toEqual([[253, 47, 29], [21, 215, 224]]);
  });

  it("draws nothing for a cell without data, in every layer", () => {
    const { cells, metrics } = decodeMetrics(file);
    expect(HEX_LAYERS.map((layer) => layer.color(cells.get("b")!, metrics.tercile_breaks))).toEqual(HEX_LAYERS.map(() => null));
  });
});

describe("pointsInArea", () => {
  const points = Float64Array.from([10, 5, 50, 1, 90, -4]);
  it("finds the points inside a box, edges included", () => {
    expect(pointsInArea(points, { type: "rect", x: [0, 50], y: [1, 9] })).toEqual([0, 1]);
  });
  it("finds the points inside a concave lasso", () => {
    const corners = [[0, 9], [100, 9], [100, -9], [80, -9], [80, 3], [0, 3]] as const;
    expect(pointsInArea(points, { type: "polygon", corners })).toEqual([0, 2]);
  });
});

describe("exportCells", () => {
  const id = latLngToCell(10, 20, 9);
  const data = decodeMetrics({
    ...file,
    columns: { h3_index: [id], resolution: [9], neighborhood_id: ["x"], neighborhood_name: ['=Vila "São, João"'], street_arborization_pct: [null] },
  });

  it("writes CSV with accents, quoting, blanks for missing values and no live formulas", () => {
    const { name, content } = exportCells([id, "unknown"], data, "csv");
    const [header, row, end] = content.split("\r\n");
    expect(name).toBe("test_hexagons.csv");
    expect(header).toBe("\uFEFFh3_index,resolution,neighborhood_id,neighborhood_name,street_arborization_pct,center_lng,center_lat");
    expect(row).toMatch(new RegExp(`^${id},9,x,"'=Vila ""São, João""",,20\\.\\d+,(9|10)\\.\\d+$`));
    expect(end).toBe("");
  });

  it("writes closed GeoJSON polygons, and says when a metric is sample data", () => {
    const provenance = { street_arborization_pct: { is_fixture: true } as Provenance };
    const { name, content } = exportCells([id], { ...data, metrics: { ...data.metrics, provenance } }, "geojson");
    const { features } = JSON.parse(content) as FeatureCollection<Polygon>;
    const ring = features[0]!.geometry.coordinates[0]!;
    expect(name).toBe("test_hexagons_sample-data.geojson");
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]);
    expect(features[0]!.properties).toMatchObject({ h3_index: id, street_arborization_pct: null });
  });
});
