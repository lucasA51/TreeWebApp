import { cellToBoundary } from "h3-js";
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

/** Bounds around the whole cells. Null for no cells. */
export function boundsOf(cellIds: readonly string[]): Bounds | null {
  if (cellIds.length === 0) return null;
  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const id of cellIds) {
    for (const [lat, lng] of cellToBoundary(id)) {
      bounds[0] = Math.min(bounds[0], lng);
      bounds[1] = Math.min(bounds[1], lat);
      bounds[2] = Math.max(bounds[2], lng);
      bounds[3] = Math.max(bounds[3], lat);
    }
  }
  return bounds;
}

export interface Camera {
  center: Point; // [lng, lat]
  zoom: number;
}

const WORLD_PIXELS = 512; // across the whole world at zoom 0, as MapLibre counts them

/** Web Mercator, with the world from 0 to 1 and y pointing south. */
const project = ([lng, lat]: Point): Point => [(lng + 180) / 360, 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)];
const unproject = ([x, y]: Point): Point => [360 * x - 180, (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * y)))];

/**
 * The nearest camera whose whole canvas lies inside the bounds. `anchor` is where the camera's center stands on the
 * canvas, in pixels from its top left corner. That is not the middle of the canvas where cards cover one side of it.
 */
export function keepInside([west, south, east, north]: Bounds, canvas: Point, anchor: Point, { center, zoom }: Camera): Camera {
  const topLeft = project([west, north]);
  const bottomRight = project([east, south]);
  const span = (axis: 0 | 1) => bottomRight[axis] - topLeft[axis];
  const lowestZoom = Math.log2(Math.max(canvas[0] / span(0), canvas[1] / span(1)) / WORLD_PIXELS);
  const nearestZoom = Math.max(zoom, lowestZoom);

  const world = WORLD_PIXELS * 2 ** nearestZoom;
  const [x, y] = project(center);
  const clamp = (value: number, axis: 0 | 1) =>
    Math.min(Math.max(value, topLeft[axis] + anchor[axis] / world), bottomRight[axis] - (canvas[axis] - anchor[axis]) / world);
  const nearest: Point = [clamp(x, 0), clamp(y, 1)];
  // Projecting back and forth moves the last digits, so a center that is already inside stays as it is.
  return { center: nearest[0] === x && nearest[1] === y ? center : unproject(nearest), zoom: nearestZoom };
}
