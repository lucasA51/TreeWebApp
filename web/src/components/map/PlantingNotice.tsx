import { Sprout, X } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { selectPlanted, selectShowsPlanting, useMapStore } from "@/store/useMapStore";

/** Says that part of the map is an estimate, for as long as it is. */
export function PlantingNotice() {
  const { t: { planting: t }, integer } = useI18n();
  const added = useMapStore((state) => state.addedCanopy);
  const isShown = useMapStore((state) => selectPlanted(state).size > 0 && selectShowsPlanting(state));
  const setAddedCanopy = useMapStore((state) => state.setAddedCanopy);
  if (!isShown) return null;
  return (
    <div role="status" className="glass flex items-center gap-1.5 rounded-lg pl-2.5 text-xs text-ink max-lg:mx-3">
      <Sprout aria-hidden className="size-3.5 shrink-0" />
      {t.notice(added, integer(added))}
      <button
        type="button"
        aria-label={t.stop}
        title={t.stop}
        onClick={() => setAddedCanopy(0)}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink lg:size-8"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
