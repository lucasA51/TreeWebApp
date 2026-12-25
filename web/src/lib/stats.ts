export interface Correlation {
  n: number;
  pearson: number;
  spearman: number;
  r2: number;
  /** Least-squares line: y = intercept + slope * x. */
  slope: number;
  intercept: number;
  /** The lowest and highest x: the line says nothing beyond them. */
  xRange: [number, number];
}

export const MIN_POINTS = 3; // any two points lie exactly on a line

function leastSquares(x: Float64Array, y: Float64Array) {
  const n = x.length;
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i++) {
    meanX += x[i]! / n;
    meanY += y[i]! / n;
  }
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - meanX;
    const dy = y[i]! - meanY;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const slope = xy / xx;
  return { r: xy / Math.sqrt(xx * yy), slope, intercept: meanY - slope * meanX };
}

/** Ranks from 1. Equal values share the average of the ranks they span. */
export function ranks(values: Float64Array): Float64Array {
  const order = Uint32Array.from(values, (_, i) => i).sort((a, b) => values[a]! - values[b]!);
  const result = new Float64Array(values.length);
  for (let start = 0; start < order.length; ) {
    let end = start + 1;
    while (end < order.length && values[order[end]!] === values[order[start]!]) end++;
    for (let i = start; i < end; i++) result[order[i]!] = (start + 1 + end) / 2;
    start = end;
  }
  return result;
}

/** Null when there are too few points, or when x or y never varies. */
export function correlate(x: Float64Array, y: Float64Array): Correlation | null {
  const varies = (values: Float64Array) => values.some((value) => value !== values[0]);
  if (x.length < MIN_POINTS || !varies(x) || !varies(y)) return null;
  const { r, slope, intercept } = leastSquares(x, y);
  return {
    n: x.length,
    pearson: r,
    spearman: leastSquares(ranks(x), ranks(y)).r,
    r2: r * r,
    slope,
    intercept,
    xRange: [x.reduce((a, b) => Math.min(a, b)), x.reduce((a, b) => Math.max(a, b))],
  };
}
