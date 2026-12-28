"""How a city's green cover and ground temperature changed since the start of the century.

  ndvi_then.tif   30 m  median dry-season NDVI of the early years, on the scale of Landsat 8/9
  ndvi_now.tif    30 m  the same for the city's current period
  lst_change.tif  30 m  how much more the ground warmed than land that stayed wooded (°C)

Both periods come from Landsat, because Sentinel-2 only started in 2015. Three things would otherwise look
like change, and are taken out:

- The season. Each image has one in the other period from nearly the same day of the year.
- The satellite. Landsat 5 and 7 see a little less green than 8 and 9, so their NDVI is converted.
- The weather. A temperature is measured from the mean of the land that stayed wooded, in the same image.
"""

from __future__ import annotations

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
from datetime import date
from typing import Any

import geopandas as gpd
import numpy as np
import rasterio
import requests
from rasterio.enums import Resampling
from rasterio.features import geometry_mask

import imagery
from common import City, SourceUnavailable, log
from imagery import PixelGrid

OLD_SATELLITES, NEW_SATELLITES = ("landsat-5", "landsat-7"), ("landsat-8", "landsat-9")
# NDVI of Landsat 5 and 7 -> NDVI of Landsat 8 and 9, as offset and slope. Measured where the old and the new ones
# overlap: over the six cities in the dry seasons of 2013 to 2017, Landsat 8 read 0.03 to 0.04 more than Landsat 7.
NDVI_TO_NEW = (0.038, 0.997)
QA_WATER = 0b10000000
REFLECTANCE = (0.0000275, -0.2)  # scale and offset of USGS's surface reflectance
MAX_DAYS_APART = 5  # in the year, between the two images of a pair
MIN_STEP = 0.1  # smaller steps in NDVI across the green threshold are noise, not land that changed
PLAUSIBLE_CELSIUS = (5, 75)  # some Landsat 5 scenes have a broken thermal band
MIN_PLAUSIBLE_SHARE = 0.9  # of a pass's clear land, or its temperatures are left out
MIN_PASSES = 3  # with a temperature in both periods, for a change to mean something
MIN_REFERENCE_SHARE = 0.02  # of the land that stayed wooded and is clear, to measure a pass from
MIN_WOODED = 0.95  # share of a pixel under trees today, by WorldCover
WORKERS = 4
RASTERS = ("ndvi_then", "ndvi_now", "lst_change")


@dataclass(frozen=True)
class Pass:
    """The scenes of one satellite pass over the city."""

    scenes: list[dict]
    clear_share: float  # of the city's land

    @property
    def date(self) -> str:
        return self.scenes[0]["properties"]["datetime"][:10]

    @property
    def day(self) -> int:
        """Of the year, the same in leap years."""
        _, month, day = map(int, self.date.split("-"))
        return date(2001, month, min(day, 28)).timetuple().tm_yday


def match_days(then: list[Pass], now: list[Pass], most: int) -> tuple[list[Pass], list[Pass]]:
    """The clearest passes of each period, each with one of the other period from nearly the same day of the year.

    The dry season browns the land from week to week. A period with later images would look less green.
    """

    pairs = [(old, new) for old in then for new in now if abs(old.day - new.day) <= MAX_DAYS_APART]
    pairs.sort(key=lambda p: (-min(p[0].clear_share, p[1].clear_share), abs(p[0].day - p[1].day), p[0].date, p[1].date))
    chosen: tuple[list[Pass], list[Pass]] = ([], [])
    for old, new in pairs:
        if len(chosen[0]) < most and old not in chosen[0] and new not in chosen[1]:
            chosen[0].append(old)
            chosen[1].append(new)
    return chosen


def read_scene(scene: dict, token: str, grid: PixelGrid) -> tuple[np.ndarray, np.ndarray]:
    """NDVI and temperature of one scene, null under clouds and on water."""

    def band(name: str) -> np.ndarray:
        return grid.read(f"{scene['assets'][name]['href']}?{token}", Resampling.nearest)

    quality, red, nir = band("qa_pixel"), band("red"), band("nir08")
    clear = (quality & (imagery.QA_CLOUDY | QA_WATER) == 0) & (quality > 0) & (red > 0) & (nir > 0)
    scale, offset = REFLECTANCE
    red, nir = (np.maximum(b * np.float32(scale) + np.float32(offset), np.float32(0.001)) for b in (red, nir))
    ndvi = (nir - red) / (nir + red)
    if scene["properties"]["platform"] in OLD_SATELLITES:
        ndvi = NDVI_TO_NEW[0] + NDVI_TO_NEW[1] * ndvi
    # Emissivity follows the green of the day, so its gaps are filled by tenths of NDVI and not by today's land cover.
    tenths = np.clip(ndvi * 10, 0, 9).astype("uint8")
    celsius = imagery.landsat_celsius(scene, token, grid, tenths)
    low, high = PLAUSIBLE_CELSIUS
    return (
        np.where(clear, ndvi, np.nan).astype("float32"),
        np.where(clear & (celsius > low) & (celsius < high), celsius, np.nan).astype("float32"),
    )


def read_pass(one: Pass, token: str, grid: PixelGrid) -> tuple[np.ndarray, np.ndarray]:
    ndvi, celsius = read_scene(one.scenes[0], token, grid)
    for scene in one.scenes[1:]:
        for whole, part in zip((ndvi, celsius), read_scene(scene, token, grid)):
            gap = np.isnan(whole)
            whole[gap] = part[gap]
    return ndvi, celsius


