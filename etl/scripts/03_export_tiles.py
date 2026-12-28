"""Step 3: export what the web app loads into web/public/data/.

  cities.json                       city list, generated from cities.yaml
  <city>/<city>_h3.pmtiles          H3 cell geometry; layers h3_r8 and h3_r9, property h3_index
  <city>/<city>_basemap.pmtiles     self-hosted basemap: water, parks, roads, boundary, places
  <city>/<city>_trees.pmtiles       individual OpenStreetMap trees; layer trees
  <city>/<city>_climate_series.json monthly climate history and averages
  <city>/<city>_metrics.json        columnar H3CellMetrics plus provenance
  <city>/<city>_neighborhoods.json  averages, goal gap and top priority cells per neighborhood
  <city>/<city>_streets.json        streets by name, for the search

Usage: python etl/scripts/03_export_tiles.py [--city ID]
"""

from __future__ import annotations

import gzip
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd

import streets
from common import (
    CHANGE_FIELDS,
    IDENTITY_FIELDS,
    METRIC_FIELDS,
    WEB_DATA_DIR,
    City,
    load_config,
    log,
    parse_args,
    read_json,
    select_cities,
    write_json,
)

SCHEMA_VERSION = 2
METRICS_BUDGET_BYTES = 600_000  # gzipped, per city
BASEMAP_MAX_ZOOM = 13
TREES_ZOOMS = (11, 14)  # thinned at the lower zooms, complete at the last
MIN_RESIDENTS = 10  # surveyed in a neighborhood, for a share of them to mean something
TOP_CELLS = 3  # top priority cells listed per neighborhood
BIVARIATE_METRICS = ("canopy_cover_pct", "uhi_anomaly_delta_t")

# Overture road class -> (basemap tier, first zoom it appears at)
ROAD_TIERS = {
    "motorway": ("major", 6),
    "trunk": ("major", 6),
    "primary": ("major", 8),
    "secondary": ("medium", 10),
    "tertiary": ("medium", 11),
    "residential": ("minor", 12),
    "living_street": ("minor", 12),
    "unclassified": ("minor", 12),
}
PLACE_MIN_ZOOM = {"macrohood": 10, "neighborhood": 12}
MIN_WATER_PIXELS = 4  # smaller ponds are only specks, and a large city has thousands of them
WORLD_METERS = 40_075_016.7  # around the equator, drawn 512 pixels wide at zoom 0


def run_tippecanoe(output: Path, layers: dict[str, Path], *args: str) -> None:
    named = [f"--named-layer={name}:{path}" for name, path in layers.items()]
    subprocess.run(["tippecanoe", "--quiet", "--force", f"--output={output}", *args, *named], check=True)


def write_features(path: Path, frame: gpd.GeoDataFrame, zooms: pd.Series | None = None) -> Path:
    """Write newline-delimited GeoJSON, optionally with per-feature minimum zooms for tippecanoe."""
    with path.open("w", encoding="utf-8") as handle:
        for position, feature in enumerate(frame.iterfeatures(na="drop", drop_id=True)):
            if zooms is not None:
                feature["tippecanoe"] = {"minzoom": int(zooms.iloc[position])}
            handle.write(json.dumps(feature, ensure_ascii=False, separators=(",", ":")) + "\n")
    return path


def water_min_zooms(water: gpd.GeoDataFrame) -> pd.Series:
    """First zoom at which each water area covers a few pixels. All of them are there at the last one."""
    area = water.to_crs(3857).area  # Web Mercator, like the pixels
    zooms = pd.Series(BASEMAP_MAX_ZOOM, index=water.index)
    for zoom in range(BASEMAP_MAX_ZOOM - 1, 5, -1):
        zooms[area >= MIN_WATER_PIXELS * (WORLD_METERS / (512 * 2**zoom)) ** 2] = zoom
    return zooms


