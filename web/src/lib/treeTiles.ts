import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { openArchive } from "@/lib/archives";

export type LngLat = [number, number];

/** Returns a loader for the tree positions of one map tile, reading only that byte range. */
export function treeTileLoader(url: string) {
  const archive = openArchive(url);
  return async (x: number, y: number, z: number, signal?: AbortSignal): Promise<LngLat[]> => {
    const tile = await archive.getZxy(z, x, y, signal);
    const layer = tile && new VectorTile(new PbfReader(tile.data)).layers.trees;
    if (!layer) return [];
    return Array.from({ length: layer.length }, (_, index) => layer.feature(index).toGeoJSON(x, y, z).geometry).flatMap(
      (geometry) => (geometry.type === "Point" ? [geometry.coordinates as LngLat] : []),
    );
  };
}
