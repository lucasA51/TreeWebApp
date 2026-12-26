"use client";

import { useEffect, useMemo, useRef } from "react";
import { AXIS_STYLE, CHART_TEXT, type ChartOption, COLORS, TOOLTIP_STYLE, tooltipContent, useChart } from "@/components/charts/echarts";
import type { I18n } from "@/i18n/createI18n";
import type { Messages } from "@/i18n/locales/en";
import { useI18n } from "@/i18n/useI18n";
import type { ClimateSeries, ClimateValues } from "@/types/spatial";

const COLUMNS: readonly { key: keyof Messages["climate"]["columns"]; unit: string; digits: number }[] = [
  { key: "heat_index_max_c", unit: "\u00a0°C", digits: 1 },
  { key: "temperature_max_c", unit: "\u00a0°C", digits: 1 },
  { key: "humidity_pct", unit: "%", digits: 0 },
  { key: "wind_speed_ms", unit: " m/s", digits: 1 },
  { key: "rainfall_mm", unit: " mm", digits: 0 },
];

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function buildOption({ t: { climate: t, range }, fixed, month: monthName }: I18n, { climatology, monthly }: ClimateSeries): ChartOption {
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
        axisLabel: { ...AXIS_STYLE.axisLabel, interval: 0, formatter: (name: string) => name[0]!.toUpperCase() },
        // One color per month: a tint behind the rainy ones.
        splitArea: { show: true, interval: 0, areaStyle: { color: climatology.map(({ is_rainy }) => (is_rainy ? COLORS.rainySeason : "transparent")) } },
      },
    ],
    yAxis: [
      { ...valueAxis, gridIndex: 0, scale: true, name: t.temperatureAxis },
      { ...valueAxis, gridIndex: 1, name: t.rainfallAxis },
    ],
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      ...TOOLTIP_STYLE,
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: COLORS.muted, type: "solid" } },
      formatter: (params) => {
        const { dataIndex } = Array.isArray(params) ? params[0]! : params;
        const { month, is_rainy } = climatology[dataIndex]!;
        const sameMonth = monthly.filter((entry) => Number(entry.month.slice(5)) === month);
        const rows = COLUMNS.map(({ key, unit, digits }) => {
          const all = sameMonth.map((entry) => entry[key]);
          const years = range(fixed(Math.min(...all), digits), fixed(Math.max(...all), digits));
          return [t.columns[key], `${fixed(climatology[dataIndex]![key], digits)}${unit} (${years})`] as const;
        });
        const name = capitalized(monthName(month, "long"));
        return tooltipContent(is_rainy ? t.rainyMonth(name) : t.dryMonth(name), rows);
      },
    },
    series: [
      bandEdge("air-edge", climatology.map(({ temperature_max_c }) => temperature_max_c)),
      bandEdge("humidity-band", climatology.map((values) => values.heat_index_max_c - values.temperature_max_c), COLORS.band),
      line("feels-like", "heat_index_max_c", t.feelsLike, COLORS.warm, -4),
      line("air", "temperature_max_c", t.air, COLORS.soft, 4),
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
function seasonHighs({ t: { climate: t }, fixed }: I18n, { climatology }: ClimateSeries, rainy: boolean) {
  const months = climatology.filter(({ is_rainy }) => is_rainy === rainy);
  // Rounded before the difference is taken, so that the three numbers agree.
  const mean = (key: keyof ClimateValues) => Number((months.reduce((sum, month) => sum + month[key], 0) / months.length).toFixed(1));
  const [air, feels] = [mean("temperature_max_c"), mean("heat_index_max_c")];
  const isCooler = feels < air;
  const degrees = fixed(Math.abs(feels - air), 1);
  return {
    air: fixed(air, 1),
    feels: fixed(feels, 1),
    isCooler,
    effect: (isCooler ? t.cooler : t.warmer)(degrees),
    alsoEffect: (isCooler ? t.alsoCooler : t.alsoWarmer)(degrees),
  };
}

export function SeasonalClimate({ climate }: { climate: ClimateSeries }) {
  const i18n = useI18n();
  const t = i18n.t.climate;
  const elementRef = useRef<HTMLDivElement>(null);
  const chart = useChart(elementRef);
  const option = useMemo(() => buildOption(i18n, climate), [i18n, climate]);
  useEffect(() => chart?.setOption(option), [chart, option]);

  const { source, url, capture_date, spatial_resolution, note } = climate.provenance;
  const dry = seasonHighs(i18n, climate, false);
  const rainy = seasonHighs(i18n, climate, true);
  const rainyEffect = dry.isCooler === rainy.isCooler ? rainy.alsoEffect : rainy.effect;

  return (
    <section aria-label={t.label} className="space-y-4 px-5 py-4">
      <div>
        <h2 className="text-xs font-medium text-muted">{t.title}</h2>
        <p className="mt-1 text-pretty font-serif text-finding text-ink">{t.finding(dry.effect, rainyEffect)}</p>
        <p className="mt-1 text-pretty text-xs text-muted">{t.highs(dry.air, dry.feels, rainy.air, rainy.feels)}</p>
      </div>
      <div>
        <div ref={elementRef} role="img" aria-label={t.chartLabel} className="h-68 w-full" />
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="size-2.5 shrink-0 rounded-sm bg-rain/35" />
          {t.rainyKey}
        </p>
      </div>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer py-1 text-ink">{t.showTable}</summary>
        <table className="mt-1 w-full text-right tabular-nums">
          <thead className="align-bottom">
            <tr>
              <th scope="col" className="text-left font-medium">{t.month}</th>
              {COLUMNS.map(({ key, unit }) => (
                <th key={key} scope="col" className="pl-2 font-medium">{`${t.columns[key]} (${unit.trim()})`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {climate.climatology.map((values) => (
              <tr key={values.month} className="border-t border-line text-ink">
                <th scope="row" className="py-1 text-left font-normal">{i18n.month(values.month, "short")}</th>
                {COLUMNS.map(({ key, digits }) => (
                  <td key={key}>{i18n.fixed(values[key], digits)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="border-t border-line pt-4 text-xs text-muted">
        <a href={url ?? undefined} target="_blank" rel="noreferrer" className="text-ink underline decoration-edge underline-offset-2">
          {i18n.data(source)}
        </a>
        , {[capture_date && i18n.period(capture_date), spatial_resolution && i18n.data(spatial_resolution), note && i18n.data(note)].filter(Boolean).join(". ")}
      </p>
    </section>
  );
}
