"""Step 1: download each city's sources into etl/data/raw/<city>/.

  boundary.parquet  municipal boundary     IBGE malhas -> Overture -> bbox rectangle
  tracts.parquet    block faces per tract  IBGE Censo 2022 -> deterministic sample data
                    population and income  IBGE Censo 2022
  tree_goal.json    residents near trees   IBGE Censo 2022, city and Brazil
  addresses.parquet addresses per street   IBGE Censo 2022 (streets.py)
  trees.parquet     mapped single trees    OpenStreetMap by Overpass -> by Overture
  places / roads / water / parks.parquet   Overture Maps (OpenStreetMap)
  climate.json      monthly climate         Open-Meteo archive (climate.py)
  ndvi / lst / landcover.tif               Sentinel-2, Landsat 8/9, ESA WorldCover (imagery.py)
  ndvi_then / ndvi_now / lst_change.tif    Landsat 5 to 9, since the 2000s (change.py)
  provenance.json   where each came from, and whether it is sample data

Only street trees have sample data. Any other source that is unavailable is left out, and its
metrics stay null.

Usage: python etl/scripts/01_fetch_sources.py [--city ID] [--offline]
"""

from __future__ import annotations

import io
import os
import re
import tempfile
import zipfile
from datetime import date
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import rasterio
import requests
import shapely
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

import change
import climate
import imagery
import streets
from common import CHANGE_FIELDS, WGS84, City, SourceUnavailable, fold, load_config, log, parse_args, read_json, select_cities, slugify, write_json

CONTEXT_PADDING_DEG = 0.4  # basemap context drawn around the city. The map stops here too: MARGIN_DEG in MapView.tsx
# Columns of IBGE's income table: household heads, and the mean monthly income of those with any.
HOUSEHOLD_HEADS, MEAN_INCOME = "V06001", "V06004"
INCOME_SOURCE = "IBGE, Censo 2022: Rendimento do Responsável pelo Domicílio"
INCOME_NOTE = "Average monthly income of household heads, in five groups with a fifth of the residents each."
FIXTURE_TRACT_RESOLUTION = 10
FIXTURE_FACE_LENGTH_M = 50  # a 100 m block has two faces
FIXTURE_ROAD_CLASSES = ["residential", "living_street", "tertiary"]
SETTLEMENT_SUBTYPES = ["macrohood", "neighborhood"]


def http_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(total=3, connect=1, backoff_factor=1, status_forcelist=[429, 500, 502, 503, 504])
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


def download(session: requests.Session, url: str) -> bytes:
    log.info("GET %s", url)
    try:
        response = session.get(url, timeout=(10, 180))
        response.raise_for_status()
    except requests.RequestException as error:
        raise SourceUnavailable(f"{url}: {error}") from error
    return response.content


# --- IBGE ---------------------------------------------------------------------


def fetch_ibge_boundary(session: requests.Session, city: City, sources: dict[str, str]) -> gpd.GeoDataFrame:
    body = download(session, sources["ibge_boundary"].format(ibge_code=city.ibge_code))
    return gpd.read_file(io.BytesIO(body)).set_crs(WGS84, allow_override=True)[["geometry"]]


def tree_variables(rows: list[tuple[str, str]]) -> tuple[list[str], str]:
    """Pick the street-tree variables from (code, description) dictionary rows.

    Returns the codes of faces that have trees and the one code of faces with none. Raises if the
    dictionary is ambiguous, so a change by IBGE cannot silently corrupt the percentages.
    """
    present: list[str] = []
    absent: list[str] = []
    for code, description in rows:
        text = fold(description)
        if "arvore" not in text and "arboriza" not in text:
            continue
        if "saltado" in text or "declara" in text:  # question skipped: outside the denominator
            continue
        (absent if re.search(r"\b(nao|sem|inexist\w*|nenhuma?)\b", text) else present).append(code)
    if len(absent) != 1 or not present or len(set(present + absent)) != len(present) + 1:
        raise ValueError(f"Unexpected tree variables in the IBGE dictionary: with={present}, without={absent}")
    return present, absent[0]


