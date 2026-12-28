"use client";

import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { useState } from "react";
import { KpiBar } from "@/components/layout/KpiBar";
import { DATA_PANELS, PanelContent, type PanelId } from "@/components/layout/panels";
import { useI18n } from "@/i18n/useI18n";
import { useScope } from "@/workers/useScope";

const iconButton = "rounded-lg p-2 text-muted hover:bg-raised hover:text-ink";

/** Desktop: the analytics beside the map, about 30% of the width. */
export default function Sidebar() {
  const { t } = useI18n();
  const scope = useScope(); // also while collapsed, for the counts in the legend
  const [open, setOpen] = useState(true);
  const [panel, setPanel] = useState<PanelId>("heat");

  if (!open) {
    return (
      <aside aria-label={t.analytics} className="shrink-0 border-l border-line bg-panel p-2">
        <button type="button" onClick={() => setOpen(true)} aria-label={t.showAnalytics} title={t.showAnalytics} className={iconButton}>
          <PanelRightOpen aria-hidden className="size-5" />
        </button>
      </aside>
    );
  }
  return (
    <aside aria-label={t.analytics} className="flex w-[30%] min-w-88 max-w-130 shrink-0 flex-col border-l border-line bg-panel">
      <div className="px-5 pb-3 pt-4">
        <KpiBar view={scope.view} />
      </div>
      <div className="flex items-center justify-between border-b border-line pl-5 pr-2">
        <nav aria-label={t.panelsLabel} className="flex gap-4 xl:gap-5">
          {DATA_PANELS.map(({ id }) => (
            <button
              key={id}
              type="button"
              aria-current={panel === id}
              onClick={() => setPanel(id)}
              className="-mb-px h-10 border-b-2 border-transparent text-ui text-muted hover:text-ink aria-[current=true]:border-ink aria-[current=true]:font-medium aria-[current=true]:text-ink"
            >
              {t.panels[id]}
            </button>
          ))}
        </nav>
        <button type="button" onClick={() => setOpen(false)} aria-label={t.hideAnalytics} title={t.hideAnalytics} className={iconButton}>
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>
      {/* Positioned, or text for screen readers only would lie outside this scroll area and make the page itself scroll. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <PanelContent panel={panel} scope={scope} onShowMap={() => {}} />
      </div>
    </aside>
  );
}
