import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  type FileToDownload,
  downloadFileWithFallback,
  downloadFilesAsZip,
} from "@/lib/download-utils";
import {
  type PlacedBox,
  addImageFromUrl,
  addVideoFromUrl,
  generateNameFromPrompt,
} from "@/lib/image-assets";
import type { GenerationTaskSummary } from "@repo/shared";
import type { Editor } from "tldraw";
import type { TaskResult } from "./task-center-types";
import { fileNameFor, slugifyFileName } from "./task-center-utils";

const ROW_PROBE_SIZE = 320;
const ROW_GAP = 30;

function rowSlotCollides(editor: Editor, candidate: { x: number; y: number }, gap: number) {
  const probe = {
    x: candidate.x,
    y: candidate.y,
    w: ROW_PROBE_SIZE,
    h: ROW_PROBE_SIZE,
  };

  for (const shape of editor.getCurrentPageShapes()) {
    if (shape.type !== "image" && shape.type !== "video") continue;
    const bounds = editor.getShapePageBounds(shape.id);
    if (!bounds) continue;
    const overlaps = !(
      probe.x + probe.w + gap <= bounds.x ||
      bounds.x + bounds.w + gap <= probe.x ||
      probe.y + probe.h + gap <= bounds.y ||
      bounds.y + bounds.h + gap <= probe.y
    );
    if (overlaps) return true;
  }

  return false;
}

export async function placeTaskResultOnCanvas(params: {
  editor: Editor;
  task: GenerationTaskSummary;
  result: TaskResult;
  outputIndex: number;
  title: string;
  lastPlacedBox: PlacedBox | null;
}): Promise<PlacedBox> {
  const { editor, task, result, outputIndex, title, lastPlacedBox } = params;
  const name = generateNameFromPrompt(title, i18n.t("canvas:defaults.image"));
  const meta = {
    name,
    mediaType: result.mediaType,
    imageId: result.mediaId,
    generation: {
      version: 1 as const,
      taskId: task.id,
      outputIndex,
      status: "applied" as const,
      mediaType: result.mediaType,
      mediaId: result.mediaId,
    },
  };

  let position: { x: number; y: number } | undefined;
  if (lastPlacedBox) {
    const candidate = {
      x: lastPlacedBox.x + lastPlacedBox.width + ROW_GAP,
      y: lastPlacedBox.y,
    };
    if (!rowSlotCollides(editor, candidate, ROW_GAP)) {
      position = candidate;
    }
  }

  const placed =
    result.mediaType === "image"
      ? await addImageFromUrl(editor, result.url, meta, position ? { position } : undefined)
      : await addVideoFromUrl(editor, result.url, meta, position ? { position } : undefined);

  requestCanvasSave();
  return placed;
}

export async function downloadTaskResult(result: TaskResult, index: number) {
  await downloadFileWithFallback(result.url, fileNameFor(result, index));
}

export async function downloadAllTaskResults(params: {
  task: GenerationTaskSummary;
  title: string;
  results: TaskResult[];
}) {
  const files: FileToDownload[] = params.results.map((result, index) => ({
    url: result.url,
    fileName: fileNameFor(result, index),
  }));
  const zipName = `${slugifyFileName(params.title) || params.task.id}.zip`;
  return downloadFilesAsZip(files, zipName);
}
