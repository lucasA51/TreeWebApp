"use client";

import { H3HexagonLayer } from "@deck.gl/geo-layers";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { addProtocol, type MapMouseEvent, Map as MapLibreMap, NavigationControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { latLngToCell } from "h3-js";
import { Protocol } from "pmtiles";
import { useEffect, useMemo, useRef, useState } from "react";
import { CellTooltip, moveTooltip } from "@/components/map/CellTooltip";
import { METRIC_DISPLAY, metricColor } from "@/components/map/colorScale";
import { buildMapStyle, CELLS_SOURCE, cellSourceLayer, FIRST_OVERLAY_LAYER } from "@/components/map/mapStyle";
import { gridLevelAt } from "@/lib/data";
import { useMapStore } from "@/store/useMapStore";
import type { CityConfig, GridLevel, H3CellRecord } from "@/types/spatial";

const MAX_PIXEL_RATIO = 2; // a 3x phone screen would more than double the fragment work

// Read by MapLibreOverlay when interleaving, but missing from Deck.gl's layer prop types.
const belowRoads: object = { beforeId: FIRST_OVERLAY_LAYER };

let mapLibreConfigured = false;
function configureMapLibre() {
  if (mapLibreConfigured) return;
  // MapLibre 6 cannot find its own worker once bundled, so point it at the emitted file.
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
  addProtocol("pmtiles", new Protocol().tile);
  mapLibreConfigured = true;
}

/** Mount with key={city.id}: changing city replaces the map and its sources. */
export default function MapView({ city, grid }: { city: CityConfig; grid: GridLevel[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<MapLibreOverlay | null>(null);
  const [level, setLevel] = useState(() => gridLevelAt(grid, city.zoom));
  const [tileCells, setTileCells] = useState<ReadonlySet<string>>(() => new Set());

  const cells = useMapStore((state) => state.cityData?.cells);
  const metric = useMapStore((state) => state.activeMetric);
  const selectedIds = useMapStore((state) => state.selectedIds);
  const hoveredId = useMapStore((state) => state.hoveredId);

  useEffect(() => {
    if (!containerRef.current) return;
    configureMapLibre();
    const { setHovered, setError, toggleSelected } = useMapStore.getState();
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
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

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
    map.on("zoom", () => setLevel(gridLevelAt(grid, map.getZoom())));
    map.on("movestart", () => setHovered(null));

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
      if (!map.isMoving()) setHovered(cellAt(event));
    });
    map.on("mouseout", () => setHovered(null));
    map.on("click", (event) => {
      const id = cellAt(event);
      setHovered(id); // touch screens have no hover
      if (id) toggleSelected(id);
    });
    map.on("moveend", collectCells);
    map.on("error", ({ error }) => {
      console.error(error);
      setError("Part of the map could not be loaded.");
    });

    return () => {
      overlayRef.current = null;
      map.remove();
    };
  }, [city, grid]);

  const data = useMemo(() => {
    const rows: H3CellRecord[] = [];
    if (!cells) return rows;
    for (const id of tileCells) {
      const cell = cells.get(id);
      if (cell && cell.resolution === level?.resolution && cell[metric] !== null) rows.push(cell);
    }
    return rows;
  }, [cells, tileCells, level, metric]);

  useEffect(() => {
    const domain = METRIC_DISPLAY[metric]?.domain ?? [0, 1];
    const layer = new H3HexagonLayer<H3CellRecord>({
      id: "h3-metric",
      data,
      ...belowRoads,
      getHexagon: (cell) => cell.h3_index,
      getFillColor: (cell) => metricColor(cell[metric] ?? 0, domain),
      extruded: false,
      stroked: true,
      lineWidthUnits: "pixels",
      getLineColor: [255, 255, 255],
      getLineWidth: (cell) => (selectedIds.has(cell.h3_index) ? 2.5 : 0),
      updateTriggers: { getFillColor: metric, getLineWidth: selectedIds },
    });
    const highlight = new H3HexagonLayer<string>({
      id: "h3-hovered",
      data: hoveredId ? [hoveredId] : [],
      ...belowRoads,
      getHexagon: (id) => id,
      getFillColor: [255, 255, 255, 90],
      extruded: false,
    });
    overlayRef.current?.setProps({ layers: [layer, highlight] });
  }, [data, metric, selectedIds, hoveredId, city, grid]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" data-testid="map" data-cells={data.length} />
      <CellTooltip ref={tooltipRef} />
    </div>
  );
}
