import type { Ref } from "react";
import { METRIC_DISPLAY } from "@/components/map/colorScale";
import { useMapStore } from "@/store/useMapStore";

const OFFSET = 14;

/** Position the tooltip directly in the DOM, so following the pointer never renders React. */
export function moveTooltip(element: HTMLDivElement | null, x: number, y: number) {
  const bounds = element?.parentElement;
  if (!element || !bounds) return;
  const left = x + OFFSET + element.offsetWidth > bounds.clientWidth ? x - OFFSET - element.offsetWidth : x + OFFSET;
  const top = y + OFFSET + element.offsetHeight > bounds.clientHeight ? y - OFFSET - element.offsetHeight : y + OFFSET;
  element.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

export function CellTooltip({ ref }: { ref: Ref<HTMLDivElement> }) {
  const metric = useMapStore((state) => state.activeMetric);
  const cell = useMapStore((state) => (state.hoveredId ? state.cityData?.cells.get(state.hoveredId) : undefined));
  const isSample = useMapStore((state) => state.cityData?.metrics.provenance[metric]?.is_fixture ?? false);
  const display = METRIC_DISPLAY[metric];
  const value = cell?.[metric];

  return (
    <div
      ref={ref}
      role="status"
      className={`pointer-events-none absolute left-0 top-0 z-10 w-52 rounded-lg border border-line bg-panel px-3 py-2 text-sm shadow-xl will-change-transform ${cell ? "" : "invisible"}`}
    >
      <p className="truncate font-medium text-ink">{cell?.neighborhood_name ?? "\u00a0"}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-xl font-semibold tabular-nums text-ink">
          {value == null ? "No data" : `${value.toFixed(1)}${display?.unit ?? ""}`}
        </span>
        {isSample && <span className="text-xs text-warn">sample</span>}
      </p>
      <p className="text-xs text-muted">{display?.description}</p>
    </div>
  );
}
