"use client";

import dynamic from "next/dynamic";
import { ChartScatter, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { LayerPanel } from "@/components/map/LayerPanel";
import { HEX_LAYERS } from "@/components/map/layers";
import { loadCityData, loadCityIndex, loadClimate } from "@/lib/data";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

// MapLibre and Deck.gl need a browser, so they are left out of the static prerender.
const MapView = dynamic(() => import("@/components/map/MapView"), { ssr: false });
const AnalyticsPanel = dynamic(() => import("@/components/layout/AnalyticsPanel"), { ssr: false });

function useCityLoader() {
  const activeCityId = useMapStore((state) => state.activeCityId);
  const { setCityIndex, setCityData, setClimate, setError } = useMapStore.getState();

  useEffect(() => {
    const controller = new AbortController();
    const fail = (error: unknown) => {
      if (controller.signal.aborted) return;
      console.error(error);
      setError("The city data could not be loaded. Check your connection and reload.");
    };
    const loadCity = async (cityId: string) => {
      const cityData = await loadCityData(cityId, controller.signal);
      setCityData(cityData);
      if (cityData.metrics.context_provenance.climate) setClimate(await loadClimate(cityId, controller.signal));
    };
    if (activeCityId === null) loadCityIndex(controller.signal).then(setCityIndex, fail);
    else loadCity(activeCityId).catch(fail);
    return () => controller.abort();
  }, [activeCityId, setCityIndex, setCityData, setClimate, setError]);
}

export function Dashboard() {
  useCityLoader();
  const city = useMapStore(selectActiveCity);
  const grid = useMapStore((state) => state.cityIndex?.grid);
  const error = useMapStore((state) => state.error);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [chartsOpen, setChartsOpen] = useState(false);
  const loading = useMapStore((state) => state.cityData === null);
  const isSample = useMapStore(({ cityData, layers }) =>
    HEX_LAYERS.some(({ id, metrics }) => layers[id].visible && metrics.some((m) => cityData?.metrics.provenance[m]?.is_fixture)),
  );

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden lg:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1">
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
          {!chartsOpen && (
            <button
              type="button"
              onClick={() => setChartsOpen(true)}
              className="flex h-11 items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-ink shadow-xl lg:hidden"
            >
              <ChartScatter aria-hidden className="size-4" />
              Charts
            </button>
          )}
          <div className="mt-auto flex min-h-0 w-full flex-col justify-end lg:mt-0 lg:w-auto lg:justify-start">
            <LayerPanel />
          </div>
        </div>
      </div>

      {(isDesktop || chartsOpen) && (
        <aside
          aria-label="Charts"
          className="h-[55dvh] shrink-0 overflow-y-auto overscroll-contain border-t border-line bg-panel lg:h-auto lg:w-[30%] lg:min-w-88 lg:border-l lg:border-t-0"
        >
          <AnalyticsPanel onClose={() => setChartsOpen(false)} />
        </aside>
      )}
    </main>
  );
}
