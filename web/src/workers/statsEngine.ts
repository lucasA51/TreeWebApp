import { cellToLatLng } from "h3-js";
import { type Correlation, correlate } from "@/lib/stats";
import type { Bounds, H3CellRecord } from "@/types/spatial";

export const X_METRIC = "canopy_cover_pct";
export const Y_METRIC = "uhi_anomaly_delta_t";

export interface CorrelationQuery {
  bounds: Bounds;
  resolution: H3CellRecord["resolution"];
  /** When set, replaces the bounds. */
  neighborhoodId: string | null;
  selectedIds: ReadonlySet<string>;
}

export interface CorrelationView {
  /** Cells in scope that have both values. */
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

interface CellPoint {
  id: string;
  resolution: H3CellRecord["resolution"];
  neighborhoodId: string;
  lng: number;
  lat: number;
  x: number;
  y: number;
}

function summarize(cells: CellPoint[]) {
  const points = new Float64Array(cells.length * 2);
  cells.forEach(({ x, y }, i) => points.set([x, y], i * 2));
  const stats = correlate(Float64Array.from(cells, ({ x }) => x), Float64Array.from(cells, ({ y }) => y));
  return { points, stats };
}

/** Runs in stats.worker.ts. Kept apart from it so that tests can run it without a worker. */
export class StatsEngine {
  private cells: CellPoint[] = [];
  private yRange: [number, number] = [0, 0];

  load(records: H3CellRecord[]): void {
    this.cells = records.flatMap((record) => {
      const { [X_METRIC]: x, [Y_METRIC]: y, h3_index: id, resolution, neighborhood_id: neighborhoodId } = record;
      if (x === null || y === null) return [];
      const [lat, lng] = cellToLatLng(id);
      return [{ id, resolution, neighborhoodId, lng, lat, x, y }];
    });
    this.yRange = this.cells.reduce<[number, number]>(([low, high], { y }) => [Math.min(low, y), Math.max(high, y)], [0, 0]);
  }

  query({ bounds: [west, south, east, north], resolution, neighborhoodId, selectedIds }: CorrelationQuery): CorrelationView {
    const inScope = this.cells.filter(
      (cell) =>
        cell.resolution === resolution &&
        (neighborhoodId === null
          ? cell.lng >= west && cell.lng <= east && cell.lat >= south && cell.lat <= north
          : cell.neighborhoodId === neighborhoodId),
    );
    const all = summarize(inScope);
    const selected = summarize(inScope.filter(({ id }) => selectedIds.has(id)));
    return {
      ids: inScope.map(({ id }) => id),
      points: all.points,
      stats: all.stats,
      selectedPoints: selected.points,
      selectedStats: selected.stats,
      yRange: this.yRange,
    };
  }
}
