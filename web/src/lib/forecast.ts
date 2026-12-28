import type { Point } from "@/lib/geometry";

/** How hot a day feels in the hour when it feels hottest, in °C. */
export interface ForecastDay {
  date: string; // "2026-01-31", in the city's own time
  hour: number; // 0 to 23
  sun: number; // in the open
  shade: number; // under trees, in the same hour
}

/** Open-Meteo's answer, with one entry per hour in each list. */
export interface ForecastFile {
  hourly: {
    time: string[]; // "2026-01-31T14:00"
    apparent_temperature: (number | null)[];
    shortwave_radiation: (number | null)[]; // W/m²
    wind_speed_10m: (number | null)[]; // m/s
  };
}

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DAYS = 7;
const MAX_AGE_MS = 60 * 60 * 1000; // the forecast itself changes every few hours

/** Tree crowns measured in the state of São Paulo held back 76% to 89% of the sun. */
const SHADE_TRANSMITS = 0.2;

/**
 * The part of Open-Meteo's `apparent_temperature` that the sun adds, in °C. It is the radiation term of Steadman's
 * formula with Open-Meteo's own numbers (`apparentTemperature` in its Meteorology.swift).
 */
export function sunEffect(radiation: number, wind: number): number {
  const absorbed = Math.max(0, 0.1 * (radiation - 550));
  return (0.7 * absorbed) / (0.75 * wind + 10);
}

/** The hour that feels hottest in the open, for each day that has one. */
export function decodeForecast({ hourly }: ForecastFile): ForecastDay[] {
  const days = new Map<string, ForecastDay>();
  hourly.time.forEach((time, index) => {
    const [sun, radiation, wind] = [hourly.apparent_temperature[index], hourly.shortwave_radiation[index], hourly.wind_speed_10m[index]];
    if (sun == null || radiation == null || wind == null) return;
    const date = time.slice(0, 10);
    const hottest = days.get(date);
    if (hottest && hottest.sun >= sun) return;
    const shade = sun - sunEffect(radiation, wind) + sunEffect(SHADE_TRANSMITS * radiation, wind);
    days.set(date, { date, hour: Number(time.slice(11, 13)), sun, shade });
  });
  return [...days.values()];
}

const requests = new Map<string, { at: number; days: Promise<ForecastDay[]> }>();

/** The coming week at a place. Its position is rounded to about 1 km, finer than the weather model's own grid. */
export function loadForecast([lng, lat]: Point): Promise<ForecastDay[]> {
  const query = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lng.toFixed(2),
    hourly: "apparent_temperature,shortwave_radiation,wind_speed_10m",
    wind_speed_unit: "ms",
    timezone: "auto",
    forecast_days: String(DAYS),
  });
  const url = `${FORECAST_URL}?${query}`;
  const known = requests.get(url);
  if (known && Date.now() - known.at < MAX_AGE_MS) return known.days;
  const days = fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`${FORECAST_URL} returned ${response.status}`);
    const decoded = decodeForecast((await response.json()) as ForecastFile);
    if (decoded.length === 0) throw new Error("The forecast is empty");
    return decoded;
  });
  requests.set(url, { at: Date.now(), days });
  days.catch(() => requests.delete(url)); // so that the next attempt asks again
  return days;
}
