import type { NodeFlowDocument } from "@repo/shared";
import { getNodeFlowRun, isNodeFlowRunActive } from "./node-flow";
import {
  NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME,
  type NodeFlowDownloadDeps,
  type NodeFlowDownloadProgress,
  type NodeFlowDownloadResult,
  type NodeFlowDownloadTarget,
} from "./node-flow-download-types";

export interface NodeFlowDownloadOptions {
  onProgress?: (progress: NodeFlowDownloadProgress) => void;
  signal?: AbortSignal;
}

const MAX_FILE_NAME_BASE_LENGTH = 80;
const FALLBACK_EXTENSIONS: Record<NodeFlowDownloadTarget["type"], string> = {
  image: "png",
  video: "mp4",
  audio: "mp3",
};
const KNOWN_MEDIA_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
  "bmp",
  "svg",
  "mp4",
  "webm",
  "mov",
  "m4v",
  "ogv",
  "mkv",
  "mp3",
  "wav",
  "ogg",
  "m4a",
  "aac",
  "opus",
  "flac",
]);
const UNSAFE_FILE_NAME_CHARS = /[\p{Cc}<>:"/\\|?*]/gu;
const EDGE_SEPARATORS = /^[._\s-]+|[._\s-]+$/g;

/**
 * Collects read-only download targets from a flow document (matrix HI06-HI08).
 *
 * - Image/video/audio nodes with committed media are included (D09 batch download); text nodes,
 *   missing nodes and empty media are skipped.
 * - Active runs (submitting/unknown/queued/running) are skipped because their media is not final.
 * - Targets keep the caller's `nodeIds` order; duplicate `media.id` values keep the first target.
 * - `fileName` is derived from the sanitized title (max 80 chars) plus the media URL extension,
 *   falls back to `image|video-<position>` for blank titles and gets `-2`, `-3`, ... on collisions.
 */
export function getNodeFlowDownloadTargets(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
): NodeFlowDownloadTarget[] {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const usedMediaIds = new Set<string>();
  const usedFileNames = new Set<string>();
  const targets: NodeFlowDownloadTarget[] = [];
  for (const nodeId of nodeIds) {
    const node = nodesById.get(nodeId);
    if (!node) continue;
    if (node.type !== "image" && node.type !== "video" && node.type !== "audio") continue;
    const media = node.media;
    if (!media) continue;
    if (usedMediaIds.has(media.id)) continue;
    if (isNodeFlowRunActive(getNodeFlowRun(document, nodeId))) continue;
    usedMediaIds.add(media.id);
    const position = targets.length + 1;
    const stem = getFileStem(node.title, `${node.type}-${position}`);
    const extension = getMediaExtension(media.url, node.type);
    const fileName = uniqueFileName(`${stem}.${extension}`, usedFileNames);
    targets.push({
      nodeId: node.id,
      mediaId: media.id,
      url: media.url,
      type: node.type,
      title: node.title,
      fileName,
    });
  }
  return targets;
}

/**
 * Downloads already-filtered targets.
 *
 * - 0 targets → `{ downloaded: 0, failed: 0 }` without touching dependencies.
 * - 1 target → fetch + save directly (no ZIP, matrix HI06).
 * - >1 targets → fetch sequentially, count failures without aborting, then ZIP the successful
 *   files and save the archive. A ZIP creation failure rejects. If every fetch fails, nothing is
 *   saved and the result reports the failures only.
 * - `onProgress` is called once per attempted target with `completed` = processed (success +
 *   failure) count and `total` = target count.
 * - An aborted signal throws an `AbortError` and never saves (no partial download/archive).
 */
export async function downloadNodeFlowTargets(
  targets: readonly NodeFlowDownloadTarget[],
  deps: NodeFlowDownloadDeps,
  options: NodeFlowDownloadOptions = {},
): Promise<NodeFlowDownloadResult> {
  const { onProgress, signal } = options;
  if (targets.length === 0) return { downloaded: 0, failed: 0 };
  signal?.throwIfAborted();

  const [single] = targets;
  if (targets.length === 1) {
    const blob = await fetchTargetBlob(single, deps, signal);
    if (!blob) {
      onProgress?.({ completed: 1, total: 1 });
      return { downloaded: 0, failed: 1 };
    }
    signal?.throwIfAborted();
    deps.saveBlob(blob, single.fileName);
    onProgress?.({ completed: 1, total: 1 });
    return { downloaded: 1, failed: 0 };
  }

  const files: { fileName: string; blob: Blob }[] = [];
  let failed = 0;
  for (const target of targets) {
    signal?.throwIfAborted();
    const blob = await fetchTargetBlob(target, deps, signal);
    if (blob) files.push({ fileName: target.fileName, blob });
    else failed += 1;
    onProgress?.({ completed: files.length + failed, total: targets.length });
    signal?.throwIfAborted();
  }

  if (files.length === 0) return { downloaded: 0, failed };
  const zip = await deps.createZip(files);
  signal?.throwIfAborted();
  deps.saveBlob(zip.blob, zip.fileName);
  return { downloaded: files.length, failed };
}

/** Builds the ZIP archive for a multi-selection download (lazy-loads jszip). */
export async function createNodeFlowZip(
  files: readonly { fileName: string; blob: Blob }[],
): Promise<{ blob: Blob; fileName: string }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) {
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    zip.file(file.fileName, bytes);
  }
  const bytes = await zip.generateAsync({ type: "arraybuffer" });
  return {
    blob: new Blob([bytes], { type: "application/zip" }),
    fileName: NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME,
  };
}

