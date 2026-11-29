/* oxlint-disable typescript/no-unsafe-type-assertion -- test doubles and DOM lookups */
import { afterAll, expect, test } from "bun:test";
import puppeteer from "puppeteer";
import { preview } from "vite";
import type { ConvertOptions } from "../src/Settings.js";

/**
 * The route for files too large to hold in memory (src/common/largeFiles.ts), with a small
 * video handed over the same way: as a blob, which the outputs must come back as too. Runs
 * against dist/, so `bun run build && bun run cache:build` first.
 */

const server = await preview({
  logLevel: "silent",
  preview: { port: 0 },
  plugins: [
    {
      name: "test-resources",
      configurePreviewServer(server) {
        server.middlewares.use("/test", (req, res, next) => {
          Bun.file(`${__dirname}/resources/${req.url!.replaceAll("..", "")}`)
            .bytes()
            .then(
              (bytes) => res.end(bytes),
              () => next(),
            );
        });
      },
    },
  ],
});

const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});
const page = await browser.newPage();
await Promise.all([
  new Promise((resolve) => {
    page.on("console", (msg) => {
      if (msg.text() === "Built initial format list.") resolve(null);
    });
  }),
  page.goto(server.resolvedUrls!.local[0]),
]);

afterAll(async () => {
  await browser.close();
  await server.close();
});

/** Converts doom.mp4, given as a blob, and describes what came back. */
const convert = (mime: string, internal: string, settings: ConvertOptions = {}) =>
  page.evaluate(
    async (mime, internal, settings) => {
      const blob = await (await fetch("/test/doom.mp4")).blob();
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- it has to travel with the page code
      const find = (side: "from" | "to", mime: string, internal?: string) => {
        for (const handler of window.handlerDefs) {
          const format = handler.supportedFormats?.find(
            (f) => f[side] && f.mime === mime && (!internal || f.internal === internal),
          );
          if (format) return { handler, format };
        }
        throw new Error(`no ${side} ${mime}`);
      };
      const result = await window.tryConvertByTraversing(
        [{ name: "doom.mp4", bytes: new Uint8Array(0), blob }],
        find("from", "video/mp4"),
        find("to", mime, internal),
        { settings },
      );
      if (!result) return null;
      const [file] = result.files;
      const head = new Uint8Array((await file.blob?.slice(0, 12).arrayBuffer()) ?? []);
      return {
        handler: result.path.at(-1)!.handler.name,
        inMemory: file.bytes.length,
        size: file.blob?.size ?? 0,
        input: blob.size,
        head: String.fromCharCode(...head),
      };
    },
    mime,
    internal,
    settings,
  );

test("a blob becomes WebM on disk", async () => {
  const out = await convert("video/webm", "webm");
  expect(out?.inMemory).toBe(0);
  expect(out!.size).toBeGreaterThan(1000);
  // the EBML header of Matroska and WebM
  expect(out!.head.startsWith("\x1a\x45\xdf\xa3")).toBe(true);
}, 120_000);

test("FFmpeg reads a blob slice by slice and writes AVI to disk", async () => {
  const out = await convert("video/x-msvideo", "avi");
  expect(out?.handler).toBe("FFmpeg");
  expect(out!.size).toBeGreaterThan(1000);
  expect(out!.head).toStartWith("RIFF");
  expect(out!.head.slice(8)).toBe("AVI ");
}, 120_000);

test("a blob is cut without re-encoding", async () => {
  const out = await convert("video/mp4", "mp4", { copyStreams: true, end: 1 });
  expect(out?.handler).toBe("FFmpeg");
  expect(out!.size).toBeGreaterThan(1000);
  expect(out!.size).toBeLessThan(out!.input);
  expect(out!.head.slice(4, 8)).toBe("ftyp");
}, 120_000);

test("a format that needs the whole file in memory has no route for a blob", async () => {
  expect(await convert("application/zip", "zip")).toBeNull();
}, 120_000);
