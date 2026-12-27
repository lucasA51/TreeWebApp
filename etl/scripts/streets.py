"""Street index for the search, from the addresses that IBGE listed for the Censo 2022 (CNEFE).

The register is in capitals without accents. OpenStreetMap's names lend it their spelling, word by word.
"""

from __future__ import annotations

import io
import math
import re
import zipfile
from collections import Counter
from collections.abc import Iterable
from typing import Any

import h3
import pandas as pd
import pyarrow as pa
import pyarrow.csv as pacsv

from common import fold

PROVENANCE = {
    "source": "IBGE, Censo 2022: Cadastro Nacional de Endereços para Fins Estatísticos",
    "url": "https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html",
    "license": "IBGE open data",
    "capture_date": "2022",
    "spatial_resolution": "Single addresses",
    "note": "Streets with addresses in the 2022 census. Streets without a name are left out.",
}
NAME_COLUMNS = ["NOM_TIPO_SEGLOGR", "NOM_TITULO_SEGLOGR", "NOM_SEGLOGR"]
PLACE_COLUMN = "DSC_LOCALIDADE"
PRECISION = 4  # decimals of a degree, about 11 m
LOCATED = [1, 2, 3, 4]  # NV_GEO_COORD, from the address itself to its block face. 5 and 6 are only an area
MIN_CELL_ADDRESSES = 2  # fewer in a cell, on a street with more elsewhere, are often misplaced
MAX_GAP_DEG = 0.02  # about 2 km. Namesakes in one neighborhood that are farther apart are different streets
UNNAMED = r"\bSEM (?:DENOMINACAO|NOME)\b"

SMALL_WORDS = {"de", "da", "do", "das", "dos", "e", "em", "na", "no", "nas", "nos", "ao"}
MAX_ABBREVIATION = 3  # letters. A longer word in capitals is only shouted
ROMAN = re.compile(r"(?=[IVX])X{0,3}(?:IX|IV|V?I{0,3})")
ORDINAL = re.compile(r"(\d+)([AO])")


def key(name: str) -> str:
    return " ".join(fold(name).replace("'", "").replace("’", "").split())


class Spelling:
    """How names that are known with their accents and capitals write them: whole names first, then word by word."""

    def __init__(self, names: Iterable[str]):
        whole: dict[str, Counter[str]] = {}
        words: dict[str, Counter[str]] = {}
        for name in names:
            if not name.isupper():
                whole.setdefault(key(name), Counter())[" ".join(name.split())] += 1
            for word in re.findall(r"[^\W\d_]+", name):
                if not word.isupper() or len(word) <= MAX_ABBREVIATION:
                    words.setdefault(fold(word), Counter())[word] += 1
        self.names = {k: self._usual(forms) for k, forms in whole.items()}
        self.words = {k: self._usual(forms) for k, forms in words.items()}

    @staticmethod
    def _usual(forms: Counter[str]) -> str:
        """The most common form. Of two equally common ones the first by alphabet, so that a rebuild gives the same file."""
        return min(forms, key=lambda form: (-forms[form], form))

    def readable(self, name: str) -> str:
        """RUA SAO JOAO -> Rua São João."""
        if known := self.names.get(key(name)):
            return known[0].upper() + known[1:]
        words = name.split()
        return " ".join(self._word(word, position, len(words)) for position, word in enumerate(words))

    def _word(self, word: str, position: int, count: int) -> str:
        # "2A TRAVESSA" is the second one, but "RUA 2A" is a number with a letter.
        if position == 0 and count > 1 and (ordinal := ORDINAL.fullmatch(word)):
            return ordinal[1] + {"A": "ª", "O": "º"}[ordinal[2]]
        # Between two names, "E" is the word for "and". In "RUA E 5" it is a letter.
        first_inside = 2 if len(word) == 1 else 1
        if first_inside <= position < count - 1 and word.lower() in SMALL_WORDS:
            return word.lower()
        if len(word) == 1 or any(ch.isdigit() for ch in word) or (position > 0 and ROMAN.fullmatch(word)):
            return word
        known = self.words.get(word.lower(), word.lower())
        return known if known.isupper() else known[0].upper() + known[1:]


