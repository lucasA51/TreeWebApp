import type { Ref } from "react";
import { HEX_LAYERS, METRIC_TEXT } from "@/components/map/layers";
import { useMapStore } from "@/store/useMapStore";
import type { MetricKey } from "@/types/spatial";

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
  const layers = useMapStore((state) => state.layers);
  // A cell hovered on a chart has the chart's own tooltip.
  const cell = useMapStore(({ hoveredId, hoverSource, cityData }) =>
    hoveredId && hoverSource === "map" ? cityData?.cells.get(hoveredId) : undefined,
  );
  const metadata = useMapStore((state) => state.cityData?.metrics);
  const metrics = new Set<MetricKey>(HEX_LAYERS.filter(({ id }) => layers[id].visible).flatMap((layer) => layer.metrics));
  const isSample = [...metrics].some((metric) => metadata?.provenance[metric]?.is_fixture);

  return (
    <div
      ref={ref}
      role="status"
      className={`pointer-events-none absolute left-0 top-0 z-10 w-60 rounded-lg border border-edge bg-panel px-3 py-2.5 text-ui shadow-float will-change-transform ${cell ? "" : "invisible"}`}
    >
      <p className="truncate font-medium text-ink">{cell?.neighborhood_name ?? "\u00a0"}</p>
      <dl className="mt-1 space-y-0.5">
        {[...metrics].map((metric) => {
          const text = METRIC_TEXT[metric];
          const value = cell?.[metric] ?? null;
          return (
            text && (
              <div key={metric} className="flex items-baseline justify-between gap-3">
                <dt className="text-xs text-muted">{text.label}</dt>
                <dd className="font-semibold tabular-nums text-ink">{value === null ? "No data" : text.format(value)}</dd>
              </div>
            )
          );
        })}
      </dl>
      {isSample && <p className="mt-1 text-xs text-warn">Includes sample data</p>}
    </div>
  );
}
