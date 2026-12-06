/** GPT-2's byte-level alphabet backwards: the character a token string uses → its byte. */
function byteDecoder() {
  const bytes: number[] = [];
  for (let b = 33; b <= 126; b++) bytes.push(b);
  for (let b = 161; b <= 172; b++) bytes.push(b);
  for (let b = 174; b <= 255; b++) bytes.push(b);
  const chars = [...bytes];
  let extra = 0;
  for (let b = 0; b < 256; b++) {
    if (!bytes.includes(b)) {
      bytes.push(b);
      chars.push(256 + extra++);
    }
  }
  return new Map(chars.map((c, i) => [String.fromCodePoint(c), bytes[i]]));
}

export interface Vocab {
  tokens: (string | null)[];
  special: Record<string, string>;
}

/** Turns token ids back into text, as the tokenizer does with skip_special_tokens. */
export class Detokenizer {
  #tokens: (string | null)[];
  #special: Record<string, string>;
  #bytes = byteDecoder();
  #text = new TextDecoder("utf-8");

  constructor(vocab: Vocab) {
    this.#tokens = vocab.tokens;
    this.#special = vocab.special;
  }

  /** The text one more token adds (it may hold back the start of a character). */
  push(id: number): string {
    const added = this.#special[id];
    if (added !== undefined) return added.startsWith("<｜") ? "" : this.#text.decode() + added;
    const token = this.#tokens[id] ?? "";
    const out = new Uint8Array(token.length);
    let n = 0;
    for (const ch of token) out[n++] = this.#bytes.get(ch) ?? 32;
    return this.#text.decode(out.subarray(0, n), { stream: true });
  }
}
