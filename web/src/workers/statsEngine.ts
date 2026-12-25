import { cellToLatLng } from "h3-js";
import { type Correlation, correlate } from "@/lib/stats";
import type { Bounds, H3CellRecord } from "@/types/spatial";

export const X_METRIC = "canopy_cover_pct";
export const Y_METRIC = "uhi_anomaly_delta_t";

export interface ScopeQuery {
  bounds: Bounds;
  resolution: H3CellRecord["resolution"];
  /** When set, the scope is this neighborhood's finest cells instead of the cells in view. */
  neighborhoodId: string | null;
  selectedIds: ReadonlySet<string>;
}

/** The metrics averaged for the headline figures. */
export const SUMMARY_METRICS = [X_METRIC, Y_METRIC, "priority_planting_score"] as const;
export type Averages = Record<(typeof SUMMARY_METRICS)[number], number | null>;

export interface ScopeView {
  /** All cells in scope, with or without values. */
  cellCount: number;
  /** Each over the cells that have a value. */
  averages: Averages;
  /** The cells in scope that have both x and y. */
  ids: string[];
  /** x and y of each cell in `ids`, alternating. */
  points: Float64Array<ArrayBuffer>;
  stats: Correlation | null;
  /** The same for the selected cells among `ids`. */
  selectedPoints: Float64Array<ArrayBuffer>;
  selectedStats: Correlation | null;
  /** Range of y over the whole city, so that the axis holds still while panning. */
  yRange: [number, number];
}

interface LocatedCell {
  cell: H3CellRecord;
  lng: number;
  lat: number;
}

interface Point {
  id: string;
  x: number;
  y: number;
}

function toPoints(cells: LocatedCell[]): Point[] {
  return cells.flatMap(({ cell: { h3_index: id, [X_METRIC]: x, [Y_METRIC]: y } }) => (x === null || y === null ? [] : [{ id, x, y }]));
}

function summarize(cells: Point[]) {
  const points = new Float64Array(cells.length * 2);
  cells.forEach(({ x, y }, i) => points.set([x, y], i * 2));
  const stats = correlate(Float64Array.from(cells, ({ x }) => x), Float64Array.from(cells, ({ y }) => y));
  return { points, stats };
}

function average(cells: LocatedCell[], metric: (typeof SUMMARY_METRICS)[number]): number | null {
  let sum = 0;
  let count = 0;
  for (const { cell } of cells) {
    const value = cell[metric];
    if (value === null) continue;
    sum += value;
    count++;
  }
  return count === 0 ? null : sum / count;
}

/** Runs in stats.worker.ts. Kept apart from it so that tests can run it without a worker. */
export class StatsEngine {
  private cells: LocatedCell[] = [];
  private finest = 0;
  private yRange: [number, number] = [0, 0];

  load(records: H3CellRecord[]): void {
    this.cells = records.map((cell) => {
      const [lat, lng] = cellToLatLng(cell.h3_index);
      return { cell, lng, lat };
    });
    this.finest = records.reduce((finest, { resolution }) => Math.max(finest, resolution), 0);
    this.yRange = toPoints(this.cells).reduce<[number, number]>(([low, high], { y }) => [Math.min(low, y), Math.max(high, y)], [0, 0]);
  }

  private inScope({ bounds: [west, south, east, north], resolution, neighborhoodId }: ScopeQuery): LocatedCell[] {
    return this.cells.filter(({ cell, lng, lat }) =>
      neighborhoodId === null
        ? cell.resolution === resolution && lng >= west && lng <= east && lat >= south && lat <= north
        : cell.resolution === this.finest && cell.neighborhood_id === neighborhoodId,
    );
  }

  cellIds(query: ScopeQuery): string[] {
    return this.inScope(query).map(({ cell }) => cell.h3_index);
  }

  query(query: ScopeQuery): ScopeView {
    const cells = this.inScope(query);
    const points = toPoints(cells);
    const all = summarize(points);
    const selected = summarize(points.filter(({ id }) => query.selectedIds.has(id)));
    return {
      cellCount: cells.length,
      averages: Object.fromEntries(SUMMARY_METRICS.map((metric) => [metric, average(cells, metric)])) as Averages,
      ids: points.map(({ id }) => id),
      points: all.points,
      stats: all.stats,
      selectedPoints: selected.points,
      selectedStats: selected.stats,
      yRange: this.yRange,
    };
  }
}
