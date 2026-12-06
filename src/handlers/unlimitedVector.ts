import type { FileData, FileFormat, FormatHandler } from "../FormatHandler.ts";
import { FormatDefinition } from "../FormatHandler.ts";
import Formats, { Category } from "src/Formats.ts";
import type { ConvertContext } from "src/ui/ProgressStore.ts";
import { createCanvas } from "src/common/canvas.ts";
import { changeExt, encode } from "src/common/index.ts";
import { numberOption } from "src/Settings.ts";
import {
  chartHeights,
  chartLayouts,
  drawChart,
  edgeFeatures,
  extractSvg,
  isSafeSvg,
  paint,
  rasterScore,
} from "./unlimitedVector/select.ts";

/**
 * Picture to editable SVG with Unlimited-Vector (Lucasgitguy-co/Unlimited-Vector): Baidu's
 * Unlimited-SVG redraws the picture as SVG code, and on square pictures a small chart head
 * proposes clean bar and line charts and keeps one if it matches better. Runs on WebGPU; the
 * page downloads the 3.4 GB model once, after asking (src/ui/components/ModelDialog).
 */

// its own format, so only picking it starts a 3.4 GB model, never a plain PNG → SVG route
export const UNLIMITED_VECTOR_SVG = new FormatDefinition(
  "SVG redrawn by AI (Unlimited-Vector, local)",
  "svg-unlimited-vector",
  "svg",
  "image/svg+xml",
  [Category.IMAGE, Category.VECTOR],
);

type Bitmap = ImageBitmap;

/** The picture flattened onto white, as the model was trained. */
function onWhite(image: Bitmap, w: number, h: number, x = 0, y = 0, size?: number) {
  const { canvas, ctx } = createCanvas(size ?? w, size ?? h);
  ctx.imageSmoothingQuality = "high";
  if (size) {
    ctx.fillStyle = "rgb(127,127,127)";
    ctx.fillRect(0, 0, size, size);
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, w, h);
  ctx.drawImage(image, x, y, w, h);
  return { canvas, ctx };
}

/** Planar RGB in -1..1, which both encoders take. */
function planar(rgba: Uint8ClampedArray) {
  const n = rgba.length / 4;
  const out = new Float32Array(3 * n);
  for (let p = 0; p < n; p++)
    for (let c = 0; c < 3; c++) out[c * n + p] = rgba[p * 4 + c] / 127.5 - 1;
  return out;
}

const pixelsAt = (source: CanvasImageSource, size: number) => {
  const { ctx } = createCanvas(size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(source, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
};

/** An SVG drawn at 256 × 256 on white, the way the chart head compares candidates. */
async function render(svg: string): Promise<Uint8ClampedArray | null> {
  const sized = svg.replace(
    /<svg\b([^>]*)>/,
    (_, attrs: string) =>
      `<svg${attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/g, "")} width="256" height="256">`,
  );
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return pixelsAt(img, 256);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

class unlimitedVectorHandler implements FormatHandler {
  public readonly name = "unlimitedVector";
  public supportedFormats = [
    Formats.PNG.builder("png").from(),
    Formats.JPEG.builder("jpeg").from(),
    Formats.WEBP.builder("webp").from(),
    UNLIMITED_VECTOR_SVG.builder("svg")
      .options({
        maxTokens: {
          type: "number",
          label: "Longest SVG (tokens)",
          min: 512,
          max: 30000,
          integer: true,
        },
      })
      .to(),
  ];
  public ready = false;
  // on the page: candidates are drawn through an <img>, which a worker doesn't have
  public offload = false;

  async init() {
    this.ready = true;
  }

  async doConvert(
    inputFiles: FileData[],
    _inputFormat: FileFormat,
    _outputFormat: FileFormat,
    ctx?: ConvertContext,
  ): Promise<FileData[]> {
    const runtime = await import("./unlimitedVector/runtime.ts");
    if (!(await runtime.hasWebGpu())) {
      throw new Error(
        "Unlimited-Vector needs WebGPU (Chrome or Edge 113+, Safari 26+) and about 4 GB of graphics memory.",
      );
    }
    const maxTokens = numberOption(ctx?.options, "maxTokens") ?? 8192;
    const outputFiles: FileData[] = [];

    for (const [i, file] of inputFiles.entries()) {
      const share = (part: number) => (i + part) / inputFiles.length;
      await ctx?.checkpoint();
      ctx?.progress(`Reading ${file.name}...`, share(0));
      const image = await createImageBitmap(new Blob([file.bytes]));
      const { width: w, height: h } = image;

      // padded to 2048 × 2048 in gray, the picture centered at its own aspect
      const scale = runtime.INPUT / Math.max(w, h);
      const [sw, sh] = [Math.round(w * scale), Math.round(h * scale)];
      const padded = onWhite(
        image,
        sw,
        sh,
        (runtime.INPUT - sw) >> 1,
        (runtime.INPUT - sh) >> 1,
        runtime.INPUT,
      );
      const embeds = await runtime.encode(
        planar(padded.ctx.getImageData(0, 0, runtime.INPUT, runtime.INPUT).data),
      );

      await ctx?.checkpoint();
      ctx?.progress(`Drawing ${file.name} as SVG...`, share(0.1));
      const answer = await runtime.generate(embeds, {
        maxTokens,
        onTokens: async (count) => {
          ctx?.progress(
            `Drawing ${file.name} as SVG: ${count} tokens...`,
            share(0.1 + (0.8 * count) / maxTokens),
          );
          await ctx?.checkpoint();
        },
      });
      let svg = extractSvg(answer);
      if (!svg) {
        throw new Error(
          `The model did not finish an SVG for ${file.name} within ${maxTokens} tokens. Raise "Longest SVG".`,
        );
      }

      if (w === h) {
        ctx?.progress(`Checking whether ${file.name} is a simple chart...`, share(0.9));
        svg = await this.#bestChart(runtime, onWhite(image, w, h).canvas, svg);
      }
      image.close();
      if (!isSafeSvg(svg)) {
        throw new Error(
          `The SVG for ${file.name} embeds pictures, scripts or outside links, so it was not kept.`,
        );
      }
      outputFiles.push({ name: changeExt(file.name, "svg"), bytes: encode(svg) });
    }
    return outputFiles;
  }

  /** modeling_unlimited_vector.py's select_svg: keep a chart candidate only if it redraws better. */
  async #bestChart(
    runtime: typeof import("./unlimitedVector/runtime.ts"),
    picture: HTMLCanvasElement | OffscreenCanvas,
    svg: string,
  ) {
    const reference = pixelsAt(picture, 256);
    const decoded = isSafeSvg(svg) ? await render(svg) : null;
    let best = decoded ? rasterScore(reference, decoded) : -1;
    let choice = svg;
    const layouts = chartLayouts(
      await runtime.chartLayout(planar(pixelsAt(picture, runtime.CHART_INPUT))),
    );
    if (!layouts.length) return choice;
    const at512 = pixelsAt(picture, 512);
    const color = paint(reference);
    for (const { bar, n } of layouts) {
      const features = edgeFeatures(at512, n, bar);
      const candidate = drawChart(
        chartHeights(features, await runtime.chartOffsets(features, n, bar)),
        bar,
        color,
      );
      const drawn = await render(candidate);
      const score = drawn ? rasterScore(reference, drawn) : -1;
      if (score > best + 0.002) [best, choice] = [score, candidate];
    }
    return choice;
  }
}

export default unlimitedVectorHandler;
