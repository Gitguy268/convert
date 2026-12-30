import type { FileData, FileFormat, FormatHandler } from "../FormatHandler.ts";
import { FormatDefinition } from "../FormatHandler.ts";
import Formats, { Category } from "src/Formats.ts";
import type { ConvertContext } from "src/ui/ProgressStore.ts";
import { type CanvasBundle, blobToCanvas, canvasToBlob, createCanvas } from "src/common/canvas.ts";
import { changeExt } from "src/common/index.ts";
import { NothingToConvertError } from "src/errors.ts";
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import modelUrl from "built/yunet/face_detection_yunet_2023mar.onnx?url";

// its own format, so that picking it is a request to blur faces rather than a plain PNG
const BLURRED_FACES = new FormatDefinition(
  "PNG with faces blurred",
  "noface",
  "png",
  "image/png",
  Category.IMAGE,
);

/** Side length of the square the model takes. */
const SIZE = 640;
const MIN_SCORE = 0.6;
/** Face recognition still matches faces shown in more blocks than this (UniFace, MIT). */
const BLOCKS = 6;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
}

/** Raw model outputs to boxes in model pixels, with the arithmetic of OpenCV's FaceDetectorYN. */
function decode(out: ort.InferenceSession.OnnxValueMapType): Box[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the model's outputs are float32
  const read = (name: string) => out[name].data as Float32Array;
  const boxes: Box[] = [];
  for (const stride of [8, 16, 32]) {
    const cols = SIZE / stride;
    const cls = read(`cls_${stride}`);
    const obj = read(`obj_${stride}`);
    const box = read(`bbox_${stride}`);
    for (let i = 0; i < cols * cols; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
      if (score < MIN_SCORE) continue;
      const width = Math.exp(box[i * 4 + 2]) * stride;
      const height = Math.exp(box[i * 4 + 3]) * stride;
      boxes.push({
        x: ((i % cols) + box[i * 4]) * stride - width / 2,
        y: (Math.floor(i / cols) + box[i * 4 + 1]) * stride - height / 2,
        width,
        height,
        score,
      });
    }
  }
  return dedupe(boxes);
}

/** Keeps the surest of every group of boxes that cover the same face. */
function dedupe(boxes: Box[]): Box[] {
  const kept: Box[] = [];
  for (const a of boxes.toSorted((a, b) => b.score - a.score)) {
    const same = kept.some((b) => {
      const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (w <= 0 || h <= 0) return false;
      const areaA = a.width * a.height;
      const areaB = b.width * b.height;
      return (w * h) / (areaA + areaB - w * h) > 0.3 || (w * h) / Math.min(areaA, areaB) > 0.6;
    });
    if (!same) kept.push(a);
  }
  return kept;
}

/** Evenly spaced starts of tiles that cover `length` with at least a quarter overlap. */
function starts(length: number, tile: number): number[] {
  if (length <= tile) return [0];
  const n = Math.ceil((length - tile) / (tile * 0.75));
  return Array.from({ length: n + 1 }, (_, i) => Math.round((i * (length - tile)) / n));
}

/**
 * Every face in the picture. The model sees 640 px, so a large photo is also searched in
 * overlapping tiles; otherwise the small faces in a group photo are missed.
 */
async function findFaces(
  session: ort.InferenceSession,
  { canvas: image }: CanvasBundle,
  ctx?: ConvertContext,
): Promise<Box[]> {
  const { width, height } = image;
  const longest = Math.max(width, height);
  const areas = [{ x: 0, y: 0, size: longest }];
  if (longest > 1280) {
    // shortcut: at most about 16 tiles, so faces under 1% of a very large photo are missed; use more tiles if that matters
    const size = Math.max(1280, Math.ceil(longest / 3));
    for (const y of starts(height, size)) {
      for (const x of starts(width, size)) areas.push({ x, y, size });
    }
  }

  const view = createCanvas(SIZE, SIZE);
  view.ctx.imageSmoothingQuality = "high";
  const found: Box[] = [];
  for (const [n, area] of areas.entries()) {
    await ctx?.checkpoint();
    const scale = Math.min(1, SIZE / area.size);
    view.ctx.fillRect(0, 0, SIZE, SIZE);
    view.ctx.drawImage(image, -area.x * scale, -area.y * scale, width * scale, height * scale);
    const { data } = view.ctx.getImageData(0, 0, SIZE, SIZE);
    const input = new Float32Array(3 * SIZE * SIZE); // blue, green, red planes, 0-255
    for (let p = 0; p < SIZE * SIZE; p++) {
      for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + p] = data[p * 4 + 2 - c];
    }
    const out = await session.run({
      input: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]),
    });
    for (const f of decode(out)) {
      const x = f.x / scale + area.x;
      const y = f.y / scale + area.y;
      const right = x + f.width / scale;
      const bottom = y + f.height / scale;
      // a face cut by a tile edge is seen whole in the next tile or in the full picture
      const cut =
        n > 0 &&
        ((area.x > 0 && x < area.x + 2) ||
          (area.y > 0 && y < area.y + 2) ||
          (area.x + area.size < width && right > area.x + area.size - 2) ||
          (area.y + area.size < height && bottom > area.y + area.size - 2));
      if (!cut) found.push({ x, y, width: right - x, height: bottom - y, score: f.score });
    }
  }
  return dedupe(found);
}

