"""Satellite composites for one city, on a shared UTM pixel grid.

  ndvi.tif       10 m  median dry-season NDVI, Sentinel-2 L2A
  lst.tif        30 m  dry-season land surface temperature (°C), Landsat 8/9 Collection 2 Level 2
  landcover.tif  10 m  ESA WorldCover 2021 classes, used for water and built-up area

Sentinel-2 and Landsat come from Microsoft's Planetary Computer. Only the part of each image that
covers the city is read, over HTTP range requests.
"""

from __future__ import annotations

import hashlib
import logging
import math
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import geopandas as gpd
import numpy as np
import rasterio
import requests
from rasterio.enums import Resampling
from rasterio.errors import RasterioIOError
from rasterio.features import geometry_mask
from rasterio.transform import Affine, from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds

from common import City, SourceUnavailable, log

FINE_M = 10
COARSE = 3  # LST pixels are 3 x 3 fine pixels
PADDING_M = 1_000
WORKERS = 6
MAX_STACK_BYTES = 2_000_000_000  # of the images held in memory at once. Larger cities are built in strips
COMPOSITE_VERSION = 3  # raise when the compositing changes, so cached rasters are rebuilt
logging.getLogger("rasterio").setLevel(logging.ERROR)  # it warns about every nodata pixel

WORLDCOVER_TREES, WORLDCOVER_BUILT, WORLDCOVER_WATER = 10, 50, 80
SCL_CLEAR = (4, 5, 6, 7)  # vegetation, bare, water, unclassified
QA_CLOUDY = 0b11111  # Landsat QA_PIXEL bits: fill, dilated cloud, cirrus, cloud, cloud shadow
# Constants of the thermal band (USGS), by Landsat satellite
PLANCK = {
    "landsat-5": (607.76, 1260.56),
    "landsat-7": (666.09, 1282.71),
    "landsat-8": (774.8853, 1321.0789),
    "landsat-9": (799.0284, 1329.2405),
}
MAX_WATER_SHARE = 0.1  # of an LST pixel, before it is treated as water

GDAL_OPTIONS = {
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "GDAL_HTTP_MAX_RETRY": 4,
    "GDAL_HTTP_RETRY_DELAY": 1,
    "GDAL_HTTP_TIMEOUT": 60,
    "VSI_CACHE": True,
}


