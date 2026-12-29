// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: 2026 Lucas Van De Weerd
import * as ort from "onnxruntime-web/webgpu";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

import { modelFile, type ModelId } from "src/localModels/store.ts";

/**
 * The light upscaling models that RePixel offers (https://github.com/juansebsol/re-pixel), as
 * ONNX files on WebGPU. A picture goes through in overlapping tiles that are blended into each
 * other, because two of the models look at a whole tile at once and would leave seams.
 */

const TILE = 384;
const OVERLAP = 32;
/** What browsers can hold in one canvas: pixels a side, and pixels in all. */
const MAX_SIDE = 16384;
const MAX_AREA = 2 ** 28;

/** Where tiles start along a side: they overlap by at least {@link OVERLAP} and end on its end. */
export function tileStarts(size: number): number[] {
  const starts = [0];
  while (starts.at(-1)! + TILE < size)
    starts.push(Math.min(starts.at(-1)! + TILE - OVERLAP, size - TILE));
  return starts;
}

/** The same shape as the WebSR upscaler in upscale.ts: `render` draws a source on `canvas`. */
export async function createOnnxUpscaler(id: ModelId, file: string, scale: number) {
  if (!(await navigator.gpu?.requestAdapter())) {
    throw new Error("Upscaling needs WebGPU, which this browser or device does not offer.");
  }
  // served by this site instead of the CDN the runtime would otherwise look at
  ort.env.wasm.wasmPaths = { wasm: wasmUrl };
  const session = await ort.InferenceSession.create(
    new Uint8Array(await (await modelFile(id, file)).arrayBuffer()),
    { executionProviders: ["webgpu"] },
  );
  const canvas = new OffscreenCanvas(1, 1);

  const check = (width: number, height: number) => {
    if (Math.max(width, height) * scale > MAX_SIDE || width * height * scale * scale > MAX_AREA) {
      const area = Math.floor(MAX_AREA / scale / scale / 1e6);
      throw new Error(
        `${width} × ${height} is too large to upscale ${scale}× here: the limit is ${MAX_SIDE / scale} pixels a side and ${area} megapixels in all.`,
      );
    }
  };

  /** One tile of the picture, enlarged. */
  const enlarge = async ({ data, width, height }: ImageData) => {
    const n = width * height;
    const input = new Float32Array(3 * n);
    for (let p = 0; p < n; p++)
      for (let c = 0; c < 3; c++) input[c * n + p] = data[p * 4 + c] / 255;
    const { enlarged } = await session.run({
      image: new ort.Tensor("float32", input, [1, 3, height, width]),
    });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the models' output is float32
    const values = enlarged.data as Float32Array;
    const out = new ImageData(width * scale, height * scale);
    const m = n * scale * scale;
    // a Uint8ClampedArray rounds and clamps by itself
    for (let p = 0; p < m; p++) {
      for (let c = 0; c < 3; c++) out.data[p * 4 + c] = values[c * m + p] * 255;
      out.data[p * 4 + 3] = 255;
    }
    enlarged.dispose();
    return out;
  };

  const render = async (
    source: ImageBitmap | VideoFrame,
    onTile?: (done: number) => Promise<void>,
  ) => {
    const [width, height] =
      source instanceof ImageBitmap
        ? [source.width, source.height]
        : [source.displayWidth, source.displayHeight];
    const original = new OffscreenCanvas(width, height);
    const read = original.getContext("2d", { willReadFrequently: true })!;
    read.drawImage(source, 0, 0);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d")!;
    const fade = OVERLAP * scale;
    const columns = tileStarts(width);
    const rows = tileStarts(height);
    let done = 0;
    for (const y of rows) {
      for (const x of columns) {
        const picture = await enlarge(
          read.getImageData(x, y, Math.min(TILE, width), Math.min(TILE, height)),
        );
        const tile = new OffscreenCanvas(picture.width, picture.height);
        const paint = tile.getContext("2d")!;
        paint.putImageData(picture, 0, 0);
        // fades in over the tiles already drawn to its left and above it
        paint.globalCompositeOperation = "destination-in";
        for (const [needed, toX, toY] of [
          [x > 0, fade, 0],
          [y > 0, 0, fade],
        ] as const) {
          if (!needed) continue;
          const gradient = paint.createLinearGradient(0, 0, toX, toY);
          gradient.addColorStop(0, "transparent");
          gradient.addColorStop(1, "#000");
          paint.fillStyle = gradient;
          paint.fillRect(0, 0, tile.width, tile.height);
        }
        ctx.drawImage(tile, x * scale, y * scale);
        await onTile?.(++done / (rows.length * columns.length));
      }
    }
  };

  return { canvas, upscaler: { render, destroy: () => session.release() }, check };
}
