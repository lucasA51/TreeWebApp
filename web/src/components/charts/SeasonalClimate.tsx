"use client";

import { useEffect, useMemo, useRef } from "react";
import { AXIS_STYLE, CHART_TEXT, type ChartOption, COLORS, TOOLTIP_STYLE, tooltipContent, useChart } from "@/components/charts/echarts";
import type { ClimateSeries, ClimateValues } from "@/types/spatial";

const monthName = (month: number, width: "short" | "long") =>
  new Date(Date.UTC(2000, month - 1)).toLocaleString("en", { month: width, timeZone: "UTC" });

const COLUMNS: readonly { key: keyof ClimateValues; label: string; unit: string; digits: number }[] = [
  { key: "heat_index_max_c", label: "Feels like, daily high", unit: "\u00a0°C", digits: 1 },
  { key: "temperature_max_c", label: "Air, daily high", unit: "\u00a0°C", digits: 1 },
  { key: "humidity_pct", label: "Humidity", unit: "%", digits: 0 },
  { key: "wind_speed_ms", label: "Wind", unit: " m/s", digits: 1 },
  { key: "rainfall_mm", label: "Rainfall", unit: " mm", digits: 0 },
];

function buildOption({ climatology, monthly }: ClimateSeries): ChartOption {
  const months = climatology.map(({ month }) => monthName(month, "short"));
  const monthAxis = { ...AXIS_STYLE, type: "category" as const, data: months, splitLine: { show: false } };
  const valueAxis = {
    ...AXIS_STYLE,
    type: "value" as const,
    splitNumber: 3,
    nameTextStyle: { ...AXIS_STYLE.nameTextStyle, align: "left" as const, padding: [0, 0, 0, -30] },
  };
  const line = (id: string, key: keyof ClimateValues, name: string, color: string, labelShift: number) => ({
    id,
    type: "line" as const,
    data: climatology.map((values) => values[key]),
    symbol: "none",
    itemStyle: { color },
    lineStyle: { color, width: 2 },
    // The name stands at the end of its line, so the chart needs no legend.
    endLabel: { show: true, formatter: name, color: COLORS.soft, fontSize: 11, offset: [2, labelShift] },
  });
  /** Two unseen lines, the second stacked on the first, with the band between them filled. */
  const bandEdge = (id: string, data: number[], fill = "transparent") => ({
    id,
    type: "line" as const,
    silent: true,
    stack: "humidity",
    stackStrategy: "all" as const, // the band also goes down, where dry air feels cooler
    data,
    symbol: "none",
    lineStyle: { opacity: 0 },
    areaStyle: { color: fill },
  });

  return {
    animation: false,
    textStyle: CHART_TEXT,
    grid: [
      { left: 30, right: 62, top: 24, height: 112 },
      { left: 30, right: 62, top: 174, height: 76 },
    ],
    xAxis: [
      { ...monthAxis, gridIndex: 0, axisLabel: { show: false } },
      {
        ...monthAxis,
        gridIndex: 1,
        axisLabel: { ...AXIS_STYLE.axisLabel, interval: 0, formatter: (name: string) => name[0]! },
        // One color per month: a tint behind the rainy ones.
        splitArea: { show: true, interval: 0, areaStyle: { color: climatology.map(({ is_rainy }) => (is_rainy ? COLORS.rainySeason : "transparent")) } },
      },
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
      bandEdge("air-edge", climatology.map(({ temperature_max_c }) => temperature_max_c)),
      bandEdge("humidity-band", climatology.map((values) => values.heat_index_max_c - values.temperature_max_c), COLORS.band),
      line("feels-like", "heat_index_max_c", "Feels like", COLORS.warm, -4),
      line("air", "temperature_max_c", "Air", COLORS.soft, 4),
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

/** The average daily high over the rainy or the dry months, in the air and as it feels. */
function seasonHighs({ climatology }: ClimateSeries, rainy: boolean) {
  const months = climatology.filter(({ is_rainy }) => is_rainy === rainy);
  const mean = (key: keyof ClimateValues) => (months.reduce((sum, month) => sum + month[key], 0) / months.length).toFixed(1);
  const [air, feels] = [mean("temperature_max_c"), mean("heat_index_max_c")];
  // From the rounded values, so that the three numbers agree.
  const change = Number(feels) - Number(air);
  return { air, feels, effect: `${Math.abs(change).toFixed(1)}\u00a0°C ${change < 0 ? "cooler" : "hotter"}` };
}

export function SeasonalClimate({ climate }: { climate: ClimateSeries }) {
  const elementRef = useRef<HTMLDivElement>(null);
  const chart = useChart(elementRef);
  const option = useMemo(() => buildOption(climate), [climate]);
  useEffect(() => chart?.setOption(option), [chart, option]);

  const { source, url, capture_date, spatial_resolution, note } = climate.provenance;
  const dry = seasonHighs(climate, false);
  const rainy = seasonHighs(climate, true);

  return (
    <section aria-label="Seasonal climate" className="space-y-4 px-5 py-4">
      <div>
        <h2 className="text-xs font-medium text-muted">Climate through the year</h2>
        <p className="mt-1 text-pretty font-serif text-finding text-ink">
          Humidity makes afternoons feel {dry.effect} in the dry season and {rainy.effect} in the rainy one.
        </p>
        <p className="mt-1 text-pretty text-xs text-muted">
          Dry-season highs average {dry.air}&nbsp;°C and feel like {dry.feels}&nbsp;°C. Rainy-season highs average {rainy.air}&nbsp;°C and feel like{" "}
          {rainy.feels}&nbsp;°C.
        </p>
      </div>
      <div>
        <div ref={elementRef} role="img" aria-label="Monthly daily high, feels-like high and rainfall. The table below has the values." className="h-68 w-full" />
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="size-2.5 rounded-sm bg-rain/35" />
          Rainy season: months with more than a twelfth of the year&apos;s rain
        </p>
      </div>
      <details className="text-xs text-muted">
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
      <p className="border-t border-line pt-4 text-xs text-muted">
        <a href={url ?? undefined} target="_blank" rel="noreferrer" className="text-ink underline decoration-edge underline-offset-2">
          {source}
        </a>
        , {capture_date}. {spatial_resolution}. {note}
      </p>
    </section>
  );
}