/** Replaces every face with a few blurred blocks, in an ellipse with room for hair, chin and ears. */
function blur({ canvas, ctx }: CanvasBundle, faces: Box[]) {
  // overlapping faces must both be read from the untouched picture
  const source = createCanvas(canvas.width, canvas.height);
  source.ctx.drawImage(canvas, 0, 0);
  const small = createCanvas();
  for (const f of faces) {
    const cx = f.x + f.width / 2;
    const cy = f.y + f.height / 2;
    const rx = f.width * 0.7;
    const ry = f.height * 0.7;
    const x = Math.max(0, Math.floor(cx - rx) - 1);
    const y = Math.max(0, Math.floor(cy - ry) - 1);
    const width = Math.min(canvas.width, Math.ceil(cx + rx) + 1) - x;
    const height = Math.min(canvas.height, Math.ceil(cy + ry) + 1) - y;
    const block = Math.max(width, height) / BLOCKS;
    small.canvas.width = Math.max(1, Math.round(width / block));
    small.canvas.height = Math.max(1, Math.round(height / block));
    small.ctx.imageSmoothingQuality = "high";
    small.ctx.drawImage(
      source.canvas,
      x,
      y,
      width,
      height,
      0,
      0,
      small.canvas.width,
      small.canvas.height,
    );

    // cut the face out and add the blur in its place, so nothing of it is left where the
    // picture is transparent
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillRect(x, y, width, height);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small.canvas, x, y, width, height);
    ctx.restore();
  }
}

class blurFacesHandler implements FormatHandler {
  public readonly name = "blurFaces";
  public supportedFormats = [
    Formats.PNG.builder("png").from(),
    BLURRED_FACES.builder("png").lossless().to(),
  ];
  public ready = false;

  #session?: Promise<ort.InferenceSession>;

  async init() {
    this.ready = true;
  }

  async doConvert(
    inputFiles: FileData[],
    _inputFormat: FileFormat,
    _outputFormat: FileFormat,
    ctx?: ConvertContext,
  ): Promise<FileData[]> {
    if (!this.#session) {
      ctx?.progress("Loading the face finder...", 0);
      // served by this site instead of the CDN the runtime would otherwise look at
      ort.env.wasm.wasmPaths = { wasm: wasmUrl };
      this.#session = ort.InferenceSession.create(modelUrl, { executionProviders: ["wasm"] });
      this.#session.catch(() => (this.#session = undefined));
    }
    const session = await this.#session;

    const picture = createCanvas();
    const outputFiles: FileData[] = [];
    for (const [i, file] of inputFiles.entries()) {
      await ctx?.checkpoint();
      ctx?.progress(`Blurring faces in ${file.name}...`, i / inputFiles.length);
      await blobToCanvas(picture, file.bytes, "image/png");
      const faces = await findFaces(session, picture, ctx);
      // an unchanged picture must never be handed over as one with blurred faces
      if (!faces.length) throw new NothingToConvertError(`No face was found in ${file.name}.`);
      blur(picture, faces);
      outputFiles.push({
        name: changeExt(file.name, "png", "-noface"),
        bytes: await canvasToBlob(picture, "image/png"),
      });
    }
    return outputFiles;
  }
}

export default blurFacesHandler;
