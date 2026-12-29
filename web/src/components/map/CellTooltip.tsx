import type { Ref } from "react";
import { cssColor } from "@/components/map/colorScale";
import { HEX_LAYERS } from "@/components/map/layers";
import { Swatch } from "@/components/map/MapLegend";
import type { NamedMetric } from "@/i18n/createI18n";
import { useI18n } from "@/i18n/useI18n";
import { selectHoveredCell, selectPlanted, selectTopLayer, useMapStore } from "@/store/useMapStore";

const OFFSET = 14;

/** Position the tooltip directly in the DOM, so following the pointer never renders React. */
export function moveTooltip(element: HTMLDivElement | null, x: number, y: number) {
  const bounds = element?.parentElement;
  if (!element || !bounds) return;
  const left = x + OFFSET + element.offsetWidth > bounds.clientWidth ? x - OFFSET - element.offsetWidth : x + OFFSET;
  const top = y + OFFSET + element.offsetHeight > bounds.clientHeight ? y - OFFSET - element.offsetHeight : y + OFFSET;
  element.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

/** Shows the metrics of every visible layer for the hovered cell. */
export function CellTooltip({ ref }: { ref: Ref<HTMLDivElement> }) {
  const i18n = useI18n();
  const layers = useMapStore((state) => state.layers);
  // A cell hovered on a chart has the chart's own tooltip.
  const cell = useMapStore((state) => (state.hoverSource === "map" ? selectHoveredCell(state) : undefined));
  const layer = useMapStore(selectTopLayer);
  const metadata = useMapStore((state) => state.cityData?.metrics);
  const isPlanted = useMapStore((state) => cell !== undefined && selectPlanted(state).has(cell.h3_index));
  const metrics = new Set<NamedMetric>(HEX_LAYERS.filter(({ id }) => layers[id].visible).flatMap((layer) => layer.metrics));
  const isSample = [...metrics].some((metric) => metadata?.provenance[metric]?.is_fixture);

  const color = cell && metadata && layer?.color(cell, metadata.tercile_breaks);

  return (
    <div
      ref={ref}
      role="status"
      // On phones the legend card names the tapped hexagon instead.
      className={`pointer-events-none absolute left-0 top-0 z-10 w-56 rounded-lg border border-edge bg-panel px-3 py-2.5 text-ui shadow-float will-change-transform max-lg:pointer-coarse:hidden ${cell ? "" : "invisible"}`}
    >
      <p className="flex items-center gap-2 font-medium text-ink">
        {layer && color && <Swatch background={cssColor(color)} opacity={layers[layer.id].opacity} className="size-2.5 shrink-0" />}
        <span className="truncate">{cell ? i18n.data(cell.neighborhood_name) : "\u00a0"}</span>
      </p>
      <dl className="mt-1.5 space-y-0.5">
        {[...metrics].filter((metric) => !(isPlanted && metric === "ndvi_mean")).map((metric) => {
          const value = cell?.[metric] ?? null;
          return (
            <div key={metric} className="flex items-baseline justify-between gap-3">
              <dt className="text-xs text-muted">{i18n.t.metrics[metric]}</dt>
              <dd className="max-w-1/2 shrink-0 text-right font-semibold tabular-nums text-ink">{value === null ? i18n.t.noData : i18n.metric(metric, value)}</dd>
            </div>
          );
        })}
      </dl>
      {isPlanted && <p className="mt-1 text-xs text-muted">{i18n.t.planting.estimated}</p>}
      {isSample && <p className="mt-1 text-xs text-warn">{i18n.t.sampleIncluded}</p>}
    </div>
  );
}
