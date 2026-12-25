import { ChartScatter, CloudSun, Columns2, Layers, ListOrdered, type LucideIcon } from "lucide-react";
import { SeasonalClimate } from "@/components/charts/SeasonalClimate";
import { MethodologyButton } from "@/components/layout/Methodology";
import { LayerList } from "@/components/map/LayerPanel";
import { ComparePanel } from "@/components/panels/ComparePanel";
import { HeatPanel } from "@/components/panels/HeatPanel";
import { PanelPlaceholder } from "@/components/panels/PanelPlaceholder";
import { PrioritiesPanel } from "@/components/panels/PrioritiesPanel";
import { useMapStore } from "@/store/useMapStore";
import type { Scope } from "@/workers/useScope";

export type PanelId = "layers" | "heat" | "priorities" | "compare" | "climate";

export interface PanelInfo {
  id: PanelId;
  label: string;
  Icon: LucideIcon;
}

export const LAYERS_PANEL: PanelInfo = { id: "layers", label: "Layers", Icon: Layers };
export const DATA_PANELS: readonly PanelInfo[] = [
  { id: "heat", label: "Heat", Icon: ChartScatter },
  { id: "priorities", label: "Priorities", Icon: ListOrdered },
  { id: "compare", label: "Compare", Icon: Columns2 },
  { id: "climate", label: "Climate", Icon: CloudSun },
];

export function PanelContent({ panel, scope, onShowMap }: { panel: PanelId; scope: Scope; onShowMap: () => void }) {
  const cityData = useMapStore((state) => state.cityData);
  const climate = useMapStore((state) => state.climate);
  const placeholder = (
    <div className="px-4 py-3">
      <PanelPlaceholder />
    </div>
  );
  switch (panel) {
    case "layers":
      return (
        <>
          <LayerList />
          <MethodologyButton />
        </>
      );
    case "heat":
      return <HeatPanel scope={scope} />;
    case "priorities":
      return cityData ? <PrioritiesPanel onShowMap={onShowMap} /> : placeholder;
    case "compare":
      return cityData ? <ComparePanel /> : placeholder;
    case "climate":
      if (climate) return <SeasonalClimate climate={climate} />;
      // The climate loads after the rest, so it can still be on its way.
      if (!cityData || cityData.metrics.context_provenance.climate) return placeholder;
      return <p className="px-4 py-3 text-ui text-muted">This city has no climate history yet.</p>;
  }
}