def resident_variables(rows: list[tuple[str, str]], min_trees: int) -> tuple[list[str], list[str]]:
    """Pick the variables that count residents by the trees on their side of the block.

    Returns the codes for at least `min_trees` trees, and the codes of everyone surveyed. IBGE's own
    percentages also count the few residents whose trees were not recorded ("saltado"), so these do.
    """
    enough: list[str] = []
    surveyed: list[str] = []
    fewest: list[int] = []
    for code, description in rows:
        _, found, answer = fold(description).partition("arborizacao - ")
        if not found:
            continue
        surveyed.append(code)
        if number := re.search(r"\d+", answer):
            fewest.append(int(number[0]))
            if fewest[-1] >= min_trees:
                enough.append(code)
    # Without a class that starts at min_trees, the classes cannot answer the question.
    if min_trees not in fewest or len(surveyed) != len(fewest) + 2 or len(set(surveyed)) != len(surveyed):
        raise ValueError(f"Unexpected tree variables for residents: {surveyed}, classes from {fewest}")
    return enough, surveyed


def read_dictionary(body: bytes, topic: str = "face") -> list[tuple[str, str]]:
    """Extract (V code, description) rows about one topic from IBGE's zipped .xlsx dictionaries."""
    rows: list[tuple[str, str]] = []
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        for name in archive.namelist():
            if not name.lower().endswith(".xlsx"):
                continue
            for sheet, frame in pd.read_excel(archive.open(name), sheet_name=None, header=None, dtype=str).items():
                if topic not in fold(f"{Path(name).name} {sheet}"):
                    continue
                for record in frame.fillna("").itertuples(index=False):
                    cells = [str(value).strip() for value in record]
                    code = next((c.upper() for c in cells if re.fullmatch(r"[Vv]\d{3,6}", c)), None)
                    if code:
                        rows.append((code, " ".join(c for c in cells if c.upper() != code)))
    return rows


def read_tract_counts(body: bytes, columns: list[str], prefix: str = "") -> pd.DataFrame:
    """Read the tracts whose code starts with `prefix` from a national table. IBGE's 'X', for suppressed, becomes null."""
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        name = next(n for n in archive.namelist() if n.lower().endswith(".csv"))
        chunks = []
        with archive.open(name) as handle:
            for chunk in pd.read_csv(handle, sep=";", dtype=str, encoding="latin-1", chunksize=100_000):
                chunk.columns = [c.strip().strip('"').upper() for c in chunk.columns]
                key = next(c for c in chunk.columns if "SETOR" in c)
                chunk = chunk.rename(columns={key: "CD_SETOR"})
                chunk = chunk.loc[chunk["CD_SETOR"].str.startswith(prefix), ["CD_SETOR", *columns]]
                chunks.append(chunk.assign(**{c: pd.to_numeric(chunk[c], errors="coerce") for c in columns}))
    return pd.concat(chunks, ignore_index=True)


def read_block_faces(body: bytes, city: City, present: list[str], absent: str) -> pd.DataFrame:
    counts = read_tract_counts(body, [*present, absent], city.ibge_code)
    # A tract with any suppressed count is unknown, not zero.
    with_trees = counts[present].sum(axis=1, skipna=False)
    return pd.DataFrame(
        {
            "tract_id": counts["CD_SETOR"],
            "faces_with_trees": with_trees,
            "faces_total": with_trees + counts[absent],
        }
    )


def read_residents(body: bytes, enough: list[str], surveyed: list[str]) -> pd.DataFrame:
    """Every tract of the country, with its residents surveyed and those of them near enough trees."""
    counts = read_tract_counts(body, surveyed)
    return pd.DataFrame(
        {
            "tract_id": counts["CD_SETOR"],
            "residents_surveyed": counts[surveyed].sum(axis=1, skipna=False),
            "residents_near_trees": counts[enough].sum(axis=1, skipna=False),
        }
    )


def goal_progress(residents: pd.DataFrame, city: City) -> dict[str, float]:
    """Share of residents near enough trees, in the city and in the country."""

    def share(tracts: pd.DataFrame) -> float:
        return round(100 * tracts["residents_near_trees"].sum() / tracts["residents_surveyed"].sum(), 1)

    in_city = residents[residents["tract_id"].str.startswith(city.ibge_code)]
    return {
        "city_pct": share(in_city),
        "city_residents": int(in_city["residents_surveyed"].sum()),
        "country_pct": share(residents),
    }


