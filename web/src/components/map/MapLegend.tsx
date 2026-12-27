import { ArrowRight, ArrowUp } from "lucide-react";
import { BIVARIATE, cssColor, cssGradient, LAND, type Ramp, rampPosition } from "@/components/map/colorScale";
import type { HexLayer, TercileBreaks } from "@/components/map/layers";
import type { I18n } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { type MapState, selectHoveredCell, useMapStore } from "@/store/useMapStore";
import type { Provenance } from "@/types/spatial";

interface LegendProps {
  layer: HexLayer;
  opacity: number;
}

/** What the colors of a layer mean, with a mark on the color of the hovered or tapped hexagon. */
export function LayerLegend({ layer, withHistogram = false }: { layer: HexLayer; withHistogram?: boolean }) {
  const { t, integer } = useI18n();
  const { opacity } = useMapStore((state) => state.layers[layer.id]);
  if (layer.legend === "bivariate") return <BivariateLegend layer={layer} opacity={opacity} />;
  return (
    <div>
      {withHistogram && <Histogram layer={layer} opacity={opacity} />}
      <RampLegend layer={layer} opacity={opacity} ramp={layer.legend} />
      {withHistogram && layer.leftOut !== undefined && (
        <p className="mt-1 text-2xs text-muted">{t.legend.leftOut(integer(layer.leftOut))}</p>
      )}
    </div>
  );
}

const selectCounts =
  (layer: HexLayer) =>
  ({ histogram }: MapState) =>
    histogram?.layerId === layer.id ? histogram.counts : null;

/** A color or gradient as the map paints it: at the layer's opacity, over dark land. */
export function Swatch({ background, opacity, className }: { background: string; opacity: number; className: string }) {
  return (
    <span aria-hidden className={`block ${className}`} style={{ background: LAND }}>
      <span className="block h-full" style={{ background, opacity }} />
    </span>
  );
}

const BARS_HEIGHT = 24;

/** How common each value is among the hexagons that the statistics cover. The ramp below is its axis. */
function Histogram({ layer, opacity }: LegendProps) {
  const counts = useMapStore(selectCounts(layer));
  const highest = Math.max(...(counts ?? []), 1);
  return (
    <svg aria-hidden viewBox={`0 0 ${layer.binColors.length} ${BARS_HEIGHT}`} preserveAspectRatio="none" className="h-6 w-full" style={{ opacity }}>
      {counts?.map((count, bin) => {
        const height = count === 0 ? 0 : Math.max((BARS_HEIGHT * count) / highest, 1); // a single hexagon still shows
        return <rect key={bin} x={bin} y={BARS_HEIGHT - height} width={1 - layer.binColors.length / 250} height={height} fill={cssColor(layer.binColors[bin]!)} />;
      })}
    </svg>
  );
}

function RampLegend({ layer, ramp, opacity }: LegendProps & { ramp: Ramp }) {
  const { t } = useI18n();
  const [start, middle, end] = typeof ramp.ticks === "string" ? t.legend[ramp.ticks] : ramp.ticks;
  const hovered = useMapStore((state) => selectHoveredCell(state)?.[layer.metrics[0]!] ?? null);
  return (
    <>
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
    </>
  );
}

/** The classes worth a name, as 3 x heat third + canopy third. */
const CORNERS = [
  { cls: 6, name: "hotBare" },
  { cls: 2, name: "coolLeafy" },
  { cls: 8, name: "hotLeafy" },
] as const;

const NO_BREAKS: TercileBreaks = {};

function BivariateLegend({ layer, opacity }: LegendProps) {
  const { t, fixed, signed } = useI18n();
  // While a city loads, the matrix stands at its full size without the limits.
  const breaks = useMapStore((state) => state.cityData?.metrics.tercile_breaks ?? NO_BREAKS);
  const { canopy_cover_pct: canopy, uhi_anomaly_delta_t: heat } = breaks;
  const hovered = useMapStore((state) => {
    const cell = selectHoveredCell(state);
    return cell ? layer.classOf(cell, breaks) : null;
  });
  const counts = useMapStore(selectCounts(layer));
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
          <span>{canopy && `${fixed(canopy[0], 0)}%`}</span>
          <span>{canopy && `${fixed(canopy[1], 0)}%`}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1">
          <ArrowUp aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t.legend.up}</span> {t.legend.hotter}
        </p>
        <p className="flex items-center gap-1">
          <ArrowRight aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t.legend.right}</span> {t.legend.leafier}
        </p>
        <ul title={t.legend.shares} className="mt-1.5 space-y-0.5 text-soft">
          {CORNERS.map(({ cls, name }) => (
            <li key={cls} className="flex items-center gap-1.5">
              <Swatch background={cssColor(BIVARIATE[cls]!)} opacity={opacity} className="size-2 shrink-0" />
              <span className="min-w-0 flex-1 leading-3.5">{t.legend[name]}</span>
              {counts && total > 0 && <span className="tabular-nums text-ink">{Math.round((100 * counts[cls]!) / total)}%</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

type Sources = Iterable<Provenance | undefined>;

/** Each source once. Where metrics share one, the fullest note stands for them all. */
function bySource(provenance: Sources): Provenance[] {
  const sources = new Map<string, Provenance>();
  for (const entry of provenance) {
    if (!entry) continue;
    const known = sources.get(entry.source);
    if (!known || (entry.note?.length ?? 0) > (known.note?.length ?? 0)) sources.set(entry.source, entry);
  }
  return [...sources.values()];
}

/** When the data was captured, to the month, and how fine it is. */
const details = ({ data, period }: I18n, { capture_date, spatial_resolution }: Provenance) =>
  [capture_date && period(capture_date.replace(/(\d{4}-\d{2})-\d{2}/g, "$1")), spatial_resolution && data(spatial_resolution)].filter((text) => text != null);

function SourceName({ source: { source, url }, className }: { source: Provenance; className: string }) {
  const { data } = useI18n();
  if (!url) return <span className={className}>{data(source)}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={`${className} underline decoration-edge underline-offset-2`}>
      {data(source)}
    </a>
  );
}

/** The sources in brief, for the legend. The notes are in the methodology. */
export function SourceLines({ provenance }: { provenance: Sources }) {
  const i18n = useI18n();
  return (
    <ul className="space-y-1 text-2xs text-muted">
      {bySource(provenance).map((entry) => (
        <li key={entry.source} title={i18n.data(entry.source)}>
          <SourceName source={entry} className="block truncate text-soft" />
          {details(i18n, entry).join(" · ")}
        </li>
      ))}
    </ul>
  );
}

/** The sources with their notes. */
export function ProvenanceBadges({ provenance }: { provenance: Sources }) {
  const i18n = useI18n();
  return (
    <ul className="space-y-3 text-xs text-muted">
      {bySource(provenance).map((entry) => (
        <li key={entry.source}>
          <SourceName source={entry} className="text-ink" />
          <p className="mt-1 flex flex-wrap gap-1">
            {details(i18n, entry).map((text) => (
              <span key={text} className="rounded bg-raised px-1.5 py-0.5 text-2xs text-soft">
                {text}
              </span>
            ))}
          </p>
          {entry.note && <p className="mt-1">{i18n.data(entry.note)}</p>}
        </li>
      ))}
    </ul>
  );
}
