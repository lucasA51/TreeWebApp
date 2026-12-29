import type { LandSince, NeighborhoodSummary } from "@/types/spatial";

/** Smaller differences in a city's green cover than this are no trend. */
export const STEADY_POINTS = 3;
const LISTED = 5;
/** A neighborhood is listed from this many points lost: less can be noise. */
const MIN_LOST = 10;
/** Fewer residents than this are a few hexagons at the edge of the city. */
export const MIN_RESIDENTS = 2000;

/** Green cover where people live, in both periods, as percentages. */
export function greenShares(land: readonly LandSince[]): { then: number; now: number } {
  const share = (kind: LandSince["kind"]) => land.find((entry) => entry.kind === kind)?.share_pct ?? 0;
  return { then: share("kept") + share("lost"), now: share("kept") + share("gained") };
}

export interface PlaceSince {
  id: string;
  name: string;
  then: number;
  now: number;
  heat: number | null;
}

/** The settled neighborhoods that lost the most green, most first. */
export function lostMostGreen(neighborhoods: readonly NeighborhoodSummary[]): PlaceSince[] {
  return neighborhoods
    .flatMap(({ id, name, population, green_then_pct: then, green_change_pct: change, heat_change_delta_t: heat }) =>
      // A copy stored before the change was added has none of these.
      then == null || change == null || change > -MIN_LOST || (population ?? 0) < MIN_RESIDENTS ? [] : [{ id, name, then, now: then + change, heat: heat ?? null }],
    )
    .sort((a, b) => a.now - a.then - (b.now - b.then))
    .slice(0, LISTED);
}
