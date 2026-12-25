"use client";

import { Pin } from "lucide-react";
import { CanopyHeatScatter } from "@/components/charts/CanopyHeatScatter";
import { DownloadCells } from "@/components/panels/DownloadCells";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import { PanelPlaceholder } from "@/components/panels/PanelPlaceholder";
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
    <section aria-label="Canopy and ground temperature" className="space-y-4 px-5 py-4">
      <div className="flex items-center gap-2 text-xs">
        <NeighborhoodSelect label="Area" emptyLabel="What the map shows" value={neighborhoodId} onChange={setNeighborhood} />
        {neighborhoodId && (
          <button
            type="button"
            aria-pressed={isPinned}
            onClick={() => togglePin(neighborhoodId)}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-edge px-3 text-ink hover:bg-raised aria-pressed:border-ink aria-pressed:bg-raised lg:h-9"
          >
            <Pin aria-hidden className="size-3.5" />
            Compare
          </button>
        )}
      </div>

      <div>
        <h2 className="text-xs font-medium text-muted">Canopy and ground temperature</h2>
        {view ? (
          // Room for two lines, so that the plot holds still while panning.
          <p className="mt-1 min-h-12 text-pretty font-serif text-finding text-ink">
            {view.stats
              ? describe(view.stats)
              : `Too few hexagons with data here. A correlation needs at least ${MIN_POINTS}, so try zooming or another area.`}
          </p>
        ) : (
          <PanelPlaceholder />
        )}
      </div>

      {view && (
        <>
          <StatsTable view={view} />
          <div className="space-y-1">
            <CanopyHeatScatter view={view} />
            <div className="flex min-h-11 items-center justify-between gap-2 text-xs text-muted lg:min-h-8">
              {selectedCount === 0 ? (
                "Draw on the plot or pick hexagons on the map to select them."
              ) : (
                <>
                  <span className="text-soft">{selectionText(selectedCount, view.selectedPoints.length / 2)}</span>
                  <button
                    type="button"
                    aria-label="Clear selection"
                    onClick={() => setSelected([])}
                    className="h-11 shrink-0 rounded-lg px-3 font-medium text-ink hover:bg-raised lg:h-8"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
            <p className="text-pretty text-xs text-muted">
              Each point is one hexagon, colored as on the map. Neighboring hexagons resemble each other, so this describes a pattern. It
              does not prove that trees alone cause it.
            </p>
          </div>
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

const COEFFICIENTS = [
  { key: "pearson", label: "Pearson r", title: "Pearson correlation: how close the points are to a straight line, from −1 to 1" },
  { key: "spearman", label: "Spearman ρ", title: "Spearman correlation: the same for the order of the values, so outliers weigh less" },
  { key: "r2", label: "R²", title: "Share of the temperature differences that the line accounts for" },
] as const;

/** Pearson r leads, and the other two support it. */
function StatsTable({ view }: { view: ScopeView }) {
  const selectedCount = view.selectedPoints.length / 2;
  return (
    <table className="w-full table-fixed border-y border-line text-right tabular-nums" data-testid="stats">
      <thead className="text-2xs text-muted">
        <tr>
          <th scope="col" className="w-[31%] pt-2 text-left font-normal">Hexagons</th>
          {COEFFICIENTS.map(({ key, label, title }) => (
            <th key={key} scope="col" className="pt-2 font-normal">
              <abbr title={title} className="no-underline">{label}</abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="text-ink">
          <th scope="row" className="text-left text-ui font-normal text-soft">
            All <span className="text-muted">{view.ids.length.toLocaleString("en")}</span>
          </th>
          {COEFFICIENTS.map(({ key }) => (
            <td key={key} className={key === "pearson" ? "text-kpi" : "text-base font-medium"}>
              {view.stats ? decimal(view.stats[key]) : "–"}
            </td>
          ))}
        </tr>
        {/* Always there, so that the plot does not move while an area is drawn on it. */}
        <tr className={`text-ui ${selectedCount > 0 ? "text-ink" : "text-muted"}`}>
          <th scope="row" className="pb-2 text-left font-normal">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${selectedCount > 0 ? "bg-ink" : "bg-control"}`} />
              Selected <span className="text-muted">{selectedCount.toLocaleString("en")}</span>
            </span>
          </th>
          {COEFFICIENTS.map(({ key }) => (
            <td key={key} className="pb-2 font-medium">
              {view.selectedStats ? decimal(view.selectedStats[key]) : "–"}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
