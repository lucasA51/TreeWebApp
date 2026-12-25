import { cellToBoundary, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { boundsOf, type Camera, keepInside, type Point } from "@/lib/geometry";
import type { Bounds } from "@/types/spatial";

describe("boundsOf", () => {
  it("holds the whole of every cell, not only their centers", () => {
    const cells = [latLngToCell(-2.53, -44.3, 8), latLngToCell(-2.6, -44.2, 8)];
    const [west, south, east, north] = boundsOf(cells)!;
    const corners = cells.flatMap((id) => cellToBoundary(id));
    expect(corners.every(([lat, lng]) => lng >= west && lng <= east && lat >= south && lat <= north)).toBe(true);
    expect([west, east]).toEqual([Math.min(...corners.map(([, lng]) => lng)), Math.max(...corners.map(([, lng]) => lng))]);
    expect(boundsOf([])).toBeNull();
  });
});

describe("keepInside", () => {
  const bounds: Bounds = [-45, -3, -44, -2];
  const canvas: Point = [1000, 800];
  const anchor: Point = [650, 400]; // a card covers 300 pixels on the left
  const keep = (camera: Camera) => keepInside(bounds, canvas, anchor, camera);

  /** Degrees of longitude from the center to a point `pixels` to its right. */
  const degrees = (pixels: number, zoom: number) => (360 * pixels) / (512 * 2 ** zoom);

  it("leaves a camera alone that shows nothing outside", () => {
    const camera: Camera = { center: [-44.5, -2.5], zoom: 12 };
    expect(keep(camera)).toEqual(camera);
  });

  it("stops at the edge of the whole canvas, the part under the card included", () => {
    const west = keep({ center: [-50, -2.5], zoom: 12 });
    expect(west.center[0] - degrees(650, 12)).toBeCloseTo(-45, 9);
    const east = keep({ center: [-40, -2.5], zoom: 12 });
    expect(east.center[0] + degrees(350, 12)).toBeCloseTo(-44, 9);
    expect(keep({ center: [-44.5, 5], zoom: 12 }).center[1]).toBeLessThan(-2);
    expect(keep({ center: [-44.5, -9], zoom: 12 }).center[1]).toBeGreaterThan(-3);
  });

  it("zooms in until the bounds fill the canvas, and then holds still", () => {
    const camera = keep({ center: [-44.5, -2.5], zoom: 3 });
    expect(degrees(1000, camera.zoom)).toBeCloseTo(1, 9);
    expect(camera.center[0] - degrees(650, camera.zoom)).toBeCloseTo(-45, 9);
    expect(keep(camera)).toEqual(camera);
  });
});
