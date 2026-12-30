import {
  FormatDefinition,
  type FileData,
  type FileFormat,
  type FormatHandler,
} from "../FormatHandler.ts";
import Formats, { Category } from "../Formats.ts";
import { changeExt, decode, encode } from "../common/index.ts";
import type { ConvertContext } from "../ui/ProgressStore.ts";
import { isSafeSvg } from "./unlimitedVector/select.ts";

const output = new FormatDefinition(
  "Text to SVG (LvW-SVG, local)",
  "svg-lvw-text",
  "svg",
  "image/svg+xml",
  [Category.IMAGE, Category.VECTOR],
);

type Variants = { line: string; fill?: string; duo?: string };
type Dictionary = Record<string, string>;
interface Student {
  icons: Record<string, Variants>;
  votes: Record<string, string[]>;
  colors: Dictionary;
  marks: Dictionary;
  badges: Dictionary;
  aliases: Dictionary;
}

// The student keeps the top three decoder predictions for each caption word.
export async function drawText(prompt: string) {
  if (!prompt.trim() || prompt.length > 512 || /[\p{Cc}]/u.test(prompt.replace(/[\n\r\t]/g, "")))
    throw new Error("Enter a description between 1 and 512 characters.");
  const { default: data }: { default: Student } = await import("./unlimitedVector/text.json");
  const words: string[] = prompt.toLowerCase().match(/#[a-f0-9]{6}\b|[a-z]+/g) ?? [];
  const palette = words
    .filter((w) => w.startsWith("#") || Object.hasOwn(data.colors, w))
    .map((w) => data.colors[w] ?? w);
  const primary = palette[0] ?? "#172033";
  const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">';
  let body: string;
  if (words.some((w) => ["mark", "logo", "wordmark"].includes(w))) {
    const shape = words.find((w) => Object.hasOwn(data.marks, w)) ?? "orbit";
    body = '<g fill="#172033">' + data.marks[shape] + "</g>";
    const word = /["“]([^"”]+)["”]/u.exec(prompt)?.[1];
    if (word) {
      if (word.length > 32) throw new Error("Use at most 32 characters for the wordmark.");
      const text = word.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      body = `<g transform="translate(4 0) scale(.67)">${body}</g><text x="12" y="21" font-family="sans-serif" font-size="${Math.min(4, 30 / word.length)}" text-anchor="middle" fill="#172033">${text}</text>`;
    }
  } else {
    const phrase = " " + words.join(" ") + " ";
    const scores = new Map<string, number>();
    for (const word of words) {
      if (!Object.hasOwn(data.votes, word)) continue;
      data.votes[word].forEach((key, i) => scores.set(key, (scores.get(key) ?? 0) + 3 - i));
    }
    const matches = Object.keys(data.icons).filter((k) =>
      phrase.includes(" " + k.replaceAll("-", " ") + " "),
    );
    const position = (k: string) => phrase.indexOf(" " + k.replaceAll("-", " ") + " ");
    const name =
      matches.toSorted((a, b) => position(a) - position(b) || b.length - a.length)[0] ??
      [...scores].toSorted((a, b) => b[1] - a[1]).find(([k]) => Object.hasOwn(data.icons, k))?.[0];
    if (!name) throw new Error("Try a concrete subject such as a sun, a folder or a bike.");
    const icon = data.icons[name];
    const variant =
      palette.length > 1 || words.includes("duotone")
        ? icon.duo
        : words.some((w) => ["fill", "filled", "solid"].includes(w))
          ? icon.fill
          : icon.line;
    body = (variant ?? icon.line).slice(open.length, -6);
    if (palette.length > 1) body = body.replaceAll("#2454d8", "#172033");
    const rest = words
      .filter((w) => !name.split("-").includes(w))
      .map((w) => (Object.hasOwn(data.aliases, w) ? data.aliases[w] : w));
    if (rest.includes("off")) {
      body +=
        '<path stroke="white" stroke-width="4" d="M2 2L22 22"/><path stroke="#172033" stroke-width="2" d="M2 2L22 22"/>';
    } else {
      for (const w of rest) {
        const small = Object.hasOwn(data.badges, w)
          ? `<path fill="none" stroke="#172033" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="${data.badges[w]}"/>`
          : Object.hasOwn(data.icons, w)
            ? data.icons[w].line.slice(open.length, -6)
            : null;
        if (!small) continue;
        body = `<g transform="scale(.82)">${body}</g><circle cx="18" cy="18" r="6" fill="white"/><g transform="translate(12 12) scale(.5)">${small}</g>`;
        break;
      }
    }
  }
  const svg =
    open +
    body
      .replaceAll("#172033", primary)
      .replaceAll("#f77942", palette[1] ?? "#f77942")
      .replaceAll("#ffdfaa", palette[1] ?? "#ffdfaa") +
    "</svg>";
  if (!isSafeSvg(svg)) throw new Error("Unsafe SVG");
  return svg;
}

export default class UnlimitedVectorText implements FormatHandler {
  readonly name = "unlimitedVectorText";
  supportedFormats = [Formats.TEXT.builder("text").from(), output.builder("svg").to()];
  ready = false;
  async init() {
    this.ready = true;
  }
  async doConvert(
    files: FileData[],
    _input: FileFormat,
    _output: FileFormat,
    ctx?: ConvertContext,
  ) {
    const out: FileData[] = [];
    for (const file of files) {
      await ctx?.checkpoint();
      if (file.bytes.length > 2048) throw new Error("Use one short prompt per file.");
      out.push({
        name: changeExt(file.name, "svg"),
        bytes: encode(await drawText(decode(file.bytes).trim())),
      });
    }
    return out;
  }
}
