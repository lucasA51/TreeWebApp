"use client";

import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { useState } from "react";
import { KpiBar } from "@/components/layout/KpiBar";
import { DATA_PANELS, PanelContent, type PanelId } from "@/components/layout/panels";
import { useScope } from "@/workers/useScope";

/** Desktop: the analytics beside the map, about 30% of the width. */
export default function Sidebar() {
  const [open, setOpen] = useState(true);
  if (open) return <OpenSidebar onCollapse={() => setOpen(false)} />;
  return (
    <aside aria-label="Analytics" className="shrink-0 border-l border-line bg-panel p-2">
      <button type="button" onClick={() => setOpen(true)} aria-label="Show analytics" title="Show analytics" className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink">
        <PanelRightOpen aria-hidden className="size-5" />
      </button>
    </aside>
  );
}

function OpenSidebar({ onCollapse }: { onCollapse: () => void }) {
  const scope = useScope();
  const [panel, setPanel] = useState<PanelId>("heat");
  return (
    <aside aria-label="Analytics" className="flex w-[30%] min-w-88 shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex items-start gap-2 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <KpiBar view={scope.view} />
        </div>
        <button type="button" onClick={onCollapse} aria-label="Hide analytics" title="Hide analytics" className="-mr-2 -mt-1 rounded-lg p-2 text-muted hover:bg-raised hover:text-ink">
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>
      <nav aria-label="Analytics panels" className="grid grid-cols-4 border-b border-line px-2">
        {DATA_PANELS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={panel === id}
            onClick={() => setPanel(id)}
            className="h-10 border-b-2 border-transparent text-sm text-muted hover:text-ink aria-[current=true]:border-ink aria-[current=true]:font-medium aria-[current=true]:text-ink"
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <PanelContent panel={panel} scope={scope} onShowMap={() => {}} />
      </div>
    </aside>
  );
}
