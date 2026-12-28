"""Unit tests for the transformations, and contract checks on the exported files."""

import dataclasses
import gzip
import importlib
import io
import json
import re
import zipfile

import geopandas as gpd
import h3
import mapbox_vector_tile
import numpy as np
import pandas as pd
import pytest
import requests
import shapely
from rasterio.transform import from_origin
from pmtiles.reader import MmapSource, Reader, all_tiles

import change
import climate
import common
import imagery
import streets

fetch = importlib.import_module("01_fetch_sources")
build = importlib.import_module("02_build_h3_grid")
export = importlib.import_module("03_export_tiles")

CONFIG = common.load_config()
CITIES = pytest.mark.parametrize("city", CONFIG["cities"], ids=lambda c: c.id)


def zipped(files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, body in files.items():
            archive.writestr(name, body)
    return buffer.getvalue()


# --- IBGE parsing (synthetic files in IBGE's layout) ---


def test_tree_variables_reads_the_ibge_wording():
    rows = [
        ("V05429", "[FACE COM RAMPA PARA CADEIRANTE - SALTADO]"),
        ("V05430", "[FACE COM ARBORIZAÇÃO - SEM ÁRVORES]"),
        ("V05431", "[FACE COM ARBORIZAÇÃO - DE 1 A 2 ÁRVORES]"),
        ("V05432", "[FACE COM ARBORIZAÇÃO - DE 3 A 4 ÁRVORES]"),
        ("V05433", "[FACE COM ARBORIZAÇÃO - 5 OU MAIS ÁRVORES]"),
        ("V05434", "[FACE COM ARBORIZAÇÃO - SALTADO]"),
    ]
    assert fetch.tree_variables(rows) == (["V05431", "V05432", "V05433"], "V05430")


def test_tree_variables_refuses_an_ambiguous_dictionary():
    with pytest.raises(ValueError):
        fetch.tree_variables([("V1", "Arborização - existe")])


def test_dictionary_uses_only_the_block_face_sheet():
    sheet = pd.DataFrame([["Variável", "Descrição"], ["V00001", "Arborização: não existe"]])
    book = io.BytesIO()
    with pd.ExcelWriter(book) as writer:
        sheet.to_excel(writer, sheet_name="Faces", header=False, index=False)
        sheet.replace("V00001", "V00002").to_excel(writer, sheet_name="Moradores", header=False, index=False)
    rows = fetch.read_dictionary(zipped({"dicionario.xlsx": book.getvalue()}))
    assert rows == [("V00001", "Arborização: não existe")]


RESIDENT_ROWS = [
    ("V05229", "[MORADORES][DOMICÍLIOS EM FACE COM RAMPA PARA CADEIRANTE - SALTADO]"),
    ("V05230", "[MORADORES][DOMICÍLIOS EM FACE COM ARBORIZAÇÃO - SEM ÁRVORES]"),
    ("V05231", "[MORADORES][DOMICÍLIOS EM FACE COM ARBORIZAÇÃO - DE 1 A 2 ÁRVORES]"),
    ("V05232", "[MORADORES][DOMICÍLIOS EM FACE COM ARBORIZAÇÃO - DE 3 A 4 ÁRVORES]"),
    ("V05233", "[MORADORES][DOMICÍLIOS EM FACE COM ARBORIZAÇÃO - 5 OU MAIS ÁRVORES]"),
    ("V05234", "[MORADORES][DOMICÍLIOS EM FACE COM ARBORIZAÇÃO - SALTADO]"),
]


def test_resident_variables_start_at_the_goals_number_of_trees():
    everyone = ["V05230", "V05231", "V05232", "V05233", "V05234"]
    assert fetch.resident_variables(RESIDENT_ROWS, 3) == (["V05232", "V05233"], everyone)
    with pytest.raises(ValueError):
        fetch.resident_variables(RESIDENT_ROWS, 4)  # the class of 3 to 4 trees cannot be split
    with pytest.raises(ValueError):
        fetch.resident_variables(RESIDENT_ROWS[:-1], 3)


def test_goal_progress_counts_residents_not_tracts():
    city = CONFIG["cities"][0]
    csv = f"CD_SETOR;NONE;FEW;MANY\n{city.ibge_code}001;90;0;10\n{city.ibge_code}002;0;0;900\n{city.ibge_code}003;X;X;X\n9999999001;0;1000;0\n"
    residents = fetch.read_residents(zipped({"m.csv": csv.encode("latin-1")}), ["MANY"], ["NONE", "FEW", "MANY"])
    assert fetch.goal_progress(residents, city) == {"city_pct": 91.0, "city_residents": 1000, "country_pct": 45.5}


def test_block_faces_filters_the_city_and_keeps_suppressed_tracts_unknown():
    city = CONFIG["cities"][0]
    csv = f"CD_SETOR;V1;V2;V3\n{city.ibge_code}001;2;3;5\n{city.ibge_code}002;X;3;5\n9999999001;1;1;1\n"
    faces = fetch.read_block_faces(zipped({"f.csv": csv.encode("latin-1")}), city, ["V1", "V2"], "V3")
    assert faces["faces_with_trees"].iloc[0] == 5 and faces["faces_total"].iloc[0] == 10
    assert len(faces) == 2 and faces.iloc[1][["faces_with_trees", "faces_total"]].isna().all()


def test_incomes_are_summed_and_suppressed_tracts_stay_unknown():
    city = CONFIG["cities"][0]
    csv = f"CD_SETOR;V06001;V06004\n{city.ibge_code}001;100;1500.5\n{city.ibge_code}002;X;X\n9999999001;1;1\n"
    incomes = fetch.read_incomes(zipped({"r.csv": csv.encode("latin-1")}), city)
    assert incomes["income_sum"].iloc[0] == 150_050 and len(incomes) == 2 and pd.isna(incomes["income_sum"].iloc[1])
    tracts = gpd.GeoDataFrame({"tract_id": [f"{city.ibge_code}001", "unlisted"]}, geometry=[shapely.Point(0, 0)] * 2, crs=4326)
    assert fetch.add_incomes(tracts, incomes)["households"].iloc[0] == 100
    assert fetch.add_incomes(tracts, None)["income_sum"].isna().all()
    with pytest.raises(ValueError):
        fetch.add_incomes(tracts.iloc[1:], incomes)


# --- Spatial join ---


def test_districts_name_tracts_only_where_the_census_names_no_neighborhood():
    def names(neighborhoods: list[str | None], districts: list[str]) -> list[str | None]:
        areas = fetch.census_areas(pd.DataFrame({"NM_BAIRRO": neighborhoods, "NM_DIST": districts}, dtype=object))
        return [None if pd.isna(name) else name for name in areas]

    assert names([None, "."], ["Lapa", "Moema"]) == ["Lapa", "Moema"]
    assert names(["Centro", "."], ["Lapa", "Moema"]) == ["Centro", None]
    assert names([None, None], ["São Luís", "São Luís"]) == [None, None]


def test_interpolation_is_weighted_by_faces_and_nulls_thin_cells():
    def square(x: float, y: float = 0, size: float = 1000) -> shapely.Polygon:
        return shapely.box(x, y, x + size, y + size)

    epsg = 31983
    grid = gpd.GeoDataFrame({"h3_index": ["a", "b"]}, geometry=[square(0, size=2000), square(5000)], crs=epsg)
    tracts = gpd.GeoDataFrame(
        {"faces_with_trees": [90.0, 0.0, 1.0], "faces_total": [90.0, 10.0, 1.0]},
        geometry=[square(0), square(1000), square(5000)],
        crs=epsg,
    )
    result = build.street_arborization(grid, tracts, epsg, min_faces=3)
    assert result["street_arborization_pct"][0] == 90.0  # not 50, the unweighted mean of 100% and 0%
    assert result["block_faces"][0] == 100.0
    assert result.loc[1].isna().all()


def test_population_is_conserved_when_shared_out_to_cells():
    epsg = 31983
    cells = [shapely.box(x, y, x + 500, y + 500) for x in range(0, 2000, 500) for y in (0, 500)]
    grid = gpd.GeoDataFrame({"h3_index": [str(i) for i in range(8)]}, geometry=cells, crs=epsg)
    tracts = gpd.GeoDataFrame({"population": [1000.0]}, geometry=[shapely.box(300, 100, 1700, 900)], crs=epsg)
    result = build.population(grid, tracts, gpd.GeoDataFrame(geometry=[shapely.box(0, 0, 2000, 1000)], crs=epsg), epsg)
    assert result["population"].sum() == pytest.approx(1000)
    assert (result["population_density"] * 0.25).sum() == pytest.approx(1000)


def test_cell_means_skip_water_and_null_cells_that_are_mostly_water():
    city = CONFIG["cities"][0]
    transform = from_origin(0, 40, 10, 10)
    grid = gpd.GeoDataFrame(geometry=[shapely.box(0, 0, 20, 40), shapely.box(20, 0, 40, 40)], crs=city.epsg)
    land = np.array([[True, True, False, False]] * 3 + [[True, False, True, False]])
    values = np.where(land, 10.0, 99.0)
    pixels = build.LandPixels(city, grid, min_land_share=0.2)
    assert pixels.cell_means(grid, {"v": values}, land, transform)["v"].tolist() == [10.0, pytest.approx(np.nan, nan_ok=True)]


def test_priority_needs_heat_people_and_missing_canopy():
    cells = pd.DataFrame(
        {
            "uhi_anomaly_delta_t": [4.0, -2.0, 4.0, 4.0, 2.0, None],
            "population_density": [1000.0, 1000.0, 0.0, 1000.0, 1000.0, 1000.0],
            "canopy_cover_pct": [0.0, 0.0, 0.0, 100.0, 50.0, 0.0],
        }
    )
    score = build.priority_score(cells)
    assert score[:5].tolist() == [100.0, 0.0, 0.0, 0.0, 25.0] and pd.isna(score[5])


def test_income_tiers_hold_equal_shares_of_residents_not_of_cells():
    cells = pd.DataFrame(
        {
            "h3_index": list("abcdefg"),
            "households": [10.0, 10.0, 20.0, 10.0, 10.0, 10.0, np.nan],
            "income_sum": [5e4, 1e4, 4e4, 3e4, 4e4, 1.1e4, np.nan],
            "population": [100.0, 50.0, 100.0, 100.0, 100.0, 50.0, 900.0],
        }
    )
    # c averages 2000 a household, although its sum is as high as that of e.
    assert build.income_tiers(cells).tolist() == [5, 1, 2, 3, 4, 1, pytest.approx(np.nan, nan_ok=True)]


def test_income_groups_average_over_residents():
    cells = pd.DataFrame(
        {
            "resolution": [8, 9, 9, 9],
            "income_tier": [1, 1, 1, None],
            "households": [1.0, 100.0, 300.0, 5.0],
            "income_sum": [9e9, 100_000.0, 600_000.0, 5.0],
            "population": [1.0, 300.0, 100.0, 5.0],
            "residents_surveyed": [1.0, 200.0, 200.0, 5.0],
            "residents_near_trees": [1.0, 20.0, 80.0, 5.0],
            "canopy_cover_pct": [99.0, 10.0, 50.0, 99.0],
            "uhi_anomaly_delta_t": [9.0, None, 2.0, 9.0],
        }
    )
    assert export.income_groups(cells) == [
        {"tier": 1, "income_brl": 1750, "residents": 400, "canopy_cover_pct": 20.0, "uhi_anomaly_delta_t": 2.0, "residents_near_trees_pct": 25.0}
    ]


def test_canopy_cooling_compares_within_neighborhoods():
    canopy = np.array([0.0, 20, 40, 60, 10, 30, 50, 90])
    built = np.array([90.0, 85, 50, 45, 80, 60, 55, 5])
    cells = pd.DataFrame(
        {
            "resolution": 9,
            "neighborhood_id": list("aaaabbbb"),
            "population_density": 5000.0,
            "canopy_cover_pct": canopy,
            "impervious_pct": built,
            # b is 8 degrees cooler for a reason of its own, which must not count as cooling by its trees.
            "uhi_anomaly_delta_t": 5 - 0.05 * canopy + 0.02 * built - 8 * np.repeat([0, 1], 4),
        }
    )
    others = cells.assign(population_density=[10.0, None] * 4, uhi_anomaly_delta_t=99.0 * canopy)
    coarse = cells.assign(resolution=8, uhi_anomaly_delta_t=99.0 * canopy)
    cooling = export.canopy_cooling(pd.concat([cells, others, coarse]), 1000)
    assert cooling["low"] == 0.5 and 0.6 < cooling["high"] < 0.75
    assert export.canopy_cooling(cells.assign(uhi_anomaly_delta_t=canopy), 1000) is None
    assert export.canopy_cooling(cells.assign(impervious_pct=None), 1000) is None


def test_neighborhood_rollups():
    cells = pd.DataFrame(
        {
            "h3_index": ["coarse", "a1", "a2", "a3", "b1"],
            "resolution": [8, 9, 9, 9, 9],
            "neighborhood_id": ["a", "a", "a", "a", "b"],
            "neighborhood_name": ["A", "A", "A", "A", "B"],
            "street_arborization_pct": [99.0, 80.0, 20.0, None, None],
            "block_faces": [9.0, 10.0, 30.0, None, None],
            "population": [1.0, 100.0, 50.4, 0.0, None],
            "residents_surveyed": [999.0, 100.0, 300.0, 0.0, 4.0],
            "residents_near_trees": [999.0, 70.0, 30.0, 0.0, 4.0],
            "canopy_cover_pct": [99.0, 10.0, 20.0, 60.0, None],
            "uhi_anomaly_delta_t": [9.0, 4.0, 5.0, None, None],
            "priority_planting_score": [99.0, 5.0, 40.0, 0.0, None],
            "green_then_pct": [99.0, 50.0, 40.0, 60.0, None],
            "green_change_pct": [99.0, -30.0, -10.0, 10.0, None],
            "heat_change_delta_t": [9.0, 3.0, 1.0, None, None],
        }
    )
    a, b = export.neighborhood_rollups(cells, target_pct=65)
    assert (a["cell_count"], a["population"], a["canopy_cover_pct"], a["uhi_anomaly_delta_t"]) == (3, 150, 30.0, 4.5)
    assert a["street_arborization_pct"] == 35.0  # 14 of 40 faces
    assert (a["residents_near_trees_pct"], a["tree_goal_gap_pct"]) == (25.0, 40.0)  # 100 of 400 residents
    assert (a["green_then_pct"], a["green_change_pct"], a["heat_change_delta_t"]) == (50.0, -10.0, 2.0)
    assert a["top_priority_cells"] == ["a2", "a1"]
    assert b["population"] is None and b["residents_near_trees_pct"] is None and b["top_priority_cells"] == []


# --- Satellite composites ---


def test_temperature_composite_ignores_which_days_a_pixel_was_seen():
    """Two scenes 10 degrees apart, each missing one pixel, must not print the gaps on the map."""
    pattern = np.array([[0.0, 1.0, 2.0, 3.0] * 25])
    cool, hot = 30 + pattern, 40 + pattern
    cool[0, 0] = hot[0, 99] = np.nan
    result = imagery.combine_temperatures(np.stack([cool, hot]), np.ones((1, 100), dtype=bool))
    assert np.allclose(result - result.mean(), pattern - pattern.mean(), atol=0.05)


def test_ndvi_built_in_strips_equals_the_median_of_whole_scenes(monkeypatch):
    grid = imagery.PixelGrid(31983, from_origin(500_000, 7_000_000, 10, 10), 7, 11)
    images = np.random.default_rng(1).random((3, 11, 7)).astype("float32")
    images[0, :4] = np.nan  # a scene that covers only the south
    images[:, 9, 2] = np.nan  # never seen

    def read_strip(scene: dict, _token: str, strip: imagery.PixelGrid) -> np.ndarray:
        top = round((grid.transform.f - strip.transform.f) / 10)
        return images[scene["n"], top : top + strip.height]

    monkeypatch.setattr(imagery, "sentinel_ndvi", read_strip)
    far_away = {"n": 0, "bbox": [10, 10, 11, 11]}
    assert not grid.overlaps(far_away)
    monkeypatch.setattr(imagery, "MAX_STACK_BYTES", 3 * 7 * 4 * 4)  # four rows at a time
    result = imagery.median_ndvi([{"n": n, "bbox": [-180, -90, 180, 90]} for n in range(3)], "", grid)
    np.testing.assert_array_equal(result, imagery.median_by_rows(images))
    assert np.isnan(result[9, 2]) and np.isfinite(result[0]).all()


class FakeCatalog:
    """Two pages of scenes, the second behind a link, as Planetary Computer sends them."""

    def post(self, _url, **request):
        def scene(name: str, date: str) -> dict:
            return {"id": name, "properties": {"datetime": date, "eo:cloud_cover": 1}}

        if request["json"].get("token") == "2":
            page = {"features": [scene("c", "2025-06-01")], "links": [{"rel": "previous", "href": "x", "body": {}}]}
        else:
            link = {"rel": "next", "href": "x", "body": {"token": "2"}}
            page = {"features": [scene("b", "2025-05-01"), scene("a", "2025-01-01")], "links": [link]}
        response = requests.Response()
        response.status_code, response._content = 200, json.dumps(page).encode()
        return response


def test_scene_search_reads_every_page():
    city = dataclasses.replace(CONFIG["cities"][0], imagery={"period": ["2025-01-01", "2025-12-31"], "months": [5, 6]})
    assert [s["id"] for s in imagery.search(FakeCatalog(), CONFIG["sources"], city, "any", 15)] == ["b", "c"]


def test_scenes_of_one_pass_are_grouped():
    def scene(platform: str, time: str) -> dict:
        return {"properties": {"platform": platform, "datetime": time}}

    north, other, south = scene("landsat-8", "2025-07-03T13:00:11Z"), scene("landsat-9", "2025-07-11T13:00:11Z"), scene("landsat-8", "2025-07-03T13:00:35Z")
    assert imagery.group_passes([north, other, south]) == [[0, 2], [1]]


# --- Change since the first period ---


def passes(*dates: str, clear: float = 0.9) -> list[change.Pass]:
    return [change.Pass([{"properties": {"datetime": f"{date}T13:00:00Z"}}], clear) for date in dates]


def test_each_image_is_compared_with_one_from_the_same_days_of_the_year():
    then = [*passes("2000-07-01", "2001-07-20"), *passes("2002-07-02", clear=0.6), *passes("2003-10-05")]
    now = [*passes("2024-07-04", "2025-07-23"), *passes("2025-07-05"), *passes("2025-08-06")]
    old, new = change.match_days(then, now, most=12)
    assert [p.date for p in old] == ["2000-07-01", "2001-07-20", "2002-07-02"]
    assert [p.date for p in new] == ["2024-07-04", "2025-07-23", "2025-07-05"]
    assert [len(side) for side in change.match_days(then, now, most=1)] == [1, 1]


def test_green_is_lost_or_gained_only_by_more_than_noise():
    then = np.array([0.8, 0.62, 0.3, 0.58, 0.8, 0.2, np.nan])
    now = np.array([0.3, 0.58, 0.8, 0.62, 0.7, 0.4, 0.8])
    kinds = {kind: np.flatnonzero(mask).tolist() for kind, mask in change.green_changes(then, now, green=0.6).items()}
    assert kinds == {"lost": [0], "gained": [2], "kept": [3, 4], "bare": [1, 5]}  # and nothing where one period is unseen


def test_warming_is_measured_from_land_that_stayed_wooded():
    reference = np.zeros((10, 10), dtype=bool)
    reference[:5] = True
    ground = np.where(reference, 0.0, 6.0)
    built = ground.copy()
    built[9, 9] += 4
    days = np.array([25.0, 30, 35])[:, None, None]
    result = change.warming(days + ground, days + 7 + built, reference)  # the later mornings are all 7 degrees hotter
    assert result[9, 9] == pytest.approx(4) and np.abs(result[:9]).max() == pytest.approx(0)
    with pytest.raises(common.SourceUnavailable):
        change.warming((days + ground)[:2], days + built, reference)


def test_land_since_measures_each_kind_of_land(monkeypatch):
    city = CONFIG["cities"][0]
    transform = from_origin(0, 60, 30, 30)
    then, now = np.array([[0.8, 0.8, 0.2, 0.9]] * 2), np.array([[0.2, 0.8, 0.2, 0.2]] * 2)
    rasters = {"ndvi_then.tif": then, "ndvi_now.tif": now, "lst_change.tif": np.array([[4.0, 0.0, 1.0, 9.0]] * 2)}
    cells = gpd.GeoDataFrame(geometry=[shapely.box(0, 0, 60, 60), shapely.box(60, 0, 90, 60)], crs=city.epsg)
    pixels = build.LandPixels(city, gpd.GeoDataFrame(geometry=[shapely.box(0, 0, 120, 60)], crs=city.epsg), min_land_share=0.2)
    monkeypatch.setattr(pixels, "load", lambda name: (rasters[name], transform))
    assert [(k["kind"], k["share_pct"], k["heat_change_delta_t"]) for k in pixels.land_since(cells, 0.6)] == [
        ("lost", 33.3, 4.0),
        ("gained", 0.0, None),
        ("kept", 33.3, 0.0),
        ("bare", 33.3, 1.0),
    ]
    changes = pixels.changes(cells, 0.6)
    assert changes["green_then_pct"].tolist() == [100, 0] and changes["green_change_pct"].tolist() == [-50, 0]
    assert changes["heat_change_delta_t"].tolist() == [2, 1]


def test_worldcover_tile_names():
    assert imagery.worldcover_tiles((-44.42, -2.83, -44.13, -2.46)) == ["S03W045"]
    assert imagery.worldcover_tiles((-49.4, -25.7, -49.1, -25.3)) == ["S27W051"]
    assert imagery.worldcover_tiles((-0.5, 2.5, 0.5, 3.5)) == ["N00W003", "N00E000", "N03W003", "N03E000"]


# --- Climate ---


def test_heat_index_matches_the_nws_table():
    """Rows of https://www.weather.gov/safety/heat-index, in °F: temperature, humidity, heat index."""
    for fahrenheit, humidity, expected in [(80, 40, 80), (90, 70, 105), (96, 50, 108), (100, 60, 129), (86, 90, 105)]:
        celsius = climate.heat_index_celsius(pd.Series([(fahrenheit - 32) * 5 / 9]), pd.Series([float(humidity)]))
        assert celsius[0] * 9 / 5 + 32 == pytest.approx(expected, abs=1.3)


def test_climate_summary_sums_rain_and_averages_daily_maxima():
    hours = pd.date_range("2023-01-01", "2024-12-31 23:00", freq="h")
    hourly = pd.DataFrame(
        {
            "temperature_c": np.where(hours.hour == 14, 30.0, 20.0),
            "humidity_pct": 50.0,
            "wind_speed_ms": 2.0,
            "rainfall_mm": np.where(hours.month <= 3, 0.5, 0.0),
        },
        index=hours,
    )
    result = climate.summarize(hourly)
    january = result["climatology"][0]
    assert len(result["monthly"]) == 24 and result["monthly"][0]["month"] == "2023-01"
    assert january["rainfall_mm"] == 31 * 24 * 0.5 and january["temperature_max_c"] == 30.0
    assert [m["month"] for m in result["climatology"] if m["is_rainy"]] == [1, 2, 3]


# --- OpenStreetMap trees ---


class FakeOverpass:
    def __init__(self, body: dict):
        self.body = body

    def post(self, *_args, **_kwargs):
        response = requests.Response()
        response.status_code, response._content = 200, json.dumps(self.body).encode()
        return response


def test_overpass_trees_are_parsed_and_partial_results_refused():
    city, sources = CONFIG["cities"][0], CONFIG["sources"]
    nodes = [{"type": "node", "id": i, "lat": -2.5, "lon": -44.2} for i in (2, 1)]
    assert fetch.fetch_overpass_trees(FakeOverpass({"elements": nodes}), city, sources)["id"].tolist() == ["n1", "n2"]
    with pytest.raises(common.SourceUnavailable):
        fetch.fetch_overpass_trees(FakeOverpass({"elements": nodes, "remark": "Query timed out"}), city, sources)


# --- Neighborhood names ---


def test_rural_cells_do_not_join_a_city_neighborhood():
    epsg = CONFIG["cities"][0].epsg

    def frame(rows: dict[str, tuple[float, float]], half: float) -> gpd.GeoDataFrame:
        shapes = [shapely.Point(x, y).buffer(half, cap_style="square") for x, y in rows.values()]
        return gpd.GeoDataFrame({"name": list(rows)}, geometry=shapes, crs=epsg)

    cells = frame({"city": (0, 0), "near": (2000, 0), "far": (9000, 0)}, 500)
    tracts = frame({"Centro": (0, 0)}, 900).rename(columns={"name": "neighborhood_name"})
    places = frame({"Vila do Centro": (800, 0), "Centro": (3000, 0), "Povoado": (9500, 0)}, 1)
    boundary = gpd.GeoDataFrame(geometry=[shapely.box(-1000, -1000, 10_000, 1000)], crs=epsg)
    names = build.name_neighborhoods(cells, tracts, places, boundary, epsg)
    assert names.tolist() == ["Centro", "Povoado", "Povoado"]


def test_border_cells_join_the_nearest_area_when_the_census_names_the_whole_city():
    epsg = 31983

    def squares(names: list[str], xs: list[float], half: float) -> gpd.GeoDataFrame:
        shapes = [shapely.Point(x, 0).buffer(half, cap_style="square") for x in xs]
        return gpd.GeoDataFrame({"name": names}, geometry=shapes, crs=epsg)

    tracts = squares(["West", "East"], [0, 2002], 1000).rename(columns={"name": "neighborhood_name"})
    boundary = gpd.GeoDataFrame(geometry=[shapely.box(-1000, -1000, 3002, 1000)], crs=epsg)
    in_the_gap = squares(["Village"], [1001], 0.5)
    cells = squares(["west", "east", "past the limit"], [0, 2000, 3100], 300)
    names = build.name_neighborhoods(cells, tracts, in_the_gap, boundary, epsg)
    assert names.tolist() == ["West", "East", "East"]


def test_small_ponds_wait_until_they_are_more_than_a_speck():
    squares = [shapely.box(0, 0, side, side) for side in (10, 160, 100_000)]  # meters at the equator
    water = gpd.GeoDataFrame(geometry=squares, crs=3857).to_crs(common.WGS84)
    assert export.water_min_zooms(water).tolist() == [export.BASEMAP_MAX_ZOOM, 10, 6]


# --- Sample data ---


ADDRESS_HEADER = "NOM_TIPO_SEGLOGR;NOM_TITULO_SEGLOGR;NOM_SEGLOGR;DSC_LOCALIDADE;LATITUDE;LONGITUDE;NV_GEO_COORD"


def test_addresses_are_counted_per_point_without_unnamed_or_unlocated_ones():
    rows = [
        "RUA;SAO;JOAO;CENTRO;-2.530011;-44.300049;1",
        "RUA;SAO;JOAO;CENTRO;-2.530012;-44.300012;2",
        "RUA;SAO;JOAO;CENTRO;-2.530012;-44.300012;6",  # located only to its census tract
        "RUA;;SEM DENOMINACAO 4;CENTRO;-2.53;-44.3;1",
    ]
    points = streets.read_addresses(zipped({"1.csv": "\n".join([ADDRESS_HEADER, *rows]).encode()}))
    assert points.to_dict("records") == [{"name": "RUA SAO JOAO", "place": "CENTRO", "lat": -2.53, "lng": -44.3, "addresses": 2}]


def test_street_names_get_their_accents_and_capitals_back():
    spelling = streets.Spelling(["Rua São João", "Avenida João Pessoa", "Ponta d'Areia", "RODOVIA JOAO", "BR-135", "Rua da Paz"])
    expected = {
        "TRAVESSA JOAO DA SILVA": "Travessa João da Silva",
        "PONTA DAREIA": "Ponta d'Areia",
        "RODOVIA BR 135": "Rodovia BR 135",
        "2A TRAVESSA SAO PEDRO II": "2ª Travessa São Pedro II",
        "RUA MARIZ E BARROS": "Rua Mariz e Barros",
        "RUA E 5": "Rua E 5",
        "RUA E": "Rua E",
        "RUA 2A": "Rua 2A",
    }
    assert {name: spelling.readable(name) for name in expected} == expected


def test_streets_are_split_by_neighborhood_and_by_distance():
    def at(name, place, lat, lng, addresses):
        return {"name": name, "place": place, "lat": lat, "lng": lng, "addresses": addresses}

    points = pd.DataFrame(
        [
            at("RUA A", "CENTRO", -2.53, -44.3, 9),
            at("RUA A", "CENTR0", -2.53, -44.3, 1),  # a typing error joins the neighborhood that most wrote there
            at("RUA A", "CENTRO", -2.53, -44.29, 3),  # the next hexagons of the same street
            at("RUA A", "CENTRO", -2.7, -44.3, 5),  # a namesake far away
            at("RUA A", "TURU", -2.5, -44.25, 20),
            at("RUA B", "TURU", -2.5, -44.25, 1),
        ]
    )
    payload = streets.streets_payload(streets.index_streets(points, 9), streets.Spelling([]))
    assert payload["places"] == ["Turu", "Centro"]
    assert payload["columns"] == {
        "name": ["Rua A", "Rua A", "Rua A", "Rua B"],
        "place": [0, 1, 1, 0],
        "points": [[-442500, -25000], [-443000, -25300, 100, 0], [-443000, -27000], [-442500, -25000]],
    }


@CITIES
def test_streets_file_is_consistent(city):
    exported = common.read_json(city.web_dir / f"{city.id}_streets.json")
    columns, step = exported["columns"], 10 ** -exported["precision"]
    assert len(columns["name"]) == len(columns["place"]) == len(columns["points"]) > 1000
    assert set(columns["place"]) == set(range(len(exported["places"])))
    west, south, east, north = city.bbox
    for points in columns["points"]:
        track = np.array(points).reshape(-1, 2).cumsum(axis=0) * step
        assert (track > [west - 0.1, south - 0.1]).all() and (track < [east + 0.1, north + 0.1]).all()
    # Nearly every address stands in a hexagon that the metrics know.
    metrics = common.read_json(city.web_dir / f"{city.id}_metrics.json")
    assert metrics["context_provenance"]["streets"] == exported["provenance"]
    known, finest = set(metrics["columns"]["h3_index"]), max(metrics["columns"]["resolution"])
    first = [h3.latlng_to_cell(p[1] * step, p[0] * step, finest) in known for p in columns["points"]]
    assert np.mean(first) > 0.99


@CITIES
def test_sample_data_is_deterministic_and_calibrated(city):
    boundary = gpd.GeoDataFrame(geometry=[shapely.Point(city.center).buffer(0.05)], crs=common.WGS84)
    first, second = (fetch.fixture_tracts(city, boundary, None) for _ in range(2))
    pd.testing.assert_frame_equal(pd.DataFrame(first), pd.DataFrame(second))
    mean = 100 * first["faces_with_trees"].sum() / first["faces_total"].sum()
    assert mean == pytest.approx(city.fixture["street_arborization_mean_pct"], abs=1.5)


def test_real_published_metrics_are_reported_as_lost(monkeypatch, tmp_path):
    city = CONFIG["cities"][0]
    monkeypatch.setattr(common, "WEB_DATA_DIR", tmp_path)
    published = {"a": {"is_fixture": False}, "b": {"is_fixture": False}, "c": {"is_fixture": True}, "d": {"is_fixture": False}}
    common.write_json(city.web_dir / f"{city.id}_metrics.json", {"provenance": published, "context_provenance": {"climate": {"is_fixture": False}}})
    assert fetch.lost_metrics(city, {"a": {"is_fixture": False}, "b": {"is_fixture": True}}) == ["b", "d", "climate"]


# --- Exported files ---


def test_field_names_match_the_typescript_contract():
    source = (common.ETL_DIR.parent / "web/src/types/spatial.ts").read_text(encoding="utf-8")

    def fields(interface: str) -> list[str]:
        body = re.search(rf"export interface {interface} \{{(.*?)\n\}}", source, re.S).group(1)
        return re.findall(r"^\s*(\w+):", body, re.M)

    assert fields("H3CellMetrics") == [*common.IDENTITY_FIELDS, *common.METRIC_FIELDS]
    assert fields("H3CellChange") == common.CHANGE_FIELDS


def test_no_city_is_hardcoded_outside_the_config():
    root = common.ETL_DIR.parent
    files = [*(root / "etl/scripts").glob("*.py"), *(root / "web/src").rglob("*.ts*")]
    needles = [n for c in CONFIG["cities"] for n in (c.id, c.municipality, c.ibge_code, str(c.center[0]))]
    assert [(f.name, n) for f in files for n in needles if n in f.read_text(encoding="utf-8")] == []


@CITIES
def test_metrics_file_is_consistent(city):
    path = city.web_dir / f"{city.id}_metrics.json"
    assert len(gzip.compress(path.read_bytes())) < export.METRICS_BUDGET_BYTES
    data = json.loads(path.read_text(encoding="utf-8"))
    columns = data["columns"]
    assert len({len(values) for values in columns.values()}) == 1
    assert len(set(columns["h3_index"])) == len(columns["h3_index"])
    assert all(h3.get_resolution(c) == r for c, r in zip(columns["h3_index"], columns["resolution"]))
    assert set(data["provenance"]) == set(data["available_metrics"])
    limits = {"street_arborization_pct": (0, 100), "canopy_cover_pct": (0, 100), "impervious_pct": (0, 100)}
    limits |= {"ndvi_mean": (-1, 1), "lst_celsius": (15, 70), "priority_planting_score": (0, 100)}
    limits |= {"green_change_pct": (-100, 100), "heat_change_delta_t": (-25, 25)}
    for metric, (low, high) in limits.items():
        assert all(v is None or low <= v <= high for v in columns.get(metric, []))


@CITIES
def test_income_groups_are_fifths_in_order(city):
    data = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))
    groups = data["income_groups"]
    assert [g["tier"] for g in groups] == [1, 2, 3, 4, 5] and set(data["columns"]["income_tier"]) == {None, 1, 2, 3, 4, 5}
    assert all(a["income_brl"] < b["income_brl"] for a, b in zip(groups, groups[1:]))
    residents = [g["residents"] for g in groups]
    assert min(residents) > 0.95 * max(residents)
    goal = json.loads((common.WEB_DATA_DIR / "cities.json").read_text(encoding="utf-8"))["tree_goal"]["cities"][city.id]
    assert np.average([g["residents_near_trees_pct"] for g in groups], weights=residents) == pytest.approx(goal["pct"], abs=1)


