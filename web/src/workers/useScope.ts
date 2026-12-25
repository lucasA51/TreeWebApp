import { type Remote, wrap } from "comlink";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CityData } from "@/lib/data";
import { type MapState, selectTopLayer, useMapStore } from "@/store/useMapStore";
import type { StatsWorker } from "@/workers/stats.worker";
import { NO_CLASS, type ScopeQuery, type ScopeView } from "@/workers/statsEngine";

function currentQuery(): ScopeQuery | null {
  const state = useMapStore.getState();
  const { viewport, neighborhoodId, selectedIds } = state;
  return viewport && { ...viewport, neighborhoodId, selectedIds, colorBy: selectTopLayer(state)?.id ?? null };
}

/** Fading a layer changes `layers` too, but not the answer. */
const affectsQuery = (state: MapState, previous: MapState) =>
  (["cityData", "viewport", "neighborhoodId", "selectedIds"] as const).some((key) => state[key] !== previous[key]) ||
  selectTopLayer(state) !== selectTopLayer(previous);

export interface Scope {
  view: ScopeView | null;
  /** Every cell in scope, or the selected cells if there are any. */
  listCells: () => Promise<string[]>;
}

/**
 * Statistics for the current scope and selection, recomputed in the worker whenever either changes.
 *
 * It listens to the store directly, so panning renders the charts once per answer instead of once
 * per map frame. Changes that arrive while the worker is busy collapse into one more query.
 */
export function useScope(): Scope {
  const [view, setView] = useState<ScopeView | null>(null);
  const workerRef = useRef<Remote<StatsWorker> | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("./stats.worker.ts", import.meta.url), { type: "module" });
    const stats = wrap<StatsWorker>(worker);
    workerRef.current = stats;
    let loaded: CityData | null = null;
    let running = false;
    let outdated = false;
    let stopped = false;

    const { setClassCounts, setError } = useMapStore.getState();
    const update = async () => {
      outdated = true;
      if (running) return;
      running = true;
      while (outdated && !stopped) {
        outdated = false;
        const { cityData } = useMapStore.getState();
        if (!cityData) {
          setView(null); // changing city
          break;
        }
        if (cityData !== loaded) {
          await stats.load([...cityData.cells.values()], cityData.metrics.tercile_breaks);
          loaded = cityData;
        }
        const query = currentQuery();
        if (!query) break;
        const next = await stats.query(query);
        if (stopped) break;
        setView(next);
        // The legend stands outside the panel that shows the view, so its numbers go through the store.
        const { colorBy, classStarts } = next;
        setClassCounts(colorBy && { layerId: colorBy, counts: classStarts.slice(1, NO_CLASS + 1).map((end, cls) => end - classStarts[cls]!) });
      }
      running = false;
    };
    const fail = (error: unknown) => {
      console.error(error);
      setError("The statistics could not be calculated. Reload the page.");
    };
    worker.addEventListener("error", fail);

    update().catch(fail);
    const unsubscribe = useMapStore.subscribe((state, previous) => {
      if (affectsQuery(state, previous)) update().catch(fail);
    });
    return () => {
      stopped = true;
      setClassCounts(null); // nothing keeps them up to date any more
      workerRef.current = null;
      unsubscribe();
      worker.terminate();
    };
  }, []);

  const listCells = useCallback(async () => {
    const query = currentQuery();
    if (!query || !workerRef.current) return [];
    return query.selectedIds.size > 0 ? [...query.selectedIds] : workerRef.current.cellIds(query);
  }, []);

  return { view, listCells };
}