def read_incomes(body: bytes, city: City) -> pd.DataFrame:
    """Households of each tract, and the sum of their heads' monthly incomes in reais.

    IBGE's mean leaves out heads without an income, so the sum is a little too high where there are many.
    """
    counts = read_tract_counts(body, [HOUSEHOLD_HEADS, MEAN_INCOME], city.ibge_code)
    return pd.DataFrame(
        {
            "tract_id": counts["CD_SETOR"],
            "households": counts[HOUSEHOLD_HEADS],
            "income_sum": counts[HOUSEHOLD_HEADS] * counts[MEAN_INCOME],
        }
    )


def add_incomes(tracts: gpd.GeoDataFrame, incomes: pd.DataFrame | None) -> gpd.GeoDataFrame:
    if incomes is None:
        return tracts.assign(households=np.nan, income_sum=np.nan)
    merged = tracts.merge(incomes, on="tract_id", how="left", validate="one_to_one")
    if merged["income_sum"].notna().sum() == 0:
        raise ValueError("IBGE tract geometries and income table share no tract codes")
    return merged


def census_areas(tracts: pd.DataFrame) -> pd.Series:
    """Neighborhood of each tract, or its district in a city where IBGE names no neighborhood.

    A city that is a single district, as most are, gets no names from it.
    """
    neighborhoods = tracts["NM_BAIRRO"].replace(".", None)  # "." means none
    if neighborhoods.isna().all() and tracts["NM_DIST"].nunique() > 1:
        return tracts["NM_DIST"]
    return neighborhoods


def fetch_ibge_tracts(
    session: requests.Session, city: City, sources: dict[str, str], min_trees: int
) -> tuple[gpd.GeoDataFrame, dict[str, float]]:
    """The city's tracts, and its progress toward the national tree goal."""
    dictionary = download(session, sources["ibge_street_dictionary"])
    present, absent = tree_variables(read_dictionary(dictionary))
    log.info("IBGE tree variables: with=%s without=%s", present, absent)
    faces = read_block_faces(download(session, sources["ibge_block_faces"]), city, present, absent)
    enough, surveyed = resident_variables(read_dictionary(dictionary, "pessoas"), min_trees)
    log.info("IBGE resident variables: near trees=%s of %s", enough, surveyed)
    residents = read_residents(download(session, sources["ibge_residents"]), enough, surveyed)

    with tempfile.NamedTemporaryFile(suffix=".gpkg") as handle:
        handle.write(download(session, sources["ibge_tracts"].format(uf=city.uf)))
        handle.flush()
        tracts = gpd.read_file(handle.name)
    tracts = tracts.rename(columns={c: c.upper() for c in tracts.columns if c != tracts.geometry.name})
    tracts = tracts[tracts["CD_SETOR"].str.startswith(city.ibge_code)].to_crs(WGS84)
    if tracts.empty or faces.empty:
        raise ValueError(f"No IBGE tracts found for {city.ibge_code}")
    # IBGE stores each detached part of a tract as its own row.
    tracts = tracts.dissolve(by="CD_SETOR", as_index=False)
    tracts["population"] = pd.to_numeric(tracts["V0001"], errors="coerce")
    merged = tracts.merge(faces, left_on="CD_SETOR", right_on="tract_id", how="left", validate="one_to_one")
    merged = merged.drop(columns="tract_id").merge(
        residents, left_on="CD_SETOR", right_on="tract_id", how="left", validate="one_to_one"
    )
    if merged["faces_total"].notna().sum() == 0:
        raise ValueError("IBGE tract geometries and block-face table share no tract codes")
    merged["neighborhood_name"] = census_areas(merged)
    merged["tract_id"] = merged["CD_SETOR"]
    columns = ["faces_with_trees", "faces_total", "population", "residents_surveyed", "residents_near_trees"]
    return merged[["tract_id", *columns, "neighborhood_name", "geometry"]], goal_progress(residents, city)


# --- OpenStreetMap trees --------------------------------------------------------------