@CITIES
def test_canopy_cooling_matches_the_cells(city):
    data = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))
    cells = pd.DataFrame(data["columns"])
    assert data["canopy_cooling"] == export.canopy_cooling(cells, common.load_config()["bivariate_min_density"])
    assert 0 < data["canopy_cooling"]["low"] <= data["canopy_cooling"]["high"] < 2


@CITIES
def test_change_is_consistent(city):
    data = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))
    assert {k: v for k, v in data["tercile_breaks"].items() if k in common.CHANGE_FIELDS} == export.change_breaks(CONFIG, data["available_metrics"])
    land = {k["kind"]: k for k in data["land_since"]}
    assert set(land) == {"lost", "gained", "kept", "bare"}
    assert sum(k["share_pct"] for k in land.values()) == pytest.approx(100, abs=0.3)
    assert land["lost"]["heat_change_delta_t"] > land["kept"]["heat_change_delta_t"] > land["gained"]["heat_change_delta_t"]
    cells = pd.DataFrame(data["columns"])
    fine = cells[(cells["resolution"] == cells["resolution"].max()) & cells["green_change_pct"].notna()]
    populated = fine[fine["population_density"] >= CONFIG["bivariate_min_density"]]
    assert populated["green_change_pct"].mean() == pytest.approx(land["gained"]["share_pct"] - land["lost"]["share_pct"], abs=1)
    neighborhoods = json.loads((city.web_dir / f"{city.id}_neighborhoods.json").read_text(encoding="utf-8"))["neighborhoods"]
    means = fine.groupby("neighborhood_id")["green_change_pct"].mean()
    for n in neighborhoods:
        assert n["green_change_pct"] is None or n["green_change_pct"] == pytest.approx(means[n["id"]], abs=0.11)
        assert n["green_then_pct"] is None or -0.2 <= n["green_then_pct"] + n["green_change_pct"] <= 100.2


