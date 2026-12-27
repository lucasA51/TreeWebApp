import { create } from "zustand";
import { type HexLayer, type HexLayerId, type LayerId, topLayer } from "@/components/map/layers";
import type { Messages } from "@/i18n/locales/en";
import type { CityData } from "@/lib/data";
import { boundsOf } from "@/lib/geometry";
import type { Bounds, CityConfig, CityIndex, ClimateSeries, H3CellMetrics, H3CellRecord } from "@/types/spatial";
import type { Histogram } from "@/workers/statsEngine";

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

/** What went wrong, as the name of its message. */
type ErrorKey = keyof Messages["errors"];

/** The two neighborhoods being compared. */
export type Pins = readonly [string | null, string | null];

export interface MapState {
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
  pins: Pins;
  /** Where the map should fly. Each new object is a new request. */
  focus: { bounds: Bounds } | null;
  hoveredId: string | null;
  hoverSource: HoverSource;
  selectedIds: ReadonlySet<string>;
  /** How the cells in scope spread over a layer's legend. */
  histogram: Histogram | null;
  error: ErrorKey | null;

  setCityIndex: (index: CityIndex) => void;
  setCity: (id: string) => void;
  setCityData: (data: CityData) => void;
  setClimate: (climate: ClimateSeries) => void;
  updateLayer: (id: LayerId, change: Partial<LayerSettings>) => void;
  /** Show this hexagon layer and hide the others, or hide it if it was the only one. */
  switchToLayer: (id: HexLayerId) => void;
  setTreesInRange: (inRange: boolean) => void;
  setViewport: (viewport: Viewport) => void;
  /** Limit the statistics to a neighborhood and show it on the map. */
  setNeighborhood: (id: string | null) => void;
  setPin: (slot: 0 | 1, id: string | null) => void;
  togglePin: (id: string) => void;
  /** Select one cell and show it on the map. */
  showCell: (id: string) => void;
  setHovered: (id: string | null, source: HoverSource) => void;
  setSelected: (ids: Iterable<string>) => void;
  toggleSelected: (id: string) => void;
  setHistogram: (histogram: Histogram | null) => void;
  setError: (error: ErrorKey) => void;
}

const NO_PINS: Pins = [null, null];
const HEX_LAYER_IDS: readonly HexLayerId[] = ["arborization", "canopy", "heat", "bivariate", "incomeHeat", "priority"];
/** What belongs to one city. Layer settings carry over to the next. */
const NO_CITY = {
  cityData: null,
  climate: null,
  viewport: null,
  neighborhoodId: null,
  pins: NO_PINS,
  focus: null,
  hoveredId: null,
  selectedIds: new Set<string>(),
  histogram: null,
  error: null,
} satisfies Partial<MapState>;
const hidden: LayerSettings = { visible: false, opacity: 0.9 };

export const useMapStore = create<MapState>()((set) => ({
  ...NO_CITY,
  cityIndex: null,
  activeCityId: null,
  layers: {
    arborization: { visible: true, opacity: 0.9 },
    canopy: hidden,
    heat: hidden,
    bivariate: hidden,
    incomeHeat: hidden,
    priority: hidden,
    trees: { visible: true, opacity: 1 },
  },
  treesInRange: false,
  hoverSource: "map",

  setCityIndex: (cityIndex) => set({ cityIndex, activeCityId: cityIndex.default_city }),
  setCity: (id) => set((state) => (state.activeCityId === id ? state : { ...NO_CITY, activeCityId: id })),
  setCityData: (cityData) => set({ cityData }),
  setClimate: (climate) => set({ climate }),
  updateLayer: (id, change) =>
    set((state) => ({ layers: { ...state.layers, [id]: { ...state.layers[id], ...change } } })),
  switchToLayer: (id) =>
    set(({ layers }) => {
      const onlyThis = HEX_LAYER_IDS.every((other) => layers[other].visible === (other === id));
      const next = { ...layers };
      for (const other of HEX_LAYER_IDS) next[other] = { ...layers[other], visible: other === id && !onlyThis };
      return { layers: next };
    }),
  // These two fire on every frame of a zoom or pointer move: the same state skips the re-render.
  setTreesInRange: (treesInRange) => set((state) => (state.treesInRange === treesInRange ? state : { treesInRange })),
  setHovered: (hoveredId, hoverSource) =>
    set((state) => (state.hoveredId === hoveredId ? state : { hoveredId, hoverSource })),
  setViewport: (viewport) => set({ viewport }),
  setNeighborhood: (neighborhoodId) =>
    set(({ cityData, focus }) => {
      const cells = [...(cityData?.cells.values() ?? [])].filter((cell) => cell.neighborhood_id === neighborhoodId);
      const bounds = boundsOf(cells.map((cell) => cell.h3_index));
      return { neighborhoodId, focus: bounds ? { bounds } : focus };
    }),
  setPin: (slot, id) => set(({ pins }) => ({ pins: slot === 0 ? [id, pins[1]] : [pins[0], id] })),
  togglePin: (id) =>
    set(({ pins: [first, second] }) => {
      if (id === first) return { pins: [null, second] };
      if (id === second) return { pins: [first, null] };
      return { pins: first === null ? [id, second] : [first, id] };
    }),
  showCell: (id) => {
    const bounds = boundsOf([id]);
    set({ selectedIds: new Set([id]), focus: bounds && { bounds } });
  },
  setSelected: (ids) => set({ selectedIds: new Set(ids) }),
  toggleSelected: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      if (!selectedIds.delete(id)) selectedIds.add(id);
      return { selectedIds };
    }),
  setHistogram: (histogram) => set({ histogram }),
  setError: (error) => set({ error }),
}));

export const selectActiveCity = (state: MapState): CityConfig | undefined =>
  state.cityIndex?.cities.find((city) => city.id === state.activeCityId);

/** The layer that the legend, the plot and the tooltip explain. */
export const selectTopLayer = ({ cityData, layers }: MapState): HexLayer | undefined => topLayer(layers, cityData?.metrics);

export const selectIsLoading = ({ cityData, error }: MapState) => cityData === null && error === null;
export const selectHasFailed = ({ cityData, error }: MapState) => cityData === null && error !== null;

/** The cell under the pointer, on the map or on a chart, or the one last tapped. */
export const selectHoveredCell = ({ cityData, hoveredId }: MapState): H3CellRecord | undefined =>
  hoveredId ? cityData?.cells.get(hoveredId) : undefined;
