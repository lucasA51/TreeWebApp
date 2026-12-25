import { create } from "zustand";
import type { LayerId } from "@/components/map/layers";
import type { CityData } from "@/lib/data";
import type { CityConfig, CityIndex } from "@/types/spatial";

export interface LayerSettings {
  visible: boolean;
  opacity: number; // 0 to 1
}

interface MapState {
  cityIndex: CityIndex | null;
  activeCityId: string | null;
  cityData: CityData | null;
  layers: Readonly<Record<LayerId, LayerSettings>>;
  /** Whether the map is zoomed in far enough to draw single trees. */
  treesInRange: boolean;
  hoveredId: string | null;
  selectedIds: ReadonlySet<string>;
  error: string | null;

  setCityIndex: (index: CityIndex) => void;
  setCityData: (data: CityData) => void;
  updateLayer: (id: LayerId, change: Partial<LayerSettings>) => void;
  setTreesInRange: (inRange: boolean) => void;
  setHovered: (id: string | null) => void;
  toggleSelected: (id: string) => void;
  clearSelected: () => void;
  setError: (message: string) => void;
}

const hidden: LayerSettings = { visible: false, opacity: 0.8 };

export const useMapStore = create<MapState>()((set) => ({
  cityIndex: null,
  activeCityId: null,
  cityData: null,
  layers: {
    arborization: { visible: true, opacity: 0.8 },
    canopy: hidden,
    heat: hidden,
    bivariate: hidden,
    priority: hidden,
    trees: { visible: true, opacity: 1 },
  },
  treesInRange: false,
  hoveredId: null,
  selectedIds: new Set<string>(),
  error: null,

  setCityIndex: (cityIndex) => set({ cityIndex, activeCityId: cityIndex.default_city }),
  setCityData: (cityData) => set({ cityData, hoveredId: null, selectedIds: new Set() }),
  updateLayer: (id, change) =>
    set((state) => ({ layers: { ...state.layers, [id]: { ...state.layers[id], ...change } } })),
  // These two fire on every frame of a zoom or pointer move: the same state skips the re-render.
  setTreesInRange: (treesInRange) => set((state) => (state.treesInRange === treesInRange ? state : { treesInRange })),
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
