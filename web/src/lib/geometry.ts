import { cellToLatLng } from "h3-js";
import type { Bounds } from "@/types/spatial";

export type Point = readonly [number, number];

/** An area drawn on the scatter plot, in data units. */
export type BrushArea = { type: "rect"; x: Point; y: Point } | { type: "polygon"; corners: readonly Point[] };

function inPolygon(x: number, y: number, corners: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [xi, yi] = corners[i]!;
    const [xj, yj] = corners[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Positions of the points inside the area. `points` alternates x and y. */
export function pointsInArea(points: Float64Array, area: BrushArea): number[] {
  const hits: number[] = [];
  for (let i = 0; i < points.length / 2; i++) {
    const x = points[2 * i]!;
    const y = points[2 * i + 1]!;
    const inside =
      area.type === "rect"
        ? x >= area.x[0] && x <= area.x[1] && y >= area.y[0] && y <= area.y[1]
        : inPolygon(x, y, area.corners);
    if (inside) hits.push(i);
  }
  return hits;
}

/** Bounds of the cells' centers. Null for no cells. */
export function boundsOf(cellIds: readonly string[]): Bounds | null {
  if (cellIds.length === 0) return null;
  const centers = cellIds.map((id) => cellToLatLng(id));
  const lats = centers.map(([lat]) => lat);
  const lngs = centers.map(([, lng]) => lng);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