@CITIES
def test_neighborhoods_match_the_metrics(city):
    data = json.loads((city.web_dir / f"{city.id}_neighborhoods.json").read_text(encoding="utf-8"))
    columns = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))["columns"]
    finest = {c: n for c, n, r in zip(columns["h3_index"], columns["neighborhood_id"], columns["resolution"]) if r == data["resolution"]}
    assert {n["id"] for n in data["neighborhoods"]} == set(finest.values())
    assert sum(n["cell_count"] for n in data["neighborhoods"]) == len(finest)
    assert all(finest[cell] == n["id"] for n in data["neighborhoods"] for cell in n["top_priority_cells"])


@CITIES
def test_neighborhoods_add_up_to_the_citys_goal_progress(city):
    data = json.loads((city.web_dir / f"{city.id}_neighborhoods.json").read_text(encoding="utf-8"))
    goal = json.loads((common.WEB_DATA_DIR / "cities.json").read_text(encoding="utf-8"))["tree_goal"]
    assert {k: goal[k] for k in CONFIG["tree_goal"]} == CONFIG["tree_goal"]
    assert goal["cities"][city.id] == {"pct": data["tree_goal"]["city_pct"], "residents": data["tree_goal"]["city_residents"]}
    known = [n for n in data["neighborhoods"] if n["residents_near_trees_pct"] is not None and n["population"]]
    average = np.average([n["residents_near_trees_pct"] for n in known], weights=[n["population"] for n in known])
    assert average == pytest.approx(goal["cities"][city.id]["pct"], abs=1)


