import type { FileData } from "src/FormatHandler";
import { filePath } from "src/common/path.ts";
import { uniqueNames } from "src/batch";

export type DownloadMode = "separate" | "zip" | "tar";

// browsers block all but the first of several automatic downloads, so bundle them
export const ARCHIVE_THRESHOLD = 1;

export function defaultDownloadMode(count: number): DownloadMode {
  return count > ARCHIVE_THRESHOLD ? "zip" : "separate";
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadFiles(
  files: FileData[],
  mode: DownloadMode,
  archiveName: string,
  /** Encrypts a .zip with AES-256. */
  password: string = "",
  /** Type of a file saved on its own. */
  mime: string = "application/octet-stream",
) {
  if (mode === "separate") {
    for (const file of files) {
      saveBlob(new Blob([file.bytes], { type: mime }), filePath(file).replaceAll("/", "_"));
    }
    return;
  }

  // both refuse or overwrite a second entry with the same name; folders stay
  const paths = uniqueNames(files.map((file) => filePath(file)));
  if (mode === "zip") {
    const { ZipWriter, BlobWriter, Uint8ArrayReader } = await import("@zip.js/zip.js");
    const writer = new ZipWriter(
      new BlobWriter("application/zip"),
      password ? { password, encryptionStrength: 3 } : {},
    );
    for (const [i, file] of files.entries()) {
      await writer.add(paths[i], new Uint8ArrayReader(file.bytes));
    }
    saveBlob(await writer.close(), `${archiveName}.zip`);
  } else {
    const { createTar } = await import("nanotar");
    const tar = createTar(files.map((file, i) => ({ name: paths[i], data: file.bytes })));
    saveBlob(new Blob([new Uint8Array(tar)], { type: "application/x-tar" }), `${archiveName}.tar`);
  }
}

/** A password only fits in a zip; otherwise the number of files decides. */
export const preferredMode = (count: number, password: string): DownloadMode =>
  password ? "zip" : defaultDownloadMode(count);

export const downloadOutputs = (
  files: FileData[],
  archiveName: string,
  password: string,
  mime: string,
) => downloadFiles(files, preferredMode(files.length, password), archiveName, password, mime);