def fetch_overpass_trees(session: requests.Session, city: City, sources: dict[str, str]) -> gpd.GeoDataFrame:
    west, south, east, north = city.bbox
    query = f'[out:json][timeout:90];node["natural"="tree"]({south},{west},{north},{east});out skel;'
    log.info("POST %s", sources["overpass"])
    try:
        response = session.post(sources["overpass"], data={"data": query}, timeout=(10, 120))
        response.raise_for_status()
    except requests.RequestException as error:
        raise SourceUnavailable(f"{sources['overpass']}: {error}") from error
    body = response.json()
    if "remark" in body:  # Overpass reports its own time-outs with status 200 and partial results
        raise SourceUnavailable(f"Overpass: {body['remark']}")
    nodes = sorted(body["elements"], key=lambda n: n["id"])
    points = gpd.points_from_xy([n["lon"] for n in nodes], [n["lat"] for n in nodes])
    return gpd.GeoDataFrame({"id": [f"n{n['id']}" for n in nodes]}, geometry=points, crs=WGS84)


# --- Overture Maps (OpenStreetMap-derived, on public S3) -------------------------


class Overture:
    def __init__(self, session: requests.Session, city: City, sources: dict[str, str]):
        self.bucket = sources["overture_bucket"]
        west, south, east, north = city.bbox
        pad = CONTEXT_PADDING_DEG
        self.bbox = (west - pad, south - pad, east + pad, north + pad)
        self.release = sources["overture_release"]
        if self.release == "latest":
            self.release = self._latest_release(session)
        self.filesystem = pafs.S3FileSystem(
            anonymous=True,
            region=sources["overture_region"],
            proxy_options=os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy"),
            tls_ca_file_path=os.environ.get("AWS_CA_BUNDLE") or os.environ.get("SSL_CERT_FILE"),
        )

    def _latest_release(self, session: requests.Session) -> str:
        listing = download(session, f"https://{self.bucket}.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/")
        prefixes = [e.text or "" for e in ElementTree.fromstring(listing).iter() if e.tag.endswith("}Prefix")]
        return max(p.split("/")[1] for p in prefixes if re.match(r"release/\d", p))

    def read(self, theme: str, kind: str, subtypes: list[str] | None = None) -> gpd.GeoDataFrame:
        log.info("Overture %s: %s/%s", self.release, theme, kind)
        west, south, east, north = self.bbox
        where = (
            (pc.field("bbox", "xmin") < east)
            & (pc.field("bbox", "xmax") > west)
            & (pc.field("bbox", "ymin") < north)
            & (pc.field("bbox", "ymax") > south)
        )
        if subtypes:
            where &= pc.field("subtype").isin(subtypes)
        try:
            table = ds.dataset(
                f"{self.bucket}/release/{self.release}/theme={theme}/type={kind}/",
                filesystem=self.filesystem,
                format="parquet",
            ).to_table(
                columns={
                    "id": pc.field("id"),
                    "subtype": pc.field("subtype"),
                    "class": pc.field("class"),
                    "name": pc.field("names", "primary"),
                    "geometry": pc.field("geometry"),
                },
                filter=where,
            )
        except OSError as error:
            raise SourceUnavailable(f"Overture {theme}/{kind}: {error}") from error
        frame = table.to_pandas()
        geometry = shapely.from_wkb(frame.pop("geometry").to_numpy())
        # Sorting makes the outputs independent of the order S3 returns files in.
        return gpd.GeoDataFrame(frame, geometry=geometry, crs=WGS84).sort_values("id", ignore_index=True)

    def boundary(self, city: City) -> gpd.GeoDataFrame:
        areas = self.read("divisions", "division_area", ["locality", "county", "localadmin"])
        matches = areas[areas["name"].map(lambda n: fold(n or "")) == fold(city.municipality)]
        matches = matches[matches.intersects(shapely.Point(city.center).buffer(0.05))]
        if matches.empty:
            raise SourceUnavailable(f"Overture has no boundary for {city.municipality!r}")
        return gpd.GeoDataFrame(geometry=[matches.union_all()], crs=WGS84)

    def trees(self) -> gpd.GeoDataFrame:
        trees = self.read("base", "land", ["tree"])
        return trees.loc[trees.geom_type == "Point", ["id", "geometry"]].reset_index(drop=True)

    def clipped(self, theme: str, kind: str, subtypes: list[str] | None = None) -> gpd.GeoDataFrame:
        frame = self.read(theme, kind, subtypes)
        frame.geometry = shapely.make_valid(frame.geometry.to_numpy())
        return frame.clip(shapely.box(*self.bbox), sort=True).reset_index(drop=True)


