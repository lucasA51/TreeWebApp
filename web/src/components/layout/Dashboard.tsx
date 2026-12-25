"use client";

import dynamic from "next/dynamic";
import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { LayerPanel } from "@/components/map/LayerPanel";
import { HEX_LAYERS } from "@/components/map/layers";
import { loadCityData, loadCityIndex } from "@/lib/data";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

// MapLibre and Deck.gl need a browser, so they are left out of the static prerender.
const MapView = dynamic(() => import("@/components/map/MapView"), { ssr: false });

function useCityLoader() {
  const activeCityId = useMapStore((state) => state.activeCityId);
  const { setCityIndex, setCityData, setError } = useMapStore.getState();

  useEffect(() => {
    const controller = new AbortController();
    const fail = (error: unknown) => {
      if (controller.signal.aborted) return;
      console.error(error);
      setError("The city data could not be loaded. Check your connection and reload.");
    };
    if (activeCityId === null) loadCityIndex(controller.signal).then(setCityIndex, fail);
    else loadCityData(activeCityId, controller.signal).then(setCityData, fail);
    return () => controller.abort();
  }, [activeCityId, setCityIndex, setCityData, setError]);
}

export function Dashboard() {
  useCityLoader();
  const city = useMapStore(selectActiveCity);
  const grid = useMapStore((state) => state.cityIndex?.grid);
  const error = useMapStore((state) => state.error);
  const loading = useMapStore((state) => state.cityData === null);
  const isSample = useMapStore(({ cityData, layers }) =>
    HEX_LAYERS.some(({ id, metrics }) => layers[id].visible && metrics.some((m) => cityData?.metrics.provenance[m]?.is_fixture)),
  );

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {city && grid && <MapView key={city.id} city={city} grid={grid} />}

      <div className="pointer-events-none absolute inset-x-3 bottom-10 top-3 flex flex-col items-start gap-2 *:pointer-events-auto lg:bottom-3 lg:right-auto">
        <header className="max-w-[calc(100%-3rem)] rounded-xl border border-line bg-panel px-3 py-2 shadow-xl">
          <h1 className="text-sm font-semibold text-ink">{city?.name ?? "Arbor Dashboard"}</h1>
          <p className="text-xs text-muted">{loading && !error ? "Loading data…" : "Urban trees and heat"}</p>
        </header>
        {isSample && (
          <p className="flex items-center gap-1.5 rounded-lg border border-warn/50 bg-panel px-2.5 py-1.5 text-xs text-warn shadow-xl">
            <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
            Sample data, not real measurements
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-danger/60 bg-panel px-2.5 py-1.5 text-xs text-danger shadow-xl">
            {error}
          </p>
        )}
        <div className="mt-auto flex min-h-0 w-full flex-col justify-end lg:mt-0 lg:w-auto lg:justify-start">
          <LayerPanel />
        </div>
      </div>
    </main>
  );
}
