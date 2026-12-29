"""Step 2: tessellate each city into H3 cells and join the sources onto them.

Writes etl/data/grid/<city>/cells.parquet with every H3CellMetrics and H3CellChange field, and the counts
that weight averages over cells. Metrics whose source is unavailable, or not ingested yet, are null.
Also writes land_since.json there: what became of the land where people live.

Usage: python etl/scripts/02_build_h3_grid.py [--city ID]
"""

from __future__ import annotations

from typing import Any

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
import rasterio
import shapely
from rasterio.features import rasterize

from change import RASTERS, green_changes
from common import (
    CHANGE_FIELDS,
    GREEN_FIELDS,
    INCOME_TIERS,
    IDENTITY_FIELDS,
    METRIC_FIELDS,
    WEIGHT_FIELDS,
    WGS84,
    City,
    load_config,
    log,
    parse_args,
    select_cities,
    slugify,
    write_json,
)
from imagery import WORLDCOVER_BUILT, WORLDCOVER_WATER

DECIMALS = {
    "tree_count_osm": 0,
    "street_arborization_pct": 1,
    "ndvi_mean": 3,
    "canopy_cover_pct": 1,
    "lst_celsius": 1,
    "uhi_anomaly_delta_t": 1,
    "impervious_pct": 1,
    "population_density": 0,
    "income_tier": 0,
    "priority_planting_score": 1,
    "green_change_pct": 1,
    "heat_change_delta_t": 1,
    "green_then_pct": 1,
    "green_now_pct": 1,
}
FULL_COVER = 0.99  # share of the city that census areas cover when only slivers are left unnamed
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


def spread_counts(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, columns: list[str], epsg: int) -> pd.DataFrame:
    """Share tract counts out to the cells they overlap, in proportion to area.

    Tracts where any of the columns is unknown are left out.
    """
    known = tracts.dropna(subset=columns)[[*columns, "geometry"]].to_crs(epsg)
    known = known.assign(tract_area=known.area)
    pieces = gpd.overlay(grid[["h3_index", "geometry"]].to_crs(epsg), known, how="intersection", keep_geom_type=True)
    weight = pieces.area / pieces["tract_area"]
    sums = pieces[columns].mul(weight, axis=0).groupby(pieces["h3_index"]).sum()
    return sums.reindex(grid["h3_index"], fill_value=0.0).reset_index(drop=True)


def street_arborization(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, epsg: int, min_faces: float) -> pd.DataFrame:
    """Percentage of block faces with trees, and the number of faces it is based on.

    Summing before dividing weights the percentage by faces, not tracts.
    """
    sums = spread_counts(grid, tracts, ["faces_with_trees", "faces_total"], epsg)
    faces = sums["faces_total"].where(sums["faces_total"] >= min_faces)
    percent = (100 * sums["faces_with_trees"] / faces).clip(0, 100)
    return pd.DataFrame({"street_arborization_pct": percent, "block_faces": faces})


def population(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, boundary: gpd.GeoDataFrame, epsg: int) -> pd.DataFrame:
    """Inhabitants, and inhabitants per km² of the part of each cell inside the municipality."""
    if tracts["population"].isna().all():
        return pd.DataFrame(np.nan, index=grid.index, columns=["population", "population_density"])
    area_km2 = grid.to_crs(epsg).intersection(boundary.to_crs(epsg).union_all()).area / 1e6
    people = spread_counts(grid, tracts, ["population"], epsg)["population"]
    return pd.DataFrame({"population": people, "population_density": people / area_km2})


def residents_near_trees(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, epsg: int) -> pd.DataFrame:
    """Residents surveyed about their street, and those of them near enough trees for the national goal."""
    columns = ["residents_surveyed", "residents_near_trees"]
    if tracts["residents_surveyed"].isna().all():
        return pd.DataFrame(np.nan, index=grid.index, columns=columns)
    return spread_counts(grid, tracts, columns, epsg)


