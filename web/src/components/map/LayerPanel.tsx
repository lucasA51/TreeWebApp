"use client";

import { Layers, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { HEX_LAYERS, isAvailable, type LayerId, TREES_LAYER } from "@/components/map/layers";
import { LayerLegend, ProvenanceBadges } from "@/components/map/MapLegend";
import type { CityData } from "@/lib/data";
import { useMapStore } from "@/store/useMapStore";

/** Always open on desktop. On smaller screens it opens from a button and shows a short legend when closed. */
export function LayerPanel() {
  const [open, setOpen] = useState(false);
  const metrics = useMapStore((state) => state.cityData?.metrics);
  const layers = useMapStore((state) => state.layers);
  if (!metrics) return null;
  const topLayer = HEX_LAYERS.findLast((layer) => layers[layer.id].visible && isAvailable(layer, metrics));

  return (
    <>
      <section
        id="layer-panel"
        aria-label="Map layers"
        className={`${open ? "flex" : "hidden"} max-h-[62dvh] min-h-0 w-full flex-col rounded-xl border border-line bg-panel shadow-xl lg:flex lg:max-h-full lg:w-80`}
      >
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <h2 className="text-sm font-semibold text-ink">Layers</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close layers"
            className="-m-2 p-3 text-muted hover:text-ink lg:hidden"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
        <ul className="min-h-0 divide-y divide-line overflow-y-auto overscroll-contain">
          {HEX_LAYERS.map((layer) => (
            <LayerRow key={layer.id} layer={layer} metrics={metrics}>
              <LayerLegend layer={layer} metrics={metrics} />
            </LayerRow>
          ))}
          <LayerRow layer={TREES_LAYER} metrics={metrics}>
            <TreesLegend />
          </LayerRow>
          <li className="flex items-center gap-1.5 px-3 py-2 text-xs text-muted">
            <span aria-hidden className="inline-block size-2.5 rounded-sm border border-muted/60" />
            Outline only: no data, or too little
          </li>
        </ul>
      </section>

      <div className={`${open ? "hidden" : "flex"} w-full items-end gap-2 lg:hidden`}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="layer-panel"
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-ink shadow-xl"
        >
          <Layers aria-hidden className="size-4" />
          Layers
        </button>
        {topLayer && (
          <div className="min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 py-2 shadow-xl">
            <p className="mb-1.5 truncate text-xs font-medium text-ink">{topLayer.label}</p>
            <LayerLegend layer={topLayer} metrics={metrics} />
          </div>
        )}
      </div>
    </>
  );
}

function LayerRow({
  layer,
  metrics,
  children,
}: {
  layer: { id: LayerId; label: string; description: string; metrics: (typeof HEX_LAYERS)[number]["metrics"] };
  metrics: CityData["metrics"];
  children: ReactNode;
}) {
  const id = useId();
  const { visible, opacity } = useMapStore((state) => state.layers[layer.id]);
  const updateLayer = useMapStore((state) => state.updateLayer);
  const available = isAvailable(layer, metrics);
  const percent = Math.round(opacity * 100);

  return (
    <li className="px-3 py-2.5">
      <label htmlFor={id} className={`flex min-h-9 items-center gap-3 ${available ? "cursor-pointer" : "opacity-60"}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">{layer.label}</span>
          <span className="block text-xs text-muted">{available ? layer.description : "Not available for this city"}</span>
        </span>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={visible && available}
          disabled={!available}
          onChange={(event) => updateLayer(layer.id, { visible: event.target.checked })}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
        />
      </label>
      {visible && available && (
        <div className="mt-2 space-y-2.5">
          {children}
          <label className="flex items-center gap-2 text-xs text-muted">
            Opacity
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={percent}
              aria-label={`${layer.label} opacity`}
              onChange={(event) => updateLayer(layer.id, { opacity: Number(event.target.value) / 100 })}
              className="h-6 min-w-0 flex-1 accent-accent"
            />
            <span className="w-9 text-right tabular-nums">{percent}%</span>
          </label>
          <ProvenanceBadges metricKeys={layer.metrics} metrics={metrics} withNotes />
        </div>
      )}
    </li>
  );
}

function TreesLegend() {
  const inRange = useMapStore((state) => state.treesInRange);
  return (
    <p className="flex items-center gap-2 text-xs text-muted">
      <span aria-hidden className="size-3 rounded-full border-2 border-surface bg-[rgb(214_255_120)]" />
      {inRange ? "One tree" : "Zoom in to street level to see them"}
    </p>
  );
}
