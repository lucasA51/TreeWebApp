import { create } from "zustand";
import type { CityData } from "@/lib/data";
import type { CityConfig, CityIndex, MetricKey } from "@/types/spatial";

interface MapState {
  cityIndex: CityIndex | null;
  activeCityId: string | null;
  cityData: CityData | null;
  activeMetric: MetricKey;
  hoveredId: string | null;
  selectedIds: ReadonlySet<string>;
  error: string | null;

  setCityIndex: (index: CityIndex) => void;
  setCityData: (data: CityData) => void;
  setHovered: (id: string | null) => void;
  toggleSelected: (id: string) => void;
  clearSelected: () => void;
  setError: (message: string) => void;
}

export const useMapStore = create<MapState>()((set) => ({
  cityIndex: null,
  activeCityId: null,
  cityData: null,
  activeMetric: "street_arborization_pct",
  hoveredId: null,
  selectedIds: new Set<string>(),
  error: null,

  setCityIndex: (cityIndex) => set({ cityIndex, activeCityId: cityIndex.default_city }),
  setCityData: (cityData) => set({ cityData, hoveredId: null, selectedIds: new Set() }),
  // Fires on every pointer move: returning the same state skips the re-render.
  setHovered: (hoveredId) => set((state) => (state.hoveredId === hoveredId ? state : { hoveredId })),
  toggleSelected: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      if (!selectedIds.delete(id)) selectedIds.add(id);
      return { selectedIds };
    }),
  clearSelected: () => set((state) => (state.selectedIds.size === 0 ? state : { selectedIds: new Set() })),
  setError: (error) => set({ error }),
}));

export const selectActiveCity = (state: MapState): CityConfig | undefined =>
  state.cityIndex?.cities.find((city) => city.id === state.activeCityId);