def household_incomes(grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, epsg: int, min_households: float) -> pd.DataFrame:
    """Households and the sum of their heads' incomes, null where there are too few to average."""
    columns = ["households", "income_sum"]
    if tracts["income_sum"].isna().all():
        return pd.DataFrame(np.nan, index=grid.index, columns=columns)
    sums = spread_counts(grid, tracts, columns, epsg)
    return sums.where(sums["households"] >= min_households)


def income_tiers(cells: pd.DataFrame) -> pd.Series:
    """Rank cells by mean income into groups with an equal share of the residents, from 1 for the poorest.

    A cell goes where the middle one of its residents falls, so the groups are only nearly equal.
    """
    income = cells["income_sum"] / cells["households"]
    ranked = cells.assign(income=income)[income.notna()].sort_values(["income", "h3_index"])
    middle = ranked["population"].cumsum() - ranked["population"] / 2
    tiers = np.floor(INCOME_TIERS * middle / ranked["population"].sum()) + 1
    return tiers.clip(upper=INCOME_TIERS).reindex(cells.index)


def count_trees(grid: gpd.GeoDataFrame, trees: gpd.GeoDataFrame, boundary: gpd.GeoDataFrame, resolution: int) -> pd.Series:
    """Mapped trees per cell. Null everywhere if the city has none, because that means "not mapped"."""
    inside = trees[trees.within(boundary.union_all())]
    if inside.empty:
        return pd.Series(np.nan, index=grid.index)
    cells = pd.Series([h3.latlng_to_cell(p.y, p.x, resolution) for p in inside.geometry], dtype=object)
    return grid["h3_index"].map(cells.value_counts()).fillna(0)


