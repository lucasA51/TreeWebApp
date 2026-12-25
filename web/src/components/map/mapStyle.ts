import type { StyleSpecification } from "maplibre-gl";
import { LAND } from "@/components/map/colorScale";
import { archiveSourceUrl } from "@/lib/archives";
import { cityFileUrl } from "@/lib/data";
import type { GridLevel } from "@/types/spatial";

const BASEMAP_SOURCE = "basemap";
export const CELLS_SOURCE = "cells";
/** Deck.gl hexagons are inserted under this layer, so roads and labels stay readable. */
export const FIRST_OVERLAY_LAYER = "roads-major";
/** Trees are inserted under this one. */
export const LABEL_LAYER = "places";

export const cellSourceLayer = (level: GridLevel) => `h3_r${level.resolution}`;

const WATER = "#0a1016";
const PARK = "#1c2822";
/** Land and water are nearly the same tone, so a thin line draws the shore. */
const COAST = "#7f95a3";

/** Where each source of the style finds a city's tiles. */
export const sourceUrls = (cityId: string) => ({
  [BASEMAP_SOURCE]: archiveSourceUrl(cityFileUrl(cityId, "basemap.pmtiles")),
  [CELLS_SOURCE]: archiveSourceUrl(cityFileUrl(cityId, "h3.pmtiles")),
});

/** Low-saturation dark basemap, built only from the city's own .pmtiles files. */
export function buildMapStyle(cityId: string, grid: GridLevel[]): StyleSpecification {
  const levels = [...grid].sort((a, b) => a.min_zoom - b.min_zoom);
  const urls = sourceUrls(cityId);
  return {
    version: 8,
    sources: {
      [BASEMAP_SOURCE]: {
        type: "vector",
        url: urls[BASEMAP_SOURCE],
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>, ' +
          '<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>',
      },
      [CELLS_SOURCE]: { type: "vector", url: urls[CELLS_SOURCE] },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": LAND } },
      { id: "parks", type: "fill", source: BASEMAP_SOURCE, "source-layer": "parks", paint: { "fill-color": PARK } },
      { id: "water", type: "fill", source: BASEMAP_SOURCE, "source-layer": "water", paint: { "fill-color": WATER } },
      {
        id: "coast",
        type: "line",
        source: BASEMAP_SOURCE,
        "source-layer": "water",
        paint: {
          "line-color": COAST,
          "line-opacity": 0.45,
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.5, 14, 1.25],
        },
      },
      {
        id: "waterway",
        type: "line",
        source: BASEMAP_SOURCE,
        "source-layer": "waterway",
        paint: { "line-color": WATER, "line-width": 1.5 },
      },
      {
        id: "roads-minor",
        type: "line",
        source: BASEMAP_SOURCE,
        "source-layer": "roads",
        filter: ["==", ["get", "tier"], "minor"],
        minzoom: 12,
        paint: {
          "line-color": "#2a3138",
          "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 12, 0.5, 18, 12],
        },
      },
      // Outlines for every cell, including those with no data. They also make MapLibre stream the
      // cell tiles, which is where the hexagon layer learns which cells exist.
      ...levels.map((level, index) => ({
        id: `cells-${level.resolution}`,
        type: "line" as const,
        source: CELLS_SOURCE,
        "source-layer": cellSourceLayer(level),
        minzoom: index === 0 ? 0 : level.min_zoom,
        maxzoom: levels[index + 1]?.min_zoom ?? 24,
        paint: { "line-color": "#8fa3b0", "line-opacity": 0.14, "line-width": 0.75 },
      })),
      {
        id: FIRST_OVERLAY_LAYER,
        type: "line",
        source: BASEMAP_SOURCE,
        "source-layer": "roads",
        filter: ["!=", ["get", "tier"], "minor"],
        paint: {
          "line-color": "#0e1216",
          "line-opacity": 0.55,
          "line-width": [
            "interpolate",
            ["exponential", 1.6],
            ["zoom"],
            8,
            ["match", ["get", "tier"], "major", 0.8, 0.3],
            18,
            ["match", ["get", "tier"], "major", 22, 14],
          ],
        },
      },
      {
        id: "boundary",
        type: "line",
        source: BASEMAP_SOURCE,
        "source-layer": "boundary",
        paint: { "line-color": "#c3cdd4", "line-opacity": 0.45, "line-width": 1 },
      },
      {
        id: LABEL_LAYER,
        type: "symbol",
        source: BASEMAP_SOURCE,
        "source-layer": "places",
        minzoom: 11,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Inter"], // MapLibre draws labels with the page's own fonts
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11, 16, 14],
          "text-max-width": 7,
          "text-padding": 8,
          "symbol-sort-key": ["match", ["get", "subtype"], "macrohood", 0, 1],
        },
        paint: {
          "text-color": "#f2f5f7",
          "text-halo-color": "rgba(12,16,20,0.85)",
          "text-halo-width": 1.25,
          "text-halo-blur": 0.25,
        },
      },
    ],
  };
}
