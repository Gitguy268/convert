import { expect, test } from "bun:test";
import {
  chartHeights,
  chartLayouts,
  drawChart,
  edgeFeatures,
  extractSvg,
  isSafeSvg,
  paint,
  rasterScore,
} from "src/handlers/unlimitedVector/select.ts";
import fixture from "../resources/unlimitedVector.json";

/** Expected values come from modeling_unlimited_vector.py itself (make_fixture.py in the model repo). */

type Rect = (number | number[])[];

function picture(size: number, rects: Rect[]) {
  const out = new Uint8ClampedArray(size * size * 4).fill(255);
  for (const rect of rects) {
    const [x0, y0, x1, y1] = rect.slice(0, 4).map(Number);
    const color = rect[4];
    if (!Array.isArray(color)) throw new TypeError("a rectangle ends with its color");
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.set(color, (y * size + x) * 4);
  }
  return out;
}

test("edge features match the Python", () => {
  for (const c of fixture.edges) {
    const got = Array.from(edgeFeatures(picture(512, c.rects), c.n, c.bar));
    got.forEach((v, i) => expect(v).toBeCloseTo(c.features[i], 4));
  }
});

test("paint picks the same color as the Python", () => {
  for (const c of fixture.paint) expect(paint(picture(256, c.rects))).toBe(c.color);
});

test("charts are drawn character for character the same", () => {
  for (const c of fixture.draw) expect(drawChart(c.ys, c.bar, c.color)).toBe(c.svg);
});

test("raster score matches compare_raster", () => {
  const { ref, pred, value } = fixture.score;
  expect(rasterScore(picture(256, ref), picture(256, pred))).toBeCloseTo(value, 6);
});

test("layouts: top three, without the not-a-chart class", () => {
  expect(chartLayouts([0, 5, 0, 0, 9, 0, 0, 0, 7])).toEqual([
    { bar: true, n: 3 },
    { bar: false, n: 4 },
  ]);
  expect(
    chartHeights(
      Float32Array.from([50, ...Array(16).fill(0), 200, ...Array(16).fill(0)]),
      [1.4, 3],
    ),
  ).toEqual([51, 108]);
});

test("only self-contained SVGs are kept", () => {
  expect(extractSvg('noise <svg viewBox="0 0 1 1"><path d="M0 0"/></svg> more')).toBe(
    '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>',
  );
  expect(extractSvg("<svg><path")).toBe("");
  expect(isSafeSvg('<svg><use href="#a"/><path fill="url(#g)"/></svg>')).toBe(true);
  for (const bad of [
    '<svg><image href="x.png"/></svg>',
    "<svg><script>alert(1)</script></svg>",
    "<svg><foreignObject/></svg>",
    '<svg><use href="https://example.com/a.svg#b"/></svg>',
    '<svg><style>@import "x.css";</style></svg>',
    '<svg><path fill="url(https://example.com/x)"/></svg>',
    '<svg onload="alert(1)"></svg>',
    "",
  ])
    expect(isSafeSvg(bad)).toBe(false);
});

test("token ids decode to the tokenizer's own text", async () => {
  const { Detokenizer } = await import("src/handlers/unlimitedVector/detokenize.ts");
  const data = (await import("../resources/unlimitedVectorTokens.json")).default;
  const tokens: (string | null)[] = [];
  for (const [id, token] of Object.entries(data.tokens)) tokens[Number(id)] = token;
  const text = new Detokenizer({ tokens, special: data.special as Record<string, string> });
  expect(data.ids.map((id) => text.push(id)).join("")).toBe(data.text);
});
