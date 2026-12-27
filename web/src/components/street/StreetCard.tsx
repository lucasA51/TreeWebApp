import { X } from "lucide-react";
import { ShareButton } from "@/components/street/ShareButton";
import type { NamedMetric } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { cellsOfStreet, useMapStore } from "@/store/useMapStore";

const FIGURES = ["uhi_anomaly_delta_t", "canopy_cover_pct", "street_arborization_pct", "priority_planting_score"] as const satisfies readonly NamedMetric[];

/** What the map knows about the street found last: averages over the hexagons that it crosses. */
export function StreetCard() {
  const { t, metric: format, integer } = useI18n();
  const street = useMapStore((state) => state.street);
  const cityData = useMapStore((state) => state.cityData);
  const clearStreet = useMapStore((state) => state.clearStreet);
  if (!street || !cityData) return null;

  const cells = cellsOfStreet(street, cityData).flatMap((id) => cityData.cells.get(id) ?? []);
  const figures = FIGURES.flatMap((metric) => {
    const values = cells.flatMap((cell) => cell[metric] ?? []);
    return values.length > 0 ? [{ metric, value: values.reduce((sum, value) => sum + value, 0) / values.length }] : [];
  });
  return (
    <section aria-label={street.name} className="glass w-full rounded-xl px-3.5 pb-3 pt-2.5">
      <div className="flex items-start">
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-pretty text-ui font-semibold text-ink">{street.name}</h2>
          <p className="truncate text-xs text-muted">{street.place}</p>
        </div>
        <ShareButton className="-mt-1 max-lg:size-11" />
        <button
          type="button"
          aria-label={t.street.clear}
          title={t.street.clear}
          onClick={clearStreet}
          className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink max-lg:size-11"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {figures.length > 0 && (
        <dl className="mt-2 space-y-0.5 text-xs">
          {figures.map(({ metric, value }) => (
            <div key={metric} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">{t.compare.rows[metric]}</dt>
              <dd className="shrink-0 font-semibold tabular-nums text-ink">{format(metric, value)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-1.5 text-pretty text-2xs text-muted">{figures.length > 0 ? t.street.averageOf(cells.length, integer(cells.length)) : t.street.noData}</p>
    </section>
  );
}
