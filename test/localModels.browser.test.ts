/* oxlint-disable typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- test doubles and DOM lookups */
import { afterAll, expect, test } from "bun:test";
import puppeteer from "puppeteer";
import { preview } from "vite";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

/**
 * The model tools end to end, the way a reader uses them: drop a file, pick the tool,
 * let the model dialog download the model, and read the file that comes out.
 *
 * Gated, because the models are 0.75 to 1.8 GB: set MODEL_E2E=1 and MODEL_DIR to a folder
 * with the files of src/localModels/models.json under their paths, and MEDIA_DIR to one with receipt.jpg
 * (xiaomi-research/Xiaomi-OCR-0's example), jfk.wav (whisper.cpp's sample), flowchart.png and
 * chart.png (a square bar chart, e.g. chart-60000 of Unlimited-Vector's confirmation set),
 * lighthouse.mp4 (27 seconds, a voice that says the word "lighthouse") and portrait.jpg
 * (1067 × 1600, RePixel's samples/sample-compressed.jpg).
 * The files are served by the preview server instead of Hugging Face, but go through the same
 * download, the same check of every 64 MiB and the same OPFS store. Needs WebGPU, so it runs
 * Chromium with --enable-unsafe-webgpu --use-angle=metal (macOS).
 */

const enabled = process.env.MODEL_E2E === "1" && !!process.env.MODEL_DIR && !!process.env.MEDIA_DIR;
const run = enabled ? test : test.skip;
const MODEL_DIR = process.env.MODEL_DIR ?? "";
const MEDIA_DIR = process.env.MEDIA_DIR ?? "";
const work = join(import.meta.dir, "..", ".cache", "model-e2e");

let server: Awaited<ReturnType<typeof preview>> | undefined;
let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;

async function start() {
  if (browser) return browser;
  server = await preview({
    logLevel: "silent",
    preview: { port: 0 },
    plugins: [
      {
        name: "test-models",
        configurePreviewServer(s) {
          s.middlewares.use("/test-models", (req, res, next) => {
            const file = Bun.file(
              join(MODEL_DIR, decodeURIComponent(req.url!.slice(1)).replaceAll("..", "")),
            );
            file.exists().then((ok) => {
              if (!ok) return next();
              res.setHeader("Content-Length", String(file.size));
              res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
              // streamed: a whole GGUF in memory would be 1 GB
              const reader = file.stream().getReader();
              const pump = (): Promise<void> =>
                reader.read().then(({ value, done }) => {
                  if (done) return void res.end();
                  if (!res.write(value))
                    return new Promise<void>((r) => res.once("drain", () => r(pump())));
                  return pump();
                });
              void pump();
            });
          });
        },
      },
    ],
  });
  rmSync(join(work, "downloads"), { recursive: true, force: true });
  mkdirSync(join(work, "downloads"), { recursive: true });
  browser = await puppeteer.launch({
    headless: true,
    // a profile of its own, so a model downloaded once stays for the next run
    userDataDir: join(work, "profile"),
    args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--no-sandbox"],
    protocolTimeout: 20 * 60_000,
  });
  return browser;
}

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 60_000);