def read_period(passes: list[Pass], token: str, grid: PixelGrid, land: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Median NDVI of a period, and the temperatures of each of its passes that has them."""
    with ThreadPoolExecutor(WORKERS) as pool:
        images = list(pool.map(lambda one: read_pass(one, token, grid), passes))
    whole = [c for n, c in images if np.isfinite(c[land]).sum() >= MIN_PLAUSIBLE_SHARE * np.isfinite(n[land]).sum()]
    if len(whole) < MIN_PASSES:
        raise SourceUnavailable("Too few Landsat passes with temperatures")
    return imagery.median_by_rows(np.stack([ndvi for ndvi, _ in images])), np.stack(whole)


def warming(then: np.ndarray, now: np.ndarray, reference: np.ndarray) -> np.ndarray:
    """How much more each pixel warmed than the reference land, from the passes of two periods (°C)."""

    def above_reference(passes: np.ndarray) -> np.ndarray:
        known = np.isfinite(passes[:, reference])
        usable = known.mean(axis=1) >= MIN_REFERENCE_SHARE
        if usable.sum() < MIN_PASSES:
            raise SourceUnavailable("Too few Landsat passes show the land that stayed wooded")
        passes = passes[usable]
        return imagery.median_by_rows(passes - np.nanmean(passes[:, reference], axis=1)[:, None, None])

    return above_reference(now) - above_reference(then)


def green_changes(then: np.ndarray, now: np.ndarray, green: float) -> dict[str, np.ndarray]:
    """Which pixels lost their green, gained it, kept it or had none, by the NDVI of two periods.

    A pixel that crosses the threshold by a small step counts as unchanged: as it is now.
    """
    known = np.isfinite(then) & np.isfinite(now)
    is_green, moved = now >= green, np.abs(now - then) >= MIN_STEP
    lost = known & ~is_green & (then >= green) & moved
    gained = known & is_green & (then < green) & moved
    return {"lost": lost, "gained": gained, "kept": known & is_green & ~gained, "bare": known & ~is_green & ~lost}


def find_passes(
    session: requests.Session,
    sources: dict[str, str],
    city: City,
    period: list[str],
    satellites: tuple[str, ...],
    options: dict[str, Any],
    clear_share: Callable[[list[dict]], float],
) -> list[Pass]:
    dated = replace(city, imagery={**city.imagery, "period": period})
    scenes = [
        s
        for s in imagery.search(session, sources, dated, "landsat-c2-l2", options["max_cloud_cover"])
        if s["properties"]["platform"] in satellites and {"lwir", "lwir11"} & s["assets"].keys()
    ]
    groups = [[scenes[n] for n in positions] for positions in imagery.group_passes(scenes)]
    with ThreadPoolExecutor(2 * WORKERS) as pool:
        passes = [Pass(group, share) for group, share in zip(groups, pool.map(clear_share, groups))]
    return [p for p in passes if p.clear_share >= options["min_clear_share"]]


def fetch_change(
    session: requests.Session,
    city: City,
    boundary: gpd.GeoDataFrame,
    fine: PixelGrid,
    sources: dict[str, str],
    options: dict[str, Any],
    green: float,
) -> dict[str, Any]:
    """Build the three rasters, or reuse them if they were made from the same images."""
    grid = fine.coarse()
    with rasterio.open(city.raw_dir / "landcover.tif") as dataset:
        landcover = dataset.read(1)
    water, trees = (imagery.share_of_coarse_pixel(landcover == k) for k in (imagery.WORLDCOVER_WATER, imagery.WORLDCOVER_TREES))
    inside = ~geometry_mask(boundary.to_crs(grid.epsg).geometry, (grid.height, grid.width), grid.transform)
    land = inside & (water <= imagery.MAX_WATER_SHARE)
    token = imagery.access_token(session, sources, "landsat-c2-l2")

    def clear_share(scenes: list[dict]) -> float:
        return float(np.any([imagery.landsat_clear(s, token, grid)[land] for s in scenes], axis=0).mean())

    log.info("Landsat: checking the clouds of both periods")
    then, now = match_days(
        find_passes(session, sources, city, options["then"], OLD_SATELLITES, options, clear_share),
        find_passes(session, sources, city, city.imagery["period"], NEW_SATELLITES, options, clear_share),
        options["max_passes"],
    )
    if len(then) < MIN_PASSES:
        raise SourceUnavailable("Too few clear Landsat passes from the same days of both periods")

    ids = [[s["id"] for p in passes for s in p.scenes] for passes in (then, now)]
    key = imagery.cache_key(grid, "change", ids, options, green, NDVI_TO_NEW)
    paths = {name: city.raw_dir / f"{name}.tif" for name in RASTERS}
    if not all(imagery.is_current(path, key) for path in paths.values()):
        log.info("Landsat: reading %d passes of each period", len(then))
        rasters: dict[str, np.ndarray] = {}
        rasters["ndvi_then"], celsius_then = read_period(then, token, grid, land)
        rasters["ndvi_now"], celsius_now = read_period(now, token, grid, land)
        wooded = land & (trees >= MIN_WOODED) & green_changes(rasters["ndvi_then"], rasters["ndvi_now"], green)["kept"]
        rasters["lst_change"] = warming(celsius_then, celsius_now, wooded)
        for name, raster in rasters.items():
            raster[water > imagery.MAX_WATER_SHARE] = np.nan
            grid.write(paths[name], raster, float("nan"), {"arbor_key": key})
    old, new = (sorted(p.date for p in passes) for passes in (then, now))
    return {
        "source": "USGS Landsat 5/7/8/9 Collection 2 Level 2",
        "url": "https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2",
        "license": "Public domain (USGS)",
        "capture_date": f"{old[0][:4]}–{old[-1][:4]} to {new[0][:4]}–{new[-1][:4]}",
        "spatial_resolution": "30 m, thermal 60 to 120 m",
        "note": f"{len(then)} dry-season mornings of each period, from the same days of the year.",
    }
