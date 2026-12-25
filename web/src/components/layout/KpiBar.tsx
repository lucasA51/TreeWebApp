import { cssGradient, type Ramp, rampPosition, RAMPS } from "@/components/map/colorScale";
import { signed } from "@/components/map/layers";
import { useMapStore } from "@/store/useMapStore";
import { type ScopeView, SUMMARY_METRICS } from "@/workers/statsEngine";

/** Each figure stands over the ramp that colors it on the map, which says whether it is high or low. */
const FIGURES: Record<(typeof SUMMARY_METRICS)[number], { label: string; format: (value: number) => string; unit: string; ramp: Ramp }> = {
  canopy_cover_pct: { label: "Canopy cover", format: (v) => v.toFixed(0), unit: "%", ramp: RAMPS.canopy },
  uhi_anomaly_delta_t: { label: "Ground vs. mean", format: (v) => signed(v, 1), unit: "°C", ramp: RAMPS.heat },
  priority_planting_score: { label: "Planting priority", format: (v) => v.toFixed(0), unit: "/100", ramp: RAMPS.priority },
};

/** Headline figures for the current scope. */
export function KpiBar({ view }: { view: ScopeView | null }) {
  const neighborhood = useMapStore(({ cityData, neighborhoodId }) => cityData?.neighborhoods.find(({ id }) => id === neighborhoodId));
  const loaded = useMapStore((state) => state.cityData !== null);
  const failed = useMapStore((state) => state.cityData === null && state.error !== null);
  return (
    <div>
      {/* On desktop the sidebar's button stands at the end of this line. */}
      <p className="truncate text-xs text-muted lg:pr-8">
        <span className="font-medium text-ink">{neighborhood?.name ?? (loaded ? "What the map shows" : failed ? "No data" : "Loading data…")}</span>
        {view && (
          <span className="tabular-nums">
            {`, average of ${view.cellCount.toLocaleString("en")} ${view.cellCount === 1 ? "hexagon" : "hexagons"}`}
          </span>
        )}
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-3 xl:gap-5">
        {SUMMARY_METRICS.map((metric) => {
          const { label, format, unit, ramp } = FIGURES[metric];
          const value = view?.averages[metric] ?? null;
          return (
            <div key={metric} className="min-w-0">
              <dt className="truncate text-2xs text-muted">{label}</dt>
              <dd className="mt-0.5 whitespace-nowrap text-kpi tabular-nums text-ink">
                {value !== null ? (
                  <>
                    {format(value)}
                    <span className="ml-0.5 text-xs font-medium tracking-normal text-muted">{unit}</span>
                  </>
                ) : view || failed ? (
                  <span className="text-muted">–</span>
                ) : (
                  <span aria-hidden className="skeleton block h-7 w-14" />
                )}
              </dd>
              <dd aria-hidden className="relative mt-1.5 h-1">
                <span className={`block h-full rounded-full ${value === null ? "opacity-30" : ""}`} style={{ background: cssGradient(ramp) }} />
                {value !== null && (
                  <span
                    className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-panel"
                    style={{ left: `${100 * rampPosition(ramp, value)}%` }}
                  />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
