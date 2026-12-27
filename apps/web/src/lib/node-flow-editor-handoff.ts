import { buildNodeFlowCapcutDraft } from "./node-flow-editor-capcut";
import { buildNodeFlowEditorCut, type NodeFlowEditorCut } from "./node-flow-editor-cut";
import { buildNodeFlowFcpxml } from "./node-flow-editor-fcpxml";
import type { NodeFlowTimelinePlan } from "./node-flow-timeline";

export type NodeFlowEditorHandoffFormat = "fcpxml" | "capcut";

export type NodeFlowEditorHandoffErrorCode =
  | "no-shots"
  | "media-download-failed"
  | "media-duration-failed";

export class NodeFlowEditorHandoffError extends Error {
  code: NodeFlowEditorHandoffErrorCode;
  fileName: string | null;

  constructor(code: NodeFlowEditorHandoffErrorCode, fileName: string | null = null) {
    super(code);
    this.name = "NodeFlowEditorHandoffError";
    this.code = code;
    this.fileName = fileName;
  }
}

export interface NodeFlowEditorHandoffDeps {
  fetchBlob: (url: string, signal?: AbortSignal) => Promise<Blob | null>;
  createZip: (
    files: readonly { fileName: string; blob: Blob }[],
  ) => Promise<{ blob: Blob; fileName: string }>;
  resolveUrl?: (url: string) => string;
  probeAudioDuration?: (url: string, signal?: AbortSignal) => Promise<number | null>;
}

export interface NodeFlowEditorHandoffReadme {
  title: string;
  intro: string;
  notes: string;
  fade: string;
  ducking: string;
  captionsDefaultStyle: string;
  mediaList: string;
  relink: string;
  capcutExperimental: string;
  capcutSuggestXml: string;
}

export interface NodeFlowEditorHandoffOptions {
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
  readme: NodeFlowEditorHandoffReadme;
}

export interface NodeFlowEditorAsset {
  url: string;
  fileName: string;
}

export interface NodeFlowEditorHandoffResult {
  blob: Blob;
  fileName: string;
  fileCount: number;
}

const FCPXML_PROJECT_FILE = "film.xml";
const CAPCUT_CONTENT_FILE = "draft_content.json";
const CAPCUT_META_FILE = "draft_meta_info.json";
const README_FILE = "README.txt";

export const NODE_FLOW_EDITOR_FCPXML_ZIP_FILE = "berryon-film-editor-fcpxml.zip";
export const NODE_FLOW_EDITOR_CAPCUT_ZIP_FILE = "berryon-film-editor-capcut.zip";

export async function createNodeFlowEditorZip(
  format: NodeFlowEditorHandoffFormat,
  files: readonly { fileName: string; blob: Blob }[],
): Promise<{ blob: Blob; fileName: string }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) zip.file(file.fileName, file.blob);
  const blob = await zip.generateAsync({ type: "blob" });
  return {
    blob,
    fileName:
      format === "fcpxml" ? NODE_FLOW_EDITOR_FCPXML_ZIP_FILE : NODE_FLOW_EDITOR_CAPCUT_ZIP_FILE,
  };
}

export function collectNodeFlowEditorAssets(cut: NodeFlowEditorCut): NodeFlowEditorAsset[] {
  const byUrl = new Map<string, NodeFlowEditorAsset>();
  for (const clip of cut.clips) {
    if (!byUrl.has(clip.url)) byUrl.set(clip.url, { url: clip.url, fileName: clip.fileName });
  }
  for (const audio of cut.audio) {
    if (!byUrl.has(audio.url)) byUrl.set(audio.url, { url: audio.url, fileName: audio.fileName });
  }
  return [...byUrl.values()];
}

