import type { GenerationTaskSummary } from "@repo/shared";
import type { TaskResult, TaskSelectionState } from "./task-center-types";

export interface RequestParamRow {
  labelKey: string;
  value: string | number;
}

const REFERENCE_ARRAY_KEYS = new Set([
  "imageUrls",
  "image_urls",
  "inputImages",
  "input_image_urls",
  "referenceImageUrls",
  "referenceImages",
  "reference_image_urls",
  "reference_images",
]);

const REFERENCE_STRING_KEYS = new Set([
  "endImage",
  "endImageUrl",
  "end_image",
  "end_image_url",
  "imageUrl",
  "image_url",
  "inputImage",
  "inputImageUrl",
  "input_image",
  "input_image_url",
  "referenceImage",
  "referenceImageUrl",
  "reference_image",
  "reference_image_url",
  "sourceImage",
  "sourceImageUrl",
  "sourceVideo",
  "sourceVideoUrl",
  "source_image",
  "source_image_url",
  "source_video",
  "source_video_url",
  "startImage",
  "startImageUrl",
  "start_image",
  "start_image_url",
  "videoUrl",
  "video_url",
]);

export function getTaskResults(task: Pick<GenerationTaskSummary, "results">): TaskResult[] {
  return Array.isArray(task.results) ? task.results : [];
}

export function hasTaskResults(
  task: Pick<GenerationTaskSummary, "results">,
): task is Pick<GenerationTaskSummary, "results"> & { results: TaskResult[] } {
  return getTaskResults(task).length > 0;
}

export function getTaskResult(
  task: Pick<GenerationTaskSummary, "results">,
  mediaId: string | null | undefined,
): TaskResult | null {
  if (!mediaId) return null;
  return getTaskResults(task).find((result) => result.mediaId === mediaId) ?? null;
}

export function getInitialTaskSelection(
  tasks: GenerationTaskSummary[],
  preferredTaskId?: string | null,
  preferredMediaId?: string | null,
): TaskSelectionState {
  const preferredTask = preferredTaskId
    ? tasks.find((task) => task.id === preferredTaskId)
    : undefined;
  if (preferredTask) {
    const preferredMedia = getTaskResult(preferredTask, preferredMediaId);
    return {
      taskId: preferredTask.id,
      mediaId: preferredMedia?.mediaId ?? getTaskResults(preferredTask)[0]?.mediaId ?? null,
    };
  }

  const firstTaskWithResults = tasks.find((task) => getTaskResults(task).length > 0);
  if (firstTaskWithResults) {
    return {
      taskId: firstTaskWithResults.id,
      mediaId: getTaskResults(firstTaskWithResults)[0]?.mediaId ?? null,
    };
  }

  return {
    taskId: tasks[0]?.id ?? null,
    mediaId: null,
  };
}

export function getTaskSelectionForTaskClick(
  tasks: GenerationTaskSummary[],
  taskId: string,
): TaskSelectionState {
  const task = tasks.find((candidate) => candidate.id === taskId);
  return {
    taskId,
    mediaId: task ? (getTaskResults(task)[0]?.mediaId ?? null) : null,
  };
}

function getPayloadObject(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const record = payload as Record<string, unknown>;
  if (record.payload && typeof record.payload === "object" && !Array.isArray(record.payload)) {
    return record.payload as Record<string, unknown>;
  }
  return record;
}

export function getTaskReferenceCount(task: Pick<GenerationTaskSummary, "requestPayload">) {
  const payload = getPayloadObject(task.requestPayload);
  if (!payload) return 0;

  let count = 0;
  for (const [key, value] of Object.entries(payload)) {
    if (REFERENCE_ARRAY_KEYS.has(key) && Array.isArray(value)) {
      count += value.length;
      continue;
    }
    if (REFERENCE_STRING_KEYS.has(key) && typeof value === "string" && value.trim()) {
      count += 1;
    }
  }

  return count;
}

export function getReadableTaskParams(
  task: Pick<GenerationTaskSummary, "requestPayload">,
): RequestParamRow[] {
  const payload = getPayloadObject(task.requestPayload);
  if (!payload) return [];

  const rows: RequestParamRow[] = [];
  if (typeof payload.quality === "string") {
    rows.push({ labelKey: "quality", value: payload.quality });
  }

  const width = typeof payload.width === "number" ? payload.width : undefined;
  const height = typeof payload.height === "number" ? payload.height : undefined;
  if (width && height) {
    rows.push({ labelKey: "size", value: `${width} x ${height}` });
  } else if (typeof payload.size === "string") {
    rows.push({ labelKey: "size", value: payload.size });
  } else if (typeof payload.imageSize === "string") {
    rows.push({ labelKey: "size", value: payload.imageSize });
  }

  if (typeof payload.aspectRatio === "string") {
    rows.push({ labelKey: "aspectRatio", value: payload.aspectRatio });
  }

  const duration = typeof payload.duration === "number" ? payload.duration : undefined;
  if (duration) {
    rows.push({ labelKey: "duration", value: `${duration}s` });
  }

  const outputs = payload.numberOfImages ?? payload.num_outputs;
  if (typeof outputs === "number") {
    rows.push({ labelKey: "outputs", value: outputs });
  }

  const refs = getTaskReferenceCount(task);
  if (refs > 0) {
    rows.push({ labelKey: "refImages", value: refs });
  }

  return rows;
}

export function getTaskActivityTimestamp(
  task: Pick<
    GenerationTaskSummary,
    "status" | "startedAt" | "finishedAt" | "createdAt" | "updatedAt"
  >,
): string {
  if (task.status === "queued") {
    return task.createdAt;
  }

  if (task.status === "running") {
    return task.startedAt ?? task.createdAt;
  }

  return task.finishedAt ?? task.updatedAt;
}

export function relativeTime(iso: string, language: string): string {
  const delta = Date.now() - new Date(iso).getTime();
  const seconds = Math.max(0, Math.round(delta / 1000));
  const rtf = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  if (seconds < 60) return rtf.format(-seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  const days = Math.round(hours / 24);
  return rtf.format(-days, "day");
}

export function fileNameFor(result: TaskResult, index: number): string {
  const urlTail = result.url.split("/").pop()?.split("?")[0] ?? "";
  if (urlTail.includes(".")) return urlTail;
  const ext = result.mediaType === "video" ? "mp4" : "png";
  return `${index + 1}.${ext}`;
}

export function shouldPreventHorizontalSwipeNavigation(deltaX: number, deltaY: number): boolean {
  return Math.abs(deltaX) > Math.abs(deltaY);
}

export function slugifyFileName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
