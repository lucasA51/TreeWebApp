import { create } from "zustand";
import type { LayerId } from "@/components/map/layers";
import type { CityData } from "@/lib/data";
import type { Bounds, CityConfig, CityIndex, ClimateSeries, H3CellMetrics } from "@/types/spatial";

export interface LayerSettings {
  visible: boolean;
  opacity: number; // 0 to 1
}

export interface Viewport {
  bounds: Bounds;
  /** The hexagon size drawn at the current zoom. */
  resolution: H3CellMetrics["resolution"];
}

type HoverSource = "map" | "chart";

interface MapState {
  cityIndex: CityIndex | null;
  activeCityId: string | null;
  cityData: CityData | null;
  climate: ClimateSeries | null;
  layers: Readonly<Record<LayerId, LayerSettings>>;
  /** Whether the map is zoomed in far enough to draw single trees. */
  treesInRange: boolean;
  viewport: Viewport | null;
  /** When set, the statistics cover this neighborhood instead of the cells in view. */
  neighborhoodId: string | null;
  hoveredId: string | null;
  hoverSource: HoverSource;
  selectedIds: ReadonlySet<string>;
  error: string | null;

  setCityIndex: (index: CityIndex) => void;
  setCityData: (data: CityData) => void;
  setClimate: (climate: ClimateSeries) => void;
  updateLayer: (id: LayerId, change: Partial<LayerSettings>) => void;
  setTreesInRange: (inRange: boolean) => void;
  setViewport: (viewport: Viewport) => void;
  setNeighborhood: (id: string | null) => void;
  setHovered: (id: string | null, source: HoverSource) => void;
  setSelected: (ids: Iterable<string>) => void;
  toggleSelected: (id: string) => void;
  setError: (message: string) => void;
}

const hidden: LayerSettings = { visible: false, opacity: 0.8 };

export const useMapStore = create<MapState>()((set) => ({
  cityIndex: null,
  activeCityId: null,
  cityData: null,
  climate: null,
  layers: {
    arborization: { visible: true, opacity: 0.8 },
    canopy: hidden,
    heat: hidden,
    bivariate: hidden,
    priority: hidden,
    trees: { visible: true, opacity: 1 },
  },
  treesInRange: false,
  viewport: null,
  neighborhoodId: null,
  hoveredId: null,
  hoverSource: "map",
  selectedIds: new Set<string>(),
  error: null,

  setCityIndex: (cityIndex) => set({ cityIndex, activeCityId: cityIndex.default_city }),
  setCityData: (cityData) =>
    set({ cityData, climate: null, neighborhoodId: null, hoveredId: null, selectedIds: new Set() }),
  setClimate: (climate) => set({ climate }),
  updateLayer: (id, change) =>
    set((state) => ({ layers: { ...state.layers, [id]: { ...state.layers[id], ...change } } })),
  // These two fire on every frame of a zoom or pointer move: the same state skips the re-render.
  setTreesInRange: (treesInRange) => set((state) => (state.treesInRange === treesInRange ? state : { treesInRange })),
  setHovered: (hoveredId, hoverSource) =>
    set((state) => (state.hoveredId === hoveredId ? state : { hoveredId, hoverSource })),
  setViewport: (viewport) => set({ viewport }),
  setNeighborhood: (neighborhoodId) => set({ neighborhoodId }),
  setSelected: (ids) => set({ selectedIds: new Set(ids) }),
  toggleSelected: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      if (!selectedIds.delete(id)) selectedIds.add(id);
      return { selectedIds };
    }),
  setError: (error) => set({ error }),
}));

export const selectActiveCity = (state: MapState): CityConfig | undefined =>
  state.cityIndex?.cities.find((city) => city.id === state.activeCityId);
