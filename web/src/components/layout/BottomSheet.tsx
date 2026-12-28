"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { Drawer } from "vaul";
import { KpiBar } from "@/components/layout/KpiBar";
import { DATA_PANELS, LAYERS_PANEL, PanelContent, type PanelId } from "@/components/layout/panels";
import { HALF, HEADER_HEIGHT, type SheetLevel } from "@/components/layout/sheetLevels";
import { useI18n } from "@/i18n/useI18n";
import { useScope } from "@/workers/useScope";

const PANELS = [LAYERS_PANEL, ...DATA_PANELS];
const FULL = 0.94;
const LEVELS: readonly SheetLevel[] = ["peek", "half", "full"];
/** The level that suits each panel: rankings and comparisons are for reading, the others for use with the map. */
const levelFor = (panel: PanelId): SheetLevel => (panel === "priorities" || panel === "compare" ? "full" : "half");

/** Phones and tablets: a draggable sheet under a tab bar, so that every control is in reach of a thumb. */
export default function BottomSheet({ level, onLevelChange }: { level: SheetLevel; onLevelChange: (level: SheetLevel) => void }) {
  const { t } = useI18n();
  const scope = useScope();
  const [panel, setPanel] = useState<PanelId>("heat");
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const snapPoints = [`${HEADER_HEIGHT + (nav?.offsetHeight ?? 0)}px`, HALF, FULL];

  const choose = (id: PanelId) => {
    // A second tap on the open tab gives the map back.
    onLevelChange(id === panel && level !== "peek" ? "peek" : levelFor(id));
    setPanel(id);
  };

  return (
    <>
      {nav && (
        <Drawer.Root
          open
          modal={false}
          dismissible={false}
          handleOnly // so that a swipe over the content scrolls it, or draws on the plot
          noBodyStyles
          repositionInputs={false}
          snapPoints={snapPoints}
          activeSnapPoint={snapPoints[LEVELS.indexOf(level)]}
          setActiveSnapPoint={(point) => {
            const next = LEVELS[snapPoints.indexOf(point ?? "")];
            if (next) onLevelChange(next);
          }}
        >
          {/* Vaul does not pass `modal` on to the Radix dialog it is built from, which would then hide
              the map and the tab bar from screen readers and trap the keyboard in the sheet. */}
          <Dialog.Root open modal={false}>
            <Drawer.Portal>
              <Drawer.Content
                aria-describedby={undefined}
                data-level={level}
                className="fixed inset-x-0 bottom-0 z-20 mx-auto flex h-full max-w-2xl flex-col rounded-t-2xl border-x border-t border-edge bg-panel shadow-[0_-12px_32px_-8px_rgb(0_0_0/0.6)] outline-none"
              >
                <Drawer.Title className="sr-only">{t.analytics}</Drawer.Title>
                <div className="relative shrink-0 border-b border-line px-5 pt-5" style={{ height: HEADER_HEIGHT }}>
                  <span aria-hidden className="absolute inset-x-0 top-2 mx-auto h-1 w-10 rounded-full bg-control" />
                  <KpiBar view={scope.view} />
                  <Drawer.Handle className="sheet-handle" />
                </div>
                <div
                  // The sheet is always full height and slides down, so its hidden part is padding.
                  className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(var(--snap-point-height)+var(--nav-height))]"
                >
                  <PanelContent key={panel} panel={panel} scope={scope} onShowMap={() => onLevelChange("half")} />
                </div>
              </Drawer.Content>
            </Drawer.Portal>
          </Dialog.Root>
        </Drawer.Root>
      )}
      <nav
        ref={setNav}
        aria-label={t.panelsLabel}
        className="fixed inset-x-0 bottom-0 z-30 grid h-(--nav-height) grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]"
      >
        {PANELS.map(({ id, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={panel === id && level !== "peek"}
            onClick={() => choose(id)}
            className="flex flex-col items-center justify-center gap-0.5 text-2xs text-muted aria-[current=true]:font-medium aria-[current=true]:text-ink"
          >
            <span className={`rounded-full px-4 py-1 transition-colors duration-150 ${panel === id && level !== "peek" ? "bg-raised" : ""}`}>
              <Icon aria-hidden className="size-5" />
            </span>
            {t.panels[id]}
          </button>
        ))}
      </nav>
    </>
  );
}
