import { ArrowRight, ArrowUp } from "lucide-react";
import { cssColor, cssGradient, LAND, type Ramp, rampPosition } from "@/components/map/colorScale";
import { type HexLayer, isMatrix, type Matrix, type TercileBreaks } from "@/components/map/layers";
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
  if (isMatrix(layer.legend)) return <MatrixLegend layer={layer} matrix={layer.legend} opacity={opacity} />;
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
        return <rect key={bin} x={bin} y={BARS_HEIGHT - height} width={0.9} height={height} fill={cssColor(layer.binColors[bin]!)} />;
      })}
    </svg>
  );
}

function RampLegend({ layer, ramp, opacity }: LegendProps & { ramp: Ramp }) {
  const { t } = useI18n();
  const [start, middle, end] = ramp.ticks ?? [t.legend.heatLow, t.cityMean, t.legend.heatHigh];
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

/** The classes worth a name, as 3 x heat third + the level of the other measure. */
const NAMED = {
  canopy: [
    { cls: 6, name: "hotBare" },
    { cls: 2, name: "coolLeafy" },
    { cls: 8, name: "hotLeafy" },
  ],
  income: [
    { cls: 6, name: "lowIncome" },
    { cls: 7, name: "middleIncome" },
    { cls: 8, name: "highIncome" },
  ],
  change: [
    { cls: 6, name: "lostHotter" },
    { cls: 4, name: "littleChange" },
    { cls: 2, name: "greenerCooler" },
  ],
} as const;

/** What each matrix shows from bottom to top, and from left to right where that has limits. */
const AXES = {
  canopy: { up: "uhi_anomaly_delta_t", right: "canopy_cover_pct" },
  income: { up: "uhi_anomaly_delta_t", right: null },
  change: { up: "heat_change_delta_t", right: "green_change_pct" },
} as const;
const UP_TEXT = { canopy: "hotter", income: "hotter", change: "gotHotter" } as const;
const RIGHT_TEXT = { canopy: "leafier", income: "richer", change: "gotGreener" } as const;

/** The income groups in each column. */
const INCOME_COLUMNS = ["1–2", "3", "4–5"];

/**
 * How common a class is, as a percentage among all hexagons. With income, among those in its
 * column: the columns differ in size, and their shares of hot ground are what shows a link.
 */
function shareOf(cls: number, counts: readonly number[], across: Matrix["across"]): number | null {
  const among = across === "income" ? [0, 3, 6].map((row) => counts[row + (cls % 3)]!) : counts;
  const total = among.reduce((sum, count) => sum + count, 0);
  return total > 0 ? Math.round((100 * counts[cls]!) / total) : null;
}

const NO_BREAKS: TercileBreaks = {};

function MatrixLegend({ layer, matrix: { across, colors }, opacity }: LegendProps & { matrix: Matrix }) {
  const { t, fixed, signed } = useI18n();
  // While a city loads, the matrix stands at its full size without the limits.
  const breaks = useMapStore((state) => state.cityData?.metrics.tercile_breaks ?? NO_BREAKS);
  const { up, right } = AXES[across];
  const heat = breaks[up];
  const limits = right && breaks[right];
  const limit = (value: number) => (across === "change" ? signed(value, 0) : `${fixed(value, 0)}%`);
  const hovered = useMapStore((state) => {
    const cell = selectHoveredCell(state);
    return cell ? layer.classOf(cell, breaks) : null;
  });
  const counts = useMapStore(selectCounts(layer));
  const named = (
    <ul title={across === "income" ? t.legend.hotShares : t.legend.shares} className="mt-1.5 space-y-0.5 text-soft">
      {NAMED[across].map(({ cls, name }) => (
        <li key={cls} className="flex items-center gap-1.5">
          <Swatch background={cssColor(colors[cls]!)} opacity={opacity} className="size-2 shrink-0" />
          <span className="min-w-0 flex-1 leading-3.5">{t.legend[name]}</span>
          <Share value={counts && shareOf(cls, counts, across)} />
        </li>
      ))}
    </ul>
  );

  return (
    // What changed takes more words, so its list has a line of its own.
    <div className="flex flex-wrap items-start gap-x-3 text-2xs text-muted">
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
              background={cssColor(colors[cls]!)}
              opacity={opacity}
              className={hovered === cls ? "z-10 outline-2 outline-ink" : ""}
            />
          ))}
        </div>
        {right ? (
          <div className="col-start-2 grid grid-cols-[repeat(3,2rem)] gap-px *:translate-x-1/2 *:justify-self-end">
            <span>{limits && limit(limits[0])}</span>
            <span>{limits && limit(limits[1])}</span>
          </div>
        ) : (
          <div className="col-start-2 grid grid-cols-[repeat(3,2rem)] gap-px text-center">
            {INCOME_COLUMNS.map((groups) => (
              <span key={groups}>{groups}</span>
            ))}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1">
          <ArrowUp aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t.legend.up}</span> {t.legend[UP_TEXT[across]]}
        </p>
        <p className="flex items-center gap-1">
          <ArrowRight aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t.legend.right}</span> {t.legend[RIGHT_TEXT[across]]}
        </p>
        {across === "income" && <p className="mt-1.5 leading-3.5">{t.legend.hotShare}</p>}
        {across !== "change" && named}
      </div>
      {across === "change" && <div className="basis-full">{named}</div>}
    </div>
  );
}

const Share = ({ value }: { value: number | null }) => value !== null && <span className="tabular-nums text-ink">{value}%</span>;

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
