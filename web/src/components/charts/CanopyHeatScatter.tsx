"use client";

import type { ECharts } from "echarts/core";
import { BoxSelect, Lasso } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AXIS_STYLE, CHART_TEXT, type ChartOption, COLORS, TOOLTIP_STYLE, tooltipContent, useChart } from "@/components/charts/echarts";
import { cssColor } from "@/components/map/colorScale";
import { HEX_LAYERS, isMatrix } from "@/components/map/layers";
import { getI18n, useI18n } from "@/i18n/useI18n";
import { type BrushArea, type Point, pointsInArea } from "@/lib/geometry";
import { useMapStore } from "@/store/useMapStore";
import { NO_CLASS, type ScopeView, X_METRIC, Y_METRIC } from "@/workers/statsEngine";

type Tool = "rect" | "polygon";

const TOOLS = [
  { id: "rect", name: "box", action: "selectWithBox", Icon: BoxSelect },
  { id: "polygon", name: "lasso", action: "selectWithLasso", Icon: Lasso },
] as const;

/** ECharts' event for an area being drawn, in pixels. A box is [[left, right], [top, bottom]]. */
interface BrushEvent {
  areas: ({ brushType: "rect"; range: [Point, Point] } | { brushType: "polygon"; range: Point[] })[];
}

function toDataUnits(chart: ECharts, { brushType, range }: BrushEvent["areas"][number]): BrushArea {
  const convert = (pixel: Point) => chart.convertFromPixel({ gridIndex: 0 }, [...pixel]) as [number, number];
  if (brushType === "polygon") return { type: "polygon", corners: range.map(convert) };
  const [[left, right], [top, bottom]] = range;
  const [low, high] = [convert([left, bottom]), convert([right, top])];
  return { type: "rect", x: [low[0], high[0]], y: [low[1], high[1]] };
}

/** One series per color class, because ECharts' fast mode draws each series in a single color. */
const CLASS_SERIES = Array.from({ length: NO_CLASS + 1 }, (_, cls) => ({
  id: `cells-${cls}`,
  type: "scatter" as const,
  dimensions: ["x", "y"],
  large: true,
  largeThreshold: 1,
}));

const trendLine = (id: string, color: string, width: number) => ({
  id,
  type: "line" as const,
  silent: true,
  symbol: "none",
  z: 3,
  lineStyle: { color, width, cap: "round" as const },
});

const BASE_OPTION: ChartOption = {
  animation: false,
  textStyle: CHART_TEXT,
  grid: { left: 30, right: 6, top: 10, bottom: 38 },
  xAxis: {
    ...AXIS_STYLE,
    type: "value",
    min: 0,
    max: 100,
    interval: 25,
    axisLabel: { ...AXIS_STYLE.axisLabel, formatter: "{value}%" },
    nameLocation: "middle",
    nameGap: 24,
    splitLine: { show: false },
  },
  yAxis: {
    ...AXIS_STYLE,
    type: "value",
    // The axis ends where the data does, which is not always on a tick.
    axisLabel: { ...AXIS_STYLE.axisLabel, showMaxLabel: false },
    splitLine: { ...AXIS_STYLE.splitLine, showMaxLine: false },
  },
  tooltip: TOOLTIP_STYLE,
  // The areas only report where they were drawn: `selectedIds` in the store decides what is selected.
  brush: { seriesIndex: [], brushStyle: { borderWidth: 1, color: "rgba(242,245,247,0.12)", borderColor: COLORS.ink } },
  // ECharts adds a toolbox to every chart with a brush. The buttons above the plot replace it.
  toolbox: { show: false },
  series: [
    ...CLASS_SERIES,
    {
      id: "references",
      type: "line",
      markLine: {
        silent: true,
        symbol: "none",
        lineStyle: { color: COLORS.reference, width: 1, type: "solid" },
        label: { position: "insideEndTop", color: COLORS.muted, fontSize: 11 },
      },
    },
    // A light line over a dark one stays visible across every point color.
    trendLine("trend-casing", COLORS.panel, 5),
    trendLine("trend", COLORS.ink, 2),
    { id: "selected", type: "scatter", silent: true, z: 4, dimensions: ["x", "y"], itemStyle: { color: COLORS.ink }, large: true, largeThreshold: 1 },
  ],
};

/** From a round tick below the data to just above it, with about six ticks. */
function yScale([low, high]: [number, number]) {
  const interval = Math.max(1, Math.ceil((high - low) / 6));
  return { min: Math.floor(low / interval) * interval, max: Math.ceil(high + 0.2), interval };
}

/** The limit between two color classes. */
const limit = (at: { xAxis: number } | { yAxis: number }) => ({ ...at, lineStyle: { type: [2, 3] as [number, number] }, label: { show: false } });