@dataclass(frozen=True)
class PixelGrid:
    epsg: int
    transform: Affine
    width: int
    height: int

    @classmethod
    def around(cls, boundary: gpd.GeoDataFrame, epsg: int) -> PixelGrid:
        west, south, east, north = boundary.to_crs(epsg).total_bounds
        step = FINE_M * COARSE
        west, south = (math.floor((v - PADDING_M) / step) * step for v in (west, south))
        east, north = (math.ceil((v + PADDING_M) / step) * step for v in (east, north))
        return cls(epsg, from_origin(west, north, FINE_M, FINE_M), int(east - west) // FINE_M, int(north - south) // FINE_M)

    def rows(self, top: int, height: int) -> PixelGrid:
        """The strip of at most `height` rows that starts at row `top`."""
        return PixelGrid(self.epsg, self.transform * Affine.translation(0, top), self.width, min(height, self.height - top))

    def overlaps(self, scene: dict) -> bool:
        left, top = self.transform.c, self.transform.f
        bounds = (left, top - self.height * FINE_M, left + self.width * FINE_M, top)
        west, south, east, north = transform_bounds(self.epsg, 4326, *bounds)
        scene_west, scene_south, scene_east, scene_north = scene["bbox"]
        return west < scene_east and scene_west < east and south < scene_north and scene_south < north

    def coarse(self) -> PixelGrid:
        return PixelGrid(self.epsg, self.transform * Affine.scale(COARSE), self.width // COARSE, self.height // COARSE)

    def read(self, url: str, resampling: Resampling) -> np.ndarray:
        """Read the first band of a remote image, resampled onto this grid. Outside it is nodata."""
        try:
            with (
                rasterio.open(url) as source,
                WarpedVRT(
                    source,
                    crs=self.epsg,
                    transform=self.transform,
                    width=self.width,
                    height=self.height,
                    resampling=resampling,
                    nodata=0,
                ) as view,
            ):
                return view.read(1)
        except RasterioIOError as error:
            raise SourceUnavailable(f"{url.split('?')[0]}: {error}") from error

    def write(self, path: Path, data: np.ndarray, nodata: float, tags: dict[str, str]) -> None:
        profile = dict(
            driver="GTiff", width=self.width, height=self.height, count=1, dtype=data.dtype, crs=self.epsg,
            transform=self.transform, nodata=nodata, compress="deflate", tiled=True,
        )  # fmt: skip
        with rasterio.open(path, "w", **profile) as target:
            target.write(data, 1)
            target.update_tags(**tags)


# --- Scene catalog ----------------------------------------------------------------


def search(session: requests.Session, sources: dict[str, str], city: City, collection: str, max_cloud: float) -> list[dict]:
    """Find the city's scenes in its configured period and season, clearest first."""
    start, end = city.imagery["period"]
    body = {
        "collections": [collection],
        "bbox": list(city.bbox),
        "datetime": f"{start}/{end}",
        "query": {"eo:cloud_cover": {"lt": max_cloud}},
        "limit": 500,
    }
    found: list[dict] = []
    request: dict[str, Any] | None = {"href": sources["stac_search"], "body": body}
    while request:  # a page holds at most 500 scenes, fewer than a large city can have
        try:
            response = session.post(request["href"], json=request["body"], timeout=(10, 90))
            response.raise_for_status()
        except requests.RequestException as error:
            raise SourceUnavailable(f"{sources['stac_search']}: {error}") from error
        page = response.json()
        found += page["features"]
        request = next((link for link in page.get("links", []) if link["rel"] == "next"), None)
    scenes = [s for s in found if int(s["properties"]["datetime"][5:7]) in city.imagery["months"]]
    return sorted(scenes, key=lambda s: (s["properties"]["eo:cloud_cover"], s["id"]))


def access_token(session: requests.Session, sources: dict[str, str], collection: str) -> str:
    """Planetary Computer images are public, but need a short-lived anonymous token."""
    url = sources["sas_token"].format(collection=collection)
    try:
        response = session.get(url, timeout=(10, 60))
        response.raise_for_status()
    except requests.RequestException as error:
        raise SourceUnavailable(f"{url}: {error}") from error
    return response.json()["token"]


def period_label(scenes: list[dict]) -> str:
    dates = sorted(s["properties"]["datetime"][:10] for s in scenes)
    return f"{dates[0]} to {dates[-1]}"


# --- Composites ---------------------------------------------------------------------


def median_by_rows(stack: np.ndarray) -> np.ndarray:
    """np.nanmedian over axis 0, a band of rows at a time to bound its memory use."""
    result = np.full(stack.shape[1:], np.nan, dtype="float32")
    for top in range(0, stack.shape[1], 256):
        rows = stack[:, top : top + 256]
        rows = rows[np.isfinite(rows).any(axis=(1, 2))]  # a scene covers only part of a large city
        seen = np.isfinite(rows).any(axis=0)
        result[top : top + 256][seen] = np.nanmedian(rows[:, seen], axis=0)
    return result


def sentinel_ndvi(scene: dict, token: str, grid: PixelGrid) -> np.ndarray:
    def band(name: str, resampling: Resampling) -> np.ndarray:
        return grid.read(f"{scene['assets'][name]['href']}?{token}", resampling)

    red, nir = band("B04", Resampling.bilinear), band("B08", Resampling.bilinear)
    clear = np.isin(band("SCL", Resampling.nearest), SCL_CLEAR) & (red > 0) & (nir > 0)
    # Since processing baseline 04.00, reflectance is stored with an offset of 1000.
    offset = 1000 if float(scene["properties"]["s2:processing_baseline"]) >= 4 else 0
    red, nir = (np.maximum(b.astype("float32") - offset, 1) for b in (red, nir))
    return np.where(clear, (nir - red) / (nir + red), np.nan).astype("float32")


def median_ndvi(scenes: list[dict], token: str, grid: PixelGrid) -> np.ndarray:
    """Median NDVI of the scenes, a strip at a time so that the largest cities fit in memory."""
    result = np.full((grid.height, grid.width), np.nan, dtype="float32")
    height = max(1, MAX_STACK_BYTES // (len(scenes) * grid.width * result.itemsize))
    with ThreadPoolExecutor(WORKERS) as pool:
        for top in range(0, grid.height, height):
            strip = grid.rows(top, height)
            covering = [s for s in scenes if strip.overlaps(s)]
            stack = np.empty((len(covering), strip.height, strip.width), dtype="float32")
            for layer, ndvi in zip(stack, pool.map(lambda s: sentinel_ndvi(s, token, strip), covering)):
                layer[:] = ndvi
            result[top : top + height] = median_by_rows(stack)
    return result


def landsat_clear(scene: dict, token: str, grid: PixelGrid) -> np.ndarray:
    quality = grid.read(f"{scene['assets']['qa_pixel']['href']}?{token}", Resampling.nearest)
    return (quality & QA_CLOUDY == 0) & (quality > 0)


def landsat_celsius(scene: dict, token: str, grid: PixelGrid, landcover: np.ndarray) -> np.ndarray:
    """Surface temperature of one scene, with USGS's emissivity gaps filled. `landcover` is any map of land classes.

    The USGS product has no value where the ASTER emissivity map has holes. In cloudy tropical cities
    those are large, and at the same place in every scene. The other inputs USGS publishes are intact
    there, so the same equation is solved with the scene's mean emissivity for that land cover class.
    Where USGS does have a value, this agrees with it to about 0.1 °C on average (0.8 °C per pixel).
    """

    def band(name: str, scale: float) -> np.ndarray:
        return grid.read(f"{scene['assets'][name]['href']}?{token}", Resampling.nearest) * np.float32(scale)

    kelvin = band("lwir11" if "lwir11" in scene["assets"] else "lwir", 0.00341802)
    gap = kelvin == 0
    kelvin += 149

    emissivity = band("emis", 0.0001)
    known = emissivity > 0
    typical = np.full(256, emissivity[known].mean() if known.any() else 0.97, dtype="float32")
    for cover in np.unique(landcover[known]):
        typical[cover] = emissivity[known & (landcover == cover)].mean()

    top, upward, downward = (band(name, 0.001) for name in ("trad", "urad", "drad"))
    transmission = band("atran", 0.0001)
    fillable = gap & (top > 0) & (transmission > 0)
    e, t = typical[landcover[fillable]], transmission[fillable]
    radiance = (top[fillable] - upward[fillable] - t * (1 - e) * downward[fillable]) / (t * e)
    k1, k2 = PLANCK[scene["properties"]["platform"]]
    kelvin[fillable] = k2 / np.log(k1 / radiance + 1)
    kelvin[gap & ~fillable] = np.nan
    return kelvin - np.float32(273.15)


def group_passes(scenes: list[dict]) -> list[list[int]]:
    """Positions of the scenes of each satellite pass.

    USGS cuts one pass into several scenes. A city on a cut is only covered by its scenes together.
    """
    passes: dict[tuple[str, str], list[int]] = {}
    for position, scene in enumerate(scenes):
        properties = scene["properties"]
        passes.setdefault((properties["platform"], properties["datetime"][:10]), []).append(position)
    return list(passes.values())


def combine_temperatures(stack: np.ndarray, land: np.ndarray) -> np.ndarray:
    """Combine scenes taken on days of different warmth into one temperature map.

    A plain median would print the footprint of clouds on the map: a pixel seen only on hot days
    would look hot. So take the median of each pixel's difference from its scene's city-wide mean,
    then add back the average of those means.
    """
    means = np.nanmean(stack[:, land], axis=1)
    return median_by_rows(stack - means[:, None, None]) + means.mean()


def worldcover_tiles(bbox: tuple[float, float, float, float]) -> list[str]:
    """Names of the 3-degree WorldCover tiles that cover a bbox, such as S03W045."""
    west, south, east, north = (math.floor(v / 3) * 3 for v in bbox)
    return [
        f"{'S' if lat < 0 else 'N'}{abs(lat):02d}{'W' if lng < 0 else 'E'}{abs(lng):03d}"
        for lat in range(south, north + 1, 3)
        for lng in range(west, east + 1, 3)
    ]


# --- Orchestration --------------------------------------------------------------------


def is_current(path: Path, key: str) -> bool:
    if not path.exists():
        return False
    with rasterio.open(path) as dataset:
        return dataset.tags().get("arbor_key") == key


def cache_key(grid: PixelGrid, *parts: Any) -> str:
    return hashlib.sha256(repr((COMPOSITE_VERSION, grid, *parts)).encode()).hexdigest()[:16]


def fetch_landcover(city: City, grid: PixelGrid, sources: dict[str, str]) -> dict[str, Any]:
    path, key = city.raw_dir / "landcover.tif", cache_key(grid, sources["worldcover"])
    if not is_current(path, key):
        landcover = np.zeros((grid.height, grid.width), dtype="uint8")
        for tile in worldcover_tiles(city.bbox):
            log.info("WorldCover %s", tile)
            landcover = np.maximum(landcover, grid.read(sources["worldcover"].format(tile=tile), Resampling.nearest))
        grid.write(path, landcover, 0, {"arbor_key": key})
    return {
        "source": "ESA WorldCover 2021 v200",
        "url": "https://esa-worldcover.org",
        "license": "CC BY 4.0",
        "capture_date": "2021",
        "spatial_resolution": "10 m",
        "note": "Share of land classified as built-up.",
    }


def fetch_ndvi(
    session: requests.Session, city: City, grid: PixelGrid, sources: dict[str, str], options: dict[str, Any]
) -> dict[str, Any]:
    collection = "sentinel-2-l2a"
    scenes = search(session, sources, city, collection, options["max_cloud_cover"])
    if not scenes:
        raise SourceUnavailable("No Sentinel-2 scene matches the city's period, season and cloud limit")
    # The city can span several image tiles, so take the clearest scenes of each one.
    by_tile: dict[str, list[dict]] = {}
    for scene in scenes:
        by_tile.setdefault(scene["properties"]["s2:mgrs_tile"], []).append(scene)
    scenes = [scene for group in by_tile.values() for scene in group[: options["max_scenes"]]]

    path, key = city.raw_dir / "ndvi.tif", cache_key(grid, [s["id"] for s in scenes])
    if not is_current(path, key):
        log.info("Sentinel-2: reading %d scenes", len(scenes))
        token = access_token(session, sources, collection)
        grid.write(path, median_ndvi(scenes, token, grid), float("nan"), {"arbor_key": key})
    return {
        "source": "Copernicus Sentinel-2 L2A",
        "url": "https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a",
        "license": "Copernicus Sentinel data terms",
        "capture_date": period_label(scenes),
        "spatial_resolution": "10 m",
        "note": f"Dry-season median of {len(scenes)} images.",
    }


def fetch_lst(
    session: requests.Session,
    city: City,
    boundary: gpd.GeoDataFrame,
    fine: PixelGrid,
    sources: dict[str, str],
    options: dict[str, Any],
) -> dict[str, Any]:
    collection, grid = "landsat-c2-l2", fine.coarse()
    scenes = [
        s
        for s in search(session, sources, city, collection, options["max_cloud_cover"])
        if s["properties"]["platform"] in ("landsat-8", "landsat-9") and "lwir11" in s["assets"]
    ]
    if not scenes:
        raise SourceUnavailable("No Landsat scene matches the city's period, season and cloud limit")

    path, key = city.raw_dir / "lst.tif", cache_key(grid, [s["id"] for s in scenes], options)
    if not is_current(path, key):
        with rasterio.open(city.raw_dir / "landcover.tif") as dataset:
            landcover = dataset.read(1)
        water = share_of_coarse_pixel(landcover == WORLDCOVER_WATER)
        inside = ~geometry_mask(boundary.to_crs(grid.epsg).geometry, (grid.height, grid.width), grid.transform)
        land = inside & (water <= MAX_WATER_SHARE)

        log.info("Landsat: checking clouds in %d scenes", len(scenes))
        token = access_token(session, sources, collection)
        middle = COARSE // 2
        cover = landcover[middle::COARSE, middle::COARSE]

        def pass_celsius(positions: list[int]) -> np.ndarray:
            combined = np.full(land.shape, np.nan, dtype="float32")
            for n in positions:
                usable = clear[n] & np.isnan(combined)
                combined[usable] = landsat_celsius(scenes[n], token, grid, cover)[usable]
            return combined

        with ThreadPoolExecutor(WORKERS) as pool:
            clear = list(pool.map(lambda s: landsat_clear(s, token, grid), scenes))
            chosen = [
                positions
                for positions in group_passes(scenes)
                if np.any([clear[n] for n in positions], axis=0)[land].mean() >= options["min_clear_share"]
            ]
            if not chosen:
                raise SourceUnavailable("No Landsat pass is clear enough over the city")
            log.info("Landsat: reading the %d passes that are clear enough", len(chosen))
            stack = np.stack(list(pool.map(pass_celsius, chosen)))
        celsius = combine_temperatures(stack, land)
        celsius[water > MAX_WATER_SHARE] = np.nan
        tags = {"arbor_key": key, "period": period_label([scenes[n] for p in chosen for n in p]), "scenes": str(len(chosen))}
        grid.write(path, celsius.astype("float32"), float("nan"), tags)
    with rasterio.open(path) as dataset:
        tags = dataset.tags()
    return {
        "source": "USGS Landsat 8/9 Collection 2 Level 2",
        "url": "https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2",
        "license": "Public domain (USGS)",
        "capture_date": tags["period"],
        "spatial_resolution": "100 m thermal, resampled to 30 m",
        "note": f"Ground surface temperature, not air temperature. {tags['scenes']} dry-season mornings.",
    }


def share_of_coarse_pixel(mask: np.ndarray) -> np.ndarray:
    height, width = (size // COARSE for size in mask.shape)
    return mask.reshape(height, COARSE, width, COARSE).mean(axis=(1, 3))
