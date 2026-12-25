import { X } from "lucide-react";
import { CitySwitcher } from "@/components/layout/CitySwitcher";
import { HEX_LAYERS, isAvailable, TREES_LAYER } from "@/components/map/layers";
import { useMapStore } from "@/store/useMapStore";

const pill =
  "flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-panel px-3.5 text-sm text-muted shadow-lg aria-pressed:border-accent aria-pressed:bg-[#1d3a3a] aria-pressed:font-medium aria-pressed:text-ink";

/** Quick switches over the map on phones. The Layers panel can also combine and fade layers. */
export function LayerPills() {
  const metrics = useMapStore((state) => state.cityData?.metrics);
  const layers = useMapStore((state) => state.layers);
  const neighborhood = useMapStore(({ cityData, neighborhoodId }) => cityData?.neighborhoods.find(({ id }) => id === neighborhoodId));
  const { setNeighborhood, switchToLayer, updateLayer } = useMapStore.getState();

  return (
    <div role="group" aria-label="Map filters" className="flex w-full gap-2 overflow-x-auto px-3 pb-3 [scrollbar-width:none]">
      <div className="flex h-11 shrink-0 items-center rounded-full border border-line bg-panel px-3.5 text-ink shadow-lg">
        <CitySwitcher className="font-semibold" />
      </div>
      {neighborhood && (
        <button type="button" onClick={() => setNeighborhood(null)} aria-label={`Stop filtering by ${neighborhood.name}`} className={`${pill} !text-ink`}>
          <span className="max-w-36 truncate">{neighborhood.name}</span>
          <X aria-hidden className="size-4" />
        </button>
      )}
      {HEX_LAYERS.filter((layer) => metrics && isAvailable(layer, metrics)).map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={layers[id].visible} onClick={() => switchToLayer(id)} className={pill}>
          {label}
        </button>
      ))}
      {metrics && isAvailable(TREES_LAYER, metrics) && (
        <button
          type="button"
          aria-pressed={layers.trees.visible}
          onClick={() => updateLayer("trees", { visible: !layers.trees.visible })}
          className={pill}
        >
          {TREES_LAYER.label}
        </button>
      )}
    </div>
  );
}