def export_h3(city: City, cells: gpd.GeoDataFrame, grid: list[dict[str, int]], work: Path) -> Path:
    archives = []
    for level in grid:
        layer = f"h3_r{level['resolution']}"
        subset = cells.loc[cells["resolution"] == level["resolution"], ["h3_index", "geometry"]]
        archive = work / f"{layer}.pmtiles"
        run_tippecanoe(
            archive,
            {layer: write_features(work / f"{layer}.geojsonl", subset)},
            f"--minimum-zoom={level['min_zoom']}",
            f"--maximum-zoom={level['max_zoom']}",
            # Every cell must survive: it is the join key to the metrics.
            "--no-feature-limit",
            "--no-tile-size-limit",
            "--no-tiny-polygon-reduction",
            "--no-line-simplification",
        )
        archives.append(archive)
    output = city.web_dir / f"{city.id}_h3.pmtiles"
    subprocess.run(["tile-join", "--quiet", "--force", "--no-tile-size-limit", f"--output={output}", *map(str, archives)], check=True)
    return output


def export_basemap(city: City, work: Path) -> Path:
    layers: dict[str, Path] = {}

    def raw(name: str) -> gpd.GeoDataFrame | None:
        path = city.raw_dir / f"{name}.parquet"
        return gpd.read_parquet(path) if path.exists() else None

    boundary = raw("boundary")
    layers["boundary"] = write_features(work / "boundary.geojsonl", gpd.GeoDataFrame(geometry=boundary.boundary))
    if (water := raw("water")) is not None:
        water = water[water["subtype"] != "human_made"]
        polygons = water[water.geom_type.isin(["Polygon", "MultiPolygon"])][["geometry"]]
        lines = water[water.geom_type.isin(["LineString", "MultiLineString"])][["geometry"]]
        layers["water"] = write_features(work / "water.geojsonl", polygons, water_min_zooms(polygons))
        layers["waterway"] = write_features(work / "waterway.geojsonl", lines, pd.Series(11, index=lines.index))
    if (parks := raw("parks")) is not None:
        parks = parks[parks.geom_type.isin(["Polygon", "MultiPolygon"])][["geometry"]]
        layers["parks"] = write_features(work / "parks.geojsonl", parks)
    if (roads := raw("roads")) is not None:
        roads = roads[roads["class"].isin(ROAD_TIERS)]
        tiers = roads["class"].map(ROAD_TIERS)
        roads = roads[["geometry"]].assign(tier=tiers.str[0])
        layers["roads"] = write_features(work / "roads.geojsonl", roads, tiers.str[1])
    if (places := raw("places")) is not None:
        places = places[places["name"].notna() & places.within(boundary.union_all())]
        zooms = places["subtype"].map(PLACE_MIN_ZOOM)
        layers["places"] = write_features(work / "places.geojsonl", places[["name", "subtype", "geometry"]], zooms)

    output = city.web_dir / f"{city.id}_basemap.pmtiles"
    run_tippecanoe(
        output,
        layers,
        "--minimum-zoom=6",
        f"--maximum-zoom={BASEMAP_MAX_ZOOM}",
        "--drop-rate=1",  # keep every place; the minimum zooms above do the thinning
        "--simplification=4",  # half a pixel, below the last zoom. The default is an eighth
        "--coalesce",
        "--reorder",
        "--no-tile-size-limit",
        "--no-feature-limit",
    )
    return output


def export_trees(city: City, work: Path) -> Path | None:
    output, source = city.web_dir / f"{city.id}_trees.pmtiles", city.raw_dir / "trees.parquet"
    output.unlink(missing_ok=True)
    if not source.exists():
        return None
    trees = gpd.read_parquet(source)
    trees = trees[trees.within(gpd.read_parquet(city.raw_dir / "boundary.parquet").union_all())]
    if trees.empty:
        return None
    first, last = TREES_ZOOMS
    run_tippecanoe(
        output,
        {"trees": write_features(work / "trees.geojsonl", trees[["geometry"]])},
        f"--minimum-zoom={first}",
        f"--maximum-zoom={last}",
        "--buffer=0",  # so no tree is drawn twice, by two neighboring tiles
    )
    return output