/** Drops a file on the app, picks a tool by its label, converts, and returns the download. */
async function useTool(
  file: string,
  tool: string,
  expectName: RegExp,
  settings: Record<string, string> = {},
) {
  const page = await (await start()).newPage();
  const cdp = await page.createCDPSession();
  await cdp.send("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: join(work, "downloads"),
  });
  await page.evaluateOnNewDocument(() => {
    (globalThis as { __LOCAL_MODELS_BASE__?: string }).__LOCAL_MODELS_BASE__ = "/test-models/";
  });
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  page.on(
    "console",
    (m) => /error/i.test(m.type()) && console.log("[console]", m.text().slice(0, 300)),
  );
  await Promise.all([
    new Promise((resolve) =>
      page.on("console", (m) => m.text() === "Built initial format list." && resolve(null)),
    ),
    page.goto(server!.resolvedUrls!.local[0]),
  ]);
  const input = await page.waitForSelector("#uploadFile:not([disabled])", { timeout: 120_000 });
  await input!.uploadFile(join(MEDIA_DIR, file));
  const chip = await page.waitForFunction(
    (label) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label),
    { timeout: 60_000 },
    tool,
  );
  // clicked in the DOM: the floating dock can cover the chip, and a mouse click there would
  // land on the dock's "remove file" button
  await chip.evaluate((el) => (el as HTMLElement).click());
  if (Object.keys(settings).length) {
    const button = await page.waitForSelector("#conversion-settings-button:not([disabled])");
    // some tools open the settings themselves
    if (!(await page.$("#conversion-settings-panel")))
      await button!.evaluate((el) => (el as HTMLElement).click());
    await page.waitForSelector("#conversion-settings-panel select");
    await page.evaluate((chosen) => {
      for (const [label, value] of Object.entries(chosen)) {
        const id = [...document.querySelectorAll("label")].find(
          (l) => l.textContent?.trim() === label,
        )!.htmlFor;
        const select = document.getElementById(id) as HTMLSelectElement;
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }, settings);
  }
  const convert = await page
    .waitForSelector(".conversion-primary-action", { timeout: 10_000 })
    .catch(async (e) => {
      await page.screenshot({ path: join(work, "stuck.png") });
      console.log("[stuck]", (await page.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
  await convert!.evaluate((el) => (el as HTMLElement).click());
  // a dialog for each model that is not in this browser yet
  const asking = await page.evaluateHandle(() =>
    setInterval(
      () => document.querySelector<HTMLElement>("#popup[open] .model-dialog-primary")?.click(),
      200,
    ),
  );
  await page.waitForSelector(".loading-screen.state-done, .loading-screen.state-error", {
    timeout: 15 * 60_000,
  });
  await asking.evaluate((timer) => clearInterval(timer));
  const result = await page.$eval(".loading-screen", (el) => el.textContent ?? "");
  expect(await page.$(".loading-screen.state-done")).not.toBeNull();
  await page.evaluate(() =>
    document.querySelector<HTMLElement>(".loading-action-btn.main")!.click(),
  );
  for (let i = 0; i < 50; i++) {
    // "._" files are macOS's AppleDouble sidecars on a FAT or exFAT drive
    const found = readdirSync(join(work, "downloads")).find(
      (n) => expectName.test(n) && !n.startsWith("._") && !n.endsWith(".crdownload"),
    );
    if (found) {
      await page.close();
      return {
        name: found,
        path: join(work, "downloads", found),
        text: readFileSync(join(work, "downloads", found), "utf8"),
        popup: result,
      };
    }
    await Bun.sleep(200);
  }
  throw new Error(`Nothing named like ${expectName} was downloaded.`);
}

run(
  "Receipt to CSV reads the items and the total",
  async () => {
    const { text } = await useTool("receipt.jpg", "Receipt to CSV (AI)", /receipt-expenses\.csv$/);
    console.log(text);
    expect(text.split("\r\n")[0]).toBe("receipt,item,count,unit price,price");
    expect(text).toContain("CLOTH PEG");
    expect(text).toMatch(/total.*5\.90/);
  },
  20 * 60_000,
);

run(
  "Subtitles from speech give the sentence with timings",
  async () => {
    const { text } = await useTool("jfk.wav", "Subtitles (AI)", /jfk\.srt$/);
    console.log(text);
    expect(text).toMatch(/^1\n00:00:0\d,\d{3} --> 00:00:\d\d,\d{3}\n/);
    // the words of all cues together, whatever the pauses cut them into
    const words = text
      .split("\n")
      .filter((line) => line && !/^\d+$/.test(line) && !line.includes("-->"))
      .join(" ")
      .toLowerCase()
      .replace(/[^a-z ]/g, "");
    expect(words).toContain("ask not what your country can do for you");
  },
  20 * 60_000,
);

run(
  "Qwen3-ASR still writes subtitles when it is chosen",
  async () => {
    const { text } = await useTool("jfk.wav", "Subtitles (AI)", /jfk( \(\d\))?\.srt$/, {
      "Speech model": "Qwen3-ASR (other languages)",
    });
    console.log(text);
    expect(text.replace(/\s+/g, " ").toLowerCase()).toContain("ask what you can do");
  },
  20 * 60_000,
);

run(
  "Subtitled video, translated: an MP4 with its sound and a Dutch SRT that keeps the times",
  async () => {
    const { path } = await useTool(
      "lighthouse.mp4",
      "Subtitled video (AI)",
      /lighthouse-converted\.zip$/,
      { "Translate to": "Dutch" },
    );
    const { unzipSync } = await import("fflate");
    const files = unzipSync(readFileSync(path));
    expect(Object.keys(files).toSorted()).toEqual(["lighthouse-subtitled.mp4", "lighthouse.srt"]);
    const srt = new TextDecoder().decode(files["lighthouse.srt"]);
    console.log(srt);
    expect(srt.toLowerCase()).toContain("vuurtoren");
    expect(srt.toLowerCase()).not.toContain("lighthouse");
    const { ALL_FORMATS, BufferSource, Input } = await import("mediabunny");
    const video = new Input({
      formats: ALL_FORMATS,
      source: new BufferSource(files["lighthouse-subtitled.mp4"]),
    });
    expect(await video.getPrimaryAudioTrack()).not.toBeNull();
    const track = await video.getPrimaryVideoTrack();
    expect([track!.displayWidth, track!.displayHeight]).toEqual([1280, 720]);
    expect(await video.computeDuration()).toBeCloseTo(27.1, 0);
    await Bun.write(join(work, "lighthouse-subtitled.mp4"), files["lighthouse-subtitled.mp4"]);
  },
  20 * 60_000,
);

run(
  "Upscale photo 4× enlarges a picture of many tiles",
  async () => {
    const { path } = await useTool("portrait.jpg", "Upscale photo 4×", /portrait-4x\.png$/);
    const header = new DataView(readFileSync(path).buffer.slice(0, 32));
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([1067 * 4, 1600 * 4]);
    await Bun.write(join(work, "portrait-4x.png"), Bun.file(path));
  },
  20 * 60_000,
);

run(
  "Diagram to Mermaid reads a flowchart and opens it in the editor",
  async () => {
    const { text, popup } = await useTool(
      "flowchart.png",
      "Diagram to Mermaid (AI)",
      /flowchart\.mmd$/,
    );
    console.log(text);
    expect(text).toMatch(/^(flowchart|graph) /);
    expect(text).toMatch(/Start/);
    expect(popup).toContain("in the editor");
  },
  20 * 60_000,
);

run(
  "Redraw as SVG gives a self-contained SVG, and a simple chart comes out as the chart head's chart",
  async () => {
    const { text } = await useTool("chart.png", "Redraw as SVG (AI)", /chart\.svg$/);
    console.log(text.slice(0, 600));
    expect(text).toMatch(/^<svg\b[\s\S]*<\/svg\s*>$/);
    expect(text).not.toMatch(/<(image|script|foreignObject)\b/i);
    expect(text).toContain('viewBox="0 0 128 128"');
  },
  30 * 60_000,
);
