import { ChartScatter, CloudSun, Columns2, Layers, ListOrdered, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { SeasonalClimate } from "@/components/charts/SeasonalClimate";
import { MethodologyButton } from "@/components/layout/Methodology";
import { LayerList } from "@/components/map/LayerPanel";
import { ChangeSince } from "@/components/panels/ChangeSince";
import { ComparePanel } from "@/components/panels/ComparePanel";
import { HeatPanel } from "@/components/panels/HeatPanel";
import { IncomeGroups } from "@/components/panels/IncomeGroups";
import { PanelPlaceholder } from "@/components/panels/PanelPlaceholder";
import { PlantingTool } from "@/components/panels/PlantingTool";
import { PrioritiesPanel } from "@/components/panels/PrioritiesPanel";
import { TreeGoal } from "@/components/panels/TreeGoal";
import { WeekForecast } from "@/components/panels/WeekForecast";
import { useI18n } from "@/i18n/useI18n";
import { useMapStore } from "@/store/useMapStore";
import type { Scope } from "@/workers/useScope";

export type PanelId = "layers" | "heat" | "priorities" | "compare" | "climate";

export interface PanelInfo {
  id: PanelId;
  Icon: LucideIcon;
}

export const LAYERS_PANEL: PanelInfo = { id: "layers", Icon: Layers };
export const DATA_PANELS: readonly PanelInfo[] = [
  { id: "heat", Icon: ChartScatter },
  { id: "priorities", Icon: ListOrdered },
  { id: "compare", Icon: Columns2 },
  { id: "climate", Icon: CloudSun },
];

export function PanelContent({ panel, scope, onShowMap }: { panel: PanelId; scope: Scope; onShowMap: () => void }) {
  const cityData = useMapStore((state) => state.cityData);
  const placeholder = (
    <div className="px-5 py-4">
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
      if (!cityData) return placeholder;
      return (
        <>
          <TreeGoal />
          <PlantingTool onShowMap={onShowMap} />
          <PrioritiesPanel onShowMap={onShowMap} />
        </>
      );
    case "compare":
      if (!cityData) return placeholder;
      return (
        <>
          <ComparePanel />
          <ChangeSince onShowMap={onShowMap} />
          <IncomeGroups />
        </>
      );
    case "climate":
      return (
        <>
          <WeekForecast />
          <YearClimate placeholder={placeholder} />
        </>
      );
  }
}

function YearClimate({ placeholder }: { placeholder: ReactNode }) {
  const { t } = useI18n();
  const cityData = useMapStore((state) => state.cityData);
  const climate = useMapStore((state) => state.climate);
  if (climate) return <SeasonalClimate climate={climate} />;
  // The climate loads after the rest, so it can still be on its way.
  if (!cityData || cityData.metrics.context_provenance.climate) return placeholder;
  return <p className="px-5 py-4 text-ui text-muted">{t.noClimate}</p>;
}
