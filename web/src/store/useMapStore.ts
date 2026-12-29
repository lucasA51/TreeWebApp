import { latLngToCell } from "h3-js";
import { create } from "zustand";
import { type HexLayer, type HexLayerId, type LayerId, topLayer } from "@/components/map/layers";
import type { Messages } from "@/i18n/locales/en";
import type { CityData } from "@/lib/data";
import { boundsOf, type Camera } from "@/lib/geometry";
import { plantCell } from "@/lib/planting";
import { formatLink, type SharedView } from "@/lib/shareLink";
import type { Street } from "@/lib/streets";
import type { Bounds, CityConfig, CityIndex, ClimateSeries, H3CellMetrics, H3CellRecord, MetricKey } from "@/types/spatial";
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
  /** The street found last. Its hexagons are selected with it. */
  street: Street | null;
  /** Where the map came to rest. Before it moves for the first time: where a link says to open it, or null. */
  camera: Camera | null;
  /** Where the map should fly. Each new object is a new request. */
  focus: { bounds: Bounds; isStreet?: boolean } | null;
  hoveredId: string | null;
  hoverSource: HoverSource;
  selectedIds: ReadonlySet<string>;
  /** Points of canopy that the planting tool adds to the chosen area. */
  addedCanopy: number;
  /** How the cells in scope spread over a layer's legend. */
  histogram: Histogram | null;
  error: ErrorKey | null;

  /** Open the city that a link names, as the link shows it, or else the default one. */
  setCityIndex: (index: CityIndex, link: SharedView) => void;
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
  /** Mark a street and select its hexagons. The map goes there, unless it was opened where a link says. */
  showStreet: (street: Street, options?: { move: boolean }) => void;
  clearStreet: () => void;
  setCamera: (camera: Camera) => void;
  setHovered: (id: string | null, source: HoverSource) => void;
  setSelected: (ids: Iterable<string>) => void;
  toggleSelected: (id: string) => void;
  setAddedCanopy: (points: number) => void;
  setHistogram: (histogram: Histogram | null) => void;
  setError: (error: ErrorKey) => void;
}

const PLANTED_METRICS: readonly MetricKey[] = ["canopy_cover_pct", "uhi_anomaly_delta_t", "priority_planting_score"];
const NO_PINS: Pins = [null, null];
const HEX_LAYER_IDS: readonly HexLayerId[] = ["arborization", "canopy", "heat", "bivariate", "incomeHeat", "priority", "change"];
/** What belongs to one city. Layer settings carry over to the next. */
const NO_CITY = {
  cityData: null,
  climate: null,
  viewport: null,
  neighborhoodId: null,
  pins: NO_PINS,
  street: null,
  camera: null,
  focus: null,
  hoveredId: null,
  selectedIds: new Set<string>(),
  addedCanopy: 0,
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
    change: hidden,
    trees: { visible: true, opacity: 1 },
  },
  treesInRange: false,
  hoverSource: "map",

  setCityIndex: (cityIndex, link) =>
    set(({ layers }) => {
      const known = cityIndex.cities.some(({ id }) => id === link.city);
      if (!known) return { cityIndex, activeCityId: cityIndex.default_city };
      const visible = (id: LayerId) => link.layers?.includes(id) ?? layers[id].visible;
      const shown = Object.entries(layers).map(([id, settings]) => [id, { ...settings, visible: visible(id as LayerId) }]);
      return { cityIndex, activeCityId: link.city, camera: link.camera, layers: Object.fromEntries(shown) as MapState["layers"] };
    }),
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
  showStreet: (street, { move } = { move: true }) =>
    set(({ cityData, focus }) => {
      if (!cityData) return {};
      const crossed = cellsOfStreet(street, cityData);
      const bounds = boundsOf(crossed);
      const known = crossed.filter((id) => cityData.cells.has(id));
      return { street, selectedIds: new Set(known), focus: move && bounds ? { bounds, isStreet: true } : focus };
    }),
  clearStreet: () =>
    set(({ street, cityData, selectedIds }) => {
      if (!street || !cityData) return { street: null };
      const crossed = new Set(cellsOfStreet(street, cityData));
      return { street: null, selectedIds: new Set([...selectedIds].filter((id) => !crossed.has(id))) };
    }),
  setCamera: (camera) => set({ camera }),
  setSelected: (ids) => set({ selectedIds: new Set(ids) }),
  toggleSelected: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      if (!selectedIds.delete(id)) selectedIds.add(id);
      return { selectedIds };
    }),
  setAddedCanopy: (addedCanopy) => set({ addedCanopy }),
  setHistogram: (histogram) => set({ histogram }),
  setError: (error) => set({ error }),
}));

