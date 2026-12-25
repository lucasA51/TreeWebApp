import { cellToLatLng, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { correlate, ranks } from "@/lib/stats";
import type { H3CellRecord } from "@/types/spatial";
import { type ScopeQuery, StatsEngine } from "@/workers/statsEngine";

const X = [0, 0, 5, 12, 12, 30, 55, 80, 80, 100];
const Y = [6.1, 4.8, 5.2, 4.8, 3.0, 2.2, 2.9, -1.5, 0.4, -3.3];
const floats = (values: number[]) => Float64Array.from(values);

describe("correlate", () => {
  it("matches scipy.stats.linregress and spearmanr, ties included", () => {
    const result = correlate(floats(X), floats(Y))!;
    expect(result.n).toBe(10);
    expect(result.pearson).toBeCloseTo(-0.940748893519277, 12);
    expect(result.spearman).toBeCloseTo(-0.9448030564181317, 12);
    expect(result.r2).toBeCloseTo(0.8850084806577441, 12);
    expect(result.slope).toBeCloseTo(-0.07608502421381722, 12);
    expect(result.intercept).toBeCloseTo(5.305579905596764, 12);
    expect(result.xRange).toEqual([0, 100]);
  });

  it("averages tied ranks", () => {
    expect([...ranks(floats([10, 20, 10, 30]))]).toEqual([1.5, 3, 1.5, 4]);
  });

  it("has no answer for two points, or when one value never varies", () => {
    expect(correlate(floats([1, 2]), floats([3, 4]))).toBeNull();
    expect(correlate(floats([5, 5, 5]), floats([1, 2, 3]))).toBeNull();
  });
});

describe("StatsEngine", () => {
  const at = (lat: number, lng: number, resolution: 8 | 9, neighborhood_id: string, x: number | null, y: number | null) =>
    ({ h3_index: latLngToCell(lat, lng, resolution), resolution, neighborhood_id, canopy_cover_pct: x, uhi_anomaly_delta_t: y, priority_planting_score: null }) as H3CellRecord;
  const cells = [
    at(10.0, 20.0, 9, "a", 10, 5),
    at(10.1, 20.1, 9, "a", 50, 1),
    at(10.2, 20.2, 9, "b", 90, -4),
    at(10.1, 20.1, 8, "b", 40, 2),
    at(10.15, 20.15, 9, "b", null, 2),
  ];
  const engine = new StatsEngine();
  engine.load(cells, { canopy_cover_pct: [40, 80], uhi_anomaly_delta_t: [-1, 1] });
  const everywhere: ScopeQuery = { bounds: [19, 9, 21, 11], resolution: 9, neighborhoodId: null, selectedIds: new Set(), colorBy: null };

  it("keeps the cells of one resolution that have both values", () => {
    const view = engine.query(everywhere);
    expect(view.ids).toEqual([0, 1, 2].map((i) => cells[i]!.h3_index));
    expect([...view.points]).toEqual([10, 5, 50, 1, 90, -4]);
    expect(view.stats?.n).toBe(3);
    expect(view.yRange).toEqual([-4, 5]);
    // The cell without canopy still counts as in scope, and in the average temperature.
    expect(view.cellCount).toBe(4);
    expect(view.averages).toEqual({ canopy_cover_pct: 50, uhi_anomaly_delta_t: 1, priority_planting_score: null });
    expect(engine.cellIds(everywhere)).toEqual([0, 1, 2, 4].map((i) => cells[i]!.h3_index));
  });

  it("filters by the cell's center, or by neighborhood wherever the map is and however far out", () => {
    const [lat, lng] = cellToLatLng(cells[1]!.h3_index);
    const bounds: [number, number, number, number] = [lng - 0.01, lat - 0.01, lng + 0.01, lat + 0.01];
    expect(engine.query({ ...everywhere, bounds }).ids).toEqual([cells[1]!.h3_index]);
    expect(engine.query({ ...everywhere, bounds, resolution: 8, neighborhoodId: "b" }).ids).toEqual([cells[2]!.h3_index]);
  });

  it("takes the cell under the middle of a view that holds no cell's center", () => {
    const [lat, lng] = cellToLatLng(cells[1]!.h3_index);
    const view = engine.query({ ...everywhere, bounds: [lng + 0.0002, lat + 0.0002, lng + 0.0004, lat + 0.0004] });
    expect(view.cellCount).toBe(1);
    expect(view.averages).toEqual({ canopy_cover_pct: 50, uhi_anomaly_delta_t: 1, priority_planting_score: null });
  });

  it("sorts the cells by their color class on the map", () => {
    // The classes are 6, 7 and 2 in the order of `cells`: a value on a limit belongs to the third above it.
    const { ids, points, classStarts } = engine.query({ ...everywhere, colorBy: "bivariate" });
    expect(ids).toEqual([2, 0, 1].map((i) => cells[i]!.h3_index));
    expect([...points]).toEqual([90, -4, 10, 5, 50, 1]);
    expect(classStarts).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 3, 3, 3]);
    // Without a layer, every cell is in the last class.
    expect(engine.query(everywhere).classStarts).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]);
  });

  it("counts every cell in scope on the legend of the colored layer", () => {
    const histogram = (colorBy: ScopeQuery["colorBy"], resolution: 8 | 9 = 9) => engine.query({ ...everywhere, colorBy, resolution }).histogram;
    const filled = (counts: readonly number[]) => Object.fromEntries(counts.flatMap((count, bin) => (count > 0 ? [[bin, count]] : [])));

    // 25 steps of 4 points each, and of 0.48 degrees from -6. The cell without canopy still has a temperature.
    const canopy = histogram("canopy")!;
    expect(canopy.layerId).toBe("canopy");
    expect(canopy.counts).toHaveLength(25);
    expect(filled(canopy.counts)).toEqual({ 2: 1, 12: 1, 22: 1 });
    expect(filled(histogram("heat")!.counts)).toEqual({ 4: 1, 14: 1, 16: 1, 22: 1 });
    expect(histogram("bivariate")!.counts).toEqual([0, 0, 1, 0, 0, 0, 1, 1, 0]);
    expect(histogram(null)).toBeNull();
  });

  it("leaves the many hexagons with a priority of 0 out of its histogram", () => {
    const scored = new StatsEngine();
    scored.load([0, 0, 1, 100].map((score, i) => ({ ...cells[i]!, resolution: 9, priority_planting_score: score })), {});
    const { counts } = scored.query({ ...everywhere, colorBy: "priority" }).histogram!;
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(2);
    expect([counts[2], counts[24]]).toEqual([1, 1]);
  });

  it("reports the selected cells apart", () => {
    const view = engine.query({ ...everywhere, selectedIds: new Set([cells[2]!.h3_index, "elsewhere"]) });
    expect([...view.selectedPoints]).toEqual([90, -4]);
    expect(view.selectedStats).toBeNull();
    expect(view.stats?.n).toBe(3);
  });
});