def read_addresses(body: bytes) -> pd.DataFrame:
    """Count the addresses at each point of each street: columns name, place, lat, lng and addresses."""
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        (member,) = [name for name in archive.namelist() if name.lower().endswith(".csv")]
        with archive.open(member) as handle:
            text = [*NAME_COLUMNS, PLACE_COLUMN]
            table = pacsv.read_csv(
                handle,
                parse_options=pacsv.ParseOptions(delimiter=";"),
                convert_options=pacsv.ConvertOptions(
                    include_columns=[*text, "LATITUDE", "LONGITUDE", "NV_GEO_COORD"],
                    column_types={
                        **{column: pa.dictionary(pa.int32(), pa.string()) for column in text},
                        "LATITUDE": pa.float64(),
                        "LONGITUDE": pa.float64(),
                        "NV_GEO_COORD": pa.int8(),
                    },
                    strings_can_be_null=False,
                ),
            )
    rows = table.to_pandas()
    rows = rows[rows["NV_GEO_COORD"].isin(LOCATED) & rows["LATITUDE"].notna() & rows["LONGITUDE"].notna()]
    rows = rows.assign(lat=rows["LATITUDE"].round(PRECISION), lng=rows["LONGITUDE"].round(PRECISION))
    points = rows.groupby([*text, "lat", "lng"], observed=True).size().reset_index(name="addresses")
    kind, title, name = (points[column].astype(str) for column in NAME_COLUMNS)
    names = (kind + " " + title + " " + name).str.split().str.join(" ")
    places = points[PLACE_COLUMN].astype(str).str.split().str.join(" ")
    points = points[["lat", "lng", "addresses"]].assign(name=names, place=places)
    points = points[~points["name"].str.contains(UNNAMED) & (points["name"] != "")]
    return points.groupby(["name", "place", "lat", "lng"], as_index=False)["addresses"].sum()


def separate(cells: pd.DataFrame) -> list[int]:
    """Number the parts of one street: hexagons that a chain of short enough gaps connects."""
    spots = list(zip(cells["lng"], cells["lat"]))
    part = [-1] * len(spots)
    for start in range(len(spots)):
        if part[start] >= 0:
            continue
        part[start] = start
        reached = [start]
        while reached:
            x, y = spots[reached.pop()]
            for other, (ox, oy) in enumerate(spots):
                if part[other] < 0 and math.hypot(ox - x, oy - y) <= MAX_GAP_DEG:
                    part[other] = start
                    reached.append(other)
    return part


def index_streets(points: pd.DataFrame, resolution: int) -> pd.DataFrame:
    """One row for each hexagon of each street, with an address of the street in it.

    A street that runs through several neighborhoods is listed once in each. Streets with the most addresses come
    first, and so do the hexagons of each street.
    """
    points = points.assign(cell=[h3.latlng_to_cell(lat, lng, resolution) for lat, lng in zip(points["lat"], points["lng"])])
    # Census takers wrote the neighborhoods by hand: within a hexagon, a street belongs to the one most of them wrote.
    votes = points.groupby(["name", "cell", "place"], as_index=False)["addresses"].sum()
    votes = votes.sort_values(["addresses", "place"], ascending=[False, True]).drop_duplicates(["name", "cell"])
    points = points.drop(columns="place").merge(votes[["name", "cell", "place"]], on=["name", "cell"])

    # The middle one of the addresses in a hexagon, along whichever way the street is longer.
    spans = points.groupby(["name", "place", "cell"])[["lat", "lng"]].transform(lambda values: values.max() - values.min())
    along = points["lng"].where(spans["lng"] >= spans["lat"], points["lat"])
    points = points.assign(along=along).sort_values(["name", "place", "cell", "along", "lat", "lng"])
    groups = points.groupby(["name", "place", "cell"])["addresses"]
    middle = groups.cumsum() * 2 >= groups.transform("sum")
    cells = points[middle].drop_duplicates(["name", "place", "cell"]).drop(columns=["along", "addresses"])
    cells = cells.merge(groups.sum().reset_index(), on=["name", "place", "cell"])

    cells = cells.assign(part=0)
    sizes = cells.groupby(["name", "place"])["part"].transform("size")
    for _, street in cells[sizes > 1].groupby(["name", "place"]):
        cells.loc[street.index, "part"] = separate(street)
    street = cells.groupby(["name", "place", "part"])["addresses"]
    cells = cells.assign(total=street.transform("sum"), most=street.transform("max"))
    cells = cells[(cells["addresses"] >= MIN_CELL_ADDRESSES) | (cells["most"] < MIN_CELL_ADDRESSES)]
    order = ["total", "name", "place", "part", "addresses", "cell"]
    return cells.sort_values(order, ascending=[False, True, True, True, False, True], ignore_index=True)


def streets_payload(cells: pd.DataFrame, spelling: Spelling) -> dict[str, Any]:
    """Compact columns. Coordinates are whole steps of 10^-PRECISION degrees: a point, then the way to each next one."""
    names, places, points = [], [], []
    place_ids: dict[str, int] = {}
    for (name, place, _), street in cells.groupby(["name", "place", "part"], sort=False):
        names.append(spelling.readable(name))
        places.append(place_ids.setdefault(place, len(place_ids)))
        steps = [(round(lng * 10**PRECISION), round(lat * 10**PRECISION)) for lng, lat in zip(street["lng"], street["lat"])]
        previous = [(0, 0), *steps]
        points.append([d for (x, y), (px, py) in zip(steps, previous) for d in (x - px, y - py)])
    return {
        "precision": PRECISION,
        "places": [spelling.readable(place) for place in place_ids],
        "columns": {"name": names, "place": places, "points": points},
    }
