import { BIVARIATE, cssColor, cssGradient, LAND, type Ramp } from "@/components/map/colorScale";
import type { HexLayer } from "@/components/map/layers";
import type { CityData } from "@/lib/data";
import type { Provenance } from "@/types/spatial";

/** The colors as the map paints them: at the layer's opacity, over dark land. */
export function LayerLegend({ layer, metrics, opacity }: { layer: HexLayer; metrics: CityData["metrics"]; opacity: number }) {
  return layer.legend === "bivariate" ? (
    <BivariateLegend metrics={metrics} opacity={opacity} />
  ) : (
    <RampLegend ramp={layer.legend} opacity={opacity} />
  );
}

function RampLegend({ ramp, opacity }: { ramp: Ramp; opacity: number }) {
  const [start, middle, end] = ramp.ticks;
  return (
    <div>
      <div className="h-2" style={{ background: LAND }}>
        <div className="h-full" style={{ background: cssGradient(ramp), opacity }} />
      </div>
      <div className="mt-1 grid grid-cols-[1fr_auto_1fr] whitespace-nowrap text-2xs tabular-nums text-muted">
        <span>{start}</span>
        <span className="text-center">{middle}</span>
        <span className="text-right">{end}</span>
      </div>
    </div>
  );
}

function BivariateLegend({ metrics, opacity }: { metrics: CityData["metrics"]; opacity: number }) {
  const { canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat } = metrics.tercile_breaks;
  if (!canopy || !heat) return null;
  const degrees = (value: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(1)}°`;
  const heatRows = [`< ${degrees(heat[0])}`, "middle", `> ${degrees(heat[1])}`];

  return (
    <div className="flex gap-3 text-2xs text-muted">
      <div>
        <div className="grid grid-cols-[auto_repeat(3,1.5rem)] items-center gap-0.5 tabular-nums">
          {[2, 1, 0].map((row) => [
            <span key={`label-${row}`} className="whitespace-nowrap pr-1 text-right">
              {heatRows[row]}
            </span>,
            ...BIVARIATE[row]!.map((color, column) => (
              <span key={`${row}-${column}`} className="size-6" style={{ background: LAND }}>
                <span className="block h-full" style={{ background: cssColor(color), opacity }} />
              </span>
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

/** Source, capture date and resolution, once per source. */
export function ProvenanceBadges({ provenance, withNotes = false }: { provenance: Iterable<Provenance | undefined>; withNotes?: boolean }) {
  const sources = new Map<string, Provenance>();
  for (const entry of provenance) {
    if (entry && !sources.has(entry.source)) sources.set(entry.source, entry);
  }
  return (
    <ul className="space-y-1.5 text-xs text-muted">
      {[...sources.values()].map(({ source, url, capture_date, spatial_resolution, note }) => (
        <li key={source}>
          <p>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" className="text-ink underline decoration-edge underline-offset-2">
                {source}
              </a>
            ) : (
              <span className="text-ink">{source}</span>
            )}
          </p>
          <p className="mt-1 flex flex-wrap gap-1">
            {[capture_date && month(capture_date), spatial_resolution].filter(Boolean).map((text) => (
              <span key={text} className="rounded bg-raised px-1.5 py-0.5 text-2xs text-soft">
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
