"""Shared configuration, paths and constants for the ETL scripts."""

from __future__ import annotations

import argparse
import json
import logging
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

ETL_DIR = Path(__file__).resolve().parents[1]
CONFIG_PATH = ETL_DIR / "config" / "cities.yaml"
DATA_DIR = ETL_DIR / "data"
WEB_DATA_DIR = ETL_DIR.parent / "web" / "public" / "data"
WGS84 = 4326

# Mirrors H3CellMetrics in web/src/types/spatial.ts (enforced by etl/tests).
# Counts behind the metrics, kept in the pipeline to weight averages over several cells.
WEIGHT_FIELDS = ["population", "block_faces", "residents_surveyed", "residents_near_trees", "households", "income_sum"]
IDENTITY_FIELDS = ["h3_index", "resolution", "neighborhood_id", "neighborhood_name"]
INCOME_TIERS = 5
METRIC_FIELDS = [
    "tree_count_osm",
    "street_arborization_pct",
    "ndvi_mean",
    "canopy_cover_pct",
    "green_area_per_capita_m2",
    "lst_celsius",
    "uhi_anomaly_delta_t",
    "heat_index_celsius",
    "impervious_pct",
    "population_density",
    "income_tier",
    "priority_planting_score",
]
# Mirrors H3CellChange there in the same way.
CHANGE_FIELDS = ["green_change_pct", "heat_change_delta_t"]
GREEN_FIELDS = ["green_then_pct", "green_now_pct"]  # behind the change, and only published per neighborhood

log = logging.getLogger("arbor")


class SourceUnavailable(Exception):
    """A source could not be downloaded. Parsing errors are deliberately not wrapped in this."""


@dataclass(frozen=True)
class City:
    id: str
    name: str
    municipality: str
    uf: str
    ibge_code: str
    timezone: str
    epsg: int
    center: tuple[float, float]
    zoom: float
    bbox: tuple[float, float, float, float]
    imagery: dict[str, Any]
    fixture: dict[str, float]

    @property
    def raw_dir(self) -> Path:
        return DATA_DIR / "raw" / self.id

    @property
    def grid_dir(self) -> Path:
        return DATA_DIR / "grid" / self.id

    @property
    def web_dir(self) -> Path:
        return WEB_DATA_DIR / self.id


def load_config(path: Path = CONFIG_PATH) -> dict[str, Any]:
    config = yaml.safe_load(path.read_text(encoding="utf-8"))
    config["cities"] = [
        City(**{**c, "center": tuple(c["center"]), "bbox": tuple(c["bbox"])}) for c in config["cities"]
    ]
    ids = [c.id for c in config["cities"]]
    if len(set(ids)) != len(ids):
        raise ValueError(f"Duplicate city ids in {path}: {ids}")
    if config["default_city"] not in ids:
        raise ValueError(f"default_city {config['default_city']!r} is not one of {ids}")
    return config


def parse_args(description: str | None, **flags: str) -> argparse.Namespace:
    """Parse --city plus any boolean flags given as name=help."""
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--city", help="city id from cities.yaml (default: every city)")
    for name, help_text in flags.items():
        parser.add_argument(f"--{name.replace('_', '-')}", action="store_true", help=help_text)
    logging.basicConfig(level=logging.INFO, format="%(levelname)-7s %(message)s")
    return parser.parse_args()


def select_cities(config: dict[str, Any], city_id: str | None) -> list[City]:
    cities = [c for c in config["cities"] if city_id in (None, c.id)]
    if not cities:
        raise SystemExit(f"Unknown city {city_id!r}. Known: {[c.id for c in config['cities']]}")
    return cities


def fold(text: str) -> str:
    """Lowercase and strip accents, for tolerant matching."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch)).lower()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", fold(text)).strip("-")


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any, *, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    style = {"separators": (",", ":")} if compact else {"indent": 2}
    path.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, **style) + "\n", encoding="utf-8")
