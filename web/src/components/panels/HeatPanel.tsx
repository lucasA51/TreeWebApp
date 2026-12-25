"use client";

import { Pin } from "lucide-react";
import { CanopyHeatScatter } from "@/components/charts/CanopyHeatScatter";
import { DownloadCells } from "@/components/panels/DownloadCells";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import { type Correlation, MIN_POINTS } from "@/lib/stats";
import { useMapStore } from "@/store/useMapStore";
import type { ScopeView } from "@/workers/statsEngine";
import type { Scope } from "@/workers/useScope";

const decimal = (value: number) => value.toFixed(2).replace("-", "−");

const MIN_FOR_PATTERN = 10; // with fewer, one hexagon can create or hide a strong correlation

/** Common bands for the strength of |r|. */
function describe({ n, pearson, slope }: Correlation): string {
  if (n < MIN_FOR_PATTERN) return `Only ${n} hexagons here, too few to call the numbers below a pattern.`;
  const size = Math.abs(pearson);
  if (size < 0.2) return "Canopy and ground temperature show no clear link here.";
  const strength = size >= 0.7 ? "strong" : size >= 0.4 ? "moderate" : "weak";
  const change = Math.abs(slope * 10).toFixed(1);
  return `A ${strength} link: each 10 points more canopy goes with ground ${change}\u00a0°C ${slope < 0 ? "cooler" : "hotter"}.`;
}

/** How canopy relates to ground temperature in the current scope. */
export function HeatPanel({ scope: { view, listCells } }: { scope: Scope }) {
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const isPinned = useMapStore(({ pins }) => neighborhoodId !== null && pins.includes(neighborhoodId));
  const selectedCount = useMapStore((state) => state.selectedIds.size);
  const { setNeighborhood, setSelected, togglePin } = useMapStore.getState();

  return (
    <section aria-label="Canopy and ground temperature" className="px-4 py-3">
      <h2 className="text-sm font-semibold text-ink">Canopy and ground temperature</h2>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted">
        <NeighborhoodSelect label="Area" emptyLabel="What the map shows" value={neighborhoodId} onChange={setNeighborhood} />
        {neighborhoodId && (
          <button
            type="button"
            aria-pressed={isPinned}
            onClick={() => togglePin(neighborhoodId)}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-ink hover:bg-raised aria-pressed:border-ink aria-pressed:bg-raised lg:h-9"
          >
            <Pin aria-hidden className="size-3.5" />
            Compare
          </button>
        )}
      </div>

      {view && (
        <>
          <p className="mt-3 min-h-10 text-sm text-ink">
            {view.stats
              ? describe(view.stats)
              : `Too few hexagons with data here. A correlation needs at least ${MIN_POINTS}, so try zooming or another area.`}
          </p>
          <StatsTable view={view} />
          <CanopyHeatScatter view={view} />
          <div className="mt-1 flex min-h-11 items-center justify-between gap-2 text-xs text-muted lg:min-h-9">
            {selectedCount === 0 ? (
              "Or pick hexagons on the map."
            ) : (
              <>
                <span>{selectionText(selectedCount, view.selectedPoints.length / 2)}</span>
                <button
                  type="button"
                  onClick={() => setSelected([])}
                  className="h-11 shrink-0 rounded-lg border border-edge px-2.5 text-ink hover:bg-raised lg:h-9"
                >
                  Clear selection
                </button>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Each point is one hexagon. Neighboring hexagons resemble each other, so this describes a pattern. It does not prove that trees
            alone cause it.
          </p>
          <DownloadCells count={selectedCount || view.cellCount} isSelection={selectedCount > 0} listCells={listCells} />
        </>
      )}
    </section>
  );
}

function selectionText(selected: number, plotted: number): string {
  const noun = selected === 1 ? "hexagon" : "hexagons";
  return plotted === selected ? `${selected} ${noun} selected` : `${selected} ${noun} selected, ${plotted} of them plotted here`;
}

function StatsTable({ view }: { view: ScopeView }) {
  const rows = [
    { label: "All", swatch: "bg-[#9085e9]", count: view.ids.length, stats: view.stats },
    // Always there, so that the plot does not move while an area is drawn on it.
    { label: "Selected", swatch: "bg-ink", count: view.selectedPoints.length / 2, stats: view.selectedStats },
  ];
  return (
    <table className="mt-2 w-full text-right text-sm tabular-nums" data-testid="stats">
      <thead className="text-xs text-muted">
        <tr>
          <th scope="col" className="text-left font-medium">Hexagons</th>
          <th scope="col" className="font-medium"><abbr title="Pearson correlation: how close the points are to a straight line, from −1 to 1" className="no-underline">Pearson r</abbr></th>
          <th scope="col" className="font-medium"><abbr title="Spearman correlation: the same for the order of the values, so outliers weigh less" className="no-underline">Spearman ρ</abbr></th>
          <th scope="col" className="font-medium"><abbr title="Share of the temperature differences that the line accounts for" className="no-underline">R²</abbr></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, swatch, count, stats }) => (
          <tr key={label} className="font-semibold text-ink">
            <th scope="row" className="text-left font-normal">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className={`size-2.5 rounded-full ${swatch}`} />
                {label} <span className="text-muted">{count.toLocaleString("en")}</span>
              </span>
            </th>
            <td>{stats ? decimal(stats.pearson) : "–"}</td>
            <td>{stats ? decimal(stats.spearman) : "–"}</td>
            <td>{stats ? decimal(stats.r2) : "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
