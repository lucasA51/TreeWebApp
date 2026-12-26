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

/** The space beside the plots, which the season names over the canvas share. */
const PLOT = { left: 30, right: 6 };
const EFFECT_TOP = 24;
const TEMPERATURES_TOP = 160;

/** In pixels, like the plots: in rem, a smaller browser font would leave no room for the rain at the bottom. */
const CHART_HEIGHT = 360;

/** Text laid over the canvas. In pixels too, so that it keeps to the space the plots leave for it. */
const OVERLAY_TEXT = "text-[11px]/[16px]";

/** The part of the first plot, from its top, that stays free of bars. */
const NAMES_SHARE = 0.37;

/** Zero, or low enough to write the values under the bars that go down. */
const effectAxisMin = ({ min, max }: { min: number; max: number }) => (min < 0 ? min - max * 0.25 : 0);

/** Rounded before the difference is taken, so that it agrees with the two temperatures as shown. */
const humidityEffect = (values: ClimateValues) =>
  Number((Number(values.heat_index_max_c.toFixed(1)) - Number(values.temperature_max_c.toFixed(1))).toFixed(1));

/** Each unbroken run of rainy or dry months, from January to December. */
function seasonRuns({ climatology }: ClimateSeries) {
  const runs: { isRainy: boolean; start: number; length: number }[] = [];
  climatology.forEach(({ is_rainy }, index) => {
    const last = runs.at(-1);
    if (last?.isRainy === is_rainy) last.length += 1;
    else runs.push({ isRainy: is_rainy, start: index, length: 1 });
  });
  return runs;
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function buildOption({ t: { climate: t, range }, fixed, signed, month: monthName }: I18n, { climatology, monthly }: ClimateSeries): ChartOption {
  const signedEffect = (effect: number) => (effect === 0 ? fixed(0, 1) : signed(effect, 1));
  const months = climatology.map(({ month }) => monthName(month, "short"));
  const monthAxis = {
    ...AXIS_STYLE,
    type: "category" as const,
    data: months,
    axisLabel: { show: false },
    splitLine: { show: false },
    // One color per month: a tint behind the rainy ones, through all three plots.
    splitArea: { show: true, interval: 0, areaStyle: { color: climatology.map(({ is_rainy }) => (is_rainy ? COLORS.rainySeason : "transparent")) } },
  };
  const valueAxis = {
    ...AXIS_STYLE,
    type: "value" as const,
    splitNumber: 3,
    nameTextStyle: { ...AXIS_STYLE.nameTextStyle, align: "left" as const, padding: [0, 0, 0, -30] },
  };
  const line = (id: string, key: keyof ClimateValues, color: string) => ({
    id,
    type: "line" as const,
    xAxisIndex: 1,
    yAxisIndex: 1,
    data: climatology.map((values) => values[key]),
    symbol: "none",
    itemStyle: { color },
    lineStyle: { color, width: 2 },
  });
  /** Two unseen lines, the second stacked on the first, with the band between them filled. */
  const bandEdge = (id: string, data: number[], fill = "transparent") => ({
    id,
    type: "line" as const,
    xAxisIndex: 1,
    yAxisIndex: 1,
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
      { ...PLOT, top: EFFECT_TOP, height: 92 },
      { ...PLOT, top: TEMPERATURES_TOP, height: 84 },
      { ...PLOT, top: 288, height: 50 },
    ],
    xAxis: [
      { ...monthAxis, gridIndex: 0, axisLine: { show: true, lineStyle: { color: COLORS.reference } } },
      { ...monthAxis, gridIndex: 1 },
      {
        ...monthAxis,
        gridIndex: 2,
        axisLabel: { ...AXIS_STYLE.axisLabel, interval: 0, formatter: (name: string) => name[0]!.toUpperCase() },
      },
    ],
    yAxis: [
      {
        ...valueAxis,
        gridIndex: 0,
        name: t.humidityAxis,
        // Every bar carries its value, so the axis only leaves room for those and for the season names.
        axisLabel: { show: false },
        splitLine: { show: false },
        min: effectAxisMin,
        max: (extent) => (extent.max - NAMES_SHARE * effectAxisMin(extent)) / (1 - NAMES_SHARE),
      },
      { ...valueAxis, gridIndex: 1, scale: true, name: t.temperatureAxis },
      { ...valueAxis, gridIndex: 2, splitNumber: 2, name: t.rainfallAxis },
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
        const effect = [t.humidityEffect, `${signedEffect(humidityEffect(climatology[dataIndex]!))}\u00a0°C`] as const;
        const name = capitalized(monthName(month, "long"));
        return tooltipContent(is_rainy ? t.rainyMonth(name) : t.dryMonth(name), [effect, ...rows]);
      },
    },
    series: [
      {
        id: "humidity-effect",
        type: "bar",
        barWidth: "62%",
        data: climatology.map((values) => {
          const effect = humidityEffect(values);
          return effect < 0
            ? { value: effect, itemStyle: { color: COLORS.muted, borderRadius: [0, 0, 3, 3] }, label: { position: "bottom" as const } }
            : effect;
        }),
        itemStyle: { color: COLORS.warm, borderRadius: [3, 3, 0, 0] },
        label: { show: true, position: "top", distance: 3, color: COLORS.ink, fontSize: 10, formatter: ({ value }) => signedEffect(Number(value)) },
      },
      bandEdge("air-edge", climatology.map(({ temperature_max_c }) => temperature_max_c)),
      bandEdge("humidity-band", climatology.map((values) => values.heat_index_max_c - values.temperature_max_c), COLORS.band),
      line("feels-like", "heat_index_max_c", COLORS.warm),
      line("air", "temperature_max_c", COLORS.soft),
      {
        id: "rain",
        type: "bar",
        xAxisIndex: 2,
        yAxisIndex: 2,
        data: climatology.map(({ rainfall_mm }) => rainfall_mm),
        barWidth: "62%",
        itemStyle: { color: COLORS.rain, borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
}

/** How much hotter or cooler than the air the average daily high feels, over the rainy or the dry months. */
function seasonEffect({ t: { climate: t }, fixed }: I18n, { climatology }: ClimateSeries, rainy: boolean) {
  const months = climatology.filter(({ is_rainy }) => is_rainy === rainy);
  // Rounded before the difference is taken, so that the effect agrees with the two averages.
  const mean = (key: keyof ClimateValues) => Number((months.reduce((sum, month) => sum + month[key], 0) / months.length).toFixed(1));
  const [air, feels] = [mean("temperature_max_c"), mean("heat_index_max_c")];
  const isCooler = feels < air;
  const degrees = fixed(Math.abs(feels - air), 1);
  return {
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
  const dry = seasonEffect(i18n, climate, false);
  const rainy = seasonEffect(i18n, climate, true);
  const rainyEffect = dry.isCooler === rainy.isCooler ? rainy.alsoEffect : rainy.effect;

  return (
    <section aria-label={t.label} className="space-y-4 px-5 py-4">
      <div>
        <h2 className="text-xs font-medium text-muted">{t.title}</h2>
        <p className="mt-1 text-pretty font-serif text-finding text-ink">{t.finding(dry.effect, rainyEffect)}</p>
      </div>
      <div className="relative">
        <div ref={elementRef} role="img" aria-label={t.chartLabel} className="w-full" style={{ height: CHART_HEIGHT }} />
        <div aria-hidden className={`pointer-events-none absolute inset-x-0 grid grid-cols-12 text-center ${OVERLAY_TEXT}`} style={{ top: EFFECT_TOP + 4, paddingInline: `${PLOT.left}px ${PLOT.right}px` }}>
          {seasonRuns(climate).map(({ isRainy, start, length }) =>
            // A season that spans the new year is named once, where it is widest.
            length > 2 ? (
              <span key={start} style={{ gridColumn: `${start + 1} / span ${length}` }} className={isRainy ? "text-rain" : "text-muted"}>
                {isRainy ? t.rainy : t.dry}
              </span>
            ) : null,
          )}
        </div>
        {/* The lines are named beside their axis title, so that the plots keep the full width for the values on the bars. */}
        <div aria-hidden className={`pointer-events-none absolute flex gap-2 text-soft sm:gap-3 ${OVERLAY_TEXT}`} style={{ top: TEMPERATURES_TOP - 29, right: PLOT.right }}>
          {[
            { name: t.feelsLike, color: COLORS.warm },
            { name: t.air, color: COLORS.soft },
          ].map(({ name, color }) => (
            <span key={name} className="flex items-center gap-1 sm:gap-1.5">
              <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: color }} />
              {name}
            </span>
          ))}
        </div>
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
        <br />
        {t.rainyKey}
      </p>
    </section>
  );
}
