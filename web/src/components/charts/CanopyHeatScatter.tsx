"use client";

import type { ECharts } from "echarts/core";
import { BoxSelect, Lasso } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AXIS_STYLE, CHART_TEXT, type ChartOption, COLORS, signedTick, TOOLTIP_STYLE, tooltipContent, useChart } from "@/components/charts/echarts";
import { METRIC_TEXT } from "@/components/map/layers";
import { type BrushArea, type Point, pointsInArea } from "@/lib/geometry";
import { useMapStore } from "@/store/useMapStore";
import { type ScopeView, X_METRIC, Y_METRIC } from "@/workers/statsEngine";

type Tool = "rect" | "polygon";

const TOOLS = [
  { id: "rect", label: "Box", Icon: BoxSelect },
  { id: "polygon", label: "Lasso", Icon: Lasso },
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

const AXIS_NAMES = { x: "Canopy cover (%)", y: "Ground temperature vs. city mean (°C)" };

const BASE_OPTION: ChartOption = {
  animation: false,
  textStyle: CHART_TEXT,
  grid: { left: 28, right: 12, top: 28, bottom: 38 },
  xAxis: { ...AXIS_STYLE, type: "value", min: 0, max: 100, name: AXIS_NAMES.x, nameLocation: "middle", nameGap: 24, splitLine: { show: false } },
  yAxis: {
    ...AXIS_STYLE,
    type: "value",
    axisLabel: { ...AXIS_STYLE.axisLabel, formatter: signedTick },
    name: AXIS_NAMES.y,
    nameTextStyle: { ...AXIS_STYLE.nameTextStyle, align: "left", padding: [0, 0, 0, -28] },
  },
  tooltip: TOOLTIP_STYLE,
  // The areas only report where they were drawn: `selectedIds` in the store decides what is selected.
  brush: { seriesIndex: [], brushStyle: { borderWidth: 1, color: "rgba(242,245,247,0.12)", borderColor: COLORS.ink } },
  // ECharts adds a toolbox to every chart with a brush. The buttons below the plot replace it.
  toolbox: { show: false },
  series: [
    { id: "cells", type: "scatter", dimensions: ["x", "y"], itemStyle: { color: COLORS.points }, large: true, largeThreshold: 1000 },
    { id: "trend", type: "line", silent: true, symbol: "none", lineStyle: { color: COLORS.ink, width: 2.5 } },
    { id: "selected", type: "scatter", silent: true, dimensions: ["x", "y"], itemStyle: { color: COLORS.ink }, large: true, largeThreshold: 1000 },
    { id: "hovered", type: "scatter", silent: true, symbolSize: 14, itemStyle: { color: "transparent", borderColor: COLORS.ink, borderWidth: 2 } },
  ],
};

/** Whole-number ticks that cover the range, about five of them. */
function yAxis([low, high]: [number, number]) {
  const interval = Math.max(1, Math.ceil((high - low) / 5));
  return { min: Math.floor(low / interval) * interval, max: Math.ceil(high / interval) * interval, interval };
}

export function CanopyHeatScatter({ view }: { view: ScopeView }) {
  const elementRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  const chart = useChart(elementRef);
  // On a touch screen the first tool waits for a tap, so that swiping over the plot scrolls.
  const [tool, setTool] = useState<Tool | null>(() => (window.matchMedia("(pointer: fine)").matches ? "rect" : null));
  const hoveredId = useMapStore((state) => state.hoveredId);

  useEffect(() => {
    if (!chart) return;
    const { setHovered, setSelected, toggleSelected } = useMapStore.getState();
    const cellAt = (index: number) => viewRef.current.ids[index] ?? null;

    chart.setOption(BASE_OPTION);
    chart.setOption<ChartOption>({
      tooltip: {
        formatter: (params) => {
          const id = cellAt((Array.isArray(params) ? params[0]! : params).dataIndex);
          const cell = id && useMapStore.getState().cityData?.cells.get(id);
          if (!cell) return "";
          const rows = ([X_METRIC, Y_METRIC] as const).map((metric) => {
            const { label, format } = METRIC_TEXT[metric]!;
            return [label, format(cell[metric]!)] as const;
          });
          return tooltipContent(cell.neighborhood_name, rows);
        },
      },
    });
    chart.on("mouseover", { seriesId: "cells" }, ({ dataIndex }) => setHovered(cellAt(dataIndex), "chart"));
    chart.on("mouseout", { seriesId: "cells" }, () => setHovered(null, "chart"));
    chart.on("click", { seriesId: "cells" }, ({ dataIndex }) => {
      const id = cellAt(dataIndex);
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
    viewRef.current = view;
    const { points, stats, selectedPoints, yRange } = view;
    const count = points.length / 2;
    const axis = yAxis(yRange);
    const symbolSize = count > 1500 ? 4 : count > 300 ? 6 : 8;
    chart?.setOption<ChartOption>({
      yAxis: axis,
      series: [
        { id: "cells", type: "scatter", data: points, symbolSize, itemStyle: { opacity: selectedPoints.length > 0 ? 0.3 : 0.6 } },
        { id: "trend", type: "line", data: stats ? stats.xRange.map((x) => [x, stats.intercept + stats.slope * x]) : [] },
        { id: "selected", type: "scatter", data: selectedPoints, symbolSize: symbolSize + 1 },
      ],
    });
  }, [chart, view]);

  useEffect(() => {
    const index = hoveredId ? view.ids.indexOf(hoveredId) : -1;
    const data = index < 0 ? [] : [[view.points[2 * index]!, view.points[2 * index + 1]!]];
    chart?.setOption<ChartOption>({ series: [{ id: "hovered", type: "scatter", data }] });
  }, [chart, view, hoveredId]);

  return (
    <div>
      <div
        ref={elementRef}
        role="img"
        aria-label="Scatter plot of canopy cover against ground temperature, one point per hexagon. The table above gives its statistics."
        className={`mt-2 h-64 w-full ${tool ? "touch-none" : ""}`}
      />
      <div role="group" aria-label="Select points" className="mt-1 flex items-center gap-2 text-xs text-muted">
        Select points with
        {TOOLS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            onClick={() => setTool(tool === id ? null : id)}
            className="flex h-11 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-ink hover:bg-raised aria-pressed:border-ink aria-pressed:bg-raised lg:h-9"
          >
            <Icon aria-hidden className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