# --- Sample data ------------------------------------------------------------------


def fixture_tracts(city: City, boundary: gpd.GeoDataFrame, roads: gpd.GeoDataFrame | None) -> gpd.GeoDataFrame:
    """Deterministic stand-in for the census table, seeded by the IBGE code.

    Tracts are small H3 cells that contain streets, with block faces proportional to street length.
    The percentage of faces with trees is smooth random noise shifted to the configured city mean:
    it has the shape of real data, but says nothing about any actual neighborhood.
    """
    rng = np.random.default_rng(int(city.ibge_code))
    polygon = boundary.union_all()
    inside = set(h3.geo_to_cells(polygon, FIXTURE_TRACT_RESOLUTION))

    if roads is not None and not roads.empty:
        streets = roads[roads["class"].isin(FIXTURE_ROAD_CLASSES)].to_crs(city.epsg)
        lines = streets.geometry.explode(ignore_index=True)
        step = 10.0
        points = np.concatenate([shapely.line_interpolate_point(g, np.arange(step / 2, g.length, step)) for g in lines])
        located = gpd.GeoSeries(points, crs=city.epsg).to_crs(WGS84)
        cells = pd.Series([h3.latlng_to_cell(y, x, FIXTURE_TRACT_RESOLUTION) for x, y in zip(located.x, located.y)])
        street_length = cells.value_counts().sort_index() * step
        street_length = street_length[street_length.index.isin(inside)]
        faces = np.maximum(1, np.rint(street_length / FIXTURE_FACE_LENGTH_M)).astype(int)
    else:
        faces = pd.Series(10, index=sorted(inside))

    lat, lng = np.array([h3.cell_to_latlng(c) for c in faces.index]).T
    west, south, east, north = city.bbox
    bumps = rng.uniform([west, south, -1.6, 0.012], [east, north, 1.6, 0.045], size=(45, 4))
    noise = sum(w * np.exp(-((lng - x) ** 2 + (lat - y) ** 2) / (2 * s**2)) for x, y, w, s in bumps)
    noise = noise + rng.normal(0, 0.45, len(faces))

    # Bisect the logistic intercept so the face-weighted mean equals the configured value.
    target = city.fixture["street_arborization_mean_pct"] / 100
    low, high = -15.0, 15.0
    for _ in range(60):
        middle = (low + high) / 2
        mean = np.average(1 / (1 + np.exp(-(noise + middle))), weights=faces)
        low, high = (middle, high) if mean < target else (low, middle)
    probability = 1 / (1 + np.exp(-(noise + low)))

    return gpd.GeoDataFrame(
        {
            "tract_id": [f"SAMPLE-{c}" for c in faces.index],
            "faces_with_trees": rng.binomial(faces.to_numpy(), probability).astype(float),
            "faces_total": faces.to_numpy().astype(float),
            "population": np.nan,
            "residents_surveyed": np.nan,
            "residents_near_trees": np.nan,
            "neighborhood_name": pd.Series([None] * len(faces), dtype=object),
        },
        geometry=[shapely.Polygon([(x, y) for y, x in h3.cell_to_boundary(c)]) for c in faces.index],
        crs=WGS84,
    )


# --- Orchestration ------------------------------------------------------------------


def lost_metrics(city: City, provenance: dict[str, dict[str, Any]]) -> list[str]:
    """Metrics that are published with real data now, but would be missing or sample data."""
    path = city.web_dir / f"{city.id}_metrics.json"
    if not path.exists():
        return []
    exported = read_json(path)
    published = dict(exported["provenance"])
    published |= {name: source for name, source in exported["context_provenance"].items() if name in ("climate", "streets")}
    return [
        metric
        for metric, source in published.items()
        if not source["is_fixture"] and provenance.get(metric, {"is_fixture": True})["is_fixture"]
    ]


