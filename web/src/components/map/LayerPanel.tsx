"use client";

import { type CSSProperties, type ReactNode, useId } from "react";
import { MethodologyButton } from "@/components/layout/Methodology";
import { HEX_LAYERS, type HexLayer, isAvailable, type LayerId, TREES_LAYER } from "@/components/map/layers";
import { LayerLegend, ProvenanceBadges } from "@/components/map/MapLegend";
import type { CityData } from "@/lib/data";
import { useMapStore } from "@/store/useMapStore";

/** Every layer with its switch, legend, opacity and sources. */
export function LayerList() {
  const metrics = useMapStore((state) => state.cityData?.metrics);
  if (!metrics) return null;
  return (
    <ul className="divide-y divide-line">
      {HEX_LAYERS.map((layer) => (
        <LayerRow key={layer.id} layer={layer} metrics={metrics}>
          <HexLegend layer={layer} metrics={metrics} />
        </LayerRow>
      ))}
      <LayerRow layer={TREES_LAYER} metrics={metrics}>
        <TreesLegend />
      </LayerRow>
      <li className="flex items-center gap-1.5 px-3 py-2 text-xs text-muted">
        <span aria-hidden className="inline-block size-2.5 rounded-xs border border-muted/60" />
        Outline only: no data, or too little
      </li>
    </ul>
  );
}

/** Desktop: the layer list over the map. */
export function LayerPanel() {
  return (
    <section aria-label="Map layers" className="glass flex max-h-full min-h-0 w-80 flex-col rounded-xl">
      <h2 className="border-b border-line px-3 py-2 text-ui font-semibold text-ink">Layers</h2>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <LayerList />
      </div>
      <MethodologyButton />
    </section>
  );
}

/** Phones: the legend of the layer on top. */
export function TopLayerLegend() {
  const metrics = useMapStore((state) => state.cityData?.metrics);
  const layers = useMapStore((state) => state.layers);
  const layer = metrics && HEX_LAYERS.findLast(({ id, ...info }) => layers[id].visible && isAvailable(info, metrics));
  if (!layer) return null;
  return (
    <div className="glass w-64 max-w-full rounded-xl px-3 py-2">
      <p className="mb-1.5 truncate text-ui font-medium text-ink">{layer.label}</p>
      <HexLegend layer={layer} metrics={metrics} />
    </div>
  );
}

/** The legend at the layer's own opacity, so that it always matches the map. */
function HexLegend({ layer, metrics }: { layer: HexLayer; metrics: CityData["metrics"] }) {
  const { opacity } = useMapStore((state) => state.layers[layer.id]);
  return <LayerLegend layer={layer} metrics={metrics} opacity={opacity} />;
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
          <span className="block text-sm font-medium text-ink lg:text-ui">{layer.label}</span>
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
          className="relative h-5 w-9 shrink-0 rounded-full bg-control transition-colors duration-150 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-panel after:transition-transform after:duration-150 peer-checked:bg-ink peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
        />
      </label>
      {visible && available && (
        <div className="mt-2 space-y-2.5">
          {children}
          <label className="flex items-center gap-2.5 text-xs text-muted">
            Opacity
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={percent}
              aria-label={`${layer.label} opacity`}
              onChange={(event) => updateLayer(layer.id, { opacity: Number(event.target.value) / 100 })}
              className="slider min-w-0 flex-1"
              style={{ "--fill": `${percent}%` } as CSSProperties}
            />
            <span className="w-9 text-right tabular-nums text-soft">{percent}%</span>
          </label>
          <ProvenanceBadges provenance={layer.metrics.map((metric) => metrics.provenance[metric])} withNotes />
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