def tercile_breaks(cells: pd.DataFrame, min_density: float) -> dict[str, list[float]]:
    """Split points of the 3 x 3 bivariate scale: thirds of the populated cells, at the finest resolution."""
    populated = cells["population_density"].isna() | (cells["population_density"] >= min_density)
    finest = cells["resolution"] == cells["resolution"].max()
    values = cells.loc[populated & finest, list(BIVARIATE_METRICS)].dropna()
    if values.empty:
        return {}
    return {metric: values[metric].quantile([1 / 3, 2 / 3]).round(1).tolist() for metric in BIVARIATE_METRICS}


def change_breaks(config: dict[str, Any], available: list[str]) -> dict[str, list[float]]:
    """Split points between loss, little change and gain. They are the same for every city, not thirds."""
    return {metric: [-limit, limit] for metric, limit in config["change"]["limits"].items() if metric in available}


def income_groups(cells: pd.DataFrame) -> list[dict[str, Any]]:
    """What trees and heat are like where each income group lives, at the finest resolution.

    Canopy and heat are averages over residents, not over land: a crowded cell counts for more.
    """
    finest = cells[(cells["resolution"] == cells["resolution"].max()) & cells["income_tier"].notna()]

    def average(group: pd.DataFrame, metric: str) -> float | None:
        known = group[group[metric].notna() & (group["population"] > 0)]
        return None if known.empty else round(float(np.average(known[metric], weights=known["population"])), 1)

    groups = []
    for tier, group in finest.groupby("income_tier"):
        surveyed = group["residents_surveyed"].sum()
        groups.append(
            {
                "tier": int(tier),
                "income_brl": round(group["income_sum"].sum() / group["households"].sum()),
                "residents": round(group["population"].sum()),
                "canopy_cover_pct": average(group, "canopy_cover_pct"),
                "uhi_anomaly_delta_t": average(group, "uhi_anomaly_delta_t"),
                "residents_near_trees_pct": round(100 * group["residents_near_trees"].sum() / surveyed, 1) if surveyed else None,
            }
        )
    return groups


def canopy_cooling(cells: pd.DataFrame, min_density: float) -> dict[str, float] | None:
    """How much cooler the ground is per 10 points of canopy, among the populated cells of one neighborhood.

    Comparing within neighborhoods leaves out what sets one part of the city apart from another, such as the sea or a
    hill. `low` also holds the built-up share constant: trees among the same buildings and streets. `high` does not:
    trees that stand where the ground would otherwise be built up. None where the data shows no cooling.
    """
    populated = (cells["resolution"] == cells["resolution"].max()) & (cells["population_density"] >= min_density)
    values = cells.loc[populated, ["neighborhood_id", *BIVARIATE_METRICS, "impervious_pct"]].dropna()
    inside = values.drop(columns="neighborhood_id")
    inside = inside - inside.groupby(values["neighborhood_id"]).transform("mean")
    heat = inside["uhi_anomaly_delta_t"].to_numpy(float)
    slopes = []
    for causes in (["canopy_cover_pct"], ["canopy_cover_pct", "impervious_pct"]):
        solution, _, rank, _ = np.linalg.lstsq(inside[causes].to_numpy(float), heat)
        if rank < len(causes):
            return None
        slopes.append(round(-10 * float(solution[0]), 2))
    return {"low": min(slopes), "high": max(slopes)} if min(slopes) > 0 else None


