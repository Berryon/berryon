import { downloadFileWithFallback } from "@/lib/download-utils";
import type { GenerationTaskSummary } from "@repo/shared";
import type { TaskResult, TaskSelectionState } from "./task-center-types";

export type TaskFeedGroupKey = "today" | "yesterday" | "earlier";

export interface TaskFeedGroup<TTask extends Pick<GenerationTaskSummary, "updatedAt">> {
  key: TaskFeedGroupKey;
  tasks: TTask[];
}

export interface RequestParamRow {
  labelKey: string;
  value: string | number;
}

export const TASK_CENTER_PAGE_SIZE = 20;

export interface TaskWindowState<TTask> {
  visibleTasks: TTask[];
  totalLoadedCount: number;
  hiddenLoadedCount: number;
  hasMoreLoadedTasks: boolean;
  hasMoreRemoteTasks: boolean;
  canLoadMore: boolean;
}

export interface TaskMoodboardSnapshot {
  id: string;
  name: string;
  styleSummary: string;
  sourceReferenceImages: string[];
  appliedReferenceImages: string[];
  truncated: boolean;
}

export interface TaskMediaDimensions {
  width: number;
  height: number;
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

export function getAdjacentTaskResult(
  task: Pick<GenerationTaskSummary, "results">,
  mediaId: string | null | undefined,
  direction: "next" | "previous",
): TaskResult | null {
  const results = getTaskResults(task);
  if (results.length === 0) return null;

  const currentIndex = mediaId ? results.findIndex((result) => result.mediaId === mediaId) : -1;
  const baseIndex = currentIndex >= 0 ? currentIndex : 0;
  const delta = direction === "next" ? 1 : -1;
  return results[(baseIndex + delta + results.length) % results.length] ?? null;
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

function getPayloadMetadata(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const record = payload as Record<string, unknown>;
  const metadata = record.metadata;
  return metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>)
    : null;
}

function getStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function getTaskMoodboardSnapshot(
  task: Pick<GenerationTaskSummary, "requestPayload">,
): TaskMoodboardSnapshot | null {
  const metadata = getPayloadMetadata(task.requestPayload);
  const rawMoodboard = metadata?.moodboard;
  if (!rawMoodboard || typeof rawMoodboard !== "object" || Array.isArray(rawMoodboard)) {
    return null;
  }

  const moodboard = rawMoodboard as Record<string, unknown>;
  const id = typeof moodboard.id === "string" ? moodboard.id : "";
  const name = typeof moodboard.name === "string" ? moodboard.name : "";
  if (!id || !name) return null;

  return {
    id,
    name,
    styleSummary: typeof moodboard.styleSummary === "string" ? moodboard.styleSummary : "",
    sourceReferenceImages: getStringArray(moodboard.sourceReferenceImages),
    appliedReferenceImages: getStringArray(moodboard.appliedReferenceImages),
    truncated: moodboard.truncated === true,
  };
}

function getStringValue(payload: Record<string, unknown>, keys: readonly string[]) {
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function getNumberValue(payload: Record<string, unknown>, keys: readonly string[]) {
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

function pushParamRow(rows: RequestParamRow[], labelKey: string, value: string | number | null) {
  if (value === null) return;
  if (rows.some((row) => row.labelKey === labelKey && row.value === value)) return;
  rows.push({ labelKey, value });
}

function parseRatio(value: string | null): TaskMediaDimensions | null {
  if (!value || value === "auto") return null;
  const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value);
  if (!match) return null;

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function getPayloadDimensions(payload: Record<string, unknown> | null): TaskMediaDimensions | null {
  if (!payload) return null;

  const width = getNumberValue(payload, ["width", "outputWidth", "output_width", "targetWidth"]);
  const height = getNumberValue(payload, [
    "height",
    "outputHeight",
    "output_height",
    "targetHeight",
  ]);
  if (width && height) return { width, height };

  const ratio = getStringValue(payload, ["aspectRatio", "aspect_ratio", "videoAspectRatio"]);
  return parseRatio(ratio);
}

export function getTaskResultDimensions(
  task: Pick<GenerationTaskSummary, "requestPayload">,
  result: TaskResult,
): TaskMediaDimensions | null {
  if (result.width && result.height) {
    return { width: result.width, height: result.height };
  }
  return getPayloadDimensions(getPayloadObject(task.requestPayload));
}

export function getTaskResultAspectRatio(
  task: Pick<GenerationTaskSummary, "requestPayload">,
  result: TaskResult,
) {
  const dimensions = getTaskResultDimensions(task, result);
  if (!dimensions) return "1 / 1";
  return `${dimensions.width} / ${dimensions.height}`;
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
  const aspectRatio = getStringValue(payload, ["aspectRatio", "aspect_ratio", "videoAspectRatio"]);
  pushParamRow(rows, "aspectRatio", aspectRatio);

  const width = getNumberValue(payload, ["width", "outputWidth", "output_width", "targetWidth"]);
  const height = getNumberValue(payload, [
    "height",
    "outputHeight",
    "output_height",
    "targetHeight",
  ]);
  if (width && height) {
    pushParamRow(rows, "size", `${width} x ${height}`);
  } else {
    pushParamRow(rows, "size", getStringValue(payload, ["size", "imageSize", "image_size"]));
  }

  pushParamRow(rows, "resolution", getStringValue(payload, ["resolution", "videoResolution"]));
  pushParamRow(rows, "quality", getStringValue(payload, ["quality"]));

  const inputWidth = getNumberValue(payload, ["inputWidth", "input_width"]);
  const inputHeight = getNumberValue(payload, ["inputHeight", "input_height"]);
  if (inputWidth && inputHeight) {
    pushParamRow(rows, "inputSize", `${inputWidth} x ${inputHeight}`);
  }

  const duration = getNumberValue(payload, ["duration", "videoDuration"]);
  if (duration) {
    pushParamRow(rows, "duration", `${duration}s`);
  }

  const outputs = getNumberValue(payload, [
    "numberOfImages",
    "numOutputs",
    "num_outputs",
    "outputs",
  ]);
  if (typeof outputs === "number") {
    pushParamRow(rows, "outputs", outputs);
  }

  const refs = getTaskReferenceCount(task);
  if (refs > 0) {
    pushParamRow(rows, "refImages", refs);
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

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getTaskFeedGroupKey(
  task: Pick<
    GenerationTaskSummary,
    "status" | "startedAt" | "finishedAt" | "createdAt" | "updatedAt"
  >,
  now: Date,
): TaskFeedGroupKey {
  const taskDay = startOfLocalDay(new Date(getTaskActivityTimestamp(task)));
  const currentDay = startOfLocalDay(now);
  const dayDiff = Math.round((currentDay.getTime() - taskDay.getTime()) / 86_400_000);

  if (dayDiff <= 0) return "today";
  if (dayDiff === 1) return "yesterday";
  return "earlier";
}

export function getTaskFeedGroups<
  TTask extends Pick<
    GenerationTaskSummary,
    "status" | "startedAt" | "finishedAt" | "createdAt" | "updatedAt"
  >,
>(tasks: TTask[], now = new Date()): TaskFeedGroup<TTask>[] {
  const groups: Record<TaskFeedGroupKey, TTask[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };
  const sortedTasks = [...tasks].sort(
    (left, right) =>
      new Date(getTaskActivityTimestamp(right)).getTime() -
      new Date(getTaskActivityTimestamp(left)).getTime(),
  );

  for (const task of sortedTasks) {
    groups[getTaskFeedGroupKey(task, now)].push(task);
  }

  return (["today", "yesterday", "earlier"] as const)
    .map((key) => ({ key, tasks: groups[key] }))
    .filter((group) => group.tasks.length > 0);
}

export function getTaskWindowState<TTask extends { id: string }>(
  tasks: TTask[],
  options: {
    visibleLimit: number;
    nextCursor: string | null;
    preferredTaskId?: string | null;
  },
): TaskWindowState<TTask> {
  const visibleLimit = Math.max(0, Math.floor(options.visibleLimit));
  const visibleTasks = tasks.slice(0, visibleLimit);
  const preferredTask =
    options.preferredTaskId && !visibleTasks.some((task) => task.id === options.preferredTaskId)
      ? tasks.find((task) => task.id === options.preferredTaskId)
      : null;

  if (preferredTask) {
    visibleTasks.push(preferredTask);
  }

  const hiddenLoadedCount = Math.max(0, tasks.length - visibleTasks.length);
  const hasMoreLoadedTasks = hiddenLoadedCount > 0;
  const hasMoreRemoteTasks = options.nextCursor !== null;

  return {
    visibleTasks,
    totalLoadedCount: tasks.length,
    hiddenLoadedCount,
    hasMoreLoadedTasks,
    hasMoreRemoteTasks,
    canLoadMore: hasMoreLoadedTasks || hasMoreRemoteTasks,
  };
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

export async function downloadTaskResult(result: TaskResult, index: number) {
  await downloadFileWithFallback(result.url, fileNameFor(result, index));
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
