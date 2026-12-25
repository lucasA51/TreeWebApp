import { ArrowRight, ArrowUp } from "lucide-react";
import { BIVARIATE, cssColor, cssGradient, LAND, type Ramp, rampPosition } from "@/components/map/colorScale";
import { type HexLayer, signed, type TercileBreaks } from "@/components/map/layers";
import { selectHoveredCell, useMapStore } from "@/store/useMapStore";
import type { Provenance } from "@/types/spatial";

interface LegendProps {
  layer: HexLayer;
  opacity: number;
}

/** What the colors of a layer mean, with a mark on the color of the hovered or tapped hexagon. */
export function LayerLegend({ layer }: { layer: HexLayer }) {
  const { opacity } = useMapStore((state) => state.layers[layer.id]);
  return layer.legend === "bivariate" ? (
    <BivariateLegend layer={layer} opacity={opacity} />
  ) : (
    <RampLegend layer={layer} opacity={opacity} ramp={layer.legend} />
  );
}

/** A color or gradient as the map paints it: at the layer's opacity, over dark land. */
export function Swatch({ background, opacity, className }: { background: string; opacity: number; className: string }) {
  return (
    <span aria-hidden className={`block ${className}`} style={{ background: LAND }}>
      <span className="block h-full" style={{ background, opacity }} />
    </span>
  );
}

function RampLegend({ layer, ramp, opacity }: LegendProps & { ramp: Ramp }) {
  const [start, middle, end] = ramp.ticks;
  const hovered = useMapStore((state) => selectHoveredCell(state)?.[layer.metrics[0]!] ?? null);
  return (
    <div>
      <div className="relative">
        <Swatch background={cssGradient(ramp)} opacity={opacity} className="h-2" />
        {hovered !== null && (
          <span
            aria-hidden
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface"
            style={{ left: `${100 * rampPosition(ramp, hovered)}%` }}
          />
        )}
      </div>
      <div className="mt-1 grid grid-cols-[1fr_auto_1fr] whitespace-nowrap text-2xs tabular-nums text-muted">
        <span>{start}</span>
        <span className="text-center">{middle}</span>
        <span className="text-right">{end}</span>
      </div>
    </div>
  );
}

/** The classes worth a name, as 3 x heat third + canopy third. */
const CORNERS = [
  { cls: 6, label: "Hot, bare" },
  { cls: 2, label: "Cool, leafy" },
  { cls: 8, label: "Hot, leafy" },
] as const;

const NO_BREAKS: TercileBreaks = {};

function BivariateLegend({ layer, opacity }: LegendProps) {
  // While a city loads, the matrix stands at its full size without the limits.
  const breaks = useMapStore((state) => state.cityData?.metrics.tercile_breaks ?? NO_BREAKS);
  const { canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat } = breaks;
  const hovered = useMapStore((state) => {
    const cell = selectHoveredCell(state);
    return cell ? layer.classOf(cell, breaks) : null;
  });
  const counts = useMapStore(({ classCounts }) => (classCounts?.layerId === layer.id ? classCounts.counts : null));
  const total = counts?.reduce((sum, count) => sum + count, 0) ?? 0;

  return (
    <div className="flex items-start gap-3 text-2xs text-muted">
      <div className="grid grid-cols-[auto_auto] gap-x-1.5 gap-y-1 leading-none tabular-nums">
        {/* Each limit stands on the line between the two classes that it separates. */}
        <div className="grid grid-rows-[repeat(3,1.375rem)] gap-px text-right *:translate-y-1/2 *:self-end">
          <span>{heat && `${signed(heat[1], 1)}°`}</span>
          <span>{heat && `${signed(heat[0], 1)}°`}</span>
        </div>
        <div className="grid grid-cols-[repeat(3,2rem)] grid-rows-[repeat(3,1.375rem)] gap-px" style={{ background: LAND }}>
          {[6, 7, 8, 3, 4, 5, 0, 1, 2].map((cls) => (
            <Swatch
              key={cls}
              background={cssColor(BIVARIATE[cls]!)}
              opacity={opacity}
              className={hovered === cls ? "z-10 outline-2 outline-ink" : ""}
            />
          ))}
        </div>
        <div className="col-start-2 grid grid-cols-[repeat(3,2rem)] gap-px *:translate-x-1/2 *:justify-self-end">
          <span>{canopy && `${canopy[0].toFixed(0)}%`}</span>
          <span>{canopy && `${canopy[1].toFixed(0)}%`}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1">
          <ArrowUp aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">Up:</span> hotter ground
        </p>
        <p className="flex items-center gap-1">
          <ArrowRight aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">Right:</span> more canopy
        </p>
        <ul title="Share of the hexagons that the statistics cover" className="mt-1.5 space-y-0.5 text-soft">
          {CORNERS.map(({ cls, label }) => (
            <li key={cls} className="flex items-center gap-1.5">
              <Swatch background={cssColor(BIVARIATE[cls]!)} opacity={opacity} className="size-2 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {counts && total > 0 && <span className="tabular-nums text-ink">{Math.round((100 * counts[cls]!) / total)}%</span>}
            </li>
          ))}
        </ul>
      </div>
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
