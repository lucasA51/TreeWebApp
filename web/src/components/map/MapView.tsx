"use client";

import { H3HexagonLayer, TileLayer } from "@deck.gl/geo-layers";
import { PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { addProtocol, type MapMouseEvent, Map as MapLibreMap, NavigationControl, type PaddingOptions, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { cellsToMultiPolygon, latLngToCell } from "h3-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { CellTooltip, moveTooltip } from "@/components/map/CellTooltip";
import type { Rgb } from "@/components/map/colorScale";
import { HEX_LAYERS, isAvailable, TREES_LAYER, TREES_MIN_ZOOM } from "@/components/map/layers";
import { buildMapStyle, CELLS_SOURCE, cellSourceLayer, FIRST_OVERLAY_LAYER, LABEL_LAYER } from "@/components/map/mapStyle";
import { pmtilesProtocol } from "@/lib/archives";
import { cityFileUrl, gridLevelAt } from "@/lib/data";
import { type LngLat, treeTileLoader } from "@/lib/treeTiles";
import { useMapStore } from "@/store/useMapStore";
import type { CityConfig, GridLevel, H3CellRecord } from "@/types/spatial";

const MAX_PIXEL_RATIO = 2; // a 3x phone screen would more than double the fragment work

// Read by MapLibreOverlay when interleaving, but missing from Deck.gl's layer prop types.
const belowRoads: object = { beforeId: FIRST_OVERLAY_LAYER };
const belowLabels: object = { beforeId: LABEL_LAYER };

/** Deck.gl raises opacity to the power 1/2.2. Undo that, so 50% on the slider covers 50%. */
const shaderOpacity = (opacity: number) => opacity ** 2.2;

const FOCUS_MAX_ZOOM = 14;

/** Outline colors: the filtered neighborhood, then the two being compared, as in ComparePanel. */
const OUTLINE_COLORS = [[127, 224, 210], [221, 122, 44], [144, 133, 233]] as const satisfies Rgb[];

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
  /** Pixels along each edge to leave free when moving to a place, because panels cover them. */
  clearance: PaddingOptions;
}

/** Mount with key={city.id}: changing city replaces the map and its sources. */
export default function MapView({ city, grid, clearance }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const overlayRef = useRef<MapLibreOverlay | null>(null);
  const [level, setLevel] = useState(() => gridLevelAt(grid, city.zoom));
  const [tileCells, setTileCells] = useState<ReadonlySet<string>>(() => new Set());

  const cityData = useMapStore((state) => state.cityData);
  const layers = useMapStore((state) => state.layers);
  const treesInRange = useMapStore((state) => state.treesInRange);
  const selectedIds = useMapStore((state) => state.selectedIds);
  const hoveredId = useMapStore((state) => state.hoveredId);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const pins = useMapStore((state) => state.pins);
  const focus = useMapStore((state) => state.focus);

  useEffect(() => {
    if (!containerRef.current) return;
    configureMapLibre();
    const { setHovered, setError, setTreesInRange, setViewport, toggleSelected } = useMapStore.getState();
    const [west, south, east, north] = city.bbox;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: buildMapStyle(city.id, grid),
      center: city.center,
      zoom: city.zoom,
      minZoom: 8,
      maxZoom: 18,
      maxBounds: [west - 0.6, south - 0.6, east + 0.6, north + 0.6],
      pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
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
    // Also fires on every zoom and resize.
    const onMove = () => {
      const current = gridLevelAt(grid, map.getZoom());
      const area = map.getBounds();
      if (current) {
        setViewport({
          bounds: [area.getWest(), area.getSouth(), area.getEast(), area.getNorth()],
          resolution: current.resolution,
        });
      }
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
    map.on("moveend", collectCells);
    map.on("error", ({ error }) => {
      console.error(error);
      setError("Part of the map could not be loaded.");
    });

    return () => {
      mapRef.current = null;
      overlayRef.current = null;
      map.remove();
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

  /** Rings around the filtered and the compared neighborhoods. Each can be in several parts. */
  const outlines = useMemo(() => {
    if (!cityData) return [];
    const finest = Math.max(...grid.map(({ resolution }) => resolution));
    return [neighborhoodId, ...pins].flatMap((id, index) => {
      // A neighborhood that is both filtered and compared is drawn once, in its comparison color.
      if (id === null || (index === 0 && pins.includes(id))) return [];
      const members = [...cityData.cells.values()].filter((cell) => cell.neighborhood_id === id && cell.resolution === finest);
      const rings = cellsToMultiPolygon(members.map((cell) => cell.h3_index), true).flat() as LngLat[][];
      return rings.map((ring) => ({ ring, color: OUTLINE_COLORS[index]! }));
    });
  }, [cityData, grid, neighborhoodId, pins]);

  useEffect(() => {
    if (!focus) return;
    // Wait a frame: opening the map from a full-screen list also resizes it.
    const frame = requestAnimationFrame(() =>
      mapRef.current?.fitBounds(focus.bounds, { padding: clearance, maxZoom: FOCUS_MAX_ZOOM }),
    );
    return () => cancelAnimationFrame(frame);
  }, [focus, clearance]);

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
          getFillColor: (cell) => {
            const rgb = color(cell, metrics);
            return rgb ? [...rgb, 255] : [0, 0, 0, 0];
          },
          extruded: false,
          stroked: false,
          updateTriggers: { getFillColor: metrics },
        }),
    );

    const selected = new H3HexagonLayer<string>({
      id: "h3-selected",
      // Drawn at every zoom, whichever hexagon size they were picked at.
      data: [...selectedIds],
      ...belowRoads,
      getHexagon: (id) => id,
      extruded: false,
      filled: false,
      stroked: true,
      lineWidthUnits: "pixels",
      getLineColor: [255, 255, 255],
      getLineWidth: selectedIds.size > 60 ? 1.25 : 2.5,
      updateTriggers: { getLineWidth: selectedIds.size > 60 },
    });
    // A dark line under each colored one keeps it visible on any layer.
    const outlineLayers = [6, 3].map(
      (width) =>
        new PathLayer<(typeof outlines)[number]>({
          id: `outline-${width}`,
          data: outlines,
          ...belowLabels,
          getPath: ({ ring }) => ring,
          getColor: ({ color }) => (width === 3 ? [...color] : [14, 18, 22]),
          getWidth: width,
          widthUnits: "pixels",
          jointRounded: true,
        }),
    );

    const hovered = new H3HexagonLayer<string>({
      id: "h3-hovered",
      data: hoveredId ? [hoveredId] : [],
      ...belowRoads,
      getHexagon: (id) => id,
      getFillColor: [255, 255, 255, 90],
      extruded: false,
    });

    const trees =
      isAvailable(TREES_LAYER, metrics) &&
      new TileLayer<LngLat[]>({
        id: "trees",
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
            getLineColor: [14, 18, 22],
          }),
      });

    overlayRef.current?.setProps({ layers: [...hexagons, hovered, selected, ...outlineLayers, trees] });
  }, [cityData, data, layers, treesInRange, selectedIds, hoveredId, outlines, loadTrees]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" data-testid="map" data-cells={data.length} />
      <CellTooltip ref={tooltipRef} />
    </div>
  );
}
