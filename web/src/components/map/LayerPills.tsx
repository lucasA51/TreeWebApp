import { X } from "lucide-react";
import { CitySwitcher } from "@/components/layout/CitySwitcher";
import { HEX_LAYERS, isAvailable, TREES_LAYER } from "@/components/map/layers";
import { useMapStore } from "@/store/useMapStore";

const pill =
  "flex h-11 shrink-0 snap-start items-center gap-1.5 rounded-full border border-edge bg-panel px-4 text-sm text-soft shadow-float aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-surface";

/** Quick switches over the map on phones. The Layers panel can also combine and fade layers. */
export function LayerPills() {
  const metrics = useMapStore((state) => state.cityData?.metrics);
  const layers = useMapStore((state) => state.layers);
  const neighborhood = useMapStore(({ cityData, neighborhoodId }) => cityData?.neighborhoods.find(({ id }) => id === neighborhoodId));
  const { setNeighborhood, switchToLayer, updateLayer } = useMapStore.getState();

  return (
    <div
      role="group"
      aria-label="Map filters"
      // The row fades at its right edge, where more pills follow.
      className="flex w-full snap-x scroll-px-3 gap-2 overflow-x-auto px-3 pb-3 [mask-image:linear-gradient(to_right,#000_calc(100%-1.25rem),transparent)] [scrollbar-width:none]"
    >
      <div className="flex h-11 shrink-0 items-center rounded-full border border-edge bg-panel px-4 text-ink shadow-float">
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