export function CanopyHeatScatter({ view }: { view: ScopeView }) {
  const { t, integer } = useI18n();
  const elementRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const viewRef = useRef(view);
  const chart = useChart(elementRef);
  // On a touch screen the first tool waits for a tap, so that swiping over the plot scrolls.
  const [tool, setTool] = useState<Tool | null>(() => (window.matchMedia("(pointer: fine)").matches ? "rect" : null));
  const hoveredId = useMapStore((state) => state.hoveredId);
  const breaks = useMapStore((state) => state.cityData?.metrics.tercile_breaks);

  useEffect(() => {
    if (!chart) return;
    const { setHovered, setSelected, toggleSelected } = useMapStore.getState();
    // The class series come first, and `ids` is sorted by class.
    const cellAt = ({ seriesIndex = 0, dataIndex }: { seriesIndex?: number; dataIndex: number }) =>
      viewRef.current.ids[viewRef.current.classStarts[seriesIndex]! + dataIndex] ?? null;

    chart.setOption(BASE_OPTION);
    chart.setOption<ChartOption>({
      tooltip: {
        formatter: (params) => {
          const id = cellAt(Array.isArray(params) ? params[0]! : params);
          const cell = id && useMapStore.getState().cityData?.cells.get(id);
          if (!cell) return "";
          const i18n = getI18n();
          const rows = ([X_METRIC, Y_METRIC] as const).map((metric) => {
            return [i18n.t.metrics[metric], i18n.metric(metric, cell[metric]!)] as const;
          });
          return tooltipContent(i18n.data(cell.neighborhood_name), rows);
        },
      },
    });
    // Every other series is silent, so these events come from the cells. Fast mode draws a series as one
    // shape, so moving on to the next point is no "mouseover": follow the pointer instead.
    chart.on("mousemove", (event) => setHovered(cellAt(event), "chart"));
    chart.getZr().on("mousemove", ({ target }) => {
      if (!target) setHovered(null, "chart");
    });
    chart.getZr().on("globalout", () => setHovered(null, "chart"));
    chart.on("click", (event) => {
      const id = cellAt(event);
      if (id) toggleSelected(id);
    });
    chart.on("brush", (event) => {
      const drawn = (event as unknown as BrushEvent).areas[0];
      if (!drawn) return;
      const { ids, points } = viewRef.current;
      setSelected(pointsInArea(points, toDataUnits(chart, drawn)).map((index) => ids[index]!));
    });
    chart.on("brushEnd", () => chart.dispatchAction({ type: "brush", areas: [] }));
  }, [chart]);

  useEffect(() => {
    chart?.dispatchAction({
      type: "takeGlobalCursor",
      key: "brush",
      brushOption: { brushType: tool ?? false, brushMode: "single" },
    });
  }, [chart, tool]);

  useEffect(() => {
    chart?.setOption<ChartOption>({
      xAxis: { name: t.metrics[X_METRIC] },
      yAxis: { axisLabel: { formatter: (value: number) => (value > 0 ? `+${integer(value)}` : integer(value)) } },
    });
  }, [chart, t, integer]);

  useEffect(() => {
    viewRef.current = view;
    const { points, classStarts, colorBy, stats, selectedPoints, yRange } = view;
    const count = points.length / 2;
    const symbolSize = count > 1500 ? 4 : count > 300 ? 6 : 8;
    const layer = HEX_LAYERS.find(({ id }) => id === colorBy);
    const matrix = layer && isMatrix(layer.legend) ? layer.legend : undefined;
    const trend = stats ? stats.xRange.map((x) => [x, stats.intercept + stats.slope * x]) : [];
    chart?.setOption<ChartOption>({
      yAxis: yScale(yRange),
      series: [
        ...CLASS_SERIES.map(({ id, type }, cls) => {
          const color = layer?.classColors[cls];
          return {
            id,
            type,
            symbolSize,
            data: points.subarray(2 * classStarts[cls]!, 2 * classStarts[cls + 1]!),
            itemStyle: { color: color ? cssColor(color) : COLORS.muted, opacity: selectedPoints.length > 0 ? 0.25 : 0.85 },
          };
        }),
        {
          id: "references",
          type: "line",
          markLine: {
            data: [
              { yAxis: 0, label: { formatter: t.cityMean } },
              ...((matrix?.across === "canopy" && breaks?.canopy_cover_pct) || []).map((xAxis) => limit({ xAxis })),
              ...((matrix && breaks?.uhi_anomaly_delta_t) || []).map((yAxis) => limit({ yAxis })),
            ],
          },
        },
        { id: "trend-casing", type: "line", data: trend },
        { id: "trend", type: "line", data: trend },
        { id: "selected", type: "scatter", data: selectedPoints, symbolSize: symbolSize + 1 },
      ],
    });
  }, [chart, view, breaks, t]);

  // The ring is not part of the chart: any change to the chart redraws every point and closes the tooltip.
  useEffect(() => {
    const ring = ringRef.current;
    if (!chart || !ring) return;
    const index = hoveredId ? view.ids.indexOf(hoveredId) : -1;
    ring.hidden = index < 0;
    if (index < 0) return;
    const [x, y] = chart.convertToPixel({ gridIndex: 0 }, [view.points[2 * index]!, view.points[2 * index + 1]!]);
    ring.style.translate = `${x}px ${y}px`;
  }, [chart, view, hoveredId]);

  return (
    <figure>
      <figcaption className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs text-muted">{t.heat.yAxis}</span>
        <span role="group" aria-label={t.heat.selectPoints} className="flex shrink-0 rounded-lg bg-surface p-0.5">
          {TOOLS.map(({ id, name, action, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tool === id}
              title={t.heat[action]}
              onClick={() => setTool(tool === id ? null : id)}
              className="flex h-10 items-center gap-1.5 rounded-md px-2.5 text-xs text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink lg:h-7"
            >
              <Icon aria-hidden className="size-3.5" />
              {t.heat[name]}
            </button>
          ))}
        </span>
      </figcaption>
      <div className="relative mt-1 h-64">
        <div
          ref={elementRef}
          role="img"
          aria-label={t.heat.chartLabel}
          className={`size-full ${tool ? "touch-none" : ""}`}
        />
        <span ref={ringRef} hidden className="pointer-events-none absolute -left-2 -top-2 size-4 rounded-full border-2 border-ink" />
      </div>
    </figure>
  );
}
