"use client";

import { X } from "lucide-react";
import { CanopyHeatScatter } from "@/components/charts/CanopyHeatScatter";
import { SeasonalClimate } from "@/components/charts/SeasonalClimate";
import { type Correlation, MIN_POINTS } from "@/lib/stats";
import { useMapStore } from "@/store/useMapStore";
import type { CorrelationView } from "@/workers/statsEngine";
import { useCorrelation } from "@/workers/useCorrelation";

const decimal = (value: number) => value.toFixed(2).replace("-", "−");

const MIN_FOR_PATTERN = 10; // with fewer, one hexagon can create or hide a strong correlation

/** Common bands for the strength of |r|. */
function describe({ n, pearson, slope }: Correlation): string {
  if (n < MIN_FOR_PATTERN) return `Only ${n} hexagons here, too few to call the numbers below a pattern.`;
  const size = Math.abs(pearson);
  if (size < 0.2) return "Canopy and ground temperature show no clear link here.";
  const strength = size >= 0.7 ? "strong" : size >= 0.4 ? "moderate" : "weak";
  const change = Math.abs(slope * 10).toFixed(1);
  return `A ${strength} link: each 10 points more canopy goes with ground ${change} °C ${slope < 0 ? "cooler" : "hotter"}.`;
}

export default function AnalyticsPanel({ onClose }: { onClose: () => void }) {
  const view = useCorrelation();
  const cityData = useMapStore((state) => state.cityData);
  const climate = useMapStore((state) => state.climate);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const selectedCount = useMapStore((state) => state.selectedIds.size);
  const { setNeighborhood, setSelected } = useMapStore.getState();

  return (
    <>
      <section aria-label="Canopy and heat" className="px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Canopy and ground temperature</h2>
          <button type="button" onClick={onClose} aria-label="Close charts" className="-m-2 p-3 text-muted hover:text-ink lg:hidden">
            <X aria-hidden className="size-4" />
          </button>
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs text-muted">
          Area
          <select
            value={neighborhoodId ?? ""}
            onChange={(event) => setNeighborhood(event.target.value || null)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
          >
            <option value="">What the map shows</option>
            {cityData?.neighborhoods.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>

        {view && (
          <>
            <p className="mt-3 min-h-10 text-sm text-ink">
              {view.stats
                ? describe(view.stats)
                : `Too few hexagons with data here. A correlation needs at least ${MIN_POINTS}, so try zooming or another area.`}
            </p>
            <StatsTable view={view} />
            <CanopyHeatScatter view={view} />
            <div className="mt-1 flex min-h-9 items-center justify-between gap-2 text-xs text-muted">
              {selectedCount === 0 ? (
                "Or pick hexagons on the map."
              ) : (
                <>
                  <span>{selectionText(selectedCount, view.selectedPoints.length / 2)}</span>
                  <button type="button" onClick={() => setSelected([])} className="h-9 shrink-0 rounded-lg border border-line px-2.5 text-ink">
                    Clear selection
                  </button>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">
              Each point is one hexagon. Neighboring hexagons resemble each other, so this describes a pattern. It does not prove that trees
              alone cause it.
            </p>
          </>
        )}
      </section>
      {climate && <SeasonalClimate climate={climate} />}
    </>
  );
}

function selectionText(selected: number, plotted: number): string {
  const noun = selected === 1 ? "hexagon" : "hexagons";
  return plotted === selected ? `${selected} ${noun} selected` : `${selected} ${noun} selected, ${plotted} of them plotted here`;
}

function StatsTable({ view }: { view: CorrelationView }) {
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
