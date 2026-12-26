import { Pin } from "lucide-react";
import { useMemo, useState } from "react";
import { cssColor, RAMPS, rampColor } from "@/components/map/colorScale";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import type { CityData } from "@/lib/data";
import { useMapStore } from "@/store/useMapStore";

const LENGTH = 15;

const VIEWS = ["neighborhoods", "hexagons"] as const;
type View = (typeof VIEWS)[number];

interface Entry {
  id: string;
  name: string;
  score: number;
  canopy_cover_pct: number | null;
  uhi_anomaly_delta_t: number | null;
  extra: string;
}

const top = (entries: Entry[]) => entries.toSorted((a, b) => b.score - a.score).slice(0, LENGTH);

function rankNeighborhoods({ t, integer }: I18n, { neighborhoods }: CityData): Entry[] {
  return top(
    neighborhoods.flatMap(({ priority_planting_score: score, cell_count, population, ...rest }) =>
      score === null
        ? []
        : [
            {
              ...rest,
              score,
              extra: population === null ? t.priorities.hexagonCount(cell_count, integer(cell_count)) : t.priorities.residents(integer(population)),
            },
          ],
    ),
  );
}

function rankHexagons({ t, integer }: I18n, { cells }: CityData): Entry[] {
  const all = [...cells.values()];
  const finest = Math.max(...all.map(({ resolution }) => resolution));
  return top(
    all.flatMap(({ h3_index: id, neighborhood_name: name, priority_planting_score: score, population_density: density, ...cell }) =>
      cell.resolution !== finest || score === null
        ? []
        : [{ ...cell, id, name, score, extra: density === null ? "" : t.priorities.density(integer(density)) }],
    ),
  );
}

/** The places where planting would reach the most heat and people. A tap shows one on the map. */
export function PrioritiesPanel({ onShowMap }: { onShowMap: () => void }) {
  const i18n = useI18n();
  const t = i18n.t.priorities;
  const [view, setView] = useState<View>("neighborhoods");
  const cityData = useMapStore((state) => state.cityData);
  const pins = useMapStore((state) => state.pins);
  const { setNeighborhood, showCell, togglePin } = useMapStore.getState();
  const entries = useMemo(() => {
    if (!cityData) return [];
    return view === "neighborhoods" ? rankNeighborhoods(i18n, cityData) : rankHexagons(i18n, cityData);
  }, [i18n, cityData, view]);

  const show = (id: string) => {
    if (view === "neighborhoods") setNeighborhood(id);
    else showCell(id);
    onShowMap();
  };

  return (
    <section aria-label={t.label} className="space-y-4 px-5 py-4">
      <div>
        <h2 className="font-serif text-finding text-ink">{t.title}</h2>
        <p className="mt-1 text-xs text-muted">{t.intro(i18n.integer(LENGTH))}</p>
      </div>
      <div role="group" aria-label={t.rankBy} className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
        {VIEWS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className="h-10 rounded-md text-sm text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:font-medium aria-pressed:text-ink lg:h-8 lg:text-ui"
          >
            {t[id]}
          </button>
        ))}
      </div>
      {entries.length === 0 && <p className="text-sm text-muted">{t.none}</p>}
      <ol className="divide-y divide-line">
        {entries.map(({ id, name, score, canopy_cover_pct, uhi_anomaly_delta_t, extra }, index) => (
          <li key={id} className="flex items-center gap-1">
            <button type="button" onClick={() => show(id)} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg py-2 text-left hover:bg-raised">
              <span className="w-5 shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted">{index + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-ink">{i18n.data(name)}</span>
                  <span className="font-semibold tabular-nums text-ink">{i18n.fixed(score, 0)}</span>
                </span>
                <span aria-hidden className="mt-1.5 block h-1 rounded-full bg-track">
                  <span className="block h-full rounded-full" style={{ width: `${score}%`, background: cssColor(rampColor(RAMPS.priority, score)) }} />
                </span>
                <span className="mt-1 block truncate text-xs text-muted">
                  {[
                    canopy_cover_pct !== null && t.canopy(i18n.metric("canopy_cover_pct", canopy_cover_pct)),
                    uhi_anomaly_delta_t !== null && i18n.metric("uhi_anomaly_delta_t", uhi_anomaly_delta_t),
                    extra,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
            {view === "neighborhoods" && (
              <button
                type="button"
                aria-pressed={pins.includes(id)}
                aria-label={t.compare(i18n.data(name))}
                onClick={() => togglePin(id)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
              >
                <Pin aria-hidden className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
