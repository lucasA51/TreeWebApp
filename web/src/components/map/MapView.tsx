"use client";

import { H3HexagonLayer, TileLayer } from "@deck.gl/geo-layers";
import { PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { addProtocol, LngLat as MapLibreLngLat, type MapMouseEvent, Map as MapLibreMap, Marker, NavigationControl, type PaddingOptions, setWorkerUrl, type VectorTileSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { cellsToMultiPolygon, getResolution, latLngToCell } from "h3-js";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CellTooltip, moveTooltip } from "@/components/map/CellTooltip";
import type { Rgb } from "@/components/map/colorScale";
import { HEX_LAYERS, isAvailable, TREES_LAYER, TREES_MIN_ZOOM } from "@/components/map/layers";
import { buildMapStyle, CELLS_SOURCE, cellSourceLayer, FIRST_OVERLAY_LAYER, LABEL_LAYER, sourceUrls } from "@/components/map/mapStyle";
import type { Messages } from "@/i18n/locales/en";
import { useI18n } from "@/i18n/useI18n";
import { pmtilesProtocol } from "@/lib/archives";
import { cityFileUrl, gridLevelAt } from "@/lib/data";
import { keepInside } from "@/lib/geometry";
import { type LngLat, treeTileLoader } from "@/lib/treeTiles";
import { selectPlanted, useMapStore } from "@/store/useMapStore";
import type { Bounds, CityConfig, GridLevel, H3CellRecord } from "@/types/spatial";

const MAX_PIXEL_RATIO = 2; // a 3x phone screen would more than double the fragment work

// Read by MapLibreOverlay when interleaving, but missing from Deck.gl's layer prop types.
const belowRoads: object = { beforeId: FIRST_OVERLAY_LAYER };
const belowLabels: object = { beforeId: LABEL_LAYER };

/** Deck.gl raises opacity to the power 1/2.2. Undo that, so 50% on the slider covers 50%. */
const shaderOpacity = (opacity: number) => opacity ** 2.2;

const MAX_ZOOM = 18;
const FOCUS_MAX_ZOOM = 14;
const STREET_MAX_ZOOM = 15.5;
const STREET_CARD_HEIGHT = 180; // pixels at the top that the card of a found street covers
const STREET_MIN_HEIGHT = 120; // pixels left for the street itself, in a short window
const FOCUS_MARGIN = 24; // pixels around a place that the map moves to
const MARGIN_DEG = 0.4; // the basemap ends this far beyond a city's bbox: CONTEXT_PADDING_DEG in 01_fetch_sources.py

const INK: Rgb = [242, 245, 247];
/** Drawn under light lines and dots, so that they stay visible on any color. */
const CASING: Rgb = [12, 16, 20];
/** Leaves a gap between hexagons, so that neighbors of the same color still read as cells. */
const CELL_COVERAGE = 0.95;

/** The outline of a group of cells of one size, as closed rings: one for each part and each hole. */
const ringsAround = (cellIds: string[]) => cellsToMultiPolygon(cellIds, true).flat() as LngLat[][];

/** A light line over a dark one, which shows on every color of every ramp. Widths in pixels. */
const cased = (casing: number, line: number) => [[casing, CASING], [line, INK]] as const;

const casedOutline = (id: string, rings: LngLat[][], widths: ReturnType<typeof cased>) =>
  widths.map(
    ([width, color]) =>
      new PathLayer<LngLat[]>({
        id: `${id}-${width}`,
        data: rings,
        ...belowLabels,
        getPath: (ring) => ring,
        getColor: [...color],
        getWidth: width,
        widthUnits: "pixels",
        jointRounded: true,
      }),
  );

/** The letter of a compared neighborhood, as in ComparePanel, on the northern tip of its largest part. */
function letterMarker(letter: string, rings: LngLat[][]): Marker {
  const largest = rings.reduce((a, b) => (b.length > a.length ? b : a));
  const element = document.createElement("div");
  element.className = "pointer-events-none grid size-5 place-items-center rounded-full bg-ink text-2xs font-bold text-surface ring-2 ring-surface";
  element.textContent = letter;
  return new Marker({ element, anchor: "bottom", offset: [0, -4] }).setLngLat(largest.reduce((a, b) => (b[1] > a[1] ? b : a)));
}

/** MapLibre's own controls. It takes their text only once, when the map is made. */
function labelControls(map: MapLibreMap, { map: text }: Messages) {
  map.getCanvas().setAttribute("aria-label", text.title);
  const labels = { "zoom-in": text.zoomIn, "zoom-out": text.zoomOut, "attrib-button": text.toggleAttribution };
  for (const [name, label] of Object.entries(labels)) {
    const control = map.getContainer().querySelector<HTMLElement>(`.maplibregl-ctrl-${name}`);
    control?.setAttribute("aria-label", label);
    control?.setAttribute("title", label);
  }
}

/** A pin on the busiest hexagon of the street. Neutral, like every mark that is not a measurement. */
function streetPin([lng, lat]: LngLat): Marker {
  const element = document.createElement("div");
  element.className = "pointer-events-none";
  element.dataset.testid = "street-pin";
  element.innerHTML =
    '<svg aria-hidden="true" width="28" height="36" viewBox="0 0 28 36"><path d="M14 1.5C7 1.5 1.5 7 1.5 14c0 8.5 12.5 20 12.5 20s12.5-11.5 12.5-20C26.5 7 21 1.5 14 1.5Z" fill="#f2f5f7" stroke="#0c1014" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#0c1014"/></svg>';
  return new Marker({ element, anchor: "bottom" }).setLngLat([lng, lat]);
}

let mapLibreConfigured = false;
function configureMapLibre() {
  if (mapLibreConfigured) return;
  // MapLibre 6 cannot find its own worker once bundled, so point it at the emitted file.
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
  addProtocol("pmtiles", pmtilesProtocol.tile);
  mapLibreConfigured = true;
}

interface MapViewProps {
  city: CityConfig;
  grid: GridLevel[];
  /** Pixels along each edge that cards cover. The map centers places in the rest. */
  clearance: PaddingOptions;
}

/**
 * Keep the camera around one city: the tiles hold nothing else. MapLibre's own `maxBounds` leaves out the part under
 * the padding, so the map would show where the basemap ends there.
 */
function stayAround(map: MapLibreMap, { bbox: [west, south, east, north] }: CityConfig) {
  const basemap: Bounds = [west - MARGIN_DEG, south - MARGIN_DEG, east + MARGIN_DEG, north + MARGIN_DEG];
  map.setTransformConstrain(({ lng, lat }, zoom) => {
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding();
    const camera = keepInside(basemap, [width, height], [(width + left - right) / 2, (height + top - bottom) / 2], {
      center: [lng, lat],
      zoom: Math.min(zoom, MAX_ZOOM),
    });
    return { center: new MapLibreLngLat(...camera.center), zoom: camera.zoom };
  });
}

/** Note where the map came to rest, for links. */
function recordCamera(map: MapLibreMap) {
  const { lng, lat } = map.getCenter();
  useMapStore.getState().setCamera({ center: [lng, lat], zoom: map.getZoom() });
}

/** Tell the statistics what the map shows. */
function measureView(map: MapLibreMap, grid: GridLevel[]) {
  const level = gridLevelAt(grid, map.getZoom());
  const area = map.getBounds();
  if (!level) return;
  useMapStore.getState().setViewport({
    bounds: [area.getWest(), area.getSouth(), area.getEast(), area.getNorth()],
    resolution: level.resolution,
  });
}

export default function MapView({ city, grid, clearance }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const overlayRef = useRef<MapLibreOverlay | null>(null);
  /** The city whose tiles the map holds. It lags behind `city` until the effect below has run. */
  const shownCityRef = useRef<string | null>(null);
  const travelingRef = useRef(false);
  const [first] = useState(() => ({ city, clearance, camera: useMapStore.getState().camera ?? city }));
  const [level, setLevel] = useState(() => gridLevelAt(grid, first.camera.zoom));
  const [tileCells, setTileCells] = useState<ReadonlySet<string>>(() => new Set());

  const { t } = useI18n();
  const cityData = useMapStore((state) => state.cityData);
  const layers = useMapStore((state) => state.layers);
  const treesInRange = useMapStore((state) => state.treesInRange);
  // Tracing thousands of cells takes longer than a frame, so while an area is drawn the outline may lag behind it.
  const selectedIds = useDeferredValue(useMapStore((state) => state.selectedIds));
  // Coloring thousands of cells takes longer than a frame too, so the map may lag behind the planting slider.
  const planted = useDeferredValue(useMapStore(selectPlanted));
  const hoveredId = useMapStore((state) => state.hoveredId);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const pins = useMapStore((state) => state.pins);
  const street = useMapStore((state) => state.street);
  const focus = useMapStore((state) => state.focus);

  useEffect(() => {
    if (!containerRef.current) return;
    configureMapLibre();
    const { setHovered, setError, setTreesInRange, toggleSelected } = useMapStore.getState();
    const map = new MapLibreMap({
      container: containerRef.current,
      style: buildMapStyle(first.city.id, grid),
      center: [...first.camera.center],
      zoom: first.camera.zoom,
      maxZoom: MAX_ZOOM,
      pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
    shownCityRef.current = first.city.id;
    map.setPadding(first.clearance);
    stayAround(map, first.city);
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

    const overlay = new MapLibreOverlay({ interleaved: true, layers: [] });
    map.addControl(overlay);
    overlayRef.current = overlay;

    // Collect cell ids as their tiles arrive. The set only grows, so panning back never flickers.
    const seen = new Set<string>();
    const collectCells = () => {
      const current = gridLevelAt(grid, map.getZoom());
      if (!current || !map.getSource(CELLS_SOURCE)) return;
      const before = seen.size;
      for (const feature of map.querySourceFeatures(CELLS_SOURCE, { sourceLayer: cellSourceLayer(current) })) {
        seen.add(String(feature.properties.h3_index));
      }
      if (seen.size > before) setTileCells(new Set(seen));
    };
    map.on("sourcedata", (event) => {
      if (event.sourceId === CELLS_SOURCE && event.isSourceLoaded) collectCells();
    });
    const onZoom = () => {
      setLevel(gridLevelAt(grid, map.getZoom()));
      setTreesInRange(map.getZoom() >= TREES_MIN_ZOOM);
    };
    onZoom();
    map.on("zoom", onZoom);
    // Also fires on every zoom and resize. On the way to another city there is nothing to measure.
    const onMove = () => {
      if (!travelingRef.current) measureView(map, grid);
    };
    onMove();
    map.on("move", onMove);
    map.on("movestart", () => setHovered(null, "map"));

    // The cell under the pointer is a calculation on its coordinates. Deck.gl's picking would
    // instead draw the layer again and read the pixels back from the GPU on every move.
    const cellAt = ({ lngLat, point }: MapMouseEvent): string | null => {
      const current = gridLevelAt(grid, map.getZoom());
      const id = current ? latLngToCell(lngLat.lat, lngLat.lng, current.resolution) : null;
      if (!id || !useMapStore.getState().cityData?.cells.has(id)) return null;
      moveTooltip(tooltipRef.current, point.x, point.y);
      return id;
    };
    map.on("mousemove", (event) => {
      if (!map.isMoving()) setHovered(cellAt(event), "map");
    });
    map.on("mouseout", () => setHovered(null, "map"));
    map.on("click", (event) => {
      const id = cellAt(event);
      setHovered(id, "map"); // touch screens have no hover
      if (id) toggleSelected(id);
    });
    map.on("moveend", () => {
      collectCells();
      if (!travelingRef.current) recordCamera(map);
    });
    map.on("error", ({ error }) => {
      console.error(error);
      setError("map");
    });

    return () => {
      mapRef.current = null;
      overlayRef.current = null;
      map.remove();
    };
  }, [first, grid]);

  useEffect(() => {
    if (mapRef.current) labelControls(mapRef.current, t);
  }, [t]);

  useEffect(() => {
    mapRef.current?.setPadding(clearance);
  }, [clearance]);

  // Swap the tiles and fly to the new city.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || shownCityRef.current === city.id) return;
    shownCityRef.current = city.id;

    const swapTiles = () => {
      for (const [id, url] of Object.entries(sourceUrls(city.id))) map.getSource<VectorTileSource>(id)?.setUrl(url);
    };
    if (map.isStyleLoaded()) swapTiles();
    else map.once("load", swapTiles);

    travelingRef.current = true;
    map.setTransformConstrain(null);
    map.flyTo({ center: city.center, zoom: city.zoom });
    const arrive = () => {
      travelingRef.current = false;
      stayAround(map, city);
      measureView(map, grid);
      recordCamera(map);
    };
    // With reduced motion the camera has already jumped there.
    if (map.isMoving()) map.once("moveend", arrive);
    else arrive();
    return () => {
      map.off("moveend", arrive);
      map.off("load", swapTiles);
    };
  }, [city, grid]);

  const data = useMemo(() => {
    const rows: H3CellRecord[] = [];
    for (const id of tileCells) {
      const cell = cityData?.cells.get(id);
      if (cell && cell.resolution === level?.resolution) rows.push(cell);
    }
    return rows;
  }, [cityData, tileCells, level]);

  /** Outlines of the filtered and the compared neighborhoods. */
  const neighborhoods = useMemo(() => {
    if (!cityData) return [];
    return [neighborhoodId, ...pins].flatMap((id, index) => {
      // A neighborhood that is both filtered and compared is drawn once, with its letter.
      if (id === null || (index === 0 && pins.includes(id))) return [];
      const members = [...cityData.cells.values()].filter((cell) => cell.neighborhood_id === id && cell.resolution === cityData.finestResolution);
      return [{ rings: ringsAround(members.map((cell) => cell.h3_index)), letter: index === 0 ? null : "AB"[index - 1]! }];
    });
  }, [cityData, neighborhoodId, pins]);
  const neighborhoodRings = useMemo(() => neighborhoods.flatMap(({ rings }) => rings), [neighborhoods]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = neighborhoods.flatMap(({ rings, letter }) => (letter && rings.length > 0 ? [letterMarker(letter, rings).addTo(map)] : []));
    return () => markers.forEach((marker) => marker.remove());
  }, [neighborhoods]);

  useEffect(() => {
    if (!mapRef.current || !street) return;
    const marker = streetPin(street.points[0]!).addTo(mapRef.current);
    return () => void marker.remove();
  }, [street]);

  /** One line around each group of selected cells. They stay on the map at every zoom, whichever size they were picked at. */
  const selection = useMemo(() => {
    const ids = [...selectedIds];
    return [...new Set(ids.map(getResolution))].flatMap((size) => ringsAround(ids.filter((id) => getResolution(id) === size)));
  }, [selectedIds]);

  useEffect(() => {
    if (!focus) return;
    // Wait a frame: opening the map from a full-screen list also resizes it.
    const frame = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      const { top = 0, bottom = 0 } = map.getPadding();
      const spare = map.getContainer().clientHeight - top - bottom - 2 * FOCUS_MARGIN - STREET_MIN_HEIGHT;
      const card = focus.isStreet ? Math.max(0, Math.min(STREET_CARD_HEIGHT, spare)) : 0;
      map.fitBounds(focus.bounds, {
        padding: { top: FOCUS_MARGIN + card, right: FOCUS_MARGIN, bottom: FOCUS_MARGIN, left: FOCUS_MARGIN },
        maxZoom: focus.isStreet ? STREET_MAX_ZOOM : FOCUS_MAX_ZOOM,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);

  const loadTrees = useMemo(() => treeTileLoader(cityFileUrl(city.id, "trees.pmtiles")), [city.id]);

  useEffect(() => {
    if (!cityData) return;
    const { metrics } = cityData;

    // Every layer stays mounted. Toggling and fading one only changes a uniform, so the colors of
    // thousands of cells are computed once instead of on each click or slider step.
    const hexagons = HEX_LAYERS.filter((layer) => isAvailable(layer, metrics)).map(
      ({ id, color }) =>
        new H3HexagonLayer<H3CellRecord>({
          id: `h3-${id}`,
          data,
          ...belowRoads,
          visible: layers[id].visible,
          opacity: shaderOpacity(layers[id].opacity),
          getHexagon: (cell) => cell.h3_index,
          coverage: CELL_COVERAGE,
          getFillColor: (cell) => {
            const rgb = color(planted.get(cell.h3_index) ?? cell, metrics.tercile_breaks);
            return rgb ? [...rgb, 255] : [0, 0, 0, 0];
          },
          extruded: false,
          stroked: false,
          updateTriggers: { getFillColor: [metrics, planted] },
        }),
    );

    const trees =
      isAvailable(TREES_LAYER, metrics) &&
      new TileLayer<LngLat[]>({
        id: `trees-${city.id}`, // it keeps the tiles it has loaded, so each city needs its own
        ...belowLabels,
        // Tiles are requested only while the layer is visible.
        visible: layers.trees.visible && treesInRange,
        opacity: shaderOpacity(layers.trees.opacity),
        minZoom: TREES_MIN_ZOOM,
        maxZoom: TREES_MIN_ZOOM,
        tileSize: 512,
        getTileData: ({ index: { x, y, z }, signal }) => loadTrees(x, y, z, signal),
        renderSubLayers: ({ id, data: positions, visible, opacity }) =>
          new ScatterplotLayer<LngLat>({
            id,
            ...belowLabels,
            data: positions ?? [],
            visible,
            opacity,
            getPosition: (position) => position,
            getRadius: 3, // meters, about a street tree's crown
            radiusMinPixels: 3.5,
            radiusMaxPixels: 14,
            getFillColor: [214, 255, 120],
            stroked: true,
            lineWidthUnits: "pixels",
            getLineWidth: 1.5,
            getLineColor: [...CASING],
          }),
      });

    // Lines only: a fill would change the color that is being read.
    const outlines = [casedOutline("selected", selection, cased(4.5, 2)), casedOutline("neighborhoods", neighborhoodRings, cased(6, 3))];
    // A hexagon layer, because its shader is already in use. The first hover would otherwise wait for another to compile.
    const hovered = cased(5, 2.5).map(
      ([width, color]) =>
        new H3HexagonLayer<string>({
          id: `hovered-${width}`,
          data: hoveredId ? [hoveredId] : [],
          ...belowLabels,
          getHexagon: (id) => id,
          extruded: false,
          filled: false,
          stroked: true,
          lineWidthUnits: "pixels",
          getLineColor: [...color],
          getLineWidth: width,
        }),
    );
    overlayRef.current?.setProps({ layers: [...hexagons, ...outlines, hovered, trees] });
  }, [cityData, data, planted, layers, treesInRange, selection, hoveredId, neighborhoodRings, loadTrees, city.id]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" data-testid="map" data-cells={data.length} />
      <CellTooltip ref={tooltipRef} />
    </div>
  );
}
