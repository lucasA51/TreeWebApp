import { useMemo } from "react";
import { CHANGE, cssColor, RAMPS } from "@/components/map/colorScale";
import { FromTo } from "@/components/panels/FromTo";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { greenShares, lostMostGreen, STEADY_POINTS } from "@/lib/change";
import { selectTopLayer, useMapStore } from "@/store/useMapStore";
import type { LandSince } from "@/types/spatial";

/** From the land that the finding is about to the land that did the opposite. */
const KINDS = ["lost", "bare", "kept", "gained"] as const;
/** The map's corners. What stayed as it was is neutral. */
const COLORS: Partial<Record<LandSince["kind"], string>> = { lost: cssColor(CHANGE[6]!), gained: cssColor(CHANGE[2]!) };

/** What happened to the green where people live, and to the ground where it was lost. */
function finding({ t: { change: t }, fixed }: I18n, land: readonly LandSince[]): string {
  const percent = (value: number) => `${fixed(value, 0)}%`;
  const { then, now } = greenShares(land);
  const [lost, kept] = (["lost", "kept"] as const).map((kind) => land.find((entry) => entry.kind === kind));
  const green = Math.abs(now - then) < STEADY_POINTS ? t.steady(percent(now)) : t.finding(percent(then), percent(now));
  if (lost?.heat_change_delta_t == null || kept?.heat_change_delta_t == null) return green;
  const warmed = lost.heat_change_delta_t - kept.heat_change_delta_t;
  return warmed > 0 ? `${green} ${t.warmed(fixed(warmed, 1))}` : green;
}

/** How much more the ground warmed for each kind of land, as bars from zero. */
function Warming({ land }: { land: readonly LandSince[] }) {
  const { t: { change: t, noData }, fixed, signed } = useI18n();
  const known = land.flatMap(({ heat_change_delta_t: heat }) => heat ?? []);
  const [low, high] = [Math.min(...known, 0), Math.max(...known, 0)];
  const position = (value: number) => (100 * (value - low)) / (high - low || 1);
  return (
    <figure>
      <figcaption className="text-xs text-muted">{t.warming}</figcaption>
      <ul className="mt-2 space-y-2">
        {KINDS.flatMap((kind) => land.find((entry) => entry.kind === kind) ?? []).map(({ kind, share_pct, heat_change_delta_t: heat }) => (
          <li key={kind} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_2.5rem] items-center gap-x-3 text-xs">
            <span>
              <span className="block text-soft">{t.lands[kind]}</span>
              <span className="block text-2xs text-muted">{t.share(`${fixed(share_pct, 0)}%`)}</span>
            </span>
            <span aria-hidden className="relative h-3">
              {heat !== null && (
                <span
                  className="absolute inset-y-0 min-w-0.5 rounded-sm bg-control"
                  style={{ left: `${position(Math.min(heat, 0))}%`, width: `${Math.abs(position(heat) - position(0))}%`, background: COLORS[kind] }}
                />
              )}
              <span className="absolute -inset-y-1 w-px bg-muted" style={{ left: `${position(0)}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums text-ink">{heat === null ? <span className="font-normal text-muted">{noData}</span> : signed(heat, 1)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** Where the city lost green since the first satellite images that can be compared, and got hotter for it. */
export function ChangeSince({ onShowMap }: { onShowMap: () => void }) {
  const i18n = useI18n();
  const { change: t, planting } = i18n.t;
  const land = useMapStore((state) => state.cityData?.metrics.land_since);
  const captured = useMapStore((state) => state.cityData?.metrics.provenance.green_change_pct?.capture_date);
  const neighborhoods = useMapStore((state) => state.cityData?.neighborhoods);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const isOnMap = useMapStore((state) => selectTopLayer(state)?.id === "change");
  const { setNeighborhood, switchToLayer } = useMapStore.getState();
  const places = useMemo(() => lostMostGreen(neighborhoods ?? []), [neighborhoods]);
  const [then, now] = captured?.split(" to ") ?? [];
  if (!land?.length || !then || !now) return null;

  const showOnMap = () => {
    if (!isOnMap) switchToLayer("change");
    onShowMap();
  };
  const percent = (value: number) => i18n.metric("canopy_cover_pct", value);

  return (
    <section aria-label={t.title} className="space-y-4 border-t border-line px-5 pb-5 pt-4" data-testid="change">
      <div>
        <h2 className="text-xs font-medium text-muted">{t.title}</h2>
        <p className="mt-1 text-pretty font-serif text-finding text-ink">{finding(i18n, land)}</p>
      </div>
      <Warming land={land} />
      {places.length > 0 && (
        <div>
          <h3 className="text-xs text-muted">{t.places}</h3>
          <ul className="-mx-2 mt-1">
            {places.map(({ id, name, heat, ...green }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={neighborhoodId === id}
                  onClick={() => {
                    setNeighborhood(id);
                    showOnMap();
                  }}
                  className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-raised aria-pressed:bg-raised"
                >
                  <span className="flex items-baseline justify-between gap-3 text-ui">
                    <span className="truncate font-medium text-ink">{i18n.data(name)}</span>
                    {heat !== null && <span className="shrink-0 text-xs tabular-nums text-soft">{t.ground(i18n.metric("heat_change_delta_t", heat))}</span>}
                  </span>
                  <FromTo ramp={RAMPS.canopy} from={green.then} to={green.now} format={percent} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={showOnMap}
        // The map is in sight beside the panel on wide screens, and behind it on others.
        className={`h-11 w-full rounded-lg bg-raised text-ui font-medium text-ink hover:bg-edge lg:h-9 ${isOnMap ? "lg:hidden" : ""}`}
      >
        {planting.showMap}
      </button>
      <p className="text-pretty text-xs text-muted">{t.note(then, now)}</p>
    </section>
  );
}
