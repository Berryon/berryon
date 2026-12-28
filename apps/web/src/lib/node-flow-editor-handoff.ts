import { buildNodeFlowCapcutDraft } from "./node-flow-editor-capcut";
import {
  buildNodeFlowEditorCut,
  type NodeFlowEditorCut,
  type NodeFlowEditorSound,
} from "./node-flow-editor-cut";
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
  readSound: (media: Blob) => Promise<NodeFlowEditorSound | null>;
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
  capcutFolder: string;
  capcutExperimental: string;
  capcutSuggestXml: string;
}

export interface NodeFlowEditorHandoffOptions {
  signal?: AbortSignal;
  name?: string;
  readme: NodeFlowEditorHandoffReadme;
}

export interface NodeFlowEditorAsset {
  url: string;
  fileName: string;
}

export interface NodeFlowEditorHandoffResult {
  blob: Blob;
  fileName: string;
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
    lines.push("", readme.capcutFolder, "", readme.capcutExperimental, readme.capcutSuggestXml);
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
  for (const { fileName } of collectNodeFlowEditorAssets(cut)) lines.push(`- ${fileName}`);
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

export async function exportNodeFlowEditorHandoff(
  plan: NodeFlowTimelinePlan,
  format: NodeFlowEditorHandoffFormat,
  deps: NodeFlowEditorHandoffDeps,
  options: NodeFlowEditorHandoffOptions,
): Promise<NodeFlowEditorHandoffResult> {
  const signal = options.signal;
  const draft = buildNodeFlowEditorCut(plan);
  if (draft.clips.length === 0) throw new NodeFlowEditorHandoffError("no-shots");
  const videoUrls = new Set(draft.clips.map((clip) => clip.url));
  const media = new Map<string, Blob>();
  const sounds = new Map<string, NodeFlowEditorSound>();
  for (const asset of collectNodeFlowEditorAssets(draft)) {
    signal?.throwIfAborted();
    const blob = await fetchAssetBlob(deps.resolveUrl?.(asset.url) ?? asset.url, deps, signal);
    if (!blob) throw new NodeFlowEditorHandoffError("media-download-failed", asset.fileName);
    media.set(asset.url, blob);
    const sound = await deps.readSound(blob);
    if (sound) sounds.set(asset.url, sound);
    else if (!videoUrls.has(asset.url))
      throw new NodeFlowEditorHandoffError("media-duration-failed", asset.fileName);
  }
  signal?.throwIfAborted();

  const cut = buildNodeFlowEditorCut(plan, { sounds });
  const files = collectNodeFlowEditorAssets(cut).map(({ url, fileName }) => ({
    fileName,
    blob: media.get(url)!,
  }));
  const addText = (fileName: string, text: string, type: string) =>
    files.push({ fileName, blob: new Blob([text], { type }) });
  addText(README_FILE, buildNodeFlowEditorReadme(cut, format, options.readme), "text/plain");
  if (format === "fcpxml") {
    addText(FCPXML_PROJECT_FILE, buildNodeFlowFcpxml(cut), "application/xml");
  } else {
    const project = buildNodeFlowCapcutDraft(cut, { name: options.name });
    addText(CAPCUT_CONTENT_FILE, project.draftContentJson, "application/json");
    addText(CAPCUT_META_FILE, project.draftMetaInfoJson, "application/json");
  }
  const zip = await deps.createZip(files);
  signal?.throwIfAborted();
  return zip;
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
