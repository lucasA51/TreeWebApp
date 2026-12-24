"""Unit tests for the transformations, and contract checks on the exported files."""

import gzip
import importlib
import io
import json
import re
import zipfile

import geopandas as gpd
import h3
import mapbox_vector_tile
import pandas as pd
import pytest
import shapely
from pmtiles.reader import MmapSource, Reader, all_tiles

import common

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


def test_block_faces_filters_the_city_and_keeps_suppressed_tracts_unknown():
    city = CONFIG["cities"][0]
    csv = f"CD_SETOR;V1;V2;V3\n{city.ibge_code}001;2;3;5\n{city.ibge_code}002;X;3;5\n9999999001;1;1;1\n"
    faces = fetch.read_block_faces(zipped({"f.csv": csv.encode("latin-1")}), city, ["V1", "V2"], "V3")
    assert faces["faces_with_trees"].iloc[0] == 5 and faces["faces_total"].iloc[0] == 10
    assert len(faces) == 2 and faces.iloc[1][["faces_with_trees", "faces_total"]].isna().all()


# --- Spatial join ---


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
    result = build.interpolate_tracts(grid, tracts, epsg, min_faces=3)["street_arborization_pct"]
    assert result[0] == 90.0  # not 50, the unweighted mean of 100% and 0%
    assert pd.isna(result[1])


@CITIES
def test_sample_data_is_deterministic_and_calibrated(city):
    boundary = gpd.GeoDataFrame(geometry=[shapely.Point(city.center).buffer(0.05)], crs=common.WGS84)
    first, second = (fetch.fixture_tracts(city, boundary, None) for _ in range(2))
    pd.testing.assert_frame_equal(pd.DataFrame(first), pd.DataFrame(second))
    mean = 100 * first["faces_with_trees"].sum() / first["faces_total"].sum()
    assert mean == pytest.approx(city.fixture["street_arborization_mean_pct"], abs=1.5)


# --- Exported files ---


def test_field_names_match_the_typescript_contract():
    source = (common.ETL_DIR.parent / "web/src/types/spatial.ts").read_text(encoding="utf-8")
    body = re.search(r"export interface H3CellMetrics \{(.*?)\n\}", source, re.S).group(1)
    assert re.findall(r"^\s*(\w+):", body, re.M) == [*common.IDENTITY_FIELDS, *common.METRIC_FIELDS]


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
    assert all(v is None or 0 <= v <= 100 for v in columns["street_arborization_pct"])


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
