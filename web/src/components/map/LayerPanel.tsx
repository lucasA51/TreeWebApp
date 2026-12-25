"use client";

import { Eye, EyeOff } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { CitySwitcher } from "@/components/layout/CitySwitcher";
import { MethodologyButton } from "@/components/layout/Methodology";
import { BIVARIATE, cssColor, cssGradient } from "@/components/map/colorScale";
import { HEX_LAYERS, type HexLayer, isAvailable, METRIC_TEXT, TREES_LAYER } from "@/components/map/layers";
import { LayerLegend, ProvenanceBadges, SourceLines } from "@/components/map/MapLegend";
import { selectHasFailed, selectHoveredCell, selectIsLoading, selectTopLayer, useMapStore } from "@/store/useMapStore";
import type { H3CellRecord } from "@/types/spatial";

type AnyLayer = HexLayer | typeof TREES_LAYER;

/** What a row in either list of layers shows about its layer. */
function useLayerState(layer: AnyLayer) {
  const isVisible = useMapStore((state) => state.layers[layer.id].visible);
  const available = useMapStore((state) => isAvailable(layer, state.cityData?.metrics));
  const hasFailed = useMapStore(selectHasFailed);
  return { isOn: isVisible && available, available, disabled: hasFailed || !available };
}

const UNAVAILABLE = "Not available for this city";

/** Desktop: the city and its layers. A name shows that layer alone, and an eye adds one or takes it away. */
export function LayerSwitcher() {
  const isLoading = useMapStore(selectIsLoading);
  return (
    <section aria-label="Map layers" className="glass w-70 shrink-0 rounded-xl">
      <header className="flex items-start gap-2 border-b border-line py-2.5 pl-3.5 pr-2">
        <div className="min-w-0 flex-1">
          <CitySwitcher className="font-serif text-base text-ink" />
          <p className="text-xs text-muted">{isLoading ? "Loading data…" : "Urban trees and heat"}</p>
        </div>
        <MethodologyButton compact />
      </header>
      <ul className="space-y-px p-1.5">
        {HEX_LAYERS.map((layer) => (
          <SwitcherRow key={layer.id} layer={layer} />
        ))}
      </ul>
      <TreesRow />
    </section>
  );
}

/** A layer's colors in miniature: its ramp, or the matrix from its hot, bare corner to its cool, leafy one. */
function swatch({ legend }: HexLayer): string {
  if (legend !== "bivariate") return cssGradient(legend);
  const [hot, middle, leafy] = [6, 4, 2].map((cls) => cssColor(BIVARIATE[cls]!));
  return `linear-gradient(to right, ${hot} 33%, ${middle} 33% 67%, ${leafy} 67%)`;
}

function SwitcherRow({ layer }: { layer: HexLayer }) {
  const { id, label, description } = layer;
  const { isOn, available, disabled } = useLayerState(layer);
  const { switchToLayer, updateLayer } = useMapStore.getState();
  const Icon = isOn ? Eye : EyeOff;
  return (
    <li className={`group flex items-center rounded-lg ${isOn ? "bg-raised" : "hover:bg-raised/60"}`}>
      <button
        type="button"
        aria-pressed={isOn}
        disabled={disabled}
        title={available ? description : UNAVAILABLE}
        onClick={() => switchToLayer(id)}
        className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg pl-2 text-left text-ui text-soft hover:text-ink disabled:opacity-50 aria-pressed:font-medium aria-pressed:text-ink"
      >
        <span aria-hidden className={`h-3 w-7 shrink-0 rounded-xs ${isOn ? "" : "opacity-60 group-hover:opacity-100"}`} style={{ background: swatch(layer) }} />
        <span className="truncate">{label}</span>
      </button>
      {!disabled && (
        <button
          type="button"
          aria-label={`${isOn ? "Hide" : "Also show"} ${label}`}
          title={isOn ? "Hide" : "Also show"}
          onClick={() => updateLayer(id, { visible: !isOn })}
          className={`grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:text-ink ${isOn ? "" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"}`}
        >
          <Icon aria-hidden className="size-4" />
        </button>
      )}
    </li>
  );
}