def fetch_city(city: City, config: dict[str, Any], offline: bool) -> None:
    sources = config["sources"]
    session = http_session()
    provenance: dict[str, dict[str, Any]] = {}
    layers: dict[str, gpd.GeoDataFrame] = {}

    def attempt(label: str, loader):
        if offline:
            return None
        try:
            return loader()
        except SourceUnavailable as error:
            log.warning("%s unavailable: %s", label, error)
            return None

    def record(names: list[str], base: dict[str, Any], /, **changes: Any) -> None:
        defaults = {"url": None, "license": None, "capture_date": None, "is_fixture": False}
        entry = {**defaults, **base, **changes, "retrieved_at": date.today().isoformat()}
        provenance.update({name: entry for name in names})

    # OpenStreetMap context
    overture = attempt("Overture Maps", lambda: Overture(session, city, sources))
    osm = {
        "source": "OpenStreetMap contributors, by Overture Maps",
        "url": "https://overturemaps.org",
        "license": "ODbL 1.0",
        "capture_date": overture.release[:10] if overture else None,
    }
    if overture:
        for name, args in {
            "places": ("divisions", "division", SETTLEMENT_SUBTYPES),
            "roads": ("transportation", "segment", ["road"]),
            "water": ("base", "water", None),
            "parks": ("base", "land_use", ["park", "protected"]),
        }.items():
            layer = attempt(f"Overture {name}", lambda args=args: overture.clipped(*args))
            if layer is not None:
                layers[name] = layer
                record([name], osm)

    tree_note = {
        "spatial_resolution": "Individual trees",
        "note": "Only trees that volunteers have mapped. Most of the city's trees are missing.",
    }
    trees = attempt("Overpass", lambda: fetch_overpass_trees(session, city, sources))
    if trees is not None:
        overpass = {"source": "OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright"}
        record(["tree_count_osm"], {**osm, **overpass, **tree_note}, capture_date=date.today().isoformat())
    elif overture and (trees := attempt("Overture trees", overture.trees)) is not None:
        record(["tree_count_osm"], {**osm, **tree_note})
    if trees is not None:
        layers["trees"] = trees

    # Municipal boundary
    boundary = attempt("IBGE boundary", lambda: fetch_ibge_boundary(session, city, sources))
    if boundary is not None:
        source = {"source": "IBGE, Malha Municipal", "url": "https://servicodados.ibge.gov.br/api/docs/malhas"}
        record(["boundary"], source, license="IBGE open data")
    elif overture and (boundary := attempt("Overture boundary", lambda: overture.boundary(city))) is not None:
        record(["boundary"], osm)
    else:
        boundary = gpd.GeoDataFrame(geometry=[shapely.box(*city.bbox)], crs=WGS84)
        record(["boundary"], {"source": "Sample data: bounding box, not the municipal boundary"}, is_fixture=True)
    layers["boundary"] = boundary

    # Census
    census_url = "https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-demografico-2022.html"
    min_trees = config["tree_goal"]["min_trees"]
    census_data = attempt("IBGE Censo 2022", lambda: fetch_ibge_tracts(session, city, sources, min_trees))
    progress = None
    if census_data is not None:
        tracts, progress = census_data
        census = {
            "url": census_url,
            "license": "IBGE open data",
            "capture_date": "2022",
            "spatial_resolution": "Census tract, area-weighted to H3",
        }
        surroundings = "IBGE, Censo 2022: Características Urbanísticas do Entorno dos Domicílios"
        record(["street_arborization_pct"], census, source=surroundings, note="Share of block faces with at least one tree.")
        record(
            ["tree_goal"],
            census,
            source=f"{surroundings} (moradores)",
            note=f"Share of residents with {min_trees} or more trees on their side of the block.",
        )
        record(["population_density"], census, source="IBGE, Censo 2022: Agregados por Setores Censitários")
        incomes = attempt("IBGE income", lambda: read_incomes(download(session, sources["ibge_income"]), city))
        tracts = add_incomes(tracts, incomes)
        if incomes is not None:
            record(["income_tier"], census, source=INCOME_SOURCE, note=INCOME_NOTE)
    else:
        tracts = add_incomes(fixture_tracts(city, boundary, layers.get("roads")), None)
        record(
            ["street_arborization_pct"],
            {"source": "Sample data (not real measurements)", "url": census_url},
            is_fixture=True,
            spatial_resolution="Synthetic, on H3 cells",
            note="IBGE could not be reached. Values are generated and calibrated only to the city-wide mean.",
        )
    layers["tracts"] = tracts

    url = sources["ibge_addresses"].format(
        state=f"{city.ibge_code[:2]}_{city.uf}", ibge_code=city.ibge_code, name=slugify(city.municipality).replace("-", "_").upper()
    )
    addresses = attempt("IBGE addresses", lambda: streets.read_addresses(download(session, url)))
    if addresses is not None:
        record(["streets"], streets.PROVENANCE)

    # Satellite composites. Temperature needs the land cover's water mask.
    city.raw_dir.mkdir(parents=True, exist_ok=True)
    options = config["imagery"] | {"change": config["change"]}
    grid = imagery.PixelGrid.around(boundary, city.epsg)
    with rasterio.Env(**imagery.GDAL_OPTIONS):
        landcover = attempt("ESA WorldCover", lambda: imagery.fetch_landcover(city, grid, sources))
        if landcover:
            record(["impervious_pct"], landcover)
            ndvi = attempt("Sentinel-2", lambda: imagery.fetch_ndvi(session, city, grid, sources, options["sentinel2"]))
            if ndvi:
                threshold = options["canopy_ndvi_threshold"]
                record(["ndvi_mean"], ndvi)
                record(["canopy_cover_pct"], ndvi, note=f"Share of land with NDVI of {threshold} or more. {ndvi['note']}")
            lst = attempt(
                "Landsat", lambda: imagery.fetch_lst(session, city, boundary, grid, sources, options["landsat"])
            )
            if lst:
                record(["lst_celsius", "uhi_anomaly_delta_t"], lst)
            changes = attempt(
                "Landsat since the 2000s",
                lambda: change.fetch_change(session, city, boundary, grid, sources, options["change"], options["canopy_ndvi_threshold"]),
            )
            if changes:
                record(CHANGE_FIELDS, changes)

    years = config["climate"]
    hourly = attempt("Open-Meteo", lambda: climate.fetch_hourly(session, city, sources["climate_archive"], years))
    if hourly is not None:
        record(
            ["climate"],
            {"source": "Open-Meteo archive, ECMWF reanalysis", "url": "https://open-meteo.com/en/docs/historical-weather-api"},
            license="CC BY 4.0",
            capture_date=f"{years['first_year']} to {years['last_year']}",
            spatial_resolution="One point, model grid of about 9 km",
            note="Averages of a weather model corrected with observations, not a street thermometer.",
        )

    inputs = ["uhi_anomaly_delta_t", "population_density", "canopy_cover_pct"]
    if all(name in provenance for name in inputs):
        record(
            ["priority_planting_score"],
            {"source": "Calculated from Landsat, IBGE and Sentinel-2"},
            spatial_resolution="H3 cell",
            note="Heat above the city mean x population density x land without canopy. 100 is the highest cell.",
        )

    if not offline and (lost := lost_metrics(city, provenance)):
        raise SystemExit(
            f"{city.id}: no real data for {', '.join(lost)}, which is already published, so nothing was changed. "
            "Try again later, or pass --offline to rebuild from sample data."
        )

    rasters = {"ndvi.tif": "ndvi_mean", "lst.tif": "lst_celsius", "landcover.tif": "impervious_pct"}
    rasters |= {f"{name}.tif": CHANGE_FIELDS[0] for name in change.RASTERS}
    for name, metric in rasters.items():
        if metric not in provenance:
            (city.raw_dir / name).unlink(missing_ok=True)
    for stale in city.raw_dir.glob("*.parquet"):
        stale.unlink()
    for stale in ("climate.json", "tree_goal.json"):
        (city.raw_dir / stale).unlink(missing_ok=True)
    if addresses is not None:
        addresses.to_parquet(city.raw_dir / "addresses.parquet")
    if progress is not None:
        write_json(city.raw_dir / "tree_goal.json", progress)
    if hourly is not None:
        write_json(city.raw_dir / "climate.json", climate.summarize(hourly))
    for name, layer in layers.items():
        layer.to_parquet(city.raw_dir / f"{name}.parquet")
        log.info("%s: %d features", name, len(layer))
    write_json(city.raw_dir / "provenance.json", provenance)
    if provenance["street_arborization_pct"]["is_fixture"]:
        log.warning("%s: street_arborization_pct is SAMPLE DATA", city.name)


def main() -> None:
    args = parse_args(__doc__, offline="skip every download and build from sample data only")
    config = load_config()
    for city in select_cities(config, args.city):
        log.info("== %s ==", city.name)
        fetch_city(city, config, args.offline)


if __name__ == "__main__":
    main()
