import { useMemo } from "react";
import { cssColor, type Ramp, RAMPS, rampColor } from "@/components/map/colorScale";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { MIN_RESIDENTS } from "@/lib/change";
import { useMapStore } from "@/store/useMapStore";
import type { NeighborhoodSummary, TreeGoalProgress } from "@/types/spatial";

/** The same letters mark the two neighborhoods on the map. */
const SLOTS = [
  { slot: 0, letter: "A" },
  { slot: 1, letter: "B" },
] as const;

function Badge({ letter }: { letter: string }) {
  return (
    <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-ink text-2xs font-bold text-surface">
      {letter}
    </span>
  );
}

type NumberKey = { [K in keyof NeighborhoodSummary]: NeighborhoodSummary[K] extends number | null ? K : never }[keyof NeighborhoodSummary];

interface Row {
  key: NumberKey;
  label: string;
  format: (value: number) => string;
  /** Range of the bars. Left out where a bar would say nothing. */
  range?: readonly [number, number];
  /** The metric's colors on the map. Left out where it has none. */
  ramp?: Ramp;
  /** A value to reach, marked on the bar. */
  goal?: number;
}

const rows = ({ t: { compare: t }, integer, fixed, signed, metric }: I18n, goal: TreeGoalProgress | undefined, hasPast: boolean): Row[] => {
  const percent = (value: number) => `${fixed(value, 0)}%`;
  const score = (value: number) => fixed(value, 0);
  const heat = (value: number) => metric("uhi_anomaly_delta_t", value);
  return [
    { key: "canopy_cover_pct", label: t.rows.canopy_cover_pct, format: percent, range: [0, 100], ramp: RAMPS.canopy },
    { key: "uhi_anomaly_delta_t", label: t.rows.uhi_anomaly_delta_t, format: heat, range: [-6, 6], ramp: RAMPS.heat },
    { key: "street_arborization_pct", label: t.rows.street_arborization_pct, format: percent, range: [0, 100], ramp: RAMPS.arborization },
    ...(goal
      ? ([
          { key: "residents_near_trees_pct", label: t.nearTrees(integer(goal.min_trees)), format: percent, range: [0, 100], goal: goal.target_pct },
          { key: "tree_goal_gap_pct", label: t.gap(integer(goal.target_pct)), format: score, range: [0, goal.target_pct] },
        ] satisfies Row[])
      : []),
    { key: "priority_planting_score", label: t.rows.priority_planting_score, format: score, range: [0, 100], ramp: RAMPS.priority },
    ...(hasPast
      ? ([
          { key: "green_change_pct", label: t.rows.green_change_pct, format: (value) => signed(value, 0), range: [-50, 50] },
          { key: "heat_change_delta_t", label: t.rows.heat_change_delta_t, format: (value) => metric("heat_change_delta_t", value), range: [-6, 6] },
        ] satisfies Row[])
      : []),
    { key: "population", label: t.rows.population, format: integer },
    { key: "cell_count", label: t.rows.cell_count, format: integer },
  ];
};

