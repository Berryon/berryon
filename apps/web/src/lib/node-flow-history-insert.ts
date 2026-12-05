import type {
  GenerationTaskResult,
  GenerationTaskStatus,
  GenerationTaskSummary,
  NodeFlowMedia,
  NodeFlowNode,
} from "@repo/shared";

/** Mirrors the browseGenerationTasksSchema page-size ceiling. */
export const HISTORY_PAGE_SIZE = 20;
/** nodeFlowNodeSchema.title is capped at 200 characters. */
export const HISTORY_TASK_TITLE_MAX = 200;

export const HISTORY_DATE_GROUPS = ["today", "yesterday", "earlier"] as const;
export type HistoryDateGroup = (typeof HISTORY_DATE_GROUPS)[number];

export interface HistoryTaskSection {
  group: HistoryDateGroup;
  tasks: GenerationTaskSummary[];
}

export type HistoryPanelStatus = "idle" | "loading" | "ready" | "error";
export type HistoryPanelView = "loading" | "error" | "empty" | "list";

export type HistoryInsertInput = {
  type: "image" | "video";
  media: NodeFlowMedia;
  title: string;
};

export type HistoryInsertOutcome = "inserted" | "disabled" | "invalid" | "failed";

/** The subset of the node-flow editor used to restore a result. */
export interface HistoryInsertEditor {
  addNode: (
    type: NodeFlowNode["type"],
    position?: { x: number; y: number },
    sourceIds?: string[],
    media?: NodeFlowMedia,
    title?: string,
    direction?: "input" | "output",
    selection?: "new" | "preserve",
  ) => unknown;
}

const HISTORY_GROUP_LABEL_KEYS: Record<HistoryDateGroup, string> = {
  today: "groupToday",
  yesterday: "groupYesterday",
  earlier: "groupEarlier",
};

export function getHistoryGroupLabelKey(group: HistoryDateGroup) {
  return HISTORY_GROUP_LABEL_KEYS[group];
}

export type HistoryStatusLabelKey =
  | "status.submitting"
  | "status.queued"
  | "status.running"
  | "status.succeeded"
  | "status.failed"
  | "status.cancelled";

const HISTORY_STATUS_LABEL_KEYS: Record<GenerationTaskStatus, HistoryStatusLabelKey> = {
  awaiting_submission: "status.submitting",
  queued: "status.queued",
  running: "status.running",
  succeeded: "status.succeeded",
  failed: "status.failed",
  cancelled: "status.cancelled",
};

export function getHistoryStatusLabelKey(status: GenerationTaskStatus) {
  return HISTORY_STATUS_LABEL_KEYS[status];
}

/** Cursor pages can overlap when tasks change between requests; keep the first copy. */
export function mergeHistoryTasks(
  previous: readonly GenerationTaskSummary[],
  next: readonly GenerationTaskSummary[],
): GenerationTaskSummary[] {
  const seen = new Set(previous.map((task) => task.id));
  const merged = [...previous];
  for (const task of next) {
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    merged.push(task);
  }
  return merged;
}

