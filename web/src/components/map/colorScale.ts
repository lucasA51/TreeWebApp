export type Rgb = readonly [number, number, number];

export interface Ramp {
  stops: readonly Rgb[];
  /** Position of a value along the ramp, from 0 to 1. Results outside that range are clamped. */
  position: (value: number) => number;
  /** Legend labels for the start, middle and end of the ramp. Null where they are words, which depend on the language. */
  ticks: readonly [string, string, string] | null;
}

/** The basemap's land. It shows through the hexagons, so the legends are painted over it too. */
export const LAND = "#1b2127";

const hex = (code: string): Rgb => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16)) as unknown as Rgb;

/** Viridis: perceptually uniform and colorblind-safe. */
const VIRIDIS = ["#440154", "#472c7a", "#3b518b", "#2c718e", "#21908d", "#27ad81", "#5cc863", "#aadc32", "#fde725"].map(hex);
/** Single-hue greens. The low end is olive and clear of the land color, so that bare ground never looks like missing data. */
const GREENS = ["#3a3f33", "#3d6844", "#489055", "#6cb564", "#a9d47c", "#e4f2b1"].map(hex);
/**
 * Blue to orange, the colorblind-safe diverging pair, through a neutral that recedes on dark. The
 * steps are even, so that 2 degrees below the mean looks as strong as 2 degrees above it.
 */
const BLUE_ORANGE = ["#a4ddff", "#50a6e6", "#3571a7", "#414448", "#a05725", "#e5812a", "#fbcb8e"].map(hex);
/** Inferno, but from a near neutral: most hexagons score 0 and should recede. */
const INFERNO = ["#262231", "#57106e", "#8a226a", "#bc3754", "#e45a31", "#f98e09", "#f9cb35", "#fcffa4"].map(hex);

/** Income groups 1 to 5: a single violet, which no layer uses, in steps of even lightness. */
export const INCOME_COLORS: readonly Rgb[] = ["#5a4d86", "#7263a3", "#9382c6", "#b8a9e4", "#e2daff"].map(hex);

const linear = (min: number, max: number) => (value: number) => (value - min) / (max - min);

export const RAMPS = {
  arborization: { stops: VIRIDIS, position: linear(0, 100), ticks: ["0%", "50%", "100%"] },
  canopy: { stops: GREENS, position: linear(0, 100), ticks: ["0%", "50%", "100%"] },
  heat: { stops: BLUE_ORANGE, position: linear(-6, 6), ticks: null },
  // Scores are a product of three factors, so most are low. The square root spreads them out.
  priority: { stops: INFERNO, position: (value) => Math.sqrt(Math.max(value, 0) / 100), ticks: ["0", "25", "100"] },
} satisfies Record<string, Ramp>;

/** Where a value falls on the ramp, from 0 to 1. */
export const rampPosition = (ramp: Ramp, value: number) => Math.min(Math.max(ramp.position(value), 0), 1);

function colorAt(stops: readonly Rgb[], place: number): Rgb {
  const last = stops.length - 1;
  const index = Math.min(Math.floor(place * last), last - 1);
  const low = stops[index]!;
  const high = stops[index + 1]!;
  const mix = (channel: 0 | 1 | 2) => Math.round(low[channel] + (high[channel] - low[channel]) * (place * last - index));
  return [mix(0), mix(1), mix(2)];
}

export const rampColor = (ramp: Ramp, value: number): Rgb => colorAt(ramp.stops, rampPosition(ramp, value));

/** Which of `count` equal steps of the ramp a value falls in. */
export const rampStep = (ramp: Ramp, value: number, count: number) => Math.min(Math.floor(rampPosition(ramp, value) * count), count - 1);
/** The color in the middle of each step. */
export const rampSteps = ({ stops }: Ramp, count: number): Rgb[] =>
  Array.from({ length: count }, (_, step) => colorAt(stops, (step + 0.5) / count));

/**
 * 3 x 3 bivariate scale, indexed by `bivariateClass`. Magenta is hot, green is leafy, and lightness
 * rises with both. The strongest color marks hot, bare ground, and the leafy land that covers most
 * of each city stays quiet. Every pair of the nine is distinct in typical vision and in simulated
 * deuteranopia, protanopia and tritanopia (OKLab ΔE of at least 11, as painted on the map).
 */
export const BIVARIATE: readonly Rgb[] = [
  ["#2f2f37", "#295833", "#377f45"],
  ["#874a91", "#8d958c", "#86c88b"],
  ["#de74e5", "#efbbee", "#fcf3ec"],
].flatMap((row) => row.map(hex));

/**
 * The same scale for income and heat: yellow is hot, violet is high income, as in `INCOME_COLORS`.
 * They stay clear of the heat layer's blue and orange. The strongest yellow marks hot ground where
 * incomes are low. Every pair is as distinct as in `BIVARIATE`, by the same measure.
 */
export const INCOME_HEAT: readonly Rgb[] = [
  ["#2b2b33", "#453e8d", "#6550e5"],
  ["#716128", "#858587", "#a8a0f3"],
  ["#c8a00e", "#d4cf78", "#f9f9f9"],
].flatMap((row) => row.map(hex));

/**
 * The same scale for change since the first period: red lost its green and got hotter, turquoise gained some and got
 * cooler. Most land changed little, so the middle recedes. Every pair is distinct by the same measure (at least 10).
 */
export const CHANGE: readonly Rgb[] = [
  ["#969185", "#3b4688", "#15d7e0"],
  ["#8c3a1a", "#2d3137", "#007576"],
  ["#fd2f1d", "#efab92", "#f0edca"],
].flatMap((row) => row.map(hex));

const third = (value: number, [first, second]: readonly [number, number]) => (value < first ? 0 : value < second ? 1 : 2);

/** 3 x heat third + canopy third. */
export const bivariateClass = (
  canopy: number,
  heat: number,
  canopyBreaks: readonly [number, number],
  heatBreaks: readonly [number, number],
) => 3 * third(heat, heatBreaks) + third(canopy, canopyBreaks);

/** 3 x heat third + income level: groups 1 and 2 are low, 3 is middle, 4 and 5 are high. */
export const incomeHeatClass = (tier: number, heat: number, heatBreaks: readonly [number, number]) => 3 * third(heat, heatBreaks) + third(tier, [3, 4]);

export const cssColor = (color: Rgb) => `rgb(${color.join(" ")})`;
export const cssGradient = ({ stops }: Ramp) => `linear-gradient(to right, ${stops.map(cssColor).join(", ")})`;