export function buildNodeFlowEditorReadme(
  cut: NodeFlowEditorCut,
  format: NodeFlowEditorHandoffFormat,
  readme: NodeFlowEditorHandoffReadme,
): string {
  const lines: string[] = [readme.title, "", readme.intro];
  if (format === "capcut") {
    lines.push("", readme.capcutExperimental, readme.capcutSuggestXml);
  } else {
    lines.push("", readme.relink);
  }
  if (cut.simplifications.length > 0) {
    const noteFor: Record<NodeFlowEditorCut["simplifications"][number], string> = {
      fade: readme.fade,
      ducking: readme.ducking,
      "captions-default-style": readme.captionsDefaultStyle,
    };
    lines.push("", readme.notes);
    for (const code of cut.simplifications) lines.push(`- ${noteFor[code]}`);
  }
  lines.push("", readme.mediaList);
  for (const clip of cut.clips) lines.push(`- ${clip.fileName}`);
  for (const audio of cut.audio) lines.push(`- ${audio.fileName}`);
  return `${lines.join("\n")}\n`;
}

function abortError(): DOMException {
  return new DOMException("Export aborted", "AbortError");
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function assetNameForUrl(cut: NodeFlowEditorCut, url: string): string | null {
  const clip = cut.clips.find((entry) => entry.url === url);
  if (clip) return clip.fileName;
  const audio = cut.audio.find((entry) => entry.url === url);
  return audio?.fileName ?? null;
}

export async function exportNodeFlowEditorHandoff(
  plan: NodeFlowTimelinePlan,
  format: NodeFlowEditorHandoffFormat,
  deps: NodeFlowEditorHandoffDeps,
  options: NodeFlowEditorHandoffOptions,
): Promise<NodeFlowEditorHandoffResult> {
  const signal = options.signal;
  const preliminary = buildNodeFlowEditorCut(plan);
  if (preliminary.clips.length === 0) {
    throw new NodeFlowEditorHandoffError("no-shots");
  }
  signal?.throwIfAborted();

  const mediaDurations = new Map<string, number>();
  if (deps.probeAudioDuration) {
    const audioUrls = [...new Set(preliminary.audio.map((entry) => entry.url))];
    for (const url of audioUrls) {
      signal?.throwIfAborted();
      const resolved = deps.resolveUrl ? deps.resolveUrl(url) : url;
      const duration = await deps.probeAudioDuration(resolved, signal);
      if (duration === null || duration === undefined) {
        throw new NodeFlowEditorHandoffError(
          "media-duration-failed",
          assetNameForUrl(preliminary, url),
        );
      }
      mediaDurations.set(url, duration);
    }
  }

  const cut = buildNodeFlowEditorCut(plan, { mediaDurations });
  const assets = collectNodeFlowEditorAssets(cut);
  signal?.throwIfAborted();

  const files: { fileName: string; blob: Blob }[] = [];
  let completed = 0;
  for (const asset of assets) {
    signal?.throwIfAborted();
    const url = deps.resolveUrl ? deps.resolveUrl(asset.url) : asset.url;
    const blob = await fetchAssetBlob(url, deps, signal);
    if (!blob) {
      throw new NodeFlowEditorHandoffError("media-download-failed", asset.fileName);
    }
    files.push({ fileName: asset.fileName, blob });
    completed += 1;
    options.onProgress?.(completed, assets.length);
    signal?.throwIfAborted();
  }

  const readmeText = buildNodeFlowEditorReadme(cut, format, options.readme);
  files.push({ fileName: README_FILE, blob: new Blob([readmeText], { type: "text/plain" }) });

  if (format === "fcpxml") {
    files.push({
      fileName: FCPXML_PROJECT_FILE,
      blob: new Blob([buildNodeFlowFcpxml(cut)], { type: "application/xml" }),
    });
  } else {
    const draft = buildNodeFlowCapcutDraft(cut);
    files.push({
      fileName: CAPCUT_CONTENT_FILE,
      blob: new Blob([draft.draftContentJson], { type: "application/json" }),
    });
    files.push({
      fileName: CAPCUT_META_FILE,
      blob: new Blob([draft.draftMetaInfoJson], { type: "application/json" }),
    });
  }

  signal?.throwIfAborted();
  const zip = await deps.createZip(files);
  signal?.throwIfAborted();
  return { blob: zip.blob, fileName: zip.fileName, fileCount: files.length };
}

async function fetchAssetBlob(
  url: string,
  deps: NodeFlowEditorHandoffDeps,
  signal: AbortSignal | undefined,
): Promise<Blob | null> {
  try {
    const blob = await deps.fetchBlob(url, signal);
    signal?.throwIfAborted();
    return blob;
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw abortError();
    return null;
  }
}
