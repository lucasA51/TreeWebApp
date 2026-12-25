export type Rgb = readonly [number, number, number];

export interface Ramp {
  stops: readonly Rgb[];
  /** Position of a value along the ramp, from 0 to 1. Results outside that range are clamped. */
  position: (value: number) => number;
  /** Legend labels for the start, middle and end of the ramp. */
  ticks: readonly [string, string, string];
}

/** The basemap's land. It shows through the hexagons, so the legends are painted over it too. */
export const LAND = "#1b2127";

const hex = (code: string): Rgb => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16)) as unknown as Rgb;

/** Viridis: perceptually uniform and colorblind-safe. */
const VIRIDIS = ["#440154", "#472c7a", "#3b518b", "#2c718e", "#21908d", "#27ad81", "#5cc863", "#aadc32", "#fde725"].map(hex);
/** Single-hue greens, from near the basemap to bright. */
const GREENS = ["#24332b", "#2a5a3c", "#3b8550", "#66b165", "#a5d97f", "#e0f7b0"].map(hex);
/** Blue to orange, the colorblind-safe diverging pair, through a neutral that recedes on dark. */
const BLUE_ORANGE = ["#8fd0ff", "#3f8fd0", "#2a5a84", "#3d4147", "#8a4a22", "#dd7a2c", "#ffc98a"].map(hex);
/** Inferno without its black end, which would vanish into the basemap. */
const INFERNO = ["#210c4a", "#57106e", "#8a226a", "#bc3754", "#e45a31", "#f98e09", "#f9cb35", "#fcffa4"].map(hex);

const linear = (min: number, max: number) => (value: number) => (value - min) / (max - min);

export const RAMPS = {
  arborization: { stops: VIRIDIS, position: linear(0, 100), ticks: ["0%", "50%", "100%"] },
  canopy: { stops: GREENS, position: linear(0, 100), ticks: ["0%", "50%", "100%"] },
  heat: { stops: BLUE_ORANGE, position: linear(-6, 6), ticks: ["−6 °C or less", "City mean", "+6 °C or more"] },
  // Scores are a product of three factors, so most are low. The square root spreads them out.
  priority: { stops: INFERNO, position: (value) => Math.sqrt(Math.max(value, 0) / 100), ticks: ["0", "25", "100"] },
} satisfies Record<string, Ramp>;

export function rampColor(ramp: Ramp, value: number): Rgb {
  const last = ramp.stops.length - 1;
  const position = Math.min(Math.max(ramp.position(value), 0), 1) * last;
  const index = Math.min(Math.floor(position), last - 1);
  const low = ramp.stops[index]!;
  const high = ramp.stops[index + 1]!;
  const mix = (channel: 0 | 1 | 2) => Math.round(low[channel] + (high[channel] - low[channel]) * (position - index));
  return [mix(0), mix(1), mix(2)];
}

/**
 * 3 x 3 bivariate scale, indexed [heat third][canopy third]. Magenta is hot, green is leafy, and
 * lightness rises with both. Every pair of the nine stays distinct under simulated deuteranopia,
 * protanopia and tritanopia (OKLab ΔE of at least 10).
 */
export const BIVARIATE: readonly (readonly Rgb[])[] = [
  ["#3d3d3d", "#43723e", "#38aa2f"].map(hex),
  ["#805182", "#928e8c", "#9dcb90"].map(hex),
  ["#c65ece", "#dea7db", "#f1e9e5"].map(hex),
];

const third = (value: number, [first, second]: readonly [number, number]) => (value < first ? 0 : value < second ? 1 : 2);

export function bivariateColor(
  canopy: number,
  heat: number,
  canopyBreaks: readonly [number, number],
  heatBreaks: readonly [number, number],
): Rgb {
  return BIVARIATE[third(heat, heatBreaks)]![third(canopy, canopyBreaks)]!;
}

export const cssColor = (color: Rgb) => `rgb(${color.join(" ")})`;
export const cssGradient = ({ stops }: Ramp) => `linear-gradient(to right, ${stops.map(cssColor).join(", ")})`;
