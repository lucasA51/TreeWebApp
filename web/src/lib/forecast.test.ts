import { afterEach, expect, it, vi } from "vitest";
import { decodeForecast, loadForecast, sunEffect } from "@/lib/forecast";

const forecast = (hours: [string, number | null, number, number][]) => ({
  hourly: {
    time: hours.map(([time]) => time),
    apparent_temperature: hours.map(([, feels]) => feels),
    shortwave_radiation: hours.map(([, , sun]) => sun),
    wind_speed_10m: hours.map(([, , , wind]) => wind),
  },
});

afterEach(() => vi.unstubAllGlobals());

it("adds heat for strong sun only, and less of it in the wind", () => {
  expect(sunEffect(950, 0)).toBeCloseTo(2.8); // 0.7 x 40 / 10
  expect(sunEffect(950, 4)).toBeCloseTo(28 / 13);
  expect(sunEffect(550, 0)).toBe(0);
});

it("compares sun and shade in the hour that feels hottest", () => {
  const days = decodeForecast(
    forecast([
      ["2026-01-31T12:00", 36, 950, 0],
      ["2026-01-31T14:00", 38, 950, 4],
      ["2026-01-31T15:00", null, 950, 4],
      ["2026-02-01T13:00", 33, 400, 4],
      ["2026-02-02T13:00", null, 400, 4],
    ]),
  );
  expect(days.map(({ date, hour, sun }) => [date, hour, sun])).toEqual([
    ["2026-01-31", 14, 38],
    ["2026-02-01", 13, 33],
  ]);
  expect(days[0]!.shade).toBeCloseTo(38 - 28 / 13);
  expect(days[1]!.shade).toBe(33); // clouds: nothing for the shade to hold back
});

it("asks once for a place, and again after a failure", async () => {
  const fetched = vi.fn().mockResolvedValueOnce({ ok: false, status: 429 });
  fetched.mockResolvedValue({ ok: true, json: async () => forecast([["2026-01-31T14:00", 38, 950, 4]]) });
  vi.stubGlobal("fetch", fetched);
  await expect(loadForecast([10.123, 20.456])).rejects.toThrow("429");
  await loadForecast([10.123, 20.456]);
  expect(await loadForecast([10.1234, 20.4561])).toHaveLength(1);
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(fetched.mock.calls[0]![0]).toContain("latitude=20.46&longitude=10.12&");
});
