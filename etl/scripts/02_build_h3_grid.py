"""Step 2: tessellate each city into H3 cells and join the sources onto them.

Writes etl/data/grid/<city>/cells.parquet with every H3CellMetrics field. Metrics whose source is
not ingested yet are null.

Usage: python etl/scripts/02_build_h3_grid.py [--city ID]
"""

from __future__ import annotations

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
import shapely

from common import IDENTITY_FIELDS, METRIC_FIELDS, WGS84, City, load_config, log, parse_args, select_cities, slugify

MIN_CELL_OVERLAP = 0.05  # drop boundary slivers that barely touch the municipality


def tessellate(boundary: gpd.GeoDataFrame, resolution: int, epsg: int) -> gpd.GeoDataFrame:
    """Return every H3 cell with a meaningful overlap with the boundary."""
    polygon = shapely.make_valid(boundary.union_all())
    cells = sorted(h3.h3shape_to_cells_experimental(h3.geo_to_h3shape(polygon), resolution, contain="overlap"))
    grid = gpd.GeoDataFrame(
        {"h3_index": cells, "resolution": resolution},
        geometry=[shapely.Polygon([(lng, lat) for lat, lng in h3.cell_to_boundary(c)]) for c in cells],
        crs=WGS84,
    )
    projected = grid.to_crs(epsg).geometry
    city_shape = gpd.GeoSeries([polygon], crs=WGS84).to_crs(epsg).iloc[0]
    shapely.prepare(city_shape)
    share = projected.intersection(city_shape).area / projected.area
    return grid[share >= MIN_CELL_OVERLAP].reset_index(drop=True)


def interpolate_tracts(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, epsg: int, min_faces: float) -> pd.DataFrame:
    """Area-weight block-face counts from tracts onto cells, then take the ratio.

    Summing counts before dividing keeps the percentage weighted by faces, not by tract.
    """
    columns = ["faces_with_trees", "faces_total"]
    known = tracts.dropna(subset=columns).to_crs(epsg)
    known = known.assign(tract_area=known.area)
    pieces = gpd.overlay(grid[["h3_index", "geometry"]].to_crs(epsg), known, how="intersection", keep_geom_type=True)
    weight = pieces.area / pieces["tract_area"]
    sums = pieces[columns].mul(weight, axis=0).groupby(pieces["h3_index"]).sum()
    sums = sums.reindex(grid["h3_index"], fill_value=0.0)
    enough = sums["faces_total"] >= min_faces
    ratio = 100 * sums["faces_with_trees"] / sums["faces_total"].where(enough)
    return pd.DataFrame({"street_arborization_pct": ratio.clip(0, 100).round(1)}).reset_index(drop=True)


def name_neighborhoods(
    grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, places: gpd.GeoDataFrame | None, boundary: gpd.GeoDataFrame, epsg: int
) -> pd.Series:
    """Name cells from IBGE's neighborhood where it has one, else from the nearest mapped place."""
    centroids = gpd.GeoDataFrame(geometry=grid.to_crs(epsg).centroid, crs=epsg)
    names = pd.Series(np.nan, index=grid.index, dtype=object)

    official = tracts[tracts["neighborhood_name"].notna()].to_crs(epsg)
    if not official.empty:
        hits = gpd.sjoin(centroids, official[["neighborhood_name", "geometry"]], predicate="within")
        names.update(hits.groupby(level=0)["neighborhood_name"].first())

    if places is not None:
        inside = places[places["name"].notna() & places.within(boundary.union_all())].to_crs(epsg)
        if not inside.empty:
            nearest = gpd.sjoin_nearest(centroids, inside[["name", "geometry"]])
            names = names.fillna(nearest.groupby(level=0)["name"].first())
    return names.fillna("Unnamed area")


def build_city(city: City, resolutions: list[int], min_faces: float) -> None:
    def layer(name: str) -> gpd.GeoDataFrame | None:
        path = city.raw_dir / f"{name}.parquet"
        return gpd.read_parquet(path) if path.exists() else None

    boundary, tracts, places = layer("boundary"), layer("tracts"), layer("places")
    if boundary is None or tracts is None:
        raise SystemExit(f"{city.id}: run 01_fetch_sources.py first")

    grids = []
    for resolution in resolutions:
        grid = tessellate(boundary, resolution, city.epsg)
        grid["neighborhood_name"] = name_neighborhoods(grid, tracts, places, boundary, city.epsg)
        grid["neighborhood_id"] = grid["neighborhood_name"].map(slugify)
        grid = grid.join(interpolate_tracts(grid, tracts, city.epsg, min_faces))
        log.info(
            "res %d: %d cells, %d with street-tree data",
            resolution, len(grid), grid["street_arborization_pct"].notna().sum(),
        )  # fmt: skip
        grids.append(grid)

    cells = pd.concat(grids, ignore_index=True)
    for field in METRIC_FIELDS:
        if field not in cells:
            cells[field] = np.nan
    city.grid_dir.mkdir(parents=True, exist_ok=True)
    cells[[*IDENTITY_FIELDS, *METRIC_FIELDS, "geometry"]].to_parquet(city.grid_dir / "cells.parquet")


def main() -> None:
    args = parse_args(__doc__)
    config = load_config()
    for city in select_cities(config, args.city):
        log.info("== %s ==", city.name)
        build_city(city, [g["resolution"] for g in config["grid"]], config["min_block_faces"])


if __name__ == "__main__":
    main()
