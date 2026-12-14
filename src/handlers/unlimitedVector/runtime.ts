import * as ort from "onnxruntime-web/webgpu";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

import { modelFile } from "src/localModels/store.ts";
import { Detokenizer, type Vocab } from "./detokenize.ts";

/**
 * Unlimited-Vector (Baidu Unlimited-SVG's encoder and decoder, plus a chart head) on WebGPU.
 * The graphs are languel/Unlimited-SVG-WebGPU's conversion: the encoder takes the picture padded
 * to 2048 × 2048 and gives 1057 embeddings; the decoder is a mixture-of-experts language model
 * with a key/value cache that writes the SVG one token at a time.
 */

const ID = "unlimitedVector";
const LAYERS = 12;
const HIDDEN = 1280;
const BOS = 0;
const EOS = 1;
/** " SVG:", the end of the prompt, after the picture. */
const SUFFIX = [125430, 28];
export const INPUT = 2048;
export const CHART_INPUT = 512;

let configured = false;
function configure() {
  if (configured) return;
  // served by this site instead of the CDN the runtime would otherwise look at
  ort.env.wasm.wasmPaths = { wasm: wasmUrl };
  configured = true;
}

const blobUrl = async (role: string) => URL.createObjectURL(await modelFile(ID, role));

/** A session for one graph and its external weight files, all read from OPFS. */
async function session(
  graph: string,
  data: string[],
  options: ort.InferenceSession.SessionOptions = {},
) {
  configure();
  const urls = await Promise.all(data.map(blobUrl));
  try {
    const bytes = new Uint8Array(await (await modelFile(ID, graph)).arrayBuffer());
    return await ort.InferenceSession.create(bytes, {
      executionProviders: ["webgpu"],
      externalData: data.map((path, i) => ({ path, data: urls[i] })),
      ...options,
    });
  } finally {
    urls.forEach((u) => URL.revokeObjectURL(u));
  }
}

const float32 = (tensor: ort.Tensor) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every output of these graphs is float32
  return tensor.data as Float32Array;
};

/** The 1057 picture embeddings, from planar RGB in -1..1 at 2048 × 2048. */
export async function encode(pixels: Float32Array): Promise<Float32Array> {
  const s = await session("encoder_fp16.onnx", ["encoder_fp16.onnx.data"]);
  try {
    const out = await s.run({
      pixel_values: new ort.Tensor("float32", pixels, [1, 3, INPUT, INPUT]),
    });
    return float32(out.image_embeds);
  } finally {
    await s.release();
  }
}

/** The chart head's nine layout scores, from planar RGB in -1..1 at 512 × 512. */
export async function chartLayout(pixels: Float32Array): Promise<Float32Array> {
  const s = await session("chart_encoder.onnx", ["chart_encoder.onnx.data"]);
  try {
    const out = await s.run({
      pixels: new ort.Tensor("float32", pixels, [1, 3, CHART_INPUT, CHART_INPUT]),
    });
    return float32(out.layout);
  } finally {
    await s.release();
  }
}

/** The regressor's height corrections for edge features of n marks (17 numbers each). */
export async function chartOffsets(
  features: Float32Array,
  n: number,
  bar: boolean,
): Promise<Float32Array> {
  configure();
  const bytes = new Uint8Array(await (await modelFile(ID, "chart_offset.onnx")).arrayBuffer());
  const s = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  try {
    const edges = new Float32Array(n * 16);
    for (let k = 0; k < n; k++) edges.set(features.subarray(k * 17 + 1, k * 17 + 17), k * 16);
    const out = await s.run({ edges: new ort.Tensor("float32", edges, [n, 16]) });
    return float32(bar ? out.bar : out.line);
  } finally {
    await s.release();
  }
}

export interface DecodeOptions {
  maxTokens: number;
  /** Called every few tokens with the count; may pause or stop the conversion. */
  onTokens?: (count: number) => Promise<void> | void;
}

/**
 * Greedy decoding after the prompt [BOS, picture, " SVG:"]: the most likely token every step,
 * until the end token or the budget. Returns the text.
 */
export async function generate(
  image: Float32Array,
  { maxTokens, onTokens }: DecodeOptions,
): Promise<string> {
  const [embed, scales, vocab] = await Promise.all([
    modelFile(ID, "embed_int8.bin").then(async (f) => new Int8Array(await f.arrayBuffer())),
    modelFile(ID, "embed_scales.bin").then(async (f) => new Float32Array(await f.arrayBuffer())),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the vocabulary file of the model repo
    modelFile(ID, "vocab.json").then(async (f) => JSON.parse(await f.text()) as Vocab),
  ]);
  const embedInto = (out: Float32Array, at: number, id: number) => {
    const scale = scales[id];
    for (let h = 0; h < HIDDEN; h++) out[at * HIDDEN + h] = embed[id * HIDDEN + h] * scale;
  };

  const presents = Array.from({ length: LAYERS }, (_, l) => [
    `present.${l}.key`,
    `present.${l}.value`,
  ]).flat();
  const decoder = await session("decoder.onnx", ["decoder.onnx.data0", "decoder.onnx.data1"], {
    // the cache stays on the GPU between steps; only the logits come back
    preferredOutputLocation: Object.fromEntries([
      ["logits", "cpu"],
      ...presents.map((n) => [n, "gpu-buffer"]),
    ]),
  });

  const text = new Detokenizer(vocab);
  let past: Record<string, ort.Tensor> = {};
  for (let l = 0; l < LAYERS; l++) {
    for (const kind of ["key", "value"]) {
      past[`past_key_values.${l}.${kind}`] = new ort.Tensor(
        "float32",
        new Float32Array(0),
        [1, 10, 0, 128],
      );
    }
  }
  const tokens = image.length / HIDDEN;
  let inputs = new Float32Array((tokens + 1 + SUFFIX.length) * HIDDEN);
  embedInto(inputs, 0, BOS);
  inputs.set(image, HIDDEN);
  SUFFIX.forEach((id, i) => embedInto(inputs, tokens + 1 + i, id));

  let answer = "";
  try {
    for (let step = 0; step < maxTokens; step++) {
      const out = await decoder.run({
        inputs_embeds: new ort.Tensor("float32", inputs, [1, inputs.length / HIDDEN, HIDDEN]),
        ...past,
      });
      const logits = float32(out.logits);
      let next = 0;
      for (let v = 1; v < logits.length; v++) if (logits[v] > logits[next]) next = v;
      for (const t of Object.values(past)) t.dispose();
      past = Object.fromEntries(
        presents.map((n) => [n.replace("present", "past_key_values"), out[n]]),
      );
      if (next === EOS) break;
      answer += text.push(next);
      // the SVG is complete: whatever follows is not part of it
      if (/<\/svg\s*>\s*$/.test(answer)) break;
      inputs = new Float32Array(HIDDEN);
      embedInto(inputs, 0, next);
      if (step % 16 === 15) await onTokens?.(step + 1);
    }
  } finally {
    for (const t of Object.values(past)) t.dispose();
    await decoder.release();
  }
  return answer;
}

export const hasWebGpu = async () => !!(await navigator.gpu?.requestAdapter().catch(() => null));
