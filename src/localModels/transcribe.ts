// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: 2026 Lucas Van De Weerd
import { env, pipeline } from "@huggingface/transformers";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

import { MODELS, modelFile } from "./store.ts";

/**
 * Speech to timed words with Cohere Transcribe 2 Nano on transformers.js. The model's files come
 * from this site's own store (OPFS), where they were checked, and never from the network.
 */

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Transcriber {
  /** The words of at most 30 seconds of 16 kHz mono sound, timed from its start. */
  listen(samples: Float32Array): Promise<{ text: string; words: Word[] }>;
  /** Frees the model's memory. */
  close(): Promise<void>;
}

const ID = "cohere";

const store = {
  async match(request: string) {
    const path = request.split("?")[0];
    const file = MODELS[ID].files.find((f) => path.endsWith(`/${ID}/${f.path}`));
    if (!file) return undefined;
    return new Response(await modelFile(ID, file.role), {
      headers: { "Content-Length": String(file.size) },
    });
  },
  async put() {},
};

export async function loadTranscriber(): Promise<Transcriber> {
  // served by this site instead of the CDN the runtime would otherwise look at
  env.backends.onnx.wasm!.wasmPaths = { wasm: wasmUrl };
  // "local" files are looked up in the custom cache first, and all of them are there
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.useBrowserCache = false;
  env.useCustomCache = true;
  env.customCache = store;
  const device = (await navigator.gpu?.requestAdapter()) ? "webgpu" : "wasm";
  const model = await pipeline("automatic-speech-recognition", ID, { dtype: "q4", device });
  return {
    async listen(samples) {
      const { text, chunks = [] } = await model(samples, {
        return_timestamps: "word",
        transcript_mode: "clean", // subtitles leave out the "uh" and the false starts
      });
      return {
        text,
        words: chunks.map((c) => ({ text: c.text, start: c.timestamp[0], end: c.timestamp[1] })),
      };
    },
    close: () => model.dispose(),
  };
}
