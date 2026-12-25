import { cellToLatLng, latLngToCell } from "h3-js";
import { HEX_LAYERS, type HexLayer, type HexLayerId, type TercileBreaks } from "@/components/map/layers";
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
  /** The layer whose colors the points take. */
  colorBy: HexLayerId | null;
}

/** The class of the points without a color, after the nine of `HexLayer.classColors`. */
export const NO_CLASS = 9;

/** The metrics averaged for the headline figures. */
export const SUMMARY_METRICS = [X_METRIC, Y_METRIC, "priority_planting_score"] as const;
export type Averages = Record<(typeof SUMMARY_METRICS)[number], number | null>;

/** How many cells fall in each of a layer's `binColors`. */
export interface Histogram {
  layerId: HexLayerId;
  counts: readonly number[];
}

export interface ScopeView {
  /** All cells in scope, with or without values. */
  cellCount: number;
  /** Each over the cells that have a value. */
  averages: Averages;
  colorBy: HexLayerId | null;
  /** All cells in scope, over the legend of the layer in `colorBy`. */
  histogram: Histogram | null;
  /** The cells in scope that have both x and y, sorted by color class. */
  ids: string[];
  /** Where each class starts in `ids`, from 0 to `NO_CLASS`, and then where the last one ends. */
  classStarts: number[];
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
  cls: number;
}

function toPoints(cells: LocatedCell[], classOf: (cell: H3CellRecord) => number | null = () => null): Point[] {
  return cells.flatMap(({ cell }) => {
    const { h3_index: id, [X_METRIC]: x, [Y_METRIC]: y } = cell;
    return x === null || y === null ? [] : [{ id, x, y, cls: classOf(cell) ?? NO_CLASS }];
  });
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

function countBins(cells: LocatedCell[], { id: layerId, binColors, binOf }: HexLayer, breaks: TercileBreaks): Histogram {
  const counts = new Array<number>(binColors.length).fill(0);
  for (const { cell } of cells) {
    const bin = binOf(cell, breaks);
    if (bin !== null) counts[bin]!++;
  }
  return { layerId, counts };
}

/** Runs in stats.worker.ts. Kept apart from it so that tests can run it without a worker. */
export class StatsEngine {
  private cells: LocatedCell[] = [];
  private finest = 0;
  private yRange: [number, number] = [0, 0];
  private breaks: TercileBreaks = {};

  load(records: H3CellRecord[], breaks: TercileBreaks): void {
    this.breaks = breaks;
    this.cells = records.map((cell) => {
      const [lat, lng] = cellToLatLng(cell.h3_index);
      return { cell, lng, lat };
    });
    this.finest = records.reduce((finest, { resolution }) => Math.max(finest, resolution), 0);
    this.yRange = toPoints(this.cells).reduce<[number, number]>(([low, high], { y }) => [Math.min(low, y), Math.max(high, y)], [0, 0]);
  }

  private inScope({ bounds: [west, south, east, north], resolution, neighborhoodId }: ScopeQuery): LocatedCell[] {
    if (neighborhoodId !== null) {
      return this.cells.filter(({ cell }) => cell.resolution === this.finest && cell.neighborhood_id === neighborhoodId);
    }
    const inView = this.cells.filter(
      ({ cell, lng, lat }) => cell.resolution === resolution && lng >= west && lng <= east && lat >= south && lat <= north,
    );
    if (inView.length > 0) return inView;
    // Zoomed in until one hexagon fills the screen: its center can be outside, so take the one under the middle.
    const middle = latLngToCell((south + north) / 2, (west + east) / 2, resolution);
    return this.cells.filter(({ cell }) => cell.h3_index === middle);
  }

  cellIds(query: ScopeQuery): string[] {
    return this.inScope(query).map(({ cell }) => cell.h3_index);
  }

  query(query: ScopeQuery): ScopeView {
    const cells = this.inScope(query);
    const layer = HEX_LAYERS.find(({ id }) => id === query.colorBy);
    const points = toPoints(cells, layer && ((cell) => layer.classOf(cell, this.breaks))).sort((a, b) => a.cls - b.cls);
    const classStarts = [0];
    for (let cls = 0; cls <= NO_CLASS; cls++) classStarts.push(classStarts[cls]! + points.filter((point) => point.cls === cls).length);
    const all = summarize(points);
    const selected = summarize(points.filter(({ id }) => query.selectedIds.has(id)));
    return {
      cellCount: cells.length,
      averages: Object.fromEntries(SUMMARY_METRICS.map((metric) => [metric, average(cells, metric)])) as Averages,
      colorBy: query.colorBy,
      histogram: layer ? countBins(cells, layer, this.breaks) : null,
      ids: points.map(({ id }) => id),
      classStarts,
      points: all.points,
      stats: all.stats,
      selectedPoints: selected.points,
      selectedStats: selected.stats,
      yRange: this.yRange,
    };
  }
}
