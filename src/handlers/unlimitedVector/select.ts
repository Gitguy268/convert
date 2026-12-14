/**
 * Unlimited-Vector's chart readout, ported from its modeling_unlimited_vector.py: on a square
 * picture the chart head proposes simple bar or line charts, and one replaces the decoder's SVG
 * only if it redraws the picture better. Pure functions on RGBA bytes, so they run in tests.
 */

/** Where the chart head puts its 3 to 6 values on the 128-unit canvas. */
export const xPositions = (n: number) =>
  Array.from({ length: n }, (_, i) => 16 + Math.trunc((i * 96) / (n - 1)));

const median = (values: number[]) => {
  const s = values.toSorted((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const clip = (v: number) => Math.min(32, Math.max(-32, v));

/**
 * Stroke-edge features for each value, from the picture at 512 × 512: where ink starts and ends
 * in eight columns around each mark. Row 0 of the result is the estimate, the rest go to the
 * regressor that corrects it.
 */
export function edgeFeatures(rgba512: Uint8ClampedArray, n: number, bar: boolean): Float32Array {
  const ink = (x: number, y: number) => {
    const i = (y * 512 + x) * 4;
    return Math.min(rgba512[i], rgba512[i + 1], rgba512[i + 2]) < 175;
  };
  const out = new Float32Array(n * 17);
  xPositions(n).forEach((x, k) => {
    const low: number[] = [];
    const high: number[] = [];
    for (const dx of [-12, -8, -4, -1, 0, 3, 7, 11]) {
      const col = 4 * x + dx;
      let first = -1;
      let last = -1;
      for (let y = 32; y < 430; y++) {
        if (ink(col, y)) {
          if (first < 0) first = y;
          last = y;
        }
      }
      low.push(first < 0 ? 64 : first / 4);
      high.push(last < 0 ? 64 : (last + 1) / 4);
    }
    const center = bar
      ? median(low.slice(2, 6))
      : (median(low.slice(2, 6)) + median(high.slice(2, 6))) / 2;
    out.set(
      [center, ...low.map((v) => clip(v - center)), ...high.map((v) => clip(v - center))],
      k * 17,
    );
  });
  return out;
}

/** The chart's fill: the commonest dark-enough color in the plot area of the 256 × 256 picture. */
export function paint(rgba256: Uint8ClampedArray): string {
  const counts = new Map<number, number>();
  for (let y = 20; y < 218; y++) {
    for (let x = 25; x < 240; x++) {
      const i = (y * 256 + x) * 4;
      const [r, g, b] = [rgba256[i], rgba256[i + 1], rgba256[i + 2]];
      if (Math.min(r, g, b) >= 180) continue;
      const key = (r << 16) | (g << 8) | b;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  if (!counts.size) return "#111827";
  // ties go to the smallest color, as numpy's unique + argmax does
  let best = -1;
  let most = 0;
  for (const [key, n] of counts)
    if (n > most || (n === most && key < best)) [best, most] = [key, n];
  return "#" + best.toString(16).padStart(6, "0");
}

/** The SVG for one proposed chart, exactly as the Python draws it. */
export function drawChart(ys: number[], bar: boolean, color: string): string {
  const xs = xPositions(ys.length);
  const marks = bar
    ? xs.map(
        (x, i) =>
          `<rect x="${x - 5}" y="${ys[i]}" width="10" height="${112 - ys[i]}" fill="${color}"/>`,
      )
    : [
        `<polyline points="${xs.map((x, i) => `${x},${ys[i]}`).join(" ")}" fill="none" stroke="${color}" stroke-width="4"/>`,
        ...xs.map((x, i) => `<circle cx="${x}" cy="${ys[i]}" r="4" fill="${color}"/>`),
      ];
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path d="M8 8V112H120" fill="none" stroke="#111827" stroke-width="2"/>' +
    marks.join("") +
    "</svg>"
  );
}

/** The layout classes, best first, that propose a chart: class 8 means "not a chart". */
export function chartLayouts(logits: ArrayLike<number>): { bar: boolean; n: number }[] {
  return [...Array.from(logits).keys()]
    .toSorted((a, b) => logits[b] - logits[a])
    .slice(0, 3)
    .filter((label) => label !== 8)
    .map((label) => ({ bar: label >= 4, n: (label % 4) + 3 }));
}

/** Heights from the estimate and the regressor's correction, rounded onto the plot. */
export const chartHeights = (features: Float32Array, offsets: ArrayLike<number>) =>
  Array.from(offsets, (o, k) => Math.min(108, Math.max(8, Math.round(features[k * 17] + o))));

/** The SVG in a model's answer, or "" if it never finished one. */
export const extractSvg = (text: string) => /<svg\b[\s\S]*?<\/svg\s*>/.exec(text)?.[0] ?? "";

/**
 * Whether an SVG is self-contained: no embedded pictures, scripts or foreign HTML, and nothing
 * fetched from elsewhere. The same rule the model's evaluation used; anything else is refused.
 */
export function isSafeSvg(svg: string): boolean {
  if (!svg) return false;
  if (/<\s*(image|script|foreignObject)\b/i.test(svg)) return false;
  if (/\son\w+\s*=/i.test(svg)) return false;
  return !/(?:href\s*=\s*["'](?!#)|@import|url\(\s*[^#\s])/i.test(svg);
}

/**
 * How well a rendering redraws the picture, both 256 × 256 on white: overlap of the inked
 * pixels minus the mean color error.
 */
export function rasterScore(reference: Uint8ClampedArray, rendered: Uint8ClampedArray): number {
  let both = 0;
  let either = 0;
  let error = 0;
  const pixels = reference.length / 4;
  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    const a = Math.min(reference[i], reference[i + 1], reference[i + 2]) < 225;
    const b = Math.min(rendered[i], rendered[i + 1], rendered[i + 2]) < 225;
    if (a && b) both++;
    if (a || b) either++;
    for (let c = 0; c < 3; c++) error += Math.abs(reference[i + c] - rendered[i + c]);
  }
  return both / Math.max(1, either) - error / (pixels * 3) / 255;
}