function startOfLocalDay(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getHistoryDateGroup(createdAt: string, now: Date): HistoryDateGroup {
  const created = new Date(createdAt);
  if (!Number.isFinite(created.getTime())) return "earlier";
  const today = startOfLocalDay(now);
  if (created.getTime() >= today.getTime()) return "today";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (created.getTime() >= yesterday.getTime()) return "yesterday";
  return "earlier";
}

export function groupHistoryTasks(
  tasks: readonly GenerationTaskSummary[],
  now: Date,
): HistoryTaskSection[] {
  const buckets: Record<HistoryDateGroup, GenerationTaskSummary[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };
  for (const task of tasks) buckets[getHistoryDateGroup(task.createdAt, now)].push(task);
  return HISTORY_DATE_GROUPS.flatMap((group) =>
    buckets[group].length ? [{ group, tasks: buckets[group] }] : [],
  );
}

/**
 * Best-effort prompt lookup for arbitrary legacy and tagged request payloads.
 * Missing or malformed payloads must never break loading history.
 */
export function getGenerationTaskPrompt(payload: unknown, maxDepth = 4): string {
  const queue: { value: unknown; depth: number }[] = [{ value: payload, depth: 0 }];
  const seen = new Set<object>();
  while (queue.length) {
    const entry = queue.shift()!;
    const { value, depth } = entry;
    if (value === null || typeof value !== "object" || depth > maxDepth) continue;
    if (seen.has(value as object)) continue;
    seen.add(value as object);
    if (Array.isArray(value)) {
      for (const item of value) queue.push({ value: item, depth: depth + 1 });
      continue;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.prompt === "string" && record.prompt.trim()) return record.prompt;
    for (const child of Object.values(record)) {
      if (child !== null && typeof child === "object")
        queue.push({ value: child, depth: depth + 1 });
    }
  }
  return "";
}

export function getHistoryTaskTitle(untitledTitle: string, task: GenerationTaskSummary): string {
  const prompt = getGenerationTaskPrompt(task.requestPayload).replace(/\s+/g, " ").trim();
  if (!prompt) return untitledTitle;
  if (prompt.length <= HISTORY_TASK_TITLE_MAX) return prompt;
  return `${prompt.slice(0, HISTORY_TASK_TITLE_MAX - 1).trimEnd()}…`;
}

export function getHistoryTaskMediaType(task: GenerationTaskSummary): "image" | "video" {
  return task.type === "image_generate" ? "image" : "video";
}

export function getHistoryTaskResults(task: GenerationTaskSummary): GenerationTaskResult[] {
  return task.results ?? [];
}

function isPositiveInt(value: number | undefined): value is number {
  return Number.isInteger(value) && (value ?? 0) > 0;
}

/** Build the media reference for an existing task result; never invents an origin. */
export function createHistoryInsertMedia(result: GenerationTaskResult): NodeFlowMedia | null {
  const url = result.url;
  if (typeof url !== "string" || url.length === 0 || url.length > 4096) return null;
  if (url.trim() !== url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port)
    return null;
  const media: NodeFlowMedia = { id: result.mediaId, url };
  if (isPositiveInt(result.width)) media.width = result.width;
  if (isPositiveInt(result.height)) media.height = result.height;
  return media;
}

export function planHistoryInsert(options: {
  disabled: boolean;
  task: GenerationTaskSummary;
  result: GenerationTaskResult;
  untitledTitle: string;
}): { kind: "insert"; input: HistoryInsertInput } | { kind: "disabled" } | { kind: "invalid" } {
  if (options.disabled) return { kind: "disabled" };
  if (options.task.status !== "succeeded") return { kind: "invalid" };
  if (options.result.mediaType !== "image" && options.result.mediaType !== "video")
    return { kind: "invalid" };
  const media = createHistoryInsertMedia(options.result);
  if (!media) return { kind: "invalid" };
  return {
    kind: "insert",
    input: {
      type: options.result.mediaType,
      media,
      title: getHistoryTaskTitle(options.untitledTitle, options.task),
    },
  };
}

/**
 * Restore one history result through the editor's own addNode path so the existing
 * commit/save pipeline runs. This path never submits a generation task.
 */
export function insertHistoryResult(
  editor: HistoryInsertEditor,
  options: {
    disabled: boolean;
    task: GenerationTaskSummary;
    result: GenerationTaskResult;
    untitledTitle: string;
  },
): HistoryInsertOutcome {
  const plan = planHistoryInsert(options);
  if (plan.kind !== "insert") return plan.kind;
  const created = editor.addNode(
    plan.input.type,
    undefined,
    [],
    plan.input.media,
    plan.input.title,
    "output",
    "preserve",
  );
  return created ? "inserted" : "failed";
}

export function getHistoryPanelView(
  status: HistoryPanelStatus,
  taskCount: number,
): HistoryPanelView {
  if (status === "error") return "error";
  if (taskCount > 0) return "list";
  if (status === "ready") return "empty";
  return "loading";
}
