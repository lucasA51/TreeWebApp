import { describe, expect, it } from "vitest";
import { greenShares, lostMostGreen } from "@/lib/change";
import type { LandSince, NeighborhoodSummary } from "@/types/spatial";

it("adds up the green of each period", () => {
  const land: LandSince[] = [
    { kind: "lost", share_pct: 14, heat_change_delta_t: 3.5 },
    { kind: "gained", share_pct: 2, heat_change_delta_t: 0 },
    { kind: "kept", share_pct: 20, heat_change_delta_t: 1 },
    { kind: "bare", share_pct: 64, heat_change_delta_t: 0.5 },
  ];
  expect(greenShares(land)).toEqual({ then: 34, now: 22 });
  expect(greenShares([])).toEqual({ then: 0, now: 0 });
});

describe("lostMostGreen", () => {
  const place = (id: string, change: number | null | undefined, population: number | null = 5000) =>
    ({ id, name: id, population, green_then_pct: 60, green_change_pct: change, heat_change_delta_t: null }) as NeighborhoodSummary;

  it("lists settled neighborhoods, the greatest loss first", () => {
    const found = lostMostGreen([place("a", -12), place("b", -40), place("few", -50, 300), place("unknown", -50, null), place("noise", -9), place("greener", 20)]);
    expect(found.map(({ id, then, now }) => [id, then, now])).toEqual([
      ["b", 60, 20],
      ["a", 60, 48],
    ]);
  });

  it("lists none from a copy stored before the change was added", () => {
    expect(lostMostGreen([place("a", undefined), place("b", null)])).toEqual([]);
  });
});