def metrics_payload(city: City, cells: pd.DataFrame, provenance: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Column-oriented records: about a third of the size of an array of objects."""
    min_density, land_since = config["bivariate_min_density"], city.grid_dir / "land_since.json"
    available = [f for f in [*METRIC_FIELDS, *CHANGE_FIELDS] if cells[f].notna().any()]
    missing = [f for f in available if f not in provenance]
    if missing:
        raise ValueError(f"Metrics without provenance: {missing}")
    # Metrics with no values yet are left out; the client reads an absent column as all null.
    columns = {
        field: [None if pd.isna(v) else int(v) if field == "income_tier" else v for v in cells[field].tolist()]
        for field in [*IDENTITY_FIELDS, *available]
    }
    return {
        "schema_version": SCHEMA_VERSION,
        "city_id": city.id,
        "available_metrics": available,
        "tercile_breaks": tercile_breaks(cells, min_density) | change_breaks(config, available),
        "income_groups": income_groups(cells),
        "canopy_cooling": canopy_cooling(cells, min_density),
        "land_since": read_json(land_since) if land_since.exists() else [],
        "provenance": {field: provenance[field] for field in available},
        "context_provenance": {k: v for k, v in provenance.items() if k not in [*METRIC_FIELDS, *CHANGE_FIELDS]},
        "columns": columns,
    }


def neighborhood_rollups(cells: pd.DataFrame, target_pct: float) -> list[dict[str, Any]]:
    """Summarize the finest cells of each neighborhood. An average is null when none of them has a value.

    Street arborization is weighted by block faces, so it equals the share over all of its faces.
    Residents near trees are weighted by residents in the same way, and the gap is to the national goal.
    The other averages count every cell equally: H3 cells of one resolution have nearly the same area.
    """
    finest = cells[cells["resolution"] == cells["resolution"].max()]
    groups = finest.assign(tree_faces=finest["street_arborization_pct"] * finest["block_faces"]).groupby("neighborhood_id")
    faces = groups["block_faces"].sum()
    trees = groups["tree_faces"].sum() / faces.where(faces > 0)
    residents = groups["residents_surveyed"].sum()
    near_trees = 100 * groups["residents_near_trees"].sum() / residents.where(residents >= MIN_RESIDENTS)
    rollups = pd.DataFrame(
        {
            "name": groups["neighborhood_name"].first(),
            "cell_count": groups.size(),
            "population": groups["population"].sum(min_count=1).round(),
            "canopy_cover_pct": groups["canopy_cover_pct"].mean().round(1),
            "uhi_anomaly_delta_t": groups["uhi_anomaly_delta_t"].mean().round(1),
            "street_arborization_pct": trees.round(1),
            "residents_near_trees_pct": near_trees.round(1),
            "tree_goal_gap_pct": (target_pct - near_trees).clip(lower=0).round(1),
            "priority_planting_score": groups["priority_planting_score"].mean().round(1),
            "green_then_pct": groups["green_then_pct"].mean().round(1),
            "green_change_pct": groups["green_change_pct"].mean().round(1),
            "heat_change_delta_t": groups["heat_change_delta_t"].mean().round(1),
        }
    )
    ranked = finest[finest["priority_planting_score"] > 0].sort_values("priority_planting_score", ascending=False)
    top = ranked.groupby("neighborhood_id")["h3_index"].apply(lambda ids: ids.head(TOP_CELLS).tolist())
    rollups = rollups.astype(object).where(rollups.notna(), None)
    return [{"id": i, **row, "top_priority_cells": top.get(i, [])} for i, row in rollups.to_dict("index").items()]


def export_neighborhoods(city: City, cells: pd.DataFrame, target_pct: float) -> None:
    output, progress = city.web_dir / f"{city.id}_neighborhoods.json", city.raw_dir / "tree_goal.json"
    payload = {
        "schema_version": SCHEMA_VERSION,
        "city_id": city.id,
        "resolution": int(cells["resolution"].max()),
        "tree_goal": read_json(progress) if progress.exists() else None,
        "neighborhoods": neighborhood_rollups(cells, target_pct),
    }
    write_json(output, payload, compact=True)
    log.info("%s: %.0f KB", output.name, output.stat().st_size / 1e3)


def export_climate(city: City, provenance: dict[str, Any]) -> None:
    source, output = city.raw_dir / "climate.json", city.web_dir / f"{city.id}_climate_series.json"
    output.unlink(missing_ok=True)
    if source.exists():
        header = {"schema_version": SCHEMA_VERSION, "city_id": city.id, "provenance": provenance["climate"]}
        write_json(output, header | read_json(source), compact=True)
        log.info("%s: %.0f KB", output.name, output.stat().st_size / 1e3)


def export_streets(city: City, cells: pd.DataFrame, provenance: dict[str, Any]) -> None:
    source, output = city.raw_dir / "addresses.parquet", city.web_dir / f"{city.id}_streets.json"
    output.unlink(missing_ok=True)
    if not source.exists():
        return
    known = [cells["neighborhood_name"].drop_duplicates()]
    for layer in ("places", "roads"):
        if (path := city.raw_dir / f"{layer}.parquet").exists():
            known.append(pd.read_parquet(path, columns=["name"])["name"].dropna())
    index = streets.index_streets(pd.read_parquet(source), int(cells["resolution"].max()))
    header = {"schema_version": SCHEMA_VERSION, "city_id": city.id, "provenance": provenance["streets"]}
    write_json(output, header | streets.streets_payload(index, streets.Spelling(pd.concat(known))), compact=True)
    size = output.read_bytes()
    log.info("%s: %.0f KB, %.0f KB gzipped", output.name, len(size) / 1e3, len(gzip.compress(size, 6)) / 1e3)


def export_city(city: City, config: dict[str, Any]) -> None:
    cells = gpd.read_parquet(city.grid_dir / "cells.parquet")
    provenance = read_json(city.raw_dir / "provenance.json")
    city.web_dir.mkdir(parents=True, exist_ok=True)

    metrics = city.web_dir / f"{city.id}_metrics.json"
    write_json(metrics, metrics_payload(city, cells, provenance, config), compact=True)
    gzipped = len(gzip.compress(metrics.read_bytes(), 6))
    if gzipped > METRICS_BUDGET_BYTES:
        raise SystemExit(f"{metrics.name} is {gzipped} bytes gzipped, over the {METRICS_BUDGET_BYTES} byte budget")
    log.info("%s: %.0f KB, %.0f KB gzipped", metrics.name, metrics.stat().st_size / 1e3, gzipped / 1e3)

    export_neighborhoods(city, cells, config["tree_goal"]["target_pct"])
    export_climate(city, provenance)
    export_streets(city, cells, provenance)
    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        for path in filter(None, (export_h3(city, cells, config["grid"], work), export_basemap(city, work), export_trees(city, work))):
            log.info("%s: %.0f KB", path.name, path.stat().st_size / 1e3)


def tree_goal(config: dict[str, Any], cities: list[City]) -> dict[str, Any]:
    """The national goal, and how far the country and each exported city are."""
    progress = {c.id: read_json(c.web_dir / f"{c.id}_neighborhoods.json").get("tree_goal") for c in cities}
    progress = {city: values for city, values in progress.items() if values}
    return {
        **config["tree_goal"],
        "country_pct": next((values["country_pct"] for values in progress.values()), None),
        "cities": {city: {"pct": v["city_pct"], "residents": v["city_residents"]} for city, v in progress.items()},
    }


def export_city_index(config: dict[str, Any]) -> None:
    """Publish the cities that have been exported, so the client never lists one it cannot load."""
    cities = [c for c in config["cities"] if (c.web_dir / f"{c.id}_metrics.json").exists()]
    write_json(
        WEB_DATA_DIR / "cities.json",
        {
            "default_city": config["default_city"],
            "grid": config["grid"],
            "tree_goal": tree_goal(config, cities),
            "cities": [
                {
                    "id": c.id,
                    "name": c.name,
                    "ibge_code": c.ibge_code,
                    "center": c.center,
                    "zoom": c.zoom,
                    "bbox": c.bbox,
                }
                for c in cities
            ],
        },
    )


def main() -> None:
    args = parse_args(__doc__)
    for tool in ("tippecanoe", "tile-join"):
        if shutil.which(tool) is None:
            raise SystemExit(f"{tool} not found. Install tippecanoe: https://github.com/felt/tippecanoe#installation")
    config = load_config()
    for city in select_cities(config, args.city):
        log.info("== %s ==", city.name)
        export_city(city, config)
    export_city_index(config)


if __name__ == "__main__":
    main()
