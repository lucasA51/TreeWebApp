import { METRIC_TEXT } from "@/components/map/layers";
import { useMapStore } from "@/store/useMapStore";
import { type ScopeView, SUMMARY_METRICS } from "@/workers/statsEngine";

const LABELS: Record<(typeof SUMMARY_METRICS)[number], string> = {
  canopy_cover_pct: "Canopy cover",
  uhi_anomaly_delta_t: "Ground vs. mean",
  priority_planting_score: "Planting priority",
};

/** Headline figures for the current scope. */
export function KpiBar({ view }: { view: ScopeView | null }) {
  const neighborhood = useMapStore(({ cityData, neighborhoodId }) => cityData?.neighborhoods.find(({ id }) => id === neighborhoodId));
  const loaded = useMapStore((state) => state.cityData !== null);
  return (
    <div>
      <p className="truncate text-xs text-muted">
        <span className="font-medium text-ink">{neighborhood?.name ?? (loaded ? "What the map shows" : "Loading data…")}</span>
        {view && `, average of ${view.cellCount.toLocaleString("en")} ${view.cellCount === 1 ? "hexagon" : "hexagons"}`}
      </p>
      <dl className="mt-1 grid grid-cols-3 gap-3">
        {SUMMARY_METRICS.map((metric) => {
          const value = view?.averages[metric] ?? null;
          return (
            <div key={metric} className="flex flex-col-reverse">
              <dt className="truncate text-2xs text-muted">{LABELS[metric]}</dt>
              <dd className="whitespace-nowrap text-lg font-semibold leading-6 tabular-nums text-ink">
                {value === null ? "–" : metric === "priority_planting_score" ? value.toFixed(0) : METRIC_TEXT[metric]!.format(value)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
