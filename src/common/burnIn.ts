import type { Cue } from "src/handlers/modelTools.ts";

/** Draws the cues on each frame of the video with mediabunny, keeping the sound as it is. */
export async function burnIn(
  media: Blob,
  cues: Cue[],
  onProgress: (p: number) => void,
  pauseSignal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const mb = await import("mediabunny");
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(media) });
  const output = new mb.Output({ format: new mb.Mp4OutputFormat(), target: new mb.BufferTarget() });
  let canvas: OffscreenCanvas | undefined;
  const conversion = await mb.Conversion.init({
    input,
    output,
    video: (track) => ({
      processedWidth: track.displayWidth,
      processedHeight: track.displayHeight,
      quality: mb.QUALITY_HIGH,
      process(sample) {
        canvas ??= new OffscreenCanvas(track.displayWidth, track.displayHeight);
        const ctx = canvas.getContext("2d")!;
        sample.draw(ctx, 0, 0, canvas.width, canvas.height);
        const cue = cues.find((c) => sample.timestamp >= c.start && sample.timestamp < c.end);
        if (cue) {
          // by the width on an upright video, where a line of 42 characters would not fit
          const size = Math.round(Math.min(canvas.height / 18, canvas.width / 25));
          ctx.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.lineJoin = "round";
          ctx.lineWidth = size / 5;
          ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
          ctx.fillStyle = "#fff";
          // Hebrew, Arabic and the like, or their full stop lands on the wrong side
          ctx.direction = /[\u0590-\u08ff]/.test(cue.text) ? "rtl" : "ltr";
          const lines = cue.text.split("\n");
          lines.forEach((line, i) => {
            const y = canvas!.height - size * 0.9 - (lines.length - 1 - i) * size * 1.2;
            ctx.strokeText(line, canvas!.width / 2, y, canvas!.width * 0.92);
            ctx.fillText(line, canvas!.width / 2, y, canvas!.width * 0.92);
          });
        }
        return canvas;
      },
    }),
  });
  conversion.onProgress = onProgress;
  await conversion.execute({ pauseSignal });
  if (!output.target.buffer) throw new Error("The video could not be written.");
  return new Uint8Array(output.target.buffer);
}
