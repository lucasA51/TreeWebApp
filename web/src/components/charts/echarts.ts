import { BarChart, type BarSeriesOption, LineChart, type LineSeriesOption, ScatterChart, type ScatterSeriesOption } from "echarts/charts";
import {
  BrushComponent,
  type BrushComponentOption,
  GridComponent,
  type GridComponentOption,
  MarkLineComponent,
  type MarkLineComponentOption,
  ToolboxComponent,
  type ToolboxComponentOption,
  TooltipComponent,
  type TooltipComponentOption,
} from "echarts/components";
import { type ComposeOption, type ECharts, init, use as register } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { type RefObject, useEffect, useState } from "react";

register([BarChart, LineChart, ScatterChart, BrushComponent, GridComponent, MarkLineComponent, ToolboxComponent, TooltipComponent, CanvasRenderer]);

export type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | ScatterSeriesOption
  | BrushComponentOption
  | GridComponentOption
  | MarkLineComponentOption
  | ToolboxComponentOption
  | TooltipComponentOption
>;

const MAX_PIXEL_RATIO = 2;

/** The values of the theme in globals.css, which a canvas cannot read. */
export const COLORS = {
  panel: "#13181d",
  edge: "rgba(255,255,255,0.15)",
  grid: "rgba(255,255,255,0.07)",
  reference: "rgba(255,255,255,0.34)",
  ink: "#f2f5f7",
  soft: "#c6ced5",
  muted: "#94a2ad",
  warm: "#e5812a",
  rain: "#50a6e6",
  rainySeason: "rgba(80,166,230,0.12)",
  band: "rgba(255,255,255,0.08)",
} as const;

export const CHART_TEXT = { fontFamily: "Inter, system-ui, sans-serif" } as const;

/** An axis label with a sign, and a real minus as in the tables: ECharts writes a hyphen. */
export const signedTick = (value: number) => (value > 0 ? `+${value}` : String(value).replace("-", "−"));

export const TOOLTIP_STYLE = {
  backgroundColor: COLORS.panel,
  borderColor: COLORS.edge,
  borderRadius: 8,
  padding: [10, 12],
  textStyle: { color: COLORS.ink, fontSize: 12, lineHeight: 18 },
  extraCssText: "box-shadow: var(--shadow-float)",
  confine: true,
  transitionDuration: 0,
} satisfies TooltipComponentOption;

export const AXIS_STYLE = {
  axisLabel: { color: COLORS.muted, fontSize: 11 },
  axisLine: { show: false, lineStyle: { color: COLORS.edge } },
  axisTick: { show: false },
  splitLine: { lineStyle: { color: COLORS.grid, width: 1 } },
  nameTextStyle: { color: COLORS.muted, fontSize: 11 },
} as const;

/** A chart that lives as long as its element and follows its size. Null until mounted. */
export function useChart(ref: RefObject<HTMLDivElement | null>): ECharts | null {
  const [chart, setChart] = useState<ECharts | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const instance = init(element, null, {
      renderer: "canvas",
      devicePixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
    });
    setChart(instance);
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      instance.dispose();
      setChart(null);
    };
  }, [ref]);
  return chart;
}

/** Rows of a tooltip. Built from DOM nodes, so names from the data are never read as HTML. */
export function tooltipContent(title: string, rows: readonly (readonly [label: string, value: string])[]): HTMLElement {
  const root = document.createElement("div");
  const heading = root.appendChild(document.createElement("p"));
  heading.className = "mb-1 font-medium text-ink";
  heading.textContent = title;
  for (const [label, value] of rows) {
    const row = root.appendChild(document.createElement("p"));
    row.className = "flex justify-between gap-4";
    const [name, number] = [row.appendChild(document.createElement("span")), row.appendChild(document.createElement("span"))];
    name.className = "text-muted";
    name.textContent = label;
    number.className = "font-semibold tabular-nums text-ink";
    number.textContent = value;
  }
  return root;
}
