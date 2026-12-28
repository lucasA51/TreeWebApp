import { cellArea, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import type { CityData } from "@/lib/data";
import { estimatePlanting, maxAdded, plantCell } from "@/lib/planting";
import { plantingCells, selectHoveredCell, selectPlanted, useMapStore } from "@/store/useMapStore";
import type { H3CellRecord } from "@/types/spatial";

const COOLING = { low: 0.4, high: 0.6 };

const cell = (lat: number, canopy: number | null, heat: number | null, more: Partial<H3CellRecord> = {}) =>
  ({
    h3_index: latLngToCell(lat, 20, more.resolution ?? 9),
    resolution: 9,
    neighborhood_id: "a",
    canopy_cover_pct: canopy,
    uhi_anomaly_delta_t: heat,
    lst_celsius: heat === null ? null : 30 + heat,
    ndvi_mean: 0.3,
    priority_planting_score: 50,
    ...more,
  }) as H3CellRecord;

describe("plantCell", () => {
  it("adds canopy and cools the ground by the middle of the estimate", () => {
    const planted = plantCell(cell(10, 20, 4), 40, COOLING);
    expect(planted.canopy_cover_pct).toBe(60);
    expect(planted.uhi_anomaly_delta_t).toBeCloseTo(2);
    expect(planted.lst_celsius).toBeCloseTo(32);
    expect(planted.priority_planting_score).toBeCloseTo(50 * (2 / 4) * (40 / 80)); // heat and bare land both halved
  });

  it("stops at full cover, and scores nothing at or below the city mean", () => {
    expect(plantCell(cell(10, 90, 4), 40, COOLING)).toMatchObject({ canopy_cover_pct: 100, uhi_anomaly_delta_t: 3.5, priority_planting_score: 0 });
    expect(plantCell(cell(10, 20, 0.5), 40, COOLING).priority_planting_score).toBe(0);
    expect(plantCell(cell(10, 100, -3), 40, COOLING)).toMatchObject({ uhi_anomaly_delta_t: -3, priority_planting_score: 0 });
  });

  it("leaves a hexagon without the values as it is", () => {
    const empty = cell(10, null, 4);
    expect(plantCell(empty, 40, COOLING)).toBe(empty);
  });
});

describe("estimatePlanting", () => {
  it("averages the hexagons that have values, and counts what full ones cannot take", () => {
    const cells = [cell(10, 20, 4), cell(10.1, 90, 0), cell(10.2, null, 9)];
    const { canopy, heat, cooling, trees } = estimatePlanting(cells, 30, COOLING)!;
    expect(canopy).toEqual({ now: 55, planted: 75 }); // 30 and 10 points more
    expect(heat.now).toBe(2);
    expect(heat.planted).toBeCloseTo(1);
    expect(cooling.low).toBeCloseTo(0.8);
    expect(cooling.high).toBeCloseTo(1.2);
    const added = 0.3 * cellArea(cells[0]!.h3_index, "m2") + 0.1 * cellArea(cells[1]!.h3_index, "m2");
    expect(trees).toBeCloseTo(added / (Math.PI * 16));
    expect(estimatePlanting([cells[2]!], 30, COOLING)).toBeNull();
  });

  it("offers no more than fits", () => {
    expect([0, 50, 72, 100].map(maxAdded)).toEqual([50, 50, 30, 0]);
  });
});

describe("the planted area", () => {
  const [small, large, other] = [cell(10, 20, 4), cell(10, 20, 4, { resolution: 8 }), cell(10.2, 20, 4, { neighborhood_id: "b" })];
  const cityData = {
    cells: new Map([small, large, other].map((each) => [each.h3_index, each])),
    neighborhoods: [],
    finestResolution: 9,
    metrics: { canopy_cooling: COOLING },
  } as unknown as CityData;
  const { getState, setState } = useMapStore;

  it("is the selection, or else the neighborhood in every hexagon size", () => {
    setState({ cityData, neighborhoodId: "a", selectedIds: new Set() });
    expect(plantingCells(getState())).toEqual([small, large]);
    getState().setSelected([other.h3_index]);
    expect(plantingCells(getState())).toEqual([other]);
  });

  it("changes what the map reads of its hexagons only, and ends with the area", () => {
    setState({ cityData, neighborhoodId: "a", selectedIds: new Set(), addedCanopy: 20 });
    expect([...selectPlanted(getState()).keys()]).toEqual([small.h3_index, large.h3_index]);
    expect(selectPlanted(getState())).toBe(selectPlanted({ ...getState() })); // or every pointer move would color the map again
    getState().setHovered(small.h3_index, "map");
    expect(selectHoveredCell(getState())?.canopy_cover_pct).toBe(40);
    getState().setHovered(other.h3_index, "map");
    expect(selectHoveredCell(getState())).toBe(other);
    getState().setNeighborhood(null);
    expect(getState().addedCanopy).toBe(0);
    expect(selectPlanted(getState()).size).toBe(0);
  });
});