/** A bar that starts at zero, wherever zero falls in the range, in the color its value has on the map. */
function Bar({ value, range: [low, high], ramp, goal }: { value: number } & Required<Pick<Row, "range">> & Pick<Row, "ramp" | "goal">) {
  const position = (v: number) => (100 * (Math.min(Math.max(v, low), high) - low)) / (high - low);
  const [start, end] = [position(0), position(value)].sort((a, b) => a - b) as [number, number];
  return (
    <span aria-hidden className="relative mt-1.5 block h-1 rounded-full bg-track">
      <span
        className="absolute inset-y-0 rounded-full bg-soft"
        style={{ left: `${start}%`, width: `${end - start}%`, background: ramp && cssColor(rampColor(ramp, value)) }}
      />
      {low < 0 && <span className="absolute -inset-y-0.5 w-px bg-muted" style={{ left: `${position(0)}%` }} />}
      {goal !== undefined && <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-panel" style={{ left: `${position(goal)}%` }} />}
    </span>
  );
}

function verdict({ t: { compare: t }, integer, fixed, data }: I18n, a: NeighborhoodSummary, b: NeighborhoodSummary): string | null {
  if (a.uhi_anomaly_delta_t === null || b.uhi_anomaly_delta_t === null || a.canopy_cover_pct === null || b.canopy_cover_pct === null) return null;
  const heat = a.uhi_anomaly_delta_t - b.uhi_anomaly_delta_t;
  const canopy = a.canopy_cover_pct - b.canopy_cover_pct;
  const points = Math.round(Math.abs(canopy));
  const canopyText = points === 0 ? t.sameCanopy : (canopy > 0 ? t.moreCanopy : t.lessCanopy)(points, integer(points));
  const [nameA, nameB] = [data(a.name), data(b.name)];
  if (Math.abs(heat) < 0.05) return t.asHot(nameA, nameB, canopyText);
  return (heat > 0 ? t.hotter : t.cooler)(nameA, nameB, fixed(Math.abs(heat), 1), canopyText);
}

/** Pairs worth a look: the city's own extremes. */
function suggestPairs(neighborhoods: readonly NeighborhoodSummary[]) {
  const settled = neighborhoods.filter(({ population }) => population !== null && population >= MIN_RESIDENTS);
  const ranked = (key: NumberKey) => settled.filter((place) => place[key] !== null).sort((a, b) => b[key]! - a[key]!);
  const heat = ranked("uhi_anomaly_delta_t");
  return [
    { name: "priorityAndCanopy" as const, a: ranked("priority_planting_score")[0], b: ranked("canopy_cover_pct")[0] },
    { name: "hottestAndCoolest" as const, a: heat[0], b: heat.at(-1) },
  ].flatMap(({ name, a, b }) => (a && b && a !== b ? [{ name, a, b }] : []));
}

function Suggestions({ neighborhoods }: { neighborhoods: readonly NeighborhoodSummary[] }) {
  const { t: { compare: t }, data } = useI18n();
  const setPin = useMapStore((state) => state.setPin);
  const pairs = useMemo(() => suggestPairs(neighborhoods), [neighborhoods]);
  return (
    <div className="rounded-xl border border-dashed border-edge p-4">
      <p className="text-ui text-soft">{pairs.length > 0 ? t.suggest : t.suggestNone}</p>
      <ul className="mt-3 space-y-1.5 empty:hidden">
        {pairs.map(({ name, a, b }) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => {
                setPin(0, a.id);
                setPin(1, b.id);
              }}
              className="w-full rounded-lg bg-raised px-3 py-2.5 text-left hover:bg-edge"
            >
              <span className="block text-ui font-medium text-ink">{t[name]}</span>
              <span className="block truncate text-xs text-muted">{t.pair(data(a.name), data(b.name))}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ComparePanel() {
  const i18n = useI18n();
  const { compare: t, noData } = i18n.t;
  const pins = useMapStore((state) => state.pins);
  const cityData = useMapStore((state) => state.cityData);
  const goal = useMapStore((state) => state.cityIndex?.tree_goal);
  const setPin = useMapStore((state) => state.setPin);
  const [a, b] = pins.map((id) => cityData?.neighborhoods.find((neighborhood) => neighborhood.id === id));
  const summary = a && b && verdict(i18n, a, b);

  return (
    <section aria-label={t.label} className="space-y-4 px-5 py-4">
      <div className="space-y-2">
        <h2 className="text-xs font-medium text-muted">{t.title}</h2>
        {SLOTS.map(({ slot, letter }) => (
          <div key={slot} className="flex items-center gap-2">
            <Badge letter={letter} />
            <NeighborhoodSelect label={t.neighborhood(letter)} emptyLabel={t.choose} value={pins[slot]} onChange={(id) => setPin(slot, id)} />
          </div>
        ))}
      </div>
      {summary && <p className="text-pretty font-serif text-finding text-ink">{summary}</p>}
      {(a || b) && cityData ? (
        <table className="w-full table-fixed text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <td className="w-2/5" />
              {SLOTS.map(({ slot, letter }) => {
                const place = [a, b][slot];
                return (
                  <th key={slot} scope="col" className="pb-2 pl-3 font-medium text-soft">
                    <span className="flex items-center gap-1.5">
                      <Badge letter={letter} />
                      <span className="truncate">{place ? i18n.data(place.name) : "–"}</span>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows(i18n, goal, cityData.metrics.available_metrics.includes("green_change_pct")).map(({ key, label, format, range, ramp, goal }) => (
              <tr key={key} className="border-t border-line">
                <th scope="row" className="py-2 pr-1 text-left text-xs font-normal text-muted">
                  {label}
                </th>
                {[a, b].map((neighborhood, slot) => {
                  const value = neighborhood?.[key] ?? null;
                  return (
                    <td key={slot} className="py-2 pl-3 align-top font-semibold tabular-nums text-ink">
                      {value !== null ? format(value) : neighborhood ? <span className="font-normal text-muted">{noData}</span> : "–"}
                      {value !== null && range && <Bar value={value} range={range} ramp={ramp} goal={goal} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Suggestions neighborhoods={cityData?.neighborhoods ?? []} />
      )}
      <p className="text-xs text-muted">{t.limits}</p>
    </section>
  );
}