function TreesRow() {
  const { available, disabled } = useLayerState(TREES_LAYER);
  const inRange = useMapStore((state) => state.treesInRange);
  return (
    <label className={`flex items-center gap-2.5 border-t border-line px-3.5 py-2 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <span className="grid w-7 shrink-0 place-items-center">
        <TreeDot />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui text-soft">{TREES_LAYER.label}</span>
        <span className="block text-2xs text-muted">{!available ? UNAVAILABLE : inRange ? "Each dot is one tree" : "Shown at street level"}</span>
      </span>
      <LayerSwitch layer={TREES_LAYER} />
    </label>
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

/** The legend of the layer on top. On desktop it also holds that layer's opacity and sources, which phones have in the list. */
export function LegendCard({ detailed }: { detailed: boolean }) {
  const layer = useMapStore(selectTopLayer);
  const hasFailed = useMapStore(selectHasFailed);
  if (!layer || hasFailed) return null;
  return (
    <section aria-label="Legend" className="glass w-70 max-w-full overflow-y-auto overscroll-contain rounded-xl px-3.5 pb-3 pt-2.5">
      <h2 className="truncate text-ui font-semibold text-ink">{layer.label}</h2>
      {detailed ? <p className="mb-2 text-pretty text-xs text-muted">{layer.description}</p> : <TappedCell layer={layer} />}
      <LayerLegend layer={layer} withHistogram={detailed} />
      {detailed && (
        <>
          <NoDataKey className="mt-2 text-2xs" />
          <div className="mt-2 space-y-1.5 border-t border-line pt-1.5">
            <OpacitySlider layer={layer} />
            <LayerSources layer={layer} />
          </div>
        </>
      )}
    </section>
  );
}

/** Phones: the legend names the tapped hexagon, so that no box covers the map. */
function TappedCell({ layer }: { layer: HexLayer }) {
  const cell = useMapStore(selectHoveredCell);
  return (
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
  );
}

function LayerSources({ layer }: { layer: HexLayer }) {
  const provenance = useMapStore((state) => state.cityData?.metrics.provenance);
  if (!provenance) return <div aria-hidden className="skeleton h-8" />;
  return <SourceLines provenance={layer.metrics.map((metric) => provenance[metric])} />;
}

/** Phones: every layer with its switch, legend, opacity and sources. */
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
      <li className="px-5 py-3">
        <NoDataKey className="text-xs" />
      </li>
    </ul>
  );
}

function LayerRow({ layer, children }: { layer: AnyLayer; children: ReactNode }) {
  const { isOn, available, disabled } = useLayerState(layer);
  const provenance = useMapStore((state) => state.cityData?.metrics.provenance);
  return (
    <li className="px-5 py-3">
      <label className={`flex min-h-11 items-center gap-3 ${available ? "cursor-pointer" : "opacity-60"}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">{layer.label}</span>
          <span className="block text-xs text-muted">{available ? layer.description : UNAVAILABLE}</span>
        </span>
        <LayerSwitch layer={layer} />
      </label>
      {isOn && (
        <div className="mt-2 space-y-2">
          {children}
          <OpacitySlider layer={layer} />
          {provenance ? (
            <ProvenanceBadges provenance={layer.metrics.map((metric) => provenance[metric])} />
          ) : (
            !disabled && <div aria-hidden className="skeleton h-19" />
          )}
        </div>
      )}
    </li>
  );
}

/** Stands inside the label that names the layer. */
function LayerSwitch({ layer }: { layer: AnyLayer }) {
  const { isOn, disabled } = useLayerState(layer);
  const updateLayer = useMapStore((state) => state.updateLayer);
  return (
    <>
      <input
        type="checkbox"
        role="switch"
        checked={isOn}
        disabled={disabled}
        onChange={(event) => updateLayer(layer.id, { visible: event.target.checked })}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-control transition-colors duration-150 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-panel after:transition-transform after:duration-150 peer-checked:bg-ink peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
      />
    </>
  );
}

function OpacitySlider({ layer: { id, label } }: { layer: AnyLayer }) {
  const percent = useMapStore((state) => Math.round(state.layers[id].opacity * 100));
  const updateLayer = useMapStore((state) => state.updateLayer);
  return (
    <label className="flex items-center gap-2.5 text-xs text-muted">
      Opacity
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-label={`${label} opacity`}
        onChange={(event) => updateLayer(id, { opacity: Number(event.target.value) / 100 })}
        className="slider min-w-0 flex-1"
        style={{ "--fill": `${percent}%` } as CSSProperties}
      />
      <span className="w-9 text-right tabular-nums text-soft">{percent}%</span>
    </label>
  );
}

function NoDataKey({ className }: { className: string }) {
  return (
    <p className={`flex items-center gap-1.5 text-muted ${className}`}>
      <span aria-hidden className="size-2.5 rounded-xs border border-muted/60" />
      Outline only: no data, or too little
    </p>
  );
}

const TreeDot = () => <span aria-hidden className="size-2.5 rounded-full bg-[rgb(214_255_120)] ring-2 ring-surface" />;

function TreesLegend() {
  const inRange = useMapStore((state) => state.treesInRange);
  return (
    <p className="flex items-center gap-2 pl-0.5 text-xs text-muted">
      <TreeDot />
      {inRange ? "Each dot is one tree" : "Zoom in to street level to see them"}
    </p>
  );
}
