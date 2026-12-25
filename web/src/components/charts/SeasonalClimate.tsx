"use client";

import { useEffect, useMemo, useRef } from "react";
import { AXIS_STYLE, CHART_TEXT, type ChartOption, COLORS, TOOLTIP_STYLE, tooltipContent, useChart } from "@/components/charts/echarts";
import type { ClimateSeries, ClimateValues } from "@/types/spatial";

const monthName = (month: number, width: "short" | "long") =>
  new Date(Date.UTC(2000, month - 1)).toLocaleString("en", { month: width, timeZone: "UTC" });

const COLUMNS: readonly { key: keyof ClimateValues; label: string; unit: string; digits: number }[] = [
  { key: "heat_index_max_c", label: "Feels like, daily high", unit: " °C", digits: 1 },
  { key: "temperature_max_c", label: "Air, daily high", unit: " °C", digits: 1 },
  { key: "humidity_pct", label: "Humidity", unit: "%", digits: 0 },
  { key: "wind_speed_ms", label: "Wind", unit: " m/s", digits: 1 },
  { key: "rainfall_mm", label: "Rainfall", unit: " mm", digits: 0 },
];

function buildOption({ climatology, monthly }: ClimateSeries): ChartOption {
  const months = climatology.map(({ month }) => monthName(month, "short"));
  // One color per month: a tint behind the rainy ones.
  const seasons = climatology.map(({ is_rainy }) => (is_rainy ? "rgba(63,143,208,0.13)" : "transparent"));
  const monthAxis = {
    ...AXIS_STYLE,
    type: "category" as const,
    data: months,
    splitLine: { show: false },
    splitArea: { show: true, interval: 0, areaStyle: { color: seasons } },
  };
  const valueAxis = {
    ...AXIS_STYLE,
    type: "value" as const,
    splitNumber: 3,
    nameTextStyle: { ...AXIS_STYLE.nameTextStyle, align: "left" as const, padding: [0, 0, 0, -30] },
  };
  const line = (id: string, key: keyof ClimateValues, name: string, color: string, position: "top" | "bottom") => ({
    id,
    type: "line" as const,
    data: climatology.map((values) => values[key]),
    symbol: "circle",
    symbolSize: 5,
    itemStyle: { color },
    lineStyle: { color, width: 2 },
    // The name sits by the line's middle, in ink: the line beside it carries the color.
    label: {
      show: true,
      position,
      color: COLORS.ink,
      fontSize: 11,
      formatter: ({ dataIndex }: { dataIndex: number }) => (dataIndex === 6 ? name : ""),
    },
  });

  return {
    animation: false,
    textStyle: CHART_TEXT,
    grid: [
      { left: 30, right: 8, top: 24, height: 104 },
      { left: 30, right: 8, top: 162, height: 72 },
    ],
    xAxis: [
      { ...monthAxis, gridIndex: 0, axisLabel: { show: false } },
      { ...monthAxis, gridIndex: 1, axisLabel: { ...AXIS_STYLE.axisLabel, interval: 0, formatter: (name: string) => name[0]! } },
    ],
    yAxis: [
      { ...valueAxis, gridIndex: 0, scale: true, name: "Daily high in the shade (°C)" },
      { ...valueAxis, gridIndex: 1, name: "Rainfall (mm a month)" },
    ],
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      ...TOOLTIP_STYLE,
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: COLORS.muted, type: "solid" } },
      formatter: (params) => {
        const { dataIndex } = Array.isArray(params) ? params[0]! : params;
        const { month, is_rainy } = climatology[dataIndex]!;
        const years = monthly.filter((entry) => Number(entry.month.slice(5)) === month);
        const rows = COLUMNS.map(({ key, label, unit, digits }) => {
          const all = years.map((entry) => entry[key]);
          const range = `${Math.min(...all).toFixed(digits)} to ${Math.max(...all).toFixed(digits)}`;
          return [label, `${climatology[dataIndex]![key].toFixed(digits)}${unit} (${range})`] as const;
        });
        return tooltipContent(`${monthName(month, "long")}, ${is_rainy ? "rainy" : "dry"} season`, rows);
      },
    },
    series: [
      line("feels-like", "heat_index_max_c", "Feels like", COLORS.warm, "bottom"),
      line("air", "temperature_max_c", "Air temperature", COLORS.muted, "bottom"),
      {
        id: "rain",
        type: "bar",
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: climatology.map(({ rainfall_mm }) => rainfall_mm),
        barWidth: "62%",
        itemStyle: { color: COLORS.rain, borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
}

/** The average of one value over the rainy or the dry months. */
function seasonMean(climate: ClimateSeries, key: keyof ClimateValues, rainy: boolean): number {
  const values = climate.climatology.filter(({ is_rainy }) => is_rainy === rainy).map((month) => month[key]);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function SeasonalClimate({ climate }: { climate: ClimateSeries }) {
  const elementRef = useRef<HTMLDivElement>(null);
  const chart = useChart(elementRef);
  const option = useMemo(() => buildOption(climate), [climate]);
  useEffect(() => chart?.setOption(option), [chart, option]);

  const { source, url, capture_date, spatial_resolution, note } = climate.provenance;
  const season = (key: keyof ClimateValues) => [seasonMean(climate, key, false), seasonMean(climate, key, true)].map((v) => v.toFixed(1));
  const [dryAir, rainyAir] = season("temperature_max_c");
  const [dryFeels, rainyFeels] = season("heat_index_max_c");

  return (
    <section aria-label="Seasonal climate" className="border-t border-line px-4 py-3">
      <h2 className="text-sm font-semibold text-ink">Climate through the year</h2>
      <p className="mt-0.5 text-xs text-muted">
        Dry-season afternoons reach {dryAir} °C and feel like {dryFeels} °C. Rainy-season ones reach {rainyAir} °C but feel like{" "}
        {rainyFeels} °C.
      </p>
      <div ref={elementRef} role="img" aria-label="Monthly daily high, feels-like high and rainfall. The table below has the values." className="mt-2 h-64 w-full" />
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <span aria-hidden className="size-2.5 rounded-sm bg-[rgb(63_143_208/0.35)]" />
        Rainy season: months with more than a twelfth of the year&apos;s rain
      </p>
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer py-1 text-ink">Show as a table</summary>
        <table className="mt-1 w-full text-right tabular-nums">
          <thead className="align-bottom">
            <tr>
              <th scope="col" className="text-left font-medium">Month</th>
              {COLUMNS.map(({ key, label, unit }) => (
                <th key={key} scope="col" className="pl-2 font-medium">{`${label} (${unit.trim()})`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {climate.climatology.map((values) => (
              <tr key={values.month} className="border-t border-line text-ink">
                <th scope="row" className="py-1 text-left font-normal">{monthName(values.month, "short")}</th>
                {COLUMNS.map(({ key, digits }) => (
                  <td key={key}>{values[key].toFixed(digits)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="mt-2 text-xs text-muted">
        <a href={url ?? undefined} target="_blank" rel="noreferrer" className="text-ink underline decoration-line underline-offset-2">
          {source}
        </a>
        , {capture_date}. {spatial_resolution}. {note}
      </p>
    </section>
  );
}
