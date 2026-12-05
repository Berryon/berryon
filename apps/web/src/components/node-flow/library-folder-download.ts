export interface LibraryFolderDownloadAsset {
  id: string;
  title: string;
  type: string;
  r2Url?: string | null;
  content?: string | null;
  mimeType?: string | null;
}
export interface LibraryFolderDownload {
  blob: Blob;
  fileName: string;
  fileCount: number;
}

function safeName(name: string) {
  return (
    name
      .normalize("NFC")
      .replace(/[\p{Cc}<>:"/\\|?*]/gu, "_")
      .replace(/^\.+|[. ]+$/g, "")
      .trim()
      .slice(0, 160) || "file"
  );
}

function fileNameFor(asset: LibraryFolderDownloadAsset, blob: Blob) {
  const name = safeName(asset.title);
  if (asset.type === "prompt") return /\.txt$/i.test(name) ? name : `${name}.txt`;
  if (/\.[a-z0-9]{1,8}$/i.test(name)) return name;
  const mime = blob.type || asset.mimeType || "";
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  let extension: string | undefined = extensions[mime];
  if (!extension && asset.r2Url) {
    try {
      extension = new URL(asset.r2Url).pathname.match(/\.([a-z0-9]{1,8})$/i)?.[1];
    } catch {
      /* A fetched blob can still be downloaded without a URL extension. */
    }
  }
  return `${name}.${extension || "bin"}`;
}

function uniqueName(name: string, used: Set<string>) {
  const suffixAt = name.lastIndexOf(".");
  const stem = suffixAt > 0 ? name.slice(0, suffixAt) : name;
  const extension = suffixAt > 0 ? name.slice(suffixAt) : "";
  let candidate = name;
  let index = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${stem} (${index++})${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function prepareLibraryFolderDownload({
  folderName,
  assets,
  fetchBlob,
  signal,
}: {
  folderName: string;
  assets: readonly LibraryFolderDownloadAsset[];
  fetchBlob: (url: string, signal: AbortSignal) => Promise<Blob>;
  signal: AbortSignal;
}): Promise<LibraryFolderDownload | null> {
  const files: { blob: Blob; bytes: ArrayBuffer; fileName: string }[] = [];
  const hashes = new Set<string>();
  const names = new Set<string>();
  for (const asset of assets) {
    signal.throwIfAborted();
    let blob: Blob;
    if (asset.type === "prompt") {
      if (typeof asset.content !== "string") throw new Error("Missing prompt content");
      blob = new Blob([asset.content], { type: "text/plain;charset=utf-8" });
    } else if (asset.type === "image" || asset.type === "video") {
      if (!asset.r2Url) throw new Error("Missing media URL");
      blob = await fetchBlob(asset.r2Url, signal);
    } else throw new Error("Unsupported asset type");
    signal.throwIfAborted();
    const bytes = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (hashes.has(hash)) continue;
    hashes.add(hash);
    files.push({ blob, bytes, fileName: uniqueName(fileNameFor(asset, blob), names) });
  }
  signal.throwIfAborted();
  if (!files.length) return null;
  const first = files[0];
  if (files.length === 1 && first)
    return { blob: first.blob, fileName: first.fileName, fileCount: 1 };
  const { default: JSZip } = await import("jszip");
  signal.throwIfAborted();
  const zip = new JSZip();
  for (const file of files) zip.file(file.fileName, file.bytes);
  const bytes = await zip.generateAsync({ type: "arraybuffer" });
  signal.throwIfAborted();
  return {
    blob: new Blob([bytes], { type: "application/zip" }),
    fileName: `${safeName(folderName)}.zip`,
    fileCount: files.length,
  };
}
