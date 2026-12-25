import { cssColor, type Ramp, RAMPS, rampColor } from "@/components/map/colorScale";
import { METRIC_TEXT } from "@/components/map/layers";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import { useMapStore } from "@/store/useMapStore";
import type { NeighborhoodSummary } from "@/types/spatial";

/** The same colors outline the two neighborhoods on the map. */
const SLOTS = [
  { slot: 0, label: "A", color: "bg-warm" },
  { slot: 1, label: "B", color: "bg-cool" },
] as const;

type NumberKey = { [K in keyof NeighborhoodSummary]: NeighborhoodSummary[K] extends number | null ? K : never }[keyof NeighborhoodSummary];

interface Row {
  key: NumberKey;
  label: string;
  format: (value: number) => string;
  /** Range of the bars. Left out where a bar would say nothing. */
  range?: readonly [number, number];
  /** The metric's colors on the map. Left out where it has none. */
  ramp?: Ramp;
}

const percent = (value: number) => `${value.toFixed(0)}%`;
const count = (value: number) => value.toLocaleString("en");

const rows = (target: number): Row[] => [
  { key: "canopy_cover_pct", label: "Canopy cover", format: percent, range: [0, 100], ramp: RAMPS.canopy },
  { key: "uhi_anomaly_delta_t", label: "Ground temperature vs. city mean", format: METRIC_TEXT.uhi_anomaly_delta_t!.format, range: [-6, 6], ramp: RAMPS.heat },
  { key: "street_arborization_pct", label: "Block faces with trees", format: percent, range: [0, 100], ramp: RAMPS.arborization },
  { key: "arborization_gap_pct", label: `Points short of ${target}% with trees`, format: (v) => v.toFixed(0), range: [0, target] },
  { key: "priority_planting_score", label: "Planting priority", format: (v) => v.toFixed(0), range: [0, 100], ramp: RAMPS.priority },
  { key: "population", label: "Residents", format: count },
  { key: "cell_count", label: "Hexagons", format: count },
];

/** A bar that starts at zero, wherever zero falls in the range, in the color its value has on the map. */
function Bar({ value, range: [low, high], ramp }: { value: number; range: readonly [number, number]; ramp?: Ramp }) {
  const position = (v: number) => (100 * (Math.min(Math.max(v, low), high) - low)) / (high - low);
  const [start, end] = [position(0), position(value)].sort((a, b) => a - b) as [number, number];
  return (
    <span aria-hidden className="relative mt-1.5 block h-1 rounded-full bg-track">
      <span
        className="absolute inset-y-0 rounded-full bg-soft"
        style={{ left: `${start}%`, width: `${end - start}%`, background: ramp && cssColor(rampColor(ramp, value)) }}
      />
      {low < 0 && <span className="absolute -inset-y-0.5 w-px bg-muted" style={{ left: `${position(0)}%` }} />}
    </span>
  );
}

function verdict([a, b]: readonly [NeighborhoodSummary, NeighborhoodSummary]): string | null {
  if (a.uhi_anomaly_delta_t === null || b.uhi_anomaly_delta_t === null || a.canopy_cover_pct === null || b.canopy_cover_pct === null) return null;
  const heat = a.uhi_anomaly_delta_t - b.uhi_anomaly_delta_t;
  const canopy = a.canopy_cover_pct - b.canopy_cover_pct;
  const heatText = Math.abs(heat) < 0.05 ? "as hot as" : `${Math.abs(heat).toFixed(1)}\u00a0°C ${heat > 0 ? "hotter" : "cooler"} than`;
  const points = Math.round(Math.abs(canopy));
  const canopyText =
    points === 0 ? "about the same canopy cover" : `${points} ${points === 1 ? "point" : "points"} ${canopy > 0 ? "more" : "less"} canopy cover`;
  return `The ground in ${a.name} is ${heatText} in ${b.name}, with ${canopyText}.`;
}

export function ComparePanel() {
  const pins = useMapStore((state) => state.pins);
  const cityData = useMapStore((state) => state.cityData);
  const setPin = useMapStore((state) => state.setPin);
  const [a, b] = pins.map((id) => cityData?.neighborhoods.find((neighborhood) => neighborhood.id === id));
  const summary = a && b && verdict([a, b]);

  return (
    <section aria-label="Compare neighborhoods" className="px-4 py-3">
      <h2 className="text-sm font-semibold text-ink">Compare two neighborhoods</h2>
      <div className="mt-2 space-y-2">
        {SLOTS.map(({ slot, label, color }) => (
          <div key={slot} className="flex items-center gap-2">
            <span aria-hidden className={`size-3 shrink-0 rounded-sm ${color}`} />
            <NeighborhoodSelect label={label} emptyLabel="Choose a neighborhood" value={pins[slot]} onChange={(id) => setPin(slot, id)} />
          </div>
        ))}
      </div>
      {summary && <p className="mt-3 text-sm text-ink">{summary}</p>}
      {(a || b) && cityData ? (
        <table className="mt-3 w-full table-fixed text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <td className="w-2/5" />
              {[a, b].map((neighborhood, slot) => (
                <th key={slot} scope="col" className="truncate pl-3 font-medium">
                  {neighborhood?.name ?? "–"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows(cityData.arborizationTarget).map(({ key, label, format, range, ramp }) => (
              <tr key={key} className="border-t border-line">
                <th scope="row" className="py-2 pr-1 text-left text-xs font-normal text-muted">
                  {label}
                </th>
                {[a, b].map((neighborhood, slot) => {
                  const value = neighborhood?.[key] ?? null;
                  return (
                    <td key={slot} className="py-2 pl-3 align-top font-semibold tabular-nums text-ink">
                      {value !== null ? format(value) : neighborhood ? <span className="font-normal text-muted">No data</span> : "–"}
                      {value !== null && range && <Bar value={value} range={range} ramp={ramp} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-3 text-sm text-muted">Choose two above, or pin them from the priority list. The map outlines each in its color.</p>
      )}
      <p className="mt-3 text-xs text-muted">
        Neighborhood limits are approximate: each hexagon belongs to the nearest named place, unless the census names one.
      </p>
    </section>
  );
}