@CITIES
def test_climate_series_covers_every_month(city):
    data = json.loads((city.web_dir / f"{city.id}_climate_series.json").read_text(encoding="utf-8"))
    years = CONFIG["climate"]
    assert len(data["monthly"]) == 12 * (years["last_year"] - years["first_year"] + 1)
    assert [m["month"] for m in data["climatology"]] == list(range(1, 13))
    assert all(value is not None for m in data["monthly"] for value in m.values())


@CITIES
def test_every_tree_is_in_the_last_zoom_and_in_the_counts(city):
    path = city.web_dir / f"{city.id}_trees.pmtiles"
    if not path.exists():
        pytest.skip("no mapped trees")
    drawn = []
    with path.open("rb") as handle:
        for (zoom, x, y), body in all_tiles(MmapSource(handle)):
            if zoom != export.TREES_ZOOMS[1]:
                continue
            for tree in mapbox_vector_tile.decode(gzip.decompress(body), default_options={"y_coord_down": True})["trees"]["features"]:
                right, down = (value / 4096 for value in tree["geometry"]["coordinates"])
                if 1 in (right, down):
                    continue  # on the edge of two tiles, and drawn by both: the next tile has it at 0
                lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + down) / 2**zoom))))
                drawn.append((lat, (x + right) / 2**zoom * 360 - 180))
    columns = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))["columns"]
    for level in CONFIG["grid"]:
        counts = {c: n for c, n, r in zip(columns["h3_index"], columns["tree_count_osm"], columns["resolution"]) if r == level["resolution"]}
        # Hexagons that barely touch the municipality are left out, with their trees. The tiles round
        # positions, which can move a tree to the next hexagon.
        counted = sum(h3.latlng_to_cell(lat, lng, level["resolution"]) in counts for lat, lng in drawn)
        assert sum(counts.values()) == pytest.approx(counted, abs=2)


@CITIES
def test_every_metrics_cell_is_in_the_tiles_at_every_zoom(city):
    columns = json.loads((city.web_dir / f"{city.id}_metrics.json").read_text(encoding="utf-8"))["columns"]
    with (city.web_dir / f"{city.id}_h3.pmtiles").open("rb") as handle:
        seen: dict[tuple[int, str], set[str]] = {}
        for (zoom, _, _), body in all_tiles(MmapSource(handle)):
            for layer, content in mapbox_vector_tile.decode(gzip.decompress(body)).items():
                ids = {f["properties"]["h3_index"] for f in content["features"]}
                seen.setdefault((zoom, layer), set()).update(ids)
        assert Reader(MmapSource(handle)).header()["max_zoom"] == max(g["max_zoom"] for g in CONFIG["grid"])
    for level in CONFIG["grid"]:
        expected = {c for c, r in zip(columns["h3_index"], columns["resolution"]) if r == level["resolution"]}
        for zoom in range(level["min_zoom"], level["max_zoom"] + 1):
            assert seen[(zoom, f"h3_r{level['resolution']}")] == expected
