"use client";

import { type CSSProperties, type ReactNode, useId } from "react";
import { MethodologyButton } from "@/components/layout/Methodology";
import { HEX_LAYERS, type HexLayer, isAvailable, METRIC_TEXT, TREES_LAYER } from "@/components/map/layers";
import { LayerLegend, ProvenanceBadges } from "@/components/map/MapLegend";
import { selectHoveredCell, selectTopLayer, useMapStore } from "@/store/useMapStore";
import type { H3CellRecord } from "@/types/spatial";

/** Every layer with its switch, legend, opacity and sources. */
export function LayerList() {
  return (
    <ul className="divide-y divide-line">
      {HEX_LAYERS.map((layer) => (
        <LayerRow key={layer.id} layer={layer}>
          <LayerLegend layer={layer} />
        </LayerRow>
      ))}
      <LayerRow layer={TREES_LAYER}>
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

/** What the layer shows of one cell, in the order of its axes. */
function reading({ legend, metrics }: HexLayer, cell: H3CellRecord): string {
  const shown = legend === "bivariate" ? metrics : metrics.slice(0, 1);
  return shown
    .map((metric) => {
      const value = cell[metric];
      return value === null ? "No data" : METRIC_TEXT[metric]!.format(value);
    })
    .join(" · ");
}

/** Phones: the legend of the layer on top. It also names the tapped hexagon, so that no box covers the map. */
export function LegendCard() {
  const layer = useMapStore(selectTopLayer);
  const cell = useMapStore(selectHoveredCell);
  if (!layer) return null;
  return (
    <section aria-label="Legend" className="glass w-70 max-w-full rounded-xl px-3.5 pb-3 pt-2.5">
      <h2 className="truncate text-ui font-semibold text-ink">{layer.label}</h2>
      <p role="status" className="mb-2 flex items-baseline justify-between gap-3 text-xs text-muted">
        {cell ? (
          <>
            <span className="truncate text-soft">{cell.neighborhood_name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{reading(layer, cell)}</span>
          </>
        ) : (
          layer.description
        )}
      </p>
      <LayerLegend layer={layer} />
    </section>
  );
}

function LayerRow({ layer, children }: { layer: HexLayer | typeof TREES_LAYER; children: ReactNode }) {
  const id = useId();
  const metrics = useMapStore((state) => state.cityData?.metrics);
  const failed = useMapStore((state) => state.error !== null);
  const { visible, opacity } = useMapStore((state) => state.layers[layer.id]);
  const updateLayer = useMapStore((state) => state.updateLayer);
  const available = !metrics || isAvailable(layer, metrics);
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
          disabled={!metrics || !available}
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
          {metrics ? (
            <ProvenanceBadges provenance={layer.metrics.map((metric) => metrics.provenance[metric])} withNotes />
          ) : (
            !failed && <div aria-hidden className="skeleton h-19" />
          )}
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
