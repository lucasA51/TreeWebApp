import { wrap } from "comlink";
import { useEffect, useState } from "react";
import type { CityData } from "@/lib/data";
import { useMapStore } from "@/store/useMapStore";
import type { StatsWorker } from "@/workers/stats.worker";
import type { CorrelationView } from "@/workers/statsEngine";

/**
 * Statistics for the current scope and selection, recomputed in the worker whenever either changes.
 *
 * It listens to the store directly, so panning renders the charts once per answer instead of once
 * per map frame. Changes that arrive while the worker is busy collapse into one more query.
 */
export function useCorrelation(): CorrelationView | null {
  const [view, setView] = useState<CorrelationView | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("./stats.worker.ts", import.meta.url), { type: "module" });
    const stats = wrap<StatsWorker>(worker);
    let loaded: CityData | null = null;
    let running = false;
    let outdated = false;
    let stopped = false;

    const update = async () => {
      outdated = true;
      if (running) return;
      running = true;
      while (outdated && !stopped) {
        outdated = false;
        const { cityData, viewport, neighborhoodId, selectedIds } = useMapStore.getState();
        if (!cityData || !viewport) break;
        if (cityData !== loaded) {
          await stats.load([...cityData.cells.values()]);
          loaded = cityData;
        }
        const next = await stats.query({ ...viewport, neighborhoodId, selectedIds });
        if (!stopped) setView(next);
      }
      running = false;
    };
    const fail = (error: unknown) => {
      console.error(error);
      useMapStore.getState().setError("The statistics could not be calculated. Reload the page.");
    };
    worker.addEventListener("error", fail);

    update().catch(fail);
    const unsubscribe = useMapStore.subscribe((state, previous) => {
      const changed = (["cityData", "viewport", "neighborhoodId", "selectedIds"] as const).some((key) => state[key] !== previous[key]);
      if (changed) update().catch(fail);
    });
    return () => {
      stopped = true;
      unsubscribe();
      worker.terminate();
    };
  }, []);

  return view;
}
