import { expect, test } from "bun:test";
import Handler, { drawText } from "../../src/handlers/unlimitedVectorText.ts";
import { decode, encode } from "../../src/common/index.ts";

test("a plain text prompt produces one editable local SVG", async () => {
  const h = new Handler();
  const [input, output] = h.supportedFormats;
  const [result] = await h.doConvert(
    [{ name: "lamp.txt", bytes: encode("blue lamp plus") }],
    input,
    output,
  );
  expect(result.name).toBe("lamp.svg");
  const svg = decode(result.bytes);
  expect(svg).toContain("#2454d8");
  expect(svg).toContain("scale(.5)");
  expect(svg).toEndWith("</svg>");
});
test("wordmarks stay text and oversized or empty prompts fail", async () => {
  const svg = await drawText('rings logo "A & <script>"');
  expect(svg).toContain("A &amp; &lt;script&gt;");
  expect(svg).not.toContain("<script>");
  for (const s of ["", "   ", "x".repeat(513), "\u0000"])
    await expect(drawText(s)).rejects.toThrow();
});

test("the two requested colors replace both palette defaults", async () => {
  const svg = await drawText("red and teal lamp");
  expect(svg).toContain("#dc3434");
  expect(svg).toContain("#00857e");
  expect(svg).not.toContain("#2454d8");
});
