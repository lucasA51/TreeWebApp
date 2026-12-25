"""Monthly climate history for one city, from Open-Meteo's archive of ECMWF reanalysis.

Reanalysis is a weather model corrected with observations. It has no gaps, but it describes an area
of several kilometers, not a street.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import requests

from common import City, SourceUnavailable, log

VARIABLES = {
    "temperature_2m": "temperature_c",
    "relative_humidity_2m": "humidity_pct",
    "wind_speed_10m": "wind_speed_ms",
    "precipitation": "rainfall_mm",
}
DECIMALS = 1


def fetch_hourly(session: requests.Session, city: City, url: str, years: dict[str, int]) -> pd.DataFrame:
    log.info("GET %s", url)
    lng, lat = city.center
    params = {
        "latitude": lat,
        "longitude": lng,
        "start_date": f"{years['first_year']}-01-01",
        "end_date": f"{years['last_year']}-12-31",
        "hourly": ",".join(VARIABLES),
        "wind_speed_unit": "ms",
        "timezone": city.timezone,
    }
    try:
        response = session.get(url, params=params, timeout=(10, 180))
        response.raise_for_status()
    except requests.RequestException as error:
        raise SourceUnavailable(f"{url}: {error}") from error
    hourly = pd.DataFrame(response.json()["hourly"])
    return hourly.set_index(pd.to_datetime(hourly.pop("time"))).rename(columns=VARIABLES).astype(float)


def heat_index_celsius(temperature_c: pd.Series, humidity_pct: pd.Series) -> pd.Series:
    """Heat index of the US National Weather Service: how hot the air feels in the shade.

    https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml
    """
    t, rh = temperature_c * 9 / 5 + 32, humidity_pct
    simple = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094)
    full = (
        -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 6.83783e-3 * t**2 - 5.481717e-2 * rh**2
        + 1.22874e-3 * t**2 * rh + 8.5282e-4 * t * rh**2 - 1.99e-6 * t**2 * rh**2
    )  # fmt: skip
    dry = (rh < 13) & t.between(80, 112)
    full = full - ((13 - rh) / 4 * np.sqrt((17 - (t - 95).abs()).clip(lower=0) / 17)).where(dry, 0)
    humid = (rh > 85) & t.between(80, 87)
    full = full + ((rh - 85) / 10 * (87 - t) / 5).where(humid, 0)
    fahrenheit = full.where((simple + t) / 2 >= 80, simple)
    return (fahrenheit - 32) * 5 / 9


def summarize(hourly: pd.DataFrame) -> dict[str, Any]:
    """Monthly values, and the average of each calendar month across the years.

    Maxima are the mean of the days' maxima: a typical afternoon of that month, not its record.
    """
    hourly = hourly.assign(heat_index=heat_index_celsius(hourly["temperature_c"], hourly["humidity_pct"]))
    days = hourly.resample("D")
    daily = pd.DataFrame(
        {
            "temperature_c": days["temperature_c"].mean(),
            "temperature_max_c": days["temperature_c"].max(),
            "heat_index_max_c": days["heat_index"].max(),
            "humidity_pct": days["humidity_pct"].mean(),
            "wind_speed_ms": days["wind_speed_ms"].mean(),
            "rainfall_mm": days["rainfall_mm"].sum(min_count=24),
        }
    )
    months = daily.resample("MS")
    monthly = months.mean()
    monthly["rainfall_mm"] = months["rainfall_mm"].sum(min_count=28)

    average = monthly.groupby(monthly.index.month).mean()
    # Rainy months get more than an even twelfth of the year's rain.
    rainy = average["rainfall_mm"] > average["rainfall_mm"].mean()

    def records(frame: pd.DataFrame) -> list[dict[str, float | None]]:
        rounded = frame.round(DECIMALS).astype(object)
        return rounded.where(rounded.notna(), None).to_dict("records")

    return {
        "monthly": [{"month": f"{m:%Y-%m}", **r} for m, r in zip(monthly.index, records(monthly))],
        "climatology": [
            {"month": int(m), "is_rainy": bool(rainy[m]), **r} for m, r in zip(average.index, records(average))
        ],
    }
