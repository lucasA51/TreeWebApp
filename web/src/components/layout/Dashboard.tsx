"use client";

import dynamic from "next/dynamic";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { type SheetLevel, sheetCover } from "@/components/layout/sheetLevels";
import { LayerSwitcher, LegendCard } from "@/components/map/LayerPanel";
import { LayerPills } from "@/components/map/LayerPills";
import { HEX_LAYERS } from "@/components/map/layers";
import { useI18n, useLocaleStore } from "@/i18n/useI18n";
import { loadCityData, loadCityIndex, loadClimate } from "@/lib/data";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { registerServiceWorker } from "@/service-worker/register";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

// MapLibre and Deck.gl need a browser, so they are left out of the static prerender.
const MapView = dynamic(() => import("@/components/map/MapView"), { ssr: false });
const Sidebar = dynamic(() => import("@/components/layout/Sidebar"), { ssr: false });
const BottomSheet = dynamic(() => import("@/components/layout/BottomSheet"), { ssr: false });

/** The cards cover the left of the map on wide screens; on others, the pills and legend cover its ends. */
const WIDE_CLEARANCE = { top: 24, right: 24, bottom: 24, left: 304 };
const NARROW_CLEARANCE = { top: 48, right: 8, bottom: 120, left: 8 };

function useCityLoader() {
  const activeCityId = useMapStore((state) => state.activeCityId);
  const { setCityIndex, setCityData, setClimate, setError } = useMapStore.getState();

  useEffect(() => {
    const controller = new AbortController();
    const fail = (error: unknown) => {
      if (controller.signal.aborted) return;
      console.error(error);
      setError("city");
    };
    const loadCity = async (cityId: string) => {
      const cityData = await loadCityData(cityId, controller.signal);
      controller.signal.throwIfAborted(); // another city was chosen while the last bytes were parsed
      setCityData(cityData);
      if (!cityData.metrics.context_provenance.climate) return;
      const climate = await loadClimate(cityId, controller.signal);
      controller.signal.throwIfAborted();
      setClimate(climate);
    };
    if (activeCityId === null) loadCityIndex(controller.signal).then(setCityIndex, fail);
    else loadCity(activeCityId).catch(fail);
    return () => controller.abort();
  }, [activeCityId, setCityIndex, setCityData, setClimate, setError]);
}

/** Shows the page once it is in the reader's language. */
function useReveal() {
  const ready = useLocaleStore((state) => state.ready);
  useEffect(() => {
    if (ready) document.documentElement.removeAttribute("data-locale-pending");
  }, [ready]);
}

export function Dashboard() {
  useReveal();
  useCityLoader();
  useEffect(registerServiceWorker, []);
  const city = useMapStore(selectActiveCity);
  const grid = useMapStore((state) => state.cityIndex?.grid);
  const { t } = useI18n();
  const languageFailed = useLocaleStore((state) => state.failed);
  const error = useMapStore((state) => state.error) ?? (languageFailed ? "language" : null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [sheet, setSheet] = useState<SheetLevel>("peek");
  const isSample = useMapStore(({ cityData, layers }) =>
    HEX_LAYERS.some(({ id, metrics }) => layers[id].visible && metrics.some((m) => cityData?.metrics.provenance[m]?.is_fixture)),
  );

  return (
    <main className="flex h-dvh w-full overflow-hidden">
      <div className="relative min-h-0 min-w-0 flex-1">
        <div className="absolute inset-x-0 top-0" style={{ bottom: isDesktop ? 0 : sheetCover(sheet) }}>
          {city && grid && (
            <MapView city={city} grid={grid} clearance={isDesktop ? WIDE_CLEARANCE : NARROW_CLEARANCE} />
          )}

          <div className="pointer-events-none absolute inset-y-0 left-0 flex max-w-full flex-col items-start gap-2 pt-3 *:pointer-events-auto max-lg:right-0 lg:pb-3 lg:pl-3">
            {isDesktop ? (
              <LayerSwitcher />
            ) : (
              // A full sheet covers half of each pill, so they give way to it.
              <div inert={sheet === "full"} className="w-full transition-opacity duration-200 inert:pointer-events-none inert:opacity-0">
                <LayerPills />
              </div>
            )}
            {isSample && (
              <p className="glass flex items-center gap-1.5 rounded-lg !border-warn/50 px-2.5 py-1.5 text-xs text-warn max-lg:mx-3">
                <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
                {t.sampleWarning}
              </p>
            )}
            {error && (
              <div role="alert" className="glass flex items-center gap-2 rounded-lg !border-danger/60 py-1 pl-3 pr-1 text-xs text-danger max-lg:mx-3">
                {t.errors[error]}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="h-11 shrink-0 rounded-md px-3 font-medium text-ink hover:bg-raised lg:h-8"
                >
                  {t.reload}
                </button>
              </div>
            )}
            {/* In a short window the legend gives way to the layers, and scrolls. */}
            <div className="mt-auto flex min-h-0 max-lg:mb-11 max-lg:ml-3 max-lg:mr-16">
              <LegendCard detailed={isDesktop} />
            </div>
          </div>
        </div>
      </div>
      {isDesktop ? <Sidebar /> : <BottomSheet level={sheet} onLevelChange={setSheet} />}
    </main>
  );
}
