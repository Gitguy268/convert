import { expect, test } from "bun:test";
import { tileStarts } from "../../src/handlers/upscaleOnnx.ts";

test("tiles cover a side, overlap by 32 pixels or more, and stay inside it", () => {
  expect(tileStarts(100)).toEqual([0]);
  expect(tileStarts(384)).toEqual([0]);
  expect(tileStarts(385)).toEqual([0, 1]);
  for (const size of [736, 737, 1920, 4096]) {
    const starts = tileStarts(size);
    expect(starts.at(-1)! + 384).toBe(size);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThan(starts[i - 1]);
      expect(starts[i - 1] + 384 - starts[i]).toBeGreaterThanOrEqual(32);
    }
  }
});
