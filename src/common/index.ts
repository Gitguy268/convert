function hasOwnBuffer(bytes: Uint8Array): bytes is Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer;
}

export function ownedBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return hasOwnBuffer(bytes) ? bytes : new Uint8Array(bytes);
}

export const isStringRecord = (value: unknown): value is Record<string, string> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((entry) => typeof entry === "string");

export function stripExt(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(0, idx) : name;
}

export function getExt(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(idx + 1) : "";
}

export function changeExt(name: string, newExt: string, suffix: string = ""): string {
  return `${stripExt(name)}${suffix}.${newExt}`;
}

export function decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function encode(text: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(text);
}

/**
 * Watches a task that reports what it is doing, and tells whether it went quiet.
 * @param run The task.
 * @param onActivity Subscribes to the task's signs of life and returns how to unsubscribe.
 * @param ms How long the task may stay silent.
 * @returns `true` once nothing was heard for `ms` while the task was pending, `false` when
 * the task ended first, whichever way.
 */
export function stalls(
  run: Promise<unknown>,
  onActivity: (alive: () => void) => () => void,
  ms: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const settle = (stalled: boolean) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(stalled);
    };
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => settle(true), ms);
    };
    const unsubscribe = onActivity(alive);
    alive();
    run.then(
      () => settle(false),
      () => settle(false),
    );
  });
}
