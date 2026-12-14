/**
 * Files too large to hold in memory. A browser can't put 2 GiB or more into one buffer, so
 * from {@link streamFrom} on a file travels as a `Blob` ({@link FileData.blob}), which only the
 * handlers marked `streams` get to see. They read it piece by piece and write the result to the
 * browser's private storage (OPFS), not to memory.
 */
import type { FileData } from "src/FormatHandler.ts";

/** One buffer, and so one file read whole, stops short of this. */
export const MEMORY_LIMIT = 2 ** 31;

/** Size from which a file is streamed where a handler can. A test lowers it. */
export const streamFrom = () =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set by a test
  (globalThis as { __STREAM_FROM__?: number }).__STREAM_FROM__ ?? 2 ** 30;

export const fileSize = (file: FileData) => file.blob?.size ?? file.bytes.length;

const OUTPUT_DIR = "large-outputs";

// these two exist in workers only, which TypeScript's DOM library doesn't cover
interface SyncAccessHandle {
  read(into: Uint8Array, options: { at: number }): number;
  write(bytes: Uint8Array, options: { at: number }): number;
  flush(): void;
  close(): void;
}
declare const FileReaderSync: new () => { readAsArrayBuffer(blob: Blob): ArrayBuffer };

export interface OutputFile {
  write(bytes: Uint8Array, at: number): void;
  read(into: Uint8Array, at: number): number;
  /** Closes the file and hands it out. It stays on disk until the site is next opened afresh. */
  finish(): Promise<File>;
  /** Deletes the file, unless it was finished. */
  discard(): Promise<void>;
}

/** A new file in the browser's private storage that can be written at any position. */
export async function createOutputFile(): Promise<OutputFile> {
  const root = await navigator.storage.getDirectory();
  const directory = await root.getDirectoryHandle(OUTPUT_DIR, { create: true });
  const entry = crypto.randomUUID();
  const handle = await directory.getFileHandle(entry, { create: true });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a worker-only method
  const syncable = handle as unknown as { createSyncAccessHandle(): Promise<SyncAccessHandle> };
  const access = await syncable.createSyncAccessHandle();
  let finished = false;
  let open = true;
  const close = () => {
    if (open) access.close();
    open = false;
  };
  return {
    write(bytes, at) {
      if (access.write(bytes, { at }) !== bytes.length) {
        throw new Error("The browser's storage is full, so the result can't be written.");
      }
    },
    read: (into, at) => access.read(into, { at }),
    async finish() {
      access.flush();
      close();
      finished = true;
      return handle.getFile();
    },
    async discard() {
      if (finished) return;
      close();
      await directory.removeEntry(entry).catch(() => {});
    },
  };
}

/**
 * Frees the results of earlier visits. Every open tab holds the lock shared, so the files are
 * only deleted when no other tab can still be offering one for download.
 */
export async function purgeOutputs() {
  if (!globalThis.navigator?.locks || !navigator.storage?.getDirectory) return;
  await navigator.locks.request(OUTPUT_DIR, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(OUTPUT_DIR, { recursive: true }).catch(() => {});
  });
  void navigator.locks.request(OUTPUT_DIR, { mode: "shared" }, () => new Promise(() => {}));
}

/** The part of an Emscripten filesystem used here. */
export interface EmscriptenFS {
  writeFile(path: string, data: Uint8Array): void;
  lookupPath(path: string): { node?: unknown };
  ErrnoError: new (errno: number) => { errno: unknown };
}

type StreamOp = (
  stream: unknown,
  buffer: Int8Array,
  offset: number,
  length: number,
  position: number,
) => number;

interface FsNode {
  usedBytes: number;
  stream_ops: { read?: StreamOp; write?: StreamOp };
}

function createNode(fs: EmscriptenFS, path: string) {
  fs.writeFile(path, new Uint8Array(0));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- MEMFS's node, by its own shape
  return fs.lookupPath(path).node as FsNode;
}

const READ_AHEAD = 4 * 2 ** 20;

/** Puts a file in an Emscripten filesystem without reading it: each read takes its own slice. */
export function mountInput(fs: EmscriptenFS, path: string, blob: Blob) {
  const node = createNode(fs, path);
  const reader = new FileReaderSync();
  let cache = new Uint8Array(0);
  let start = 0;
  node.usedBytes = blob.size;
  node.stream_ops = {
    ...node.stream_ops,
    read(_stream, buffer, offset, length, position) {
      const wanted = Math.min(length, blob.size - position);
      if (wanted <= 0) return 0;
      if (position < start || position + wanted > start + cache.length) {
        start = position;
        const end = Math.min(blob.size, position + Math.max(wanted, READ_AHEAD));
        cache = new Uint8Array(reader.readAsArrayBuffer(blob.slice(position, end)));
      }
      buffer.set(cache.subarray(position - start, position - start + wanted), offset);
      return wanted;
    },
  };
}

/** Makes `path` in an Emscripten filesystem a view of `file`, so that nothing stays in memory. */
export function mountOutput(fs: EmscriptenFS, path: string, file: OutputFile) {
  const node = createNode(fs, path);
  const failed: { reason?: unknown } = {};
  node.stream_ops = {
    ...node.stream_ops,
    read(_stream, buffer, offset, length, position) {
      const into = new Uint8Array(Math.max(0, Math.min(length, node.usedBytes - position)));
      const read = file.read(into, position);
      buffer.set(into.subarray(0, read), offset);
      return read;
    },
    write(_stream, buffer, offset, length, position) {
      try {
        // a copy: the heap is shared memory, which the storage doesn't accept
        file.write(new Uint8Array(buffer.subarray(offset, offset + length)), position);
      } catch (e) {
        failed.reason = e;
        // ENOSPC; anything but an errno would take FFmpeg's thread down with it
        throw new fs.ErrnoError(51);
      }
      node.usedBytes = Math.max(node.usedBytes, position + length);
      return length;
    },
  };
  return failed;
}
