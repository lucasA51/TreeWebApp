import { BIVARIATE, cssColor, cssGradient, type Ramp } from "@/components/map/colorScale";
import type { HexLayer } from "@/components/map/layers";
import type { CityData } from "@/lib/data";
import type { MetricKey, Provenance } from "@/types/spatial";

export function LayerLegend({ layer, metrics }: { layer: HexLayer; metrics: CityData["metrics"] }) {
  return layer.legend === "bivariate" ? <BivariateLegend metrics={metrics} /> : <RampLegend ramp={layer.legend} />;
}

function RampLegend({ ramp }: { ramp: Ramp }) {
  const [start, middle, end] = ramp.ticks;
  return (
    <div>
      <div className="h-2.5 rounded-sm" style={{ background: cssGradient(ramp) }} />
      <div className="mt-1 grid grid-cols-[1fr_auto_1fr] whitespace-nowrap text-xs tabular-nums text-muted">
        <span>{start}</span>
        <span className="text-center">{middle}</span>
        <span className="text-right">{end}</span>
      </div>
    </div>
  );
}

function BivariateLegend({ metrics }: { metrics: CityData["metrics"] }) {
  const { canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat } = metrics.tercile_breaks;
  if (!canopy || !heat) return null;
  const degrees = (value: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(1)}°`;
  const heatRows = [`< ${degrees(heat[0])}`, "middle", `> ${degrees(heat[1])}`];

  return (
    <div className="flex gap-3 text-xs text-muted">
      <div>
        <div className="grid grid-cols-[auto_repeat(3,1.5rem)] items-center gap-0.5 tabular-nums">
          {[2, 1, 0].map((row) => [
            <span key={`label-${row}`} className="whitespace-nowrap pr-1 text-right">
              {heatRows[row]}
            </span>,
            ...BIVARIATE[row]!.map((color, column) => (
              <span key={`${row}-${column}`} className="size-6 rounded-sm" style={{ background: cssColor(color) }} />
            )),
          ])}
          <span />
          <span className="col-span-3 flex justify-between whitespace-nowrap">
            <span>{`<${canopy[0].toFixed(0)}%`}</span>
            <span>{`>${canopy[1].toFixed(0)}%`}</span>
          </span>
        </div>
      </div>
      <ul className="space-y-1 self-center">
        <li>Up: hotter ground</li>
        <li>Right: more canopy</li>
        <li className="text-ink">Magenta: hot and bare</li>
      </ul>
    </div>
  );
}

const month = (date: string) => date.replace(/(\d{4}-\d{2})-\d{2}/g, "$1");

/** Source, capture date and resolution of the metrics a layer uses, once per source. */
export function ProvenanceBadges({
  metricKeys,
  metrics,
  withNotes = false,
}: {
  metricKeys: readonly MetricKey[];
  metrics: CityData["metrics"];
  withNotes?: boolean;
}) {
  const sources = new Map<string, Provenance>();
  for (const key of metricKeys) {
    const provenance = metrics.provenance[key];
    if (provenance && !sources.has(provenance.source)) sources.set(provenance.source, provenance);
  }
  return (
    <ul className="space-y-1.5 text-xs text-muted">
      {[...sources.values()].map(({ source, url, capture_date, spatial_resolution, note }) => (
        <li key={source}>
          <p>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" className="text-ink underline decoration-line underline-offset-2">
                {source}
              </a>
            ) : (
              <span className="text-ink">{source}</span>
            )}
          </p>
          <p className="mt-1 flex flex-wrap gap-1">
            {[capture_date && month(capture_date), spatial_resolution].filter(Boolean).map((text) => (
              <span key={text} className="rounded border border-line px-1.5 py-0.5">
                {text}
              </span>
            ))}
          </p>
          {withNotes && note && <p className="mt-1">{note}</p>}
        </li>
      ))}
    </ul>
  );
}