class LandPixels:
    """Averages raster pixels over cells, counting only dry land inside the municipality."""

    def __init__(self, city: City, boundary: gpd.GeoDataFrame, min_land_share: float):
        self.city, self.min_land_share = city, min_land_share
        self.boundary = boundary.to_crs(city.epsg)

    def load(self, name: str) -> tuple[np.ndarray, rasterio.Affine] | None:
        path = self.city.raw_dir / name
        if not path.exists():
            return None
        with rasterio.open(path) as dataset:
            return dataset.read(1), dataset.transform

    def cell_means(
        self, grid: gpd.GeoDataFrame, layers: dict[str, np.ndarray], land: np.ndarray, transform: rasterio.Affine
    ) -> pd.DataFrame:
        """Mean of each layer per cell, null where too little of the cell is land."""
        shapes = ((shape, number) for number, shape in enumerate(grid.to_crs(self.city.epsg).geometry, start=1))
        owner = rasterize(shapes, out_shape=land.shape, transform=transform, dtype="int32")
        full = np.bincount(owner.ravel(), minlength=len(grid) + 1)[1:]
        means = {}
        for name, values in layers.items():
            valid = land & (owner > 0) & np.isfinite(values)
            count = np.bincount(owner[valid], minlength=len(grid) + 1)[1:]
            total = np.bincount(owner[valid], weights=values[valid], minlength=len(grid) + 1)[1:]
            enough = (count > 0) & (count >= self.min_land_share * full)
            means[name] = np.divide(total, count, out=np.full(len(grid), np.nan), where=enough)
        return pd.DataFrame(means, index=grid.index)

    def inside(self, shape: tuple[int, int], transform: rasterio.Affine) -> np.ndarray:
        return rasterize(self.boundary.geometry, out_shape=shape, transform=transform, dtype="uint8").astype(bool)

    def metrics(self, grid: gpd.GeoDataFrame, canopy_ndvi: float) -> pd.DataFrame:
        result = pd.DataFrame(index=grid.index)
        landcover = self.load("landcover.tif")
        if landcover is None:
            return result
        classes, transform = landcover
        land = self.inside(classes.shape, transform) & (classes != 0) & (classes != WORLDCOVER_WATER)

        percent = np.float32(100)  # single precision: a large city has 200 million pixels
        fine = {"impervious_pct": percent * (classes == WORLDCOVER_BUILT)}
        if (ndvi := self.load("ndvi.tif")) is not None:
            fine["ndvi_mean"] = ndvi[0]
            fine["canopy_cover_pct"] = np.where(np.isfinite(ndvi[0]), percent * (ndvi[0] >= canopy_ndvi), np.float32(np.nan))
        result = result.join(self.cell_means(grid, fine, land, transform))

        if (lst := self.load("lst.tif")) is not None:
            celsius, transform = lst
            inside = self.inside(celsius.shape, transform)
            result = result.join(self.cell_means(grid, {"lst_celsius": celsius}, inside, transform))
            result["uhi_anomaly_delta_t"] = result["lst_celsius"] - np.nanmean(celsius[inside])
        return result

    def changes(self, grid: gpd.GeoDataFrame, green_ndvi: float) -> pd.DataFrame:
        """Green cover in both periods, and how it and the ground's temperature changed between them."""
        rasters = {name: self.load(f"{name}.tif") for name in RASTERS}
        if None in rasters.values():
            return pd.DataFrame(index=grid.index)
        transform = rasters["lst_change"][1]
        then, now, heat = (rasters[name][0] for name in RASTERS)
        inside = self.inside(heat.shape, transform)
        kinds = green_changes(then, now, green_ndvi)
        known = np.logical_or.reduce(list(kinds.values()))
        percent = np.float32(100)
        green = {
            "green_then_pct": np.where(known, percent * (kinds["kept"] | kinds["lost"]), np.float32(np.nan)),
            "green_now_pct": np.where(known, percent * (kinds["kept"] | kinds["gained"]), np.float32(np.nan)),
        }
        result = self.cell_means(grid, green | {"heat_change_delta_t": heat}, inside, transform)
        return result.assign(green_change_pct=result["green_now_pct"] - result["green_then_pct"])

    def land_since(self, cells: gpd.GeoDataFrame, green_ndvi: float) -> list[dict[str, Any]]:
        """Share of the land in these cells that lost, gained or kept its green, and how much more each warmed."""
        rasters = {name: self.load(f"{name}.tif") for name in RASTERS}
        if None in rasters.values() or cells.empty:
            return []
        transform = rasters["lst_change"][1]
        then, now, heat = (rasters[name][0] for name in RASTERS)
        shapes = cells.to_crs(self.city.epsg).geometry
        area = rasterize(shapes, out_shape=heat.shape, transform=transform, dtype="uint8").astype(bool)
        area &= self.inside(heat.shape, transform)
        kinds = {kind: area & mask for kind, mask in green_changes(then, now, green_ndvi).items()}
        total = sum(int(mask.sum()) for mask in kinds.values())
        return [
            {
                "kind": kind,
                "share_pct": round(100 * int(mask.sum()) / total, 1),
                "heat_change_delta_t": round(float(np.nanmean(heat[mask])), 1) if np.isfinite(heat[mask]).any() else None,
            }
            for kind, mask in kinds.items()
        ]


def priority_score(cells: pd.DataFrame) -> pd.Series:
    """Heat above the city mean x population density x share without canopy, scaled so the top cell is 100."""
    heat = cells["uhi_anomaly_delta_t"].clip(lower=0)
    product = heat * cells["population_density"] * (1 - cells["canopy_cover_pct"] / 100)
    return 100 * product / product.max()


