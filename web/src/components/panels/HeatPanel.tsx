"use client";

import { Pin } from "lucide-react";
import { CanopyHeatScatter } from "@/components/charts/CanopyHeatScatter";
import { DownloadCells } from "@/components/panels/DownloadCells";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import { PanelPlaceholder } from "@/components/panels/PanelPlaceholder";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { type Correlation, MIN_POINTS } from "@/lib/stats";
import { useMapStore } from "@/store/useMapStore";
import type { ScopeView } from "@/workers/statsEngine";
import type { Scope } from "@/workers/useScope";

const MIN_FOR_PATTERN = 10; // with fewer, one hexagon can create or hide a strong correlation

/** Common bands for the strength of |r|. */
function describe({ t: { heat: t }, integer, fixed }: I18n, { n, pearson, slope }: Correlation): string {
  if (n < MIN_FOR_PATTERN) return t.tooFew(integer(n));
  const size = Math.abs(pearson);
  if (size < 0.2) return t.noLink;
  const strength = t.strength[size >= 0.7 ? "strong" : size >= 0.4 ? "moderate" : "weak"];
  const degrees = fixed(Math.abs(slope * 10), 1);
  return slope < 0 ? t.cooler(strength, degrees) : t.hotter(strength, degrees);
}

/** How canopy relates to ground temperature in the current scope. */
export function HeatPanel({ scope: { view, listCells } }: { scope: Scope }) {
  const i18n = useI18n();
  const { heat: t, wholeView } = i18n.t;
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const isPinned = useMapStore(({ pins }) => neighborhoodId !== null && pins.includes(neighborhoodId));
  const selectedCount = useMapStore((state) => state.selectedIds.size);
  const { setNeighborhood, setSelected, togglePin } = useMapStore.getState();

  return (
    <section aria-label={t.title} className="space-y-4 px-5 py-4">
      <div className="flex items-center gap-2 text-xs">
        <NeighborhoodSelect label={t.area} emptyLabel={wholeView} value={neighborhoodId} onChange={setNeighborhood} />
        {neighborhoodId && (
          <button
            type="button"
            aria-pressed={isPinned}
            onClick={() => togglePin(neighborhoodId)}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-edge px-3 text-ink hover:bg-raised aria-pressed:border-ink aria-pressed:bg-raised lg:h-9"
          >
            <Pin aria-hidden className="size-3.5" />
            {t.compare}
          </button>
        )}
      </div>

      <div>
        <h2 className="text-xs font-medium text-muted">{t.title}</h2>
        {view ? (
          // Room for two lines, so that the plot holds still while panning.
          <p className="mt-1 min-h-12 text-pretty font-serif text-finding text-ink">
            {view.stats ? describe(i18n, view.stats) : t.noStats(i18n.integer(MIN_POINTS))}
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
                t.howToSelect
              ) : (
                <>
                  <span className="text-soft">{selectionText(i18n, selectedCount, view.selectedPoints.length / 2)}</span>
                  <button
                    type="button"
                    aria-label={t.clearSelection}
                    onClick={() => setSelected([])}
                    className="h-11 shrink-0 rounded-lg px-3 font-medium text-ink hover:bg-raised lg:h-8"
                  >
                    {t.clear}
                  </button>
                </>
              )}
            </div>
            <p className="text-pretty text-xs text-muted">{t.caveat}</p>
          </div>
          <DownloadCells count={selectedCount || view.cellCount} isSelection={selectedCount > 0} listCells={listCells} />
        </>
      )}
    </section>
  );
}

function selectionText({ t: { heat: t }, integer }: I18n, selected: number, plotted: number): string {
  if (plotted === selected) return t.selection(selected, integer(selected));
  return t.selectionPlotted(selected, integer(selected), integer(plotted));
}

const COEFFICIENTS = [
  { key: "pearson", symbol: "Pearson r" },
  { key: "spearman", symbol: "Spearman ρ" },
  { key: "r2", symbol: "R²" },
] as const;

/** Pearson r leads, and the other two support it. */
function StatsTable({ view }: { view: ScopeView }) {
  const { t: { heat: t }, integer, fixed } = useI18n();
  const selectedCount = view.selectedPoints.length / 2;
  return (
    <table className="w-full table-fixed border-y border-line text-right tabular-nums" data-testid="stats">
      <thead className="text-2xs text-muted">
        <tr>
          <th scope="col" className="w-[31%] pt-2 text-left font-normal">{t.hexagons}</th>
          {COEFFICIENTS.map(({ key, symbol }) => (
            <th key={key} scope="col" className="pt-2 font-normal">
              <abbr title={t.coefficients[key]} className="no-underline">{symbol}</abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="text-ink">
          <th scope="row" className="text-left text-ui font-normal text-soft">
            {t.all} <span className="text-muted">{integer(view.ids.length)}</span>
          </th>
          {COEFFICIENTS.map(({ key }) => (
            <td key={key} className={key === "pearson" ? "text-kpi" : "text-base font-medium"}>
              {view.stats ? fixed(view.stats[key], 2) : "–"}
            </td>
          ))}
        </tr>
        {/* Always there, so that the plot does not move while an area is drawn on it. */}
        <tr className={`text-ui ${selectedCount > 0 ? "text-ink" : "text-muted"}`}>
          <th scope="row" className="pb-2 text-left font-normal">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${selectedCount > 0 ? "bg-ink" : "bg-control"}`} />
              {t.selected} <span className="text-muted">{integer(selectedCount)}</span>
            </span>
          </th>
          {COEFFICIENTS.map(({ key }) => (
            <td key={key} className="pb-2 font-medium">
              {view.selectedStats ? fixed(view.selectedStats[key], 2) : "–"}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