/** Fetches one target; returns null when the fetch failed, but rethrows aborts. */
async function fetchTargetBlob(
  target: NodeFlowDownloadTarget,
  deps: NodeFlowDownloadDeps,
  signal: AbortSignal | undefined,
): Promise<Blob | null> {
  try {
    const blob = await deps.fetchBlob(target.url, signal);
    signal?.throwIfAborted();
    return blob;
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw abortError();
    return null;
  }
}

function abortError(): DOMException {
  return new DOMException("Download aborted", "AbortError");
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function getFileStem(title: string, fallback: string): string {
  const sanitized = title
    .normalize("NFC")
    .replace(UNSAFE_FILE_NAME_CHARS, "_")
    .replace(EDGE_SEPARATORS, "")
    .replace(/\s+/g, " ");
  const extension = sanitized.match(/\.([a-z0-9]{1,8})$/i);
  const withoutExtension =
    extension && KNOWN_MEDIA_EXTENSIONS.has(extension[1]?.toLowerCase() ?? "")
      ? sanitized.slice(0, -extension[0].length)
      : sanitized;
  const trimmed = Array.from(withoutExtension)
    .slice(0, MAX_FILE_NAME_BASE_LENGTH)
    .join("")
    .replace(EDGE_SEPARATORS, "");
  if (!trimmed || /^[_\s.-]+$/.test(trimmed)) return fallback;
  return trimmed;
}

function getMediaExtension(url: string, type: NodeFlowDownloadTarget["type"]): string {
  const candidate = url.startsWith("data:") ? dataUrlExtension(url) : urlPathExtension(url);
  if (candidate && KNOWN_MEDIA_EXTENSIONS.has(candidate)) return candidate;
  return FALLBACK_EXTENSIONS[type];
}

function dataUrlExtension(url: string): string | undefined {
  const mimeType = /^data:([^;,]+)/i.exec(url)?.[1];
  if (!mimeType) return undefined;
  return mimeType.split("/")[1]?.split("+")[0]?.toLowerCase();
}

function urlPathExtension(url: string): string | undefined {
  try {
    const pathname = new URL(url, "https://berryon.local").pathname;
    return pathname.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase();
  } catch {
    return url.match(/\.([a-z0-9]{1,8})(?:[?#]|$)/i)?.[1]?.toLowerCase();
  }
}

function uniqueFileName(name: string, used: Set<string>): string {
  const key = name.toLowerCase();
  if (!used.has(key)) {
    used.add(key);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  let index = 2;
  let candidate = `${stem}-${index}${extension}`;
  while (used.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${stem}-${index}${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}