def name_neighborhoods(
    grid: gpd.GeoDataFrame, tracts: gpd.GeoDataFrame, places: gpd.GeoDataFrame | None, boundary: gpd.GeoDataFrame, epsg: int
) -> pd.Series:
    """Name cells from IBGE's neighborhood where it has one, else from the nearest mapped place.

    A place inside an IBGE neighborhood, or with the name of one, is not used for cells outside
    it. Otherwise farmland would join a neighborhood of the city and distort its averages.

    Where IBGE's areas cover the whole city, only cells centered just outside its limits are left.
    They join the nearest area, not a place that happens to lie in a gap between two areas.
    """
    centroids = gpd.GeoDataFrame(geometry=grid.to_crs(epsg).centroid, crs=epsg)
    names = pd.Series(np.nan, index=grid.index, dtype=object)

    official = tracts[tracts["neighborhood_name"].notna()].to_crs(epsg)
    if not official.empty:
        hits = gpd.sjoin(centroids, official[["neighborhood_name", "geometry"]], predicate="within")
        names.update(hits.groupby(level=0)["neighborhood_name"].first())
        if official.area.sum() >= FULL_COVER * boundary.to_crs(epsg).area.sum():
            nearest = gpd.sjoin_nearest(centroids, official[["neighborhood_name", "geometry"]])
            return names.fillna(nearest.groupby(level=0)["neighborhood_name"].first())

    if places is not None:
        candidates = places[places["name"].notna() & places.within(boundary.union_all())].to_crs(epsg)
        taken = set(official["neighborhood_name"].map(slugify))
        candidates = candidates[~candidates.within(official.union_all()) & ~candidates["name"].map(slugify).isin(taken)]
        if not candidates.empty:
            nearest = gpd.sjoin_nearest(centroids, candidates[["name", "geometry"]])
            names = names.fillna(nearest.groupby(level=0)["name"].first())
    return names.fillna("Unnamed area")


def build_city(city: City, config: dict[str, Any]) -> None:
    def layer(name: str) -> gpd.GeoDataFrame | None:
        path = city.raw_dir / f"{name}.parquet"
        return gpd.read_parquet(path) if path.exists() else None

    boundary, tracts, places, trees = layer("boundary"), layer("tracts"), layer("places"), layer("trees")
    if boundary is None or tracts is None:
        raise SystemExit(f"{city.id}: run 01_fetch_sources.py first")
    pixels = LandPixels(city, boundary, config["min_land_share"])

    grids = []
    for resolution in (level["resolution"] for level in config["grid"]):
        grid = tessellate(boundary, resolution, city.epsg)
        grid["neighborhood_name"] = name_neighborhoods(grid, tracts, places, boundary, city.epsg)
        grid["neighborhood_id"] = grid["neighborhood_name"].map(slugify)
        grid = grid.join(street_arborization(grid, tracts, city.epsg, config["min_block_faces"]))
        grid = grid.join(population(grid, tracts, boundary, city.epsg))
        grid = grid.join(residents_near_trees(grid, tracts, city.epsg))
        grid = grid.join(household_incomes(grid, tracts, city.epsg, config["min_income_households"]))
        grid["income_tier"] = income_tiers(grid)
        if trees is not None:
            grid["tree_count_osm"] = count_trees(grid, trees, boundary, resolution)
        grid = grid.join(pixels.metrics(grid, config["imagery"]["canopy_ndvi_threshold"]))
        grid = grid.join(pixels.changes(grid, config["imagery"]["canopy_ndvi_threshold"]))
        for field in [*METRIC_FIELDS, *CHANGE_FIELDS, *GREEN_FIELDS]:
            if field not in grid:
                grid[field] = np.nan
        grid["priority_planting_score"] = priority_score(grid)
        counts = grid[[*METRIC_FIELDS, *CHANGE_FIELDS]].notna().sum()
        log.info("res %d: %d cells; with data: %s", resolution, len(grid), counts[counts > 0].to_dict())
        grids.append(grid)

    cells = pd.concat(grids, ignore_index=True).round(DECIMALS)
    city.grid_dir.mkdir(parents=True, exist_ok=True)
    populated = grids[-1][grids[-1]["population_density"] >= config["bivariate_min_density"]]
    write_json(city.grid_dir / "land_since.json", pixels.land_since(populated, config["imagery"]["canopy_ndvi_threshold"]))
    cells[[*IDENTITY_FIELDS, *METRIC_FIELDS, *CHANGE_FIELDS, *GREEN_FIELDS, *WEIGHT_FIELDS, "geometry"]].to_parquet(city.grid_dir / "cells.parquet")


def main() -> None:
    args = parse_args(__doc__)
    config = load_config()
    for city in select_cities(config, args.city):
        log.info("== %s ==", city.name)
        build_city(city, config)


if __name__ == "__main__":
    main()
