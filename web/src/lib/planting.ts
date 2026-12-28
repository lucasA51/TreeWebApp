import { cellArea } from "h3-js";
import type { CanopyCooling, H3CellRecord } from "@/types/spatial";

/** The most canopy that the tool adds, in percentage points. */
const MAX_ADDED = 50;
export const PLANTING_STEP = 5;

/** The crown of a mid-sized street tree. */
export const CROWN_METERS = 8;
const CROWN_AREA_M2 = Math.PI * (CROWN_METERS / 2) ** 2;

/** A hexagon that the tool can work with. */
type PlantableCell = H3CellRecord & { canopy_cover_pct: number; uhi_anomaly_delta_t: number };

const isPlantable = (cell: H3CellRecord): cell is PlantableCell => cell.canopy_cover_pct !== null && cell.uhi_anomaly_delta_t !== null;

/** No hexagon can be covered more than in full. */
const plantedCanopy = (canopy: number, added: number) => Math.min(canopy + added, 100);

/** The hexagon as the map shows it with `added` points more canopy: cooler by the middle of the estimate. */
export function plantCell(cell: H3CellRecord, added: number, { low, high }: CanopyCooling): H3CellRecord {
  if (!isPlantable(cell)) return cell;
  const { canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat, lst_celsius: ground, priority_planting_score: score } = cell;
  const planted = plantedCanopy(canopy, added);
  const cooling = ((planted - canopy) / 10) * ((low + high) / 2);
  // The score is heat above the mean x density x bare share, on a scale that stays the same.
  const factor = heat > 0 && canopy < 100 ? (Math.max(heat - cooling, 0) / heat) * ((100 - planted) / (100 - canopy)) : 0;
  return {
    ...cell,
    canopy_cover_pct: planted,
    ndvi_mean: null, // not estimated
    uhi_anomaly_delta_t: heat - cooling,
    lst_celsius: ground === null ? null : ground - cooling,
    priority_planting_score: score === null ? null : score * factor,
  };
}

export interface PlantingEstimate {
  /** Averages over the hexagons, now and with the added canopy. */
  canopy: { now: number; planted: number };
  heat: { now: number; planted: number };
  /** How much cooler the ground gets, in °C. */
  cooling: CanopyCooling;
  /** How many crowns of `CROWN_METERS` cover the added canopy. */
  trees: number;
}

/** What `added` points more canopy would do on average. Null where no hexagon has the values for it. */
export function estimatePlanting(cells: readonly H3CellRecord[], added: number, { low, high }: CanopyCooling): PlantingEstimate | null {
  const known = cells.filter(isPlantable);
  if (known.length === 0) return null;
  const mean = (read: (cell: PlantableCell) => number) => known.reduce((sum, cell) => sum + read(cell), 0) / known.length;
  const gain = (cell: PlantableCell) => plantedCanopy(cell.canopy_cover_pct, added) - cell.canopy_cover_pct;
  const canopy = mean((cell) => cell.canopy_cover_pct);
  const heat = mean((cell) => cell.uhi_anomaly_delta_t);
  const gained = mean(gain);
  const squareMeters = known.reduce((sum, cell) => sum + (gain(cell) / 100) * cellArea(cell.h3_index, "m2"), 0);
  return {
    canopy: { now: canopy, planted: canopy + gained },
    heat: { now: heat, planted: heat - (gained / 10) * ((low + high) / 2) },
    cooling: { low: (gained / 10) * low, high: (gained / 10) * high },
    trees: squareMeters / CROWN_AREA_M2,
  };
}

/** How far the slider goes: to `MAX_ADDED`, or to full cover where that comes first. */
export const maxAdded = (canopy: number) => Math.min(MAX_ADDED, Math.ceil((100 - canopy) / PLANTING_STEP) * PLANTING_STEP);