/** The hexagons of the finest size that a street crosses, whether or not they have data. */
export const cellsOfStreet = ({ points }: Street, { finestResolution }: CityData): string[] => [
  ...new Set(points.map(([lng, lat]) => latLngToCell(lat, lng, finestResolution))),
];

type AreaState = Pick<MapState, "cityData" | "neighborhoodId" | "selectedIds">;

/** Whether the planting tool has somewhere to plant: the selected hexagons, or else the chosen neighborhood. */
const hasPlantingArea = ({ neighborhoodId, selectedIds }: AreaState) => selectedIds.size > 0 || neighborhoodId !== null;

// Without an area nothing is planted, and the next one starts from what is there now.
useMapStore.subscribe((state) => {
  if (state.addedCanopy > 0 && !hasPlantingArea(state)) state.setAddedCanopy(0);
});

/** The hexagons to plant, of every size that the map can show. */
export function plantingCells({ cityData, neighborhoodId, selectedIds }: AreaState): H3CellRecord[] {
  if (!cityData) return [];
  if (selectedIds.size > 0) return [...selectedIds].flatMap((id) => cityData.cells.get(id) ?? []);
  return neighborhoodId === null ? [] : [...cityData.cells.values()].filter((cell) => cell.neighborhood_id === neighborhoodId);
}

type Planted = ReadonlyMap<string, H3CellRecord>;
const NOTHING_PLANTED: Planted = new Map();
let lastPlanted: { state: MapState; planted: Planted } | null = null;

/** The planted hexagons with their estimated values, by H3 index. The same map until something about it changes. */
export function selectPlanted(state: MapState): Planted {
  const cooling = state.cityData?.metrics.canopy_cooling;
  if (state.addedCanopy === 0 || !cooling) return NOTHING_PLANTED;
  const last = lastPlanted;
  if (last && (["cityData", "neighborhoodId", "selectedIds", "addedCanopy"] as const).every((key) => last.state[key] === state[key])) return last.planted;
  const planted = new Map(plantingCells(state).map((cell) => [cell.h3_index, plantCell(cell, state.addedCanopy, cooling)]));
  lastPlanted = { state, planted };
  return planted;
}

/** Whether the colors on the map depend on canopy or heat, so that planting changes them. */
export const selectShowsPlanting = (state: MapState): boolean => selectTopLayer(state)?.metrics.some((metric) => PLANTED_METRICS.includes(metric)) ?? false;

/** What the page shows, as the end of its address. */
export const selectLink = ({ activeCityId, layers, camera, neighborhoodId, street }: MapState): string =>
  formatLink({
    city: activeCityId,
    layers: (Object.keys(layers) as LayerId[]).filter((id) => layers[id].visible),
    camera,
    neighborhoodId,
    streetId: street?.id ?? null,
  });

export const selectActiveCity = (state: MapState): CityConfig | undefined =>
  state.cityIndex?.cities.find((city) => city.id === state.activeCityId);

/** The layer that the legend, the plot and the tooltip explain. */
export const selectTopLayer = ({ cityData, layers }: MapState): HexLayer | undefined => topLayer(layers, cityData?.metrics);

export const selectIsLoading = ({ cityData, error }: MapState) => cityData === null && error === null;
export const selectHasFailed = ({ cityData, error }: MapState) => cityData === null && error !== null;

/** The cell under the pointer, on the map or on a chart, or the one last tapped. If it is planted, with its estimated values. */
export const selectHoveredCell = (state: MapState): H3CellRecord | undefined =>
  state.hoveredId ? (selectPlanted(state).get(state.hoveredId) ?? state.cityData?.cells.get(state.hoveredId)) : undefined;
