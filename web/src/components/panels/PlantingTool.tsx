import { type CSSProperties, useMemo } from "react";
import { type Ramp, RAMPS } from "@/components/map/colorScale";
import { FromTo } from "@/components/panels/FromTo";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { CROWN_METERS, estimatePlanting, maxAdded, PLANTING_STEP } from "@/lib/planting";
import { plantingCells, selectShowsPlanting, useMapStore } from "@/store/useMapStore";
import type { CanopyCooling } from "@/types/spatial";

/** "0.6 to 0.7", or a single number where both round to the same. */
function degrees({ t, fixed }: I18n, { low, high }: CanopyCooling): string {
  const [from, to] = [fixed(low, 1), fixed(high, 1)];
  return from === to ? from : t.planting.degrees(from, to);
}

interface ChangeProps {
  label: string;
  ramp: Ramp;
  now: number;
  planted: number;
  format: (value: number) => string;
}

/** Where a value is on the map's own colors, now and with the added canopy. */
function Change({ label, ramp, now, planted, format }: ChangeProps) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd>
        <FromTo ramp={ramp} from={now} to={planted} format={format} />
      </dd>
    </div>
  );
}

/** What more canopy in one area could do for the ground there. The map shows the same estimate. */
export function PlantingTool({ onShowMap }: { onShowMap: () => void }) {
  const i18n = useI18n();
  const { planting: t, heat } = i18n.t;
  const cityData = useMapStore((state) => state.cityData);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const selectedIds = useMapStore((state) => state.selectedIds);
  const added = useMapStore((state) => state.addedCanopy);
  const isOnMap = useMapStore(selectShowsPlanting);
  const { setAddedCanopy, setNeighborhood, setSelected, switchToLayer } = useMapStore.getState();
  const cooling = cityData?.metrics.canopy_cooling;
  const cells = useMemo(() => {
    const all = plantingCells({ cityData, neighborhoodId, selectedIds });
    // A neighborhood comes in both sizes of hexagon, and its figures are always of the small ones.
    return selectedIds.size > 0 ? all : all.filter((cell) => cell.resolution === cityData?.finestResolution);
  }, [cityData, neighborhoodId, selectedIds]);
  if (!cooling) return null;

  const estimate = estimatePlanting(cells, added, cooling);
  const canopy = (value: number) => i18n.metric("canopy_cover_pct", value);
  const max = estimate ? maxAdded(estimate.canopy.now) : 0;
  const shown = Math.min(added, max); // the last area may have had room for more
  const showOnMap = () => {
    if (!isOnMap) switchToLayer("heat");
    onShowMap();
  };

  return (
    <section aria-label={t.title} className="space-y-3 border-b border-line px-5 pb-5 pt-4" data-testid="planting">
      <h2 className="text-xs font-medium text-muted">{t.title}</h2>
      {selectedIds.size > 0 ? (
        <div className="flex min-h-11 items-center justify-between gap-2 text-ui text-ink lg:min-h-9">
          {heat.selection(selectedIds.size, i18n.integer(selectedIds.size))}
          <button
            type="button"
            aria-label={heat.clearSelection}
            onClick={() => setSelected([])}
            className="h-11 shrink-0 rounded-lg px-3 text-xs font-medium text-ink hover:bg-raised lg:h-8"
          >
            {heat.clear}
          </button>
        </div>
      ) : (
        <div className="flex">
          <NeighborhoodSelect label={heat.area} emptyLabel={t.choose} value={neighborhoodId} onChange={setNeighborhood} />
        </div>
      )}
      {cells.length === 0 && <p className="text-xs text-muted">{selectedIds.size > 0 || neighborhoodId ? t.noData : t.chooseHint}</p>}
      {cells.length > 0 && !estimate && <p className="text-xs text-muted">{t.noData}</p>}
      {estimate && (
        <>
          {/* Room for three lines, so that the slider holds still while it is dragged. */}
          <p className="min-h-18 text-pretty font-serif text-finding text-ink">
            {added === 0
              ? t.perTen(degrees(i18n, cooling))
              : t.finding(canopy(estimate.canopy.now), canopy(estimate.canopy.planted), degrees(i18n, estimate.cooling))}
          </p>
          <label className="block text-xs text-muted">
            <span className="flex items-baseline justify-between gap-3">
              {t.added}
              <span className="text-ui font-semibold tabular-nums text-ink">{shown > 0 && "+"}{t.points(shown, i18n.integer(shown))}</span>
            </span>
            <input
              type="range"
              min={0}
              max={max}
              step={PLANTING_STEP}
              value={shown}
              disabled={max === 0}
              aria-valuetext={t.points(shown, i18n.integer(shown))}
              onChange={(event) => setAddedCanopy(Number(event.target.value))}
              className="slider mt-1 w-full max-lg:h-11"
              style={{ "--fill": `${max > 0 ? (100 * shown) / max : 0}%` } as CSSProperties}
            />
          </label>
          <dl className="space-y-2.5">
            <Change label={t.canopy} ramp={RAMPS.canopy} {...estimate.canopy} format={canopy} />
            <Change label={t.heat} ramp={RAMPS.heat} {...estimate.heat} format={(value) => i18n.metric("uhi_anomaly_delta_t", value)} />
          </dl>
          <p className="text-pretty text-xs text-muted">
            {added > 0 && <>{t.trees(i18n.significant(estimate.trees, 2), i18n.integer(CROWN_METERS))} </>}
            {t.caveat}
          </p>
          {added > 0 && (
            <button
              type="button"
              onClick={showOnMap}
              // The map is in sight beside the panel on wide screens, and behind it on others.
              className={`h-11 w-full rounded-lg bg-raised text-ui font-medium text-ink hover:bg-edge lg:h-9 ${isOnMap ? "lg:hidden" : ""}`}
            >
              {t.showMap}
            </button>
          )}
        </>
      )}
    </section>
  );
}
